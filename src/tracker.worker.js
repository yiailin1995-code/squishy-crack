import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
let lm;
onmessage = async ({ data }) => {
  if (data.type === 'init') {
    try {
      const files = await FilesetResolver.forVisionTasks(data.base, true);
      const make = delegate => HandLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: `${data.base}/hand_landmarker.task`, delegate }, canvas: new OffscreenCanvas(1, 1),
        runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.35, minHandPresenceConfidence: 0.35, minTrackingConfidence: 0.35,
      });
      let delegate = 'GPU';
      try { lm = await make('GPU'); } catch (e) { delegate = 'CPU'; lm = await make('CPU'); }
      // the first run compiles shaders and can take seconds: get it over with while loading
      const c = new OffscreenCanvas(640, 480); c.getContext('2d').fillRect(0, 0, 640, 480);
      const f = c.transferToImageBitmap(); lm.detectForVideo(f, performance.now()); f.close();
      postMessage({ type: 'ready', delegate });
    } catch (e) { postMessage({ type: 'error', message: String(e?.message || e) }); }
    return;
  }
  const t = performance.now();
  try {
    const r = lm.detectForVideo(data.frame, data.time);
    postMessage({ type: 'hands', time: data.time, ms: performance.now() - t, w: data.frame.width, h: data.frame.height, image: r.landmarks, world: r.worldLandmarks, side: r.handedness.map(h => h[0].categoryName) });
  } catch (e) { postMessage({ type: 'hands', time: data.time, ms: 0, image: [], world: [], side: [], error: String(e) }); }
  data.frame.close();
};
