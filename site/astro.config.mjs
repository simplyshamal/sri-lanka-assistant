import { defineConfig } from 'astro/config';

// Address of the site. To move it, change these two values (or set them in the build environment):
//   own domain or <account>.github.io : BASE_PATH=/
//   <account>.github.io/<repository>/ : BASE_PATH=/<repository>/
export default defineConfig({
  site: process.env.SITE_URL || 'https://simplyshamal.github.io',
  base: process.env.BASE_PATH || '/simplysrilanka/',
  trailingSlash: 'always',
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
});
