import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

const PRECACHE_EXTENSIONS = new Set([
  '.html',
  '.js',
  '.mjs',
  '.css',
  '.svg',
  '.png',
  '.ico',
  '.webp',
  '.jpg',
  '.jpeg',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.wasm',
  '.webmanifest',
  '.json',
]);

function collectDistAssets(dir: string, rootDir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectDistAssets(full, rootDir, out);
      continue;
    }
    const rel = path.relative(rootDir, full).split(path.sep).join('/');
    if (rel === 'sw.js' || rel === 'precache-manifest.json' || rel.endsWith('.map')) {
      continue;
    }
    const ext = path.extname(entry.name).toLowerCase();
    if (PRECACHE_EXTENSIONS.has(ext)) {
      out.push('/' + rel);
    }
  }
  return out;
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Automatically discovers every built component/asset in dist/ and injects
      // the full precache list + deterministic version hash into dist/sw.js.
      {
        name: 'auto-local-precache',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const swPath = path.resolve(distDir, 'sw.js');
          if (!fs.existsSync(distDir) || !fs.existsSync(swPath)) {
            return;
          }
          const discovered = collectDistAssets(distDir, distDir).sort();
          const assets = Array.from(new Set(['/', '/index.html', ...discovered]));
          const hash = crypto.createHash('sha256');
          for (const urlPath of assets) {
            if (urlPath === '/') continue;
            const filePath = path.resolve(distDir, urlPath.slice(1));
            if (fs.existsSync(filePath)) {
              hash.update(urlPath);
              hash.update(fs.readFileSync(filePath));
            }
          }
          const version = hash.digest('hex').slice(0, 12);

          fs.writeFileSync(
            path.resolve(distDir, 'precache-manifest.json'),
            JSON.stringify({version, generatedAt: new Date().toISOString(), assets}, null, 2),
            'utf8'
          );

          const swSource = fs.readFileSync(swPath, 'utf8');
          const patched = swSource
            .replace("'__SW_CACHE_VERSION__'", JSON.stringify(version))
            .replace('/*__SW_PRECACHE_ASSETS__*/ []', JSON.stringify(assets, null, 2));
          fs.writeFileSync(swPath, patched, 'utf8');
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
