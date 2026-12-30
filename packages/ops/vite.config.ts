import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { PORT, TRPC_ENDPOINT, VIDEO_ENDPOINT, WEB_DEV_PORT } from './server/config.ts';

export default defineConfig({
    root: 'web',
    plugins: [react(), tailwindcss()],
    // Only the operator's own browser opens this, so CSS such as light-dark() ships as written.
    build: { outDir: '../dist', emptyOutDir: true, target: 'esnext' },
    server: {
        port: WEB_DEV_PORT,
        strictPort: true,
        proxy: {
            [TRPC_ENDPOINT]: `http://127.0.0.1:${PORT}`,
            [VIDEO_ENDPOINT]: `http://127.0.0.1:${PORT}`,
        },
    },
});
