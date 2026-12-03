# Development conventions

## Database identifiers

- Use lowercase `snake_case` for table and column names, not PascalCase.
- Use `id INT IDENTITY(1,1)` as each table's internal primary key. Keep business identifiers separate: `projects.project_id` uses `P` plus nine digits, `project_tasks.task_id` uses `T` plus nine digits, and `teams.team_id` uses `TM` plus eight digits. Keep these IDs immutable after creation.
- Reference users with `user_id` columns that point to `users.id`. `users` keeps only its internal `id` key; `google_sub` uniquely identifies the Google account.
- Keep project master data in `projects` and work items in `project_tasks`; use `project_id VARCHAR(10)` references to `projects.project_id`, and `task_assignees.task_id` references `project_tasks.task_id`. Keep Excel codes such as `1.48` in `project_tasks.task_code`.
- Store team leaders in `teams.leader_id` referencing `users.id`; connect members through `teams_member.team_id` → `teams.team_id` and `teams_member.team_member_id` → `users.id`. A child team's leader is a member of its parent team, allowing recursive visibility without a `parent_team_id` column or `team_id` on project tasks.
- Keep project access separate from assignment: `project_members` grants project access; `task_assignees` records responsibility. Team scope only inherits access already granted to users.
- Store every HTTP request in `activity_logs`, project/task change history in `project_logs`, and HTTP 4xx/5xx responses in `error_logs`. Redact credentials and OAuth callback values before persisting request data.
- Apply new schema changes through versioned scripts in `backend/db/migrations`; do not rewrite an applied migration. Back up the database before applying a migration, and never infer user IDs from legacy text.
- Update the schema, backend/frontend types, SQL queries, seed data, and UI labels together when renaming a field.
- Keep schema initialization idempotent and preserve existing data when adding columns or constraints.
