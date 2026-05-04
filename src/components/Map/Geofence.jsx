import { Polygon } from 'react-leaflet';

export default function Geofence({ coordinates }) {
  if (!coordinates || coordinates.length === 0) return null;

  return (
    <Polygon
      positions={coordinates}
      pathOptions={{
        color: '#007aff',
        weight: 2,
        fillColor: '#007aff',
        fillOpacity: 0.05,
        dashArray: '8, 4',
      }}
    />
  );
}
