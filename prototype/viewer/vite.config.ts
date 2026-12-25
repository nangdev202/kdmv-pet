import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // relative paths, so the built page also loads from file:// in Electron
  plugins: [react()],
  // ../behavior imports three too: make sure only one copy is bundled.
  resolve: { dedupe: ['three'] },
  server: { fs: { allow: ['..'] } },
});
