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
import { FileUpload } from '../ui/FileUpload'
import useEstTelephone from '../hooks/useEstTelephone'
import { useAjoutPieces, useSuppressionPiece } from '../hooks/usePiecesJointes'
import BoutonsPhotoFichier from './BoutonsPhotoFichier'
import NomsProposes from './NomsProposes'
import SuiviEnvois from './SuiviEnvois'
import NomDeFichier from '../ui/NomDeFichier'
import { formatFileSize } from '../ui/file-utils'
import { formatDate } from '../lib/format'

const isImage = (mime) => typeof mime === 'string' && mime.startsWith('image/')

export default function AttachmentsPanel({ model, id, onChange }) {
  const isAdmin = useIsAdmin()
  const telephone = useEstTelephone()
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

  const apres = useCallback(() => { load(); onChange?.() }, [load, onChange])
  const { envois, noms, deposer } = useAjoutPieces(model, id, apres)
  const supprimer = useSuppressionPiece(apres)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 text-sm font-medium text-foreground">
        <Paperclip className="size-4 text-muted-foreground" aria-hidden="true" />
        {/* Zéro : la liste dit déjà « Aucune pièce jointe. ». */}
        {items.length === 0 ? 'Pièces jointes'
          : `${items.length} ${items.length > 1 ? 'pièces jointes' : 'pièce jointe'}`}
      </div>

      {telephone ? <BoutonsPhotoFichier {...deposer} /> : <FileUpload {...deposer} aria-label="Fichiers à joindre" tabIndex={-1} multiple busy={envois.enCours} />}
      <SuiviEnvois envois={envois} />
      <NomsProposes noms={noms} />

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
              aria-label={a.filename}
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
              {/* DT-26 — le détail sous le nom : à côté, il ne laissait que « e… » au téléphone. */}
              <span className="grid min-w-0">
                <NomDeFichier nom={a.filename} />
                <span className="text-xs font-normal text-muted-foreground">
                  {formatFileSize(a.size)}
                  {a.uploaded_by_nom ? ` · ${a.uploaded_by_nom}` : ''}
                  {a.created_at ? ` · ${formatDate(a.created_at)}` : ''}
                  {isImage(a.mime) && brokenThumbs[a.id] && <span> · Aperçu indisponible</span>}
                </span>
              </span>
            </a>
            {(isAdmin || a.peut_retirer) && (
              <button
                type="button"
                title="Supprimer"
                aria-label={`Supprimer ${a.filename}`}
                onClick={() => supprimer({ id: a.id, nom: a.filename, model })}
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
