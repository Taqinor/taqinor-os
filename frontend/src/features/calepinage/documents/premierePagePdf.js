/* ACAL1726 — la première page d'un PDF servi, dessinée en image pour la colonne d'aperçu de l'étape Documents.
   Ce module n'est JAMAIS importé en tête de fichier : `ApercuDocument` l'importe à la demande (`import()`), pour que
   pdfjs-dist et son worker (servi depuis NOTRE origine, comme `ventes/PdfCanvas.jsx`) ne pèsent pas dans la page. */
import * as pdfjsLib from 'pdfjs-dist'
import PdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?worker'

if (!pdfjsLib.GlobalWorkerOptions.workerPort) pdfjsLib.GlobalWorkerOptions.workerPort = new PdfWorker()

const ECART = 10 // px CSS entre deux pages empilées

/** `blob` (octets du PDF servi) → URL de données PNG de la page 1, large de `largeur` px CSS (rendu net ×2). Lot 91 (P2) — page
    COUCHÉE suivie d'une autre page couchée (plan de pose) : les deux, l'une sous l'autre, remplissent le cadre debout de la
    maquette ; la réponse est alors `{ image, pages: 2 }`. */
export default async function premierePagePdf(blob, largeur = 304) {
  const data = new Uint8Array(await blob.arrayBuffer())
  const pdf = await pdfjsLib.getDocument({ data }).promise
  try {
    const dessiner = async (n) => {
      const page = await pdf.getPage(n)
      const base = page.getViewport({ scale: 1 })
      const vp = page.getViewport({ scale: (largeur / base.width) * 2 })
      const canvas = document.createElement('canvas')
      canvas.width = Math.floor(vp.width)
      canvas.height = Math.floor(vp.height)
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise
      return canvas
    }
    const couchee = (c) => c.width > c.height
    const premiere = await dessiner(1)
    const seconde = couchee(premiere) && pdf.numPages > 1 ? await dessiner(2) : null
    if (!seconde || !couchee(seconde)) return premiere.toDataURL('image/png')
    const pile = document.createElement('canvas')
    pile.width = premiere.width
    pile.height = premiere.height + ECART * 2 + seconde.height
    const dessin = pile.getContext('2d')
    dessin.drawImage(premiere, 0, 0)
    dessin.drawImage(seconde, 0, premiere.height + ECART * 2)
    return { image: pile.toDataURL('image/png'), pages: 2 }
  } finally {
    try { pdf.destroy() } catch (erreur) { console.warn('premierePagePdf : ignore', erreur) }
  }
}
