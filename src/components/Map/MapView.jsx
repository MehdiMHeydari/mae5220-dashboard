import { MapContainer, TileLayer, ZoomControl } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { MAP_CENTER, MAP_ZOOM, TILE_URL, TILE_ATTRIBUTION } from '../../utils/constants';
import { useCowContext } from '../../context/CowContext';
import CowMarker from './CowMarker';
import Geofence from './Geofence';
import MapController from './MapController';
import styles from './MapView.module.css';

export default function MapView() {
  const { cows, geofence } = useCowContext();

  return (
    <div className={styles.mapWrapper}>
      <MapContainer
        center={MAP_CENTER}
        zoom={MAP_ZOOM}
        maxZoom={19}
        className={styles.map}
        zoomControl={false}
      >
        <TileLayer
          url={TILE_URL}
          attribution={TILE_ATTRIBUTION}
          maxZoom={19}
          maxNativeZoom={19}
        />
        <ZoomControl position="bottomright" />
        <Geofence coordinates={geofence.coordinates} />
        {cows.map((cow) => (
          <CowMarker key={cow.id} cow={cow} />
        ))}
        <MapController />
      </MapContainer>
    </div>
  );
}
