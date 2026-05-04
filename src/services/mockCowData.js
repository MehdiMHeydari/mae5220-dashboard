import { MAP_CENTER } from '../utils/constants';

const cowNames = [
  'Bessie', 'Daisy', 'Clover', 'Buttercup', 'Maggie', 'Rosie',
  'Dotty', 'Luna', 'Maple', 'Hazel', 'Ginger', 'Pepper',
];

const avatars = [
  '🐄', '🐮', '🐄', '🐮', '🐄', '🐮',
  '🐄', '🐮', '🐄', '🐮', '🐄', '🐮',
];

export function generateInitialCows() {
  return cowNames.map((name, i) => {
    const angle = (i / cowNames.length) * Math.PI * 2;
    const radius = 0.0008 + Math.random() * 0.0008;
    return {
      id: `cow-${String(i + 1).padStart(2, '0')}`,
      name,
      lat: MAP_CENTER[0] + Math.cos(angle) * radius,
      lng: MAP_CENTER[1] + Math.sin(angle) * radius,
      status: Math.random() > 0.3 ? 'active' : 'stationary',
      battery: Math.floor(60 + Math.random() * 40),
      lastUpdate: Date.now() - Math.floor(Math.random() * 60000),
      avatar: avatars[i],
      speed: Math.random() * 0.5,
      history: [],
    };
  });
}
