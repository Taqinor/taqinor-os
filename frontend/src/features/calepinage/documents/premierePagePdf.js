/* ACAL1726 — la première page d'un PDF servi, dessinée en image pour la colonne d'aperçu de l'étape Documents.
   Ce module n'est JAMAIS importé en tête de fichier : `ApercuDocument` l'importe à la demande (`import()`), pour que
   pdfjs-dist et son worker (servi depuis NOTRE origine, comme `ventes/PdfCanvas.jsx`) ne pèsent pas dans la page. */
import * as pdfjsLib from 'pdfjs-dist'
import PdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?worker'

if (!pdfjsLib.GlobalWorkerOptions.workerPort) pdfjsLib.GlobalWorkerOptions.workerPort = new PdfWorker()

/** `blob` (octets du PDF servi) → URL de données PNG de la page 1 SEULE, large de `largeur` px CSS (rendu net ×2). */
export default async function premierePagePdf(blob, largeur = 304) {
  const data = new Uint8Array(await blob.arrayBuffer())
  const pdf = await pdfjsLib.getDocument({ data }).promise
  try {
    const page = await pdf.getPage(1)
    const base = page.getViewport({ scale: 1 })
    const vp = page.getViewport({ scale: (largeur / base.width) * 2 })
    const canvas = document.createElement('canvas')
    canvas.width = Math.floor(vp.width)
    canvas.height = Math.floor(vp.height)
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise
    return canvas.toDataURL('image/png')
  } finally {
    try { pdf.destroy() } catch (erreur) { console.warn('premierePagePdf : ignore', erreur) }
  }
}
