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
import SuiviEnvois from '../../components/SuiviEnvois'
import useEnvois from '../../hooks/useEnvois'
import { Button, Input } from '../../ui'
import { errMessage } from '../../features/ged/advanced/shared.js'
import { formatDate } from '../../lib/format'
import PagePublique, { Carte, PanneReseau } from './PagePublique'
import { estPanne } from './panneReseau'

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

function Formulaire({ token, info }) {
  const [fichiers, setFichiers] = useState([])
  const [refus, setRefus] = useState([])
  const [nom, setNom] = useState('')
  const [email, setEmail] = useState('')
  const envoyerUn = useCallback((file, _avancement, qui) => gedApi.deposerPublique(token, { file, ...qui }), [token])
  const envois = useEnvois(envoyerUn)
  const arrives = envois.lignes.filter((l) => l.etat === 'fait').length

  const choisir = (e) => {
    const choisis = [...e.target.files].map((file) => ({ file, error: raisonDuRefus(file, info) }))
    setRefus(choisis.filter((c) => c.error))
    setFichiers(choisis.filter((c) => !c.error).map((c) => c.file))
    e.target.value = ''
  }
  const envoyer = (e) => {
    e.preventDefault()
    if (!fichiers.length || envois.enCours) return
    envois.ajouter(fichiers, { contexte: { nom: nom.trim(), email: email.trim() }, refus })
    setFichiers([])
    setRefus([])
  }
  return (
    <>
      <form onSubmit={envoyer} noValidate className="grid gap-3">
        <div className="grid gap-1">
          <label className="form-label" htmlFor="ged-depot-file">Fichier</label>
          <input id="ged-depot-file" type="file" multiple className="form-control"
            accept={info.formats?.join(',')} aria-describedby="ged-depot-regles"
            disabled={envois.enCours} onChange={choisir} />
          <Consignes info={info} />
        </div>
        {refus.map((r) => <p key={r.file.name} role="alert" className="page-error">{r.error}</p>)}
        {fichiers.length > 0 && <p className="break-words text-sm">Prêt à partir : {fichiers.map((f) => f.name).join(', ')}</p>}
        <div className="grid gap-1">
          <label className="form-label" htmlFor="ged-depot-nom">Votre nom (optionnel)</label>
          <Input id="ged-depot-nom" value={nom} onChange={(e) => setNom(e.target.value)} />
        </div>
        <div className="grid gap-1">
          <label className="form-label" htmlFor="ged-depot-email">Votre email (optionnel)</label>
          <Input id="ged-depot-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <Button type="submit" size="lg" disabled={!fichiers.length || envois.enCours}>
          {envois.enCours && 'Envoi…'}
          {!envois.enCours && (fichiers.length > 1 ? `Envoyer les ${fichiers.length} fichiers` : 'Envoyer le fichier')}
        </Button>
      </form>
      <SuiviEnvois envois={envois} />
      {arrives > 0 && !envois.enCours && (
        <p role="status" className="font-medium">
          Merci ! {arrives > 1 ? `Vos ${arrives} fichiers ont bien été déposés.` : 'Votre fichier a bien été déposé.'}
        </p>
      )}
    </>
  )
}

export default function PublicDepotPage() {
  const { token } = useParams()
  const [status, setStatus] = useState('loading') // loading | panne | valid | invalid
  const [info, setInfo] = useState(null)
  const [error, setError] = useState(null)

  const lire = useCallback(() => gedApi.getDepotPublic(token)
    .then((res) => { setInfo(res.data || {}); setStatus('valid') })
    .catch((err) => {
      if (estPanne(err)) { setStatus('panne'); return }
      setError(errMessage(err, 'Ce lien de dépôt est introuvable ou a expiré.'))
      setStatus('invalid')
    }), [token])

  useEffect(() => { lire() }, [lire])

  const titre = info?.societe && status === 'valid'
    ? `${info.societe} vous demande un document` : 'Déposer un document'
  return (
    <PagePublique titre={titre} telephone={info?.telephone}>
      {status === 'loading' && <p role="status">Chargement…</p>}
      {status === 'panne' && <PanneReseau onReessayer={() => { setStatus('loading'); lire() }} />}
      {status === 'invalid' && <p role="alert" className="page-error">{error}</p>}
      {status === 'valid' && (
        <Carte>
          {info.envoye_par && info.envoye_par !== info.societe && <p className="text-sm">De la part de {info.envoye_par}.</p>}
          {info.message && <p>{info.message}</p>}
          <Formulaire token={token} info={info} />
        </Carte>
      )}
    </PagePublique>
  )
}
