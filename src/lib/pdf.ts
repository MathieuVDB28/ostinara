/**
 * Lire un PDF dans la page (pdf.js, charge au premier usage). La version
 * « legacy » marche aussi sur les iPhone et tablettes qui ne sont plus a jour.
 */
import type { PDFDocumentProxy } from "pdfjs-dist";

export type { PDFDocumentProxy };

const workerUrl = () => new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();

/**
 * Le moteur change d'adresse a chaque version de l'app : le demander une fois en
 * ligne le range dans le cache `pdf-worker`, pret pour lire sans reseau.
 */
export async function warmPdfWorker(): Promise<void> {
  if (!navigator.serviceWorker?.controller) return;
  await fetch(workerUrl()).then((response) => response.blob()).catch(() => undefined);
}

/** Leve si le fichier est abime, protege par mot de passe, ou n'est pas un PDF. */
export async function openPdf(file: Blob): Promise<PDFDocumentProxy> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl();
  return pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
}
