import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { dashboardApi, type DashboardData } from '../../../api/axiosClient';
import Icon from '../../../components/common/Icon';

const metrics = [
  { key: 'total', icon: 'tasks' },
  { key: 'complete', icon: 'check' },
  { key: 'mandays', icon: 'clock' },
] as const;

export default function DashboardPage() {
  const { t, i18n } = useTranslation();
  const [data, setData] = useState<DashboardData | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    dashboardApi.get().then(setData).catch(() => setFailed(true));
  }, []);
  const number = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 2 });

  return (
    <div className="dashboard">
      <h1 className="page-title">{t('nav.dashboard')}</h1>
      <details className="dashboard-section" open>
        <summary><h2>{t('dashboard.overview')}</h2><Icon name="chevron" /></summary>
        <div className="kpis">
          {metrics.map(({ key, icon }) => (
            <div className="surface kpi" key={key}>
              <span className={`metric-icon metric-${key}`}><Icon name={icon} /></span>
              <span className="metric-label">{t(`kpi.${key}`)}</span>
              <strong>{data ? number.format(Number(data.totals?.[key] ?? 0)) : '—'}</strong>
            </div>
          ))}
        </div>
      </details>
      <details className="surface dashboard-section project-section" open>
        <summary><h2>{t('kpi.by_project')}</h2><Icon name="chevron" /></summary>
        {!data ? <p className="dashboard-status" role={failed ? 'alert' : 'status'}>
          {t(failed ? 'dashboard.load_error' : 'dashboard.loading')}
        </p> : (
          <div className="table-scroll">
            <table className="project-table" aria-label={t('kpi.by_project')}>
              <thead><tr>
                <th scope="col">{t('cols.project')}</th>
                {['total', 'complete', 'in_process', 'not_started', 'pending', 'canceled'].map((key) => (
                  <th scope="col" key={key}>{t(`dashboard.${key}`)}</th>
                ))}
                <th scope="col">{t('cols.mandays')}</th>
              </tr></thead>
              <tbody>
                {data.byProject.map((p) => (
                  <tr key={p.project_id}>
                    <th scope="row">{p.project_name}</th><td>{p.total}</td><td>{p.complete}</td>
                    <td>{p.in_process}</td><td>{p.not_started}</td><td>{p.pending}</td>
                    <td>{p.canceled}</td><td>{number.format(Number(p.mandays))}</td>
                  </tr>
                ))}
                {!data.byProject.length && <tr><td colSpan={8} className="empty">{t('dashboard.empty')}</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </details>
    </div>
  );
}
