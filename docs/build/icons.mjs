// Renders the Phosphor icons the documents use to SVG files with currentColor fills.
// Run from the web app folder so react resolves: (cd web && node ../docs/build/icons.mjs)
import { createElement } from '/home/user/saakshi/web/node_modules/react/index.js';
import { renderToStaticMarkup } from '/home/user/saakshi/web/node_modules/react-dom/server.node.js';
import { writeFileSync } from 'fs';
const P = await import('/home/user/saakshi/web/node_modules/@phosphor-icons/react/dist/ssr/index.es.js');
const names = ['Gauge','ImageBroken','Gavel','SealCheck','Warning','Waveform','UserGear','Camera','Fingerprint','Barcode','ListChecks','SignOut','ArrowsClockwise','FileText','Link','Hash','DeviceMobile','ShieldCheck','Prohibit','Flask','Truck','Buildings','Lightning','SolarPanel','House','MagnifyingGlass','Receipt','Copy','Scales','HandCoins','ChartLineUp','Package','Cloud','Handshake','ChartBar','Check','X','Minus','HardHat','Translate','QrCode','Play','Microphone','Stack','Ear','ChatCircleDots','ArrowCounterClockwise','Database','Users','UsersThree','MapPin','Eye','LockKey','Clock','CurrencyInr','Target','Path','ArrowRight','CheckCircle','XCircle','Question','Lightbulb','PlugsConnected','Code','Sparkle','SpeakerHigh','FilmSlate','MusicNotes','Palette','TextAa','Timer','Calculator','Seal','Wrench','ClipboardText','Detective','Robot','Brain','CloudSlash','GlobeSimple','Note','Signature','Plug','Phone','Notebook'];
const missing = [];
for (const n of names) {
  const C = P[n] ?? P[n + 'Icon'];
  if (!C) { missing.push(n); continue; }
  writeFileSync(`/home/user/saakshi/docs/build/icons/${n}.svg`, renderToStaticMarkup(createElement(C, { size: 24, weight: 'bold', color: 'currentColor' })));
}
console.log('missing:', missing.join(',') || 'none');
