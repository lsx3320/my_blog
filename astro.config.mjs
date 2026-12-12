// @ts-check
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import react from '@astrojs/react';
import { includeInSitemap } from './src/lib/sitemap-filter.mjs';
import { rehypeContentImages, remarkContentImages } from './src/lib/image-cdn.mjs';

export default defineConfig({
  site: 'https://lushixiao.cn',
  output: 'static',
  integrations: [react(), sitemap({
    filter: includeInSitemap,
    customPages: ['https://lushixiao.cn/dsh-board/', 'https://lushixiao.cn/x-ai/'],
  })],
  markdown: {
    remarkPlugins: [remarkContentImages],
    rehypePlugins: [rehypeContentImages],
    syntaxHighlight: {
      type: 'shiki',
      excludeLangs: ['mermaid'],
    },
    shikiConfig: {
      theme: 'css-variables',
    },
  },
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  },
});
