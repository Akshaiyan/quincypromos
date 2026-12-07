import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import site from './site.config.mjs';

export default defineConfig({
  site: site.url,
  // The page itself is prerendered; only /api/* runs on the server (waitlist, queue, golden tickets).
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  server: { host: true },
});
