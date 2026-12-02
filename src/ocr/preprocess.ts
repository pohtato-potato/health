/**
 * Pixel clean-up before reading a screenshot. Hevy's dark mode is white text on black, which
 * the reader does badly; grey, flipped to dark-on-light, is far better. Pure, so the same
 * function runs on a canvas in the app and on raw pixels in the tests.
 */

/** Greys the RGBA pixels in place; flips them when the picture is mostly dark. Returns true if flipped. */
export function greyAndFlip(data: Uint8ClampedArray | Uint8Array): boolean {
  const n = data.length / 4;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const g = Math.round(0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]);
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = g;
    data[i * 4 + 3] = 255;
    sum += g;
  }
  const dark = n > 0 && sum / n < 128;
  if (dark) {
    for (let i = 0; i < n; i++) {
      const v = 255 - data[i * 4];
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v;
    }
  }
  return dark;
}

/** How much to enlarge: small phone captures read badly, so aim for about 1100 px wide; never beyond a pixel cap. */
export function upscaleFactor(width: number, height: number, targetWidth = 1100, maxPixels = 12_000_000): number {
  if (width <= 0 || height <= 0) return 1;
  let k = Math.max(1, targetWidth / width);
  while (k > 1 && width * k * height * k > maxPixels) k -= 0.25;
  return Math.max(1, Math.round(k * 100) / 100);
}
