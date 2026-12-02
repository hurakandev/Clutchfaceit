// Сборка сервера в один ESM-файл dist/server.mjs для Prisma Compute.
// node_modules остаются внешними (Compute прикладывает их как dependencies: external).
import { build } from 'esbuild';

await build({
  entryPoints: ['server/src/index.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  outfile: 'dist/server.mjs',
  packages: 'external',
  sourcemap: true,
  logLevel: 'info',
});

console.log('server bundled → dist/server.mjs');
