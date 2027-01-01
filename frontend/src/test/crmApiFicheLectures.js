import { vi } from 'vitest'

export const vide = () => vi.fn(() => Promise.resolve({ data: [] }))
export const objet = () => vi.fn(() => Promise.resolve({ data: {} }))

/** `crmApi` des fiches montées en entier : lectures vides, `surcharge` ajoute ou remplace. */
export function crmApiFicheLectures(surcharge = {}) {
  return {
    default: {
      getAssignableUsers: vide(), getTags: vide(), getMotifsPerte: vide(),
      getLead: objet(), getLeadDuplicates: vide(), getLeadClientMatch: vide(),
      getLeadPointsContact: objet(), getLeadJalonsDevis: objet(),
      getRelanceEtapesLead: objet(), getLeadPhotoToit: objet(), updateLead: objet(),
      ...surcharge,
    },
  }
}
