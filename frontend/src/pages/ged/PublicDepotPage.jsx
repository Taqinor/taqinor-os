/**
 * XGED7 — Page PUBLIQUE de DÉPÔT de fichier (upload-request, sans login).
 *
 * Route /ged/depot/:token (hors coquille authentifiée) : la destination d'un
 * lien de dépôt tokenisé (imprévisible, expirant, à quota). DT-19 — le déposant
 * lit qui demande, quels formats et quelle taille ; un fichier refusé l'est
 * AVANT l'envoi, avec la raison, une fois. Il ne voit jamais le contenu déjà
 * présent dans le dossier cible. Sans jeton valide : message honnête.
 */
import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import gedApi from '../../api/gedApi'
import { Button, Input } from '../../ui'
import { errMessage } from '../../features/ged/advanced/shared.js'
import { formatDate } from '../../lib/format'
import PagePublique, { Carte, PanneReseau } from './PagePublique'
import { estPanne } from './panneReseau'

// VX202 — throttle CLIENT de re-soumission (défense en profondeur ; le vrai
// rate-limit vit côté nginx, backend/nginx/nginx.conf) : un échec ne doit pas
// permettre un ré-essai en rafale immédiat.
const THROTTLE_MS = 4000

const NOMS = {
  'application/pdf': ['PDF', /\.pdf$/i], 'image/png': ['PNG', /\.png$/i],
  'image/jpeg': ['JPEG', /\.jpe?g$/i], 'image/webp': ['WebP', /\.webp$/i],
}
const nomsDesFormats = (formats) => (formats ?? []).map((f) => NOMS[f]?.[0] ?? f).join(', ')
const tailleLisible = (octets) => (octets >= 1048576
  ? `${Math.floor(octets / 1048576)} Mo` : `${Math.max(1, Math.floor(octets / 1024))} Ko`)

/** Raison du refus, ou null. Un téléphone ne dit pas toujours le type : on lit
    alors l'extension. */
function raisonDuRefus(file, { formats, taille_max_octets: max } = {}) {
  if (formats?.length) {
    const connu = file.type ? formats.includes(file.type) : formats.some((f) => NOMS[f]?.[1].test(file.name))
    if (!connu) return `« ${file.name} » n'est pas accepté. Envoyez un fichier ${nomsDesFormats(formats)}.`
  }
  if (typeof max === 'number' && file.size > max) {
    return `« ${file.name} » est trop lourd (${tailleLisible(file.size)}). La limite est de ${tailleLisible(max)}.`
  }
  return null
}

function Consignes({ info }) {
  const reste = info.quota_fichiers_restant
  return (
    <div className="grid gap-1 text-sm text-muted-foreground">
      {info.formats?.length > 0 && (
        <p id="ged-depot-regles">{nomsDesFormats(info.formats)}, {tailleLisible(info.taille_max_octets)} au plus.</p>
      )}
      {typeof reste === 'number' && <p>Fichiers encore acceptés : {reste}</p>}
      {info.expires_at && <p>Ce lien marche jusqu'au {formatDate(info.expires_at, { long: true })}.</p>}
    </div>
  )
}

export default function PublicDepotPage() {
  const { token } = useParams()
  const [status, setStatus] = useState('loading') // loading | panne | valid | invalid | done
  const [info, setInfo] = useState(null)
  const [error, setError] = useState(null)
  const [file, setFile] = useState(null)
  const [nom, setNom] = useState('')
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [throttled, setThrottled] = useState(false)
  const [coupure, setCoupure] = useState(false)

  const lire = useCallback(() => gedApi.getDepotPublic(token)
    .then((res) => { setInfo(res.data || {}); setStatus('valid') })
    .catch((err) => {
      if (estPanne(err)) { setStatus('panne'); return }
      setError(errMessage(err, 'Ce lien de dépôt est introuvable ou a expiré.'))
      setStatus('invalid')
    }), [token])

  useEffect(() => { lire() }, [lire])

  const choisir = (e) => {
    const choisi = e.target.files?.[0] || null
    const refus = choisi && raisonDuRefus(choisi, info)
    setCoupure(false)
    setError(refus || null)
    setFile(refus ? null : choisi)
    if (refus) e.target.value = ''
  }

  const handleSubmit = async (e) => {
    e?.preventDefault?.()
    if (throttled) return
    if (!file) { setError('Choisissez un fichier à déposer.'); return }
    setError(null)
    setCoupure(false)
    setSubmitting(true)
    setThrottled(true)
    setTimeout(() => setThrottled(false), THROTTLE_MS)
    try {
      await gedApi.deposerPublique(token, { file, nom: nom.trim(), email: email.trim() })
      setStatus('done')
    } catch (err) {
      if (estPanne(err)) { setCoupure(true); return }
      setError(errMessage(err, 'Le dépôt a échoué. Réessayez ou contactez-nous.'))
      if (err?.response?.status === 410 || err?.response?.status === 404) {
        setStatus('invalid')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const titre = info?.societe && status === 'valid'
    ? `${info.societe} vous demande un document` : 'Déposer un document'
  return (
    <PagePublique titre={titre} telephone={info?.telephone}>
      {status === 'loading' && <p role="status">Chargement…</p>}
      {status === 'panne' && <PanneReseau onReessayer={() => { setStatus('loading'); lire() }} />}
      {status === 'invalid' && <p role="alert" className="page-error">{error}</p>}
      {status === 'done' && (
        <p role="status">
          Merci ! Votre fichier a bien été déposé. Vous pouvez fermer cette page.
        </p>
      )}

      {status === 'valid' && (
        <Carte>
          {info.envoye_par && info.envoye_par !== info.societe && <p className="text-sm">De la part de {info.envoye_par}.</p>}
          {info.message && <p>{info.message}</p>}
          <form onSubmit={handleSubmit} noValidate className="grid gap-3">
            <div className="grid gap-1">
              <label className="form-label" htmlFor="ged-depot-file">Fichier</label>
              <input
                id="ged-depot-file"
                type="file"
                className="form-control"
                accept={info.formats?.join(',')}
                aria-describedby="ged-depot-regles"
                onChange={choisir}
              />
              <Consignes info={info} />
            </div>
            {error && <p role="alert" className="page-error">{error}</p>}
            <div className="grid gap-1">
              <label className="form-label" htmlFor="ged-depot-nom">Votre nom (optionnel)</label>
              <Input id="ged-depot-nom" value={nom} onChange={(e) => setNom(e.target.value)} />
            </div>
            <div className="grid gap-1">
              <label className="form-label" htmlFor="ged-depot-email">Votre email (optionnel)</label>
              <Input id="ged-depot-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            {!coupure && (
              <Button type="submit" size="lg" disabled={submitting || !file || throttled}>
                {submitting ? 'Envoi…' : 'Envoyer le fichier'}
              </Button>
            )}
            {throttled && !submitting && !coupure && (
              <p className="text-sm text-muted-foreground">Patientez quelques secondes avant de réessayer.</p>
            )}
          </form>
          {coupure && (
            <PanneReseau onReessayer={() => handleSubmit()} occupe={submitting || throttled}>
              Votre fichier n'a peut-être pas été reçu. Vérifiez votre connexion internet, puis réessayez.
            </PanneReseau>
          )}
        </Carte>
      )}
    </PagePublique>
  )
}
