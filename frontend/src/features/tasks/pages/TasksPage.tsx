import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { projectsApi, tasksApi } from '../../../api/axiosClient';
import { STATUSES } from '../../../utils/constants';
import type { Project, Task, TaskForm, TaskInput } from '../../../types';
import TaskTable from '../components/TaskTable';
import TaskFormModal from '../components/TaskFormModal';
import { useAuth } from '../../../store/authStore';

const empty: TaskForm = {
  project_id: '', phase: '', task_code: '', start_date: '', end_date: '',
  category: 'Feature', title: '', description: '',
  assignee_ids: [], status: 'Not Started', mandays: '', note: '',
};

export default function TasksPage() {
  const { t } = useTranslation();
  const { viewingAs } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [project, setProject] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [form, setForm] = useState<TaskForm | null>(null);

  useEffect(() => { projectsApi.list().then(setProjects).catch(console.error); }, []);
  const load = () => tasksApi.list({ project_id: project, status, q }).then(setTasks).catch(console.error);
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [project, status]);

  const save = async (taskId: string | undefined, body: TaskInput) => {
    if (taskId) await tasksApi.update(taskId, body);
    else await tasksApi.create(body);
    setForm(null); load();
  };
  const del = async (taskId: string) => { if (confirm(t('confirm_delete'))) { await tasksApi.remove(taskId); load(); } };
  const calendar = async (taskId: string) => {
    try { const r = await tasksApi.addToCalendar(taskId); if (r?.htmlLink) window.open(r.htmlLink, '_blank'); }
    catch (e) { alert((e as Error).message); }
  };

  const toForm = (x: Task): TaskForm => ({
    task_id: x.task_id, project_id: x.project_id, phase: x.phase || '', task_code: x.task_code || '',
    start_date: (x.start_date || '').slice(0, 10), end_date: (x.end_date || '').slice(0, 10),
    category: x.category, title: x.title, description: x.description || '',
    assignee_ids: x.assignees.map((assignee) => assignee.user_id), status: x.status,
    mandays: x.mandays ?? '', note: x.note || '',
  });

  return (
    <>
      <h1 className="page-title">{t('nav.tasks')}</h1>
      <div className="surface toolbar">
        <select value={project} onChange={(e) => setProject(e.target.value)}>
          <option value="">{t('all_projects')}</option>
          {projects.map((item) => <option key={item.project_id} value={item.project_id}>{item.project_name}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">{t('all_status')}</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <input placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)}
               onKeyDown={(e) => e.key === 'Enter' && load()} />
        {!viewingAs && <button className="primary" disabled={!projects.length} onClick={() => setForm({
          ...empty,
          project_id: project || projects[0].project_id,
        })}>+ {t('add_task')}</button>}
        <span className="todo">{t('import_excel')} / {t('create_template')} / {t('export_excel')} — {t('soon')}</span>
      </div>

      <div className="surface table-scroll">
        <TaskTable tasks={tasks} readOnly={viewingAs}
                   onEdit={(x) => setForm(toForm(x))} onDelete={del} onCalendar={calendar} />
      </div>

      {form && <TaskFormModal initial={form} projects={projects} onClose={() => setForm(null)} onSave={save} />}
    </>
  );
}
