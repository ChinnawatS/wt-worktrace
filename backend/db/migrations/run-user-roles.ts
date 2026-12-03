import sql from 'mssql';
import { dbConfig } from '../../src/config/db';

async function main() {
  const pool = await sql.connect(dbConfig);
  try {
    const administrators = (process.env.TEAM_ADMIN_EMAILS ?? '')
      .split(',').map((email) => email.trim().toLowerCase()).filter(Boolean);
    const result = await pool.request()
      .input('administrators', sql.NVarChar(sql.MAX), JSON.stringify(administrators))
      .batch(`
        SET XACT_ABORT ON;
        BEGIN TRANSACTION;
        IF COL_LENGTH('dbo.users', 'role') IS NULL
          ALTER TABLE dbo.users ADD role VARCHAR(16) NOT NULL
            CONSTRAINT DF_users_role DEFAULT 'user'
            CONSTRAINT CK_users_role CHECK (role IN ('user', 'admin'));

        EXEC sp_executesql N'
          IF NOT EXISTS (SELECT 1 FROM dbo.users WITH (UPDLOCK, HOLDLOCK)
                         WHERE role = ''admin'' AND email_verified = 1)
            UPDATE person SET role = ''admin'', updated_at = SYSUTCDATETIME()
            FROM dbo.users AS person
            WHERE email_verified = 1
              AND LOWER(email) IN (SELECT value FROM OPENJSON(@emails));

          SELECT COUNT(*) AS admin_count FROM dbo.users WHERE role = ''admin'' AND email_verified = 1;',
          N'@emails NVARCHAR(MAX)', @emails = @administrators;
        COMMIT TRANSACTION;`);
    console.log(`User roles ready. Verified administrators: ${result.recordset[0].admin_count}.`);
  } finally {
    await pool.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
