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
import { Button } from '../../ui/Button'
import { Input } from '../../ui/Input'
import { errMessage } from '../../features/ged/messageErreur'
import { useLanguePublique, useTextes } from '../../features/ged/public/langue'
import { downloadBlobInGesture, filenameFromResponse } from '../../utils/downloadBlob'
import PagePublique, { Carte, LienMort, PanneReseau } from './PagePublique'
import { etatDePanne, PANNES } from './panneReseau'

const PERDU = "Ce lien de partage est introuvable ou n'est plus disponible."
// Même throttle CLIENT que PublicDepotPage (VX202) : pas de ré-essai en rafale.
const THROTTLE_MS = 4000

const typeLisible = (mime) => {
  if (mime === 'application/pdf') return 'Document PDF'
  return mime?.startsWith('image/') ? 'Image' : 'Fichier'
}

const titreDuContenu = (infos, n, t) => {
  if (!infos.mot_de_passe_requis) return n > 1 ? t('{n} documents', { n }) : infos.document_nom
  return n > 1 ? t('{n} documents protégés par un mot de passe', { n }) : t('Document protégé par un mot de passe')
}

/* DT-52 — chaque document du lien, avec son propre téléchargement. */
function LesDocuments({ documents, occupe, onTelecharger }) {
  const t = useTextes()
  if (!documents.length) return null
  return (
    <ul className="grid gap-2" aria-label={t('Documents du lien')}>
      {documents.map((d) => (
        <li key={d.id} className="flex items-center gap-3 rounded-md border border-border px-3 py-2">
          <span className="min-w-0 flex-1 text-sm">
            <span dir="auto" className="block font-medium [overflow-wrap:anywhere]">{d.nom}</span>
            <span className="text-muted-foreground">{t(typeLisible(d.mime))}</span>
          </span>
          <Button type="button" variant="outline" aria-label={t('Télécharger {nom}', { nom: d.nom })} disabled={occupe}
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
  const langue = useLanguePublique(infos?.langue)
  const { t } = langue
  const [error, setError] = useState(null)
  const [password, setPassword] = useState('')
  // repos | envoi | panne | fini
  const [fichier, setFichier] = useState('repos')
  const [throttled, setThrottled] = useState(false)

  // Le mot de passe n'a plus à être demandé : la page montre alors chaque document.
  const [ouverts, setOuverts] = useState(null)

  const refuser = (err, fallback) => {
    const code = err?.response?.status
    setError(errMessage(err, fallback))
    if (code === 404 || code === 410) setStatus('invalid')
  }

  const lire = useCallback(() => gedApi.getPartagePublic(token)
    .then((res) => { setInfos(res.data); setStatus('pret') })
    .catch((err) => {
      const panne = etatDePanne(err)
      if (panne) { setStatus(panne); return }
      setError(errMessage(err, PERDU))
      setStatus('invalid')
    }), [token])

  useEffect(() => { lire() }, [lire])

  const protege = infos?.mot_de_passe_requis
  const nombre = infos?.nombre ?? 1
  const plusieurs = nombre > 1
  const aOuvrir = protege && plusieurs && !ouverts // le mot de passe d'abord, le choix ensuite
  const telecharger = async (e, un = null) => {
    e?.preventDefault?.()
    if (throttled || fichier === 'envoi') return
    const sortie = aOuvrir ? null : downloadBlobInGesture()
    setError(null)
    setFichier('envoi')
    if (protege && !ouverts) {
      setThrottled(true)
      setTimeout(() => setThrottled(false), THROTTLE_MS)
    }
    try {
      const voulu = un ? { document: un.id } : { tout: 1 }
      const mdp = protege ? password : undefined
      if (aOuvrir) {
        const { data } = await gedApi.listerPartagePublic(token, mdp)
        setOuverts(data.documents)
        setFichier('repos')
        setThrottled(false)
        return
      }
      const res = await (plusieurs
        ? gedApi.ouvrirPartagePublic(token, mdp, voulu) : gedApi.ouvrirPartagePublic(token, mdp))
      sortie.deliver(res.data, filenameFromResponse(res, un?.nom || (plusieurs ? 'documents.zip' : infos.document_nom) || 'document'))
      setFichier('fini')
    } catch (err) {
      sortie?.win?.close()
      const panne = etatDePanne(err)
      if (panne) { setFichier(panne); return }
      setFichier('repos')
      refuser(err, protege ? 'Mot de passe incorrect pour ce document.' : PERDU)
    }
  }

  const titre = infos?.envoye_par && status === 'pret'
    ? t(plusieurs ? '{n} documents envoyés par {nom}' : 'Un document envoyé par {nom}', { n: nombre, nom: infos.envoye_par })
    : t('Document partagé')
  return (
    <PagePublique langue={langue} titre={titre} societe={infos?.societe} telephone={infos?.telephone}>
      {status === 'loading' && <p role="status">{t('Chargement…')}</p>}
      {PANNES.includes(status) && <PanneReseau etat={status} onReessayer={() => { setStatus('loading'); lire() }} />}
      {status === 'invalid' && <LienMort raison={error} />}

      {status === 'pret' && (
        <Carte>
          <div className="flex items-start gap-3">
            <FileText className="mt-1 size-6 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p dir="auto" className="break-words font-semibold">{titreDuContenu(ouverts ? { ...infos, mot_de_passe_requis: false } : infos, nombre, t)}</p>
              {!protege && !plusieurs && <p className="text-sm text-muted-foreground">{t(typeLisible(infos.mime))}</p>}
            </div>
          </div>
          {plusieurs && <LesDocuments documents={ouverts ?? infos.documents} occupe={fichier === 'envoi'} onTelecharger={(d) => telecharger(null, d)} />}
          {infos.expires_at && (
            <p className="text-sm text-muted-foreground">{t("Ce lien marche jusqu'au {date}.", { date: langue.date(infos.expires_at) })}</p>
          )}
          <form onSubmit={telecharger} noValidate className="grid gap-3">
            {protege && !ouverts && (
              <div className="grid gap-1">
                <label className="form-label" htmlFor="ged-partage-mdp">{t('Mot de passe')}</label>
                <Input id="ged-partage-mdp" type="password" dir="ltr" autoComplete="off"
                  value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
            )}
            {error && <p role="alert" className="page-error">{t(error)}</p>}
            {fichier !== 'panne' && (
              <Button type="submit" size="lg" disabled={fichier === 'envoi' || throttled || (protege && !password)}>
                {!aOuvrir && <Download aria-hidden="true" />} {t(fichier === 'envoi' ? (aOuvrir ? 'Un instant…' : 'Téléchargement…') : aOuvrir ? 'Voir les documents' : plusieurs ? 'Tout télécharger' : 'Télécharger')}
              </Button>
            )}
            {plusieurs && !aOuvrir && <p className="text-sm text-muted-foreground">{t('« Tout télécharger » donne un seul fichier ZIP.')}</p>}
            {throttled && fichier === 'repos' && (
              <p className="text-sm text-muted-foreground">{t('Patientez quelques secondes avant de réessayer.')}</p>
            )}
            {fichier === 'fini' && <p role="status" className="text-sm">{t(plusieurs ? 'C’est téléchargé.' : 'Le document est téléchargé.')}</p>}
          </form>
        </Carte>
      )}
      {status === 'pret' && PANNES.includes(fichier) && <PanneReseau etat={fichier} onReessayer={() => telecharger()} occupe={throttled} />}
    </PagePublique>
  )
}
