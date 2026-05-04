import { ThemeProvider } from './context/ThemeContext';
import { CowProvider } from './context/CowContext';
import TopBar from './components/TopBar/TopBar';
import Sidebar from './components/Sidebar/Sidebar';
import MapView from './components/Map/MapView';
import AlertBanner from './components/Alerts/AlertBanner';
import AnalyticsPanel from './components/Analytics/AnalyticsPanel';
import styles from './App.module.css';

export default function App() {
  return (
    <ThemeProvider>
      <CowProvider>
        <div className={styles.app}>
          <TopBar />
          <Sidebar />
          <MapView />
          <AlertBanner />
          <AnalyticsPanel />
        </div>
      </CowProvider>
    </ThemeProvider>
  );
}
