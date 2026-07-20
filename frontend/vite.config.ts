import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, resolve(__dirname, '..'), '');
  return {
    plugins: [react()],
    server: {
      host: '0.0.0.0',
      port: 5173,
      allowedHosts: true,
    },
    define: Object.fromEntries(
      Object.entries(env)
        .filter(([k]) => k.startsWith('VITE_'))
        .map(([k, v]) => [`import.meta.env.${k}`, JSON.stringify(v)])
    ),
  };
});
