/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

export default defineConfig({
  plugins: [basicSsl()],
  test: {
    // End-to-end detection tests stream seconds of synthetic audio through the
    // analyser; under load they exceed vitest's 5 s default without being wrong.
    testTimeout: 30000,
  },
});
