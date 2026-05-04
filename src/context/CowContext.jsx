import { createContext, useContext, useState } from 'react';
import { useCows } from '../hooks/useCows';
import { useGeofence } from '../hooks/useGeofence';
import { useAlerts } from '../hooks/useAlerts';
import { useAnalytics } from '../hooks/useAnalytics';

const CowContext = createContext();

export function CowProvider({ children }) {
  const { cows, loading } = useCows();
  const geofence = useGeofence();
  const alerts = useAlerts(cows, geofence);
  const analytics = useAnalytics(cows);
  const [selectedCowId, setSelectedCowId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  const selectedCow = cows.find((c) => c.id === selectedCowId) || null;
  const filteredCows = cows.filter((c) =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <CowContext.Provider
      value={{
        cows: filteredCows,
        allCows: cows,
        loading,
        selectedCow,
        selectedCowId,
        setSelectedCowId,
        searchQuery,
        setSearchQuery,
        geofence,
        alerts,
        analytics,
      }}
    >
      {children}
    </CowContext.Provider>
  );
}

export const useCowContext = () => useContext(CowContext);
