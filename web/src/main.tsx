import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/outfit';
import '@fontsource-variable/noto-sans-devanagari';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';
import './ui/styles.css';
import { App } from './ui/App';
import { setAssetBase } from './ui/config';
import { deviceBackend } from './ui/device-backend';

setAssetBase(new URL('./', document.baseURI).pathname);
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App backend={deviceBackend} />
  </StrictMode>,
);
