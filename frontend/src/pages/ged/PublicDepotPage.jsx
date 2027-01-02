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
import { Paperclip } from 'lucide-react'
import gedApi from '../../api/gedApi'
import SuiviEnvois from '../../components/SuiviEnvois'
import { useLanguePublique } from '../../features/ged/public/langue'
import useEnvois from '../../hooks/useEnvois'
import { photoAEnvoyer } from '../../lib/photoAEnvoyer'
import { Button } from '../../ui/Button'
import { Input } from '../../ui/Input'
import { estHeic, estPhoto } from '../../ui/file-utils'
import { errMessage } from '../../features/ged/messageErreur'
import PagePublique, { Carte, LienMort, PanneReseau } from './PagePublique'
import { etatDePanne, PANNES } from './panneReseau'

const LIEN_MORT = 'Ce lien de dépôt est introuvable ou a expiré.'
const NOMS = {
  'application/pdf': ['PDF', /\.pdf$/i], 'image/png': ['PNG', /\.png$/i],
  'image/jpeg': ['JPEG', /\.jpe?g$/i], 'image/webp': ['WebP', /\.webp$/i],
}
const nomsDesFormats = (formats) => (formats ?? []).map((f) => NOMS[f]?.[0] ?? f).join(', ')
const tailleLisible = (octets, t) => (octets >= 1048576
  ? t('{n} Mo', { n: Math.floor(octets / 1048576) }) : t('{n} Ko', { n: Math.max(1, Math.floor(octets / 1024)) }))

// Une photo part allégée, en JPEG : son poids et le format HEIC ne l'écartent que si le lien refuse le JPEG.
const allegeable = (file, formats) => estPhoto(file) && (!formats?.length || formats.includes('image/jpeg'))

/** Raison du refus (phrase et champs, lus dans la langue de la page), ou null. Un téléphone ne dit pas toujours le type : on lit
    alors l'extension. */
function raisonDuRefus(file, { formats, taille_max_octets: max } = {}) {
  if (!file.size) return (t) => t('« {nom} » est vide.', { nom: file.name })
  if (formats?.length) {
    const connu = file.type ? formats.includes(file.type) : formats.some((f) => NOMS[f]?.[1].test(file.name))
    if (!connu && !(estHeic(file) && allegeable(file, formats))) return (t) => t("« {nom} » n'est pas accepté. Envoyez un fichier {formats}.", { nom: file.name, formats: nomsDesFormats(formats) })
  }
  if (typeof max === 'number' && file.size > max && !allegeable(file, formats)) {
    return (t) => t('« {nom} » est trop lourd ({taille}). La limite est de {max}.', {
      nom: file.name, taille: tailleLisible(file.size, t), max: tailleLisible(max, t) })
  }
  return null
}

function Consignes({ info, langue: { t, date } }) {
  const reste = info.quota_fichiers_restant
  return (
    <div className="grid gap-1 text-sm text-muted-foreground">
      {info.formats?.length > 0 && (
        <p id="ged-depot-regles">{t('{formats}, {taille} au plus.', {
          formats: nomsDesFormats(info.formats), taille: tailleLisible(info.taille_max_octets, t) })}</p>
      )}
      {reste > 0 && <p>{t('Fichiers encore acceptés : {reste}', { reste })}</p>}
      {info.ferme && <p role="alert" className="page-error">{t(info.ferme)}</p>}
      {reste === 0 && !info.ferme && <p>{t('Ce lien a reçu tous les fichiers prévus : {n}.', { n: info.deja_recus })}</p>}
      {reste !== 0 && info.deja_recus > 0 && <p>{t('Fichiers déjà reçus par ce lien : {n}.', { n: info.deja_recus })}</p>}
      {info.expires_at && <p>{t("Ce lien marche jusqu'au {date}.", { date: date(info.expires_at) })}</p>}
    </div>
  )
}

function Formulaire({ token, info, langue, onCompte }) {
  const { t } = langue
  const [fichiers, setFichiers] = useState([])
  const [refus, setRefus] = useState([])
  const [nom, setNom] = useState('')
  const [email, setEmail] = useState('')
  const envoyerUn = useCallback((file, _avancement, qui) => gedApi.deposerPublique(token, { file, ...qui })
    .then((res) => onCompte(res.data)), [token, onCompte])
  // Un envoi raté (réponse perdue, lien rempli ailleurs) : on relit le lien, sans rien changer si la lecture échoue aussi.
  const relire = useCallback((_arrives, rates) => {
    if (!rates) return
    gedApi.getDepotPublic(token).then((res) => onCompte(res.data))
      .catch((err) => {
        if (![404, 410].includes(err?.response?.status)) return
        const { code, deja_recus } = err.response.data ?? {}
        onCompte({ deja_recus, quota_fichiers_restant: 0, ferme: code === 'rempli' ? '' : errMessage(err, LIEN_MORT) })
      })
  }, [token, onCompte])
  const max = info.taille_max_octets
  const alleger = useCallback((file) => photoAEnvoyer(file, max ?? Infinity), [max])
  const envois = useEnvois(envoyerUn, relire, undefined, alleger)
  const complet = info.quota_fichiers_restant === 0
  const arrives = envois.lignes.filter((l) => l.etat === 'fait').length

  const choisir = (e) => {
    let places = info.quota_fichiers_restant ?? Infinity
    const choisis = [...e.target.files].map((file) => {
      const error = raisonDuRefus(file, info)
      if (!error) places -= 1
      return { file, error: error ?? (places < 0 ? (t) => t('« {nom} » dépasse le nombre de fichiers accepté.', { nom: file.name }) : null) }
    })
    setRefus(choisis.filter((c) => c.error))
    setFichiers(choisis.filter((c) => !c.error).map((c) => c.file))
    e.target.value = ''
  }
  const envoyer = (e) => {
    e.preventDefault()
    if (!fichiers.length || envois.enCours) return
    envois.ajouter(fichiers, {
      contexte: { nom: nom.trim(), email: email.trim() }, refus: refus.map((r) => ({ ...r, error: r.error(t) })),
    })
    setFichiers([])
    setRefus([])
  }
  return (
    <>
      <form onSubmit={envoyer} noValidate className="grid gap-3">
        <div className="grid gap-1">
          <label className="form-label" htmlFor="ged-depot-file">{t('Fichier')}</label>
          {/* Le champ du navigateur parle sa langue à lui, et redit « aucun fichier » après le choix : il reste, caché. */}
          <input id="ged-depot-file" type="file" multiple className="peer sr-only"
            accept={info.formats?.join(',')} aria-describedby="ged-depot-regles"
            disabled={envois.enCours || complet} onChange={choisir} />
          <Button asChild variant="outline" size="lg"
            className="cursor-pointer peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-disabled:opacity-50">
            <label htmlFor="ged-depot-file"><Paperclip aria-hidden="true" /> {t('Choisir des fichiers')}</label>
          </Button>
          <Consignes info={info} langue={langue} />
        </div>
        {refus.map((r) => <p key={r.file.name} role="alert" className="page-error">{r.error(t)}</p>)}
        {fichiers.length > 0 && <p className="break-words text-sm">{t('Prêt à partir : {noms}', { noms: fichiers.map((f) => f.name).join(', ') })}</p>}
        <div className="grid gap-1">
          <label className="form-label" htmlFor="ged-depot-nom">{t('Votre nom (optionnel)')}</label>
          <Input id="ged-depot-nom" dir="auto" value={nom} onChange={(e) => setNom(e.target.value)} />
        </div>
        <div className="grid gap-1">
          <label className="form-label" htmlFor="ged-depot-email">{t('Votre email (optionnel)')}</label>
          <Input id="ged-depot-email" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <Button type="submit" size="lg" disabled={!fichiers.length || envois.enCours}>
          {envois.enCours && t('Envoi…')}
          {!envois.enCours && (fichiers.length > 1 ? t('Envoyer les {n} fichiers', { n: fichiers.length }) : t('Envoyer le fichier'))}
        </Button>
      </form>
      <SuiviEnvois envois={envois} />
      {arrives > 0 && !envois.enCours && (
        <p role="status" className="font-medium">
          {arrives > 1 ? t('Merci ! Vos {n} fichiers ont bien été déposés.', { n: arrives }) : t('Merci ! Votre fichier a bien été déposé.')}
        </p>
      )}
    </>
  )
}

export default function PublicDepotPage() {
  const { token } = useParams()
  const [status, setStatus] = useState('loading') // loading | panne | valid | rempli | invalid
  const [info, setInfo] = useState(null)
  const langue = useLanguePublique(info?.langue)
  const { t } = langue
  const [error, setError] = useState(null)

  const lire = useCallback(() => gedApi.getDepotPublic(token)
    .then((res) => { setInfo(res.data || {}); setStatus('valid') })
    .catch((err) => {
      const panne = etatDePanne(err)
      if (panne) { setStatus(panne); return }
      if (err.response.data?.code === 'rempli') { setInfo(err.response.data); setStatus('rempli'); return }
      setError(errMessage(err, LIEN_MORT))
      setStatus('invalid')
    }), [token])

  useEffect(() => { lire() }, [lire])
  // Les comptes du lien suivent le serveur, fichier après fichier.
  const onCompte = useCallback(({ quota_fichiers_restant: reste, deja_recus: recus, ferme = '' } = {}) => setInfo((i) => ({
    ...i, ferme, quota_fichiers_restant: reste === undefined ? i.quota_fichiers_restant : reste, deja_recus: recus ?? i.deja_recus,
  })), [])

  const titre = info?.societe && status === 'valid'
    ? t('{societe} vous demande un document', { societe: info.societe }) : t('Déposer un document')
  return (
    <PagePublique langue={langue} titre={titre} telephone={info?.telephone}>
      {status === 'loading' && <p role="status">{t('Chargement…')}</p>}
      {PANNES.includes(status) && <PanneReseau etat={status} onReessayer={() => { setStatus('loading'); lire() }} />}
      {status === 'rempli' && (
        <p role="status" className="font-medium">{t('Ce lien a reçu tous les fichiers prévus : {n}.', { n: info.deja_recus })}</p>
      )}
      {status === 'invalid' && <LienMort raison={error} />}
      {status === 'valid' && (
        <Carte>
          {info.envoye_par && info.envoye_par !== info.societe && <p className="text-sm">{t('De la part de {nom}.', { nom: info.envoye_par })}</p>}
          {info.message && <p dir="auto">{info.message}</p>}
          <Formulaire token={token} info={info} langue={langue} onCompte={onCompte} />
        </Carte>
      )}
    </PagePublique>
  )
}
