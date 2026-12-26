// Where to hold the hand. Tried out with the real reader: beside the face, about as high, half an arm from the camera is where it is found best; at the edge
// of the picture hardly ever. A drawn hand shows the place, and words say what to change. No page in here, so it can be tested.
export const SPOT = { x: 0.3, y: 0.55, tall: 0.45 }; // the drawn hand: how far from the middle, as a share of the width; how far down; how big, as a share of the short side
const NEAR = 1.7, FAR = 0.5; // how many times bigger or smaller than the drawn one a hand may be
const OFF = 0.5;  // and how far from it, in drawn hands
const EDGE = 0.012; // a point this close to the edge means that there is more outside

/** How well a hand, as points 0…1 across a picture of w by h, fills the drawn one: { side, ok, say }. side 1: on the player's right. */
export function advise(l, w, h) {
  const x = l.map(p => p.x), y = l.map(p => p.y), a = Math.min(...x), b = Math.max(...x), c = Math.min(...y), d = Math.max(...y), side = a + b < 1 ? 1 : -1; // the camera sees the player's right on its left
  const tall = SPOT.tall * Math.min(w, h), size = Math.max((b - a) * w, (d - c) * h) / tall, out = (Math.abs((a + b) / 2 - 0.5) - SPOT.x) * w / tall, down = ((c + d) / 2 - SPOT.y) * h / tall;
  const say = size > NEAR ? '太近了，往後退一點' : c < EDGE || down < -OFF ? '手再低一點' : d > 1 - EDGE || down > OFF ? '手再高一點' : a < EDGE || b > 1 - EDGE || out > OFF ? '手往中間一點' : out < -OFF ? '手往旁邊一點' : size < FAR ? '再靠近鏡頭一點' : '';
  return { side, ok: !say, say: say || '很好，先別動' };
}

const STAY = 600; // ms a hand has to be in place,
const BLINK = 400; // and may go unread for in between
/** The start of a game with the camera: has the player put a hand into the drawn one? */
export function createAim() {
  let since = null, ok = -1e9, side = 0, said = '';
  return {
    /** l: the points of the hand, or null when none was found. Returns { k: 0…1 how nearly done, side: which of the drawn hands, 0 for both, say }. */
    feed(now, l, w, h) {
      const a = l && advise(l, w, h); if (a) side = a.side; if (a?.ok) { since ??= now; ok = now; } else if (a || now - ok > BLINK) since = null; if (!a && now - ok > BLINK * 3) { side = 0; said = ''; } if (a) said = a.say;
      return { k: since === null ? 0 : Math.min(1, (now - since) / STAY), side, say: said };
    },
  };
}

const FINGERS = [[[-0.02, 0.3], [-0.22, 0.12], [-0.33, -0.03]], [[-0.13, 0.05], [-0.17, -0.33]], [[-0.03, 0], [-0.04, -0.42]], [[0.07, 0.02], [0.09, -0.36]], [[0.16, 0.08], [0.21, -0.22]]]; // thumb first; 1 is the height of the hand
const PALM = [[-0.06, 0.08], [0.1, 0.1], [0.06, 0.32], [-0.03, 0.32]];
/** Draws an open hand around (x, y) on a canvas, thumb to the left (1) or to the right (-1). `sheet` is a spare canvas to put it together on. */
export function drawHand(g, sheet, x, y, tall, thumb, colour, fill = 0.16) {
  const n = Math.ceil(tall * 1.3), line = Math.max(2, tall * 0.02), s = sheet.getContext('2d'); if (sheet.width !== n || sheet.height !== n) { sheet.width = n; sheet.height = n; }
  const path = (list, wide) => { s.lineWidth = wide; s.beginPath(); list.forEach(([a, b], i) => s[i ? 'lineTo' : 'moveTo'](a * tall, b * tall)); }, hand = more => { FINGERS.forEach((f, i) => { path(f, tall * (i ? 0.1 : 0.115) + more); s.stroke(); }); path(PALM, tall * 0.2 + more); s.closePath(); s.stroke(); s.fill(); };
  const put = (more, alpha) => {
    s.setTransform(1, 0, 0, 1, 0, 0); s.clearRect(0, 0, n, n); s.setTransform(thumb, 0, 0, 1, n / 2, n / 2); s.lineCap = s.lineJoin = 'round'; s.strokeStyle = s.fillStyle = colour; hand(more);
    if (more) { s.globalCompositeOperation = 'destination-out'; hand(0); s.globalCompositeOperation = 'source-over'; } g.globalAlpha = alpha; g.drawImage(sheet, x - n / 2, y - n / 2); g.globalAlpha = 1; // the outline is what a thicker hand has more than a thinner one
  };
  put(0, fill); put(line * 2, 1);
}
