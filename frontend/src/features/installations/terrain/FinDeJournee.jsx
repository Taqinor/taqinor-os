import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { ReactReduxContext } from 'react-redux'
import { Camera, Check, ChevronLeft, CloudUpload, FileText, Minus, TriangleAlert } from 'lucide-react'
import installationsApi from '../../../api/installationsApi'
import ApercuWhatsAppDialog from '../../../components/ApercuWhatsAppDialog'
import MicDicteeButton from '../../../components/MicDicteeButton'
import { waHref } from '../../../lib/contactLinks'
import { apiErrorMessage } from '../../../lib/apiError'
import { fuseauMaroc, heureMaroc, todayLocalIso } from '../../../lib/dateLocale'
import { withOfflineFallback, FIELD_OPS } from '../offline/fieldOutbox'
import { useFieldOutbox } from '../offline/useFieldOutbox'
import { ImageChantier, PreparationPanel, envoyerPhoto } from '../InterventionFieldExecution'
import { interventionStatusLabel } from '../statuses'
import { etatJournee } from './etatJournee'
import { raisonEchec } from './raisonEchec'

/* ACHT1361 — téléphone « Fin de journée » (maquette TelPhotos.dc.html, 390 × 844),
   ouverte depuis « Ma journée ». Le compte rendu se remplit seul depuis
   `bilan_du_jour` (contrat ma_tournee_journee) : `null` se lit « à renseigner »,
   la durée sur site est omise sans heures DÉCLARÉES (jamais « 0 h 00 »).
   Rien de neuf côté serveur : la note passe par le geste « noter » du chantier
   (relue dans son fil), le retour au dépôt par l'opération hors ligne existante
   (`intervention.retour`), l'envoi au client par le lien public du compte rendu
   + l'aperçu WhatsApp. Le choix de 3 photos pour le client (ACHT1903, décision
   de Reda du 23/12/2026) : le technicien choisit, le bureau relit, RIEN ne part
   tout seul. Aucun prix. */
const A_RENSEIGNER = 'à renseigner'
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`
// L'heure du Maroc (formateur commun), jamais celle du téléphone ni de sa base de fuseaux.
const heure = (iso) => (iso ? heureMaroc(iso) || null : null)

function Chiffre({ valeur, libelle }) {
  return (
    <div className="ch-fin__chiffre">
      {valeur == null ? <span className="ch-fin__vide">{A_RENSEIGNER}</span> : <span className="ch-fin__nombre">{valeur}</span>}
      <span className="ch-fin__libelle">{libelle}</span>
    </div>
  )
}

/* lot 3 (ACHT1408 écart 5) — les lignes sont des CONSTATS, pas des tâches : une
   coche quand il y a quelque chose à constater, sinon un tiret neutre. Jamais un
   rond vide, qui se lisait comme une case à cocher. */
function Ligne({ fait, vide = 'rien aujourd’hui', children }) {
  const Icone = fait ? Check : Minus
  return (
    <li className="ch-fin__ligne" data-fait={fait || undefined}>
      <Icone className="size-[18px] shrink-0" role="img" aria-label={fait ? 'fait' : vide} />
      <span>{children}</span>
    </li>
  )
}

/* lot 3 (ACHT1903, côté technicien) — « Pour le client » (maquette TelPhotos) :
   le technicien choisit au plus `max` photos du jour ; le bureau les relit avant
   qu'elles paraissent sur la page de suivi ; rien n'est envoyé automatiquement.
   Contrat `intervention_photos_client.json` : GET donne toutes les photos et
   leur état (`null`, choisie, acceptee, retiree) ; POST {photos: [id…]} REMPLACE
   le choix en attente. Une photo déjà relue garde son état : elle n'est ni
   redemandée ni retirée d'ici. Sans réponse du serveur, le bloc n'est pas rendu. */
const RANGS = ['en premier', 'en deuxième', 'en troisième']
const VISIBLES = 6
const nomCreneau = (cle) => {
  const mots = String(cle || '').replaceAll('_', ' ').trim()
  return mots ? mots[0].toUpperCase() + mots.slice(1) : ''
}

// « Tableau électrique (avant) » et « (après) » : la fin qui les distingue garde sa ligne, jamais coupée.
function NomPhoto({ nom }) {
  const [, debut, fin] = /^(.+) (\([^)]+\))$/.exec(nom) ?? []
  return fin ? <><span>{debut}</span> <span>{fin}</span></> : nom
}

function PourLeClient({ interventionId, onRetenues }) {
  const [donnees, setDonnees] = useState(null)
  const [choix, setChoix] = useState([])
  const [busy, setBusy] = useState(false)
  const [refus, setRefus] = useState(null)
  const [tout, setTout] = useState(false)
  // Libellés des créneaux tels que le serveur les écrit (« Câblage ») ; à
  // défaut, la clé du créneau en clair.
  const [libelles, setLibelles] = useState({})
  const lire = useCallback((d) => {
    setDonnees(d)
    setChoix((d?.photos ?? []).filter((p) => p.etat === 'choisie').map((p) => p.id))
  }, [])
  useEffect(() => {
    let vivant = true
    Promise.resolve(installationsApi.getPhotosClient?.(interventionId))
      .then((r) => { if (vivant && r?.data?.photos) lire(r.data) })
      .catch(() => {})
    Promise.resolve(installationsApi.getPhotos?.(interventionId))
      .then((r) => {
        const creneaux = Object.values(r?.data?.groupes ?? {}).flat()
        if (vivant) setLibelles(Object.fromEntries(creneaux.map((c) => [c.cle, c.libelle])))
      })
      .catch(() => {})
    return () => { vivant = false }
  }, [interventionId, lire])
  // Le pied ne parle du client que sur un choix que le serveur connaît.
  const retenu = !!donnees?.photos.some((p) => p.etat === 'choisie' || p.etat === 'acceptee')
  useEffect(() => { onRetenues(retenu) }, [retenu, onRetenues])
  if (!donnees) return null
  const { photos, peut_choisir: peutChoisir } = donnees
  const max = donnees.max ?? 3
  const relues = photos.filter((p) => p.etat === 'acceptee').length
  const retenues = choix.length + relues
  if (!peutChoisir && retenues === 0) return null

  const basculer = async (photo) => {
    const dedans = choix.includes(photo.id)
    if (!dedans && retenues >= max) {
      setRefus(`Au plus ${max} photos pour le client : retirez-en une d’abord.`)
      return
    }
    const avant = choix
    const apres = dedans ? choix.filter((i) => i !== photo.id) : [...choix, photo.id]
    setChoix(apres); setBusy(true)
    try {
      const r = await installationsApi.choisirPhotosClient(interventionId, apres)
      if (r?.data?.photos) setDonnees(r.data)
      setRefus(null)
    } catch (err) {
      setChoix(avant)
      // Aucune file pour ce geste : le choix est perdu, il est à refaire.
      setRefus(`Choix non enregistré : ${raisonEchec(err, 'réessayez')}${err?.response ? '' : '. Refaites-le avec du réseau.'}`)
    } finally { setBusy(false) }
  }

  // Les photos retenues restent toujours visibles ; les autres se déplient.
  const enTete = photos.filter((p) => choix.includes(p.id) || p.etat === 'acceptee')
  const reste = photos.filter((p) => !enTete.includes(p))
  const montrees = tout ? photos : photos.length <= VISIBLES ? photos
    : photos.filter((p) => enTete.includes(p) || reste.indexOf(p) < Math.max(0, VISIBLES - enTete.length))
  return (
    <section aria-label="Photos pour le client" className="ch-fin__carte ch-fin__client">
      <div className="ch-fin__tete">
        <h2 className="ch-fin__h2">Pour le client</h2>
        <span className="ch-fin__compte" data-complet={retenues >= max || undefined}>
          {retenues >= max && <Check className="size-[15px]" aria-hidden="true" />}
          {`${retenues} sur ${max} choisies`}
        </span>
      </div>
      {/* Le refus prend la place de la consigne : la page tient dans l'écran. */}
      {refus ? (
        <p key="refus" role="alert" className="ch-fin__consigne" data-refus>
          <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
          <span>{refus}</span>
        </p>
      ) : (
        <p className="ch-fin__consigne">
          {photos.length === 0 ? 'Aucune photo prise aujourd’hui : rien à choisir pour le client.'
            : peutChoisir ? `Choisissez ${max} photos. Le bureau les relit avant de les montrer au client.`
              : 'Photos proposées pour le client. Le bureau les relit avant de les montrer.'}
        </p>)}
      {montrees.length > 0 && (
        <div className="ch-fin__photos">
          {montrees.map((p) => {
            const rang = choix.indexOf(p.id)
            const nom = libelles[p.creneau] || nomCreneau(p.creneau)
            const etat = p.etat === 'acceptee' ? 'relue' : p.etat === 'retiree' ? 'retiree' : rang >= 0 ? 'choisie' : 'libre'
            const dit = etat === 'relue' ? 'relue par le bureau, gardée pour le client'
              : etat === 'retiree' ? 'retirée par le bureau'
                : etat === 'choisie' ? `choisie ${RANGS[rang] ?? `en ${rang + 1}e`}` : 'pas choisie'
            return (
              <button key={p.id} type="button" className="ch-fin__photo" data-etat={etat}
                aria-pressed={etat === 'choisie' || etat === 'relue'}
                aria-label={`Photo${nom ? ` ${nom}` : ''}, ${dit}`}
                disabled={busy || !peutChoisir || etat === 'relue' || etat === 'retiree'}
                onClick={() => basculer(p)}>
                <ImageChantier src={p.url} loading="lazy" classeRepli="ch-fin__illisible" />
                <span className="ch-fin__photo-rond" aria-hidden="true">
                  {etat === 'choisie' ? rang + 1 : etat === 'relue' ? <Check /> : null}
                </span>
                {(nom || etat === 'retiree') && (
                  <span className="ch-fin__photo-nom" data-long={nom.length > 12 || undefined}>{etat === 'retiree' ? 'Retirée par le bureau' : <NomPhoto nom={nom} />}</span>)}
              </button>
            )
          })}
        </div>)}
      {!tout && photos.length > montrees.length && (
        <button type="button" className="ch-fin__secondaire" onClick={() => setTout(true)}>
          {photos.length - montrees.length === 1 ? 'Voir l’autre photo' : `Voir les ${photos.length - montrees.length} autres photos`}
        </button>)}
    </section>
  )
}

/* Rejeu P4-1 (défaut 2) — le mot du soir n'a pas de clé à lui dans la tournée :
   il vit dans l'historique du chantier (geste `noter`), préfixé par PREFIXE_MOT.
   On relit donc cet historique : le dernier mot écrit le jour affiché ou le
   jour du retour. `undefined` = pas encore relu, `null` = relu, aucun mot,
   `false` = relecture impossible (on ne dit alors JAMAIS « aucun mot »). */
const PREFIXE_MOT = 'Un mot pour demain : '
const jourLocal = (d) => (d ? todayLocalIso(new Date(d), fuseauMaroc(d)) : null)
function useMotLaisse(stop, date, actif) {
  const [mot, setMot] = useState(undefined)
  const { id, installation, retour_depot_le: retour } = stop
  useEffect(() => {
    if (!actif) return undefined
    let vivant = true
    const lire = installation ? installationsApi.getHistorique(installation) : installationsApi.getInterventionHistorique(id)
    Promise.resolve(lire).then((r) => {
      if (!vivant) return
      if (!Array.isArray(r?.data)) { setMot(false); return }
      const jours = [date, jourLocal(retour)]
      const mots = r.data.filter((a) => a.body?.startsWith(PREFIXE_MOT) && jours.includes(jourLocal(a.created_at)))
        .sort((x, y) => new Date(y.created_at) - new Date(x.created_at))
      setMot(mots[0]?.body.slice(PREFIXE_MOT.length) ?? null)
    }).catch(() => { if (vivant) setMot(false) })
    return () => { vivant = false }
  }, [id, installation, retour, date, actif])
  return mot
}

function EtatEnvoi() {
  const { online, pending, pendingPhotos, failed, flushing } = useFieldOutbox()
  const n = pending + pendingPhotos
  const texte = failed.length > 0 ? `${pluriel(failed.length, 'envoi')} en échec : ils restent sur le téléphone.`
    : flushing ? 'Envoi en cours…'
      : n > 0 && !online ? `${pluriel(n, 'envoi')} partiront dès qu'il y a du réseau.`
        : n > 0 ? `${pluriel(n, 'envoi')} en attente.` : online ? 'Tout est envoyé.' : 'Hors ligne : rien en attente.'
  // fin-tel — « Tout est envoyé » se lit en couleur neutre/ok, jamais en alerte.
  const etat = failed.length > 0 ? 'echec' : n > 0 || flushing ? 'attente' : 'ok'
  const Icone = etat === 'ok' ? Check : CloudUpload
  return (
    <section role="status" className="ch-fin__etat" data-etat={etat} data-echec={failed.length > 0 || undefined}>
      <Icone className="size-[22px] shrink-0" aria-hidden="true" />
      <span><strong>{texte}</strong>{n > 0 && ' Rien n’est perdu.'}</span>
    </section>
  )
}

export default function FinDeJournee({ stop, date, indiceStatut, onRetour, onTerminee, onCompleter }) {
  const [note, setNote] = useState('')
  // fin-tel — le mot parti reste lu en écho (« Votre mot pour demain : … »).
  const [motGarde, setMotGarde] = useState(null)
  const [busy, setBusy] = useState(false)
  const [refus, setRefus] = useState(null)
  const [enFile, setEnFile] = useState(false)
  const [apercu, setApercu] = useState(null)
  const [photosRetenues, setPhotosRetenues] = useState(false)
  // fix-tel S2 — la journée est terminée (ici ou déjà côté serveur) ; le
  // verrou empêche un second « retour » sur un double appui.
  const [termine, setTermine] = useState(false)
  const verrou = useRef(false)
  // lot 3 (ACHT1906, D-CHL5-15) — le lien du compte rendu reste au bureau : le
  // serveur le refuse au Technicien, l'écran ne lui propose pas un bouton mort.
  const technicien = useContext(ReactReduxContext)?.store?.getState?.()?.auth?.role_nom === 'Technicien'
  const b = stop.bilan_du_jour ?? {}
  // lot 3 (ACHT1517) — « Chantier nettoyé, photo prise » : la photo EST la preuve
  // (créneau `chantier_nettoye`). Clé absente = ligne omise ; faux = la photo se
  // prend ICI, par le geste photo existant (file hors ligne comprise).
  const photoNettoye = useRef(null)
  const [nettoyeIci, setNettoyeIci] = useState(false)
  const nettoye = b.chantier_nettoye === true || nettoyeIci
  const prendreNettoye = async (e) => {
    const fichier = e.target.files?.[0]
    e.target.value = ''
    if (!fichier) return
    setBusy(true); setRefus(null)
    try { if (await envoyerPhoto(stop.id, fichier, 'chantier_nettoye')) setNettoyeIci(true) }
    catch (err) { setRefus(`Photo du chantier nettoyé non enregistrée : ${apiErrorMessage(err, 'réessayez')}.`) }
    finally { setBusy(false) }
  }
  const ckJour = b.checklist_jour
  const duree = b.duree_sur_site_min
  const jour = date ? new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${date}T12:00:00`)) : null
  const retourLe = heure(stop.retour_depot_le)
  // C8 (rejeu) — le statut « Terminée » est un SECOND enregistrement, que le
  // serveur peut refuser (409 « Tout est chargé » non confirmé…). `onTerminee`
  // rend `{ applique: false, raison }` dans ce cas : on ne dit JAMAIS « journée
  // terminée » sur un refus ; on dit ce qui est noté (le retour), ce qui ne
  // l'est pas, et le geste qui débloque.
  const [statutRefuse, setStatutRefuse] = useState(null)
  const [prepOuverte, setPrepOuverte] = useState(false)
  // NEUF-C (rejeu 4) — jour N sur M avec N < M : la pose reprend demain. Le
  // retour au dépôt est noté, mais « Terminée » n'est PAS tenté (le serveur le
  // refuse tant que le chantier n'est pas complet : 409) ; le dernier jour (ou
  // un arrêt d'un seul jour) garde l'essai et son refus dit.
  const jc = stop.jour_chantier
  const jourIntermediaire = jc?.n > 0 && jc.n < jc.total
  const etat = etatJournee(stop)
  const nonTermineServeur = etat === 'retour' && !termine
  const enSuspens = statutRefuse != null || nonTermineServeur
  const fini = !enSuspens && (termine || (etat === 'finie' && !!retourLe))
  const motLaisse = useMotLaisse(stop, date, fini && !motGarde)
  // La dérivation du statut compare AVANT/APRÈS : l'essai repart d'un arrêt sans retour.
  const avantRetour = { ...stop, retour_depot_le: null }
  const lireIssue = (issue) => {
    if (issue && issue.applique === false) {
      setStatutRefuse(issue.raison || `le serveur ne l’a pas accepté.`)
      return
    }
    setStatutRefuse(null)
    setTermine(true)
  }

  const terminer = async () => {
    if (verrou.current) return
    verrou.current = true
    setBusy(true); setRefus(null)
    try {
      const texte = note.trim()
      if (texte) {
        const corps = `${PREFIXE_MOT}${texte}`
        try {
          await (stop.installation ? installationsApi.noter(stop.installation, corps) : installationsApi.noterIntervention(stop.id, corps))
          setMotGarde(texte)
          setNote('')
        } catch (err) {
          setRefus(`Un mot pour demain : note non enregistrée (${raisonEchec(err, 'réessayez')}). Le texte reste ici.`)
        }
      }
      const r = await withOfflineFallback(() => installationsApi.retourDepot(stop.id), FIELD_OPS.RETOUR, { intervention: stop.id })
      setEnFile(!!r?.queued)
      setTermine(true)
      // Jour intermédiaire : `onTerminee(null)` relit la journée sans dériver de statut.
      lireIssue(await Promise.resolve(onTerminee?.(jourIntermediaire ? null : stop)).catch(() => null))
    } catch (err) {
      verrou.current = false
      setRefus(`Retour au dépôt non enregistré : ${apiErrorMessage(err, 'réessayez')}.`)
    } finally { setBusy(false) }
  }

  const terminerIntervention = async () => {
    setBusy(true)
    try { lireIssue(await Promise.resolve(onTerminee?.(avantRetour)).catch(() => null)) } finally { setBusy(false) }
  }

  const envoyerCompteRendu = async () => {
    setRefus(null)
    try {
      const r = await installationsApi.getLienRapportIntervention(stop.id)
      const url = r?.data?.url ?? r?.data?.path
      if (!url) {
        setRefus('Le lien du compte rendu n’est pas disponible pour cette intervention : prévenez votre responsable.')
        return
      }
      const message = `Bonjour, voici le compte rendu de notre intervention : ${url}`
      // ACRM50 : le lien WhatsApp vient du serveur, qui refuse (409) un client opposé.
      setApercu({ message, url, wa_url: r?.data?.wa_url ?? '' })
    } catch (err) {
      setRefus(err?.response?.status === 409
        ? apiErrorMessage(err, 'Ce client a demandé à ne plus être contacté.')
        : err?.response?.status === 403
        ? 'Vous n’avez pas le droit d’envoyer ce compte rendu au client : demandez à votre responsable.'
        : `Compte rendu : lien non disponible (${raisonEchec(err, 'réessayez')}).`)
    }
  }

  return (
    <div className="chantiers-v2 ch-fin">
      <header className="ch-fin__entete">
        <button type="button" className="ch-fin__retour" aria-label="Retour à Ma journée" onClick={onRetour}>
          <ChevronLeft className="size-[22px]" aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="ch-fin__titre">Fin de journée</h1>
          {/* lot 3 (ACHT1408 écart 2) — « Usine Atlas Plast · jour 3 sur 4 » : le rang
              servi (`jour_chantier`), le même que dans le pied ; omis s'il est nul. */}
          <span className="ch-fin__sous">
            {[stop.client_nom || stop.installation_reference || '—',
              jc?.n > 0 && jc.total > 0 ? `jour ${jc.n} sur ${jc.total}` : null].filter(Boolean).join(' · ')}
          </span>
        </div>
        {jour && <span className="ch-fin__jour">{jour}</span>}
      </header>

      <main className="ch-fin__corps">
        <section aria-label="Aujourd'hui" className="ch-fin__carte">
          <div className="ch-fin__tete">
            <h2 className="ch-fin__h2">Aujourd'hui</h2>
            <span className="ch-fin__note">rempli par l'appli</span>
          </div>
          <div className="ch-fin__chiffres">
            <Chiffre valeur={b.panneaux_poses} libelle="panneaux posés" />
            <Chiffre valeur={b.photos} libelle="photos" />
            {duree != null && (
              <div className="ch-fin__chiffre">
                <span className="ch-fin__nombre"><span>{Math.floor(duree / 60)}</span><span className="ch-fin__h"> h </span><span>{String(duree % 60).padStart(2, '0')}</span></span>
                <span className="ch-fin__libelle">sur site</span>
              </div>)}
          </div>
          <ul className="ch-fin__lignes">
            {/* Rejeu 5 — un seul compte « N sur M » fait foi, celui du chantier
                (le même que Ma journée et Aujourd'hui) ; les coches du jour se
                disent à part, sans total. */}
            <Ligne fait={ckJour != null && ckJour.faits > 0}>
              Check-list : <strong>{stop.checklist ? `${stop.checklist.faits} sur ${stop.checklist.total}` : A_RENSEIGNER}</strong>
              {ckJour ? ` · ${ckJour.faits} cochés aujourd'hui` : ''}
            </Ligne>
            {/* ACHT1408 C (TelPhotos) — le total relevé est un constat : coché dès
                que le relevé ET le total sont servis ; tiret sinon. « posés » de
                la maquette omis : aucun compte de panneaux posés n'est servi.
                lot 3 (écart 5) — le relevé du jour se dit sur la MÊME ligne (la
                maquette n'a pas de ligne « relevés aujourd'hui » à part). */}
            {/* Rejeu P4-1 (défaut 12) — « 0 sur 17 » n'est pas un relevé fait : tiret, pas de coche. */}
            <Ligne fait={b.series_total > 0 && stop.series?.total != null}
              vide={b.series_total > 0 ? 'total à renseigner' : 'aucun numéro relevé'}>
              {stop.series?.total != null
                ? <>Au total : <strong>{b.series_total ?? A_RENSEIGNER}</strong> sur <strong>{stop.series.total}</strong> numéros relevés</>
                : <><strong>{b.series_total ?? A_RENSEIGNER}</strong> numéros relevés · total <strong>{A_RENSEIGNER}</strong></>}
              {/* Le relevé du jour ne se tait que s'il répète « panneaux posés » : un onduleur relevé en plus reste dit. */}
              {b.series_jour != null && b.series_jour !== b.panneaux_poses && <> · <strong>{b.series_jour}</strong> aujourd'hui</>}
            </Ligne>
            {b.chantier_nettoye != null && (
              <Ligne fait={nettoye}>
                {nettoye ? 'Chantier nettoyé, photo prise' : (
                  <span className="ch-fin__nettoye">
                    Chantier nettoyé :{' '}
                    <button type="button" className="ch-fin__photo-nettoye" disabled={busy}
                      onClick={() => photoNettoye.current?.click()}>
                      <Camera className="size-4" aria-hidden="true" /> prendre la photo
                    </button>
                    <input ref={photoNettoye} type="file" accept="image/*" capture="environment" hidden
                      aria-label="Photo du chantier nettoyé" onChange={prendreNettoye} />
                  </span>)}
              </Ligne>)}
          </ul>
        </section>

        <PourLeClient interventionId={stop.id} onRetenues={setPhotosRetenues} />

        <section aria-label="Un mot pour demain" className="ch-fin__carte ch-fin__mot">
          <h2 className="ch-fin__h2">Un mot pour demain</h2>
          {motGarde ? (
            <p className="ch-fin__echo">Votre mot pour demain&nbsp;: «&nbsp;{motGarde}&nbsp;»</p>
          ) : fini && !refus ? (
            /* Rejeu 5 — journée terminée : plus de champ qui n'envoie rien ; le mot relu, ou son absence PROUVÉE. */
            <p className="ch-fin__echo">
              {motLaisse ? <>Mot laissé pour demain&nbsp;: «&nbsp;{motLaisse}&nbsp;»</>
                : motLaisse === null ? 'Aucun mot laissé pour demain.'
                  : motLaisse === false ? 'Le mot pour demain n’a pas pu être relu. Il reste dans l’historique du chantier.'
                    : 'Lecture du mot…'}
            </p>
          ) : (
            <div className="ch-fin__saisie">
              <textarea aria-label="Note pour l'équipe de demain" rows={2} value={note}
                placeholder="Ce qui reste à faire, ce qu'il faut prévoir…" onChange={(e) => setNote(e.target.value)} />
              {/* fin-tel — « Dicter » a un libellé visible sous le micro. Le micro se
                  masque seul sans dictée ; le libellé le suit en CSS (:has), sans
                  dupliquer la détection (surface TERRAIN, cf. EZ15). */}
              <span className="ch-fin__dictee">
                <MicDicteeButton className="ch-fin__dicter" onTexte={(t) => setNote((n) => (n ? `${n} ${t}` : t))} />
                <span className="ch-fin__dictee-libelle" aria-hidden="true">Dicter</span>
              </span>
            </div>)}
        </section>

        {refus && <p role="alert" className="ch-fin__refus">{refus}</p>}
        {enSuspens && (
          <section aria-label="Intervention non terminée" className="ch-fin__carte">
            <p role="alert" className="ch-fin__refus">
              {`Retour au dépôt noté${retourLe ? ` à ${retourLe}` : ''}. L’intervention n’est pas passée à « Terminée » : `}
              {statutRefuse ?? `elle est encore « ${interventionStatusLabel(stop.statut)} ».`}
            </p>
            {stop.statut === 'a_preparer' && (
              <button type="button" className="ch-fin__secondaire" aria-expanded={prepOuverte}
                onClick={() => setPrepOuverte((o) => !o)}>
                {prepOuverte ? 'Fermer la liste de préparation' : 'Ouvrir la liste de préparation'}
              </button>)}
            {prepOuverte && <PreparationPanel intervention={stop} versDemandeAchat={false} />}
            {/* NEUF-C — le chemin pour compléter (photos, check-list, séries). */}
            {onCompleter && stop.statut !== 'a_preparer' && (
              <button type="button" className="ch-fin__secondaire" onClick={() => onCompleter(stop)}>
                Compléter sur « Sur le toit »
              </button>)}
          </section>)}
        {/* fix-tel S2 — écran plein : le statut non appliqué automatiquement
            (EZ6, no-op silencieux) reste dit ici, jamais en toast rouge. C8 : pas
            deux fois quand le refus est déjà dit ci-dessus. */}
        {indiceStatut && !enSuspens && <p role="status" className="ch-fin__indice">{indiceStatut}</p>}
        <EtatEnvoi />
      </main>

      <footer className="ch-fin__pied">
        {enSuspens ? (
          <button type="button" className="ch-fin__or" disabled={busy} onClick={terminerIntervention}>
            Terminer l’intervention
          </button>
        ) : (
          <button type="button" className="ch-fin__or" disabled={busy || fini} onClick={terminer}>
            <Check className="size-5" aria-hidden="true" /> {fini ? 'Journée terminée' : 'Terminer la journée'}
          </button>)}
        {/* fix-tel S2 — confirmation visible après l'appui (envoyée ou en file). */}
        {enSuspens ? (
          <p className="ch-fin__aide">Le retour est gardé ; le statut part quand le serveur l’accepte.</p>
        ) : termine ? (
          <p role="status" className="ch-fin__confirme" data-en-file={enFile || undefined}>
            {/* fin-tel — un constat, pas un bouton : icône + texte, sans cadre. */}
            {enFile ? <CloudUpload className="size-5 shrink-0" aria-hidden="true" />
              : <Check className="size-5 shrink-0" aria-hidden="true" />}
            {(enFile ? 'Journée terminée, en attente d’envoi : elle part dès qu’il y a du réseau.'
              : 'Journée terminée, envoyée.') + (jourIntermediaire ? ' L’intervention reste ouverte.' : '')}
          </p>
        ) : (
          /* Une seule phrase sous le bouton or. Rien ne part seul au client. */
          <p className="ch-fin__aide">
            {retourLe ? `Retour au dépôt enregistré à ${retourLe}.`
              : photosRetenues ? 'Le client verra les photos relues par le bureau.'
                : 'Enregistre votre retour au dépôt et le mot pour demain.'}
          </p>)}
        {/* Action SECONDAIRE, une fois la journée terminée (2 gestes : lien + WhatsApp). */}
        {(fini || enSuspens) && !technicien && (
          <button type="button" className="ch-fin__secondaire" onClick={envoyerCompteRendu}>
            <FileText className="size-5" aria-hidden="true" /> Envoyer le compte rendu au client
          </button>)}
      </footer>

      <ApercuWhatsAppDialog apercu={apercu} titre="Envoyer le compte rendu"
        description={waHref(stop.contact_site_telephone) ? 'Au contact sur site, par WhatsApp. Rien ne part sans vous.' : 'Choisissez le contact dans WhatsApp. Rien ne part sans vous.'}
        onFermer={() => setApercu(null)}
        onOuvrir={() => { window.open(apercu.wa_url, '_blank', 'noopener'); setApercu(null) }} />
    </div>
  )
}
