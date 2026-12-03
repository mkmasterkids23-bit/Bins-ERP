import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import { build as esbuild } from 'esbuild';

function copyStaticMultiPageAssets() {
  const rootDir = process.cwd();
  const outDir = path.join(rootDir, 'dist');

  return {
    name: 'copy-static-multipage-assets',
    async closeBundle() {
      const rootEntries = fs.readdirSync(rootDir, { withFileTypes: true });
      for (const entry of rootEntries) {
        if (entry.isFile() && entry.name.endsWith('.html') && entry.name !== 'index.html') {
          fs.copyFileSync(path.join(rootDir, entry.name), path.join(outDir, entry.name));
        }
      }

      for (const folder of ['css', 'js', 'images', 'uploads']) {
        const src = path.join(rootDir, folder);
        if (fs.existsSync(src)) {
          fs.cpSync(src, path.join(outDir, folder), { recursive: true });
        }
      }

      const siteSettingsSrc = path.join(rootDir, 'data', 'site-settings.json');
      if (fs.existsSync(siteSettingsSrc)) {
        const dataOut = path.join(outDir, 'data');
        fs.mkdirSync(dataOut, { recursive: true });
        fs.copyFileSync(siteSettingsSrc, path.join(dataOut, 'site-settings.json'));
      }

      const bundledSettingsJson = fs.existsSync(siteSettingsSrc)
        ? fs.readFileSync(siteSettingsSrc, 'utf8')
        : '{}';

      // Emit a pure Node ESM serverless bundle in api/index.js so Vercel
      // recognizes it as a standard JS function without invoking TypeScript 7.
      const apiDir = path.join(rootDir, 'api');
      fs.mkdirSync(apiDir, { recursive: true });
      await esbuild({
        stdin: {
          contents: "export { vercelConfig as config, vercelHandler as default } from './server.ts';",
          resolveDir: rootDir,
          loader: 'ts',
        },
        bundle: true,
        platform: 'node',
        format: 'esm',
        target: 'node20',
        packages: 'external',
        define: {
          'process.env.IS_VERCEL_BUNDLE': '"1"',
          'process.env.BUNDLED_SITE_SETTINGS_JSON': JSON.stringify(bundledSettingsJson),
        },
        outfile: path.join(apiDir, 'index.js'),
      });
    },
  };
}

export default defineConfig({
  plugins: [copyStaticMultiPageAssets()],
});
