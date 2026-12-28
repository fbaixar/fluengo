import { offlineBuild } from './src/offline/build.ts';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // O site chama /api/...; o proxy tira o prefixo, que só existe para não colidir com as telas.
  const env = loadEnv(mode, process.cwd(), 'API_');
  const proxy = {
    '/api': {
      target: env.API_PROXY_TARGET || 'http://127.0.0.1:3000',
      rewrite: (path: string) => path.replace(/^\/api/, ''),
    },
  };
  return { plugins: [react(), offlineBuild()], server: { proxy }, preview: { proxy } };
});
