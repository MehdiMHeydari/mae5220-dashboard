import { MAP_CENTER, GEOFENCE_COORDS } from '../utils/constants';
import { isInsidePolygon } from '../utils/geo';

const WS_URL = 'ws://localhost:8080';
const RECONNECT_MS = 3000;

export function createTtnDataService() {
  const LIVE_ID = 'live-01';

  let cow = {
    id: LIVE_ID,
    name: 'Live Collar',
    lat: MAP_CENTER[0],
    lng: MAP_CENTER[1],
    status: 'stationary',
    battery: 87,
    lastUpdate: Date.now(),
    avatar: '/live-cow.png',
    speed: 0,
    heading: 0,
    history: [],
    hasFix: false,
  };

  let status = {
    connected: false,
    connecting: false,
    error: null,
    fixType: 0,
    siv: 0,
    hAcc: null,
    speed: 0,
    heading: 0,
    hasFix: false,
    lastLineAt: null,
  };

  let cowSubscribers = [];
  let statusSubscribers = [];
  let ws = null;
  let reconnectTimer = null;

  const snapshotCow = () => ({ ...cow, history: [...cow.history] });

  const notifyCows = () => {
    const snap = snapshotCow();
    cowSubscribers.forEach((cb) => cb([snap]));
  };

  const notifyStatus = () => {
    const snap = { ...status };
    statusSubscribers.forEach((cb) => cb(snap));
  };

  function applyUplink(msg) {
    if (msg.type !== 'gps') return;
    const { lat, lon, hAcc, speed, fixType, siv, battery_v } = msg;

    // Convert LiPo voltage (3.0V empty .. 4.2V full) to a 0-100% level
    if (battery_v != null) {
      const pct = Math.max(0, Math.min(100, ((battery_v - 3.0) / 1.2) * 100));
      cow.battery = pct;
      cow.batteryV = battery_v;
      status.battery_v = battery_v;
    }

    status.fixType = Number.isFinite(fixType) ? fixType : 0;
    status.siv = Number.isFinite(siv) ? siv : 0;
    status.hAcc = Number.isFinite(hAcc) ? hAcc : null;
    status.lastLineAt = Date.now();

    // Accept any non-zero, finite coords -- some firmware reports stale cached
    // lat/lon with fixType=0 after losing a fix. Better to show last-known than
    // freeze on the default map center.
    const coordsValid = Number.isFinite(lat) && Number.isFinite(lon)
                        && (lat !== 0 || lon !== 0);
    const hasFix = (status.fixType >= 2 || coordsValid) && coordsValid;

    if (hasFix) {
      if (cow.hasFix) {
        cow.history = [
          ...cow.history.slice(-99),
          { lat: cow.lat, lng: cow.lng, timestamp: Date.now() },
        ];
      }
      cow.lat = lat;
      cow.lng = lon;
      cow.speed = Number.isFinite(speed) ? speed : 0;
      cow.hasFix = true;

      const inBounds = isInsidePolygon([lat, lon], GEOFENCE_COORDS);
      cow.status = !inBounds ? 'alert' : (cow.speed > 0.1 ? 'active' : 'stationary');

      status.speed = cow.speed;
    }

    status.hasFix = cow.hasFix;
    cow.lastUpdate = Date.now();
    notifyCows();
    notifyStatus();
  }

  function connect() {
    if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
    status.connecting = true;
    notifyStatus();

    try {
      ws = new WebSocket(WS_URL);
    } catch (err) {
      status.error = err.message;
      status.connecting = false;
      notifyStatus();
      scheduleReconnect();
      return;
    }

    ws.onopen = () => {
      console.log('[ttn] bridge connected');
      status.connected = true;
      status.connecting = false;
      status.error = null;
      notifyStatus();
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        applyUplink(msg);
      } catch (err) {
        console.error('[ttn] parse error', err);
      }
    };

    ws.onerror = () => {
      status.error = 'Bridge unreachable. Is the Node bridge running?';
      notifyStatus();
    };

    ws.onclose = () => {
      console.log('[ttn] bridge disconnected, retrying...');
      status.connected = false;
      status.connecting = false;
      notifyStatus();
      scheduleReconnect();
    };
  }

  function scheduleReconnect() {
    if (reconnectTimer) return;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, RECONNECT_MS);
  }

  connect();

  return {
    getCows() {
      return Promise.resolve([snapshotCow()]);
    },
    subscribeToCowUpdates(callback) {
      cowSubscribers.push(callback);
      return () => {
        cowSubscribers = cowSubscribers.filter((cb) => cb !== callback);
      };
    },
    getCowHistory(cowId) {
      if (cowId !== LIVE_ID) return Promise.resolve([]);
      return Promise.resolve([...cow.history]);
    },
    getGeofence() {
      return Promise.resolve(GEOFENCE_COORDS);
    },
    connect,            // no-op here (WS auto-connects), kept for interface compat
    disconnect: () => { if (ws) ws.close(); },
    subscribeCollarStatus(callback) {
      statusSubscribers.push(callback);
      callback({ ...status });
      return () => {
        statusSubscribers = statusSubscribers.filter((cb) => cb !== callback);
      };
    },
    getCollarStatus() {
      return { ...status };
    },
  };
}
