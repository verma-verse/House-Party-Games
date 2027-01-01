import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Absolute asset paths support direct navigation and refresh at nested SPA URLs.
  base: '/',
  server: { proxy: { '/api/peer': { target: 'http://127.0.0.1:8787', ws: true }, '/api/fishbowl': { target: 'http://127.0.0.1:8787', ws: true }, '/api/who-am-i': { target: 'http://127.0.0.1:8787', ws: true }, '/api/mr-white': { target: 'http://127.0.0.1:8787', ws: true } } },
});
