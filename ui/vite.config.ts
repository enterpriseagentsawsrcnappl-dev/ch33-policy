import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// The browser only talks to this origin. Dev and preview servers forward:
//   /api/*            -> FastAPI backend, with the /api prefix removed (/api/v1/tools -> /v1/tools)
//   /openapi.json, /docs -> FastAPI backend as-is (raw OpenAPI document and Swagger UI)
// Set API_PROXY_TARGET to point at another API (compose sets it to the api service).
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:19033';

const proxy = {
  '/api': {
    target: apiTarget,
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/api/, ''),
    proxyTimeout: 30_000,
    timeout: 30_000,
  },
  '/openapi.json': { target: apiTarget, changeOrigin: true },
  '/docs': { target: apiTarget, changeOrigin: true },
};

export default defineConfig({
  plugins: [react()],
  server: { port: 18033, host: '0.0.0.0', proxy },
  preview: { port: 18033, host: '0.0.0.0', proxy },
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
