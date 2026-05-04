import { batteryColor } from '../../utils/formatters';
import styles from './BatteryIcon.module.css';

export default function BatteryIcon({ percent }) {
  const pct = Math.round(percent);
  return (
    <div className={styles.battery}>
      <div className={styles.bar}>
        <div
          className={styles.fill}
          style={{
            width: `${pct}%`,
            background: batteryColor(percent),
          }}
        />
      </div>
      <span className={styles.label}>{pct}%</span>
    </div>
  );
}
