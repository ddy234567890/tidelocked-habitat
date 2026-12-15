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

function drawPlanet(canvas) {
  const context = canvas.getContext('2d');
  const { width, height } = canvas;
  const image = context.createImageData(width, height);
  const radius = width * .475;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const nx = (x - width / 2) / radius;
      const ny = (y - height / 2) / radius;
      const distance = nx * nx + ny * ny;
      if (distance > 1) continue;
      const nz = Math.sqrt(1 - distance);
      const light = Math.max(0, -.7 * nx - .48 * ny + .28 * nz);
      const terrain = Math.sin(12 * ny + 2 * Math.sin(9 * nx) + 3 * nz) * .08
        + Math.sin(32 * nx + 17 * ny) * .03;
      const dither = BAYER[(y % 4) * 4 + x % 4] / 16;
      const shade = Math.max(0, Math.floor((light * (.67 + terrain) + dither * .12) * 8));
      const rim = Math.max(0, 1 - nz * 8) * light;
      const i = (y * width + x) * 4;
      image.data[i] = 5 + shade * 6 + rim * 30;
      image.data[i + 1] = 7 + shade * 8 + rim * 39;
      image.data[i + 2] = 19 + shade * 16 + rim * 66;
      image.data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
}

export function mountLaunchBackdrop() {
  const backdrop = document.createElement('div');
  backdrop.className = 'launch-space';
  backdrop.setAttribute('aria-hidden', 'true');

  const stars = pixelCanvas(840, 480, 'launch-stars');
  const planet = pixelCanvas(272, 272, 'launch-planet');
  drawStars(stars);
  drawPlanet(planet);
  backdrop.append(stars, planet);
  document.body.append(backdrop);
  return backdrop;
}
