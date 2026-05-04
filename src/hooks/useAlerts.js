import { useState, useEffect, useCallback } from 'react';

export function useAlerts(cows, geofence) {
  const [alerts, setAlerts] = useState([]);
  const [dismissed, setDismissed] = useState(new Set());

  useEffect(() => {
    const newAlerts = cows
      .filter((cow) => cow.status === 'alert' && !dismissed.has(cow.id))
      .map((cow) => ({
        cowId: cow.id,
        cowName: cow.name,
        message: `${cow.name} has left the field boundary!`,
        timestamp: Date.now(),
      }));
    setAlerts(newAlerts);
  }, [cows, dismissed]);

  const dismissAlert = useCallback((cowId) => {
    setDismissed((prev) => new Set([...prev, cowId]));
  }, []);

  const clearDismissed = useCallback(() => {
    setDismissed(new Set());
  }, []);

  return { alerts, dismissAlert, clearDismissed };
}
