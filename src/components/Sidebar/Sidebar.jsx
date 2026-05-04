import { useCowContext } from '../../context/CowContext';
import CowCard from './CowCard';
import styles from './Sidebar.module.css';

export default function Sidebar() {
  const { cows, loading, analytics } = useCowContext();

  if (loading) {
    return (
      <aside className={styles.sidebar}>
        <div className={styles.loading}>Loading herd data...</div>
      </aside>
    );
  }

  return (
    <aside className={styles.sidebar}>
      <div className={styles.header}>
        <span className={styles.headerTitle}>Herd</span>
        <span className={styles.headerCount}>{analytics.total}</span>
      </div>

      <div className={styles.statusBar}>
        <div className={styles.statusItem}>
          <span className={styles.statusDot} data-status="active" />
          <span>{analytics.active} Active</span>
        </div>
        <div className={styles.statusItem}>
          <span className={styles.statusDot} data-status="stationary" />
          <span>{analytics.stationary} Idle</span>
        </div>
        {analytics.alert > 0 && (
          <div className={styles.statusItem}>
            <span className={styles.statusDot} data-status="alert" />
            <span>{analytics.alert} Alert</span>
          </div>
        )}
      </div>

      <div className={styles.list}>
        {cows.length === 0 ? (
          <div className={styles.empty}>No results found.</div>
        ) : (
          cows.map((cow) => <CowCard key={cow.id} cow={cow} />)
        )}
      </div>
    </aside>
  );
}
