import { useEffect } from 'react';
import { useMap } from 'react-leaflet';
import { useCowContext } from '../../context/CowContext';

export default function MapController() {
  const map = useMap();
  const { selectedCow } = useCowContext();

  useEffect(() => {
    if (selectedCow) {
      const targetZoom = Math.min(18, map.getMaxZoom());
      map.flyTo([selectedCow.lat, selectedCow.lng], targetZoom, {
        duration: 1.2,
      });
    }
  }, [selectedCow?.id]);

  return null;
}
