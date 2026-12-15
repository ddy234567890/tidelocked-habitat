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

// 두 잉크의 면적 비율로만 밝기를 표현한다. 같은 위치는 항상 같은 픽셀이다.
const DARK = [5, 7, 20];
const LIGHT = [173, 185, 225];
function grain(x, z) {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function stone(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  let a = x - ix, b = z - iz;
  a *= a * (3 - 2 * a);
  b *= b * (3 - 2 * b);
  const top = grain(ix, iz) * (1 - a) + grain(ix + 1, iz) * a;
  const bottom = grain(ix, iz + 1) * (1 - a) + grain(ix + 1, iz + 1) * a;
  return top * (1 - b) + bottom * b;
}
const craters = [[-.86,1.66,.13],[.73,1.48,.12],[-.25,1.24,.071],
  [1.72,2.7,.19],[-1.91,3.1,.16],[.06,2.33,.1],[-.5,2.6,.08]];
function relief(x,z) {
  const ridge = Math.abs(stone(x * 1.4 + 11,z * 1.4) - .48);
  let h = .14 * ridge + .036 * stone(x * 7,z * 7) + .011 * stone(x * 20,z * 20);
  for (const [cx,cz,r] of craters) {
    if (Math.abs(x-cx)>r*1.3 || Math.abs(z-cz)>r*1.3) continue;
    const d = Math.hypot(x-cx,z-cz)/r;
    h += r * (.18*Math.max(0,1-Math.abs(d-.91)*4) - .31*Math.max(0,1-d*d));
  }
  return h;
}

function drawSurface(canvas) {
  const ctx = canvas.getContext('2d');
  const {width:w,height:h} = canvas;
  const image = ctx.createImageData(w,h);
  function pixel(x,y,density) {
    const threshold = (4 * BAYER[(y & 3)*4 + (x & 3)] + [0,2,3,1][((y>>2)&1)*2+((x>>2)&1)] + .5)/64;
    const ink = density > threshold ? LIGHT : DARK;
    const i = (y*w+x)*4;
    image.data[i]=ink[0]; image.data[i+1]=ink[1]; image.data[i+2]=ink[2]; image.data[i+3]=255;
  }
  for(let x=0;x<w;x++){
    const u=(x/w-.5)*2;
    const horizon=Math.floor(h*(.215+.045*u*u));
    const peaks=Math.floor(horizon-h*(.025+.10*stone(u*8+3,6)+.027*stone(u*30,3)));
    for(let y=0;y<h;y++){
      const depth=(y-horizon)/h;
      if(y<peaks){
        // 빛이 대기 위로 희미해지는 곳에는 성긴 점만 남긴다.
        const density=.32*Math.exp((y-horizon)/(h*.09));
        if(density>.018 && density>(BAYER[(y&3)*4+(x&3)]+.5)/16)pixel(x,y,1);
      }else if(y<horizon){
        const face=.16+.36*stone(u*18+(y-peaks)*.036,4)+.22*(1-(y-peaks)/(horizon-peaks));
        pixel(x,y,face);
      }else{
        const z=.85/(depth+.09), wx=u*z*1.12;
        const e=.007+z*.002;
        const height=relief(wx,z);
        const slope=(height-relief(wx-e,z-e*.48))/e;
        const haze=Math.exp(-depth*10);
        const density=.21+.88*slope+.17*(stone(wx*3,z*3)-.5);
        pixel(x,y,haze*.59+(1-haze)*density);
      }
    }
  }
  ctx.putImageData(image,0,0);
}

export function mountLaunchBackdrop() {
  const backdrop = document.createElement('div');
  backdrop.className = 'launch-space';
  backdrop.setAttribute('aria-hidden', 'true');

  const stars = pixelCanvas(840, 480, 'launch-stars');
  const surface = pixelCanvas(512, 160, 'launch-surface');
  drawStars(stars);
  drawSurface(surface);
  backdrop.append(stars, surface);
  document.body.append(backdrop);
  return backdrop;
}
