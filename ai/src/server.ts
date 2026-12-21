// Entry point on Render: `node dist/src/server.js`. Render sets PORT.
import { configFromEnv, createApp } from './app.js';
import { hasKey, MODEL } from './claude.js';

const cfg = configFromEnv();
const port = Number(process.env.PORT) || 8787;
createApp(cfg).listen(port, () => {
  console.log(`saakshi-ai listening on ${port} · model ${MODEL} · key ${hasKey() ? 'set' : 'MISSING'} · origins ${cfg.origins.join(' ')}`);
});
