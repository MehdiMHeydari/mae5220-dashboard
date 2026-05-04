import { useMemo } from 'react';
import { haversineDistance } from '../utils/geo';

export function useAnalytics(cows) {
  return useMemo(() => {
    const total = cows.length;
    const active = cows.filter((c) => c.status === 'active').length;
    const stationary = cows.filter((c) => c.status === 'stationary').length;
    const alert = cows.filter((c) => c.status === 'alert').length;

    const avgBattery =
      total > 0
        ? Math.round(cows.reduce((sum, c) => sum + c.battery, 0) / total)
        : 0;

    // Total distance from history for all cows
    let totalDistance = 0;
    cows.forEach((cow) => {
      for (let i = 1; i < cow.history.length; i++) {
        totalDistance += haversineDistance(
          cow.history[i - 1].lat,
          cow.history[i - 1].lng,
          cow.history[i].lat,
          cow.history[i].lng
        );
      }
    });

    const avgSpeed =
      total > 0
        ? (cows.reduce((sum, c) => sum + c.speed, 0) / total).toFixed(2)
        : '0.00';

    return {
      total,
      active,
      stationary,
      alert,
      avgBattery,
      totalDistance: Math.round(totalDistance),
      avgSpeed,
    };
  }, [cows]);
}
