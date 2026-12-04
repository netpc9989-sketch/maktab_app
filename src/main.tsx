import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/index.css';
import App from './app/App';
import ErrorBoundary from './components/ErrorBoundary';
import LicenseGate from './license/LicenseGate';
import { installErrorLogging } from './lib/error-log';
installErrorLogging();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary><LicenseGate><App /></LicenseGate></ErrorBoundary>
  </StrictMode>,
);
