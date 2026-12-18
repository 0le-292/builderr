/* Two sample map images for the draft, drawn from the same height field. */
const mapWidth = 2400, mapHeight = 1735;

function drawRelief(canvas) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const image = ctx.createImageData(width, height);
  const pixels = new Uint32Array(image.data.buffer);
  const style = getComputedStyle(canvas);
  // Sample the design colours in sRGB, including CSS colour mixes.
  function swatch(name) {
    ctx.fillStyle = style.getPropertyValue('--' + name);
    ctx.fillRect(0, 0, 1, 1);
    return ctx.getImageData(0, 0, 1, 1).data;
  }
  function ramp(from, to) {
    const a = swatch(from), b = swatch(to);
    return Array.from({ length: 64 }, (_, i) => {
      const color = a.map((v, k) => v + (b[k] - v) * i / 63);
      return new Uint32Array(color.buffer)[0];
    });
  }
  const sea = ramp('deep', 'shoal');
  const land = ramp('plain', 'ridge');
  const coast = ramp('shoal', 'ridge');

  // Repeatable, progressively smaller folds in the terrain.
  let seed = 112;
  const field = Float32Array.from({ length: 65536 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  });
  function noise(x, y) {
    const i = Math.floor(x), j = Math.floor(y);
    let u = x - i, v = y - j;
    u *= u * (3 - 2 * u);
    v *= v * (3 - 2 * v);
    const k = i + j * 256;
    return (field[k & 65535] * (1 - u) + field[(k + 1) & 65535] * u) * (1 - v)
      + (field[(k + 256) & 65535] * (1 - u) + field[(k + 257) & 65535] * u) * v;
  }
  const heights = new Float32Array(width * height);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const x = i / width, y = j / height;
      const strait = x - .5 + .18 * (y - .5) + .09 * Math.sin(12 * y);
      let z = .15 - Math.abs(Math.abs(strait) - .26) + .15 * noise(x * 5, y * 4);
      let a = x * 10 + .35 * noise(7 * x, 6 * y), b = y * 7 + .35 * noise(9 * x, 8 * y);
      for (let scale = .11; scale > .0009; scale *= .6) {
        z += scale * (.43 - Math.abs(noise(a, b)));
        [a, b] = [1.6 * a - 1.2 * b, 1.2 * a + 1.6 * b];
      }
      heights[j * width + i] = z;
    }
  }
  for (let i = 0; i < heights.length; i++) {
    const z = heights[i];
    const slope = z - (heights[i - width - 1] ?? z);
    if (Math.abs(z) < .002) pixels[i] = coast[36];
    else if (z < 0) pixels[i] = sea[Math.max(0, 42 + Math.floor(z * 280) + (z % .03 > -.001 ? 10 : 0))];
    else {
      const shade = z * 95 + slope * 1900 + (z % .04 < .002 ? 8 : 0);
      pixels[i] = land[Math.max(0, Math.min(63, Math.round(9 + shade)))];
    }
  }
  ctx.putImageData(image, 0, 0);
}
