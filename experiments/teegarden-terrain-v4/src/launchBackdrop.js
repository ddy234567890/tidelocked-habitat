const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function pixelCanvas(width, height, className) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.className = className;
  return canvas;
}

function drawStars(canvas) {
  const context = canvas.getContext('2d');
  let seed = 2039;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let index = 0; index < 350; index++) {
    const x = Math.floor(random() * canvas.width);
    const y = Math.floor(random() * canvas.height);
    const brightness = random();
    context.fillStyle = brightness > .96 ? '#b3c5faab' : brightness > .76 ? '#7f9cd885' : '#546caa4d';
    context.fillRect(x, y, 1, 1);
    if (brightness > .97) {
      context.fillStyle = '#7890c642';
      context.fillRect(x + 1, y, 1, 1);
    }
  }
}

const SURFACE_COLORS = [
  [3, 4, 14], [9, 10, 35], [15, 18, 60], [24, 30, 100],
  [36, 43, 153], [61, 76, 216], [117, 143, 246], [187, 204, 254],
];

// 월드 좌표계에 작은 분화구를 배치해 원근에 따라 서로 다른 크기로 보이게 한다.
const CRATERS = [
  [-.36, 1.07, .088], [.25, 1.33, .09], [.64, 1.72, .10],
  [-.95, 1.85, .14], [.1, 2.03, .10], [-.70, 2.5, .18],
  [1.16, 2.68, .15], [-1.3, 3.3, .21], [.88, 3.7, .18],
];

function heightAt(x, z) {
  let height = .4 * Math.sin(x * 4 + Math.sin(z * 3)) * Math.sin(z * 5)
    + .18 * Math.sin(x * 15 - z * 12) + .07 * Math.sin(x * 46 + z * 39);
  for (const [cx, cz, radius] of CRATERS) {
    if (Math.abs(z - cz) > radius * 1.3 || Math.abs(x - cx) > radius * 1.3) continue;
    const d = Math.hypot(x - cx, z - cz) / radius;
    height += .36 * Math.max(0, 1 - Math.abs(d - .94) * 4)
      - .51 * Math.max(0, 1 - d * d);
  }
  return height;
}

function drawSurface(canvas) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const image = ctx.createImageData(width, height);
  for (let x = 0; x < width; x++) {
    const u = (x / width - .5) * 2;
    const horizon = height * (.17 + .055 * u * u)
      + 2.8 * Math.sin(u * 19) + 1.2 * Math.sin(u * 48) + .6 * Math.sin(u * 110);
    for (let y = 0; y < height; y++) {
      const depth = (y - horizon) / height;
      if (depth < -.036) continue;
      const dither = BAYER[(y % 4) * 4 + x % 4] / 16;
      let brightness;
      if (depth < 0) {
        brightness = 5.5 + depth * 145 + dither;
      } else {
        const z = .62 / (depth + .11);
        const wx = u * z * .85;
        const altitude = heightAt(wx, z);
        const slope = (altitude - heightAt(wx - .014, z + .018)) * 8;
        const haze = Math.exp(-depth * 12);
        brightness = 1.75 + 2.1 * haze + (slope * 2 + altitude * .9) * (1 - haze * .65) + dither;
      }
      const [r, g, b] = SURFACE_COLORS[Math.min(7, Math.max(0, Math.floor(brightness)))];
      const i = (y * width + x) * 4;
      image.data[i] = r;
      image.data[i + 1] = g;
      image.data[i + 2] = b;
      image.data[i + 3] = depth >= 0 ? 255 : Math.round(155 * (1 + depth / .036));
    }
  }
  ctx.putImageData(image, 0, 0);
}

export function mountLaunchBackdrop() {
  const backdrop = document.createElement('div');
  backdrop.className = 'launch-space';
  backdrop.setAttribute('aria-hidden', 'true');

  const stars = pixelCanvas(840, 480, 'launch-stars');
  const surface = pixelCanvas(640, 230, 'launch-surface');
  drawStars(stars);
  drawSurface(surface);
  backdrop.append(stars, surface);
  document.body.append(backdrop);
  return backdrop;
}
