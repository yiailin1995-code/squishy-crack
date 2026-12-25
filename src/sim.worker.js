import { createCore } from './core.js';
import { init, reset, frame } from './block.js';

init(createCore()); reset(1); postMessage({ type: 'ready' });
onmessage = ({ data: m }) => {
  if (m.type === 'reset') { reset(m.seed, m.kind); return; }
  const r = frame(m); postMessage(r, [r.shards, r.verts, r.index, r.yolk].filter(Boolean).map(a => a.buffer));
};
