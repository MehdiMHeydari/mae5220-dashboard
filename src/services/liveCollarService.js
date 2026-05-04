import { MAP_CENTER, GEOFENCE_COORDS } from '../utils/constants';
import { isInsidePolygon } from '../utils/geo';

/**
 * Web Serial backed data service for a single live GPS collar.
 *
 * Parses lines of the form:
 *   GPS,millis,fixType,siv,hAcc_m,lat,lon,speed_mps,heading_deg,year,month,day,hour,minute,second
 */
export function createLiveCollarService() {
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
  let port = null;
  let reader = null;
  let readLoopPromise = null;

  function snapshotCow() {
    return { ...cow, history: [...cow.history] };
  }

  function notifyCows() {
    const snap = snapshotCow();
    cowSubscribers.forEach((cb) => cb([snap]));
  }

  function notifyStatus() {
    const snap = { ...status };
    statusSubscribers.forEach((cb) => cb(snap));
  }

  function parseLine(line) {
    if (!line.startsWith('GPS,')) return;
    const parts = line.split(',');
    if (parts.length < 9) return;

    const fixType = parseInt(parts[2], 10);
    const siv = parseInt(parts[3], 10);
    const hAcc = parseFloat(parts[4]);
    const latStr = parts[5];
    const lonStr = parts[6];
    const speedStr = parts[7];
    const headingStr = parts[8];

    status.fixType = Number.isFinite(fixType) ? fixType : 0;
    status.siv = Number.isFinite(siv) ? siv : 0;
    status.hAcc = Number.isFinite(hAcc) ? hAcc : null;
    status.lastLineAt = Date.now();

    const hasFix = status.fixType >= 2 && latStr !== '' && lonStr !== '';

    if (hasFix) {
      const lat = parseFloat(latStr);
      const lng = parseFloat(lonStr);
      const speed = parseFloat(speedStr);
      const heading = parseFloat(headingStr);

      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        if (cow.hasFix) {
          cow.history = [
            ...cow.history.slice(-99),
            { lat: cow.lat, lng: cow.lng, timestamp: Date.now() },
          ];
        }
        cow.lat = lat;
        cow.lng = lng;
        cow.speed = Number.isFinite(speed) ? speed : 0;
        cow.heading = Number.isFinite(heading) ? heading : 0;
        cow.hasFix = true;

        const inBounds = isInsidePolygon([lat, lng], GEOFENCE_COORDS);
        if (!inBounds) {
          cow.status = 'alert';
        } else {
          cow.status = cow.speed > 0.1 ? 'active' : 'stationary';
        }
      }

      status.speed = cow.speed;
      status.heading = cow.heading;
    }

    status.hasFix = cow.hasFix;
    cow.lastUpdate = Date.now();
    notifyCows();
    notifyStatus();
  }

  async function readLoop() {
    console.log('[collar] readLoop starting');
    const textDecoder = new TextDecoder();
    reader = port.readable.getReader();
    let buffer = '';
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          console.log('[collar] reader done');
          break;
        }
        const chunk = textDecoder.decode(value, { stream: true });
        buffer += chunk;
        let idx;
        while ((idx = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, idx).replace(/\r$/, '').trim();
          buffer = buffer.slice(idx + 1);
          if (line) {
            console.log('[collar] line:', line);
            parseLine(line);
          }
        }
      }
    } catch (err) {
      console.error('[collar] readLoop error:', err);
      status.error = err.message || String(err);
    } finally {
      try { reader.releaseLock(); } catch {}
      status.connected = false;
      notifyStatus();
    }
  }

  async function connect() {
    console.log('[collar] connect() called');
    if (!('serial' in navigator)) {
      status.error = 'Web Serial not supported in this browser. Use Chrome or Edge.';
      notifyStatus();
      return;
    }
    if (status.connected || status.connecting) {
      console.log('[collar] already connected/connecting, ignoring');
      return;
    }

    status.connecting = true;
    status.error = null;
    notifyStatus();

    try {
      console.log('[collar] requesting port...');
      port = await navigator.serial.requestPort();
      console.log('[collar] port selected, opening...', port.getInfo());
      await port.open({ baudRate: 115200 });
      console.log('[collar] port opened');
      status.connected = true;
      status.connecting = false;
      notifyStatus();
      readLoopPromise = readLoop();
    } catch (err) {
      console.error('[collar] connect failed:', err);
      status.connecting = false;
      status.connected = false;
      status.error = err.message || String(err);
      notifyStatus();
    }
  }

  async function disconnect() {
    try {
      if (reader) await reader.cancel();
    } catch {}
    try {
      if (port) await port.close();
    } catch {}
    port = null;
    reader = null;
    status.connected = false;
    notifyStatus();
  }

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
    connect,
    disconnect,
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
