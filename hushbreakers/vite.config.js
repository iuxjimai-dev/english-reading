import { defineConfig } from 'vite';
export default defineConfig({ base: './', build: { target: 'es2022', outDir: 'dist', rollupOptions: { input: { index: 'index.html', teacher: 'teacher.html' } }, chunkSizeWarningLimit: 900 }, server: { proxy: { '/api': { target: 'http://localhost:8787', ws: true } } } });
