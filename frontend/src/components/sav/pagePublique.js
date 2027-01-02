/* Pages publiques du SAV (/suivi/:token, /e/:token) : lecture des échecs. */

// Seul un 404 (ou 410) met le LIEN en cause.
export const lienInconnu = (err) => [404, 410].includes(err?.response?.status)

// 410 : l'appareil est retiré, le serveur dit quoi faire.
export const messageRetire = (err) =>
  (err?.response?.status === 410 ? err.response.data?.detail || null : null)

// Pas de réponse, erreur serveur ou trop de demandes : réessayer suffit.
export const pannePassagere = (err) => {
  const statut = err?.response?.status
  return !statut || statut >= 500 || statut === 429
}

// Cibles tactiles de 44 px au moins (XS-S9).
export const BOUTON = 'h-auto min-h-12 w-full whitespace-normal text-base'
export const CARTE = 'rounded-2xl border border-border bg-card p-4 shadow-ui-xs'

// Les étapes d'une demande, nommées pour le client.
export const NOMS = {
  recue: 'Demande reçue',
  prise_en_charge: 'Prise en charge',
  intervention: 'Intervention',
  resolu: 'Résolu',
}

// Le titre dit la même chose que les étapes dessous : celle en cours ; personne n'a
// encore pris la demande : la dernière faite ; sinon le statut (tout est fait, ou
// aucune étape servie).
export const titreDemande = (ticket) => {
  const enCours = ticket.etapes?.find((e) => e.etat === 'en_cours')
  const suivante = ticket.etapes?.findIndex((e) => e.etat === 'a_venir') ?? -1
  const derniere = suivante > 0 ? ticket.etapes[suivante - 1] : null
  return NOMS[(enCours ?? derniere)?.cle] || ticket.statut_display || ticket.statut
}
