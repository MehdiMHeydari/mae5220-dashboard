import { useCowContext } from '../../context/CowContext';
import { IconAlertTriangle, IconX } from '../common/Icons';
import styles from './AlertBanner.module.css';

export default function AlertBanner() {
  const { alerts } = useCowContext();
  const latestAlert = alerts.alerts[0];

  return (
    <div className={`${styles.banner} ${latestAlert ? styles.visible : ''}`}>
      {latestAlert && (
        <>
          <div className={styles.message}>
            <IconAlertTriangle size={15} color="var(--red)" />
            <span>{latestAlert.message}</span>
          </div>
          <button
            className={styles.dismiss}
            onClick={() => alerts.dismissAlert(latestAlert.cowId)}
            aria-label="Dismiss alert"
          >
            <IconX size={12} />
          </button>
        </>
      )}
    </div>
  );
}
