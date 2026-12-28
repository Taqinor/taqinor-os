// ACAL1650 — les lignes du DERNIER refus 409 de la simulation (`manquants[]`, servies par le serveur), par calepinage.
// Le bouton de simulation les publie ; la liste « Ce qui manque encore » et la pastille de l'étape Résultats du rail les
// lisent : un seul compte, celui du refus. Aucun appel réseau ni recalcul ici ; sans refus, liste vide.
import { useSyncExternalStore } from 'react'
import { cibleDuManque } from './suiviSimulation'

const parSource = new Map() // id → Map(source → lignes `{champ, motif, cible}`) : chaque éditeur n'efface que SA publication
const refus = new Map() // id → lignes fusionnées (référence stable tant que rien ne change)
const abonnes = new Set()
const AUCUN = []
const SOURCE_PAR_DEFAUT = 'calcul'

/** Publie (ou efface, avec `[]`) les lignes du refus d'un calepinage. `source` : qui publie (le bouton de calcul, la
 *  simulation automatique de l'étape Résultats…) — retirer la publication d'une source laisse celle des autres. */
export function publierRefus(calepinageId, manquants, source = SOURCE_PAR_DEFAUT) {
  if (calepinageId == null) return
  const cle = String(calepinageId)
  const lignes = Array.isArray(manquants) ? manquants : []
  const sources = parSource.get(cle) ?? new Map()
  const avantSource = sources.get(source) ?? AUCUN
  if (avantSource.length === lignes.length && lignes.every((l, i) => l === avantSource[i])) return
  if (lignes.length) sources.set(source, lignes)
  else sources.delete(source)
  if (sources.size) parSource.set(cle, sources)
  else parSource.delete(cle)
  const fusion = [...sources.values()].flat()
  if (fusion.length) refus.set(cle, fusion)
  else refus.delete(cle)
  abonnes.forEach((f) => f())
}

const abonner = (f) => { abonnes.add(f); return () => abonnes.delete(f) }

/** Les lignes du refus en cours (`[]` sans refus). */
export function useRefusPublie(calepinageId) {
  const cle = calepinageId == null ? null : String(calepinageId)
  return useSyncExternalStore(abonner, () => (cle ? refus.get(cle) ?? AUCUN : AUCUN), () => AUCUN)
}

/* Lot 41 — LA CONCEPTION REFUSÉE PAR UNE SIMULATION RÉUSSIE.
   ----------------------------------------------------------------------------
   Le job `calepinage.relancer_moteur` (« Simuler », relance de la simulation) reste « terminé » quand la simulation de la
   pose a réussi mais que le moteur refuse la conception (couple panneau / onduleur, facture manquante…) : il le DIT par
   `resultat.conception_refusee` = `{champ, motif}`, `null` sans refus (`tasks._publier_succes`, contrat
   `calepinage_simulation.json › exemple_termine_conception_refusee`).

   Le bouton de calcul publie ici l'issue de CHAQUE simulation qu'il suit (`null` au lancement et sans refus) ; l'écran
   du résultat la lit. Le magasin survit à la relecture qui démonte le bouton (chargement de l'écran, passage de « avant
   simulation » au résultat) : le motif reste affiché jusqu'à la simulation suivante sans refus. Aucun appel réseau. */

const MOTIF_PAR_DEFAUT = 'Le moteur n’a pas pu recalculer cette conception.'
// Jamais le nom ou la représentation d'une exception à l'écran (même garde que `suiviSimulation.js::motifLisible`).
const RE_EXCEPTION_BRUTE = /^[A-Za-z_][\w.]*(Error|Exception|Exceeded|Interrupt|Timeout)\b|^[A-Za-z_][\w.]*\(.*\)$/

/** `{champ, motif, nature}` du refus servi par un job terminé, sinon `null` (clé absente, `null`, forme inconnue). F28-4 —
    `nature` : `information` quand le serveur la sert (calepinage sans lead refusé faute de lieu : fonctionnement normal),
    sinon `alerte`. */
export function conceptionRefuseeDuJob(suivi) {
  const refus = suivi?.resultat?.conception_refusee
  if (!refus || typeof refus !== 'object') return null
  const brut = typeof refus.motif === 'string' ? refus.motif.trim() : ''
  const information = refus.nature === 'information' && Boolean(brut) && !RE_EXCEPTION_BRUTE.test(brut)
  return {
    champ: typeof refus.champ === 'string' ? refus.champ : '',
    motif: brut && !RE_EXCEPTION_BRUTE.test(brut) ? brut : MOTIF_PAR_DEFAUT,
    nature: information ? 'information' : 'alerte',
  }
}

/* Où mener pour un champ du refus : la table existante des champs hors réglages (`suiviSimulation.js::cibleDuManque`).
   Le panneau et l'onduleur de la conception se désignent dans « Matériel électrique », comme le module PV (`plans`).
   Un champ que l'écran ne sait pas situer (`conception`, la facture…) : aucun lien, la phrase seule. */
const ALIAS_MATERIEL = ['panneau_produit_id', 'onduleur_produit_id']

/** Le champ de la table (`cibleDuManque`) qui situe le refus, sinon `null` (aucun lien). */
export function champOuRegler(champ) {
  const alias = ALIAS_MATERIEL.includes(champ) ? 'plans' : champ
  return cibleDuManque(alias, null) ? alias : null
}

/* R42 D2 (seconde passe) — quand la relance laisse la simulation PÉRIMÉE, le MÊME refus du moteur finit le job en
   ÉCHEC (`tasks.py::_refus_de_la_pose` → `_refus_du_moteur` → `_publier_echec`, champ du moteur ou `conception`) au lieu
   de `resultat.conception_refusee`. C'est toujours un refus de la conception : il est dit par la MÊME alerte et son lien
   (`AlerteConceptionRefusee`), jamais en texte rouge de panne. Tout autre champ (manque de la pose, réglage) : `null`. */
const CHAMPS_DU_MOTEUR = ['conception', ...ALIAS_MATERIEL]
/* Lot 70 (parcours commerciale, calepinage 798) — le refus du moteur garde le champ de SA cause (`composition` pour un
   prix C&I à renseigner, un champ du lead…) : hors de la liste ci-dessus, il s'affichait DEUX fois (encadré rouge du
   bouton + alerte servie par `GET resultat/`). Sa phrase porte le préfixe de `tasks.py::MOTIF_RELANCE_REFUSEE`. */
const RE_REFUS_DU_MOTEUR = /^Le moteur n['’]a pas pu recalculer cette conception/

/** `{champ, motif}` d'un job en échec qui refuse la CONCEPTION, sinon `null`. */
export function conceptionRefuseeDeLEchec(refus) {
  const duMoteur = CHAMPS_DU_MOTEUR.includes(refus?.champ)
    || (typeof refus?.motif === 'string' && RE_REFUS_DU_MOTEUR.test(refus.motif))
  if (!refus || !duMoteur || refus.manquants?.length > 1) return null
  return conceptionRefuseeDuJob({ resultat: { conception_refusee: refus } })
}

/** R42-1 (préparation) — la clé SERVIE `conception_refusee` des données du résultat (`GET resultat/` › `conception_refusee`) :
    `undefined` quand elle est absente (l'écran garde l'état publié en mémoire), sinon `{champ, motif}` ou `null` (plus de
    refus) — présente, elle gagne sur la mémoire. */
export function conceptionRefuseeServie(donnees) {
  if (!donnees || typeof donnees !== 'object' || !Object.hasOwn(donnees, 'conception_refusee')) return undefined
  return conceptionRefuseeDuJob({ resultat: { conception_refusee: donnees.conception_refusee } })
}

const parCalepinage = new Map()

/** Publie l'issue d'une simulation : `{champ, motif}` ou `null` (lancement, simulation sans refus). */
export function publierConceptionRefusee(calepinageId, refus) {
  if (calepinageId == null) return
  const cle = String(calepinageId)
  const avant = parCalepinage.get(cle) ?? null
  const valeur = refus ?? null
  if (avant === valeur) return
  if (valeur) parCalepinage.set(cle, valeur)
  else parCalepinage.delete(cle)
  abonnes.forEach((f) => f())
}

/** Le refus de la conception laissé par la dernière simulation suivie, `null` sans refus. */
export function useConceptionRefusee(calepinageId) {
  const cle = calepinageId == null ? null : String(calepinageId)
  return useSyncExternalStore(abonner, () => (cle ? parCalepinage.get(cle) ?? null : null), () => null)
}

/* L93 (ACAL1833, dossier 984) — le refus du moteur (« Produit 1273 introuvable dans le catalogue… ») et la désignation servie de la
   conception (« … (« fiche produit #1273 ») n'est pas chiffré : il n'est pas au catalogue… ») disent la même fiche absente : la
   phrase se dit une fois, dans l'alerte. Seule une phrase d'ABSENCE qui cite la même fiche est retirée. */
const RE_FICHE_ABSENTE = /introuvable|pas au catalogue/i
const fiche = (phrase) => (RE_FICHE_ABSENTE.test(phrase ?? '') ? /produit (?:n° ?|#)?(\d+)/i.exec(phrase)?.[1] ?? null : null)

/** Vrai quand le refus (`motif`) n'est que l'absence de CETTE fiche (`produitId`), déjà dite par la liste du résultat incomplet. */
export const refusDeCetteFiche = (motif, produitId) => produitId != null && fiche(motif) === String(produitId)

/** Les phrases qui ne redisent pas la fiche absente déjà dite par le refus de la conception (`motif`). */
export function sansLaFicheDuRefus(phrases, motif) {
  const refusee = fiche(motif)
  return refusee === null ? phrases : phrases.filter((phrase) => fiche(phrase) !== refusee)
}
