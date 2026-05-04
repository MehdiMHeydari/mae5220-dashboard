import { useCowContext } from '../../context/CowContext';
import { useTheme } from '../../context/ThemeContext';
import { useCollarStatus } from '../../hooks/useCollarStatus';
import { connectCollar, disconnectCollar } from '../../services/dataService';
import { IconCow, IconSearch, IconSun, IconMoon } from '../common/Icons';
import styles from './TopBar.module.css';

function fixLabel(fixType, hasFix) {
  if (!hasFix) return 'Searching';
  if (fixType >= 4) return 'GNSS+DR';
  if (fixType === 3) return '3D Fix';
  if (fixType === 2) return '2D Fix';
  return 'No Fix';
}

export default function TopBar() {
  const { allCows, searchQuery, setSearchQuery, analytics } = useCowContext();
  const { theme, toggleTheme } = useTheme();
  const collar = useCollarStatus();

  const collarDotClass = collar.connected
    ? collar.hasFix
      ? styles.collarDotOk
      : styles.collarDotWarn
    : styles.collarDotOff;

  return (
    <header className={styles.topBar}>
      <div className={styles.brand}>
        <div className={styles.brandIcon}>
          <IconCow size={20} />
        </div>
        <span className={styles.brandName}>Find My Cows</span>
      </div>

      <div className={styles.searchWrapper}>
        <div className={styles.searchIcon}>
          <IconSearch size={14} color="var(--text-tertiary)" />
        </div>
        <input
          className={styles.searchInput}
          type="text"
          placeholder="Search herd..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      <div className={styles.spacer} />

      <div className={styles.stats}>
        <span className={`${styles.chip} ${styles.chipGreen}`}>{analytics.active} active</span>
        {analytics.alert > 0 && (
          <span className={`${styles.chip} ${styles.chipRed}`}>{analytics.alert} alert</span>
        )}
      </div>

      <div className={styles.divider} />

      {collar.connected && (
        <div className={styles.collarStatus} title={collar.error || ''}>
          <span className={`${styles.collarDot} ${collarDotClass}`} />
          <span className={styles.collarLabel}>
            {fixLabel(collar.fixType, collar.hasFix)}
          </span>
          <span className={styles.collarMeta}>
            {collar.siv} sat
            {collar.hasFix && collar.hAcc != null && ` · ±${collar.hAcc.toFixed(1)}m`}
            {collar.hasFix && ` · ${collar.speed.toFixed(2)} m/s`}
            {collar.hasFix && ` · ${Math.round(collar.heading)}°`}
          </span>
        </div>
      )}

      {collar.error && !collar.connected && (
        <span className={styles.collarError} title={collar.error}>
          {collar.error}
        </span>
      )}

      {!collar.connected ? (
        <button
          className={styles.connectBtn}
          onClick={connectCollar}
          disabled={collar.connecting}
          title={collar.error || 'Connect GPS collar via USB'}
        >
          <span className={`${styles.collarDot} ${collarDotClass}`} />
          {collar.connecting ? 'Connecting…' : 'Connect Collar'}
        </button>
      ) : (
        <button
          className={styles.connectBtn}
          onClick={disconnectCollar}
          title="Disconnect collar"
        >
          Disconnect
        </button>
      )}

      <div className={styles.divider} />

      <button
        className={styles.themeToggle}
        onClick={toggleTheme}
        aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
      >
        {theme === 'light' ? <IconMoon size={15} /> : <IconSun size={15} />}
      </button>
    </header>
  );
}
