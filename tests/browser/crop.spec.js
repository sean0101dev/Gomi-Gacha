import { test, expect } from '@playwright/test';

for (const [width, height, output] of [[1200, 800, 640], [800, 1200, 640], [2400, 1600, 1024], [300, 500, 240]]) {
  test(`pattern ${width}×${height}: guide alignment, JPEG pixels, same Blob and resized retake`, async ({ page }) => {
    await page.addInitScript(({ width, height }) => {
      navigator.mediaDevices.getUserMedia = async () => {
        const canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        const ctx = canvas.getContext('2d');
        const side = Math.min(width, height) * 0.8, x = (width - side) / 2, y = (height - side) / 2;
        ctx.fillStyle = '#ff00ff'; ctx.fillRect(0, 0, width, height); // must be entirely excluded
        ctx.fillStyle = '#00cc00'; ctx.fillRect(x, y, side, side);
        ctx.fillStyle = '#ffff00'; ctx.fillRect(x + side * .1, y + side * .1, side * .25, side * .25);
        ctx.fillStyle = '#ff0000'; ctx.fillRect(x + side * .65, y + side * .65, side * .25, side * .25);
        return canvas.captureStream(10);
      };
    }, { width, height });
    await page.goto('/');
    // Mount the public component API with a real consumer; compare returned Blob with preview bytes.
    await page.evaluate(async () => {
      const { default: React } = await import('/node_modules/.vite/deps/react.js');
      const { default: ReactDOM } = await import('/node_modules/.vite/deps/react-dom_client.js');
      const { createRoot } = ReactDOM;
      const { CameraCapture } = await import('/src/camera/CameraCapture.jsx');
      document.getElementById('root').style.display = 'none';
      const host = document.createElement('main'); document.body.append(host);
      host.style.cssText = 'max-width: 500px; margin:auto; padding:20px';
      createRoot(host).render(React.createElement(CameraCapture, { onCapture: value => { window.captured = value; } }));
    });
    await page.getByRole('button', { name: 'Open camera', exact: true }).click();
    const guide = page.getByRole('img', { name: 'Square crop guide' });
    await expect(guide).toBeVisible();
    async function assertGuide() {
      const video = await page.getByLabel('Live camera view').last().boundingBox();
      const box = await guide.boundingBox();
      const scale = Math.min(video.width / width, video.height / height);
      expect(box.width).toBeCloseTo(Math.min(width, height) * scale * .8, 0);
      expect(box.height).toBeCloseTo(box.width, 1);
      expect(box.x + box.width / 2).toBeCloseTo(video.x + video.width / 2, 0);
      expect(box.y + box.height / 2).toBeCloseTo(video.y + video.height / 2, 0);
    }
    await assertGuide();
    if (width === 1200) await page.screenshot({ path: '/private/tmp/binsense-square-live.png', fullPage: true });
    await page.getByRole('button', { name: 'Take photo', exact: true }).click();
    const photo = page.getByAltText('Captured items for this scan');
    await expect(photo).toBeVisible();
    const inspectPhoto = () => photo.evaluate(async img => {
      await img.decode();
      const blob = await fetch(img.src).then(r => r.blob());
      const [preview, handed] = await Promise.all([blob.arrayBuffer(), window.captured.blob.arrayBuffer()]);
      const canvas = document.createElement('canvas'); canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0);
      const pixel = (x, y) => Array.from(ctx.getImageData(Math.floor(x * canvas.width), Math.floor(y * canvas.height), 1, 1).data).slice(0, 3);
      return { width: img.naturalWidth, height: img.naturalHeight, metadata: [window.captured.width, window.captured.height],
        type: blob.type, size: blob.size, sameBytes: new Uint8Array(preview).every((v, i) => v === new Uint8Array(handed)[i]) && preview.byteLength === handed.byteLength,
        pixels: [[.03,.03],[.97,.03],[.03,.97],[.97,.97],[.5,.5],[.2,.2],[.8,.8]].map(([x,y]) => pixel(x,y)) };
    });
    function assertPhoto(data) {
    expect(data).toMatchObject({ height: data.width, metadata: [data.width, data.height], type: 'image/jpeg', sameBytes: true });
    expect(data.width).toBeGreaterThanOrEqual(output - 1);
    expect(data.width).toBeLessThanOrEqual(output);
    expect(data.size).toBeGreaterThan(0);
    for (const [index, expected] of [[0,[0,204,0]], [1,[0,204,0]], [2,[0,204,0]], [3,[0,204,0]], [4,[0,204,0]], [5,[255,255,0]], [6,[255,0,0]]]) {
      data.pixels[index].forEach((value, channel) => expect(Math.abs(value - expected[channel])).toBeLessThan(12));
    }
    }
    assertPhoto(await inspectPhoto());
    await expect(guide).toHaveCount(0);
    await page.getByRole('button', { name: 'Retake' }).click();
    await expect(guide).toBeVisible();
    await page.setViewportSize({ width: 740, height: 430 });
    await expect.poll(async () => {
      const box = await guide.boundingBox();
      const video = await page.getByLabel('Live camera view').last().boundingBox();
      return Math.abs(box.x + box.width / 2 - video.x - video.width / 2);
    }).toBeLessThan(.5);
    await assertGuide();
    await page.getByRole('button', { name: 'Take photo', exact: true }).click();
    await expect(photo).toBeVisible();
    assertPhoto(await inspectPhoto());
  });
}
