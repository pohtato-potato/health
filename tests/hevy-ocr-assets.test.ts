import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { greyAndFlip, upscaleFactor } from '../src/ocr/preprocess';

describe('OCR files served from the app', () => {
  it.each(['worker.min.js', 'tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'eng.traineddata'])('public/ocr/%s is there', (f) => {
    const p = new URL(`../public/ocr/${f}`, import.meta.url);
    expect(existsSync(p)).toBe(true);
    expect(statSync(p).size).toBeGreaterThan(50_000);
  });
});

describe('picture clean-up before reading', () => {
  it('flips a dark picture to dark-on-light, in grey', () => {
    const px = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255]);
    expect(greyAndFlip(px)).toBe(true);
    expect(Array.from(px.slice(0, 4))).toEqual([0, 0, 0, 255]);
    expect(Array.from(px.slice(4, 8))).toEqual([255, 255, 255, 255]);
  });
  it('leaves a light picture dark-on-light, only greyed', () => {
    const px = new Uint8ClampedArray([255, 255, 255, 255, 255, 255, 255, 255, 0, 0, 0, 255]);
    expect(greyAndFlip(px)).toBe(false);
    expect(px[4]).toBe(255);
  });
  it('enlarges small captures, not big ones, within a pixel cap', () => {
    expect(upscaleFactor(270, 1459)).toBeCloseTo(4.07, 1);
    expect(upscaleFactor(1080, 2400)).toBeCloseTo(1.02, 1);
    expect(upscaleFactor(1400, 3000)).toBe(1);
    expect(1000 * upscaleFactor(1000, 12000) * 12000 * upscaleFactor(1000, 12000)).toBeLessThanOrEqual(12_000_000);
  });
});
