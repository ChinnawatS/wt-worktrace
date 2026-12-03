import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { dashboardApi, type DashboardData } from '../../../api/dashboard.api';

export default function DashboardPage() {
  const { t } = useTranslation();
  const [data, setData] = useState<DashboardData | null>(null);
  useEffect(() => { dashboardApi.get().then(setData).catch(console.error); }, []);
  if (!data) return <p>…</p>;

  return (
    <div>
      <div className="kpis">
        <div className="kpi"><b>{data.totals?.total ?? 0}</b><span>{t('kpi.total')}</span></div>
        <div className="kpi"><b>{data.totals?.complete ?? 0}</b><span>{t('kpi.complete')}</span></div>
        <div className="kpi"><b>{Number(data.totals?.mandays ?? 0)}</b><span>{t('kpi.mandays')}</span></div>
      </div>

      <h3>{t('kpi.by_project')}</h3>
      <table>
        <thead><tr><th>{t('cols.project')}</th><th>Total</th><th>Complete</th><th>In Process</th><th>Not Started</th><th>Pending</th><th>Canceled</th><th>Mandays</th></tr></thead>
        <tbody>
          {data.byProject.map((p) => (
            <tr key={p.project_id}>
              <td><b>{p.project_name}</b></td><td>{p.total}</td><td>{p.complete}</td><td>{p.in_process}</td>
              <td>{p.not_started}</td><td>{p.pending}</td><td>{p.canceled}</td><td>{Number(p.mandays)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
