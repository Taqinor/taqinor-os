/* Mots et calculs d'affichage partagés par les onglets de la boîte d'approbations. */

export const SOURCE_LABELS = {
  automation: 'Automatisation',
  demande_libre: 'Demande libre',
  ged: 'GED',
  installations: 'Installations',
  workflow: 'Workflow',
}

export const SOURCES = Object.keys(SOURCE_LABELS)

// L5 A10 — « Approuver » / « Refuser » : 48 px de haut au téléphone (au bureau
// au doigt, la règle commune « pointer: coarse » donne 44 px).
export const CIBLE_TELEPHONE = 'max-md:min-h-12'
// La règle tactile commune étire tout bouton à 44 px : une case à cocher garde
// sa taille, c'est sa zone de toucher, invisible, qui s'agrandit.
export const CASE_TACTILE = "relative min-h-0 after:absolute after:-inset-3.5 after:content-['']"

export const cleDe = (r) => `${r.source}-${r.id}`
export const titreDe = (r) => r.libelle || `#${r.id}`
export const aUnMontant = (r) => r.montant !== null && r.montant !== undefined && r.montant !== ''

// Le contrat sert `au_nom_de` en `{id, nom}` et `decide_par` en nom : les deux formes se lisent.
export const nomDe = (v) => (typeof v === 'string' ? v : v?.nom) || ''

// « jeudi 31 décembre » ; date absente ou illisible : rien.
export function jourEnMots(valeur) {
  const d = valeur ? new Date(valeur) : null
  if (!d || Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
}

// L5 B6 — l'attente en mots ; ancienneté non servie : rien.
export function attenteEnMots(jours) {
  if (jours === null || jours === undefined) return ''
  if (jours === 0) return 'demandé aujourd’hui'
  return `attend depuis ${jours} ${jours > 1 ? 'jours ouvrés' : 'jour ouvré'}`
}

export const MOTIF_REFUS = {
  titre: 'Refuser la demande', libelle: 'Motif du refus',
  bouton: 'Confirmer le refus', destructive: true,
}
export const MOTIF_COMPLEMENT = {
  titre: 'Demander un complément', libelle: 'Motif du complément demandé',
  bouton: 'Demander le complément', destructive: false,
}
