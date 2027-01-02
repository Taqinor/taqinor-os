// L'historique garde des phrases écrites par le serveur avec d'anciens mots (« cadence », « touche »). La fiche les
// redit avec ceux de l'écran (« suivi », « étape »). Seules ces phrases-là, reconnues par leur début : une note
// tapée par une personne n'est jamais réécrite.

const etapes = (n, suite = '') => (Number(n) > 1 ? `${n} étapes${suite && ` ${suite}s`}` : `${n} étape${suite && ` ${suite}`}`)

const PHRASES = [
  [/^Cadence toutes cadences arrêtée \((\d+) touche\(s\)\)/, (_t, n) => `Tout le suivi arrêté (${etapes(n)})`],
  [/^Cadence .+? arrêtée \((\d+) touche\(s\)\)/, (_t, n) => `Suivi arrêté (${etapes(n)})`],
  [/^Plan de relance initialisé — cadence « (.+?) » \((\d+) touche\(s\) prévue\(s\)/,
    (_t, nom, n) => `Plan de relance initialisé — suivi « ${nom} » (${etapes(n, 'prévue')}`],
  [/^WhatsApp ouvert — touche /, () => 'WhatsApp ouvert — étape '],
  [/^Cadence de relance non initialisée/, () => 'Suivi non démarré'],
  [/^Cadence après devis déjà en cours/, () => 'Suivi après devis déjà en cours'],
]

/** `texte` redit avec les mots de l'écran si c'est une phrase du serveur ; sinon rendu tel quel. */
export default function texteDuSuivi(texte) {
  if (typeof texte !== 'string') return texte
  for (const [forme, dire] of PHRASES) {
    if (forme.test(texte)) return texte.replace(forme, dire)
  }
  return texte
}
