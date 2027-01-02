import gedApi from '../../api/gedApi'
import { FenetreLien } from './LienPublic'

/* DT-03 — lien de dépôt d'un dossier : la date de fin se lit avant de créer. */
export default function DepotLienDialog({ folder, onClose }) {
  const creer = async (fin) => {
    const { data } = await gedApi.createDepotPublic({ folder: folder.id, expires_at: fin })
    return `${window.location.origin}/ged/depot/${data.token}`
  }
  return (
    <FenetreLien
      titre={`Recevoir des fichiers dans « ${folder.nom} »`}
      description="Toute personne qui a ce lien peut déposer un fichier dans ce dossier. Elle ne voit pas ce qu'il contient."
      creer={creer}
      onClose={onClose}
    />
  )
}
