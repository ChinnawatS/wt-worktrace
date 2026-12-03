import { defineConfig, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const webBase = '/web/';

const redirectLegacyCallback: Connect.NextHandleFunction = (req, res, next) => {
  const request = req as typeof req & { url?: string; method?: string };
  const url = request.url || '';
  const queryStart = url.indexOf('?');
  const pathname = queryStart === -1 ? url : url.slice(0, queryStart);
  if (request.method !== 'GET' || pathname !== '/auth/callback') {
    next();
    return;
  }

  const query = queryStart === -1 ? '' : url.slice(queryStart);
  res.writeHead(302, {
    Location: `${webBase}auth/callback${query}`,
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
  });
  res.end();
};

const legacyCallbackRedirect: Plugin = {
  name: 'worktrace-legacy-auth-callback',
  configureServer(server) {
    server.middlewares.use(redirectLegacyCallback);
  },
  configurePreviewServer(server) {
    server.middlewares.use(redirectLegacyCallback);
  },
};

export default defineConfig({
  base: webBase,
  plugins: [react(), legacyCallbackRedirect],
  server: {
    port: 5174,
    proxy: {
      '/api': 'http://localhost:4001',
    },
  },
});
