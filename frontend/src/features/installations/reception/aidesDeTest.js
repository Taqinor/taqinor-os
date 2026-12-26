// Réponses servies aux tests de l'écran « Réception », lues dans les exemples de contrat.
import { reponseContrat } from '../../../test/fixtures/contractSamples'
import installationsApi from '../../../api/installationsApi'
import documentsApi from '../../../api/documentsApi'

export const chantier = (extra = {}) => {
  const { data } = reponseContrat('installations', 'chantier_pret_a_poser')
  return { data: { id: 101, reference: 'CHT-202612-0101', type_installation: 'residentiel', ...data, ...extra } }
}
export const dossier = (annule = false) => {
  const { data } = reponseContrat('documents', 'dossier_contractuel')
  if (!annule) return { data }
  return { data: {
    ...data,
    chantier: { ...data.chantier, annule: true },
    actes: data.actes.map((a) => (a.type === 'pv_reception'
      ? { ...a, statut: 'annule', peut_emettre: false, peut_signer: false } : a)),
  } }
}

export function preparer({ argent = reponseContrat('installations', 'chantier_argent'), inst = chantier(), dos = dossier() } = {}) {
  installationsApi.getInstallation.mockResolvedValue(inst)
  installationsApi.getRecette.mockResolvedValue(reponseContrat('installations', 'recette_ci'))
  installationsApi.getReservesChantier.mockResolvedValue({ data: [] })
  installationsApi.getPackRemise.mockResolvedValue({ data: { pieces: [], complet: false, persiste: true } })
  documentsApi.dossierContrats.mockResolvedValue(dos)
  // Par défaut la route de la réception ne répond pas (lecture refusée) : l'écran s'en passe.
  installationsApi.getChantierReception.mockRejectedValue({ response: { status: 403 } })
  if (argent instanceof Error) installationsApi.getChantierArgent.mockRejectedValue(argent)
  else installationsApi.getChantierArgent.mockResolvedValue(argent)
}
