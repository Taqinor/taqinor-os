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
  const telecharger = async (e) => {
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
      const res = await gedApi.ouvrirPartagePublic(token, protege ? password : undefined)
      sortie.deliver(res.data, filenameFromResponse(res, infos.document_nom || 'document'))
      setFichier('fini')
    } catch (err) {
      sortie.win?.close()
      if (estPanne(err)) { setFichier('panne'); return }
      setFichier('repos')
      refuser(err, protege ? 'Mot de passe incorrect pour ce document.' : PERDU)
    }
  }

  const titre = infos?.envoye_par && status === 'pret'
    ? `Un document envoyé par ${infos.envoye_par}` : 'Document partagé'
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
              <p className="break-words font-semibold">{protege ? 'Document protégé par un mot de passe' : infos.document_nom}</p>
              {!protege && <p className="text-sm text-muted-foreground">{typeLisible(infos.mime)}</p>}
            </div>
          </div>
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
                <Download aria-hidden="true" /> {fichier === 'envoi' ? 'Téléchargement…' : 'Télécharger'}
              </Button>
            )}
            {throttled && fichier === 'repos' && (
              <p className="text-sm text-muted-foreground">Patientez quelques secondes avant de réessayer.</p>
            )}
            {fichier === 'fini' && <p role="status" className="text-sm">Le document est téléchargé.</p>}
          </form>
        </Carte>
      )}
      {status === 'pret' && fichier === 'panne' && <PanneReseau onReessayer={telecharger} occupe={throttled} />}
    </PagePublique>
  )
}
