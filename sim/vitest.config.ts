import { defineConfig } from 'vitest/config';

// Máy của người dùng chạy giờ Việt Nam. Để giờ UTC của máy CI thì từ 0 tới 7 giờ sáng ở Việt Nam, "hôm nay" của ứng dụng lệch một ngày với database.
process.env.TZ = 'Asia/Ho_Chi_Minh';

// Tách khỏi `npm test` vì cần Docker, xem README.
export default defineConfig({ test: { include: ['sim/*.test.ts'], testTimeout: 60_000, hookTimeout: 240_000, maxWorkers: 3 } });
