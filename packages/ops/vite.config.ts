import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { PORT, TRPC_ENDPOINT, WEB_DEV_PORT } from './server/config.ts';

export default defineConfig({
    root: 'web',
    plugins: [react(), tailwindcss()],
    build: { outDir: '../dist', emptyOutDir: true },
    server: {
        port: WEB_DEV_PORT,
        strictPort: true,
        proxy: { [TRPC_ENDPOINT]: `http://127.0.0.1:${PORT}` },
    },
});
