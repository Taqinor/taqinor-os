// Petit lexique du suivi commercial : le mot qu'emploie le code ou le cahier,
// et LE mot à afficher. Les mots affichés sont ceux déjà à l'écran (boutons
// « Sauter », « Reporter », « Confier », statut « En retard ») ; « passer »,
// « sans suite » et « classer » viennent du cahier du suivi. Partout « fiche »,
// jamais « dossier ». L5S-284 — « sauter » clôt l'étape (elle devient « sautée ») ;
// « passer » va à la ligne suivante sans rien écrire (L5S-149) :
// aucun geste qui écrit ne s'appelle « Passer ».
export const LEXIQUE = Object.freeze({
  etape: 'étape',
  en_retard: 'en retard',
  fiche: 'fiche',
  sans_suite: 'sans suite',
  passer: 'passer',
  sauter: 'sauter',
  reporter: 'reporter',
  confier: 'confier',
  classer: 'classer',
  remarque: 'remarque',
  decision: 'demande de décision',
  numero_a_corriger: 'numéro à corriger',
})

/** Les mots du moteur qui ne doivent jamais se lire à l'écran. */
export const MOTS_INTERDITS = Object.freeze(['touche', 'cadence'])

// Mot entier (pluriel compris), sans casse. Pas de `\b` : il coupe sur les
// lettres accentuées (« touché » ne serait pas vu comme un autre mot).
const MOTIF_INTERDIT = new RegExp(
  `(?<![\\p{L}\\p{N}_])(${MOTS_INTERDITS.join('|')})s?(?![\\p{L}\\p{N}_])`, 'iu',
)

// L5S-183 — deux mots pour la même chose : « dossier » se dit « fiche » et « échu » se dit « en retard ». Un
// dossier d'aide ou de subvention (FDA) est un vrai dossier, pas une fiche.
const MOTIF_SYNONYME = /(?<![\p{L}\p{N}_])(dossiers?(?! (?:FDA|d.aide|de subvention))|échue?s?)(?![\p{L}\p{N}_])/iu

/** Vrai si le texte dit autrement ce que le lexique nomme déjà. */
export function emploieSynonyme(texte) {
  return MOTIF_SYNONYME.test(texte || '')
}

/** Vrai si le texte emploie l'un des mots interdits à l'écran. */
export function emploieMotInterdit(texte) {
  return MOTIF_INTERDIT.test(texte || '')
}
