// TP-05 — la chaîne technique du navigateur (« user agent ») lue en clair :
// « Téléphone Android, Chrome ». Fonction pure ; rien de reconnu → « Appareil inconnu ».

// L'ordre compte : iPhone/iPad avant « Mac », Android avant « Linux ».
const appareilDe = (ua) => {
  if (/iPad/.test(ua)) return 'iPad'
  if (/iPhone/.test(ua)) return 'iPhone'
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? 'Téléphone Android' : 'Tablette Android'
  if (/Windows/.test(ua)) return 'Ordinateur Windows'
  if (/Macintosh|Mac OS X/.test(ua)) return 'Ordinateur Mac'
  if (/CrOS/.test(ua)) return 'Ordinateur ChromeOS'
  if (/Linux/.test(ua)) return 'Ordinateur Linux'
  return null
}

// L'ordre compte : Edge, Opera et Samsung annoncent aussi « Chrome », et Chrome annonce « Safari ».
const NAVIGATEURS = [
  [/Edg(e|A|iOS)?\//, 'Edge'],
  [/OPR\/|Opera/, 'Opera'],
  [/SamsungBrowser\//, 'Samsung Internet'],
  [/Firefox\/|FxiOS\//, 'Firefox'],
  [/Chrome\/|CriOS\//, 'Chrome'],
  [/Safari\//, 'Safari'],
]

export function lireAppareil(chaine) {
  const ua = String(chaine || '')
  const appareil = appareilDe(ua)
  const navigateur = NAVIGATEURS.find(([motif]) => motif.test(ua))?.[1]
  return [appareil, navigateur].filter(Boolean).join(', ') || 'Appareil inconnu'
}
