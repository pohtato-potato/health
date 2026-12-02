/**
 * Reads the text out of a screenshot, on the phone. tesseract.js is imported only when the Hevy reader opens (a lazy
 * chunk), and its worker, core and English model come from the app's own `ocr/` folder, never a CDN, so nothing leaves
 * the phone and it works offline once the service worker has cached them (vite.config.ts, runtimeCaching "ocr-v1").
 */
import { greyAndFlip, upscaleFactor } from './preprocess';

type Worker = import('tesseract.js').Worker;

let worker: Promise<Worker> | null = null;

/** The folder the OCR files are served from, next to the app. */
export function ocrBase(): string {
  return new URL('ocr/', typeof document !== 'undefined' ? document.baseURI : 'http://localhost/').href;
}

/** True when this phone's WebAssembly can run the faster SIMD build of the core. */
function hasSimd(): boolean {
  try {
    // A tiny module using a SIMD instruction (the same probe wasm-feature-detect uses).
    return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
  } catch {
    return false;
  }
}

export interface OcrProgress {
  status: string;
  /** 0..1 */
  progress: number;
}

let onProgress: ((p: OcrProgress) => void) | undefined;

function getWorker(): Promise<Worker> {
  if (!worker) {
    worker = (async () => {
      const { createWorker } = await import('tesseract.js');
      const base = ocrBase();
      const w = await createWorker('eng', 1, {
        workerPath: `${base}worker.min.js`,
        corePath: `${base}${hasSimd() ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js'}`,
        langPath: base.replace(/\/$/, ''),
        gzip: false,
        cacheMethod: 'none',
        workerBlobURL: false,
        logger: (m) => onProgress?.({ status: m.status, progress: m.progress }),
      });
      // One block of text keeps Hevy's single column in order.
      await w.setParameters({ tessedit_pageseg_mode: '6' as never });
      return w;
    })().catch((e) => {
      worker = null;
      throw e;
    });
  }
  return worker;
}

/** Draws the picture bigger, grey and dark-on-light, ready to read. */
async function prepare(file: Blob): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file);
  const k = upscaleFactor(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  greyAndFlip(img.data);
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** The text of one screenshot. */
export async function readScreenshot(file: Blob, progress?: (p: OcrProgress) => void): Promise<string> {
  onProgress = progress;
  const w = await getWorker();
  const canvas = await prepare(file);
  const { data } = await w.recognize(canvas);
  canvas.width = canvas.height = 0;
  return data.text;
}

/** Frees the worker (a few tens of MB) when the reader closes. */
export async function closeReader(): Promise<void> {
  const w = worker;
  worker = null;
  onProgress = undefined;
  if (w) await (await w).terminate().catch(() => undefined);
}
