/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

export default defineConfig({
  // Served at / on Vercel and at /pianota/ on yusufselimkirca.com (GitHub Pages);
  // the Pages workflow sets BASE_PATH.
  base: process.env.BASE_PATH ?? '/',
  plugins: [basicSsl()],
  test: {
    // End-to-end detection tests stream seconds of synthetic audio through the
    // analyser; under load they exceed vitest's 5 s default without being wrong.
    testTimeout: 30000,
  },
});
