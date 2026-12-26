import { defineConfig } from 'vite';
import fs from 'node:fs';
// `npm run build:artifact` makes a mouse-only copy for a Claude artifact: no camera (blocked there). The sounds come from the reference video, used with its maker's permission.
// An artifact takes no .glb files, so the hands travel inside the script.
const models = a => ({ name: 'models', resolveId: id => id === 'virtual:models' ? '\0models' : null, load: id => id === '\0models' ? `export default ${JSON.stringify(a ? Object.fromEntries(['left', 'right'].map(s => [s, fs.readFileSync(`public/models/${s}.glb`, 'base64')])) : {})}` : null });
const lite = { name: 'lite', closeBundle() { fs.cpSync('public/sound', 'dist-artifact/sound', { recursive: true }); for (const f of fs.readdirSync('dist-artifact/assets')) if (f.startsWith('tracker')) fs.rmSync(`dist-artifact/assets/${f}`); } };
// Toys with recordings of their own (public/sound). Name one in PRIVATE as well while its maker has not agreed to publication:
// it is then played on this machine only and left out of every build. Keep its files out of git too, with a line in .gitignore.
const OWN = ['egg'], PRIVATE = [];
const keep = a => ({ name: 'keep-private', closeBundle() { const d = `${a ? 'dist-artifact' : 'dist'}/sound`; if (fs.existsSync(d)) for (const f of fs.readdirSync(d)) if (PRIVATE.some(p => f.startsWith(p))) fs.rmSync(`${d}/${f}`); } });
export default defineConfig(({ mode, command }) => {
  const a = mode === 'artifact';
  // a toy without its own recordings shares the others'
  const define = { __OWN_SOUNDS__: JSON.stringify(OWN.filter(f => fs.existsSync(`public/sound/${f}.json`) && !(command === 'build' && PRIVATE.includes(f)))) };
  return { base: './', define, publicDir: a ? false : 'public', plugins: a ? [models(a), lite, keep(a)] : [models(a), keep(a)], build: { target: 'esnext', chunkSizeWarningLimit: 1500, outDir: a ? 'dist-artifact' : 'dist', ...(a ? {} : { rolldownOptions: { input: ['index.html', 'slap.html'] } }) }, worker: { format: 'es' } };
});
