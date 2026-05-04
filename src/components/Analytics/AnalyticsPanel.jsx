import { useState } from 'react';
import { useCowContext } from '../../context/CowContext';
import { IconBarChart, IconChevronUp } from '../common/Icons';
import styles from './AnalyticsPanel.module.css';

export default function AnalyticsPanel() {
  const { analytics } = useCowContext();
  const [open, setOpen] = useState(true);

  return (
    <div className={styles.panel}>
      <div className={styles.header} onClick={() => setOpen(!open)}>
        <span className={styles.title}>
          <IconBarChart size={14} color="var(--text-secondary)" />
          Overview
        </span>
        <span className={`${styles.toggle} ${open ? styles.toggleOpen : ''}`}>
          <IconChevronUp size={12} />
        </span>
      </div>

      {open && (
        <div className={styles.content}>
          <div className={styles.grid}>
            <div className={styles.stat}>
              <div className={styles.statValue}>{analytics.total}</div>
              <div className={styles.statLabel}>Head</div>
            </div>
            <div className={styles.stat}>
              <div className={styles.statValue}>
                {analytics.avgBattery}<span className={styles.statUnit}>%</span>
              </div>
              <div className={styles.statLabel}>Avg Battery</div>
            </div>
            <div className={styles.stat}>
              <div className={styles.statValue}>
                {analytics.totalDistance > 1000
                  ? `${(analytics.totalDistance / 1000).toFixed(1)}`
                  : analytics.totalDistance}
                <span className={styles.statUnit}>
                  {analytics.totalDistance > 1000 ? 'km' : 'm'}
                </span>
              </div>
              <div className={styles.statLabel}>Distance</div>
            </div>
            <div className={styles.stat}>
              <div className={styles.statValue}>
                {analytics.avgSpeed}<span className={styles.statUnit}>m/s</span>
              </div>
              <div className={styles.statLabel}>Avg Speed</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
