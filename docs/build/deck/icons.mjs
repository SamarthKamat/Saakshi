// Renders the Phosphor icons the deck uses to SVG files (run from the web app folder so imports resolve).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { writeFileSync } from 'fs';
const P = await import('/home/user/saakshi/web/node_modules/@phosphor-icons/react/dist/ssr/index.es.js');
const names = ['CheckCircle','Warning','Microphone','ShieldCheck','Camera','Eye','ListChecks','SealCheck','UsersThree','ChalkboardTeacher','ChatsCircle','Headset','IdentificationCard','Cloud','LockKey','Fingerprint','Buildings','FileText','Translate','Package','PlugsConnected','ChartLineUp','HandCoins','Flag','Waveform','SolarPanel','Stack','Scales','UserGear','Signature','DeviceMobile','Handshake','Target','TreeStructure','Database','Path','ArrowRight'];
const missing = [];
for (const n of names) {
  const C = P[n] ?? P[n + 'Icon'];
  if (!C) { missing.push(n); continue; }
  writeFileSync(`/home/user/saakshi/docs/build/deck/icons/${n}.svg`, renderToStaticMarkup(createElement(C, { size: 256, weight: 'bold', color: '#000000' })));
}
console.log('missing:', missing.join(',') || 'none');
