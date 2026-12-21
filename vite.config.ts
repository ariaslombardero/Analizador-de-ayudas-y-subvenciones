import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Las webs oficiales no admiten peticiones desde otra página (sin CORS): el servidor local hace de intermediario.
// Solo hacia estos sitios: la API pública de la BDNS, el BOE (bases y extractos), la Xunta (DOG) y el INE (segunda vía,
// por si el equipo no puede conectar con él directamente).
// En Vercel hacen lo mismo los «rewrites» de vercel.json.
const INTERMEDIARIOS = {
  '/bdns': { target: 'https://www.infosubvenciones.es', changeOrigin: true, rewrite: (ruta: string) => ruta.replace(/^\/bdns/, '/bdnstrans/api') },
  '/boe/': { target: 'https://www.boe.es', changeOrigin: true, rewrite: (ruta: string) => ruta.replace(/^\/boe/, '') },
  '/ine/': { target: 'https://servicios.ine.es', changeOrigin: true, rewrite: (ruta: string) => ruta.replace(/^\/ine/, '/wstempus/js/ES') },
  '/xunta/': { target: 'https://www.xunta.gal', changeOrigin: true, rewrite: (ruta: string) => ruta.replace(/^\/xunta/, '') },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 3002,
    host: '127.0.0.1',
    proxy: INTERMEDIARIOS,
  },
  preview: {
    proxy: INTERMEDIARIOS,
  },
  optimizeDeps: {
    exclude: ['pdfjs-dist'],
  },
});
