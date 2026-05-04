import styles from './StatusDot.module.css';

const colors = {
  active: 'var(--green)',
  stationary: 'var(--yellow)',
  alert: 'var(--red)',
};

export default function StatusDot({ status }) {
  return (
    <span
      className={`${styles.dot} ${status === 'alert' ? styles.pulse : ''}`}
      style={{ backgroundColor: colors[status] }}
    />
  );
}
