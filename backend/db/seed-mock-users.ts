import sql from 'mssql';
import { dbConfig } from '../src/config/db';

async function main() {
  if (!['localhost', '127.0.0.1', '::1', '.'].includes(dbConfig.server.toLowerCase())) {
    throw new Error('The mock user seed targets local SQL Server.');
  }

  const pool = await sql.connect(dbConfig);
  try {
    const { recordset } = await pool.request().batch(`
      SET XACT_ABORT ON;
      BEGIN TRANSACTION;

      DECLARE @lock_result INT;
      EXEC @lock_result = sys.sp_getapplock
        @Resource = N'worktrace-demo-user-seed', @LockMode = 'Exclusive', @LockOwner = 'Transaction';
      IF @lock_result < 0 THROW 51041, 'Could not lock the demo seed.', 1;

      DECLARE @people TABLE (subject NVARCHAR(255), email NVARCHAR(320), name NVARCHAR(200));
      INSERT INTO @people VALUES
        (N'worktrace-demo:arin', N'arin@example.test', N'[Mock] Arin'),
        (N'worktrace-demo:bee', N'bee@example.test', N'[Mock] Bee'),
        (N'worktrace-demo:chai', N'chai@example.test', N'[Mock] Chai'),
        (N'worktrace-demo:dao', N'dao@example.test', N'[Mock] Dao'),
        (N'worktrace-demo:fern', N'fern@example.test', N'[Mock] Fern'),
        (N'worktrace-demo:mek', N'mek@example.test', N'[Mock] Mek');

      INSERT INTO dbo.users (google_sub, email, name, email_verified, role)
      SELECT demo.subject, demo.email, demo.name, 0, 'user'
      FROM @people AS demo
      WHERE NOT EXISTS (SELECT 1 FROM dbo.users AS person WHERE person.google_sub = demo.subject);

      DECLARE @project_id VARCHAR(10);
      DECLARE @marker NVARCHAR(255) = N'WorkTrace local seed: demo users and task assignment';
      SELECT @project_id = project_id FROM dbo.projects WHERE description = @marker;
      IF @project_id IS NULL
      BEGIN
        DECLARE @inserted TABLE (project_id VARCHAR(10));
        INSERT INTO dbo.projects (project_name, description)
        OUTPUT INSERTED.project_id INTO @inserted
        VALUES (N'[Mock] Team & Task Sandbox', @marker);
        SELECT @project_id = project_id FROM @inserted;
      END;

      INSERT INTO dbo.project_members (project_id, user_id, role)
      SELECT @project_id, person.id, CASE WHEN demo.subject IS NULL THEN N'admin' ELSE N'member' END
      FROM dbo.users AS person
      LEFT JOIN @people AS demo ON demo.subject = person.google_sub
      WHERE (demo.subject IS NOT NULL OR (person.role = 'admin' AND person.email_verified = 1))
        AND NOT EXISTS (
          SELECT 1 FROM dbo.project_members AS member
          WHERE member.project_id = @project_id AND member.user_id = person.id AND member.is_active = 1
        );

      COMMIT TRANSACTION;

      SELECT @project_id AS project_id, COUNT(*) AS mock_users
      FROM dbo.users AS person INNER JOIN @people AS demo ON demo.subject = person.google_sub;`);
    const result = recordset[0];
    console.log(`Seeded ${result.mock_users} mock users for project ${result.project_id}.`);
  } finally {
    await pool.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
