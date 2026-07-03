import { defineConfig } from 'vite';

export default defineConfig({
  // GitHub Pages のサブパス (/neon-turf/) でも動くよう相対パスで出力する
  base: './',
});
