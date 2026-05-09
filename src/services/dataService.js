/**
 * Data Service Abstraction Layer
 *
 * Interface contract:
 *   getCows()                       -> Promise<Cow[]>
 *   subscribeToCowUpdates(callback) -> unsubscribe function
 *   getCowHistory(cowId)            -> Promise<HistoryEntry[]>
 *   getGeofence()                   -> Promise<LatLng[]>
 *
 * Cow shape:
 *   { id, name, lat, lng, status, battery, lastUpdate, avatar, speed, history }
 *   status: 'active' | 'stationary' | 'alert'
 */

// Available services (swap one in by uncommenting the matching createX line below):
//   createMockDataService  — 12 mock cows, no hardware
//   createLiveCollarService — single cow driven by USB Web Serial (dev/demo)
//   createTtnDataService    — single cow driven by The Things Network via local bridge
// import { createMockDataService } from './mockDataService';
// import { createLiveCollarService } from './liveCollarService';
import { createTtnDataService } from './ttnDataService';

const service = createTtnDataService();

export const getCows = service.getCows;
export const subscribeToCowUpdates = service.subscribeToCowUpdates;
export const getCowHistory = service.getCowHistory;
export const getGeofence = service.getGeofence;

// Live-collar specific (no-op when a different service is wired in).
export const connectCollar = service.connect ?? (() => {});
export const disconnectCollar = service.disconnect ?? (() => {});
export const subscribeCollarStatus =
  service.subscribeCollarStatus ?? ((cb) => { cb({ connected: false }); return () => {}; });
