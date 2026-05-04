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

// Kept for later — re-enable to bring back the 12 mock cows alongside/instead of the live collar.
// import { createMockDataService } from './mockDataService';
import { createLiveCollarService } from './liveCollarService';

const service = createLiveCollarService();

export const getCows = service.getCows;
export const subscribeToCowUpdates = service.subscribeToCowUpdates;
export const getCowHistory = service.getCowHistory;
export const getGeofence = service.getGeofence;

// Live-collar specific (no-op when a different service is wired in).
export const connectCollar = service.connect ?? (() => {});
export const disconnectCollar = service.disconnect ?? (() => {});
export const subscribeCollarStatus =
  service.subscribeCollarStatus ?? ((cb) => { cb({ connected: false }); return () => {}; });
