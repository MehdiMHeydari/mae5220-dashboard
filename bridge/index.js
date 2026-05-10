import mqtt from 'mqtt';
import { WebSocketServer } from 'ws';

const TTN_HOST    = process.env.TTN_HOST    || 'nam1.cloud.thethings.network';
const TTN_USER    = process.env.TTN_USER;          // e.g. "cow-collar@ttn"
const TTN_API_KEY = process.env.TTN_API_KEY;       // generated in TTN console
const WS_PORT     = Number(process.env.WS_PORT || 8080);

if (!TTN_USER || !TTN_API_KEY) {
  console.error('[bridge] Missing TTN_USER and/or TTN_API_KEY env vars.');
  console.error('         Run: TTN_USER=<user> TTN_API_KEY=<key> npm start');
  process.exit(1);
}

const wss = new WebSocketServer({ port: WS_PORT });
console.log(`[bridge] WebSocket listening on ws://localhost:${WS_PORT}`);

let lastUpdate = null;

wss.on('connection', (ws) => {
  console.log('[bridge] dashboard client connected');
  if (lastUpdate) ws.send(JSON.stringify(lastUpdate));
});

function broadcast(msg) {
  const json = JSON.stringify(msg);
  wss.clients.forEach((c) => {
    if (c.readyState === 1) c.send(json);
  });
}

function decodePayload(b) {
  if (b.length < 11) return null;
  const lat = ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) / 1e7;
  const lon = ((b[4] << 24) | (b[5] << 16) | (b[6] << 8) | b[7]) / 1e7;
  const hAcc    = b[8];
  const speed   = b[9] / 10;
  const fxSiv   = b[10];
  const fixType = (fxSiv >> 5) & 0x07;
  const siv     = fxSiv & 0x1F;
  const battery_v = b.length >= 12 ? b[11] / 50.0 : null;   // volts
  return { lat, lon, hAcc, speed, fixType, siv, battery_v };
}

const url = `mqtts://${TTN_HOST}:8883`;
console.log(`[bridge] connecting to ${url} as ${TTN_USER}`);
const client = mqtt.connect(url, {
  username: TTN_USER,
  password: TTN_API_KEY,
  reconnectPeriod: 5000,
});

client.on('connect', () => {
  console.log('[bridge] connected to TTN');
  const topic = `v3/${TTN_USER}/devices/+/up`;
  client.subscribe(topic, (err) => {
    if (err) console.error('[bridge] subscribe error:', err.message);
    else console.log(`[bridge] subscribed to ${topic}`);
  });
});

client.on('error', (err) => {
  console.error('[bridge] MQTT error:', err.message);
});

client.on('message', (topic, payloadBuf) => {
  try {
    const msg = JSON.parse(payloadBuf.toString());
    const uplink = msg.uplink_message;
    if (!uplink) return;

    // Always decode from raw bytes -- our decoder is the source of truth
    // for the schema (TTN's payload formatter may be older or missing).
    let decoded = null;
    if (uplink.frm_payload) {
      const bytes = Buffer.from(uplink.frm_payload, 'base64');
      decoded = decodePayload(bytes);
    } else if (uplink.decoded_payload) {
      decoded = uplink.decoded_payload;
    }
    if (!decoded) return;

    const update = {
      type: 'gps',
      deviceId: msg.end_device_ids?.device_id,
      receivedAt: msg.received_at || new Date().toISOString(),
      lat: decoded.lat,
      lon: decoded.lon,
      hAcc: decoded.hAcc_m ?? decoded.hAcc,
      speed: decoded.speed_mps ?? decoded.speed,
      fixType: decoded.fixType,
      siv: decoded.siv,
      battery_v: decoded.battery_v ?? null,
    };
    lastUpdate = update;
    console.log('[bridge] uplink:', update);
    broadcast(update);
  } catch (err) {
    console.error('[bridge] parse error:', err.message);
  }
});
