import { generateInitialCows } from './mockCowData';
import { GEOFENCE_COORDS, UPDATE_INTERVAL_MS } from '../utils/constants';
import { isInsidePolygon } from '../utils/geo';

export function createMockDataService() {
  let cows = generateInitialCows();
  let subscribers = [];
  let intervalId = null;

  function notifySubscribers() {
    const snapshot = cows.map((c) => ({ ...c, history: [...c.history] }));
    subscribers.forEach((cb) => cb(snapshot));
  }

  function tick() {
    cows = cows.map((cow) => {
      const updated = { ...cow };

      // Record history (keep last 100)
      updated.history = [
        ...cow.history.slice(-99),
        { lat: cow.lat, lng: cow.lng, timestamp: Date.now() },
      ];

      // Random walk drift (~3-7 meters per tick)
      if (cow.status !== 'stationary' || Math.random() > 0.85) {
        const driftLat = (Math.random() - 0.5) * 0.00012;
        const driftLng = (Math.random() - 0.5) * 0.00012;
        updated.lat = cow.lat + driftLat;
        updated.lng = cow.lng + driftLng;
        updated.speed = Math.random() * 0.8;
      } else {
        updated.speed = 0;
      }

      // Randomly toggle status (small chance)
      if (Math.random() > 0.95) {
        updated.status = cow.status === 'active' ? 'stationary' : 'active';
      }

      // Check geofence
      const inBounds = isInsidePolygon(
        [updated.lat, updated.lng],
        GEOFENCE_COORDS
      );
      if (!inBounds) {
        updated.status = 'alert';
      } else if (cow.status === 'alert') {
        updated.status = 'active';
      }

      // Drain battery slowly
      updated.battery = Math.max(0, cow.battery - Math.random() * 0.02);

      updated.lastUpdate = Date.now();
      return updated;
    });

    notifySubscribers();
  }

  function startSimulation() {
    if (!intervalId) {
      intervalId = setInterval(tick, UPDATE_INTERVAL_MS);
    }
  }

  function stopSimulation() {
    if (intervalId) {
      clearInterval(intervalId);
      intervalId = null;
    }
  }

  return {
    getCows() {
      startSimulation();
      return Promise.resolve(
        cows.map((c) => ({ ...c, history: [...c.history] }))
      );
    },

    subscribeToCowUpdates(callback) {
      subscribers.push(callback);
      startSimulation();
      return () => {
        subscribers = subscribers.filter((cb) => cb !== callback);
        if (subscribers.length === 0) {
          stopSimulation();
        }
      };
    },

    getCowHistory(cowId) {
      const cow = cows.find((c) => c.id === cowId);
      return Promise.resolve(cow ? cow.history : []);
    },

    getGeofence() {
      return Promise.resolve(GEOFENCE_COORDS);
    },
  };
}
