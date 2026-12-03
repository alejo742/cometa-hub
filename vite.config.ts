/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Local prototype only. Bound to 127.0.0.1 by the npm scripts; never deployed.
// envPrefix is narrowed so nothing from the existing .env is exposed to the client bundle.
export default defineConfig({
  plugins: [react()],
  envPrefix: 'COMETA_PROTOTYPE_PUBLIC_',
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
