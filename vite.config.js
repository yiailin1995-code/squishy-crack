import { defineConfig } from 'vite';
import fs from 'node:fs';
// `npm run build:artifact` makes a mouse-only copy for a Claude artifact: no camera (blocked there). The sounds come from the reference video, used with its maker's permission.
// An artifact takes no .glb files, so the hands travel inside the script.
const models = a => ({ name: 'models', resolveId: id => id === 'virtual:models' ? '\0models' : null, load: id => id === '\0models' ? `export default ${JSON.stringify(a ? Object.fromEntries(['left', 'right'].map(s => [s, fs.readFileSync(`public/models/${s}.glb`, 'base64')])) : {})}` : null });
const lite = { name: 'lite', closeBundle() { fs.cpSync('public/sound', 'dist-artifact/sound', { recursive: true }); for (const f of fs.readdirSync('dist-artifact/assets')) if (f.startsWith('tracker')) fs.rmSync(`dist-artifact/assets/${f}`); } };
export default defineConfig(({ mode }) => {
  const a = mode === 'artifact';
  return { base: './', publicDir: a ? false : 'public', plugins: a ? [models(a), lite] : [models(a)], build: { target: 'esnext', chunkSizeWarningLimit: 1500, outDir: a ? 'dist-artifact' : 'dist' }, worker: { format: 'es' } };
});
