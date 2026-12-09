import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import { injectContentsquareScript } from '@contentsquare/tag-sdk';
import { captureUtmOnLoad } from './lib/utmTracking';
import App from './App';
import './index.css';

injectContentsquareScript({ clientId: 'adc30c22904bc' });
captureUtmOnLoad();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
