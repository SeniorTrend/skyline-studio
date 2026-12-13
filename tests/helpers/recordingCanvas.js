// Capture drawing order and coordinates without relying on a browser rasterizer.
export function recordingCanvas() {
  const operations = [];
  const context = {
    operations,
    measureText(text) { return { width: String(text).length * 6 }; },
    createLinearGradient(...args) {
      const stops = [];
      operations.push({ method: 'gradient', args, stops });
      return { addColorStop(position, color) { stops.push([position, color]); } };
    },
    createRadialGradient() { return { addColorStop() {} }; },
  };
  for (const method of [
    'save', 'restore', 'setTransform', 'clearRect', 'drawImage', 'beginPath', 'closePath',
    'moveTo', 'lineTo', 'arcTo', 'arc', 'rect', 'clip', 'fill', 'stroke', 'fillRect',
    'strokeRect', 'fillText', 'setLineDash',
  ]) {
    context[method] = (...args) => {
      operations.push({ method, args, fill: context.fillStyle, stroke: context.strokeStyle });
    };
  }
  return { getContext: () => context, operations };
}
