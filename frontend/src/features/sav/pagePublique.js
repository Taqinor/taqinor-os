/* Pages publiques du SAV (/suivi/:token, /e/:token) : lecture des échecs. */

// La page dit elle-même la panne : pas de second message global par-dessus.
export const SILENCIEUX = { suppressErrorToast: true }

// Seul un 404 (ou 410) met le LIEN en cause.
export const lienInconnu = (err) => [404, 410].includes(err?.response?.status)

// Pas de réponse, erreur serveur ou trop de demandes : réessayer suffit.
export const pannePassagere = (err) => {
  const statut = err?.response?.status
  return !statut || statut >= 500 || statut === 429
}
