// Un contact RÉEL du journal : la règle du serveur (`activites_de_contact`) —
// appel, WhatsApp ou e-mail, sauf l'appel « non joint ».
const GENRES = ['appel', 'whatsapp', 'email']

export const estContactReel = (a) => GENRES.includes(a?.kind) && !(a.kind === 'appel' && a.outcome === 'non_joint')

/** L'instant du contact le plus récent entre `connu` (ou null) et ces lignes. */
export function plusRecentContact(lignes, connu = null) {
  return (Array.isArray(lignes) ? lignes : []).filter(estContactReel).reduce((max, { created_at: le }) => (
    Date.parse(le) > (max ? Date.parse(max) : 0) ? le : max), connu)
}
