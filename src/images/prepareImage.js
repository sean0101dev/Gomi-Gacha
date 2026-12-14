/** Turn a picked image file into a size-limited JPEG, matching what CameraCapture hands off. */
export async function prepareImageFile(file, { maxEdge = 1024, quality = 0.85 } = {}) {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Unreadable image'));
      element.src = url;
    });
    const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve, reject) => canvas.toBlob(
      result => (result?.size ? resolve(result) : reject(new Error('Empty image'))), 'image/jpeg', quality));
    return { blob, width: canvas.width, height: canvas.height, capturedAt: new Date().toISOString(), source: 'upload' };
  } finally {
    URL.revokeObjectURL(url);
  }
}
