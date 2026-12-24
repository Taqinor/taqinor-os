// Nouveau fichier car : « Sur le toit », « Fin de journée » et le détail montrent les mêmes photos sans réseau.
import { readCache } from '../../offlinesync/readCache'

/* Verdict du tour 3 — sans réseau, l'image d'une photo déjà envoyée ne se recharge pas. Une petite copie est gardée
   sur le téléphone dès qu'elle s'est affichée une fois. UNE fiche pour toutes (la copie locale compte 30 fiches). */
const COTE_MAX = 240
export const VIGNETTES_MAX = 60
const FICHE = ['vignettes', 'toutes']
const cleDe = (src) => String(src).split('?')[0]

let ecritures = Promise.resolve()
/** Garde une image déjà réduite (adresse `data:`), les plus récentes d'abord conservées. */
export function garderVignette(src, donnees) {
  ecritures = ecritures.then(async () => {
    const { [cleDe(src)]: _, ...autres } = (await readCache.get(...FICHE))?.data ?? {}
    const toutes = [...Object.entries(autres), [cleDe(src), donnees]].slice(-VIGNETTES_MAX)
    await readCache.put(...FICHE, Object.fromEntries(toutes))
  }).catch(() => undefined)
  return ecritures
}

const faites = new Set()
/** À l'affichage d'une image : garde sa vignette, une fois par photo et par visite. */
export function garderDepuisImage(src, img) {
  const cle = cleDe(src)
  if (faites.has(cle) || !img?.naturalWidth || /^(data|blob):/.test(cle)) return
  try {
    const echelle = Math.min(1, COTE_MAX / Math.max(img.naturalWidth, img.naturalHeight))
    const toile = document.createElement('canvas')
    toile.width = Math.round(img.naturalWidth * echelle)
    toile.height = Math.round(img.naturalHeight * echelle)
    toile.getContext('2d').drawImage(img, 0, 0, toile.width, toile.height)
    garderVignette(src, toile.toDataURL('image/jpeg', 0.6))
    faites.add(cle)
  } catch { console.warn('vignettes : copie impossible') }
}

/** La vignette gardée, ou `null`. */
export async function lireVignette(src) {
  try { return (await readCache.get(...FICHE))?.data?.[cleDe(src)] ?? null } catch { return null }
}
