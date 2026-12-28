import { defineConfig } from 'vitest/config';

// Tách khỏi `npm test` vì cần Docker, xem README.
export default defineConfig({ test: { include: ['sim/*.test.ts'], testTimeout: 60_000, hookTimeout: 240_000, maxWorkers: 3 } });
