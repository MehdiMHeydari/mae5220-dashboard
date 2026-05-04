import { memo, useMemo } from 'react';
import { Marker } from 'react-leaflet';
import L from 'leaflet';
import CowPopup from './CowPopup';
import { useCowContext } from '../../context/CowContext';

const statusColors = {
  active: '#059669',
  stationary: '#d97706',
  alert: '#dc2626',
};

const statusBg = {
  active: '#ecfdf5',
  stationary: '#fffbeb',
  alert: '#fef2f2',
};

function CowMarkerComponent({ cow }) {
  const { setSelectedCowId } = useCowContext();

  const icon = useMemo(() => {
    const color = statusColors[cow.status];
    const bg = statusBg[cow.status];
    const initial = cow.name.charAt(0).toUpperCase();
    const isImage = typeof cow.avatar === 'string' && /^(\/|https?:)/.test(cow.avatar);

    const inner = isImage
      ? `<img src="${cow.avatar}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" />`
      : initial;

    return L.divIcon({
      className: '',
      html: `
        <div style="
          display:flex; align-items:center; justify-content:center;
          width:32px; height:32px; border-radius:50%;
          background:${bg}; border:2px solid ${color};
          box-shadow:0 1px 4px rgba(0,0,0,0.15);
          font-size:12px; font-weight:600; color:${color};
          font-family:-apple-system,BlinkMacSystemFont,sans-serif;
          letter-spacing:-0.02em; overflow:hidden;
        ">${inner}</div>
      `,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
      popupAnchor: [0, -20],
    });
  }, [cow.status, cow.name, cow.avatar]);

  return (
    <Marker
      position={[cow.lat, cow.lng]}
      icon={icon}
      eventHandlers={{
        click: () => setSelectedCowId(cow.id),
      }}
    >
      <CowPopup cow={cow} />
    </Marker>
  );
}

export default memo(CowMarkerComponent, (prev, next) => {
  return (
    prev.cow.lat === next.cow.lat &&
    prev.cow.lng === next.cow.lng &&
    prev.cow.status === next.cow.status &&
    prev.cow.avatar === next.cow.avatar
  );
});
