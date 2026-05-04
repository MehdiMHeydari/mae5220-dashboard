import { useEffect, useState } from 'react';
import { subscribeCollarStatus } from '../services/dataService';

export function useCollarStatus() {
  const [status, setStatus] = useState({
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
  });

  useEffect(() => subscribeCollarStatus(setStatus), []);

  return status;
}
