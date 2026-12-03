import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from './api.js';
import { useAuth, GoogleSignIn } from './auth.jsx';

const STATUSES = ['Complete', 'In Process', 'Pending', 'Not Started', 'Canceled'];
const CATEGORIES = ['Feature','Enhancement','Bug','Refactor','Migration','Support','Docs','Training','Meeting','Deploy'];
const PCT = { Complete: 100, 'In Process': 50 };
const statusClass = (s) => 'st-' + (s || '').toLowerCase().replace(/\s+/g, '-');

function LangSwitch() {
  const { i18n } = useTranslation();
  const set = (lng) => { i18n.changeLanguage(lng); localStorage.setItem('wt_lang', lng); };
  return (
    <div className="lang">
      <button className={i18n.language === 'th' ? 'on' : ''} onClick={() => set('th')}>TH</button>
      <button className={i18n.language === 'en' ? 'on' : ''} onClick={() => set('en')}>EN</button>
    </div>
  );
}

function Login() {
  const { t } = useTranslation();
  return (
    <div className="login">
      <div className="login-card">
        <h1>WT Worktrace</h1>
        <h2>{t('login_title')}</h2>
        <p>{t('login_subtitle')}</p>
        <GoogleSignIn />
      </div>
    </div>
  );
}

const empty = { project: 'CDS', phase: '', task_id: '', start_date: '', end_date: '',
  category: 'Feature', title: '', description: '', assigned_to: 'Chinnawat DIT',
  status: 'Not Started', mandays: '', note: '' };

export default function App() {
  const { t } = useTranslation();
  const { authed, user, logout } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [project, setProject] = useState('');
  const [q, setQ] = useState('');
  const [form, setForm] = useState(null);

  const load = () => api.listTasks({ project, q }).then(setTasks).catch((e) => console.error(e));
  useEffect(() => { if (authed) load(); /* eslint-disable-next-line */ }, [authed, project]);

  const kpi = useMemo(() => ({
    total: tasks.length,
    complete: tasks.filter((x) => x.status === 'Complete').length,
    mandays: tasks.reduce((s, x) => s + (Number(x.mandays) || 0), 0),
  }), [tasks]);

  if (!authed) return <Login />;

  const save = async () => {
    if (!form.title.trim()) return alert('Title required');
    const body = { ...form, percent_complete: PCT[form.status] ?? 0,
      mandays: form.mandays === '' ? null : Number(form.mandays) };
    if (form.id) await api.updateTask(form.id, body);
    else await api.createTask(body);
    setForm(null); load();
  };
  const del = async (id) => { if (confirm(t('confirm_delete'))) { await api.deleteTask(id); load(); } };

  return (
    <div className="wrap">
      <header>
        <h1>{t('app_title')}</h1>
        <div className="right">
          <LangSwitch />
          <span className="user">{user?.name}</span>
          <button onClick={logout}>{t('logout')}</button>
        </div>
      </header>

      <div className="kpis">
        <div className="kpi"><b>{kpi.total}</b><span>{t('kpi.total')}</span></div>
        <div className="kpi"><b>{kpi.complete}</b><span>{t('kpi.complete')}</span></div>
        <div className="kpi"><b>{kpi.mandays}</b><span>{t('kpi.mandays')}</span></div>
      </div>

      <div className="toolbar">
        <select value={project} onChange={(e) => setProject(e.target.value)}>
          <option value="">{t('all_projects')}</option>
          <option value="CDS">CDS</option>
          <option value="TSS">TSS</option>
        </select>
        <input placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)}
               onKeyDown={(e) => e.key === 'Enter' && load()} />
        <button className="primary" onClick={() => setForm({ ...empty, project: project || 'CDS' })}>+ {t('add_task')}</button>
        <span className="todo">Import / Template / Export — M3 (เร็วๆ นี้)</span>
      </div>

      <table>
        <thead>
          <tr>
            <th>{t('cols.task_id')}</th><th>{t('cols.date_range')}</th><th>{t('cols.category')}</th>
            <th>{t('cols.title')}</th><th>{t('cols.status')}</th><th>{t('cols.percent')}</th>
            <th>{t('cols.mandays')}</th><th></th>
          </tr>
        </thead>
        <tbody>
          {tasks.length === 0 && <tr><td colSpan="8" className="empty">{t('no_tasks')}</td></tr>}
          {tasks.map((x) => (
            <tr key={x.id} className={statusClass(x.status)}>
              <td>{x.task_id}</td>
              <td className="date">{(x.start_date || '').slice(0,10)}{x.end_date ? ' → ' + x.end_date.slice(0,10) : ''}</td>
              <td>{x.category}</td>
              <td title={x.description}><b>{x.title}</b></td>
              <td>{x.status}</td>
              <td>{Number(x.percent_complete)}%</td>
              <td>{x.mandays ?? ''}</td>
              <td className="actions">
                <button onClick={() => setForm({ ...x, start_date: (x.start_date||'').slice(0,10), end_date: (x.end_date||'').slice(0,10), mandays: x.mandays ?? '' })}>✎</button>
                <button onClick={() => del(x.id)}>🗑</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {form && (
        <div className="modal" onClick={(e) => e.target.classList.contains('modal') && setForm(null)}>
          <div className="dialog">
            <h3>{form.id ? 'Edit' : t('add_task')}</h3>
            <div className="grid">
              <label>Project<select value={form.project} onChange={(e)=>setForm({...form,project:e.target.value})}><option>CDS</option><option>TSS</option></select></label>
              <label>Phase<input value={form.phase||''} onChange={(e)=>setForm({...form,phase:e.target.value})} /></label>
              <label>{t('cols.task_id')}<input value={form.task_id||''} onChange={(e)=>setForm({...form,task_id:e.target.value})} /></label>
              <label>{t('cols.category')}<select value={form.category} onChange={(e)=>setForm({...form,category:e.target.value})}>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></label>
              <label>Start<input type="date" value={form.start_date||''} onChange={(e)=>setForm({...form,start_date:e.target.value})} /></label>
              <label>End<input type="date" value={form.end_date||''} onChange={(e)=>setForm({...form,end_date:e.target.value})} /></label>
              <label className="full">{t('cols.title')}<input value={form.title||''} onChange={(e)=>setForm({...form,title:e.target.value})} /></label>
              <label className="full">{t('cols.description')}<textarea rows="3" value={form.description||''} onChange={(e)=>setForm({...form,description:e.target.value})} /></label>
              <label>{t('cols.status')}<select value={form.status} onChange={(e)=>setForm({...form,status:e.target.value})}>{STATUSES.map(s=><option key={s}>{s}</option>)}</select></label>
              <label>{t('cols.mandays')}<input type="number" step="0.25" value={form.mandays} onChange={(e)=>setForm({...form,mandays:e.target.value})} /></label>
              <label className="full">{t('cols.note')}<input value={form.note||''} onChange={(e)=>setForm({...form,note:e.target.value})} /></label>
            </div>
            <div className="dialog-actions">
              <button onClick={() => setForm(null)}>{t('cancel')}</button>
              <button className="primary" onClick={save}>{t('save')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
