import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// The build goes straight into the server's wwwroot, so one process serves the app, the API and
// the WebSocket from one origin: no CORS, and the strict same-origin Content-Security-Policy holds.
export default defineConfig({
    plugins: [react()],
    build: {
        outDir: '../src/Quiz.Server/wwwroot',
        emptyOutDir: true,
        sourcemap: false,
    },
    server: {
        port: 5173,
        proxy: { '/v1': 'http://localhost:5090', '/ws': { target: 'ws://localhost:5090', ws: true } },
    },
});
