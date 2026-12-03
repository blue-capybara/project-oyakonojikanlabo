import react from '@astrojs/react';
import { defineConfig } from 'astro/config';
import packOutput from './integrations/pack-output.mjs';

// 現行のViteアプリ（リポジトリ直下）とは別のビルドです。出力先も renewal/dist に分けています。
export default defineConfig({
  site: 'https://oyakonojikanlabo.jp',
  output: 'static',
  outDir: './dist',
  build: {
    format: 'file',
    assets: '_astro',
  },
  integrations: [react(), packOutput()],
  vite: {
    server: {
      // 既存のスクリプト・ユーティリティ（../src、../scripts）を再利用するため
      fs: { allow: ['..'] },
    },
  },
});
