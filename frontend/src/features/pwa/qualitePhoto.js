// AVPH1 — contrôle LOCAL et rapide de la qualité d'une photo de terrain
// (campagne L5 Visites : photos floues, sombres, illisibles = retour sur site).
// Aucun appel réseau, aucune dépendance : une version réduite de l'image
// (≤ ANALYSE_COTE px de grand côté) est passée en niveaux de gris, puis
//   - luminance moyenne (0-255)        → « sombre » sous SEUIL_SOMBRE ;
//   - variance du laplacien (4 voisins) → « floue » sous SEUIL_FLOU.
// Le résultat PROPOSE « Reprendre » ; il ne bloque JAMAIS la photo.
//
// Taille de prise : on garde la définition utile (≥ 2000 px de grand côté
// quand le capteur la donne) et on plafonne à PHOTO_GRAND_COTE_MAX pour ne
// pas envoyer 12 Mpx sur la 3G.

export const PHOTO_GRAND_COTE_MAX = 2560
export const PHOTO_QUALITE_JPEG = 0.85
export const ANALYSE_COTE = 320
export const SEUIL_SOMBRE = 50
export const SEUIL_FLOU = 40

/** Dimensions de prise : grand côté borné à `max`, ratio gardé, jamais agrandi. */
export function tailleCapture(largeur, hauteur, max = PHOTO_GRAND_COTE_MAX) {
  const w = Number(largeur) || 0
  const h = Number(hauteur) || 0
  const grand = Math.max(w, h)
  if (!grand || grand <= max) return { width: Math.round(w), height: Math.round(h) }
  const k = max / grand
  return { width: Math.round(w * k), height: Math.round(h * k) }
}

/**
 * Mesures sur des pixels RGBA (`ImageData.data`) : luminance moyenne et
 * variance du laplacien. Fonction pure (testable sans canvas).
 */
export function mesurerPixels(data, largeur, hauteur) {
  const n = largeur * hauteur
  if (!data || !n || data.length < n * 4) return null
  const gris = new Float32Array(n)
  let somme = 0
  for (let i = 0; i < n; i += 1) {
    const j = i * 4
    const y = 0.299 * data[j] + 0.587 * data[j + 1] + 0.114 * data[j + 2]
    gris[i] = y
    somme += y
  }
  const luminance = somme / n
  if (largeur < 3 || hauteur < 3) return { luminance, nettete: 0 }
  let s = 0
  let s2 = 0
  let m = 0
  for (let y = 1; y < hauteur - 1; y += 1) {
    for (let x = 1; x < largeur - 1; x += 1) {
      const i = y * largeur + x
      const lap = gris[i - 1] + gris[i + 1] + gris[i - largeur] + gris[i + largeur] - 4 * gris[i]
      s += lap
      s2 += lap * lap
      m += 1
    }
  }
  const moy = s / m
  return { luminance, nettete: s2 / m - moy * moy }
}

/** Verdict à partir des mesures ; `null` (mesure impossible) ⇒ rien à signaler. */
export function jugerQualite(mesure) {
  if (!mesure) return { sombre: false, floue: false }
  return {
    sombre: mesure.luminance < SEUIL_SOMBRE,
    floue: mesure.nettete < SEUIL_FLOU,
  }
}

/** Message court à afficher sous l'aperçu (ou `null` si la photo semble bonne). */
export function messageQualite({ sombre, floue }) {
  if (sombre && floue) return 'Photo sombre et floue : rapprochez une lumière, tenez le téléphone immobile, puis reprenez.'
  if (sombre) return 'Photo sombre : allumez la lampe ou rapprochez une lumière, puis reprenez.'
  if (floue) return 'Photo floue : tenez le téléphone immobile, touchez l’écran pour faire la mise au point, puis reprenez.'
  return null
}

/**
 * Analyse une source dessinable (canvas, vidéo, image) : réduit à
 * ANALYSE_COTE, lit les pixels, rend `{sombre, floue}`. Tout échec (pas de
 * canvas 2D, `getImageData` absent ou refusé) ⇒ rien à signaler — jamais
 * d'exception, jamais de blocage.
 */
export function analyserSource(source, largeur, hauteur) {
  try {
    if (typeof document === 'undefined' || !largeur || !hauteur) return jugerQualite(null)
    const { width, height } = tailleCapture(largeur, hauteur, ANALYSE_COTE)
    const c = document.createElement('canvas')
    c.width = width
    c.height = height
    const ctx = c.getContext('2d', { willReadFrequently: true })
    if (!ctx || typeof ctx.getImageData !== 'function') return jugerQualite(null)
    ctx.drawImage(source, 0, 0, width, height)
    const img = ctx.getImageData(0, 0, width, height)
    return jugerQualite(mesurerPixels(img?.data, width, height))
  } catch {
    return jugerQualite(null)
  }
}
