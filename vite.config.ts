import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

function copyStaticMultiPageAssets() {
  const rootDir = process.cwd();
  const outDir = path.join(rootDir, 'dist');

  return {
    name: 'copy-static-multipage-assets',
    closeBundle() {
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
    },
  };
}

export default defineConfig({
  plugins: [copyStaticMultiPageAssets()],
});
