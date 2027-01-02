import { duree, heure, jourLong, texteRetard } from '../lib/textes'

/* ============================================================================
   TT-77 — « Imprimer ma journée » : UNE feuille A4 en noir et blanc, tirée de la journée que l'écran a
   DÉJÀ lue (aucune requête, marche hors ligne). La feuille n'existe que le temps de l'impression, posée
   sur `body` ; elle seule s'imprime (`coeur.css`, `@media print`). Ni « Proposé », ni « À revoir », ni
   « En attente », ni tâches faites.

   UNE page : la hauteur de chaque bloc est connue en millimètres (les MÊMES que `coeur.css`) ; le titre
   d'une ligne va à la ligne sur 3 lignes au plus. Ce qui dépasse le plafond est compté : « et {n} autres ».
   ========================================================================== */

export const BUDGET_MM = 230 // tient sur A4 et sur Letter, même avec 2 cm de marge (navigateur sans page nommée)
export const MM = { titre: 14, groupe: 9, ligne: 2.5, texte: 5, meta: 4, autres: 7 }
const CARACTERES_PAR_LIGNE = 70 // prudent : une ligne en porte plutôt 85
const LIGNES_DE_TITRE_MAX = 3

const heureDe = (iso) => String(iso ?? '').slice(11, 16)
const parHeure = (a, b) => a.heure.localeCompare(b.heure)
const heureDAbord = (liste) => [...liste.filter((l) => l.heure).sort(parHeure), ...liste.filter((l) => !l.heure)]
export const longue = (iso) => jourLong(iso).toLowerCase()

function aRendre(item, jour) {
  if (!item.echeance) return ''
  const annee = item.echeance.slice(0, 4) === jour.slice(0, 4) ? '' : ` ${item.echeance.slice(0, 4)}`
  const a = item.echeance_heure ? ` à ${heure(item.echeance_heure)}` : ''
  return `à rendre le ${longue(item.echeance)}${annee}${a}`
}

/** Une tâche ou une activité ERP. Confidentielle : hors de l'écran, ni titre ni projet. */
function ligneDeTache(item, jour) {
  const secrete = Boolean(item.confidentielle || item.confidentiel)
  const meta = [secrete ? '' : item.projet?.nom, duree(item.estimation_minutes), aRendre(item, jour)]
  return {
    cle: `${item.type}:${item.id}`,
    heure: heure(item.heure_debut),
    titre: secrete ? 'Tâche confidentielle' : item.titre,
    meta: meta.filter(Boolean).join(' · '),
  }
}

/** Les rendez-vous à leur heure, puis ce que l'écran dit « Toute la journée » (visites, poses, agendas). */
function lignesRendezVous(donnees) {
  const rdv = donnees.rendez_vous ?? []
  const aHeure = rdv.filter((r) => !r.journee_entiere).map((r) => ({
    cle: `rdv:${r.cle}`, heure: `${heure(heureDe(r.debut))}–${heure(heureDe(r.fin))}`, titre: r.titre, meta: r.agenda,
  })).sort(parHeure)
  const visites = (donnees.obligations ?? []).filter((o) => o.famille !== 'touches').map((o) => ({
    cle: `${o.famille}:${o.id}:${o.titre}`, heure: '', titre: o.titre,
    meta: o.en_retard_depuis ? texteRetard(o.en_retard_depuis) : 'Toute la journée',
  }))
  const entiers = rdv.filter((r) => r.journee_entiere).map((r) => ({
    cle: `rdv:${r.cle}`, heure: '', titre: r.titre, meta: [r.agenda, 'Toute la journée'].filter(Boolean).join(' · '),
  }))
  return [...aHeure, ...visites, ...entiers]
}

/** Vrai si la ligne est encore d'aujourd'hui : ni faite, ni reportée (sauf gardée par son échéance). */
function encoreIci(item, contexte) {
  const cle = `${item.type}:${item.id}`
  return item.statut !== 'fait' && (!contexte?.estampilles?.[cle] || Boolean(contexte.restes?.has(cle)))
}

/** Les groupes non vides, dans l'ordre : rendez-vous, essentielles, prévues, à rendre. */
export function groupesDuJour(donnees, contexte) {
  const ouvertes = (liste) => (liste ?? []).filter((it) => encoreIci(it, contexte))
  const duJour = [...ouvertes(donnees.journee), ...ouvertes(donnees.ce_soir)]
  const due = (it) => !it.heure_debut && Boolean(it.echeance) && it.echeance <= donnees.jour
  const ligne = (it) => ligneDeTache(it, donnees.jour)
  const prevues = heureDAbord(duJour.filter((it) => !due(it)).map(ligne))
  const relances = (donnees.obligations ?? []).find((o) => o.famille === 'touches')
  if (relances) prevues.push({ cle: 'touches', heure: '', titre: `Suivi des relances : ${relances.nb}`, meta: '' })
  return [
    { titre: 'Rendez-vous', lignes: lignesRendezVous(donnees) },
    { titre: 'Essentielles', lignes: heureDAbord(ouvertes(donnees.essentiel).map(ligne)) },
    { titre: 'Prévues', lignes: prevues },
    { titre: 'À rendre', lignes: duJour.filter(due).map(ligne) },
  ].filter((g) => g.lignes.length > 0)
}

export const lignesDeTitre = (l) => {
  const longueur = `${l.heure} ${l.titre}`.trim().length
  return Math.min(LIGNES_DE_TITRE_MAX, Math.max(1, Math.ceil(longueur / CARACTERES_PAR_LIGNE)))
}
const hauteurDe = (l) => MM.ligne + lignesDeTitre(l) * MM.texte + (l.meta ? MM.meta : 0)
const hauteurTotale = (groupes) => groupes.reduce(
  (total, g) => total + MM.groupe + g.lignes.reduce((s, l) => s + hauteurDe(l), 0), MM.titre)

/** Les lignes qui tiennent dans `plafond` mm, dans l'ordre : à la première qui déborde, on s'arrête. */
function couper(groupes, plafond) {
  const gardes = []
  let hauteur = MM.titre
  for (const groupe of groupes) {
    const lignes = []
    for (const l of groupe.lignes) {
      const cout = hauteurDe(l) + (lignes.length === 0 ? MM.groupe : 0)
      if (hauteur + cout > plafond) return lignes.length ? [...gardes, { ...groupe, lignes }] : gardes
      lignes.push(l)
      hauteur += cout
    }
    gardes.push({ ...groupe, lignes })
  }
  return gardes
}

/** La page : les groupes imprimés, le nombre de lignes laissées et la hauteur occupée (mm). */
export function pageJournee(donnees, contexte) {
  const tous = groupesDuJour(donnees, contexte)
  const entiere = hauteurTotale(tous)
  if (entiere <= BUDGET_MM) return { groupes: tous, autres: 0, hauteur: entiere }
  const groupes = couper(tous, BUDGET_MM - MM.autres)
  const compte = (liste) => liste.reduce((n, g) => n + g.lignes.length, 0)
  return { groupes, autres: compte(tous) - compte(groupes), hauteur: hauteurTotale(groupes) + MM.autres }
}
