import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { tasksApi } from '../../../api/tasks.api';
import { STATUSES } from '../../../utils/constants';
import type { Task, TaskForm } from '../../../types';
import TaskTable from '../components/TaskTable';
import TaskFormModal from '../components/TaskFormModal';

const empty: TaskForm = {
  project: 'CDS', phase: '', task_id: '', start_date: '', end_date: '',
  category: 'Feature', title: '', description: '', assigned_to: 'Chinnawat DIT',
  status: 'Not Started', mandays: '', note: '',
};

export default function TasksPage() {
  const { t } = useTranslation();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [project, setProject] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [form, setForm] = useState<TaskForm | null>(null);

  const load = () => tasksApi.list({ project, status, q }).then(setTasks).catch(console.error);
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [project, status]);

  const save = async (body: Record<string, unknown>) => {
    if (body.id) await tasksApi.update(body.id as number, body);
    else await tasksApi.create(body);
    setForm(null); load();
  };
  const del = async (id: number) => { if (confirm(t('confirm_delete'))) { await tasksApi.remove(id); load(); } };
  const calendar = async (id: number) => {
    try { const r = await tasksApi.addToCalendar(id); if (r?.htmlLink) window.open(r.htmlLink, '_blank'); }
    catch (e) { alert((e as Error).message); }
  };

  const toForm = (x: Task): TaskForm => ({
    id: x.id, project: x.project, phase: x.phase || '', task_id: x.task_id || '',
    start_date: (x.start_date || '').slice(0, 10), end_date: (x.end_date || '').slice(0, 10),
    category: x.category, title: x.title, description: x.description || '',
    assigned_to: x.assigned_to || 'Chinnawat DIT', status: x.status,
    mandays: x.mandays ?? '', note: x.note || '',
  });

  return (
    <>
      <div className="toolbar">
        <select value={project} onChange={(e) => setProject(e.target.value)}>
          <option value="">{t('all_projects')}</option><option>CDS</option><option>TSS</option>
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">{t('all_status')}</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <input placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)}
               onKeyDown={(e) => e.key === 'Enter' && load()} />
        <button className="primary" onClick={() => setForm({ ...empty, project: project || 'CDS' })}>+ {t('add_task')}</button>
        <span className="todo">{t('import_excel')} / {t('create_template')} / {t('export_excel')} — {t('soon')}</span>
      </div>

      <TaskTable tasks={tasks} onEdit={(x) => setForm(toForm(x))} onDelete={del} onCalendar={calendar} />

      {form && <TaskFormModal initial={form} onClose={() => setForm(null)} onSave={save} />}
    </>
  );
}
