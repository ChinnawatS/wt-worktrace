import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { STATUSES, CATEGORIES, PCT } from '../../../utils/constants';
import { projectsApi } from '../../../api/axiosClient';
import type { Project, ProjectMember, TaskForm, TaskInput } from '../../../types';
import BackdropDialog from '../../../components/common/BackdropDialog';

interface Props {
  initial: TaskForm;
  projects: Project[];
  onClose: () => void;
  onSave: (taskId: string | undefined, body: TaskInput) => void;
}

export default function TaskFormModal({ initial, projects, onClose, onSave }: Props) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const [form, setForm] = useState<TaskForm>(initial);
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [membersLoadFailed, setMembersLoadFailed] = useState(false);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  useEffect(() => {
    let active = true;
    setMembersLoadFailed(false);
    if (!form.project_id) {
      setMembers([]);
      return () => { active = false; };
    }
    projectsApi.members(form.project_id).then((rows) => {
      if (active) setMembers(rows);
    }).catch((error) => {
      if (!active) return;
      console.error('Failed to load project members', error);
      setMembers([]);
      setMembersLoadFailed(true);
    });
    return () => { active = false; };
  }, [form.project_id]);
  const set = (k: keyof TaskForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [k]: e.target.value });

  const submit = () => {
    if (!form.title.trim()) return alert('Title required');
    const { task_id, ...body } = form;
    onSave(task_id, {
      ...body,
      percent_complete: PCT[form.status] ?? 0,
      mandays: form.mandays === '' ? null : Number(form.mandays),
    });
  };

  return (
    <BackdropDialog className="dialog task-dialog" ref={dialog} aria-labelledby={headingId} onClose={onClose}>
        <h3 id={headingId}>{form.task_id ? t('edit_task') : t('add_task')}</h3>
        <div className="grid">
          <label>{t('cols.project')}<select value={form.project_id} onChange={set('project_id')}>{projects.map((project) => <option key={project.project_id} value={project.project_id}>{project.project_name}</option>)}</select></label>
          <label>{t('cols.phase')}<input value={form.phase} onChange={set('phase')} /></label>
          <label>{t('cols.task_code')}<input value={form.task_code} onChange={set('task_code')} /></label>
          <label>{t('cols.category')}<select value={form.category} onChange={set('category')}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>Start<input type="date" value={form.start_date} onChange={set('start_date')} /></label>
          <label>End<input type="date" value={form.end_date} onChange={set('end_date')} /></label>
          <label className="full">{t('cols.title')}<input value={form.title} onChange={set('title')} /></label>
          <label className="full">{t('cols.description')}<textarea rows={3} value={form.description} onChange={set('description')} /></label>
          <label className="full">{t('cols.assigned_to')}
            <select multiple value={form.assignee_ids.map(String)} onChange={(event) => {
              const assignee_ids = Array.from(event.currentTarget.selectedOptions, (option) => Number(option.value));
              setForm({ ...form, assignee_ids });
            }}>
              {members.map((member) => (
                <option key={member.user_id} value={member.user_id}>{member.name || member.email}</option>
              ))}
            </select>
            {membersLoadFailed
              ? <small role="alert">{t('project_members_load_error')}</small>
              : members.length === 0 && <small>{t('no_project_members')}</small>}
          </label>
          <label>{t('cols.status')}<select value={form.status} onChange={set('status')}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label>{t('cols.mandays')}<input type="number" step="0.25" value={form.mandays} onChange={set('mandays')} /></label>
          <label className="full">{t('cols.note')}<input value={form.note} onChange={set('note')} /></label>
        </div>
        <div className="dialog-actions">
          <button onClick={() => dialog.current?.close()}>{t('cancel')}</button>
          <button className="primary" onClick={submit}>{t('save')}</button>
        </div>
    </BackdropDialog>
  );
}
