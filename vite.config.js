import { defineConfig } from 'vite';

export default defineConfig({
  // Đường dẫn tương đối để chạy được trên GitHub Pages (https://<user>.github.io/ki-am-tool/)
  base: './',
  build: { chunkSizeWarningLimit: 4000 },
});
