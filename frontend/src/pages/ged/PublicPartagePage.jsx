/**
 * ASEC77 — Page PUBLIQUE d'ouverture d'un partage GED (sans login).
 *
 * Route /ged/partage/:token (hors coquille authentifiée) : la destination du
 * `public_url` d'un partage (ASEC78). DT-16 — la page dit d'abord qui envoie
 * quoi et jusqu'à quand ; le fichier ne part qu'au geste « Télécharger » (un
 * seul téléchargement compté). Protégé, le destinataire saisit le mot de
 * passe, envoyé dans le corps d'un POST (jamais dans l'adresse — ASEC39) ; le
 * gel après trop d'essais est tenu par le SERVEUR, son message s'affiche.
 */
import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Download, FileText } from 'lucide-react'
import gedApi from '../../api/gedApi'
import { Button, Input } from '../../ui'
import { errMessage } from '../../features/ged/advanced/shared.js'
import { formatDate } from '../../lib/format'
import { downloadBlobInGesture, filenameFromResponse } from '../../utils/downloadBlob'
import PagePublique, { Carte, PanneReseau } from './PagePublique'
import { estPanne } from './panneReseau'

const PERDU = "Ce lien de partage est introuvable ou n'est plus disponible."
// Même throttle CLIENT que PublicDepotPage (VX202) : pas de ré-essai en rafale.
const THROTTLE_MS = 4000

const typeLisible = (mime) => {
  if (mime === 'application/pdf') return 'Document PDF'
  return mime?.startsWith('image/') ? 'Image' : 'Fichier'
}

const titreDuContenu = (infos, nombre) => {
  if (!infos.mot_de_passe_requis) return nombre > 1 ? `${nombre} documents` : infos.document_nom
  return nombre > 1 ? `${nombre} documents protégés par un mot de passe` : 'Document protégé par un mot de passe'
}

/* DT-52 — chaque document du lien, avec son propre téléchargement. */
function LesDocuments({ documents, occupe, onTelecharger }) {
  if (!documents.length) return null
  return (
    <ul className="grid gap-2" aria-label="Documents du lien">
      {documents.map((d) => (
        <li key={d.id} className="flex items-center gap-3 rounded-md border border-border px-3 py-2">
          <span className="min-w-0 flex-1 text-sm">
            <span className="block font-medium [overflow-wrap:anywhere]">{d.nom}</span>
            <span className="text-muted-foreground">{typeLisible(d.mime)}</span>
          </span>
          <Button type="button" variant="outline" aria-label={`Télécharger ${d.nom}`} disabled={occupe}
            onClick={() => onTelecharger(d)}>
            <Download aria-hidden="true" />
          </Button>
        </li>
      ))}
    </ul>
  )
}

export default function PublicPartagePage() {
  const { token } = useParams()
  // loading | panne | invalid | pret
  const [status, setStatus] = useState('loading')
  const [infos, setInfos] = useState(null)
  const [error, setError] = useState(null)
  const [password, setPassword] = useState('')
  // repos | envoi | panne | fini
  const [fichier, setFichier] = useState('repos')
  const [throttled, setThrottled] = useState(false)

  const refuser = (err, fallback) => {
    const code = err?.response?.status
    setError(errMessage(err, fallback))
    if (code === 404 || code === 410) setStatus('invalid')
  }

  const lire = useCallback(() => gedApi.getPartagePublic(token)
    .then((res) => { setInfos(res.data); setStatus('pret') })
    .catch((err) => {
      if (estPanne(err)) { setStatus('panne'); return }
      setError(errMessage(err, PERDU))
      setStatus('invalid')
    }), [token])

  useEffect(() => { lire() }, [lire])

  const protege = infos?.mot_de_passe_requis
  const nombre = infos?.nombre ?? 1
  const plusieurs = nombre > 1
  const telecharger = async (e, un = null) => {
    e?.preventDefault?.()
    if (throttled || fichier === 'envoi') return
    const sortie = downloadBlobInGesture()
    setError(null)
    setFichier('envoi')
    if (protege) {
      setThrottled(true)
      setTimeout(() => setThrottled(false), THROTTLE_MS)
    }
    try {
      const voulu = un ? { document: un.id } : { tout: 1 }
      const res = await gedApi.ouvrirPartagePublic(
        token, protege ? password : undefined, ...(plusieurs ? [voulu] : []))
      sortie.deliver(res.data, filenameFromResponse(res, un?.nom || (plusieurs ? 'documents.zip' : infos.document_nom) || 'document'))
      setFichier('fini')
    } catch (err) {
      sortie.win?.close()
      if (estPanne(err)) { setFichier('panne'); return }
      setFichier('repos')
      refuser(err, protege ? 'Mot de passe incorrect pour ce document.' : PERDU)
    }
  }

  const titre = infos?.envoye_par && status === 'pret'
    ? `${plusieurs ? `${nombre} documents envoyés` : 'Un document envoyé'} par ${infos.envoye_par}` : 'Document partagé'
  return (
    <PagePublique titre={titre} societe={infos?.societe} telephone={infos?.telephone}>
      {status === 'loading' && <p role="status">Chargement…</p>}
      {status === 'panne' && <PanneReseau onReessayer={() => { setStatus('loading'); lire() }} />}
      {status === 'invalid' && <p role="alert" className="page-error">{error}</p>}

      {status === 'pret' && (
        <Carte>
          <div className="flex items-start gap-3">
            <FileText className="mt-1 size-6 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="break-words font-semibold">{titreDuContenu(infos, nombre)}</p>
              {!protege && !plusieurs && <p className="text-sm text-muted-foreground">{typeLisible(infos.mime)}</p>}
            </div>
          </div>
          {plusieurs && <LesDocuments documents={infos.documents} occupe={fichier === 'envoi'} onTelecharger={(d) => telecharger(null, d)} />}
          {infos.expires_at && (
            <p className="text-sm text-muted-foreground">Ce lien marche jusqu'au {formatDate(infos.expires_at, { long: true })}.</p>
          )}
          <form onSubmit={telecharger} noValidate className="grid gap-3">
            {protege && (
              <div className="grid gap-1">
                <label className="form-label" htmlFor="ged-partage-mdp">Mot de passe</label>
                <Input id="ged-partage-mdp" type="password" autoComplete="off"
                  value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
            )}
            {error && <p role="alert" className="page-error">{error}</p>}
            {fichier !== 'panne' && (
              <Button type="submit" size="lg" disabled={fichier === 'envoi' || throttled || (protege && !password)}>
                <Download aria-hidden="true" /> {fichier === 'envoi' ? 'Téléchargement…' : plusieurs ? 'Tout télécharger' : 'Télécharger'}
              </Button>
            )}
            {plusieurs && <p className="text-sm text-muted-foreground">« Tout télécharger » donne un seul fichier ZIP.</p>}
            {throttled && fichier === 'repos' && (
              <p className="text-sm text-muted-foreground">Patientez quelques secondes avant de réessayer.</p>
            )}
            {fichier === 'fini' && <p role="status" className="text-sm">{plusieurs ? 'C’est téléchargé.' : 'Le document est téléchargé.'}</p>}
          </form>
        </Carte>
      )}
      {status === 'pret' && fichier === 'panne' && <PanneReseau onReessayer={() => telecharger()} occupe={throttled} />}
    </PagePublique>
  )
}
