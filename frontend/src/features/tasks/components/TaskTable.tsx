import { useTranslation } from 'react-i18next';
import { statusClass } from '../../../utils/constants';
import type { Task } from '../../../types';

interface Props {
  tasks: Task[];
  onEdit: (t: Task) => void;
  onDelete: (id: number) => void;
  onCalendar: (id: number) => void;
}

export default function TaskTable({ tasks, onEdit, onDelete, onCalendar }: Props) {
  const { t } = useTranslation();
  return (
    <table>
      <thead>
        <tr>
          <th>{t('cols.task_id')}</th><th>{t('cols.date_range')}</th><th>{t('cols.category')}</th>
          <th>{t('cols.title')}</th><th>{t('cols.status')}</th><th>{t('cols.percent')}</th>
          <th>{t('cols.mandays')}</th><th></th>
        </tr>
      </thead>
      <tbody>
        {tasks.length === 0 && <tr><td colSpan={8} className="empty">{t('no_tasks')}</td></tr>}
        {tasks.map((x) => (
          <tr key={x.id} className={statusClass(x.status)}>
            <td>{x.task_id}</td>
            <td className="date">{(x.start_date || '').slice(0, 10)}{x.end_date ? ' → ' + x.end_date.slice(0, 10) : ''}</td>
            <td>{x.category}</td>
            <td title={x.description || ''}><b>{x.title}</b></td>
            <td>{x.status}</td>
            <td>{Number(x.percent_complete)}%</td>
            <td>{x.mandays ?? ''}</td>
            <td className="actions">
              <button title={t('add_to_calendar')} onClick={() => onCalendar(x.id)}>📅</button>
              <button onClick={() => onEdit(x)}>✎</button>
              <button onClick={() => onDelete(x.id)}>🗑</button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
