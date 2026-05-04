import { useState, useEffect } from 'react';
import { getCows, subscribeToCowUpdates } from '../services/dataService';

export function useCows() {
  const [cows, setCows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getCows().then((initialCows) => {
      setCows(initialCows);
      setLoading(false);
    });

    const unsubscribe = subscribeToCowUpdates((updatedCows) => {
      setCows(updatedCows);
    });

    return unsubscribe;
  }, []);

  return { cows, loading };
}
