import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// base tương đối để bản dựng chạy được ở bất kỳ đường dẫn nào.
export default defineConfig({ base: './', plugins: [react()] });
