import StatusDot from '../common/StatusDot';
import BatteryIcon from '../common/BatteryIcon';
import { timeAgo } from '../../utils/formatters';
import { useCowContext } from '../../context/CowContext';
import styles from './CowCard.module.css';

export default function CowCard({ cow }) {
  const { selectedCowId, setSelectedCowId } = useCowContext();
  const isSelected = selectedCowId === cow.id;

  const isImage = typeof cow.avatar === 'string' && /^(\/|https?:)/.test(cow.avatar);

  return (
    <div
      className={`${styles.card} ${isSelected ? styles.selected : ''}`}
      onClick={() => setSelectedCowId(cow.id)}
    >
      {isImage && (
        <img src={cow.avatar} alt="" className={styles.avatar} />
      )}
      <div className={styles.left}>
        <div className={styles.nameRow}>
          <StatusDot status={cow.status} />
          <span className={styles.name}>{cow.name}</span>
        </div>
        <div className={styles.sub}>
          {cow.speed > 0.01 ? `Moving ${cow.speed.toFixed(1)} m/s` : 'Stationary'}
          <span className={styles.sep} />
          {timeAgo(cow.lastUpdate)}
        </div>
      </div>

      <div className={styles.right}>
        <BatteryIcon percent={cow.battery} voltage={cow.batteryV} />
      </div>
    </div>
  );
}
