import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {runClonedSiteCanaryCheck} from './lib/canaryGuard.ts';

runClonedSiteCanaryCheck();

createRoot(document.getElementById('root')!).render(<App />);
