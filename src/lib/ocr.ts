import { createWorker, OEM } from 'tesseract.js';

const abs = (p: string) => new URL(`tesseract/${p}`, new URL(import.meta.env.BASE_URL, location.href)).href;

/**
 * Le schermate mescolano testo chiaro su scuro e scuro su chiaro: si misura quanto ogni
 * pixel si discosta dalla media intorno a sé, così il testo diventa sempre nero su bianco.
 */
export function flatten(rgba: Uint8ClampedArray, w: number, h: number): void {
  const integral = new Float64Array((w + 1) * (h + 1));
  const lum = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const l = (lum[i] = (rgba[i * 4]! * 77 + rgba[i * 4 + 1]! * 150 + rgba[i * 4 + 2]! * 29) >> 8);
      row += l;
      integral[(y + 1) * (w + 1) + x + 1] = integral[y * (w + 1) + x + 1]! + row;
    }
  }
  const r = Math.max(12, Math.round(w / 32));
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const sum = integral[y1 * (w + 1) + x1]! - integral[y0 * (w + 1) + x1]! - integral[y1 * (w + 1) + x0]! + integral[y0 * (w + 1) + x0]!;
      const i = y * w + x;
      const v = 255 - Math.min(255, Math.abs(lum[i]! - sum / ((x1 - x0) * (y1 - y0))) * 2.2);
      rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = v;
    }
  }
}

async function prepare(file: Blob): Promise<HTMLCanvasElement> {
  const img = await createImageBitmap(file);
  const target = Math.min(1500, Math.max(1100, img.width));
  let k = target / img.width;
  if (img.height * k > 6000) k = 6000 / img.height;
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  const d = ctx.getImageData(0, 0, c.width, c.height);
  flatten(d.data, c.width, c.height);
  ctx.putImageData(d, 0, 0);
  return c;
}

/** Legge gli screenshot sul telefono: nessuna immagine lascia il dispositivo. */
export async function readScreenshots(files: Blob[], onProgress: (p: number) => void): Promise<string[]> {
  let done = 0;
  const worker = await createWorker('ita', OEM.LSTM_ONLY, {
    workerPath: abs('worker.min.js'), corePath: abs('core/'), langPath: abs('lang'),
    workerBlobURL: false, cacheMethod: 'none', gzip: true,
    logger: (m) => { if (m.status === 'recognizing text') onProgress((done + m.progress) / files.length); },
    errorHandler: () => undefined,
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: '6' as never, preserve_interword_spaces: '1', user_defined_dpi: '300' });
    const out: string[] = [];
    for (const f of files) {
      const { data } = await worker.recognize(await prepare(f));
      out.push(data.text);
      done++;
    }
    return out;
  } finally {
    await worker.terminate();
  }
}
