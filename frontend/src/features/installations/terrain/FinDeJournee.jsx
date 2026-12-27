import { useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { nomCreneau } from '../nomsCreneaux'
import { ReactReduxContext } from 'react-redux'
import { Camera, Check, ChevronLeft, CloudUpload, FileText, Minus, TriangleAlert } from 'lucide-react'
import installationsApi from '../../../api/installationsApi'
import ApercuWhatsAppDialog from '../../../components/ApercuWhatsAppDialog'
import MicDicteeButton from '../../../components/MicDicteeButton'
import { fuseauMaroc, heureMaroc, todayLocalIso } from '../../../lib/dateLocale'
import {
  withOfflineFallback, FIELD_OPS, BINARY_OPS, filerChoixPhotos, oublierChoixPhotos, filerMot, laisserMot,
} from '../offline/fieldOutbox'
import { useFieldOutbox } from '../offline/useFieldOutbox'
import { suivreEnvoi } from '../offline/envoisEnCours'
import { readCache } from '../../offlinesync/readCache'
import { copieDeTournee, surTourneeTardive } from '../../offlinesync/lectureRapide'
import { lireAvecCopie, lirePhotos, lirePhotosClient } from './copieTerrain'
import { useSecuriteDuJour } from './photoSecurite'
import AvisPhotoSecurite from './AvisPhotoSecurite'
import { ImageChantier, PreparationPanel, envoyerPhoto } from '../InterventionFieldExecution'
import { interventionStatusLabel } from '../statuses'
import { ecritureOuverte } from '../ecritures'
import { etatJournee, journeeTermineeIci, noterJourneeTerminee, motEnvoyeId } from './etatJournee'
import { arretAvecSaisies, useSaisiesEnAttente } from './saisiesEnAttente'
import { makeOpId } from '../../../lib/offlineOutbox'
import { useConfirm } from '../../../providers/confirm-context'
import { phraseDuRefus, raisonEchec } from './raisonEchec'
import BoutonAide from './BoutonAide'
import useAideTerrain from './useAideTerrain'
import { useEnLigne } from '../../taches/lib/enLigne'
import { estTechnicienDe } from '../../../hooks/estDirecteurDe'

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
// Une phrase du serveur finit déjà par un point.
const sansPoint = (texte) => String(texte).replace(/[.\s]+$/, '')
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`
// Copies gardées sur le téléphone ; stockage refusé = on continue sans.
const lireGarde = (cle) => {
  try { return JSON.parse(localStorage.getItem(cle) ?? 'null') } catch { return null }
}
const garder = (cle, valeur) => {
  try {
    if (valeur == null) localStorage.removeItem(cle)
    else localStorage.setItem(cle, JSON.stringify(valeur))
  } catch { console.warn('FinDeJournee : stockage indisponible') }
}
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

// La photo EST la preuve ; comme toute photo du chantier, elle attend la sécurité signée.
function LigneNettoye({ fait, busy, securite, onPhoto }) {
  const champ = useRef(null)
  return (
    <Ligne fait={fait}>
      {fait ? 'Chantier nettoyé, photo prise' : (<>
        <span className="ch-fin__nettoye">
          Chantier nettoyé :{' '}
          <button type="button" className="ch-fin__photo-nettoye" disabled={busy || securite.ferme}
            onClick={() => champ.current?.click()}>
            <Camera className="size-4" aria-hidden="true" /> prendre la photo
          </button>
          <input ref={champ} type="file" accept="image/*" capture="environment" hidden
            aria-label="Photo du chantier nettoyé" onChange={onPhoto} />
        </span>
        <AvisPhotoSecurite photo={securite} />
      </>)}
    </Ligne>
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

// Nom court, sans coupe dans une case de 103 px : un ou deux mots porteurs. Un premier mot de 4 lettres ou moins
// (« Vue d'… », « Pose des … ») laisse la place au suivant ; le nom complet reste dans l'aria-label.
const MOTS_VIDES = /^(de|des|du|d|la|le|les|l|et|en|à|au|aux|par)$/i
const nomCourt = (texte, place) => {
  const mots = texte.replace(/\([^)]*\)/g, ' ').split(/[\s'’]+/).filter((m) => /\p{L}/u.test(m) && !MOTS_VIDES.test(m))
  if (mots.length === 0) return texte
  const i = mots[0].length <= 4 && mots.length > 1 ? 1 : 0
  const deux = `${mots[i]} ${mots[i + 1] ?? ''}`.trim()
  const nom = deux.length <= place ? deux : mots[i]
  return nom[0].toUpperCase() + nom.slice(1)
}
// « avant » / « après » (ce qui distingue deux photos) reste entier à côté d'un seul mot.
function NomPhoto({ nom }) {
  const [, debut, moment, suite] = /^(.*?)\s*\(?\b(avant|après)\b\)?\s*(.*)$/i.exec(nom) ?? []
  if (!moment) return <span>{nomCourt(nom, 11)}</span>
  const reste = debut || suite
  return <>{reste && <span>{nomCourt(reste, 0)}</span>}<span className="ch-fin__moment">{moment}</span></>
}

function PourLeClient({ interventionId, choixGarde, photosEnFile, onRetenues }) {
  const [donnees, setDonnees] = useState(null)
  const [echec, setEchec] = useState(null)
  const [lu, setLu] = useState(false)
  // Le choix fait sur cet écran ; il prime sur celui en file, qui prime sur celui du serveur.
  const [geste, setGeste] = useState(null)
  const [busy, setBusy] = useState(false)
  const [refus, setRefus] = useState(null)
  const [tout, setTout] = useState(false)
  // Libellés des créneaux tels que le serveur les écrit (« Câblage ») ; à
  // défaut, la clé du créneau en clair.
  const [libelles, setLibelles] = useState({})
  // Le serveur ne garde pas l'ordre du choix : il reste sur le téléphone et ne
  // s'applique qu'aux photos encore choisies.
  const cleOrdre = `taqinor.fin-ordre-photos.${interventionId}`
  const vivant = useRef(true)
  const gestes = useRef(0)
  // Sans réseau : la dernière copie gardée sur le téléphone.
  const relire = useCallback(() => {
    const avant = gestes.current
    const poser = ({ data, copieDu }) => {
      if (!vivant.current || !data?.photos) return
      setDonnees(data)
      setEchec(null)
      // Seule une réponse du serveur, sans geste depuis, remplace le choix fait ici.
      if (!copieDu && avant === gestes.current) setGeste(null)
    }
    lirePhotosClient(interventionId, (data) => poser({ data, copieDu: null })).then(poser).catch((err) => {
      if (!vivant.current) return
      if ([401, 403, 404].includes(err?.response?.status)) { setDonnees(null); setEchec(null) } else setEchec(err)
    }).finally(() => { if (vivant.current) setLu(true) })
    const nommer = (data) => {
      const creneaux = Object.values(data?.groupes ?? {}).flat()
      if (vivant.current) setLibelles(Object.fromEntries(creneaux.map((c) => [c.cle, c.libelle])))
    }
    lirePhotos(interventionId, nommer).then(({ data }) => nommer(data)).catch(() => {})
  }, [interventionId])
  useEffect(() => {
    vivant.current = true
    relire()
    window.addEventListener('online', relire)
    return () => { vivant.current = false; window.removeEventListener('online', relire) }
  }, [relire])
  // Le choix gardé a quitté la file (parti, ou refusé) : le serveur refait foi.
  const attend = !!choixGarde
  const attendait = useRef(false)
  useEffect(() => {
    if (attendait.current && !attend) relire()
    attendait.current = attend
  }, [attend, relire])
  // Une photo sortie de la file est arrivée au serveur : la liste se relit (C10).
  const avantEnFile = useRef(0)
  useEffect(() => {
    if (photosEnFile < avantEnFile.current) relire()
    avantEnFile.current = photosEnFile
  }, [photosEnFile, relire])
  // Le pied ne parle du client que sur un choix que le serveur connaît.
  const retenu = donnees?.photos.filter((p) => p.etat === 'choisie' || p.etat === 'acceptee').length ?? 0
  useEffect(() => { onRetenues(retenu) }, [retenu, onRetenues])
  // Sa place est tenue pendant la lecture : « Un mot pour demain » ne descend pas sous le doigt.
  if (!donnees && !lu) return <div className="ch-fin__carte ch-fin__client ch-fin__attente" aria-hidden="true" />
  if (!donnees) {
    // Ni réponse ni copie : la carte reste et le dit.
    return echec && (
      <section aria-label="Photos pour le client" className="ch-fin__carte ch-fin__client">
        <div className="ch-fin__tete"><h2 className="ch-fin__h2">Pour le client</h2></div>
        <p className="ch-fin__consigne">
          {`Photos non chargées : ${sansPoint(raisonEchec(echec, 'réessayez'))}. Elles reviendront avec le réseau.`}
        </p>
      </section>
    )
  }
  const { photos, peut_choisir: peutChoisir } = donnees
  const max = donnees.max ?? 3
  const relues = photos.filter((p) => p.etat === 'acceptee').length
  const garde = lireGarde(cleOrdre)
  const ordre = Array.isArray(garde) ? garde : []
  const rangDe = (id) => (ordre.includes(id) ? ordre.indexOf(id) : ordre.length)
  const duServeur = photos.filter((p) => p.etat === 'choisie').map((p) => p.id).sort((x, y) => rangDe(x) - rangDe(y))
  const choix = (geste ?? choixGarde ?? duServeur)
    .filter((i) => photos.some((p) => p.id === i && p.etat !== 'acceptee' && p.etat !== 'retiree'))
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
    gestes.current += 1
    setGeste(apres); setBusy(true)
    const retenir = () => { garder(cleOrdre, apres); setRefus(null) }
    const revenir = (raison) => { setGeste(avant); setRefus(`Choix non enregistré : ${raison}`) }
    try {
      const r = await suivreEnvoi(() => installationsApi.choisirPhotosClient(interventionId, apres))
      if (r?.data?.photos) {
        setDonnees(r.data)
        Promise.resolve(readCache.put('photos-client', interventionId, r.data)).catch(() => undefined)
      }
      retenir()
      // Un choix plus ancien ne doit pas repartir par-dessus celui-ci.
      await Promise.resolve(oublierChoixPhotos(interventionId)).catch(() => undefined)
    } catch (err) {
      if (err?.response) revenir(raisonEchec(err, 'réessayez'))
      else {
        // Sans réponse : le choix est gardé, il partira avec le réseau.
        try { await filerChoixPhotos(interventionId, apres); retenir() }
        catch (plein) { revenir(plein?.message || 'réessayez') }
      }
    } finally { setBusy(false) }
  }

  // Les photos retenues restent toujours visibles ; les autres se déplient.
  const enTete = photos.filter((p) => choix.includes(p.id) || p.etat === 'acceptee')
  const reste = photos.filter((p) => !enTete.includes(p))
  // Repliées, la dernière case de la grille déplie le reste : aucune rangée de plus.
  const montrees = tout || photos.length <= VISIBLES ? photos
    : photos.filter((p) => enTete.includes(p) || reste.indexOf(p) < Math.max(0, VISIBLES - 1 - enTete.length))
  const repliees = photos.length - montrees.length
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
            : peutChoisir ? `Choisissez ${max} photos. Le bureau les relit avant l’envoi.`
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
                  <span className="ch-fin__photo-nom"><NomPhoto nom={etat === 'retiree' ? 'Retirée par le bureau' : nom} /></span>)}
              </button>
            )
          })}
          {repliees > 0 && (
            <button type="button" className="ch-fin__autres" aria-label={`Voir les ${repliees} autres photos`}
              onClick={() => setTout(true)}>
              Voir les {repliees} autres
            </button>)}
        </div>)}
    </section>
  )
}

/* Rejeu P4-1 (défaut 2) — le mot du soir n'a pas de clé à lui dans la tournée :
   il vit dans l'historique du chantier (geste `noter`), préfixé par PREFIXE_MOT.
   On relit donc cet historique : le dernier mot écrit le jour affiché ou le
   jour du retour. `undefined` = pas encore relu, `null` = relu, aucun mot,
   `false` = relecture impossible (on ne dit alors JAMAIS « aucun mot »).
   Tour 6 — le serveur masque un montant pour le technicien, parfois avec toute la ligne, préfixe compris : le mot
   envoyé d'ici se reconnaît alors à son identifiant, jamais le mot précédent à sa place (`MASQUE`). */
const PREFIXE_MOT = 'Un mot pour demain : '
const MENTION_MONTANT = '[montant réservé au bureau]'
const MASQUE = Symbol('mot masqué')
const jourLocal = (d) => (d ? todayLocalIso(new Date(d), fuseauMaroc(d)) : null)
const estUnMot = (a) => a.body?.startsWith(PREFIXE_MOT) || a.body?.trim() === MENTION_MONTANT
const cleCopieMot = ({ id, installation }) => (installation ? `chantier-${installation}` : id)
function useMotLaisse(stop, date, actif) {
  const [mot, setMot] = useState(undefined)
  const { id, installation, retour_depot_le: retour } = stop
  useEffect(() => {
    if (!actif) return undefined
    let vivant = true
    const appel = async () => {
      const r = await (installation ? installationsApi.getHistoriqueMuet(installation) : installationsApi.getInterventionHistoriqueMuet(id))
      // Seules les lignes utiles au mot sont gardées sur le téléphone.
      return { data: Array.isArray(r?.data) ? r.data.filter(estUnMot) : null }
    }
    const poser = ({ data, copieDu }) => {
      if (!vivant) return
      if (!Array.isArray(data)) { setMot(false); return }
      const jours = [date, jourLocal(retour)]
      const envoye = motEnvoyeId(id)
      const [dernier] = data.filter((a) => jours.includes(jourLocal(a.created_at)))
        .sort((x, y) => new Date(y.created_at) - new Date(x.created_at))
      // Une copie sans mot ne prouve pas qu'il n'y en a pas : il a pu être écrit après elle.
      if (!dernier) setMot((m) => (copieDu ? m || false : null))
      else if (dernier.body.startsWith(PREFIXE_MOT)) setMot(dernier.body.slice(PREFIXE_MOT.length))
      // Une ligne masquée qui n'est pas le mot envoyé d'ici peut être une autre note : on n'affirme rien.
      else setMot(String(dernier.id) === envoye ? MASQUE : false)
    }
    // T12-FIN-1 — réseau muet ou coupé : le mot déjà relu sur ce téléphone reste lisible, la réponse le remplace.
    const lire = () => lireAvecCopie('mot-demain', cleCopieMot({ id, installation }), appel, (data) => poser({ data, copieDu: null }))
      .then(poser).catch(() => { if (vivant) setMot((m) => m || false) })
    lire()
    // Réseau revenu : le mot est relu sans recharger l'écran.
    window.addEventListener('online', lire)
    return () => { vivant = false; window.removeEventListener('online', lire) }
  }, [id, installation, retour, date, actif])
  return mot
}

function EtatEnvoi({ choixEnFile, motNonParti, finie }) {
  const { online, pending, pendingPhotos, failed, flushing, enCours = 0 } = useFieldOutbox()
  const n = pending + pendingPhotos
  const enVol = flushing || enCours > 0
  // Seul le choix attend : les photos, elles, sont déjà au bureau.
  const choixSeul = choixEnFile != null && pending === 1 && pendingPhotos === 0
  const envois = pluriel(n, pending === 0 ? 'photo' : 'envoi') // que des photos : elles se disent
  const enFile = choixSeul ? `Votre choix de ${choixEnFile > 0 ? pluriel(choixEnFile, 'photo') : 'photos'}` : envois
  const duMot = finie ? 'Le mot pour demain n’est pas encore envoyé.'
    : 'Le mot pour demain partira avec « Terminer la journée ».'
  const texte = failed.length > 0 ? `${pluriel(failed.length, 'envoi')} en échec : ${failed.length > 1 ? 'ils restent' : 'il reste'} sur le téléphone.`
    : enVol ? 'Envoi en cours…'
      : n > 0 && !online ? `${enFile} ${n > 1 ? 'partiront' : 'partira'} dès qu'il y a du réseau.`
        : n > 0 ? `${envois} en attente.`
          : motNonParti ? duMot : online ? 'Tout est envoyé.' : 'Hors ligne : rien en attente.'
  // fin-tel — « Tout est envoyé » se lit en couleur neutre/ok, jamais en alerte.
  const etat = failed.length > 0 ? 'echec' : n > 0 || enVol || motNonParti ? 'attente' : 'ok'
  const Icone = etat === 'ok' ? Check : CloudUpload
  return (
    <section role="status" className="ch-fin__etat" data-etat={etat} data-echec={failed.length > 0 || undefined}>
      <Icone className="size-[22px] shrink-0" aria-hidden="true" />
      <span><strong>{texte}</strong>{n > 0 && ' Rien n’est perdu.'}</span>
    </section>
  )
}

// Le mot s'écrit au fil du chantier ; sans chantier, au fil de l'intervention.
const motPossible = (stop) => ecritureOuverte(stop, stop.installation ? 'chantier_noter' : 'noter')

function SaisieMot({ note, setNote }) {
  return (
    <div className="ch-fin__saisie">
      <textarea aria-label="Note pour l'équipe de demain" rows={2} value={note}
        placeholder="Ce qui reste à faire, ce qu'il faut prévoir…" onChange={(e) => setNote(e.target.value)} />
      {/* fin-tel — « Dicter » a un libellé visible sous le micro. Le micro se
          masque seul sans dictée ; le libellé le suit en CSS (:has), sans
          dupliquer la détection (surface TERRAIN, cf. EZ15). */}
      <span className="ch-fin__dictee">
        <MicDicteeButton className="ch-fin__dicter" onTexte={(t) => setNote((n) => (n ? `${n} ${t}` : t))} />
        {/* La feuille montre « Arrêter » tant que le bouton est enfoncé. */}
        <span className="ch-fin__dictee-libelle" data-ecoute="non" aria-hidden="true">Dicter</span>
        <span className="ch-fin__dictee-libelle" data-ecoute="oui" aria-hidden="true">Arrêter</span>
      </span>
    </div>
  )
}

/* Rejeu 5 — journée terminée : plus de champ qui n'envoie rien ; le mot relu, ou son absence PROUVÉE. */
function MotLu({ motConnu, motLaisse }) {
  return (
    <p className="ch-fin__echo">
      {motConnu === MASQUE ? 'Votre mot est enregistré. Il contient un montant réservé au bureau, qui le lit en entier.'
        : motConnu ? <>Mot laissé pour demain&nbsp;: «&nbsp;{motConnu}&nbsp;»</>
        : motLaisse === null ? 'Aucun mot laissé pour demain.'
          : motLaisse === false ? 'Le mot pour demain n’a pas pu être relu. Il reste dans l’historique du chantier.'
            : 'Lecture du mot…'}
    </p>
  )
}

/* Écriture refusée à ce compte (`ouvert` faux) : ni champ ni envoi ; un mot déjà laissé reste lu, sinon rien. */
function CarteMot({
  refCarte, ouvert, note, setNote, busy, lecture, motGarde, motConnu, motLaisse, motEnFile, refusMot, aEnvoyer, onEnvoyer,
}) {
  if (!ouvert && !motGarde && !motConnu) return null
  return (
    <section ref={refCarte} aria-label="Un mot pour demain" className="ch-fin__carte ch-fin__mot">
      <h2 className="ch-fin__h2">Un mot pour demain</h2>
      {motGarde && !note ? (
        <p className="ch-fin__echo">Votre mot pour demain&nbsp;: «&nbsp;{motGarde}&nbsp;»</p>
      ) : lecture || !ouvert ? <MotLu motConnu={motConnu} motLaisse={motLaisse} />
        : <SaisieMot note={note} setNote={setNote} />}
      {motEnFile && (
        <p className="ch-fin__note">{motEnFile.serverError ? `Mot refusé par le serveur (${sansPoint(motEnFile.serverError)}). Il reste sur le téléphone.`
          : 'Gardé sur le téléphone, envoyé au retour du réseau.'}</p>)}
      {ouvert && refusMot && <p role="alert" className="ch-fin__refus">{refusMot}</p>}
      {aEnvoyer && (
        <>
          <p className="ch-fin__note">Mot gardé sur ce téléphone, pas encore envoyé : il ne part pas tout seul.</p>
          <button type="button" className="ch-fin__secondaire" disabled={busy} onClick={onEnvoyer}>
            Envoyer le mot
          </button>
        </>)}
    </section>
  )
}

/* FID6-10 — la phrase de la maquette sous le bouton or, avec « verra » : rien n'est envoyé au client (D-CHL5-4).
   « retour demain » : le serveur dit que ce chantier est aussi celui de demain. L'heure d'arrivée du lendemain
   n'est pas servie : elle n'est pas écrite. */
function ceQueVerraLeClient(stop, photos, demain) {
  const { n, total } = stop.jour_chantier ?? {}
  const revient = stop.installation != null && n < total
    && [demain?.installation, ...(demain?.installations ?? [])].includes(stop.installation)
  return `Le client verra : étape, ${photos} photo${photos > 1 ? 's relues' : ' relue'} par le bureau${revient ? ', retour demain' : ''}.`
}

// Le geste qui clôt la journée ; absent quand le serveur le refusera à ce compte.
function GesteFin({ stop, enSuspens, fini, busy, aSigner, onRetour, onStatut }) {
  const enLigne = useEnLigne()
  if (enSuspens) {
    // Changer le statut n'a pas de file d'attente : dit avant le geste.
    return ecritureOuverte(stop, 'statut') && (<>
      {!enLigne && <p role="status" className="ch-fin__indice">Terminer l’intervention demande du réseau.</p>}
      <button type="button" className="ch-fin__or" data-aide="geste-cloturer-chantier" disabled={busy || !enLigne} onClick={onStatut}>
        Terminer l’intervention
      </button>
    </>)
  }
  return (fini || ecritureOuverte(stop, 'retour')) && (
    // B4-01 — le repère de la signature reste ici tant que le client a signé, ou ne peut pas l'être.
    <button type="button" className="ch-fin__or" data-aide={aSigner ? undefined : 'geste-signer-fin-journee'}
      disabled={busy || fini} onClick={onRetour}>
      <Check className="size-5" aria-hidden="true" /> {fini ? 'Journée terminée' : 'Terminer la journée'}
    </button>)
}

/* Le serveur dit si le client accepte d'être contacté : opposé, on dit le motif servi, sans geste d'envoi. */
function CompteRenduClient({ stop, onEnvoyer }) {
  const motif = stop.contact_site?.motif
  if (motif) return <p className="ch-fin__aide">Pas d’envoi au client. {sansPoint(motif)}.</p>
  return (
    <button type="button" className="ch-fin__secondaire" onClick={onEnvoyer}>
      <FileText className="size-5" aria-hidden="true" /> Envoyer le compte rendu au client
    </button>
  )
}

/* Le destinataire est choisi par le serveur ; sans numéro utilisable, il dit pourquoi et le lien reste à copier. */
const versQui = (apercu) => (apercu?.wa_url ? 'Au client, par WhatsApp. Rien ne part sans vous.'
  : `${sansPoint(apercu?.motif || 'Pas de lien WhatsApp pour ce client')}. Copiez le lien pour le lui transmettre.`)

export default function FinDeJournee({ stop, date, indiceStatut, onRetour, onTerminee, onCompleter, onSigner, arretsDuJour, demain }) {
  // Brouillon par arrêt et par jour : Retour ou rechargement ne le perd pas.
  const cleMot = `taqinor.fin-mot.${stop.id}`
  const aide = useAideTerrain()
  const jourMot = date ?? todayLocalIso()
  const [saisie, setNote] = useState(() => {
    const b = lireGarde(cleMot)
    return b?.jour === jourMot && typeof b.texte === 'string' ? b.texte : ''
  })
  // Écriture refusée : un ancien brouillon ne part pas et n'est pas annoncé ; il reste sur le téléphone.
  const motOuvert = motPossible(stop)
  const note = motOuvert ? saisie : ''
  // Le dernier essai d'envoi { texte, cle } est gardé avec le brouillon : l'écran rouvert réessaie avec la même clé.
  const essaiMot = useRef(lireGarde(cleMot)?.essai ?? null)
  const garderBrouillon = useCallback((texte) => garder(cleMot,
    texte.trim() ? { jour: jourMot, texte, essai: essaiMot.current } : null), [cleMot, jourMot])
  useEffect(() => { if (motOuvert) garderBrouillon(note) }, [garderBrouillon, motOuvert, note])
  // fin-tel — le mot parti reste lu en écho (« Votre mot pour demain : … »).
  const [motGarde, setMotGarde] = useState(null)
  const [busy, setBusy] = useState(false)
  const confirmer = useConfirm()
  const [refus, setRefus] = useState(null)
  // Tour 6 — le refus du mot se lit DANS sa carte : au bas de l'écran, il la couvrait.
  const [refusMot, setRefusMot] = useState(null)
  const [enFile, setEnFile] = useState(false)
  const [apercu, setApercu] = useState(null)
  const [photosRetenues, setPhotosRetenues] = useState(0)
  // fix-tel S2 — la journée est terminée (ici ou déjà côté serveur) ; le
  // verrou empêche un second « retour » sur un double appui.
  const [termine, setTermine] = useState(false)
  const verrou = useRef(false)
  // lot 3 (ACHT1906, D-CHL5-15) — le lien du compte rendu reste au bureau : le
  // serveur le refuse au Technicien, l'écran ne lui propose pas un bouton mort.
  const technicien = estTechnicienDe(useContext(ReactReduxContext)?.store?.getState?.()?.auth)
  // Saisies gardées comprises ; la file qui diminue fait relire la journée.
  const relire = useRef(onTerminee)
  useEffect(() => { relire.current = onTerminee }, [onTerminee])
  const rafraichir = useCallback(() => { Promise.resolve(relire.current?.(null)).catch(() => null) }, [])
  const saisies = useSaisiesEnAttente(rafraichir)
  // Tour 9 — réseau muet ou coupé : la journée vient de la copie, avec son heure ; la réponse tardive la remplace.
  useEffect(() => surTourneeTardive(rafraichir), [rafraichir])
  const copieDu = useSyncExternalStore(copieDeTournee.suivre, copieDeTournee.lire)
  const vu = arretAvecSaisies(stop, saisies)
  const choixGarde = saisies.photos.filter((o) => o.op_type === BINARY_OPS.CHOIX_PHOTOS_CLIENT && !o.serverError
    && String(o.meta?.intervention) === String(stop.id)).at(-1)?.meta.photos ?? null
  // Le mot parti sans réseau attend dans la même file ; il n'est dit « envoyé » qu'une fois sorti.
  const motsGardes = saisies.photos.filter((o) => o.op_type === BINARY_OPS.MOT_POUR_DEMAIN
    && String(o.meta?.intervention) === String(stop.id))
  const motEnFile = motsGardes.at(-1)
  const photosEnFile = saisies.photos.filter((o) => o.op_type === BINARY_OPS.PHOTO_INTERVENTION && !o.serverError
    && String(o.meta?.intervention) === String(stop.id)).length
  const b = vu.bilan_du_jour ?? {}
  // lot 3 (ACHT1517) — « Chantier nettoyé, photo prise » : la photo EST la preuve
  // (créneau `chantier_nettoye`). Clé absente = ligne omise ; faux = la photo se
  // prend ICI, par le geste photo existant (file hors ligne comprise).
  const { securite, alerte } = useSecuriteDuJour(stop, arretsDuJour)
  const [nettoyeIci, setNettoyeIci] = useState(false)
  const nettoyeEnFile = saisies.photos.filter((o) => String(o.meta?.intervention) === String(stop.id)
    && o.meta?.slot === 'chantier_nettoye')
  // Une photo refusée à l'envoi n'est pas une preuve.
  const nettoye = b.chantier_nettoye === true || nettoyeEnFile.some((o) => !o.serverError)
    || (nettoyeIci && !nettoyeEnFile.some((o) => o.serverError))
  const prendreNettoye = async (e) => {
    const fichier = e.target.files?.[0]
    e.target.value = ''
    if (!fichier) return
    setBusy(true); setRefus(null)
    try {
      if (await envoyerPhoto(stop.id, fichier, 'chantier_nettoye', { apresEnvoi: rafraichir })) setNettoyeIci(true)
    }
    catch (err) { setRefus(`Photo du chantier nettoyé non enregistrée : ${sansPoint(phraseDuRefus(err, 'réessayez'))}.`) }
    finally { setBusy(false) }
  }
  const ckJour = b.checklist_jour
  const toutDuJour = ckJour?.faits > 0 && ckJour.faits === vu.checklist?.faits
  const motSeries = b.series_total != null && b.series_total <= 1 ? 'série relevée' : 'séries relevées'
  const aEnvoyer = !b.series_en_file ? ''
    : b.series_en_file === b.series_total ? ', à envoyer' : `, dont ${b.series_en_file} à envoyer`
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
  // B4-01 — signature prise (serveur, ou gardée sur ce téléphone) ; sinon dite ici, le dernier jour.
  const aSigner = !stop.signe_le && ecritureOuverte(stop, 'signer_client')
    && !saisies.ops.some((o) => o.op_type === FIELD_OPS.SIGNER_CLIENT && !o.serverError
      && String(o.payload?.intervention) === String(stop.id))
  const etat = etatJournee(stop)
  const ici = journeeTermineeIci(stop)
  const retourEnFile = saisies.ops.find((o) => o.op_type === FIELD_OPS.RETOUR
    && String(o.payload?.intervention) === String(stop.id))
  // C10 — retour gardé puis parti, journée relue : c'est l'état du serveur qui est dit.
  const nonTermineServeur = etat === 'retour' && (!termine || (enFile && !retourEnFile && !!retourLe))
  const enSuspens = statutRefuse != null || nonTermineServeur
  // B4-02 — la raison relue du serveur fait foi (`refus_terminee`), et dit quelle partie la lève.
  const refusServi = stop.refus_terminee
  const raisonSuspens = refusServi?.motif || statutRefuse
  const partie = refusServi?.motif ? refusServi.partie : null
  const prepBloque = refusServi ? partie === 'prep' : stop.statut === 'a_preparer'
  const aCompleter = refusServi ? !!refusServi.motif && partie !== 'signature' : true
  const fini = !enSuspens && (termine || (etat === 'finie' && (!!retourLe || !!ici)))
  const motLaisse = useMotLaisse(stop, date, fini && !motGarde)
  const motConnu = motEnFile?.meta.corps.slice(PREFIXE_MOT.length) || motLaisse || ici?.mot
  // Un mot refusé par le serveur reste dans le champ : journée close, il garde son geste d'envoi.
  // Sans « Terminer la journée » (retour refusé à ce compte), le mot a aussi son propre envoi.
  const retourOuvert = ecritureOuverte(stop, 'retour')
  const motSeul = fini || enSuspens || !retourOuvert
  const motAEnvoyer = motSeul && !!note.trim()
  const enAttente = !!retourEnFile || (enFile && !retourLe)
  const [maintenant] = useState(() => Date.now())
  // Avant le retour, la durée n'est pas servie : temps écoulé depuis l'arrivée, ce jour seulement.
  const arrivee = stop.arrivee_site_le
  const ecoule = !retourLe && !ici && !termine && arrivee && jourLocal(arrivee) === date && jourLocal(maintenant) === date
    ? Math.floor((maintenant - new Date(arrivee).getTime()) / 60000) : 0
  const duree = b.duree_sur_site_min ?? (ecoule > 0 ? ecoule : null)
  // La dérivation du statut compare AVANT/APRÈS : l'essai repart d'un arrêt sans retour.
  const avantRetour = { ...stop, retour_depot_le: null }
  // Le bas grandit avec un refus : quand il vient d'apparaître, le corps défile pour garder le mot en vue.
  const carteMot = useRef(null)
  const bas = useRef(null)
  const aDegager = !!(refus || refusMot || motGarde || (fini && motConnu))
  useEffect(() => {
    if (!aDegager) return undefined
    const degager = () => {
      if (!carteMot.current || !bas.current) return
      const couvert = carteMot.current.getBoundingClientRect().bottom - bas.current.getBoundingClientRect().top
      if (couvert > 0) carteMot.current.parentElement.scrollBy?.({ top: couvert + 8 })
    }
    // Le bandeau et le mot changent de hauteur après coup (file relue, réponse reçue).
    const suivi = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(degager)
    for (const bloc of [carteMot.current, bas.current]) if (bloc) suivi?.observe(bloc)
    // La fenêtre de confirmation fige la page ; le geste se refait dès qu'elle la rend.
    const page = new MutationObserver(degager)
    page.observe(document.body, { attributes: true })
    return () => { suivi?.disconnect(); page.disconnect() }
  }, [aDegager])
  const lireIssue = (issue) => {
    if (issue && issue.applique === false) {
      setStatutRefuse(issue.raison || `le serveur ne l’a pas accepté.`)
      return
    }
    setStatutRefuse(null)
    setTermine(true)
  }

  // Le mot part par le geste « noter » ; sans réponse, il rejoint la file ; refusé, il reste dans le champ.
  const envoyerMot = async () => {
    const texte = note.trim()
    setRefusMot(null)
    if (!texte) return null
    // Même texte réessayé, même clé : un essai peut-être déjà écrit ne l'est pas deux fois.
    if (essaiMot.current?.texte !== texte) essaiMot.current = { texte, cle: makeOpId() }
    garderBrouillon(note)
    const mot = { intervention: stop.id, chantier: stop.installation, corps: `${PREFIXE_MOT}${texte}`,
      cle: essaiMot.current.cle }
    try {
      await suivreEnvoi(() => laisserMot(mot).catch((err) => {
        if (err?.response) throw err
        return filerMot(mot)
      }))
      essaiMot.current = null
      // Le mot relu avant celui-ci n'est plus le dernier : sa copie ne doit pas le remplacer à la réouverture.
      Promise.resolve(readCache.put('mot-demain', cleCopieMot(stop), [])).catch(() => undefined)
      setMotGarde(texte)
      setNote('')
      return texte
    } catch (err) {
      setRefusMot(`Un mot pour demain : note non enregistrée (${sansPoint(err?.response ? raisonEchec(err, 'réessayez') : err?.message || 'réessayez')}). Le texte reste ici.`)
      return null
    }
  }

  const envoyerMotApres = async () => {
    setBusy(true); setRefus(null)
    try {
      const texte = await envoyerMot()
      if (texte && ici) noterJourneeTerminee(stop, texte)
    } finally { setBusy(false) }
  }

  const terminer = async () => {
    if (verrou.current) return
    verrou.current = true
    const ok = await confirmer({
      title: 'Terminer la journée ?',
      // Un retour noté depuis un autre téléphone ne se remplace pas sans le dire.
      description: `${alerte}${retourLe ? `Un retour est déjà noté à ${retourLe} : il sera remplacé. ` : ''}Votre retour au dépôt est noté et votre position n’est plus relevée.${note.trim() ? ' Le mot pour demain part avec ; sans réseau, il partira tout seul.' : ''}`,
      confirmLabel: 'Terminer',
      destructive: false,
    })
    if (!ok) { verrou.current = false; return }
    setBusy(true); setRefus(null)
    try {
      const motParti = await envoyerMot()
      const r = await withOfflineFallback(() => installationsApi.retourDepotMuet(stop.id), FIELD_OPS.RETOUR, { intervention: stop.id })
      // Arrête le suivi de position et ferme la journée sur les autres écrans.
      noterJourneeTerminee(stop, motParti)
      setEnFile(!!r?.queued)
      setTermine(true)
      // Jour intermédiaire : `onTerminee(null)` relit la journée sans dériver de statut.
      lireIssue(await Promise.resolve(onTerminee?.(jourIntermediaire ? null : stop)).catch(() => null))
    } catch (err) {
      verrou.current = false
      setRefus(`Retour au dépôt non enregistré : ${sansPoint(phraseDuRefus(err, 'réessayez'))}.`)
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
      setApercu({ message, url, wa_url: r?.data?.wa_url ?? '', motif: r?.data?.motif })
    } catch (err) {
      setRefus(err?.response?.status === 409
        ? phraseDuRefus(err, 'Ce client a demandé à ne plus être contacté.')
        : err?.response?.status === 403
        ? 'Vous n’avez pas le droit d’envoyer ce compte rendu au client : demandez à votre responsable.'
        : `Compte rendu : lien non disponible (${sansPoint(raisonEchec(err, 'réessayez'))}).`)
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
        <BoutonAide donnees={aide} />
      </header>

      <main className="ch-fin__corps">
        <section aria-label="Aujourd'hui" className="ch-fin__carte">
          <div className="ch-fin__tete">
            <h2 className="ch-fin__h2">Aujourd'hui</h2>
            <span className="ch-fin__note" role={copieDu ? 'status' : undefined}>{copieDu ? `données de ${heure(new Date(copieDu).toISOString())}` : 'rempli par l\'appli'}</span>
          </div>
          <div className="ch-fin__chiffres">
            <Chiffre valeur={b.panneaux_poses} libelle={b.panneaux_poses <= 1 && b.panneaux_poses != null ? 'panneau posé' : 'panneaux posés'} />
            <Chiffre valeur={b.photos} libelle={b.photos <= 1 && b.photos != null ? 'photo' : 'photos'} />
            {duree != null && (
              <div className="ch-fin__chiffre">
                <span className="ch-fin__nombre"><span>{Math.floor(duree / 60)}</span><span className="ch-fin__h"> h </span><span>{String(duree % 60).padStart(2, '0')}</span></span>
                <span className="ch-fin__libelle">sur site</span>
              </div>)}
          </div>
          <ul className="ch-fin__lignes">
            {/* Rejeu 5 — un seul compte « N sur M » fait foi, celui du chantier
                (le même que Ma journée et Aujourd'hui) ; « du jour » quand tout a été
                coché aujourd'hui, sinon la part du jour suit, sans total. */}
            <Ligne fait={ckJour != null && ckJour.faits > 0}>
              {toutDuJour ? 'Check-list du jour' : 'Check-list'} : <strong>{vu.checklist ? `${vu.checklist.faits} sur ${vu.checklist.total}` : A_RENSEIGNER}</strong>
              {!toutDuJour && ckJour && vu.checklist?.faits > 0 && `, ${ckJour.faits > 0 ? `dont ${ckJour.faits}` : 'rien'} aujourd'hui`}
            </Ligne>
            {/* ACHT1408 C (TelPhotos) — le total relevé est un constat : coché dès
                que le relevé ET le total sont servis ; tiret sinon. « posés » de
                la maquette omis : aucun compte de panneaux posés n'est servi, et
                les séries comprennent celles des onduleurs. Le relevé
                du jour est omis : la ligne tient sur une seule ligne à 390 px. */}
            {/* Rejeu P4-1 (défaut 12) — « 0 sur 17 » n'est pas un relevé fait : tiret, pas de coche. */}
            <Ligne fait={b.series_total > 0 && stop.series?.total != null}
              vide={b.series_total > 0 ? 'total à renseigner' : 'aucune série relevée'}>
              {stop.series?.total != null
                ? <>Au total : <strong>{b.series_total ?? A_RENSEIGNER}</strong> sur <strong>{stop.series.total}</strong>, {motSeries}{aEnvoyer}</>
                : <><strong>{b.series_total ?? A_RENSEIGNER}</strong> {motSeries}{aEnvoyer} · total <strong>{A_RENSEIGNER}</strong></>}
            </Ligne>
            {b.chantier_nettoye != null && (nettoye || ecritureOuverte(stop, 'ajouter_photo')) && (
              <LigneNettoye fait={nettoye} busy={busy} securite={securite} onPhoto={prendreNettoye} />)}
          </ul>
        </section>

        {onSigner && aSigner && !jourIntermediaire && (
          <section aria-label="Signature du client" className="ch-fin__carte">
            <p>Le client n’a pas encore signé. Il signe sur ce téléphone, dans la partie « Signature » du chantier.</p>
            <button type="button" className="ch-fin__secondaire" onClick={() => onSigner(stop)}>
              Faire signer le client
            </button>
          </section>)}

        <PourLeClient interventionId={stop.id} choixGarde={choixGarde} photosEnFile={photosEnFile} onRetenues={setPhotosRetenues} />

        <CarteMot refCarte={carteMot} ouvert={motOuvert} note={note} setNote={setNote} busy={busy}
          lecture={fini && !refus && !refusMot && !motAEnvoyer} motGarde={motGarde} motConnu={motConnu} motLaisse={motLaisse}
          motEnFile={motEnFile} refusMot={refusMot} aEnvoyer={motAEnvoyer} onEnvoyer={envoyerMotApres} />

        {enSuspens && (
          <section aria-label="Intervention non terminée" className="ch-fin__carte">
            <p role="alert" className="ch-fin__refus">
              {`Retour au dépôt noté${retourLe ? ` à ${retourLe}` : ''}. L’intervention n’est pas passée à « Terminée » : `}
              {raisonSuspens ?? (refusServi ? 'Plus rien ne manque : appuyez sur « Terminer l’intervention ».'
                : `elle est encore « ${interventionStatusLabel(stop.statut)} ».`)}
            </p>
            {prepBloque && (
              <button type="button" className="ch-fin__secondaire" aria-expanded={prepOuverte}
                onClick={() => setPrepOuverte((o) => !o)}>
                {prepOuverte ? 'Fermer la liste de préparation' : 'Ouvrir la liste de préparation'}
              </button>)}
            {prepOuverte && <PreparationPanel intervention={stop} versDemandeAchat={false} />}
            {/* NEUF-C — le chemin pour compléter (photos, check-list, séries). */}
            {onCompleter && !prepBloque && aCompleter && (
              <button type="button" className="ch-fin__secondaire" onClick={() => (partie ? onCompleter(stop, partie) : onCompleter(stop))}>
                {partie === 'photos' ? 'Ajouter les photos' : partie === 'fiche' ? 'Remplir la fiche' : 'Compléter sur « Sur le toit »'}
              </button>)}
          </section>)}
        {/* fix-tel S2 — écran plein : le statut non appliqué automatiquement
            (EZ6, no-op silencieux) reste dit ici, jamais en toast rouge. C8 : pas
            deux fois quand le refus est déjà dit ci-dessus. */}
        {indiceStatut && !enSuspens && <p role="status" className="ch-fin__indice">{indiceStatut}</p>}
      </main>

      {/* Refus, état d'envoi et bouton restent ensemble au bas de l'écran : aucun ne passe sous l'autre. */}
      <div ref={bas} className="ch-fin__bas">
      <div className="ch-fin__messages">
        {refus && <p role="alert" className="ch-fin__refus">{refus}</p>}
        <EtatEnvoi choixEnFile={choixGarde?.length} motNonParti={!!note.trim()} finie={motSeul} />
      </div>
      <footer className="ch-fin__pied">
        <GesteFin stop={stop} enSuspens={enSuspens} fini={fini} busy={busy} aSigner={aSigner} onRetour={terminer} onStatut={terminerIntervention} />
        {/* fix-tel S2 — confirmation visible après l'appui (envoyée ou en file). */}
        {enSuspens ? (
          <p className="ch-fin__aide">{retourEnFile ? 'Le retour est en attente d’envoi' : 'Le retour est gardé'}{ecritureOuverte(stop, 'statut') ? ' ; le statut part quand le serveur l’accepte.' : '.'}</p>
        ) : termine || (fini && ici) ? (
          <p role="status" className="ch-fin__confirme" data-en-file={enAttente || undefined}>
            {/* fin-tel — un constat, pas un bouton : icône + texte, sans cadre. */}
            {enAttente ? <CloudUpload className="size-5 shrink-0" aria-hidden="true" />
              : <Check className="size-5 shrink-0" aria-hidden="true" />}
            {(retourEnFile?.serverError ? 'Journée terminée, mais le retour a été refusé à l’envoi.'
              // L'heure est celle de l'appui, pas celle du départ de la file.
              : enAttente ? `Journée terminée${ici?.fin ? ` à ${heure(ici.fin)}` : ''}. Gardé sur le téléphone, envoyé au retour du réseau.`
                : 'Journée terminée, envoyée.') + (jourIntermediaire ? ' L’intervention reste ouverte.' : '')}
          </p>
        ) : (retourOuvert || retourLe || photosRetenues > 0) && (
          /* Une seule phrase sous le bouton or. Rien ne part seul au client. */
          <p className="ch-fin__aide">
            {retourLe ? `Retour au dépôt enregistré à ${retourLe}.`
              : photosRetenues > 0 ? ceQueVerraLeClient(stop, photosRetenues, demain)
                : `Enregistre votre retour au dépôt${motOuvert ? ' et le mot pour demain' : ''}.`}
          </p>)}
        {/* Action SECONDAIRE, une fois la journée terminée (2 gestes : lien + WhatsApp). */}
        {(fini || enSuspens) && !technicien && ecritureOuverte(stop, 'lien_rapport') && (
          <CompteRenduClient stop={stop} onEnvoyer={envoyerCompteRendu} />)}
      </footer>
      </div>

      <ApercuWhatsAppDialog apercu={apercu} titre="Envoyer le compte rendu"
        description={versQui(apercu)}
        onFermer={() => setApercu(null)}
        onOuvrir={() => { window.open(apercu.wa_url, '_blank', 'noopener'); setApercu(null) }} />
    </div>
  )
}
