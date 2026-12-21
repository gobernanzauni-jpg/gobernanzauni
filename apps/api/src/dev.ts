import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from '@hono/node-server';
import { getEnv } from './env.js';

function loadLocalEnv(): void {
  const candidates = [
    join(process.cwd(), '.env.local'),
    join(process.cwd(), '..', '..', '.env.production.local'),
  ];
  for (const file of candidates) {
    if (!existsSync(file)) continue;
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const match = line.match(/^\s*([^#=]+?)\s*=\s*(.*)\s*$/);
      if (match && !process.env[match[1]]) {
        process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
      }
    }
    break;
  }
}

async function main(): Promise<void> {
  loadLocalEnv();
  const env = getEnv();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { default: app } = require('./index.js') as typeof import('./index.js');

  serve({ fetch: app.fetch, port: env.PORT }, (info) => {
    console.log(`[gobernanza-api] Listening on http://localhost:${info.port}`);
  });
}

void main();
