// Repeatable CPU-only comparison. Canvas calls are stubs, so these are not display FPS.
import { runHeadlessBenchmark } from '../src/bench/headlessBench.js';

function createMockCtx() {
  const grad = { addColorStop() {} };
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    save() {},
    restore() {},
    setTransform() {},
    clearRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    rect() {},
    arcTo() {},
    clip() {},
    fill() {},
    stroke() {},
    setLineDash() {},
    drawImage() {},
    measureText(t) { return { width: String(t).length * 6 }; },
    fillText() {},
    createLinearGradient() { return grad; },
    createRadialGradient() { return grad; },
    fillRect() {},
    strokeRect() {},
  };
}

const canvas = { clientWidth: 1280, clientHeight: 720, getContext: createMockCtx };
globalThis.requestAnimationFrame = callback => callback(performance.now());
for (const perLayer of [5, 50]) {
  const samples = [];
  for (let run = 0; run < 9; run++) {
    const result = await runHeadlessBenchmark({ canvas, layers: 2, perLayer, dpr: 1, cruiseFrames: 360 });
    if (run >= 2) samples.push(result.phase2PanCruise.avgRenderMs);
  }
  console.log(perLayer * 2, 'buildings, median mean CPU ms per pan frame', samples.sort((a, b) => a - b)[3]);
}
