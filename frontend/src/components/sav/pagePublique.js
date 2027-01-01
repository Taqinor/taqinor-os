/* Pages publiques du SAV (/suivi/:token, /e/:token) : lecture des échecs. */

// La page dit elle-même la panne : pas de second message global par-dessus.
export const SILENCIEUX = { suppressErrorToast: true }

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
