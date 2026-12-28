import { expect, test } from '@playwright/test';

test('authorized synthetic PNG and differing action layers render actual pixels', async ({ page }) => {
  await page.goto('/tests/media/fixtures/red.png');
  const result = await page.evaluate(async () => {
    const { pageReader } = await import('/src/media/reader.ts' as string) as typeof import('../../src/media/reader');
    const png = (color: string, size: number) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const context = canvas.getContext('2d')!;
      context.fillStyle = color;
      context.fillRect(0, 0, size, size);
      return canvas.toDataURL('image/png').split(',')[1];
    };
    const base = { id: '0', bytes: png('red', 8), width: 8, height: 8 };
    const patch = (id: string, bytes: string) => ({
      ...base, id, faces: [{ left: 2, top: 2, width: 4, height: 4, bytes }],
    });
    const blue = png('blue', 4);
    const pages = [base, patch('1', blue), patch('2', png('lime', 4)), patch('3', png('transparent', 4))];
    const wrongSize = patch('4', base.bytes);
    const truncated = patch('5', blue.slice(0, 32)); // Only the 24-byte PNG prefix through IHDR dimensions.
    const decode = pageReader([...pages, wrongSize, truncated], undefined, '', async () => {
      throw new Error('Embedded PNGs must not fetch a stream.');
    });
    const pixels = [];
    for (const page of pages) {
      const { media } = await decode(page);
      if (!media) throw new Error('Expected an image page.');
      const bitmap = await createImageBitmap(media);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const context = canvas.getContext('2d')!;
        context.drawImage(bitmap, 0, 0);
        const at = (x: number, y: number) => [...context.getImageData(x, y, 1, 1).data];
        pixels.push({ center: at(3, 3), outside: at(0, 0) });
      } finally { bitmap.close(); }
    }
    const failure = (error: Error) => error.name;
    return { pixels, wrongSize: await decode(wrongSize).catch(failure), truncated: await decode(truncated).catch(failure) };
  });
  const red = [255, 0, 0, 255];
  expect(result.pixels).toEqual([
    { center: red, outside: red },
    { center: [0, 0, 255, 255], outside: red },
    { center: [0, 255, 0, 255], outside: red },
    { center: [0, 0, 0, 0], outside: red },
  ]);
  expect(result.wrongSize).toBe('CorruptMediaError');
  expect(result.truncated).toBe('DecodeMediaError');
});

test('authorized synthetic unencrypted VP9 MP4 decodes a non-first frame', async ({page}) => {
  await page.goto('/tests/media/fixtures/red.png');
  const result = await page.evaluate(async () => {
    const response = await fetch('/tests/media/fixtures/colors-vp9.mp4');
    if (!response.ok) throw new Error('Local synthetic fixture unavailable.');
    const video = document.createElement('video');
    video.muted = true;
    document.body.append(video);
    const url = URL.createObjectURL(new Blob([await response.arrayBuffer()], {type:'video/mp4'}));
    try {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 32;
      const ctx = canvas.getContext('2d')!;
      // For a paused seek into a 2 fps frame, engines report either the
      // frame's original PTS or the seek time. Verify both the playhead and
      // the presented frame before inspecting its pixels.
      const sample = (time: number, start: () => void) => new Promise<number[]>((resolve,reject) => {
        const pts = Math.floor(time * 2) / 2;
        let callback: number;
        const cleanup = () => {
          video.cancelVideoFrameCallback(callback);
          video.removeEventListener('error', onError);
          clearTimeout(timeout);
        };
        const onError = () => { cleanup(); reject(new Error('VP9 MP4 unsupported')); };
        const timeout = setTimeout(() => { cleanup(); reject(new Error('Expected VP9 frame was not presented')); },5000);
        const onFrame: VideoFrameRequestCallback = (_, metadata) => {
          const presented = [pts, time].some(t => Math.abs(metadata.mediaTime - t) <= 0.001);
          if (!presented || Math.abs(video.currentTime - time) > 0.001) {
            callback = video.requestVideoFrameCallback(onFrame);
            return;
          }
          cleanup();
          try {
            ctx.drawImage(video,0,0);
            resolve([...ctx.getImageData(16,16,1,1).data]);
          } catch (error) { reject(error); }
        };
        video.addEventListener('error',onError);
        callback = video.requestVideoFrameCallback(onFrame);
        try { start(); } catch (error) { cleanup(); reject(error); }
      });
      const first = await sample(0,() => { video.src = url; });
      const later = await sample(1.25,() => { video.currentTime = 1.25; });
      const back = await sample(0,() => { video.currentTime = 0; });
      return {first,later,back};
    } finally {
      video.remove();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
    }
  });
  expect(result.first[0]).toBeGreaterThan(220);
  expect(result.first[2]).toBeLessThan(30);
  expect(result.later[2]).toBeGreaterThan(220);
  expect(result.later[0]).toBeLessThan(30);
  expect(result.back[0]).toBeGreaterThan(220);
  expect(result.back[2]).toBeLessThan(30);
});

test('synthetic published icon and cover JPEGs decode to distinct visible artwork', async ({page}) => {
  await page.goto('/tests/media/fixtures/red.png');
  const artwork = await page.evaluate(async () => {
    const load = async (name:string) => {
      const response = await fetch(`/tests/media/fixtures/${name}`);
      const bitmap = await createImageBitmap(await response.blob());
      try {
        const canvas = document.createElement('canvas');
        canvas.width=bitmap.width; canvas.height=bitmap.height;
        const ctx=canvas.getContext('2d')!;
        ctx.drawImage(bitmap,0,0);
        return {
          dimensions:[bitmap.width,bitmap.height],
          center:[...ctx.getImageData(Math.floor(bitmap.width*.5),Math.floor(bitmap.height*.3),1,1).data],
          lower:[...ctx.getImageData(Math.floor(bitmap.width*.5),Math.floor(bitmap.height*.95),1,1).data],
        };
      } finally { bitmap.close(); }
    };
    return await Promise.all(['source-icon.jpg','cover.jpg','crop-thumbnail.jpg'].map(load));
  });
  expect(artwork.map(item=>item.dimensions)).toEqual([[192,192],[360,540],[384,384]]);
  for (const item of artwork) {
    expect(item.center).not.toEqual(item.lower);
    expect(item.center[3]).toBe(255);
    expect(item.lower[3]).toBe(255);
  }
});
