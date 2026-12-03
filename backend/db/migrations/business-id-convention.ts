import sql from 'mssql';

const MIGRATION_VERSION = 'business-id-convention-v1';

async function run(transaction: sql.Transaction, statement: string): Promise<sql.IResult<unknown>> {
  try {
    return await new sql.Request(transaction).query(statement);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const context = statement.split(/\r?\n/).map((line) => line.trim()).find(Boolean) || 'unknown step';
    throw new Error(`Business ID migration step failed (${context}): ${message}`);
  }
}

async function createTeamMemberTrigger(transaction: sql.Transaction): Promise<void> {
  await new sql.Request(transaction).batch(`
    CREATE TRIGGER dbo.trg_teams_member_no_cycle
    ON dbo.teams_member
    AFTER INSERT, UPDATE
    AS
    BEGIN
      SET NOCOUNT ON;

      IF EXISTS (
        SELECT 1
        FROM inserted AS member
        INNER JOIN dbo.teams AS team ON team.team_id = member.team_id
        WHERE member.is_active = 1 AND team.leader_id = member.team_member_id
      )
        THROW 51012, 'A team leader cannot be an active member of their own team.', 1;

      DECLARE @cycle_found BIT = 0;
      ;WITH team_hierarchy (root_id, team_id, path, cycle_found) AS (
        SELECT id, id,
          CAST('|' + CONVERT(VARCHAR(20), id) + '|' AS VARCHAR(MAX)),
          CAST(0 AS BIT)
        FROM dbo.teams
        WHERE is_active = 1
        UNION ALL
        SELECT hierarchy.root_id, child.id,
          CAST(hierarchy.path + CONVERT(VARCHAR(20), child.id) + '|' AS VARCHAR(MAX)),
          CAST(CASE
            WHEN CHARINDEX('|' + CONVERT(VARCHAR(20), child.id) + '|', hierarchy.path) > 0 THEN 1
            ELSE 0
          END AS BIT)
        FROM team_hierarchy AS hierarchy
        INNER JOIN dbo.teams AS parent ON parent.id = hierarchy.team_id AND parent.is_active = 1
        INNER JOIN dbo.teams_member AS member ON member.team_id = parent.team_id AND member.is_active = 1
        INNER JOIN dbo.teams AS child ON child.leader_id = member.team_member_id AND child.is_active = 1
        WHERE hierarchy.cycle_found = 0
      )
      SELECT TOP (1) @cycle_found = 1
      FROM team_hierarchy
      WHERE cycle_found = 1
      OPTION (MAXRECURSION 32767);

      IF @cycle_found = 1
        THROW 51013, 'The team hierarchy cannot contain a cycle.', 1;
    END;
  `);
}

export async function applyBusinessIdConvention(pool: sql.ConnectionPool): Promise<void> {
  const transaction = new sql.Transaction(pool);
  await transaction.begin();

  try {
    const applied = await new sql.Request(transaction)
      .input('version', sql.NVarChar(100), MIGRATION_VERSION)
      .query('SELECT 1 AS applied FROM dbo.schema_migrations WHERE version = @version');
    if (applied.recordset.length) {
      await transaction.commit();
      return;
    }

    await run(transaction, `
      IF NOT EXISTS (SELECT 1 FROM dbo.schema_migrations WHERE version = N'project-model-v1')
        THROW 51100, 'The project model migration must be applied before the business ID migration.', 1;
      IF EXISTS (SELECT 1 FROM dbo.projects WHERE id < 1 OR id > 999999999)
        THROW 51101, 'A project id cannot be represented as P plus nine digits.', 1;
    `);

    await run(transaction, `
      IF OBJECT_ID('dbo.project_id_sequence', 'SO') IS NULL
        EXEC(N'CREATE SEQUENCE dbo.project_id_sequence AS BIGINT START WITH 1 INCREMENT BY 1 MINVALUE 1 MAXVALUE 999999999 NO CYCLE;');
    `);

    await run(transaction, `
      IF COL_LENGTH('dbo.projects', 'project_id') IS NULL
        ALTER TABLE dbo.projects ADD project_id VARCHAR(10) NULL;
    `);

    await run(transaction, `
      UPDATE dbo.projects
      SET project_id = 'P' + RIGHT('000000000' + CONVERT(VARCHAR(9), id), 9)
      WHERE project_id IS NULL;

      IF EXISTS (
        SELECT 1 FROM dbo.projects
        WHERE project_id IS NULL OR project_id NOT LIKE 'P[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'
      )
        THROW 51102, 'Project Business IDs are missing or have an invalid format.', 1;
    `);

    await run(transaction, `
      IF NOT EXISTS (
        SELECT 1 FROM sys.default_constraints AS constraint_default
        INNER JOIN sys.columns AS column_definition
          ON column_definition.object_id = constraint_default.parent_object_id
         AND column_definition.column_id = constraint_default.parent_column_id
        WHERE constraint_default.parent_object_id = OBJECT_ID('dbo.projects')
          AND column_definition.name = 'project_id'
      )
        ALTER TABLE dbo.projects ADD CONSTRAINT DF_projects_project_id
          DEFAULT ('P' + RIGHT('000000000' + CONVERT(VARCHAR(9), NEXT VALUE FOR dbo.project_id_sequence), 9))
          FOR project_id;

      DECLARE @nextProjectId BIGINT;
      SELECT @nextProjectId =
        ISNULL(MAX(TRY_CONVERT(BIGINT, SUBSTRING(project_id, 2, 9))), 0) + 1
      FROM dbo.projects;
      IF @nextProjectId > 999999999
        THROW 51103, 'The Project ID sequence has reached its maximum value.', 1;
      DECLARE @restartProjectIdSequence NVARCHAR(120) =
        N'ALTER SEQUENCE dbo.project_id_sequence RESTART WITH ' + CONVERT(NVARCHAR(20), @nextProjectId);
      EXEC sys.sp_executesql @restartProjectIdSequence;

      ALTER TABLE dbo.projects ALTER COLUMN project_id VARCHAR(10) NOT NULL;
      IF NOT EXISTS (
        SELECT 1 FROM sys.key_constraints
        WHERE parent_object_id = OBJECT_ID('dbo.projects') AND name = 'UQ_projects_project_id'
      )
        ALTER TABLE dbo.projects ADD CONSTRAINT UQ_projects_project_id UNIQUE (project_id);

      IF EXISTS (
        SELECT 1 FROM sys.key_constraints
        WHERE parent_object_id = OBJECT_ID('dbo.projects') AND name = 'UQ_projects_project'
      )
        ALTER TABLE dbo.projects DROP CONSTRAINT UQ_projects_project;
      IF COL_LENGTH('dbo.projects', 'project') IS NOT NULL
        ALTER TABLE dbo.projects DROP COLUMN project;
    `);

    await run(transaction, `
      IF EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_project_tasks_project')
        ALTER TABLE dbo.project_tasks DROP CONSTRAINT FK_project_tasks_project;
      IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_project_tasks_project_id' AND object_id = OBJECT_ID('dbo.project_tasks'))
        DROP INDEX IX_project_tasks_project_id ON dbo.project_tasks;
      ALTER TABLE dbo.project_tasks ADD project_id_business VARCHAR(10) NULL;
    `);

    await run(transaction, `
      UPDATE task
      SET project_id_business = project.project_id
      FROM dbo.project_tasks AS task
      INNER JOIN dbo.projects AS project ON project.id = task.project_id;
      IF EXISTS (SELECT 1 FROM dbo.project_tasks WHERE project_id_business IS NULL)
        THROW 51104, 'Could not map every project task to a Project Business ID.', 1;
    `);

    await run(transaction, `
      ALTER TABLE dbo.project_tasks DROP COLUMN project_id;
      EXEC sys.sp_rename N'dbo.project_tasks.project_id_business', N'project_id', N'COLUMN';
      ALTER TABLE dbo.project_tasks ALTER COLUMN project_id VARCHAR(10) NOT NULL;
    `);

    await run(transaction, `
      ALTER TABLE dbo.project_tasks ADD CONSTRAINT FK_project_tasks_project
        FOREIGN KEY (project_id) REFERENCES dbo.projects(project_id);
      CREATE INDEX IX_project_tasks_project_id ON dbo.project_tasks(project_id, is_active, sort_order);
    `);

    await run(transaction, `
      IF EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_project_members_project')
        ALTER TABLE dbo.project_members DROP CONSTRAINT FK_project_members_project;
      IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_project_members_active' AND object_id = OBJECT_ID('dbo.project_members'))
        DROP INDEX UX_project_members_active ON dbo.project_members;
      ALTER TABLE dbo.project_members ADD project_id_business VARCHAR(10) NULL;
    `);

    await run(transaction, `
      UPDATE member
      SET project_id_business = project.project_id
      FROM dbo.project_members AS member
      INNER JOIN dbo.projects AS project ON project.id = member.project_id;
      IF EXISTS (SELECT 1 FROM dbo.project_members WHERE project_id_business IS NULL)
        THROW 51105, 'Could not map every project member to a Project Business ID.', 1;
    `);

    await run(transaction, `
      ALTER TABLE dbo.project_members DROP COLUMN project_id;
      EXEC sys.sp_rename N'dbo.project_members.project_id_business', N'project_id', N'COLUMN';
      ALTER TABLE dbo.project_members ALTER COLUMN project_id VARCHAR(10) NOT NULL;
    `);

    await run(transaction, `
      ALTER TABLE dbo.project_members ADD CONSTRAINT FK_project_members_project
        FOREIGN KEY (project_id) REFERENCES dbo.projects(project_id);
      CREATE UNIQUE INDEX UX_project_members_active
        ON dbo.project_members(project_id, user_id) WHERE is_active = 1;
    `);

    await run(transaction, `
      IF EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_task_assignees_task')
        ALTER TABLE dbo.task_assignees DROP CONSTRAINT FK_task_assignees_task;
      IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_task_assignees_active' AND object_id = OBJECT_ID('dbo.task_assignees'))
        DROP INDEX UX_task_assignees_active ON dbo.task_assignees;
      ALTER TABLE dbo.task_assignees ADD task_id_business VARCHAR(10) NULL;
    `);

    await run(transaction, `
      UPDATE assignee
      SET task_id_business = task.task_id
      FROM dbo.task_assignees AS assignee
      INNER JOIN dbo.project_tasks AS task ON task.id = assignee.project_task_id;
      IF EXISTS (SELECT 1 FROM dbo.task_assignees WHERE task_id_business IS NULL)
        THROW 51106, 'Could not map every task assignee to a Task Business ID.', 1;
    `);

    await run(transaction, `
      ALTER TABLE dbo.task_assignees DROP COLUMN project_task_id;
      EXEC sys.sp_rename N'dbo.task_assignees.task_id_business', N'task_id', N'COLUMN';
      ALTER TABLE dbo.task_assignees ALTER COLUMN task_id VARCHAR(10) NOT NULL;
    `);

    await run(transaction, `
      ALTER TABLE dbo.task_assignees ADD CONSTRAINT FK_task_assignees_task
        FOREIGN KEY (task_id) REFERENCES dbo.project_tasks(task_id);
      CREATE UNIQUE INDEX UX_task_assignees_active
        ON dbo.task_assignees(task_id, user_id) WHERE is_active = 1;
    `);

    const teamState = await new sql.Request(transaction).query(`
      SELECT OBJECT_ID('dbo.team_members', 'U') AS internal_members_table,
             OBJECT_ID('dbo.teams_member', 'U') AS business_members_table
    `);
    const teamCounts = teamState.recordset[0] as {
      internal_members_table: number | null;
      business_members_table: number | null;
    };
    const internalCount = teamCounts.internal_members_table
      ? (await new sql.Request(transaction).query('SELECT COUNT(*) AS count FROM dbo.team_members')).recordset[0].count as number
      : 0;
    const businessCount = teamCounts.business_members_table
      ? (await new sql.Request(transaction).query('SELECT COUNT(*) AS count FROM dbo.teams_member')).recordset[0].count as number
      : 0;
    if (teamCounts.internal_members_table && teamCounts.business_members_table
      && internalCount > 0 && businessCount > 0) {
      throw new Error('Both team membership tables contain rows; refusing to merge ambiguous team data.');
    }
    if (teamCounts.internal_members_table && teamCounts.business_members_table) {
      if (internalCount === 0) {
        await run(transaction, 'DROP TABLE dbo.team_members;');
      } else {
        await run(transaction, 'DROP TABLE dbo.teams_member;');
      }
    }

    if (teamCounts.internal_members_table && internalCount > 0) {
      await run(transaction, `
        IF EXISTS (
          SELECT 1
          FROM dbo.team_members AS member
          LEFT JOIN dbo.teams AS team ON team.id = member.team_id
          WHERE team.id IS NULL
        )
          THROW 51107, 'Could not map a team membership to teams.team_id.', 1;

        CREATE TABLE dbo.teams_member (
          id             INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_teams_member PRIMARY KEY,
          team_id        VARCHAR(10) NOT NULL,
          team_member_id INT NOT NULL,
          is_active      BIT NOT NULL CONSTRAINT DF_teams_member_is_active DEFAULT 1,
          created_at     DATETIME2 NOT NULL CONSTRAINT DF_teams_member_created DEFAULT SYSUTCDATETIME(),
          updated_at     DATETIME2 NOT NULL CONSTRAINT DF_teams_member_updated DEFAULT SYSUTCDATETIME(),
          CONSTRAINT FK_teams_member_team FOREIGN KEY (team_id) REFERENCES dbo.teams(team_id),
          CONSTRAINT FK_teams_member_user FOREIGN KEY (team_member_id) REFERENCES dbo.users(id)
        );
        SET IDENTITY_INSERT dbo.teams_member ON;
        INSERT INTO dbo.teams_member (id, team_id, team_member_id, is_active, created_at, updated_at)
        SELECT member.id, team.team_id, member.user_id, member.is_active, member.created_at, member.updated_at
        FROM dbo.team_members AS member
        INNER JOIN dbo.teams AS team ON team.id = member.team_id;
        SET IDENTITY_INSERT dbo.teams_member OFF;
        DROP TABLE dbo.team_members;
      `);
    } else {
      await run(transaction, `
        IF OBJECT_ID('dbo.teams_member', 'U') IS NULL
        BEGIN
          CREATE TABLE dbo.teams_member (
            id             INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_teams_member PRIMARY KEY,
            team_id        VARCHAR(10) NOT NULL,
            team_member_id INT NOT NULL,
            is_active      BIT NOT NULL CONSTRAINT DF_teams_member_is_active DEFAULT 1,
            created_at     DATETIME2 NOT NULL CONSTRAINT DF_teams_member_created DEFAULT SYSUTCDATETIME(),
            updated_at     DATETIME2 NOT NULL CONSTRAINT DF_teams_member_updated DEFAULT SYSUTCDATETIME(),
            CONSTRAINT FK_teams_member_team FOREIGN KEY (team_id) REFERENCES dbo.teams(team_id),
            CONSTRAINT FK_teams_member_user FOREIGN KEY (team_member_id) REFERENCES dbo.users(id)
          );
        END;
        IF TYPE_NAME(COLUMNPROPERTY(OBJECT_ID('dbo.teams_member'), 'team_id', 'SystemTypeId')) <> 'varchar'
          THROW 51108, 'teams_member.team_id must be VARCHAR to reference teams.team_id.', 1;
      `);
    }

    await run(transaction, `
      IF OBJECT_ID('dbo.team_members', 'U') IS NOT NULL
        DROP TABLE dbo.team_members;
      IF NOT EXISTS (
        SELECT 1 FROM sys.foreign_keys
        WHERE parent_object_id = OBJECT_ID('dbo.teams_member') AND name = 'FK_teams_member_team'
      )
        ALTER TABLE dbo.teams_member ADD CONSTRAINT FK_teams_member_team
          FOREIGN KEY (team_id) REFERENCES dbo.teams(team_id);
      IF NOT EXISTS (
        SELECT 1 FROM sys.foreign_keys
        WHERE parent_object_id = OBJECT_ID('dbo.teams_member') AND name = 'FK_teams_member_user'
      )
        ALTER TABLE dbo.teams_member ADD CONSTRAINT FK_teams_member_user
          FOREIGN KEY (team_member_id) REFERENCES dbo.users(id);
      IF NOT EXISTS (
        SELECT 1 FROM sys.indexes
        WHERE name = 'UX_teams_member_active_user' AND object_id = OBJECT_ID('dbo.teams_member')
      )
        CREATE UNIQUE INDEX UX_teams_member_active_user
          ON dbo.teams_member(team_member_id) WHERE is_active = 1;
      IF NOT EXISTS (
        SELECT 1 FROM sys.indexes
        WHERE name = 'IX_teams_member_team_id' AND object_id = OBJECT_ID('dbo.teams_member')
      )
        CREATE INDEX IX_teams_member_team_id ON dbo.teams_member(team_id);
      IF OBJECT_ID('dbo.trg_teams_member_no_cycle', 'TR') IS NOT NULL
        DROP TRIGGER dbo.trg_teams_member_no_cycle;
    `);
    await createTeamMemberTrigger(transaction);

    await new sql.Request(transaction)
      .input('version', sql.NVarChar(100), MIGRATION_VERSION)
      .query('INSERT INTO dbo.schema_migrations (version) VALUES (@version)');
    await transaction.commit();
  } catch (error) {
    try {
      await transaction.rollback();
    } catch (rollbackError) {
      const originalMessage = error instanceof Error ? error.message : String(error);
      const rollbackMessage = rollbackError instanceof Error ? rollbackError.message : String(rollbackError);
      throw new Error(`Business ID migration failed: ${originalMessage}; rollback failed: ${rollbackMessage}`);
    }
    throw error;
  }
}
