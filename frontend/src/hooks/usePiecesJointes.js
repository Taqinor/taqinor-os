// Ajouter et supprimer une pièce jointe d'une fiche (`model` + `id`), partagé
// par AttachmentsPanel (pièces de la fiche) et VoletPieces (toutes les pièces).
import { annonceAnnulable } from '../components/annonceAnnulable'
import { useCallback } from 'react'
import api from '../api/axios'
import recordsApi from '../api/recordsApi'
import { compressImage } from '../ui/file-utils'
import { toast, useConfirmDialog } from '../ui/confirm'
import { documentDejaLa } from '../features/ged/dejaLa'
import useEnvois from './useEnvois'

export const MAX_SIZE = 10 * 1024 * 1024 // la limite du serveur (`records/storage.py`)
const ACCEPT = 'application/pdf,image/png,image/jpeg,image/webp'

// Fiches dont une pièce retirée va à la corbeille (serveur :
// `records/corbeille_pieces.py::REVERSIBLES`) ; ailleurs, c'est définitif.
const AVEC_CORBEILLE = ['crm.lead', 'crm.client', 'installations.installation']

/** `apres()` est appelé quand la liste a changé. Rend la liste d'envoi et les
    props de la zone de dépôt. */
export function useAjoutPieces(model, id, apres) {
  const envoyerUn = useCallback(async (file, avancement) => {
    // VX246(a) — les images sont compressées ; un PDF passe intact.
    const toSend = await compressImage(file)
    const fd = new FormData()
    fd.append('model', model)
    fd.append('id', id)
    fd.append('file', toSend)
    await api.post('/records/attachments/', fd, {
      // La raison de l'échec est sur la ligne du fichier, pas dans une bulle.
      suppressErrorToast: true,
      onUploadProgress: (e) => {
        if (e.total) avancement(Math.round((e.loaded / e.total) * 100))
      },
    })
  }, [model, id])
  const envois = useEnvois(envoyerUn, apres, documentDejaLa)
  return {
    envois,
    deposer: {
      accept: ACCEPT,
      maxSize: MAX_SIZE,
      disabled: envois.enCours,
      onChoix: (fichiers, refus) => envois.ajouter(fichiers, { refus }),
    },
  }
}

/** `supprimer({ id, nom, model })` : confirmation, suppression, « Annuler ». */
export function useSuppressionPiece(apres) {
  const { confirmDelete } = useConfirmDialog()
  const remettre = async (piece) => {
    // Un refus du serveur est déjà annoncé par l'intercepteur axios (AERR55).
    try { await recordsApi.restaurerAttachment(piece.id) } catch { return }
    toast.success('Pièce jointe remise sur la fiche.')
    apres()
  }
  return async (piece) => {
    const corbeille = AVEC_CORBEILLE.includes(piece.model)
    const suite = corbeille ? ' et restera 30 jours dans la corbeille' : ''
    if (!(await confirmDelete({ title: 'Supprimer cette pièce jointe ?', description: `${piece.nom} sera supprimé${suite}.` }))) return
    try { await recordsApi.deleteAttachment(piece.id) } catch { return }
    apres()
    if (corbeille) {
      annonceAnnulable(`« ${piece.nom} » est dans la corbeille.`, () => remettre(piece))
    }
  }
}
