// @ts-check
/** @param {ReturnType<typeof import('./controllerScope.js').createControllerScope>} scope */
export function createDownload(scope) {
  /** @type {Map<string, number>} */
  const downloads = new Map();
  scope.onDestroy(() => {
    for (const [url, timer] of downloads) {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
    }
    downloads.clear();
  });

  /** @param {Blob} blob @param {string} filename */
  return function download(blob, filename) {
    if (scope.signal.aborted) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    downloads.set(url, setTimeout(() => {
      URL.revokeObjectURL(url);
      downloads.delete(url);
    }, 1000));
  };
}
