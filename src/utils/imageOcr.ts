import { Platform } from 'react-native';

let tesseractLoadPromise: Promise<any> | null = null;

function loadTesseractFromCdn(): Promise<any> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('OCR solo disponible en navegador web'));
  }
  const win = window as any;
  if (win.Tesseract) return Promise.resolve(win.Tesseract);
  if (tesseractLoadPromise) return tesseractLoadPromise;

  tesseractLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
    script.async = true;
    script.onload = () => {
      if (win.Tesseract) resolve(win.Tesseract);
      else reject(new Error('No se pudo inicializar el lector OCR'));
    };
    script.onerror = () => reject(new Error('No se pudo descargar el lector OCR'));
    document.head.appendChild(script);
  });

  return tesseractLoadPromise;
}

export async function extractTextFromImageOcr(imageDataUrl: string): Promise<string> {
  if (Platform.OS !== 'web') return '';
  try {
    const Tesseract = await loadTesseractFromCdn();
    const result = await Tesseract.recognize(imageDataUrl, 'spa+eng');
    return (result?.data?.text || '').trim();
  } catch (e) {
    console.warn('OCR fallback error:', e);
    return '';
  }
}
