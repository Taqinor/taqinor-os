import { reponseContrat } from './fixtures/contractSamples'

// Un calepinage sans aucun panneau ne propose pas « Générer le devis » : les cas qui cliquent portent un pan posé.
export const detailAvecUnPan = () => {
  const r = reponseContrat('calepinage', 'calepinage_detail', 'exemple_vide')
  const [pan] = reponseContrat('calepinage', 'calepinage_detail').data.surfaces_chiffrables
  return { ...r, data: { ...r.data, surfaces_chiffrables: [{ ...pan, chiffree: null }] } }
}
