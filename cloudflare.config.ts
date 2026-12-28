import { defineConfig, exports } from 'cf/config';
import * as entrypoint from './src/worker.js' with { type: 'cf-worker' };

export default defineConfig({
  worker: {
    name: 'banquet-of-shadows',
    compatibilityDate: '2026-12-01',
    entrypoint,
    assets: {
      runWorkerFirst: ['/api/*', '/ws']
    },
    exports: {
      GameRoomDO: exports.durableObject({
        storage: 'sqlite'
      })
    }
  }
});
