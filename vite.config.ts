
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { splitVendorChunkPlugin } from 'vite';

export default defineConfig({
  plugins: [react(), splitVendorChunkPlugin()],
  build: {
    target: 'esnext',
    minify: 'esbuild',
    cssCodeSplit: true,
    sourcemap: false, // Disable for production to save space
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          // Core React dependencies
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom') || id.includes('node_modules/react-router-dom')) {
            return 'react-vendor';
          }
          // Supabase & Auth
          if (id.includes('@supabase')) {
            return 'supabase-vendor';
          }
          // Heavy UI libraries
          if (id.includes('chart.js') || id.includes('jspdf') || id.includes('xlsx')) {
            return 'heavy-utils';
          }
          // GenAI
          if (id.includes('@google/genai')) {
            return 'genai-vendor';
          }
        },
      },
    },
  },
  server: {
    hmr: {
      overlay: true,
    },
  },
});
