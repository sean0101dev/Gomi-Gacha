export const CARD_WIDTH = 960;
export const CARD_HEIGHT = 1200;

function createSurface() {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Card canvas unavailable');
  return { canvas, ctx };
}

// Sample saturated print, ignoring transparent pixels and neutral highlights.
function inkHue(image) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 32;
  const ctx = tile.getContext('2d');
  ctx.drawImage(image, 0, 0, 32, 32);
  const pixels = ctx.getImageData(0, 0, 32, 32).data;
  const bins = new Float32Array(24);
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 200) continue;
    const [r, g, b] = pixels.subarray(i, i + 3);
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    if (chroma < 36) continue;
    const angle = Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b);
    bins[(24 + Math.round(angle * 12 / Math.PI)) % 24] += chroma;
  }
  const peak = Math.max(...bins);
  return peak ? bins.indexOf(peak) * 15 : 215;
}

function drawMount(ctx, { title, date, brand }, hue) {
  const tint = (shift, light) => `hsl(${hue + shift} 60% ${light}%)`;
  const paper = ctx.createLinearGradient(0, 0, 780, 1200);
  paper.addColorStop(0, tint(-25, 84));
  paper.addColorStop(.48, '#fffaf3');
  paper.addColorStop(1, tint(38, 78));
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  const disc = ctx.createLinearGradient(200, 210, 660, 950);
  disc.addColorStop(0, tint(22, 65));
  disc.addColorStop(1, tint(-15, 88));
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(480, 548, 390, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#ffffff42';
  for (let y = 160; y < 940; y += 12) {
    for (let x = 90 + y % 24 / 2; x < 880; x += 12) {
      ctx.fillRect(x, y, 3, 3);
    }
  }
  ctx.restore();
  ctx.strokeStyle = '#ffffffcf';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(16, 16, 928, 1168, 26);
  ctx.stroke();
  ctx.fillStyle = '#192034';
  ctx.font = 'italic 900 45px Helvetica Neue, sans-serif';
  ctx.fillText(brand, 60, 92, 480);
  ctx.textAlign = 'right';
  ctx.font = '26px ui-monospace, monospace';
  ctx.fillText(date, 900, 88, 330);
  ctx.textAlign = 'center';
  ctx.font = 'bold 62px Helvetica Neue, sans-serif';
  ctx.fillText(title, 480, 1116, 820);
  ctx.fillStyle = '#fff';
  for (const [x, y, radius] of [[151, 245, 44], [808, 837, 35], [862, 778, 17]]) {
    ctx.beginPath();
    ctx.moveTo(x, y - radius);
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      ctx.quadraticCurveTo(x, y, x + dx * radius, y + dy * radius);
    }
    ctx.fill();
  }
}

export async function renderCard(image, labels) {
  const base = createSurface();
  drawMount(base.ctx, labels, inkHue(image));
  const scale = Math.min(790 / image.naturalWidth, 824 / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  const bounds = { x: (CARD_WIDTH - width) / 2, y: 548 - height / 2, width, height };

  // Cast the object's actual alpha silhouette onto the mounting board. The
  // source itself is off-canvas so the shadow stays behind when the object tilts.
  const offset = CARD_WIDTH * 2;
  base.ctx.save();
  base.ctx.shadowColor = 'rgba(6, 30, 26, .32)';
  base.ctx.shadowBlur = 25;
  base.ctx.shadowOffsetX = offset + 15;
  base.ctx.shadowOffsetY = 30;
  base.ctx.drawImage(image, bounds.x - offset, bounds.y, width, height);
  base.ctx.restore();

  const composite = createSurface();
  composite.ctx.drawImage(base.canvas, 0, 0);
  composite.ctx.drawImage(image, bounds.x, bounds.y, width, height);
  const blob = await new Promise((resolve, reject) => {
    composite.canvas.toBlob(result => result?.size
      ? resolve(result)
      : reject(new Error('Empty card image')), 'image/png');
  });
  return { blob, mount: base.canvas, bounds };
}
