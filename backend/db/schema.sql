SET XACT_ABORT ON;
BEGIN TRY
BEGIN TRANSACTION;

IF OBJECT_ID('dbo.team_id_sequence', 'SO') IS NULL
  EXEC(N'CREATE SEQUENCE dbo.team_id_sequence AS BIGINT START WITH 1 INCREMENT BY 1 MINVALUE 1 MAXVALUE 99999999 NO CYCLE;');

IF OBJECT_ID('dbo.google_tokens', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.google_tokens (
    id            INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_google_tokens PRIMARY KEY,
    email         NVARCHAR(200) NOT NULL CONSTRAINT UQ_google_tokens_email UNIQUE,
    refresh_token NVARCHAR(MAX) NULL,
    access_token  NVARCHAR(MAX) NULL,
    expiry_date   BIGINT NULL,
    updated_at    DATETIME2 NOT NULL CONSTRAINT DF_google_tokens_updated DEFAULT SYSUTCDATETIME()
  );
END;

IF OBJECT_ID('dbo.users', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.users (
    id             INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_users PRIMARY KEY,
    google_sub     NVARCHAR(255) NOT NULL CONSTRAINT UQ_users_google_sub UNIQUE,
    email          NVARCHAR(320) NOT NULL,
    name           NVARCHAR(200) NULL,
    picture_url    NVARCHAR(2048) NULL,
    email_verified BIT NOT NULL CONSTRAINT DF_users_email_verified DEFAULT 0,
    role            VARCHAR(16) NOT NULL CONSTRAINT DF_users_role DEFAULT 'user',
    created_at     DATETIME2 NOT NULL CONSTRAINT DF_users_created DEFAULT SYSUTCDATETIME(),
    updated_at     DATETIME2 NOT NULL CONSTRAINT DF_users_updated DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_users_role CHECK (role IN ('user', 'admin'))
  );
END;

IF COL_LENGTH('dbo.users', 'last_login_at') IS NOT NULL
BEGIN
  DECLARE @lastLoginDefault sysname;
  SELECT @lastLoginDefault = dc.name
  FROM sys.default_constraints AS dc
  INNER JOIN sys.columns AS c
    ON c.object_id = dc.parent_object_id AND c.column_id = dc.parent_column_id
  WHERE dc.parent_object_id = OBJECT_ID('dbo.users') AND c.name = 'last_login_at';
  IF @lastLoginDefault IS NOT NULL
  BEGIN
    DECLARE @dropLastLoginDefaultSql NVARCHAR(300);
    SET @dropLastLoginDefaultSql = N'ALTER TABLE dbo.users DROP CONSTRAINT ' + QUOTENAME(@lastLoginDefault);
    EXEC sys.sp_executesql @dropLastLoginDefaultSql;
  END;
  EXEC(N'ALTER TABLE dbo.users DROP COLUMN last_login_at');
END;

IF OBJECT_ID('dbo.teams', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.teams (
    id          INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_teams PRIMARY KEY,
    team_id     VARCHAR(10) NOT NULL
      CONSTRAINT DF_teams_team_id DEFAULT ('TM' + RIGHT('00000000' + CONVERT(VARCHAR(8), NEXT VALUE FOR dbo.team_id_sequence), 8)),
    leader_id   INT NOT NULL,
    name        NVARCHAR(150) NOT NULL,
    description NVARCHAR(1000) NULL,
    is_active   BIT NOT NULL CONSTRAINT DF_teams_is_active DEFAULT 1,
    created_at  DATETIME2 NOT NULL CONSTRAINT DF_teams_created DEFAULT SYSUTCDATETIME(),
    updated_at  DATETIME2 NOT NULL CONSTRAINT DF_teams_updated DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_teams_team_id UNIQUE (team_id),
    CONSTRAINT FK_teams_leader FOREIGN KEY (leader_id) REFERENCES dbo.users(id)
  );
END;

IF COL_LENGTH('dbo.teams', 'team_id') IS NULL
  EXEC(N'ALTER TABLE dbo.teams ADD team_id VARCHAR(10) NULL');
IF COL_LENGTH('dbo.teams', 'is_active') IS NULL
  EXEC(N'ALTER TABLE dbo.teams ADD is_active BIT NOT NULL CONSTRAINT DF_teams_is_active DEFAULT 1');
IF COL_LENGTH('dbo.teams', 'created_at') IS NULL
  EXEC(N'ALTER TABLE dbo.teams ADD created_at DATETIME2 NOT NULL CONSTRAINT DF_teams_created DEFAULT SYSUTCDATETIME()');
IF COL_LENGTH('dbo.teams', 'updated_at') IS NULL
  EXEC(N'ALTER TABLE dbo.teams ADD updated_at DATETIME2 NOT NULL CONSTRAINT DF_teams_updated DEFAULT SYSUTCDATETIME()');

EXEC sys.sp_executesql N'
  UPDATE dbo.teams
  SET team_id = ''TM'' + RIGHT(''00000000'' + CONVERT(VARCHAR(8), NEXT VALUE FOR dbo.team_id_sequence), 8)
  WHERE team_id IS NULL;';

DECLARE @nextTeamId BIGINT;
EXEC sys.sp_executesql
  N'SELECT @next_id = ISNULL(MAX(TRY_CONVERT(BIGINT, SUBSTRING(team_id, 3, 8))), 0) + 1 FROM dbo.teams;',
  N'@next_id BIGINT OUTPUT', @next_id = @nextTeamId OUTPUT;
DECLARE @restartTeamSequence NVARCHAR(100);
SET @restartTeamSequence = N'ALTER SEQUENCE dbo.team_id_sequence RESTART WITH ' + CONVERT(NVARCHAR(20), @nextTeamId);
EXEC sys.sp_executesql @restartTeamSequence;

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.teams') AND name = 'team_id' AND is_nullable = 1
)
  EXEC sys.sp_executesql N'ALTER TABLE dbo.teams ALTER COLUMN team_id VARCHAR(10) NOT NULL;';

IF NOT EXISTS (
  SELECT 1 FROM sys.default_constraints AS dc
  INNER JOIN sys.columns AS c ON c.object_id = dc.parent_object_id AND c.column_id = dc.parent_column_id
  WHERE dc.parent_object_id = OBJECT_ID('dbo.teams') AND c.name = 'team_id'
)
  EXEC sys.sp_executesql N'ALTER TABLE dbo.teams ADD CONSTRAINT DF_teams_team_id
    DEFAULT (''TM'' + RIGHT(''00000000'' + CONVERT(VARCHAR(8), NEXT VALUE FOR dbo.team_id_sequence), 8)) FOR team_id;';

IF NOT EXISTS (
  SELECT 1 FROM sys.key_constraints
  WHERE parent_object_id = OBJECT_ID('dbo.teams') AND name = 'UQ_teams_team_id'
)
  EXEC sys.sp_executesql N'ALTER TABLE dbo.teams ADD CONSTRAINT UQ_teams_team_id UNIQUE (team_id);';

IF NOT EXISTS (
  SELECT 1 FROM sys.foreign_keys
  WHERE name = 'FK_teams_leader' AND parent_object_id = OBJECT_ID('dbo.teams')
)
  ALTER TABLE dbo.teams ADD CONSTRAINT FK_teams_leader FOREIGN KEY (leader_id) REFERENCES dbo.users(id);

IF OBJECT_ID('dbo.team_members', 'U') IS NULL
BEGIN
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

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.teams_member')
    AND name = 'team_id'
    AND TYPE_NAME(user_type_id) = 'int'
)
BEGIN
  IF EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_teams_member_team' AND parent_object_id = OBJECT_ID('dbo.teams_member')
  )
    ALTER TABLE dbo.teams_member DROP CONSTRAINT FK_teams_member_team;

  IF EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'IX_teams_member_team_id' AND object_id = OBJECT_ID('dbo.teams_member')
  )
    DROP INDEX IX_teams_member_team_id ON dbo.teams_member;

  IF COL_LENGTH('dbo.teams_member', 'team_code') IS NULL
    EXEC(N'ALTER TABLE dbo.teams_member ADD team_code VARCHAR(10) NULL');

  EXEC sys.sp_executesql N'
    UPDATE member
    SET team_code = team.team_id
    FROM dbo.teams_member AS member
    INNER JOIN dbo.teams AS team ON team.id = member.team_id;';

  DECLARE @unmappedTeamMember BIT = 0;
  EXEC sys.sp_executesql
    N'IF EXISTS (SELECT 1 FROM dbo.teams_member WHERE team_code IS NULL) SET @unmapped = 1;',
    N'@unmapped BIT OUTPUT', @unmapped = @unmappedTeamMember OUTPUT;
  IF @unmappedTeamMember = 1
    THROW 51010, 'Could not map an existing team membership to teams.team_id.', 1;

  EXEC(N'ALTER TABLE dbo.teams_member DROP COLUMN team_id');
  EXEC sys.sp_rename N'dbo.teams_member.team_code', N'team_id', N'COLUMN';
  EXEC(N'ALTER TABLE dbo.teams_member ALTER COLUMN team_id VARCHAR(10) NOT NULL');
END;

IF COL_LENGTH('dbo.teams_member', 'is_active') IS NULL
  EXEC(N'ALTER TABLE dbo.teams_member ADD is_active BIT NOT NULL CONSTRAINT DF_teams_member_is_active DEFAULT 1');

IF COL_LENGTH('dbo.teams_member', 'created_at') IS NULL
BEGIN
  EXEC(N'ALTER TABLE dbo.teams_member ADD created_at DATETIME2 NULL');
  IF COL_LENGTH('dbo.teams_member', 'joined_at') IS NOT NULL
    EXEC(N'UPDATE dbo.teams_member SET created_at = joined_at WHERE created_at IS NULL');
  EXEC(N'UPDATE dbo.teams_member SET created_at = SYSUTCDATETIME() WHERE created_at IS NULL');
  EXEC(N'ALTER TABLE dbo.teams_member ALTER COLUMN created_at DATETIME2 NOT NULL');
  EXEC(N'ALTER TABLE dbo.teams_member ADD CONSTRAINT DF_teams_member_created DEFAULT SYSUTCDATETIME() FOR created_at');
END;

IF COL_LENGTH('dbo.teams_member', 'updated_at') IS NULL
  EXEC(N'ALTER TABLE dbo.teams_member ADD updated_at DATETIME2 NOT NULL CONSTRAINT DF_teams_member_updated DEFAULT SYSUTCDATETIME()');

IF COL_LENGTH('dbo.teams_member', 'joined_at') IS NOT NULL
BEGIN
  DECLARE @joinedAtDefault sysname;
  SELECT @joinedAtDefault = dc.name
  FROM sys.default_constraints AS dc
  INNER JOIN sys.columns AS c
    ON c.object_id = dc.parent_object_id AND c.column_id = dc.parent_column_id
  WHERE dc.parent_object_id = OBJECT_ID('dbo.teams_member') AND c.name = 'joined_at';
  IF @joinedAtDefault IS NOT NULL
  BEGIN
    DECLARE @dropJoinedAtDefaultSql NVARCHAR(300);
    SET @dropJoinedAtDefaultSql = N'ALTER TABLE dbo.teams_member DROP CONSTRAINT ' + QUOTENAME(@joinedAtDefault);
    EXEC sys.sp_executesql @dropJoinedAtDefaultSql;
  END;
  EXEC(N'ALTER TABLE dbo.teams_member DROP COLUMN joined_at');
END;

IF EXISTS (
  SELECT 1 FROM sys.key_constraints
  WHERE parent_object_id = OBJECT_ID('dbo.teams_member') AND name = 'UQ_teams_member_user'
)
  ALTER TABLE dbo.teams_member DROP CONSTRAINT UQ_teams_member_user;

IF COL_LENGTH('dbo.teams', 'parent_team_id') IS NOT NULL
BEGIN
  DECLARE @teamLeaderConflict BIT = 0;
  EXEC sys.sp_executesql
    N'IF EXISTS (
        SELECT 1
        FROM dbo.teams AS child
        INNER JOIN dbo.teams AS parent ON parent.id = child.parent_team_id
        INNER JOIN dbo.teams_member AS member ON member.team_member_id = child.leader_id AND member.is_active = 1
        WHERE child.parent_team_id IS NOT NULL AND member.team_id <> parent.team_id
      ) SET @has_conflict = 1;',
    N'@has_conflict BIT OUTPUT', @has_conflict = @teamLeaderConflict OUTPUT;
  IF @teamLeaderConflict = 1
    THROW 51011, 'Move conflicting team leaders before migrating the existing team hierarchy.', 1;

  EXEC sys.sp_executesql N'
    INSERT INTO dbo.teams_member (team_id, team_member_id, is_active)
    SELECT parent.team_id, child.leader_id, 1
    FROM dbo.teams AS child
    INNER JOIN dbo.teams AS parent ON parent.id = child.parent_team_id
    WHERE child.parent_team_id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM dbo.teams_member AS member
        WHERE member.team_member_id = child.leader_id AND member.is_active = 1
      );';

  IF EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_teams_parent' AND parent_object_id = OBJECT_ID('dbo.teams')
  )
    ALTER TABLE dbo.teams DROP CONSTRAINT FK_teams_parent;
  IF EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE name = 'CK_teams_not_own_parent' AND parent_object_id = OBJECT_ID('dbo.teams')
  )
    ALTER TABLE dbo.teams DROP CONSTRAINT CK_teams_not_own_parent;
  IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_teams_parent_team_id' AND object_id = OBJECT_ID('dbo.teams'))
    DROP INDEX IX_teams_parent_team_id ON dbo.teams;
  EXEC(N'ALTER TABLE dbo.teams DROP COLUMN parent_team_id');
END;

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_teams_parent_team_id' AND object_id = OBJECT_ID('dbo.teams'))
  DROP INDEX IX_teams_parent_team_id ON dbo.teams;
IF OBJECT_ID('dbo.trg_teams_parent_no_cycle', 'TR') IS NOT NULL
  DROP TRIGGER dbo.trg_teams_parent_no_cycle;

IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.teams') AND name = 'team_id' AND column_id <> 2
)
OR EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID('dbo.teams_member') AND name = 'team_id' AND column_id <> 2
)
BEGIN
  IF EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_teams_member_team' AND parent_object_id = OBJECT_ID('dbo.teams_member'))
    ALTER TABLE dbo.teams_member DROP CONSTRAINT FK_teams_member_team;
  IF EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_teams_member_user' AND parent_object_id = OBJECT_ID('dbo.teams_member'))
    ALTER TABLE dbo.teams_member DROP CONSTRAINT FK_teams_member_user;
  IF OBJECT_ID('dbo.tasks', 'U') IS NOT NULL
     AND EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_tasks_teams' AND parent_object_id = OBJECT_ID('dbo.tasks'))
    ALTER TABLE dbo.tasks DROP CONSTRAINT FK_tasks_teams;
  IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_teams_member_active_user' AND object_id = OBJECT_ID('dbo.teams_member'))
    DROP INDEX UX_teams_member_active_user ON dbo.teams_member;
  IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_teams_member_team_id' AND object_id = OBJECT_ID('dbo.teams_member'))
    DROP INDEX IX_teams_member_team_id ON dbo.teams_member;

  EXEC sys.sp_executesql N'
    SELECT id, team_id, leader_id, name, description, is_active, created_at, updated_at
    INTO #teams_copy FROM dbo.teams;
    SELECT id, team_id, team_member_id, is_active, created_at, updated_at
    INTO #teams_member_copy FROM dbo.teams_member;

    DROP TABLE dbo.teams_member;
    DROP TABLE dbo.teams;

    CREATE TABLE dbo.teams (
      id          INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_teams PRIMARY KEY,
      team_id     VARCHAR(10) NOT NULL
        CONSTRAINT DF_teams_team_id DEFAULT (''TM'' + RIGHT(''00000000'' + CONVERT(VARCHAR(8), NEXT VALUE FOR dbo.team_id_sequence), 8)),
      leader_id   INT NOT NULL,
      name        NVARCHAR(150) NOT NULL,
      description NVARCHAR(1000) NULL,
      is_active   BIT NOT NULL CONSTRAINT DF_teams_is_active DEFAULT 1,
      created_at  DATETIME2 NOT NULL CONSTRAINT DF_teams_created DEFAULT SYSUTCDATETIME(),
      updated_at  DATETIME2 NOT NULL CONSTRAINT DF_teams_updated DEFAULT SYSUTCDATETIME(),
      CONSTRAINT UQ_teams_team_id UNIQUE (team_id),
      CONSTRAINT FK_teams_leader FOREIGN KEY (leader_id) REFERENCES dbo.users(id)
    );
    SET IDENTITY_INSERT dbo.teams ON;
    INSERT INTO dbo.teams (id, team_id, leader_id, name, description, is_active, created_at, updated_at)
    SELECT id, team_id, leader_id, name, description, is_active, created_at, updated_at FROM #teams_copy;
    SET IDENTITY_INSERT dbo.teams OFF;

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
    SELECT id, team_id, team_member_id, is_active, created_at, updated_at FROM #teams_member_copy;
    SET IDENTITY_INSERT dbo.teams_member OFF;';
END;

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = 'UX_teams_active_leader' AND object_id = OBJECT_ID('dbo.teams')
)
  EXEC sys.sp_executesql N'CREATE UNIQUE INDEX UX_teams_active_leader ON dbo.teams(leader_id) WHERE is_active = 1;';

IF NOT EXISTS (
  SELECT 1 FROM sys.foreign_keys
  WHERE name = 'FK_teams_member_team' AND parent_object_id = OBJECT_ID('dbo.teams_member')
)
  EXEC sys.sp_executesql N'ALTER TABLE dbo.teams_member ADD CONSTRAINT FK_teams_member_team
    FOREIGN KEY (team_id) REFERENCES dbo.teams(team_id);';

IF NOT EXISTS (
  SELECT 1 FROM sys.foreign_keys
  WHERE name = 'FK_teams_member_user' AND parent_object_id = OBJECT_ID('dbo.teams_member')
)
  ALTER TABLE dbo.teams_member ADD CONSTRAINT FK_teams_member_user
    FOREIGN KEY (team_member_id) REFERENCES dbo.users(id);

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = 'UX_teams_member_active_user' AND object_id = OBJECT_ID('dbo.teams_member')
)
  EXEC sys.sp_executesql N'CREATE UNIQUE INDEX UX_teams_member_active_user
    ON dbo.teams_member(team_member_id) WHERE is_active = 1;';

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = 'IX_teams_member_team_id' AND object_id = OBJECT_ID('dbo.teams_member')
)
  EXEC sys.sp_executesql N'CREATE INDEX IX_teams_member_team_id ON dbo.teams_member(team_id);';

IF OBJECT_ID('dbo.trg_teams_member_no_cycle', 'TR') IS NULL
EXEC(N'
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
    THROW 51012, ''A team leader cannot be an active member of their own team.'', 1;

  DECLARE @cycle_found BIT = 0;
  ;WITH team_hierarchy (root_id, team_id, path, cycle_found) AS (
    SELECT id, id,
      CAST(''|'' + CONVERT(VARCHAR(20), id) + ''|'' AS VARCHAR(MAX)),
      CAST(0 AS BIT)
    FROM dbo.teams
    WHERE is_active = 1
    UNION ALL
    SELECT hierarchy.root_id, child.id,
      CAST(hierarchy.path + CONVERT(VARCHAR(20), child.id) + ''|'' AS VARCHAR(MAX)),
      CAST(CASE
        WHEN CHARINDEX(''|'' + CONVERT(VARCHAR(20), child.id) + ''|'', hierarchy.path) > 0 THEN 1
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
    THROW 51013, ''The team hierarchy cannot contain a cycle.'', 1;
END');

  CREATE TABLE dbo.team_members (
    id         INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_team_members PRIMARY KEY,
    team_id    INT NOT NULL,
    user_id    INT NOT NULL,
    is_active  BIT NOT NULL CONSTRAINT DF_team_members_is_active DEFAULT 1,
    created_at DATETIME2 NOT NULL CONSTRAINT DF_team_members_created DEFAULT SYSUTCDATETIME(),
    updated_at DATETIME2 NOT NULL CONSTRAINT DF_team_members_updated DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_team_members_team FOREIGN KEY (team_id) REFERENCES dbo.teams(id),
    CONSTRAINT FK_team_members_user FOREIGN KEY (user_id) REFERENCES dbo.users(id)
  );

  IF EXISTS (
    SELECT 1
    FROM dbo.teams_member AS member
    LEFT JOIN dbo.teams AS team ON team.team_id = member.team_id
    WHERE team.id IS NULL
  )
    THROW 51014, 'Could not map an existing team membership to teams.id.', 1;

  INSERT INTO dbo.team_members (team_id, user_id, is_active, created_at, updated_at)
  SELECT team.id, member.team_member_id, member.is_active, member.created_at, member.updated_at
  FROM dbo.teams_member AS member
  INNER JOIN dbo.teams AS team ON team.team_id = member.team_id;

  IF OBJECT_ID('dbo.trg_teams_member_no_cycle', 'TR') IS NOT NULL
    DROP TRIGGER dbo.trg_teams_member_no_cycle;
  DROP TABLE dbo.teams_member;
END;

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = 'UX_team_members_active_user' AND object_id = OBJECT_ID('dbo.team_members')
)
  CREATE UNIQUE INDEX UX_team_members_active_user
    ON dbo.team_members(user_id) WHERE is_active = 1;

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = 'IX_team_members_team_id' AND object_id = OBJECT_ID('dbo.team_members')
)
  CREATE INDEX IX_team_members_team_id ON dbo.team_members(team_id);

IF OBJECT_ID('dbo.trg_team_members_no_cycle', 'TR') IS NULL
EXEC(N'
CREATE TRIGGER dbo.trg_team_members_no_cycle
ON dbo.team_members
AFTER INSERT, UPDATE
AS
BEGIN
  SET NOCOUNT ON;

  IF EXISTS (
    SELECT 1
    FROM inserted AS member
    INNER JOIN dbo.teams AS team ON team.id = member.team_id
    WHERE member.is_active = 1 AND team.leader_id = member.user_id
  )
    THROW 51012, ''A team leader cannot be an active member of their own team.'', 1;

  DECLARE @cycle_found BIT = 0;
  ;WITH team_hierarchy (root_id, team_id, path, cycle_found) AS (
    SELECT id, id,
      CAST(''|'' + CONVERT(VARCHAR(20), id) + ''|'' AS VARCHAR(MAX)),
      CAST(0 AS BIT)
    FROM dbo.teams
    WHERE is_active = 1
    UNION ALL
    SELECT hierarchy.root_id, child.id,
      CAST(hierarchy.path + CONVERT(VARCHAR(20), child.id) + ''|'' AS VARCHAR(MAX)),
      CAST(CASE
        WHEN CHARINDEX(''|'' + CONVERT(VARCHAR(20), child.id) + ''|'', hierarchy.path) > 0 THEN 1
        ELSE 0
      END AS BIT)
    FROM team_hierarchy AS hierarchy
    INNER JOIN dbo.teams AS parent ON parent.id = hierarchy.team_id AND parent.is_active = 1
    INNER JOIN dbo.team_members AS member ON member.team_id = parent.id AND member.is_active = 1
    INNER JOIN dbo.teams AS child ON child.leader_id = member.user_id AND child.is_active = 1
    WHERE hierarchy.cycle_found = 0
  )
  SELECT TOP (1) @cycle_found = 1
  FROM team_hierarchy
  WHERE cycle_found = 1
  OPTION (MAXRECURSION 32767);

  IF @cycle_found = 1
    THROW 51013, ''The team hierarchy cannot contain a cycle.'', 1;
END');

IF OBJECT_ID('dbo.activity_logs', 'U') IS NOT NULL
   AND COL_LENGTH('dbo.activity_logs', 'entity_type') IS NOT NULL
   AND OBJECT_ID('dbo.project_logs', 'U') IS NULL
  EXEC sys.sp_rename N'dbo.activity_logs', N'project_logs';

IF OBJECT_ID('dbo.request_activity_logs', 'U') IS NOT NULL
   AND OBJECT_ID('dbo.activity_logs', 'U') IS NULL
  EXEC sys.sp_rename N'dbo.request_activity_logs', N'activity_logs';

IF OBJECT_ID('dbo.request_activity_logs', 'U') IS NOT NULL
   AND OBJECT_ID('dbo.activity_logs', 'U') IS NOT NULL
  THROW 51026, 'Both request log tables exist; refusing to choose which history to keep.', 1;

IF OBJECT_ID('dbo.activity_logs', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.activity_logs (
    id          INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_activity_logs PRIMARY KEY,
    created_at  DATETIME2 NOT NULL CONSTRAINT DF_activity_logs_created DEFAULT SYSUTCDATETIME(),
    method      NVARCHAR(10) NOT NULL,
    type        NVARCHAR(50) NOT NULL CONSTRAINT DF_activity_logs_type DEFAULT N'HTTP Request',
    path        NVARCHAR(2048) NOT NULL,
    user_id     INT NULL,
    user_uid    NVARCHAR(255) NULL,
    user_name   NVARCHAR(200) NULL,
    ip          NVARCHAR(100) NULL,
    req_query   NVARCHAR(MAX) NULL,
    req_params  NVARCHAR(MAX) NULL,
    req_body    NVARCHAR(MAX) NULL,
    status_code INT NULL,
    duration_ms INT NULL,
    error       NVARCHAR(MAX) NULL
  );
END;

IF OBJECT_ID('dbo.error_logs', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.error_logs (
    id          INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_error_logs PRIMARY KEY,
    created_at  DATETIME2 NOT NULL CONSTRAINT DF_error_logs_created DEFAULT SYSUTCDATETIME(),
    method      NVARCHAR(10) NOT NULL,
    path        NVARCHAR(2048) NOT NULL,
    user_id     INT NULL,
    user_uid    NVARCHAR(255) NULL,
    user_name   NVARCHAR(200) NULL,
    ip          NVARCHAR(100) NULL,
    req_query   NVARCHAR(MAX) NULL,
    req_params  NVARCHAR(MAX) NULL,
    req_body    NVARCHAR(MAX) NULL,
    status_code INT NULL,
    duration_ms INT NULL,
    error       NVARCHAR(MAX) NULL
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_activity_logs_created_at' AND object_id = OBJECT_ID('dbo.activity_logs'))
  CREATE INDEX IX_activity_logs_created_at ON dbo.activity_logs(created_at);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_activity_logs_user_id' AND object_id = OBJECT_ID('dbo.activity_logs'))
  CREATE INDEX IX_activity_logs_user_id ON dbo.activity_logs(user_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_error_logs_created_at' AND object_id = OBJECT_ID('dbo.error_logs'))
  CREATE INDEX IX_error_logs_created_at ON dbo.error_logs(created_at);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_error_logs_status_code' AND object_id = OBJECT_ID('dbo.error_logs'))
  CREATE INDEX IX_error_logs_status_code ON dbo.error_logs(status_code);

IF OBJECT_ID('dbo.project_logs', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.project_logs (
    id          INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_project_logs PRIMARY KEY,
    user_id     INT NULL,
    entity_type NVARCHAR(50) NOT NULL,
    entity_id   INT NOT NULL,
    action      NVARCHAR(50) NOT NULL,
    details     NVARCHAR(MAX) NULL,
    created_at  DATETIME2 NOT NULL CONSTRAINT DF_project_logs_created DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_project_logs_user FOREIGN KEY (user_id) REFERENCES dbo.users(id)
  );
END;

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = 'IX_project_logs_created_at' AND object_id = OBJECT_ID('dbo.project_logs')
)
  CREATE INDEX IX_project_logs_created_at ON dbo.project_logs(created_at);
IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = 'IX_project_logs_user_id' AND object_id = OBJECT_ID('dbo.project_logs')
)
  CREATE INDEX IX_project_logs_user_id ON dbo.project_logs(user_id);

IF OBJECT_ID('dbo.projects', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.projects (
    id          INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_projects PRIMARY KEY,
    project     NVARCHAR(50) NOT NULL,
    project_name NVARCHAR(255) NOT NULL,
    description NVARCHAR(MAX) NULL,
    status      NVARCHAR(50) NOT NULL CONSTRAINT DF_projects_status DEFAULT N'Active',
    created_by  INT NULL,
    updated_by  INT NULL,
    is_active   BIT NOT NULL CONSTRAINT DF_projects_is_active DEFAULT 1,
    created_at  DATETIME2 NOT NULL CONSTRAINT DF_projects_created DEFAULT SYSUTCDATETIME(),
    updated_at  DATETIME2 NOT NULL CONSTRAINT DF_projects_updated DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_projects_project UNIQUE (project),
    CONSTRAINT FK_projects_created_by FOREIGN KEY (created_by) REFERENCES dbo.users(id),
    CONSTRAINT FK_projects_updated_by FOREIGN KEY (updated_by) REFERENCES dbo.users(id)
  );
END;

IF OBJECT_ID('dbo.project_task_id_sequence', 'SO') IS NULL
  EXEC(N'CREATE SEQUENCE dbo.project_task_id_sequence AS BIGINT START WITH 1 INCREMENT BY 1 MINVALUE 1 MAXVALUE 999999999 NO CYCLE;');

IF OBJECT_ID('dbo.project_members', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.project_members (
    id          INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_project_members PRIMARY KEY,
    project_id  INT NOT NULL,
    user_id     INT NOT NULL,
    role        NVARCHAR(50) NOT NULL CONSTRAINT DF_project_members_role DEFAULT N'member',
    is_active   BIT NOT NULL CONSTRAINT DF_project_members_is_active DEFAULT 1,
    joined_at   DATETIME2 NOT NULL CONSTRAINT DF_project_members_joined DEFAULT SYSUTCDATETIME(),
    created_at  DATETIME2 NOT NULL CONSTRAINT DF_project_members_created DEFAULT SYSUTCDATETIME(),
    updated_at  DATETIME2 NOT NULL CONSTRAINT DF_project_members_updated DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_project_members_project FOREIGN KEY (project_id) REFERENCES dbo.projects(id),
    CONSTRAINT FK_project_members_user FOREIGN KEY (user_id) REFERENCES dbo.users(id),
    CONSTRAINT CK_project_members_role CHECK (role IN (N'admin', N'member', N'viewer'))
  );
END;

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = 'UX_project_members_active' AND object_id = OBJECT_ID('dbo.project_members')
)
  CREATE UNIQUE INDEX UX_project_members_active
    ON dbo.project_members(project_id, user_id) WHERE is_active = 1;

IF OBJECT_ID('dbo.project_tasks', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.project_tasks (
    id               INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_project_tasks PRIMARY KEY,
    task_id          VARCHAR(10) NOT NULL
      CONSTRAINT DF_project_tasks_task_id DEFAULT (
        'T' + RIGHT('000000000' + CONVERT(VARCHAR(9), NEXT VALUE FOR dbo.project_task_id_sequence), 9)),
    project_id       INT NOT NULL,
    task_code        NVARCHAR(50) NULL,
    phase            NVARCHAR(200) NULL,
    start_date       DATE NULL,
    end_date         DATE NULL,
    category         NVARCHAR(50) NULL,
    title            NVARCHAR(500) NOT NULL,
    description      NVARCHAR(MAX) NULL,
    status           NVARCHAR(50) NULL,
    percent_complete DECIMAL(5,2) NOT NULL CONSTRAINT DF_project_tasks_percent DEFAULT 0,
    mandays          DECIMAL(6,2) NULL,
    note             NVARCHAR(MAX) NULL,
    sort_order       INT NOT NULL CONSTRAINT DF_project_tasks_sort DEFAULT 0,
    created_by       INT NULL,
    updated_by       INT NULL,
    is_active        BIT NOT NULL CONSTRAINT DF_project_tasks_is_active DEFAULT 1,
    created_at       DATETIME2 NOT NULL CONSTRAINT DF_project_tasks_created DEFAULT SYSUTCDATETIME(),
    updated_at       DATETIME2 NOT NULL CONSTRAINT DF_project_tasks_updated DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_project_tasks_task_id UNIQUE (task_id),
    CONSTRAINT FK_project_tasks_project FOREIGN KEY (project_id) REFERENCES dbo.projects(id),
    CONSTRAINT FK_project_tasks_created_by FOREIGN KEY (created_by) REFERENCES dbo.users(id),
    CONSTRAINT FK_project_tasks_updated_by FOREIGN KEY (updated_by) REFERENCES dbo.users(id)
  );
END;

IF OBJECT_ID('dbo.task_assignees', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.task_assignees (
    id               INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_task_assignees PRIMARY KEY,
    project_task_id  INT NOT NULL,
    user_id          INT NOT NULL,
    assigned_by      INT NOT NULL,
    assigned_at      DATETIME2 NOT NULL CONSTRAINT DF_task_assignees_assigned DEFAULT SYSUTCDATETIME(),
    is_active        BIT NOT NULL CONSTRAINT DF_task_assignees_is_active DEFAULT 1,
    CONSTRAINT FK_task_assignees_task FOREIGN KEY (project_task_id) REFERENCES dbo.project_tasks(id),
    CONSTRAINT FK_task_assignees_user FOREIGN KEY (user_id) REFERENCES dbo.users(id),
    CONSTRAINT FK_task_assignees_assigned_by FOREIGN KEY (assigned_by) REFERENCES dbo.users(id)
  );
END;

IF OBJECT_ID('dbo.schema_migrations', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.schema_migrations (
    version     NVARCHAR(100) NOT NULL CONSTRAINT PK_schema_migrations PRIMARY KEY,
    applied_at  DATETIME2 NOT NULL CONSTRAINT DF_schema_migrations_applied DEFAULT SYSUTCDATETIME()
  );
END;

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = 'UX_task_assignees_active' AND object_id = OBJECT_ID('dbo.task_assignees')
)
  CREATE UNIQUE INDEX UX_task_assignees_active
    ON dbo.task_assignees(project_task_id, user_id) WHERE is_active = 1;

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = 'IX_project_tasks_project_id' AND object_id = OBJECT_ID('dbo.project_tasks')
)
  CREATE INDEX IX_project_tasks_project_id ON dbo.project_tasks(project_id, is_active, sort_order);

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = 'IX_task_assignees_user_id' AND object_id = OBJECT_ID('dbo.task_assignees')
)
  CREATE INDEX IX_task_assignees_user_id ON dbo.task_assignees(user_id, is_active);

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = 'IX_activity_events_created_at' AND object_id = OBJECT_ID('dbo.project_logs')
)
  CREATE INDEX IX_activity_events_created_at ON dbo.project_logs(created_at);

IF OBJECT_ID('dbo.tasks', 'U') IS NOT NULL
  EXEC sys.sp_executesql N'
    INSERT INTO dbo.projects (project, project_name, description, created_by, updated_by, created_at, updated_at)
    SELECT DISTINCT source.project, source.project, NULL, NULL, NULL, SYSUTCDATETIME(), SYSUTCDATETIME()
    FROM dbo.tasks AS source
    WHERE NOT EXISTS (SELECT 1 FROM dbo.projects AS target WHERE target.project = source.project);';

IF (OBJECT_ID('dbo.tasks', 'U') IS NULL AND OBJECT_ID('dbo.task_details', 'U') IS NOT NULL)
   OR (OBJECT_ID('dbo.tasks', 'U') IS NOT NULL AND OBJECT_ID('dbo.task_details', 'U') IS NULL)
  THROW 51021, 'Legacy tasks and task_details must both exist before migration cleanup.', 1;

IF NOT EXISTS (SELECT 1 FROM dbo.projects WHERE project = N'CDS')
  INSERT INTO dbo.projects (project, project_name) VALUES (N'CDS', N'CDS');
IF NOT EXISTS (SELECT 1 FROM dbo.projects WHERE project = N'TSS')
  INSERT INTO dbo.projects (project, project_name) VALUES (N'TSS', N'TSS');

IF NOT EXISTS (SELECT 1 FROM dbo.schema_migrations WHERE version = N'project-model-v1')
BEGIN
  IF OBJECT_ID('dbo.tasks', 'U') IS NOT NULL
     AND OBJECT_ID('dbo.task_details', 'U') IS NOT NULL
    EXEC sys.sp_executesql N'
      IF EXISTS (SELECT 1 FROM dbo.project_tasks)
        THROW 51022, ''Canonical project_tasks already contain rows; refusing to discard an unmigrated legacy copy.'', 1;

      IF EXISTS (
        SELECT 1 FROM dbo.tasks AS source
        LEFT JOIN dbo.task_details AS detail ON detail.task_id = source.task_id
        WHERE detail.id IS NULL
      ) OR EXISTS (
        SELECT 1 FROM dbo.task_details AS detail
        LEFT JOIN dbo.tasks AS source ON source.task_id = detail.task_id
        WHERE source.id IS NULL
      )
        THROW 51023, ''Every legacy task must have exactly one task_details row before migration.'', 1;

      IF EXISTS (
        SELECT 1 FROM dbo.tasks AS source
        INNER JOIN dbo.task_details AS detail ON detail.task_id = source.task_id
        WHERE TRY_CONVERT(BIGINT, SUBSTRING(source.task_id, 2, 9)) IS NULL
      )
        THROW 51020, ''Could not convert a legacy task_id to the new T + 9 digit format.'', 1;

      SELECT
        ''T'' + RIGHT(''000000000'' + CONVERT(VARCHAR(9), TRY_CONVERT(BIGINT, SUBSTRING(source.task_id, 2, 9))), 9) AS task_id,
        source.project,
        detail.task_code, detail.phase, detail.start_date, detail.end_date, detail.category,
        detail.title, detail.description, detail.status, detail.percent_complete, detail.mandays,
        detail.note, detail.sort_order, source.is_active
      INTO #expected_project_tasks
      FROM dbo.tasks AS source
      INNER JOIN dbo.task_details AS detail ON detail.task_id = source.task_id;

      INSERT INTO dbo.project_tasks
        (task_id, project_id, task_code, phase, start_date, end_date, category, title, description,
         status, percent_complete, mandays, note, sort_order, created_by, updated_by, is_active, created_at, updated_at)
      SELECT
        expected.task_id, project.id, expected.task_code, expected.phase, expected.start_date,
        expected.end_date, expected.category, expected.title, expected.description, expected.status,
        expected.percent_complete, expected.mandays, expected.note, expected.sort_order,
        NULL, NULL, expected.is_active, SYSUTCDATETIME(), SYSUTCDATETIME()
      FROM #expected_project_tasks AS expected
      INNER JOIN dbo.projects AS project ON project.project = expected.project;

      IF EXISTS (
        SELECT task_id, project, task_code, phase, start_date, end_date, category, title, description,
               status, percent_complete, mandays, note, sort_order, is_active
        FROM #expected_project_tasks
        EXCEPT
        SELECT task.task_id, project.project, task.task_code, task.phase, task.start_date, task.end_date,
               task.category, task.title, task.description, task.status, task.percent_complete,
               task.mandays, task.note, task.sort_order, task.is_active
        FROM dbo.project_tasks AS task
        INNER JOIN dbo.projects AS project ON project.id = task.project_id
      ) OR EXISTS (
        SELECT task.task_id, project.project, task.task_code, task.phase, task.start_date, task.end_date,
               task.category, task.title, task.description, task.status, task.percent_complete,
               task.mandays, task.note, task.sort_order, task.is_active
        FROM dbo.project_tasks AS task
        INNER JOIN dbo.projects AS project ON project.id = task.project_id
        EXCEPT
        SELECT task_id, project, task_code, phase, start_date, end_date, category, title, description,
               status, percent_complete, mandays, note, sort_order, is_active
        FROM #expected_project_tasks
      )
        THROW 51025, ''Migrated project_tasks do not exactly match the legacy work-item data.'', 1;';

  INSERT INTO dbo.schema_migrations (version) VALUES (N'project-model-v1');
END;

IF OBJECT_ID('dbo.tasks', 'U') IS NOT NULL
  EXEC sys.sp_executesql N'
    IF EXISTS (SELECT 1 FROM dbo.tasks)
       AND NOT EXISTS (SELECT 1 FROM dbo.project_tasks)
      THROW 51024, ''Refusing to drop legacy task rows because project_tasks is empty.'', 1;';

DECLARE @nextProjectTaskId BIGINT;
SELECT @nextProjectTaskId =
  ISNULL(MAX(TRY_CONVERT(BIGINT, SUBSTRING(task_id, 2, 9))), 0) + 1
FROM dbo.project_tasks;
DECLARE @restartProjectTaskSequence NVARCHAR(120);
SET @restartProjectTaskSequence =
  N'ALTER SEQUENCE dbo.project_task_id_sequence RESTART WITH ' + CONVERT(NVARCHAR(20), @nextProjectTaskId);
EXEC sys.sp_executesql @restartProjectTaskSequence;

IF OBJECT_ID('dbo.task_details', 'U') IS NOT NULL
  EXEC(N'DROP TABLE dbo.task_details;');
IF OBJECT_ID('dbo.tasks', 'U') IS NOT NULL
  EXEC(N'DROP TABLE dbo.tasks;');
IF OBJECT_ID('dbo.task_id_sequence', 'SO') IS NOT NULL
  EXEC(N'DROP SEQUENCE dbo.task_id_sequence;');

COMMIT TRANSACTION;
END TRY
BEGIN CATCH
  IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
  THROW;
END CATCH;
