// L5F-155 — LE nom d'un lead, partout « nom prénom » ; '' sans l'un ni l'autre :
// chaque écran garde son repli (société, « Lead n° … »).
export const nomLead = (lead) =>
  [lead?.nom, lead?.prenom].filter(Boolean).join(' ').trim()

/** Le nom pour les messages des modales (repli « ce lead »). */
export const nomLeadModale = (lead) => nomLead(lead) || 'ce lead'
