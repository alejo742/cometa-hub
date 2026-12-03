/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Local prototype only. Bound to 127.0.0.1 by the npm scripts; never deployed.
// Env loading is fenced: Vite reads only ./env (never the project-root .env) and exposes only the two
// public Supabase values (URL + publishable key). Without them the app runs in demo mode.
export default defineConfig({
  plugins: [react()],
  envDir: 'env',
  envPrefix: 'VITE_SUPABASE_',
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
