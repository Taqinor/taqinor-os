// CAD17 — la SUITE annoncée d'une réponse, DÉRIVÉE du moteur.
//
// Cause commune de CAD1, CAD3, CAD16 et CAD97 : les phrases « suite » du
// panneau « Fait » étaient écrites PAR CADENCE dans un objet littéral d'écran,
// alors que ce que fait le serveur dépend aussi du LIBELLÉ de la touche
// (barreau, étape de filet, geste de visite), de son RANG (la dernière ne fait
// naître aucune suivante) et de l'état du devis. L'écran promettait donc des
// suites qui n'existaient pas.
//
// Désormais la promesse vient du SERVEUR : chaque touche porte `suites`
// (contrat `relance_etape_v2`, `apps/crm/suite_touche.py`) — pour chaque
// réponse proposée, la liste des CODES D'EFFET que le moteur produira. Ce
// module ne fait que traduire chaque code en UNE phrase (`suite_phrases.json`).
// La garde `apps/crm/tests_cad17_parite_promesse_effet.py` rejoue chaque
// réponse de chaque cadence et vérifie l'effet réel de chaque code.
//
// Sans `suites` (touche déjà traitée, ancienne réponse serveur), AUCUNE phrase
// n'est inventée : mieux vaut se taire que promettre une suite fausse.
import PHRASES from './suite_phrases.json'
import { aujourdhuiCasa, decalerJour, jourCourt } from './datesSuivi'

/** Clé de la réponse « Fait — passer à la suite » (aucune issue). */
export const CLE_SANS_ISSUE = 'sans_issue'

/** CAD47 — clé du geste « Sauter » (le serveur l'annonce comme une réponse). */
export const CLE_SAUTER = 'sauter'

/** La phrase d'UN code d'effet, ou '' s'il est inconnu de l'écran. */
export function phraseEffet(code) {
  return PHRASES.effets[code] ?? ''
}

/** Les codes connus de l'écran (la garde back les compare au serveur). */
export function codesConnus() {
  return Object.keys(PHRASES.effets)
}

/** La clé sous laquelle le serveur range la suite d'une réponse du panneau :
 *  la CLÉ de réponse du client (`reponse`, CAD-A) quand il y en a une, sinon
 *  l'ISSUE (`outcome`) — « aucune issue » devenant `sans_issue`. */
export function cleSuite(reponse) {
  if (!reponse) return null
  if (reponse.reponse) return reponse.reponse
  // « Oui — pièce reçue » : un geste (panneau « Pièce reçue »), sans clé servie —
  // jamais la suite de « Relance envoyée » (`sans_issue`).
  if (reponse.geste === 'piece') return null
  const issue = reponse.outcome ?? ''
  if (issue === '') return CLE_SANS_ISSUE
  // « intéressé » et « joint » ont le MÊME effet moteur (même table d'arrêt
  // `CADENCES_ARRETEES_PAR_ISSUE`, mêmes récepteurs) : le serveur n'annonce
  // que `joint`.
  if (issue === 'interesse') return 'joint'
  return issue
}

/** Les codes d'effet que le serveur annonce pour `reponse` sur `etape`. */
export function codesSuite(etape, reponse) {
  const cle = cleSuite(reponse)
  if (!cle) return []
  const codes = etape?.suites?.[cle]
  return Array.isArray(codes) ? codes : []
}

/** CAD47 — ce que « Sauter » déclenche sur CETTE touche : la cadence continue
 *  (touche suivante programmée), sauf sur la dernière (clôture) ou sur une
 *  étape posée par le moteur — le serveur le dit, l'écran le traduit. */
export function suiteDuSaut(etape) {
  return suiteAnnoncee(etape, { reponse: CLE_SAUTER })
}

/** CAD15 — la conséquence d'une ISSUE journalisée depuis la fiche (journal
 *  d'appel) : aucune touche n'est close, seuls les récepteurs du moteur
 *  réagissent. Même table de phrases que le panneau « Fait » — les codes
 *  viennent de `suite_phrases.json › journal`, gardée ÉGALE au calcul serveur
 *  (`suite_touche.promesses_journal`) et rejouée par la garde CAD17. */
export function suiteJournal(outcome) {
  const codes = PHRASES.journal?.[outcome]
  if (!Array.isArray(codes)) return ''
  return codes.map(phraseEffet).filter(Boolean).join(' ')
}

// N5 — les phrases disent « demain », le serveur pose l'étape au prochain jour travaillé : dès que le premier
// jour servi (`file.jours_ouvres`) n'est pas le lendemain, le jour est dit (« lundi 4 »).
function direLeJour(phrase, joursOuvres) {
  const aujourdhui = aujourdhuiCasa()
  const prochain = (joursOuvres ?? []).map((j) => j.date).filter((d) => d > aujourdhui).sort()[0]
  if (!prochain || prochain === decalerJour(aujourdhui, 1)) return phrase
  return phrase.replace(/\bdemain\b/g, jourCourt(prochain, aujourdhui))
}

/** La phrase complète annoncée sous les réponses : les phrases des codes
 *  d'effet (dérivées du moteur), suivies de la précision propre à la réponse
 *  (`precision` — un geste d'ÉCRAN, jamais un effet moteur : « l'accusé vous
 *  est proposé juste après », « cochez ci-dessous… »). */
export function suiteAnnoncee(etape, reponse, joursOuvres) {
  const morceaux = codesSuite(etape, reponse).map(phraseEffet).filter(Boolean)
    .map((phrase) => direLeJour(phrase, joursOuvres))
  // D-CADV22-PROMESSE — le compte qui empêche la mise au Froid (« 3 appels sur
  // 5 tracés ») : une phrase du SERVEUR, jamais recalculée ici.
  const condition = etape?.conditions_suite?.[cleSuite(reponse)]
  if (condition) morceaux.push(`${condition}.`)
  if (reponse?.precision) morceaux.push(reponse.precision)
  return morceaux.join(' ')
}
