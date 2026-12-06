/**
 * Utilidades ligeras de detección facial y prueba de vida (Face Scan Beta)
 * ejecutadas 100 % en el navegador del usuario.
 */

export interface FrameFaceAnalysis {
  meanLuma: number;
  stddevLuma: number;
  ovalSkinRatio: number;
  faceDetected: boolean;
  faceScore: number;
  detectorEngine: 'native-face-detector' | 'canvas-oval-heuristic';
}

interface NativeFaceDetectorResult {
  boundingBox: DOMRectReadOnly;
}

interface WindowWithFaceDetector extends Window {
  FaceDetector?: new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => {
    detect: (image: CanvasImageSource) => Promise<NativeFaceDetectorResult[]>;
  };
}

function isLikelySkinTone(r: number, g: number, b: number): boolean {
  // Modelo YCbCr tolerante a distintos tonos de piel andina y luz natural/interior
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  return y > 40 && cb >= 75 && cb <= 135 && cr >= 128 && cr <= 180;
}

export async function analyzeVideoOrImageFrame(canvas: HTMLCanvasElement): Promise<FrameFaceAnalysis> {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || canvas.width === 0 || canvas.height === 0) {
    return {
      meanLuma: 0,
      stddevLuma: 0,
      ovalSkinRatio: 0,
      faceDetected: false,
      faceScore: 0,
      detectorEngine: 'canvas-oval-heuristic',
    };
  }

  const w = canvas.width;
  const h = canvas.height;
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  let sumLuma = 0;
  let sumSq = 0;
  let totalPixels = 0;
  let ovalPixels = 0;
  let ovalSkinPixels = 0;

  const cx = w / 2;
  const cy = h / 2;
  const rx = w * 0.24;
  const ry = h * 0.34;

  // Muestreo paso 2 para velocidad fluida a ~10-15 fps en móviles
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      sumLuma += luma;
      sumSq += luma * luma;
      totalPixels += 1;

      const norm = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (norm <= 1.0) {
        ovalPixels += 1;
        if (isLikelySkinTone(r, g, b)) {
          ovalSkinPixels += 1;
        }
      }
    }
  }

  const meanLuma = totalPixels > 0 ? sumLuma / totalPixels : 0;
  const variance = totalPixels > 0 ? Math.max(0, sumSq / totalPixels - meanLuma * meanLuma) : 0;
  const stddevLuma = Math.sqrt(variance);
  const ovalSkinRatio = ovalPixels > 0 ? ovalSkinPixels / ovalPixels : 0;

  let nativeDetected = false;
  let detectorEngine: FrameFaceAnalysis['detectorEngine'] = 'canvas-oval-heuristic';

  const wWithFd = window as WindowWithFaceDetector;
  if (typeof wWithFd.FaceDetector === 'function') {
    try {
      const detector = new wWithFd.FaceDetector({ fastMode: true, maxDetectedFaces: 2 });
      const faces = await detector.detect(canvas);
      if (faces.length >= 1) {
        nativeDetected = true;
        detectorEngine = 'native-face-detector';
      }
    } catch {
      // Fallback silencioso a heurística canvas
    }
  }

  const goodLight = meanLuma >= 35 && meanLuma <= 235;
  const goodDetail = stddevLuma >= 12;
  const heuristicDetected = goodLight && goodDetail && ovalSkinRatio >= 0.14;

  const faceDetected = nativeDetected || heuristicDetected;
  const baseScore = nativeDetected ? 0.78 : 0.45 + Math.min(0.42, ovalSkinRatio * 0.9);
  const lightBonus = goodLight && goodDetail ? 0.12 : 0;
  const faceScore = Math.min(0.98, Number((baseScore + lightBonus).toFixed(3)));

  return {
    meanLuma: Number(meanLuma.toFixed(1)),
    stddevLuma: Number(stddevLuma.toFixed(1)),
    ovalSkinRatio: Number(ovalSkinRatio.toFixed(3)),
    faceDetected,
    faceScore,
    detectorEngine,
  };
}

export function computeFrameMotion(prevGray: Uint8Array | null, canvas: HTMLCanvasElement): {
  motion: number;
  sample: Uint8Array;
} {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { motion: 0, sample: new Uint8Array(0) };

  const w = canvas.width;
  const h = canvas.height;
  const data = ctx.getImageData(0, 0, w, h).data;
  const step = 8;
  const cols = Math.ceil(w / step);
  const rows = Math.ceil(h / step);
  const sample = new Uint8Array(cols * rows);

  let k = 0;
  let diffSum = 0;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const idx = (y * w + x) * 4;
      const g = Math.round(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
      sample[k] = g;
      if (prevGray && k < prevGray.length) {
        diffSum += Math.abs(g - prevGray[k]);
      }
      k += 1;
    }
  }

  const motion = prevGray && prevGray.length === sample.length && k > 0 ? diffSum / k : 0;
  return { motion, sample };
}
