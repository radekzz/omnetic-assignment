import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

// Where the dev server forwards /api. The Playwright Docker image overrides it to reach the
// API published by Compose on the host.
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:8080';

export default defineConfig({
  plugins: [
    react({
      babel: {
        plugins: ['babel-plugin-react-compiler'],
      },
    }),
  ],
  build: {
    outDir: 'build',
    rollupOptions: {
      output: {
        manualChunks: {
          chakra: ['@chakra-ui/react', '@emotion/react'],
        },
      },
    },
  },
  server: {
    proxy: {'/api': apiTarget},
  },
  preview: {
    proxy: {'/api': apiTarget},
  },
});
