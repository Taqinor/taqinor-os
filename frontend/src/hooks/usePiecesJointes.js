// Ajouter et supprimer une pièce jointe d'une fiche (`model` + `id`), partagé
// par AttachmentsPanel (pièces de la fiche) et VoletPieces (toutes les pièces).
import { annonceAnnulable } from '../components/annonceAnnulable'
import { useCallback, useState } from 'react'
import api from '../api/axios'
import recordsApi from '../api/recordsApi'
import { nomPropose } from '../lib/nomParlant'
import { photoAEnvoyer } from '../lib/photoAEnvoyer'
import { toast, useConfirmDialog } from '../ui/confirm'
import { documentDejaLa } from '../features/ged/dejaLa'
import useEnvois, { DELAI_ENVOI_MS } from './useEnvois'

export const MAX_SIZE = 10 * 1024 * 1024 // la limite du serveur (`records/storage.py`)
const ACCEPT = 'application/pdf,image/png,image/jpeg,image/webp'

// Fiches dont une pièce retirée va à la corbeille (serveur :
// `records/corbeille_pieces.py::REVERSIBLES`) ; ailleurs, c'est définitif.
const AVEC_CORBEILLE = ['crm.lead', 'crm.client', 'installations.installation']

/** DT-56 — les noms proposés pour les pièces qui viennent d'arriver. */
function useNomsProposes(apres) {
  const [liste, setListe] = useState([])
  const noter = useCallback(({ id, filename, fiche_nom: sujet }) => {
    const nom = filename ? nomPropose(filename, sujet) : null
    if (nom) setListe((l) => [...l, { id, ancien: filename, nom }])
  }, [])
  const poser = async () => {
    for (const { id, nom } of liste) {
      // Un refus est annoncé par l'intercepteur axios ; la ligne reste à corriger.
      try { await recordsApi.renommerAttachment(id, nom) } catch { break }
      setListe((l) => l.filter((f) => f.id !== id))
    }
    apres()
  }
  return [noter, {
    liste, poser, garder: () => setListe([]),
    corriger: (id, nom) => setListe((l) => l.map((f) => (f.id === id ? { ...f, nom } : f))),
  }]
}

// VX246(a) — les images sont compressées ; un PDF passe intact.
const alleger = (file) => photoAEnvoyer(file, MAX_SIZE, { toujours: true })

/** `apres()` est appelé quand la liste a changé. Rend la liste d'envoi, les
    noms proposés et les props de la zone de dépôt. */
export function useAjoutPieces(model, id, apres) {
  const [noter, noms] = useNomsProposes(apres)
  const envoyerUn = useCallback(async (file, avancement) => {
    const fd = new FormData()
    fd.append('model', model)
    fd.append('id', id)
    fd.append('file', file)
    const { data } = await api.post('/records/attachments/', fd, {
      // La raison de l'échec est sur la ligne du fichier, pas dans une bulle.
      suppressErrorToast: true,
      timeout: DELAI_ENVOI_MS,
      onUploadProgress: (e) => {
        if (e.total) avancement(Math.round((e.loaded / e.total) * 100))
      },
    })
    noter(data ?? {})
  }, [model, id, noter])
  const envois = useEnvois(envoyerUn, apres, documentDejaLa, alleger)
  return {
    envois,
    noms,
    deposer: {
      accept: ACCEPT,
      maxSize: MAX_SIZE,
      allegees: true,
      disabled: envois.enCours,
      onChoix: (fichiers, refus) => envois.ajouter(fichiers, { refus }),
    },
  }
}

/** Une pièce vient de partir à la corbeille : le dire, et offrir « Annuler ». */
export function annoncerRetrait(piece, apres) {
  annonceAnnulable(`« ${piece.nom} » est dans la corbeille.`, async () => {
    // Un refus du serveur est déjà annoncé par l'intercepteur axios (AERR55).
    try { await recordsApi.restaurerAttachment(piece.id) } catch { return }
    toast.success('Pièce jointe remise sur la fiche.')
    apres()
  })
}

/** `supprimer({ id, nom, model })` : confirmation, suppression, « Annuler ». */
export function useSuppressionPiece(apres) {
  const { confirmDelete } = useConfirmDialog()
  return async (piece) => {
    const corbeille = AVEC_CORBEILLE.includes(piece.model)
    const suite = corbeille ? ' et restera 30 jours dans la corbeille' : ''
    if (!(await confirmDelete({ title: 'Supprimer cette pièce jointe ?', description: `${piece.nom} sera supprimé${suite}.` }))) return
    try { await recordsApi.deleteAttachment(piece.id) } catch { return }
    apres()
    if (corbeille) annoncerRetrait(piece, apres)
  }
}
