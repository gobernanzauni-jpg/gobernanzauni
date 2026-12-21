import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';

/**
 * Registers the service-scoped node_modules folder in Node's global module paths
 * when @vercel/backends flattens dist/ into /var/task while tracing dependencies
 * under /var/task/apps/api/node_modules.
 */
const subNodeModules = path.join(__dirname, 'apps', 'api', 'node_modules');
if (fs.existsSync(subNodeModules)) {
  const current = process.env.NODE_PATH ? process.env.NODE_PATH.split(path.delimiter) : [];
  if (!current.includes(subNodeModules)) {
    process.env.NODE_PATH = [subNodeModules, ...current].join(path.delimiter);
    const moduleLoader = Module as unknown as { _initPaths?: () => void };
    moduleLoader._initPaths?.();
  }
}
