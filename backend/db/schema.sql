IF OBJECT_ID('dbo.tasks','U') IS NULL
CREATE TABLE dbo.tasks (
  id               INT IDENTITY(1,1) PRIMARY KEY,
  project          NVARCHAR(50)  NOT NULL,
  phase            NVARCHAR(200) NULL,
  task_id          NVARCHAR(50)  NULL,
  start_date       DATE          NULL,
  end_date         DATE          NULL,
  category         NVARCHAR(50)  NULL,
  title            NVARCHAR(500) NOT NULL,
  description      NVARCHAR(MAX) NULL,
  assigned_to      NVARCHAR(100) NULL,
  status           NVARCHAR(50)  NULL,
  percent_complete DECIMAL(5,2)  NOT NULL CONSTRAINT DF_tasks_pct DEFAULT 0,
  mandays          DECIMAL(6,2)  NULL,
  note             NVARCHAR(MAX) NULL,
  sort_order       INT           NOT NULL CONSTRAINT DF_tasks_sort DEFAULT 0,
  created_at       DATETIME2     NOT NULL CONSTRAINT DF_tasks_created DEFAULT SYSUTCDATETIME(),
  updated_at       DATETIME2     NOT NULL CONSTRAINT DF_tasks_updated DEFAULT SYSUTCDATETIME()
);
