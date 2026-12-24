/** A layer backed by explicitly authorized public image bytes. */
export interface ImageLayer {
  source: Blob;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ImageAction {
  layers: ImageLayer[];
}

/** Combines public image data without retaining any decoded bitmaps. */
export async function renderAction(canvas: HTMLCanvasElement, action: ImageAction): Promise<void> {
  const context = canvas.getContext('2d');
  if (context == null) throw new Error('2D canvas unavailable.');
  const bitmaps: ImageBitmap[] = [];
  try {
    for (const layer of action.layers) {
      if (![layer.x, layer.y, layer.width, layer.height].every(Number.isFinite) ||
          layer.width <= 0 || layer.height <= 0 ||
          !/^image\/(png|jpeg|webp|gif|avif)$/.test(layer.source.type)) {
        throw new Error('Unsupported public image layer.');
      }
      bitmaps.push(await createImageBitmap(layer.source));
    }
    context.clearRect(0, 0, canvas.width, canvas.height);
    for (let index = 0; index < bitmaps.length; index++) {
      const layer = action.layers[index];
      context.drawImage(bitmaps[index], layer.x, layer.y, layer.width, layer.height);
    }
  } finally {
    for (const bitmap of bitmaps) bitmap.close();
  }
}
