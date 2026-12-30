import { createApp } from './src/app.js';
import { limiter } from './src/limits.js';
import { paidAccess } from './src/setup.js';

const port = Number(process.env.PORT) || 3000;
createApp({
  allow: limiter({ perDay: Number(process.env.MAX_QUESTIONS_PER_DAY) || 500 }),
  origins: (process.env.ALLOWED_ORIGINS || '').split(',').map(o => o.trim()).filter(Boolean),
  trustProxy: process.env.TRUST_PROXY === '1',
  ...paidAccess(process.env),
}).listen(port, () => console.log(`Open http://localhost:${port}`));
