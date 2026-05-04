import { useState, useEffect } from 'react';
import { getGeofence } from '../services/dataService';
import { isInsidePolygon } from '../utils/geo';

export function useGeofence() {
  const [coordinates, setCoordinates] = useState([]);

  useEffect(() => {
    getGeofence().then(setCoordinates);
  }, []);

  const isCowInBounds = (cow) => {
    if (coordinates.length === 0) return true;
    return isInsidePolygon([cow.lat, cow.lng], coordinates);
  };

  return { coordinates, isCowInBounds };
}
