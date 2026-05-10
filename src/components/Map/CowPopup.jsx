import { Popup } from 'react-leaflet';
import { timeAgo, formatCoords, batteryColor } from '../../utils/formatters';

const statusColors = {
  active: 'var(--green)',
  stationary: 'var(--yellow)',
  alert: 'var(--red)',
};

const statusLabels = {
  active: 'Active',
  stationary: 'Idle',
  alert: 'Out of bounds',
};

const s = {
  wrapper: {
    padding: '14px 16px',
    minWidth: '210px',
    fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: '12px',
    paddingBottom: '10px',
    borderBottom: '1px solid var(--border)',
  },
  name: {
    fontSize: '15px',
    fontWeight: 600,
    color: 'var(--text-primary)',
    margin: 0,
  },
  statusBadge: (status) => ({
    fontSize: '11px',
    fontWeight: 500,
    padding: '2px 7px',
    borderRadius: '4px',
    color: statusColors[status],
    background: status === 'active' ? 'var(--green-subtle)'
      : status === 'alert' ? 'var(--red-subtle)'
      : 'var(--yellow-subtle)',
  }),
  grid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '10px 16px',
  },
  label: {
    fontSize: '11px',
    color: 'var(--text-tertiary)',
    marginBottom: '1px',
    fontWeight: 500,
    textTransform: 'uppercase',
    letterSpacing: '0.03em',
  },
  value: {
    fontSize: '13px',
    color: 'var(--text-primary)',
    fontWeight: 500,
  },
  batteryRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    fontSize: '13px',
    color: 'var(--text-primary)',
    fontWeight: 500,
  },
  batteryBar: {
    width: '32px',
    height: '5px',
    background: 'var(--border)',
    borderRadius: '3px',
    overflow: 'hidden',
  },
};

export default function CowPopup({ cow }) {
  const isImage = typeof cow.avatar === 'string' && /^(\/|https?:)/.test(cow.avatar);
  return (
    <Popup>
      <div style={s.wrapper}>
        <div style={s.header}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {isImage && (
              <img
                src={cow.avatar}
                alt=""
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: '1px solid var(--border)',
                }}
              />
            )}
            <div style={s.name}>{cow.name}</div>
          </div>
          <span style={s.statusBadge(cow.status)}>
            {statusLabels[cow.status]}
          </span>
        </div>

        <div style={s.grid}>
          <div>
            <div style={s.label}>Position</div>
            <div style={s.value}>{formatCoords(cow.lat, cow.lng)}</div>
          </div>
          <div>
            <div style={s.label}>Speed</div>
            <div style={s.value}>
              {cow.speed > 0.01 ? `${cow.speed.toFixed(1)} m/s` : '0 m/s'}
            </div>
          </div>
          <div>
            <div style={s.label}>Battery</div>
            <div style={s.batteryRow}>
              <div style={s.batteryBar}>
                <div style={{
                  width: `${Math.round(cow.battery)}%`,
                  height: '100%',
                  background: batteryColor(cow.battery),
                  borderRadius: '3px',
                }} />
              </div>
              {Math.round(cow.battery)}%
              {cow.batteryV != null && (
                <span style={{ color: 'var(--text-tertiary)', fontWeight: 400, fontSize: '10px', marginLeft: 4 }}>
                  ({cow.batteryV.toFixed(2)}V)
                </span>
              )}
            </div>
          </div>
          <div>
            <div style={s.label}>Updated</div>
            <div style={s.value}>{timeAgo(cow.lastUpdate)}</div>
          </div>
        </div>
      </div>
    </Popup>
  );
}
