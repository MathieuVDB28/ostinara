/**
 * Lire un PDF dans la page (pdf.js, charge au premier usage). La version
 * « legacy » marche aussi sur les iPhone et tablettes qui ne sont plus a jour.
 */
import type { PDFDocumentProxy } from "pdfjs-dist";

export type { PDFDocumentProxy };

/** Leve si le fichier est abime, protege par mot de passe, ou n'est pas un PDF. */
export async function openPdf(file: Blob): Promise<PDFDocumentProxy> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  return pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
}
