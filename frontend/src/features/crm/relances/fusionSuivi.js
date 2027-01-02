/* SUIVI-RELOAD (02/11/2026) — la fusion des touches rendues par le serveur
   dans la liste DÉJÀ affichée du « Suivi des relances ». Module PUR (aucun
   React, aucun appel réseau), même esprit que `refusGeste.js` : la règle est
   écrite UNE fois et se teste sans dérouler un écran.
   ----------------------------------------------------------------------------
   POURQUOI. Incident de production du 02/11/2026 : la commerciale ouvrait
   WhatsApp depuis une touche, revenait cocher « Fait », et recevait un
   « problème de connexion » puis un écran sans aucune suite — elle se
   déconnectait et se reconnectait pour retrouver sa file. Relevé dans les
   journaux du serveur : CHAQUE geste (l'ouverture de WhatsApp comprise)
   relisait la période ENTIÈRE de l'onglet — jusqu'à 62 jours, ~1,5 Mo — et
   cette relecture dépassait le délai d'attente du navigateur (20 s,
   `api/axios.js`) pendant que les ouvriers du serveur redémarraient.

   Désormais l'écran FUSIONNE : la touche vient de la réponse de son propre
   geste, ses sœurs de la relecture du SEUL lead (`?lead=`, quelques Ko), et
   la période n'est relue qu'au changement d'onglet/responsable (ou sur
   « Réessayer »). */

import { decalerJour } from './datesSuivi'

/** « En retard » = à faire ET `overdue` servi (jours ouvrés, absences :
 *  `controle_suivi.etape_en_retard`, ALEA32) — ACVI72 : aucune seconde
 *  définition à l'écran, pour les cases à cocher comme pour les compteurs. */
export function estEnRetard(etape) {
  return etape.statut === 'a_faire' && etape.overdue === true
}

/** Le tri de LECTURE du serveur (`cadence_selectors.relance_etapes_periode` :
 *  `due_date`, puis `due_at` croissant NULLS LAST, puis `ordre`, puis `pk`),
 *  rejoué à l'identique : une touche fusionnée se range à SA place dans sa
 *  journée, et jamais en fin de groupe (l'écran groupe par `due_date`). */
export function comparerLignes(a, b) {
  if (a.due_date !== b.due_date) return a.due_date < b.due_date ? -1 : 1
  if (a.due_at !== b.due_at) {
    if (!a.due_at) return 1
    if (!b.due_at) return -1
    return a.due_at < b.due_at ? -1 : 1
  }
  return (a.ordre ?? 0) - (b.ordre ?? 0) || (a.id ?? 0) - (b.id ?? 0)
}

/** Les compteurs de `resume` auxquels une ligne appartient. « En retard » est
 *  un SOUS-ENSEMBLE de « à faire » (contrat), jamais un cinquième statut :
 *  une touche ouverte et échue compte dans les deux. La fiche d'exemple
 *  (`exemple`, PEM21) n'appartient à aucun : le serveur ne la compte pas. */
function seauxResume(etape) {
  if (etape.exemple) return []
  const seaux = [etape.statut]
  if (estEnRetard(etape)) seaux.push('en_retard')
  return seaux
}

/** Fusionne dans la liste déjà servie les lignes que le serveur vient de
 *  rendre, et renvoie les nouvelles `donnees` (jamais mutées).
 *
 *  `idsRemplaces` = les lignes de la liste que ces lignes remplacent : l'id de
 *  la touche pour la réponse d'un geste, tous les ids du lead pour une
 *  relecture de lead (le moteur a pu annuler ses touches sœurs, en faire
 *  naître une, ou les décaler toutes — l'action `reporter` décale les
 *  suivantes du même delta). Une ligne remplacée et non re-servie quitte la
 *  liste.
 *
 *  Les compteurs restent CEUX DU SERVEUR : on leur applique le seul DELTA des
 *  lignes qui changent de seau — jamais un recomptage depuis `results`, qui
 *  est filtré par l'écran (onglet + cases à cocher) et ne porte donc pas la
 *  période entière. `bornes` est la fenêtre SERVEUR de l'onglet courant,
 *  celle-là même que `resume` compte : une touche reportée au-delà quitte la
 *  liste ET les compteurs, exactement comme à la prochaine relecture. */
export function fusionnerLignes(donnees, idsRemplaces, servies, bornes) {
  if (!donnees || !Array.isArray(donnees.results)) return donnees
  const dansFenetre = (e) => Boolean(e?.due_date)
    && e.due_date >= bornes.date_debut && e.due_date <= bornes.date_fin
  const ajoutees = (Array.isArray(servies) ? servies : [])
    .filter((e) => e?.id != null && dansFenetre(e))
  // Une ligne re-servie est remplacée même si l'appelant ne l'a pas listée :
  // jamais de doublon d'id dans la liste fusionnée.
  const idsServies = new Set(ajoutees.map((e) => e.id))
  const remplacee = (e) => idsRemplaces.has(e.id) || idsServies.has(e.id)
  const results = [...donnees.results.filter((e) => !remplacee(e)), ...ajoutees]
    .sort(comparerLignes)
  const resume = { ...(donnees.resume || {}) }
  const bouger = (lignes, signe) => lignes.forEach(
    (e) => seauxResume(e).forEach((cle) => {
      if (typeof resume[cle] === 'number') {
        resume[cle] = Math.max(0, resume[cle] + signe)
      }
    }))
  bouger(donnees.results.filter((e) => remplacee(e) && dansFenetre(e)), -1)
  bouger(ajoutees, 1)
  const count = results.filter((e) => !e.exemple).length
  return { ...donnees, count, resume, results }
}

/* La file du cockpit (« À faire aujourd'hui ») : la même règle, sans relire la file. */

/** L5S-075 — applique le bloc `file` rendu avec un geste : retirer `lignes_retirees`, puis poser chaque ligne
 *  ajoutée après sa ligne `apres` (null : en tête). C'est la liste `scope=all` relue. `gardee` : la ligne
 *  traitée qui se replie ; si le serveur ne la rend pas, elle reste à sa place, marquée faite. `partielle`
 *  (L5S-227) : la suite de la file n'est pas lue ; une ligne rangée après une absente y viendra à son tour. */
export function appliquerFicheRendue(etapes, bloc, gardee = null, partielle = false) {
  const ajouts = bloc.lignes_ajoutees ?? []
  const rendues = new Set(ajouts.map((a) => a.ligne.id))
  const retirees = new Set(bloc.lignes_retirees ?? [])
  const liste = etapes.flatMap((e) => {
    if (rendues.has(e.id)) return []
    if (e.id === gardee) return [{ ...e, statut: 'fait', part: true }]
    return retirees.has(e.id) ? [] : [e]
  })
  ajouts.forEach(({ apres, ligne }) => {
    const avant = apres == null ? -1 : liste.findIndex((e) => e.id === apres)
    if (apres != null && avant < 0 && partielle) return
    const rang = apres == null ? 0 : avant + 1 || liste.length
    liste.splice(rang, 0, liste[avant]?.horsTete ? { ...ligne, horsTete: true } : ligne)
  })
  return liste
}

/** Vrai quand la portée `segment` du serveur (`relance_etapes_dues`) montre cette étape à faire le jour `jour`. */
export function dansSegment(etape, segment, jour) {
  if (segment === 'all') return etape.due_date <= jour || Boolean(etape.est_tache)
  if (etape.est_tache) return false
  if (segment === 'tomorrow') return etape.due_date === decalerJour(jour, 1)
  return etape.due_date > jour && etape.due_date <= decalerJour(jour, 7)
}

/** Fusionne la relecture d'une SEULE fiche (`?lead=`) : ses lignes restées à la même échéance sont mises à jour à
 *  leur place, les disparues s'en vont. Une ligne née ou déplacée se range comme le serveur (`comparerLignes`) ;
 *  dans une file à groupes, la relecture d'une fiche ne dit pas son groupe : elle va à la fin, sans titre. `partielle` : la suite de la
 *  file n'est pas lue, la fin de la liste n'est pas celle de la file ; une ligne déplacée garde sa place et une
 *  ligne née n'est pas posée, `placeADemander` dit alors de relire la partie lue. */
export function fusionnerFiche(etapes, lead, servies, segment, jour, partielle = false) {
  const aFaire = new Map(servies.filter((e) => e.lead === lead && e.statut === 'a_faire').map((e) => [e.id, e]))
  const placees = new Set()
  const liste = etapes.flatMap((e) => {
    if (e.lead !== lead) return [e]
    const lue = aFaire.get(e.id)
    // La ligne traitée qui se replie reste tant que le serveur ne la redonne pas à faire.
    if (!lue) return e.part ? [e] : []
    const bougee = e.part || lue.due_date !== e.due_date || lue.due_at !== e.due_at
    if (bougee && !(partielle && dansSegment(lue, segment, jour))) return []
    placees.add(e.id)
    return [{ ...e, ...lue, ...(e.part && { part: false }) }]
  })
  if (partielle) return liste
  const groupee = etapes.some((e) => e.groupe)
  aFaire.forEach((lue) => {
    if (placees.has(lue.id) || !dansSegment(lue, segment, jour)) return
    const rang = groupee ? -1 : liste.findIndex((e) => comparerLignes(lue, e) < 0)
    liste.splice(rang < 0 ? liste.length : rang, 0, lue)
  })
  return liste
}

/** Vrai quand la relecture d'une fiche porte une ligne de la file dont la liste ne connaît pas la place. */
export function placeADemander(etapes, lead, servies, segment, jour) {
  const posees = new Map(etapes.filter((e) => !e.part).map((e) => [e.id, e]))
  return servies.some((e) => {
    if (e.lead !== lead || e.statut !== 'a_faire' || !dansSegment(e, segment, jour)) return false
    const posee = posees.get(e.id)
    return !posee || posee.due_date !== e.due_date || posee.due_at !== e.due_at
  })
}
