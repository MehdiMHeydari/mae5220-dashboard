import { batteryColor } from '../../utils/formatters';
import styles from './BatteryIcon.module.css';

export default function BatteryIcon({ percent, voltage }) {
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
      <span className={styles.label}>
        {pct}%
        {voltage != null && (
          <span className={styles.voltage}> ({voltage.toFixed(2)}V)</span>
        )}
      </span>
    </div>
  );
}
