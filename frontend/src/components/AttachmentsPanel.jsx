/* Pièces jointes (style Odoo) pour n'importe quel enregistrement.
   Réutilisable : model ('crm.lead'…) + id. Ajout = Commerciale ; suppression
   = admin, ou qui a ajouté la pièce (`peut_retirer`, servi par le serveur).

   G26 — reconstruit sur le primitif FileUpload (dropzone + validation). Les
   appels réseau sont STRICTEMENT préservés : recordsApi.getAttachments /
   uploadAttachment / deleteAttachment. Le téléchargement passe TOUJOURS par
   `a.url` (= le proxy Django /records/attachments/<id>/download/ renvoyé par le
   sérialiseur) — jamais une URL MinIO brute. */
import { useEffect, useState, useCallback } from 'react'
import { useIsAdmin } from '../hooks/useHasPermission'
import { Paperclip, FileText, ImageOff, Trash2 } from 'lucide-react'
import recordsApi from '../api/recordsApi'
import api from '../api/axios'
import { FileUpload } from '../ui/FileUpload'
import useEstTelephone from '../hooks/useEstTelephone'
import useEnvois from '../hooks/useEnvois'
import BoutonsPhotoFichier from './BoutonsPhotoFichier'
import SuiviEnvois from './SuiviEnvois'
import NomDeFichier from '../ui/NomDeFichier'
import { formatFileSize, compressImage } from '../ui/file-utils'
import { formatDate } from '../lib/format'
import { toast, useConfirmDialog } from '../ui/confirm'

const ACCEPT = 'application/pdf,image/png,image/jpeg,image/webp'
const MAX_SIZE = 10 * 1024 * 1024 // 10 Mo
// L867, DT-26 — formats et taille sont dits UNE fois, par la zone de dépôt.

// DT-08 — fiches dont une pièce retirée va à la corbeille (serveur :
// `records/corbeille_pieces.py::FICHES`) ; ailleurs, la suppression est définitive.
const AVEC_CORBEILLE = ['crm.lead', 'crm.client']

const isImage = (mime) => typeof mime === 'string' && mime.startsWith('image/')

export default function AttachmentsPanel({ model, id, onChange }) {
  const isAdmin = useIsAdmin()
  const telephone = useEstTelephone()
  const { confirmDelete } = useConfirmDialog()
  const [items, setItems] = useState([])
  // L866 — pièces dont l'aperçu image a échoué (objet MinIO supprimé/404).
  const [brokenThumbs, setBrokenThumbs] = useState({})

  // AERR61 — une lecture rejetée n'est jamais « Aucune pièce jointe » : avis + Réessayer.
  const [erreurLecture, setErreurLecture] = useState(false)

  const load = useCallback(() => {
    recordsApi.getAttachments(model, id)
      .then((r) => { setItems(r.data.results ?? r.data); setErreurLecture(false) })
      .catch(() => setErreurLecture(true))
  }, [model, id])
  useEffect(() => { load() }, [load])

  // Envoi d'UN fichier (compression + endpoint + progression).
  const envoyerUn = useCallback(async (file, avancement) => {
    // VX246(a) — les images (photo terrain, capture d'écran) sont compressées
    // avant l'envoi ; compressImage renvoie les PDF/non-images intacts, donc
    // la pièce PDF passe telle quelle.
    const toSend = await compressImage(file)
    // L868 — progression d'upload : même endpoint que recordsApi
    // (/records/attachments/, MÊME ORIGINE, cookie d'auth) avec
    // onUploadProgress pour piloter la barre du dropzone sur les gros
    // fichiers.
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

  // VX240(f), DT-32 — un fichier après l'autre ; un échec n'arrête jamais les
  // autres, et reste dans la liste avec « Réessayer ».
  const apresEnvoi = useCallback(() => { load(); onChange?.() }, [load, onChange])
  const envois = useEnvois(envoyerUn, apresEnvoi)
  const deposer = {
    accept: ACCEPT,
    maxSize: MAX_SIZE,
    disabled: envois.enCours,
    onChoix: (fichiers, refus) => envois.ajouter(fichiers, { refus }),
  }

  const remove = async (att) => {
    // AERR68 — boîte maison qui nomme le fichier.
    const corbeille = AVEC_CORBEILLE.includes(model)
    const suite = corbeille ? ' et restera 30 jours dans la corbeille' : ''
    if (!(await confirmDelete({ title: 'Supprimer cette pièce jointe ?', description: `${att.filename} sera supprimé${suite}.` }))) return
    try { await recordsApi.deleteAttachment(att.id); load(); onChange?.() } catch { return }
    if (corbeille) {
      toast.success(`« ${att.filename} » est dans la corbeille.`, {
        duration: 10000, action: { label: 'Annuler', onClick: () => remettre(att) },
      })
    }
  }

  const remettre = async (att) => {
    // Un refus du serveur est déjà annoncé par l'intercepteur axios (AERR55).
    try { await recordsApi.restaurerAttachment(att.id) } catch { return }
    toast.success('Pièce jointe remise sur la fiche.')
    load(); onChange?.()
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 text-sm font-medium text-foreground">
        <Paperclip className="size-4 text-muted-foreground" aria-hidden="true" />
        {items.length} pièce(s) jointe(s)
      </div>

      {telephone ? <BoutonsPhotoFichier {...deposer} /> : <FileUpload {...deposer} multiple busy={envois.enCours} />}
      <SuiviEnvois envois={envois} />

      <div className="flex flex-col gap-1.5">
        {erreurLecture && (
          <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
            Pièces jointes non chargées.
            <button type="button" onClick={load} className="font-medium underline">Réessayer</button>
          </div>
        )}
        {items.length === 0 && !erreurLecture && (
          <p className="text-sm text-muted-foreground">Aucune pièce jointe.</p>
        )}
        {items.map((a) => (
          <div key={a.id} className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm">
            {/* Téléchargement via le proxy Django (a.url) — jamais MinIO direct. */}
            <a
              href={a.url}
              target="_blank"
              rel="noopener noreferrer"
              className="att-name flex min-w-0 flex-1 items-center gap-2 font-medium text-foreground hover:text-primary hover:underline"
            >
              {/* L866 — vignette pour les images ; si le fetch 404 (objet MinIO
                  supprimé), on remplace le glyphe cassé par une tuile FR. */}
              {isImage(a.mime) && !brokenThumbs[a.id] ? (
                <img
                  src={a.url}
                  alt=""
                  className="size-8 shrink-0 rounded object-cover"
                  loading="lazy"
                  onError={() =>
                    setBrokenThumbs((b) => ({ ...b, [a.id]: true }))}
                />
              ) : isImage(a.mime) ? (
                <span
                  className="grid size-8 shrink-0 place-items-center rounded bg-muted text-[10px] text-muted-foreground"
                  title="Aperçu indisponible"
                >
                  <ImageOff className="size-4" aria-hidden="true" />
                </span>
              ) : (
                <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              )}
              <NomDeFichier nom={a.filename} />
              {isImage(a.mime) && brokenThumbs[a.id] && (
                <span className="shrink-0 text-xs text-muted-foreground">(Aperçu indisponible)</span>
              )}
            </a>
            <span className="shrink-0 text-xs text-muted-foreground">
              {formatFileSize(a.size)}
              {a.uploaded_by_nom ? ` · ${a.uploaded_by_nom}` : ''}
              {a.created_at ? ` · ${formatDate(a.created_at)}` : ''}
            </span>
            {(isAdmin || a.peut_retirer) && (
              <button
                type="button"
                title="Supprimer"
                aria-label={`Supprimer ${a.filename}`}
                onClick={() => remove(a)}
                className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Trash2 className="size-4" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
