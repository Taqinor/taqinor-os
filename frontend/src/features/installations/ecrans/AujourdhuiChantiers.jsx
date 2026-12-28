import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, useNavigate } from 'react-router-dom'
import installationsApi from '../../../api/installationsApi'
import savApi from '../../../api/savApi'
import CoqueChantiers from '../coque/CoqueChantiers'
import { useCadrePlein } from '../coque/contexteCoque'
import { cheminPlanning, PLANNING } from '../cheminPlanning'
import { AJourModule, ChampRechercheModule, DansEnteteModule } from '../coque/EnteteModule'
import { heureMaroc, todayLocalIso } from '../../../lib/dateLocale'
import { formatNumber, normalizePhoneE164, toNumber } from '../../../lib/format'
import { frenchError } from '../../../lib/frenchError'
import { normalise } from '../../../lib/apps/appSearch'
import { useAppVisibility } from '../../../lib/apps/ActiveAppContext'
import { ROUTE, useEntitySearch } from '../../../lib/search/entityRoutes'
import { lireToutesLesPages } from '../../../utils/fetchAllPages'
import { statusLabel } from '../statuses'
import { estAutoriseEntree } from '../../../router/moduleGating'
import { GestePlanifier } from '../../../pages/installations/PlanificationPage'
import { GesteCommander } from './MaterielChantiers'
import { PAS_WHATSAPP } from '../fiche/useContactClient'
import useDocumentTitle from '../../../hooks/useDocumentTitle'
import { useEstTechnicien, useIsAdminOrResponsable } from '../../../hooks/useHasPermission'
import useDroitMetier from '../../sav/useDroitMetier'
import ApercuWhatsAppDialog from '../../../components/ApercuWhatsAppDialog'
import { toast } from '../../../ui'

/* ACHT1311 — vue « Aujourd'hui » (maquette Main.dc.html), l'écran du matin du
   gérant. Rend la réponse de `chantiers/aujourdhui/` (contrat
   chantiers_aujourdhui.json) telle quelle : rien n'est calculé ici. Une valeur
   non servie (null) omet sa zone ou dit « à renseigner », jamais un chiffre
   inventé ; « À encaisser » n'existe que si la clé est servie (droit ventes).
   Chaque bouton mène à un écran EXISTANT (fiche, demande d'achat, planning) et
   n'est rendu que si la route cible est permise ; une clé de geste inconnue
   n'affiche aucun bouton. Un seul bouton doré : le premier de « À régler ».
   Un bouton fait ce que dit son libellé : « Replanifier et prévenir » / « Fixer
   la date » ouvrent « Planifier la pose » de CE chantier puis proposent le
   message WhatsApp prêt (rien ne part seul) ; sans le droit de planifier, le
   bouton devient « Ouvrir le planning ». « Commander les manques » ouvre le MÊME
   dialogue « Préparer la commande » que la vue Matériel. « Donner des nouvelles »
   (ACHT1904) propose le message WhatsApp prêt ; sans ce droit, « Ouvrir la fiche ». « Fixer la réception »
   ouvre l'écran de réception du chantier, pas sa fiche (qui redemandait le geste). */

const A_RENSEIGNER = 'à renseigner'
const fiche = (id) => `/chantiers?id=${id}`
// Posé sur chaque lien vers une fiche : l'écran où revenir en la fermant.
const DEPUIS_ICI = { retour: '/chantiers/aujourdhui' }
const MATERIEL = '/chantiers/materiel'
// Écran « Réception avec le client » : sa route est dans le routeur, pas dans module.config,
// et n'a pas d'autre garde que l'accès au module (la même que la fiche).
const RECEPTION = '/chantiers/reception'
// Clé de geste servie → écran existant (et droit éventuel en plus de la route).
const GESTES = {
  replanifier_prevenir: () => PLANNING,
  fixer_date_pose: () => PLANNING,
  ouvrir_planning: () => PLANNING,
  commander_manques: () => MATERIEL,
  voir_manques: () => MATERIEL,
  envoyer_commande: () => '/stock/bons-commande-fournisseur',
  voir_demande: () => '/chantiers/demandes-achat',
  preparer_commande: fiche,
  imprimer_chargement: fiche,
  fixer_reception: (id) => `${RECEPTION}?id=${id}`,
  donner_nouvelles: fiche,
  voir_fiche: fiche,
  envoyer_rappel_whatsapp: fiche,
  facturer_etape: fiche,
  demander_acompte: fiche,
}
const PERM_GESTE = { facturer_etape: 'ventes_voir', demander_acompte: 'ventes_voir' }
const PLANIFIER = new Set(['replanifier_prevenir', 'fixer_date_pose'])
// Le bouton dit ce que son écran permet : « Planifier la pose » choisit un technicien, jamais une
// équipe. « Fixer la réception » : le mot du serveur, de la fiche et de la maquette (verdict 4).
// Le client est déjà nommé par la ligne : le bouton ne le redit pas (285 px de large sinon).
const LIBELLES = { pose_sans_equipe: 'Choisir le technicien', pose_a_confirmer: 'Confirmer la pose' }
const libelleDe = (l) => l.bouton && ((!l.lecture && LIBELLES[l.genre]) || l.bouton)
const clientDe = (l) => (l.titre ? l.titre.split(' — ')[0] : l.reference)

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
function jourDe(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
  if (!m) return null
  return { nom: JOURS[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()], n: Number(m[3]) }
}
// FID2 — la date s'écrit comme la maquette : le premier du mois est « 1er ».
const quantieme = (n) => (n === 1 ? '1er' : n)
const jourLong = (iso) => { const j = jourDe(iso); return j ? `${j.nom} ${quantieme(j.n)}` : null }
const jourCourt = (iso) => {
  const j = jourDe(iso)
  return j ? `${j.nom[0].toUpperCase()}${j.nom.slice(1, 3)}. ${quantieme(j.n)}` : A_RENSEIGNER
}
const entier = (n) => Number.isInteger(n) && n >= 0
// « Pose » au milieu d'une phrase s'écrit « pose » ; un sigle (« SAV ») reste tel quel.
const minuscule = (t) => (/^\p{Lu}\p{Ll}/u.test(t ?? '') ? t[0].toLowerCase() + t.slice(1) : t)
const pluriel = (n, mot) => `${mot}${n > 1 ? 's' : ''}`
const montant = (v) => { const n = toNumber(v); return n === null ? null : formatNumber(n, { decimals: Number.isInteger(n) ? 0 : 2 }) }
// FID2 — un motif saisi « Équipe Hamza en formation » ne redit pas le nom que sa ligne porte déjà.
const sansRedite = (t) => t?.replace(/([^,:]+) indisponible\s*: \1(?=[\s.,]|$)/gu, '$1')
const sansNom = (motif, nom) => (nom && motif.startsWith(`${nom} `) ? motif.slice(nom.length + 1) : motif)
const motifEquipe = (e) => (e.motif ? `${sansNom(e.motif, e.nom)}${e.jusquau ? ` jusqu'à ${jourLong(e.jusquau)}` : ''}` : null)

function Chiffre({ titre, valeur, unite, pied }) {
  return (
    <section className="ch-auj__chiffre" aria-label={titre}>
      <span className="ch-auj__surtitre">{titre}</span>
      <p className="ch-auj__valeur">
        {valeur === null ? <span className="ch-auj__vide">{A_RENSEIGNER}</span> : <><strong>{valeur}</strong> <span>{unite}</span></>}
      </p>
      {pied ? <p className="ch-auj__pied">{pied}</p> : null}
    </section>
  )
}

/* FID2 — UN nombre « à régler » : les chantiers que la liste nomme (`nb`, voir `useARegler`), le même
   dans la tuile et en tête de liste. Le compte du serveur laisse de côté réceptions, conflits et
   retards ; les siens qui n'ont pas de ligne y sont ajoutés par `autresARegler`. */
function PartsEnCours({ s, nb }) {
  const retard = <b className={s.en_retard > 0 ? 'ch-auj__retard' : undefined}>{s.en_retard} en retard</b>
  if (!(entier(s.nb_a_regler) && s.nb_a_regler > 0 && nb > 0)) return <span>dont <b>{s.a_l_heure} à l&apos;heure</b> et {retard}</span>
  return <span>dont <b>{Math.max(0, s.en_cours - nb)} à l&apos;heure</b> et <b>{nb} à régler</b>{s.en_retard > 0 ? <>, dont {retard}</> : null}</span>
}

function EnCours({ s, nb }) {
  const etapes = s?.par_etape ?? []
  const resume = etapes.map((e) => `${e.nombre} ${e.libelle}`).join(', ')
  return (
    <section className="ch-auj__encours" aria-label="Chantiers en cours">
      <span className="ch-auj__surtitre">Chantiers en cours</span>
      <p className="ch-auj__encours-total">
        <strong>{entier(s?.en_cours) ? s.en_cours : A_RENSEIGNER}</strong>
        {entier(s?.en_cours) && entier(s?.a_l_heure) && entier(s?.en_retard) ? <PartsEnCours s={s} nb={nb} /> : null}
      </p>
      <div className="ch-auj__repartition" role="img" aria-label={`Répartition : ${resume}`}>
        {etapes.map((e) => (
          <div key={e.cle} className="ch-auj__etape" data-etape={e.cle}>
            <span className="ch-auj__barre" aria-hidden="true" />
            <span className="ch-auj__etape-n">{e.nombre}</span>
            <span className="ch-auj__etape-l">{e.libelle}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

/* ACHT1904 — « Donner des nouvelles » : le message, sans rien affirmer sur le chantier
   (l'écran n'en sait pas plus), s'ouvre dans WhatsApp où l'utilisateur le complète et
   l'envoie LUI-MÊME. Le lien est bâti par le serveur (ACRM50), qui refuse un client
   opposé : son motif est dit tel quel et aucun lien de repli n'est fabriqué ici.
   Ouvrir WhatsApp note le geste au journal du chantier (`nouvelle-donnee`), puis relit la
   journée : la ligne « sans nouvelle » disparaît. Fermer l'aperçu ne note rien.
   Mêmes droits que la route `lien-whatsapp` ; sans eux, la fiche n'offre pas ce geste non plus :
   le bouton dit « Ouvrir la fiche ». */
const MESSAGE_NOUVELLES = 'Bonjour, nous revenons vers vous au sujet de votre installation solaire. N’hésitez pas à nous répondre ici pour toute question.'
function GesteNouvelles({ l, vers, className, onFait }) {
  return (
    <GesteMessage id={l.installation_id} reference={l.reference} vers={vers} className={className} libelle={l.bouton} repli="Ouvrir la fiche"
      titre={`Donner des nouvelles à ${clientDe(l)}`} message={MESSAGE_NOUVELLES}
      conseil="Complétez le message dans WhatsApp avec l’avancement du chantier." noteAuJournal="Ouvrir WhatsApp note au journal que vous avez donné des nouvelles."
      noter={async () => { await installationsApi.noterNouvelleDonnee(l.installation_id); await onFait?.() }} />
  )
}

/* Un message prêt pour le client : lien du serveur, aperçu, puis WhatsApp ; `noter`
   enregistre le geste quand le serveur sait le faire. Le lien ne se fabrique JAMAIS ici : la
   garde de contact (client opposé, 409) est au serveur, et son motif est affiché tel quel.
   Verdict 5 (AU4-2) — jamais de lien sans destinataire : refus ou lien sans numéro, le bouton
   est inactif et le motif servi se lit dessous. */
const SANS_CONTACT = 'WhatsApp indisponible : pas de contact de site sur ce chantier.'
const lienVersQuelquun = (data) => /wa\.me\/\d/.test(data?.wa_url ?? '')
const motifDuRefus = (err) => frenchError(err, 'Ce client ne peut pas être contacté.')
/* Pourquoi on ne peut pas écrire au client, `null` si on peut ou si on ne sait pas. L'opposition est
   servie à tous (`client_site.motif`) ; le numéro, seulement à qui voit les coordonnées : pour les
   autres, le serveur seul sait s'il y en a un, et sa route répond. */
async function motifSansContact(id, voitNumero) {
  try {
    const site = (await installationsApi.getInstallation(id, { suppressErrorToast: true }))?.data?.client_site
    if (!site) return null
    if (site.motif) return site.motif
    if (site.telephone) return normalizePhoneE164(site.telephone) ? null : PAS_WHATSAPP
    if (voitNumero) return SANS_CONTACT
    const { data } = await installationsApi.getLienWhatsappChantier(id, '')
    return lienVersQuelquun(data) ? null : data?.motif || SANS_CONTACT
  } catch (err) {
    return err?.response?.status === 409 ? motifDuRefus(err) : null
  }
}
// AU7-2 — pas de libellé provisoire : ce qui n'est pas encore su se dit, bouton inactif.
const EnVerification = ({ className }) => <button type="button" className={`${className} ch-auj__bouton--attente`} disabled aria-busy="true">Vérification…</button>

function GesteMessage({ id, reference, vers, className, libelle, repli, titre, message, conseil, noteAuJournal = '', noter = null, attente = false }) {
  const responsable = useIsAdminOrResponsable()
  const gerer = useDroitMetier('installation_gerer')
  const [apercu, setApercu] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const [motif, setMotif] = useState(null)
  const [garde, setGarde] = useState(false)
  const idMotif = useId()
  const permis = responsable && gerer
  const voitNumero = useDroitMetier('client_pii_voir')
  // AU6-3 — le refus se sait AVANT l'appui, lu dans ce que le chantier sert : aucun lien n'est
  // demandé pour un client opposé ou sans numéro. Tant que la lecture n'a pas répondu,
  // « Vérification… » : jamais actif par défaut. En échec elle ne dit rien : l'appui demande le lien.
  useEffect(() => {
    if (!permis) return undefined
    let vivant = true
    motifSansContact(id, voitNumero)
      .then((m) => { if (vivant && m) setMotif(m) })
      .finally(() => { if (vivant) setGarde(true) })
    return () => { vivant = false }
  }, [permis, voitNumero, id])
  if (!permis) return <Link to={vers} state={DEPUIS_ICI} className={className}>{repli}</Link>
  const ouvrir = async () => {
    setOccupe(true)
    try {
      const { data } = await installationsApi.getLienWhatsappChantier(id, message)
      if (lienVersQuelquun(data)) setApercu({ reference, message, url: null, wa_url: data.wa_url })
      else setMotif(data?.motif || SANS_CONTACT)
    } catch (err) {
      if (err?.response?.status === 409) setMotif(motifDuRefus(err))
      else toast.error(frenchError(err, 'Le message n’a pas pu être préparé. Vérifiez la connexion puis réessayez.'))
    } finally { setOccupe(false) }
  }
  const ecrire = async () => {
    window.open(apercu.wa_url, '_blank', 'noopener')
    setApercu(null)
    if (!noter) return
    setOccupe(true)
    try {
      await noter()
    } catch (err) {
      const d = err?.response?.data?.detail
      toast.error(`WhatsApp s’est ouvert, mais le geste n’a pas été noté au journal : la ligne reste affichée.${typeof d === 'string' ? ` ${d}` : ''}`)
    } finally { setOccupe(false) }
  }
  if (attente || !garde) return <EnVerification className={className} />
  if (motif) return (
    <div className="ch-auj__refus">
      <button type="button" className={className.replace(' ch-auj__bouton--or', '')} disabled aria-describedby={`${idMotif}-motif`}>{libelle}</button>
      <span id={`${idMotif}-motif`} className="ch-auj__motif" role="status" title={motif}>{motif}</span>
    </div>
  )
  return (<>
    <button type="button" className={className} disabled={occupe} onClick={ouvrir}>{libelle}</button>
    <ApercuWhatsAppDialog apercu={apercu} titre={titre}
      description={[conseil, 'Rien ne part sans vous.', noteAuJournal].filter(Boolean).join(' ')}
      onFermer={() => setApercu(null)}
      onOuvrir={ecrire} />
  </>)
}

/* « Replanifier » s'ouvre sur la journée de pose encore à venir, celle que la semaine affiche (à
   déplacer d'abord), avec sa date d'avant : le dialogue sait alors qu'une pose de plusieurs jours part
   de son premier jour. Aucune journée à venir (retard) : le champ reste vide, la date est à choisir. */
function poseAVenir(donnees, l) {
  const jours = (donnees.jours ?? []).flatMap((j) => j.lignes.map((x) => ({ ...x, date: j.date })))
    .filter((x) => x.installation_id === l.installation_id && (x.a_deplacer || /, (pose|jour \d+)$/i.test(x.libelle)))
  const date = (jours.find((x) => x.a_deplacer) ?? jours[0])?.date
  const retard = donnees.synthese?.retards?.find((r) => r.installation_id === l.installation_id)?.jours_retard
  return { ...(date ? { date, ancienne_date: date } : {}), ...(retard ? { retard_jours: retard } : {}) }
}

function BoutonRegler({ l, vers, or, donnees, onFait }) {
  const classe = or ? 'ch-auj__bouton ch-auj__bouton--or' : 'ch-auj__bouton'
  if (PLANIFIER.has(l.geste)) {
    return <GestePlanifier cible={{ installation_id: l.installation_id, reference: l.reference, client: clientDe(l), replanifier: l.geste === 'replanifier_prevenir',
      ...(l.genre === 'pose_sans_equipe' ? { date: donnees.date } : l.geste === 'replanifier_prevenir' ? poseAVenir(donnees, l) : {}) }} libelle={libelleDe(l)} className={classe} onFait={onFait} attendre />
  }
  if (l.genre === 'acompte' && !l.lecture) return <GesteAcompte t={l.tranche} vers={vers} className={classe} />
  if (l.geste === 'commander_manques') return <GesteCommander installationId={l.installation_id} client={clientDe(l)} libelle={l.bouton} className={classe} onFait={onFait} />
  if (l.geste === 'donner_nouvelles') return <GesteNouvelles l={l} vers={vers} className={classe} onFait={onFait} />
  return <Link to={vers} state={DEPUIS_ICI} className={classe}>{libelleDe(l)}</Link>
}

/* AUJ-4, AU5-2 — une ligne servie SANS bouton (la route du geste refuserait ce compte, droit ou
   portée) n'est pas une impasse : elle mène à l'écran où le fait se lit. Le geste reste au droit. */
const SANS_DROIT = {
  manque: { bouton: 'Voir les manques', geste: 'voir_manques' },
  pose_sans_equipe: { bouton: 'Ouvrir le planning', geste: 'ouvrir_planning' },
  pose_a_deplacer: { bouton: 'Ouvrir le planning', geste: 'ouvrir_planning' },
  pose_a_confirmer: { bouton: 'Ouvrir la fiche', geste: 'voir_fiche' },
  acompte_attendu: { bouton: 'Ouvrir la fiche', geste: 'voir_fiche' },
  retard: { bouton: 'Ouvrir la fiche', geste: 'voir_fiche' },
  securite_non_signee: { bouton: 'Ouvrir la fiche', geste: 'voir_fiche' },
}
// Le planning ouvert SUR ce conflit (sa semaine, son jour, son chantier), servi ou lu dans le Planning.
const planningDuConflit = (l) => cheminPlanning(l.conflit?.date ?? l.jour, l.installation_id ?? l.installations?.[0])
// Servi par chantier sur sa ligne d'argent ; clé absente : le bouton reste.
const acompteRefuse = (l) => l.genre === 'a_encaisser' && l.peut_demander_acompte === false
const sansImpasse = (l) => (!l.bouton && SANS_DROIT[l.genre] ? { ...l, ...SANS_DROIT[l.genre], lecture: true } : l)

/* Verdict 2 (1), choix de l'orchestrateur du 24/12 — l'argent dû tient en UNE ligne (nombre
   et total servis), ses tranches à un clic. `null` : rien de dû, ou montant non servi à ce
   lecteur (la ligne ne lui est pas montrée). */
function argentDu(donnees) {
  const a = donnees.synthese?.a_encaisser
  const total = montant(a?.montant_ttc)
  if (total === null || !a.tranches?.length) return null
  const connus = chantiersConnus(donnees, [])
  const titres = new Map((donnees.a_regler ?? []).map((l) => [l.installation_id, l.titre]))
  const refuses = new Set((donnees.a_regler ?? []).filter(acompteRefuse).map((l) => l.installation_id))
  // Facture pas encore émise : le serveur le dit par tranche, avec la règle de la carte.
  const aEmettre = new Set((donnees.a_regler ?? []).flatMap((l) => (l.cles_a_facturer ?? []).map((cle) => `${l.installation_id}-${cle}`)))
  const pasEmise = (t) => aEmettre.has(`${t.installation_id}-${t.cle}`)
  return {
    nb: a.nb_etapes, total, nbAFacturer: a.tranches.filter(pasEmise).length,
    tranches: a.tranches.map((t) => {
      const c = connus.get(t.installation_id)
      return { ...t, pasEmise: pasEmise(t), lecture: refuses.has(t.installation_id), reference: c?.reference, titre: titres.get(t.installation_id) ?? ([c?.client, c?.ville].filter(Boolean).join(' — ') || c?.titre || c?.reference || 'Chantier') }
    }),
  }
}

/* Verdict 3 (4) — le mot de la fiche : « Demander l'acompte » tant qu'il n'est pas facturé,
   « Relancer l'acompte » une fois facturé. La synthèse ne sert pas cet état : il est lu dans le
   bloc argent du chantier, dont la prochaine échéance est la première PAS ENCORE facturée.
   `undefined` = pas encore lue ; `ILLISIBLE` : « Demander », le mot du serveur. */
const ILLISIBLE = {}
const estAcompte = (t) => String(t.cle).split('#')[0] === 'acompte'
// Montant non servi à ce lecteur : le libellé seul décide.
const aFacturer = (e, t) => e?.a_facturer === true && e.libelle === t.libelle
  && (toNumber(t.montant_ttc) === null || toNumber(e.montant_ttc) === toNumber(t.montant_ttc))

function useProchaineEcheance(id) {
  const [echeance, setEcheance] = useState(undefined)
  useEffect(() => {
    let vivant = true
    Promise.resolve().then(() => installationsApi.getChantierArgent(id))
      .then((r) => (r?.data ? r.data.prochaine_echeance ?? null : ILLISIBLE)).catch(() => ILLISIBLE)
      .then((e) => { if (vivant) setEcheance(e) })
    return () => { vivant = false }
  }, [id])
  return echeance
}

function GesteAcompte({ t, vers, className = 'ch-auj__bouton' }) {
  const echeance = useProchaineEcheance(t.installation_id)
  // `attendu` : aucune tranche servie, donc rien ne dit qu'il est facturé : « Demander ».
  const facture = !t.attendu && echeance !== undefined && echeance !== ILLISIBLE && !aFacturer(echeance, t)
  const du = montant(t.montant_ttc)
  const verbe = facture ? 'Relancer' : 'Demander'
  const somme = du === null ? '' : ` (${du} DH TTC)`
  return (
    <GesteMessage id={t.installation_id} reference={t.reference} vers={vers} className={className} attente={echeance === undefined} libelle={`${verbe} l’acompte`} repli="Ouvrir la fiche"
      titre={`${verbe} l’acompte : ${clientDe(t)}`} conseil="Relisez le message, puis envoyez-le dans WhatsApp."
      message={facture
        ? `Bonjour, l’acompte de votre installation solaire${somme} reste à régler. N’hésitez pas à nous répondre ici pour toute question.`
        : `Bonjour, nous vous invitons à régler l’acompte de votre installation solaire${somme}. N’hésitez pas à nous répondre ici pour toute question.`} />
  )
}

// La fiche porte le lien « à facturer » vers la vente : le bouton nomme ce geste quand c'est bien
// cette tranche qui reste à facturer ; déjà facturée, ou état illisible, il ouvre la fiche.
function LienTranche({ t, vers }) {
  const echeance = useProchaineEcheance(t.installation_id)
  if (echeance === undefined) return <EnVerification className="ch-auj__bouton" />
  return <Link to={vers} state={DEPUIS_ICI} className="ch-auj__bouton">{aFacturer(echeance, t) ? 'Facturer sur la fiche' : 'Ouvrir la fiche'}</Link>
}

function Tranche({ t, cible }) {
  const du = montant(t.montant_ttc)
  const acompte = estAcompte(t)
  const vers = cible(acompte ? 'demander_acompte' : 'facturer_etape', t.installation_id)
  return (
    <li className="ch-auj__tranche">
      <div className="ch-auj__ligne-texte">
        <Link to={fiche(t.installation_id)} state={DEPUIS_ICI} className="ch-auj__lien">{t.titre}</Link>
        <span className="ch-auj__detail">{t.libelle}{t.pasEmise ? ' à facturer' : ''} · {du === null ? A_RENSEIGNER : `${du} DH`}</span>
      </div>
      {!vers ? null : acompte && t.lecture ? <Link to={vers} state={DEPUIS_ICI} className="ch-auj__bouton">Ouvrir la fiche</Link>
        : acompte ? <GesteAcompte t={t} vers={vers} /> : <LienTranche t={t} vers={vers} />}
    </li>
  )
}

function LigneArgent({ argent, cible }) {
  const toutes = argent.nbAFacturer > 0 && argent.nbAFacturer === argent.tranches.length
  const [ouvert, setOuvert] = useState(false)
  const ligne = useRef(null)
  // AU4-6 — la ligne est souvent la dernière : dépliée, elle remonte en haut de la zone qui défile.
  useEffect(() => { if (ouvert) ligne.current?.scrollIntoView?.({ block: 'start' }) }, [ouvert])
  return (
    <li ref={ligne} className="ch-auj__ligne ch-auj__ligne--argent">
      <span className="ch-auj__point" data-genre="a_encaisser" aria-hidden="true" />
      <div className="ch-auj__ligne-texte">
        <span className="ch-auj__fort">{toutes ? 'À facturer' : 'À encaisser'} : {argent.nb} {pluriel(argent.nb, 'tranche')} {pluriel(argent.nb, 'due')}, {argent.total} DH{argent.nbAFacturer && !toutes ? `, dont ${argent.nbAFacturer} à facturer` : ''}</span>
      </div>
      <button type="button" className="ch-auj__bouton" aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)}>{ouvert ? 'Masquer le détail' : 'Voir le détail'}</button>
      {ouvert ? (
        <ul className="ch-auj__tranches" aria-label={toutes ? 'Tranches à facturer' : 'Tranches à encaisser'}>
          {argent.tranches.map((t, i) => <Tranche key={`${t.installation_id}-${t.cle}-${i}`} t={t} cible={cible} />)}
        </ul>
      ) : null}
    </li>
  )
}

/* Verdict 2 (2) — le Planning, lu sur les deux semaines que couvrent les 7 jours : ses conflits
   (la synthèse ne sert que ceux de la semaine en cours) et les poses qui attendent la réponse du
   client. `null` = pas (encore) lu : l'écran n'affirme rien. */
// Jour servi (`AAAA-MM-JJ`) + n jours : un calcul de calendrier, écrit et relu dans le même fuseau.
const plusJours = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return todayLocalIso(d, 'UTC')
}
const lundiDe = (iso, semaines = 0) => plusJours(iso, 7 * semaines - ((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7))
const enMots = (noms) => (noms.length > 1 ? `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}` : noms.join(''))

// L'identité d'un conflit est la même dans `a_regler[].conflit` et dans `planning-semaine` :
// le jour et les interventions en cause.
const cleConflit = (c) => `${c.date}-${[...c.cartes].sort((a, b) => a - b).join('.')}`
const cartesDe = (semaine) => (semaine.equipes ?? []).flatMap((e) => e.jours.flatMap((j) => j.cartes.map((c) => ({ ...c, jour: j.date }))))

function conflitsDe(semaine, jour) {
  const cartes = new Map(cartesDe(semaine).map((c) => [c.intervention_id, c]))
  return (semaine.conflits ?? []).filter((c) => c.date >= jour).map((c) => {
    const prises = c.cartes.map((id) => cartes.get(id)).filter(Boolean)
    const chantiers = [...new Map(prises.map((x) => [x.installation_id, x.client || x.reference])).values()]
    if (chantiers.length === 1) chantiers.push('un autre chantier') // celui que ce compte ne lit pas
    return {
      genre: 'conflit', cle: cleConflit(c), jour: c.date,
      installations: prises.map((x) => x.installation_id), titre: c.equipe_nom,
      detail: `En double ${jourLong(c.date)}${chantiers.length ? ` : ${enMots(chantiers)}` : ''}.`, bouton: 'Ouvrir le planning',
    }
  })
}

function usePlanning(donnees, lisible) {
  const [planning, setPlanning] = useState(null)
  useEffect(() => {
    if (!lisible || !donnees.date) return undefined
    let vivant = true
    const attend = (c) => c.jour >= donnees.date && c.jour <= plusJours(donnees.date, 7) && ['a_confirmer', 'autre_date_proposee'].includes(c.confirmation_client?.etat)
    Promise.resolve()
      .then(() => Promise.all([0, 1].map((n) => installationsApi.getPlanningSemaine(lundiDe(donnees.date, n)))))
      .then((rs) => {
        if (vivant) setPlanning({ conflits: rs.flatMap((r) => conflitsDe(r.data, donnees.date)), clientAttendu: rs.flatMap((r) => cartesDe(r.data).filter(attend).map((c) => c.installation_id)) })
      })
      .catch(() => { if (vivant) setPlanning(null) })
    return () => { vivant = false }
  }, [donnees, lisible])
  return planning
}

/* Verdict 4 (AU4-9) — « du plus urgent au moins urgent » : les lignes rouges avant les ambre, dans
   l'ordre du serveur à l'intérieur de chaque couleur. Les genres rouges sont ceux de la feuille de
   style (`.ch-auj__point`). Un acompte non reçu pour une pose d'AUJOURD'HUI suit les conflits.
   L'argent dû tient en une ligne, à la place de sa première ligne servie ; mais une pose datée sans
   acompte, rouge sur sa carte (`etat.niveau`), a aussi la sienne (AU4-5).
   S'ajoutent les conflits que seul le Planning donne. Un conflit = une ligne : même identité, ou déjà
   dit par la ligne de manque de l'un de ses chantiers. */
const ROUGES = new Set(['pose_sans_equipe', 'conflit', 'pose_a_deplacer', 'acompte', 'retard', 'manque'])
// AU6-1 — le niveau servi (celui de la carte et de la fiche) vaut le genre : un fait que cette liste
// ne connaît pas encore est rouge dès que la carte le dit « à régler ».
const estRouge = (l) => ROUGES.has(l.genre) || l.etat?.niveau === 'a_regler'
const URGENTS = ['pose_sans_equipe', 'conflit', 'retard']
const finie = (t) => (t.endsWith('.') ? t : `${t}.`)

function ligneAcompte(l, donnees) {
  const t = donnees.synthese?.a_encaisser?.tranches?.find((x) => x.installation_id === l.installation_id && estAcompte(x))
  return {
    ...l, genre: 'acompte', detail: finie(l.etat.libelle), bouton: 'Demander l’acompte', geste: 'demander_acompte',
    ...(acompteRefuse(l) ? { ...SANS_DROIT.acompte_attendu, lecture: true } : {}),
    tranche: { cle: 'acompte', libelle: 'Acompte', montant_ttc: null, attendu: !t, ...t, installation_id: l.installation_id, reference: l.reference, titre: l.titre },
  }
}

function lignesARegler(donnees, conflits, argent) {
  const vus = new Set()
  const lignes = []
  for (const l of donnees.a_regler ?? []) {
    if (l.genre === 'a_encaisser') {
      if (l.etat?.niveau === 'a_regler') lignes.push(ligneAcompte(l, donnees))
      if (argent && !vus.has('argent')) lignes.push({ genre: 'argent', argent })
      vus.add('argent')
      continue
    }
    // Acompte attendu sans tranche servie : le même geste, sans montant ; sans le droit, la fiche.
    if (l.genre === 'acompte_attendu' && l.bouton) { lignes.push(ligneAcompte(l, donnees)); continue }
    const cle = l.conflit ? cleConflit(l.conflit) : null
    if (cle && vus.has(cle)) continue
    vus.add(cle)
    lignes.push(sansImpasse(cle ? { ...l, cle } : l))
  }
  const dejaDit = (c) => vus.has(c.cle) || lignes.some((l) => l.genre === 'manque' && c.installations.includes(l.installation_id)
    && l.detail?.includes('déjà prise') && l.detail.includes(jourDe(c.jour).nom))
  const poser = (avant, nouvelles) => { const i = lignes.findIndex(avant); lignes.splice(i < 0 ? lignes.length : i, 0, ...nouvelles) }
  if (argent && !vus.has('argent')) poser((l) => l.genre === 'client_sans_nouvelle', [{ genre: 'argent', argent }])
  poser((l) => !URGENTS.includes(l.genre), conflits.filter((c) => !dejaDit(c)))
  const duJour = new Set([...(donnees.sur_le_terrain ?? []), ...(donnees.jours ?? []).filter((j) => j.date === donnees.date).flatMap((j) => j.lignes)].map((x) => x.installation_id))
  const rang = (l) => {
    if (l.genre === 'pose_sans_equipe' || l.conflit) return 0
    if (l.genre === 'acompte' && duJour.has(l.installation_id)) return 1
    return estRouge(l) ? 2 : 3
  }
  return regrouper(lignes.sort((a, b) => rang(a) - rang(b))) // tri stable : l'ordre servi reste à rang égal
}

/* AU5-3 — acompte non reçu ET matériel manquant sur le même chantier : UNE ligne, ses deux gestes.
   La phrase servie pour l'acompte dit déjà les articles manquants. */
function regrouper(lignes) {
  const manqueDe = new Map(lignes.filter((l) => l.genre === 'manque').map((l) => [l.installation_id, l]))
  const jointes = new Set(lignes.filter((l) => l.genre === 'acompte').map((l) => manqueDe.get(l.installation_id)).filter(Boolean))
  return joindreAuConflit(lignes.filter((l) => !jointes.has(l)).map((l) => {
    const manque = l.genre === 'acompte' ? manqueDe.get(l.installation_id) : null
    if (!manque) return l
    return { ...l, aussi: manque, detail: /articles? manque/.test(l.detail) ? l.detail : `${l.detail} ${manque.detail}` }
  }))
}

/* Tour 12 (7) — le chantier que nomme une ligne de conflit et qui attend aussi son acompte ou du
   matériel : UNE ligne, les deux faits, le geste du conflit ; les autres gestes à un clic. */
function joindreAuConflit(lignes) {
  const pris = new Map()
  for (const l of lignes) if (l.genre === 'conflit' && l.installation_id && !pris.has(l.installation_id)) pris.set(l.installation_id, null)
  for (const l of lignes) if (['acompte', 'manque'].includes(l.genre) && pris.get(l.installation_id) === null) pris.set(l.installation_id, l)
  const jointes = new Set(pris.values())
  const servies = new Set()
  return lignes.filter((l) => !jointes.has(l)).map((l) => {
    const reste = l.genre === 'conflit' && !servies.has(l.installation_id) ? pris.get(l.installation_id) : null
    servies.add(l.genre === 'conflit' ? l.installation_id : null)
    return reste ? { ...l, reste, detail: `${l.detail} ${reste.detail}` } : l
  })
}

/* « Rien d'autre » seulement quand c'est su : planning lu, aucune ligne d'argent tue, et chaque point
   connu a sa ligne ici : pose « à déplacer » (conflit, équipe absente, retard), pose qui attend la
   réponse du client, chantier que sa carte montre « à régler » (`nb_a_regler`, un compte servi). */
const aRegler = (l) => ['manque', 'acompte', 'pose_sans_equipe'].includes(l.genre) || l.etat?.niveau === 'a_regler'
// AU6-1 — chantiers comptés « à régler » par le serveur (hors retards) dont il n'a servi aucune ligne.
// RF-3 — une ligne de conflit dit tous ses chantiers.
function autresARegler(donnees, lignes) {
  const enRetard = new Set((donnees.synthese?.retards ?? []).map((r) => r.installation_id))
  const dits = new Set(lignes.filter((l) => aRegler(l) || l.genre === 'conflit')
    .flatMap((l) => (l.genre === 'conflit' ? l.installation_ids ?? l.installations ?? [l.installation_id] : [l.installation_id]))
    .filter((id) => !enRetard.has(id)))
  return Math.max(0, (donnees.synthese?.nb_a_regler ?? 0) - dits.size)
}

function toutEstDit(donnees, planning, argent, lignes) {
  if (!planning) return false
  if (!argent && (donnees.a_regler ?? []).some((l) => l.genre === 'a_encaisser')) return false
  const de = (genres) => new Set(lignes.filter((l) => !genres || genres.includes(l.genre))
    .flatMap((l) => [l.installation_id, ...(l.installation_ids ?? l.installations ?? [])]).filter(Boolean))
  const dits = de(null)
  const deplaces = de(['conflit', 'pose_a_deplacer', 'retard'])
  return planning.clientAttendu.every((id) => dits.has(id))
    && (donnees.jours ?? []).every((j) => j.lignes.every((l) => !l.a_deplacer || deplaces.has(l.installation_id)))
    && autresARegler(donnees, lignes) === 0
}

const motDuReste = (l) => (l.genre === 'manque' ? 'Matériel' : l.aussi ? 'Acompte et matériel' : 'Acompte')

function Gestes({ l, vers, cible, ...reste }) {
  const [ouvert, setOuvert] = useState(false)
  const bouton = vers ? <BoutonRegler l={l} vers={vers} {...reste} /> : null
  if (l.reste) return (
    <div className="ch-auj__gestes" data-joints="oui">
      {bouton}
      <button type="button" className="ch-auj__bouton" aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)}>{motDuReste(l.reste)}</button>
      {ouvert ? <Gestes l={l.reste} vers={cible(l.reste.geste, l.reste.installation_id)} cible={cible} {...reste} or={false} /> : null}
    </div>
  )
  const versAussi = l.aussi ? cible(l.aussi.geste, l.aussi.installation_id) : null
  if (!versAussi) return bouton
  return <div className="ch-auj__gestes">{bouton}<BoutonRegler l={l.aussi} vers={versAussi} {...reste} or={false} /></div>
}

/* La liste défile dans son cadre : elle s'arrête au bas d'une ligne ENTIÈRE, jamais au milieu, et
   le pied dit combien de lignes suivent. La place de la ligne qui ne tenait pas se partage entre
   celles qui se voient (`--auj-aere`) : aucune bande vide au-dessus du pied. `plusBas` : `null` quand tout se voit. Une ligne dépliée
   (les tranches), trop haute pour être retirée d'un bloc, garde toute la place. */
const LIGNE_TROP_HAUTE = 96
const basDesLignes = (ul) => {
  const haut = ul.getBoundingClientRect().top - ul.scrollTop
  return [...ul.children].map((li) => li.getBoundingClientRect().bottom - haut)
}

function useLignesEntieres(n) {
  const cadre = useRef(null)
  const [plusBas, setPlusBas] = useState(null)
  const zone = () => cadre.current?.querySelector('.ch-auj__liste')
  const compter = useCallback(() => {
    const ul = zone()
    const vu = ul ? ul.scrollTop + ul.clientHeight : 0
    setPlusBas(ul && ul.scrollHeight > ul.clientHeight + 1 ? basDesLignes(ul).filter((bas) => bas > vu + 1).length : null)
  }, [])
  useLayoutEffect(() => {
    const ul = zone()
    if (!ul) return undefined
    const ajuster = () => {
      const position = ul.scrollTop
      ul.style.maxHeight = ''
      ul.style.removeProperty('--auj-aere')
      const place = ul.clientHeight
      const entieres = basDesLignes(ul).filter((bas) => bas <= place + 1)
      const libre = place - Math.max(0, ...entieres)
      if (ul.scrollHeight > place + 1 && entieres.length > 0 && libre < LIGNE_TROP_HAUTE) {
        ul.style.setProperty('--auj-aere', `${Math.floor((libre / entieres.length) * 10) / 10}px`)
        ul.style.maxHeight = `${Math.max(0, ...basDesLignes(ul).slice(0, entieres.length))}px`
      }
      ul.scrollTop = position
      compter()
    }
    ajuster()
    if (typeof ResizeObserver === 'undefined') return undefined
    let image = 0
    const suivi = new ResizeObserver(() => { cancelAnimationFrame(image); image = requestAnimationFrame(ajuster) })
    for (const e of [cadre.current, ...cadre.current.children, ...ul.children]) suivi.observe(e)
    return () => { cancelAnimationFrame(image); suivi.disconnect() }
  }, [n, compter])
  const avancer = () => {
    const ul = zone()
    ul.scrollTo({ top: plusBas ? ul.scrollTop + ul.clientHeight : 0, behavior: 'smooth' })
  }
  return { cadre, plusBas, compter, avancer }
}

// AU6-2 — le technicien ne redate rien : ni ligne « à déplacer », ni « (à déplacer) » dans sa semaine.
// L'absence de son équipe et ses conflits, des faits, restent dits.
function useARegler(donnees, voirPlanning, technicien) {
  const planning = usePlanning(donnees, voirPlanning)
  const argent = useMemo(() => argentDu(donnees), [donnees])
  const lignes = lignesARegler(donnees, planning?.conflits ?? [], argent).filter((l) => !(technicien && l.genre === 'pose_a_deplacer'))
  const autres = autresARegler(donnees, lignes)
  const nommes = new Set([...(donnees.synthese?.retards ?? []).map((r) => r.installation_id),
    ...lignes.flatMap((l) => [l.installation_id, ...(l.installation_ids ?? l.installations ?? [])])].filter(Boolean))
  return { planning, argent, lignes, autres, nb: nommes.size + autres }
}

/* « (attente de livraison) » : pourquoi le client est sans nouvelle, su par la page Matériel, lue seulement
   si une telle ligne est servie. Illisible ou sans droit : la ligne reste telle que servie. */
function useAttenteLivraison(donnees) {
  const utile = (donnees.a_regler ?? []).some((l) => l.genre === 'client_sans_nouvelle')
  const [ids, setIds] = useState(null)
  useEffect(() => {
    if (!utile) return undefined
    let vivant = true
    Promise.resolve().then(() => installationsApi.getChantiersMateriel({ suppressErrorToast: true }))
      .then((r) => { if (vivant) setIds(new Set((r?.data?.en_attente_livraison?.chantiers ?? []).map((c) => c.installation_id))) }).catch(() => {})
    return () => { vivant = false }
  }, [utile, donnees])
  return (l) => (l.genre === 'client_sans_nouvelle' && l.detail && ids?.has(l.installation_id)
    ? `${l.detail.replace(/\.$/, '')} (attente de livraison).` : l.detail)
}

function ARegler({ donnees, liste, cible, onFait }) {
  const detailDe = useAttenteLivraison(donnees)
  const { planning, argent, lignes, autres, nb } = liste
  const versDe = (l) => {
    if (l.genre === 'conflit' && !l.geste) return planningDuConflit(l)
    const vers = l.bouton ? cible(l.geste, l.installation_id) : null
    return l.genre === 'conflit' && vers === PLANNING ? planningDuConflit(l) : vers
  }
  const avecBouton = lignes.map(versDe)
  const premier = avecBouton.findIndex(Boolean)
  const n = lignes.length
  const rienDAutre = toutEstDit(donnees, planning, argent, lignes)
  const { cadre, plusBas, compter, avancer } = useLignesEntieres(n)
  return (
    <section ref={cadre} className="ch-auj__panneau ch-auj__regler" aria-label="À régler maintenant">
      <div className="ch-auj__tete">
        <h2 className="ch-auj__titre">À régler maintenant</h2>
        {n > 1 ? <span className="ch-auj__sous">{nb === n ? n : `${nb} ${pluriel(nb, 'chantier')}`}, du plus urgent au moins urgent</span> : null}
      </div>
      {n === 0 ? (autres > 0 ? null : <p className="ch-auj__rien">Rien à régler pour l&apos;instant.</p>) : (
        // Tour 12 (6) — au-delà de cinq lignes, elles se resserrent, comme les cartes du terrain.
        <ul className="ch-auj__liste" data-serre={n > 5 ? 'oui' : undefined} onScroll={compter}>
          {lignes.map((l, i) => (l.argent ? <LigneArgent key="argent" argent={l.argent} cible={cible} /> : (
            <li key={`${l.genre}-${l.cle ?? l.installation_id}`} className="ch-auj__ligne">
              <span className="ch-auj__point" data-genre={l.genre} data-niveau={l.etat?.niveau} aria-hidden="true" />
              <div className="ch-auj__ligne-texte">
                <Link to={l.installation_id ? fiche(l.installation_id) : planningDuConflit(l)} state={DEPUIS_ICI} className="ch-auj__lien">{l.titre || l.reference}</Link>
                {l.detail ? <span className="ch-auj__detail">{sansRedite(detailDe(l))}</span> : null}
              </div>
              <Gestes l={l} vers={avecBouton[i]} or={i === premier} donnees={donnees} onFait={onFait} cible={cible} />
            </li>
          )))}
        </ul>
      )}
      {autres > 0 ? (
        <p className="ch-auj__autres">
          <span>+ {autres} {pluriel(autres, 'autre')} {pluriel(autres, 'chantier')} à régler</span>
          <Link to="/chantiers" state={DEPUIS_ICI} className="ch-auj__lien-action">Voir les chantiers</Link>
        </p>
      ) : null}
      <div className="ch-auj__note">
        {/* « Rien d'autre » se tait tant que des lignes attendent plus bas (la place reste : la mesure ne bouge pas). */}
        <p>Une ligne disparaît dès qu&apos;elle est réglée.{rienDAutre ? <span style={plusBas ? { visibility: 'hidden' } : undefined}> Rien d&apos;autre ne demande votre attention.</span> : null}</p>
        {plusBas === null ? null : (
          <button type="button" className="ch-auj__suite" onClick={avancer}>
            {plusBas ? `↓ ${plusBas} ${pluriel(plusBas, 'ligne')} plus bas` : '↑ Revenir en haut'}
          </button>
        )}
      </div>
    </section>
  )
}

// L'heure d'arrivée servie est celle promise au client, pas une estimation : passée au moment de la
// lecture, une équipe pas encore partie ne l'annonce plus. FID2 — en route, le serveur ne la sert que
// tant qu'elle est à venir : la phrase de la maquette, « arrivée vers », est toujours la bonne.
function heurePassee(t, lueA) {
  return Boolean(lueA && t.arrivee_prevue) && t.arrivee_prevue < heureMaroc(lueA)
}

// Heure passée, retour, fin : le dernier fait réel, dans les mots du serveur (`etat_libelle`).
const faitReel = (x) => (x.etat_libelle ? x.etat_libelle[0].toUpperCase() + x.etat_libelle.slice(1) : null)

// `nb_poseurs` nul : une personne seule, pas une équipe. Son genre n'est pas servi : mots neutres.
function etatEquipe(t, lueA) {
  const seul = t.nb_poseurs === null
  if (t.statut === 'sur_site') return `Sur site${t.depuis ? ` depuis ${t.depuis}` : ''}`
  const passee = heurePassee(t, lueA)
  if (!t.arrivee_prevue && faitReel(t)) return faitReel(t)
  if (t.statut === 'pas_parti') {
    if (seul) return passee ? `Arrivée prévue à ${t.arrivee_prevue}, pas encore en route` : 'Pas encore en route'
    return passee ? `Prévue à ${t.arrivee_prevue}, pas encore partie` : 'Pas encore partie'
  }
  if (t.statut === 'rentre') return seul ? 'De retour au dépôt' : 'Rentrée au dépôt'
  return t.arrivee_prevue ? `En route · arrivée vers ${t.arrivee_prevue}` : 'En route'
}

/* FID2 — « Essai de débit à faire » (maquette) : le compte servi (« 1 point à faire ») est nommé par
   la check-list du chantier. Pas lue, ou rien n'y reste : la phrase servie. */
const COMPTE_DE_POINTS = /^\d+ points? à faire$/
function PointAFaire({ id, texte }) {
  const [restent, setRestent] = useState([])
  useEffect(() => {
    let vivant = true
    Promise.resolve().then(() => installationsApi.getChecklist(id))
      .then((r) => { if (vivant) setRestent((r?.data?.items ?? []).filter((i) => !i.fait && i.libelle)) })
      .catch(() => {})
    return () => { vivant = false }
  }, [id])
  if (!restent.length) return <span>{texte}</span>
  const autres = restent.length - 1
  return <span>{restent[0].libelle}{autres ? ` et ${autres} ${pluriel(autres, 'autre')} ${pluriel(autres, 'point')}` : ''} à faire</span>
}

function Equipe({ t, lueA }) {
  // Une pose d'un seul jour ne se compte pas : « pose », pas « pose, jour 1 sur 1 ».
  const rang = entier(t.jour) && entier(t.jours_total) && t.jours_total > 1 ? `jour ${t.jour} sur ${t.jours_total}` : null
  const quoi = [t.chantier || A_RENSEIGNER, minuscule(t.libelle)].filter(Boolean).join(' · ')
  const etat = etatEquipe(t, lueA)
  const ck = t.checklist && entier(t.checklist.faits) && entier(t.checklist.total) && t.checklist.total > 0 ? t.checklist : null
  const series = t.series && entier(t.series.releves) && entier(t.series.attendues) ? t.series : null
  // Équipe arrivée (sur site, rentrée) : la barre et la ligne check-list / photos / séries
  // (maquette, carte Hamza) ; une clé non servie y dit « à renseigner ». Pas encore arrivée (en
  // route, pas partie) : ni barre ni compteurs, mais ce qui l'attend (maquette, carte Youssef).
  const mesures = t.statut === 'sur_site' || t.statut === 'rentre'
  // Verdict 2 (3) — les mesures non servies tiennent en UNE mention : la ligne ne passe plus à deux.
  const manquent = mesures ? [!ck && 'check-list', !entier(t.photos) && 'photos', !series && 'numéros de série'].filter(Boolean) : []
  const faits = [
    mesures && ck && <span key="ck">Check-list <strong>{ck.faits} / {ck.total}</strong></span>,
    mesures && entier(t.photos) && <span key="ph">Photos <strong>{t.photos}</strong></span>,
    mesures && series && <span key="se">Numéros de série <strong>{series.releves} / {series.attendues}</strong></span>,
    manquent.length > 0 && <span key="ar" className="ch-auj__a-renseigner">{enMots(manquent)[0].toUpperCase() + enMots(manquent).slice(1)} {A_RENSEIGNER}</span>,
    t.client_prevenu_a && <span key="cp">Client prévenu à {t.client_prevenu_a}</span>,
    // « 5 points à faire » sous « Check-list 6 / 11 » : le même fait, dit une fois.
    t.a_faire && !COMPTE_DE_POINTS.test(t.a_faire) && <span key="af">{t.a_faire}</span>,
    COMPTE_DE_POINTS.test(t.a_faire ?? '') && !(mesures && ck) && <PointAFaire key="af" id={t.installation_id} texte={t.a_faire} />,
  ].filter(Boolean)
  return (
    <article className="ch-auj__equipe">
      <div className="ch-auj__equipe-tete">
        <span className="ch-auj__initiale" aria-hidden="true">{t.initiale || '·'}</span>
        <div className="ch-auj__ligne-texte">
          <span className="ch-auj__fort">{t.equipe || 'Équipe à renseigner'}{entier(t.nb_poseurs) && t.nb_poseurs > 0 ? ` · ${t.nb_poseurs} ${pluriel(t.nb_poseurs, 'poseur')}` : ''}</span>
          <Link to={fiche(t.installation_id)} state={DEPUIS_ICI} className="ch-auj__detail ch-auj__lien-discret">{quoi}{rang ? <>{t.libelle ? ', ' : ' · '}<span className="ch-auj__insecable">{rang}</span></> : null}</Link>
        </div>
        <span className="ch-auj__etat" data-statut={t.statut} data-long={etat.length > 30 ? 'oui' : undefined}>{etat}</span>
      </div>
      {mesures && ck ? (
        <div className="ch-auj__progression" role="img" aria-label={`Check-list du jour : ${ck.faits} points sur ${ck.total}`}>
          <span style={{ width: `${Math.min(100, Math.round((ck.faits / ck.total) * 100))}%` }} />
        </div>
      ) : mesures ? <div className="ch-auj__progression ch-auj__progression--vide" role="img" aria-label="Check-list du jour : à renseigner" /> : null}
      {faits.length ? <div className="ch-auj__faits">{faits}</div> : null}
    </article>
  )
}

/* ACHT1901 (lot 3, contrat srv-syntheses) — `causes` ⊆ [pluie, vent] : un risque de vent
   SEUL ne porte pas le nuage de pluie. La phrase (`texte`) est servie prête, jamais recomposée ;
   `causes` absent (ancien contrat) = le pictogramme de la maquette. */
const ventSeul = (m) => Array.isArray(m.causes) && m.causes.includes('vent') && !m.causes.includes('pluie')

// Lot 5, D1 — la phrase du Planning : ce compte ne lit pas toute la journée de cette équipe
// (`lecture_partielle`), il ne peut donc pas la dire sans chantier.
const NON_VISIBLE = 'Non visible avec votre compte'
function phraseRestee(e) {
  if (e.statut === 'indisponible') {
    const motif = motifEquipe(e) ? `${motifEquipe(e)}${e.jusquau ? ' inclus' : ''}` : `indisponible, motif ${A_RENSEIGNER}`
    return e.lecture_partielle ? motif[0].toUpperCase() + motif.slice(1) : `Pas de chantier : ${motif}`
  }
  if (e.statut === 'dispo') return e.lecture_partielle ? NON_VISIBLE : 'Pas de chantier aujourd\'hui'
  return faitReel(e) ?? (e.statut === 'rentre' ? 'Rentrée au dépôt' : 'Travail terminé')
}

function Terrain({ terrain, equipes, partielle, meteo, voirPlanning, lueA }) {
  const dehors = new Set(terrain.map((t) => t.equipe))
  const restees = equipes.filter((e) => !dehors.has(e.nom) && ['indisponible', 'dispo', 'rentre', 'terminee'].includes(e.statut))
  return (
    <section className="ch-auj__panneau ch-auj__terrain" aria-label="Sur le terrain aujourd'hui">
      <h2 className="ch-auj__titre">Sur le terrain aujourd&apos;hui</h2>
      {terrain.length === 0 && restees.length === 0 ? <p className="ch-auj__rien">{partielle ? `${NON_VISIBLE}.` : 'Aucune équipe sur le terrain aujourd\'hui.'}</p> : null}
      {/* AU5-4 — à partir de quatre cartes, elles se resserrent pour tenir dans le panneau. */}
      <div className="ch-auj__cartes" data-serre={terrain.length + restees.length > 3 ? 'oui' : undefined}>
      {terrain.map((t) => <Equipe key={`${t.equipe}-${t.installation_id}`} t={t} lueA={lueA} />)}
      {restees.map((e) => (
        <article key={e.equipe_id} className="ch-auj__equipe ch-auj__equipe--libre">
          <div className="ch-auj__equipe-tete">
            <span className="ch-auj__initiale" aria-hidden="true">{e.initiale || '·'}</span>
            <div className="ch-auj__ligne-texte">
              <span className="ch-auj__fort">{e.nom}</span>
              <span className="ch-auj__detail">{phraseRestee(e)}</span>
            </div>
            {voirPlanning ? <Link to={PLANNING} className="ch-auj__lien-action">Voir le planning</Link> : null}
          </div>
        </article>
      ))}
      </div>
      {meteo.length ? (
        <div className="ch-auj__meteo-zone">
          {meteo.map((m) => (
            <p key={`${m.jour}-${m.installation_id}`} className="ch-auj__meteo" data-cause={ventSeul(m) ? 'vent' : 'pluie'}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                {ventSeul(m)
                  ? <path d="M12.8 19.6A2 2 0 1014 16H2M17.5 8a2.5 2.5 0 112 4H2M9.8 4.4A2 2 0 1111 8H2" />
                  : <><path d="M7 18a4 4 0 010-8 5.5 5.5 0 0110.6 1.6A3.3 3.3 0 0117.5 18z" /><path d="M9 21l1-2M13 21l1-2" /></>}
              </svg>
              {m.texte}
            </p>
          ))}
        </div>
      ) : null}
    </section>
  )
}

/* Verdicts 2 et 3 — « prochains jours » : la semaine commence demain, comme la maquette. Une pose
   du jour sans équipe est la première ligne d'« À régler », le reste est « Sur le terrain ».
   Une absence qui se répète est dite une fois, avec son dernier jour ; au bord de la fenêtre
   servie, la fin n'est pas connue : « au moins ». */
const phraseDuJour = (libelle) => { const i = libelle.lastIndexOf(', ') + 2; return i < 2 ? libelle : libelle.slice(0, i) + minuscule(libelle.slice(i)) }
function semaineDe(jours, aujourdhui, equipes) {
  const bord = aujourdhui ? plusJours(aujourdhui, 7) : null
  const absences = new Map()
  const out = []
  for (const j of jours) {
    if (j.date === aujourdhui) continue
    const lignes = []
    for (const l of j.lignes) {
      if (l.installation_id) { lignes.push({ ...l, texte: phraseDuJour(l.libelle) }); continue }
      const cle = `${l.equipe}|${l.libelle}`
      const plage = absences.get(cle)
      if (plage && plusJours(plage.fin, 1) === j.date) { plage.fin = j.date; continue }
      const ligne = { ...l, libelle: sansRedite(l.libelle), plage: { fin: j.date } }
      absences.set(cle, ligne.plage)
      lignes.push(ligne)
    }
    if (lignes.length) out.push({ date: j.date, lignes })
  }
  for (const j of out) for (const l of j.lignes) {
    if (!l.plage) continue
    const connue = equipes.find((e) => e.nom === l.equipe && e.jusquau >= l.plage.fin)?.jusquau
    const fin = connue ?? l.plage.fin
    l.texte = fin === j.date && fin !== bord ? l.libelle : `${l.libelle} jusqu'à ${jourLong(fin)}${!connue && fin === bord ? ' au moins' : ''}`
  }
  return out
}
// Deux chantiers le même jour : c'est celui qui n'a pas commencé qu'on déplace, pas la pose en cours.
const commence = (l) => entier(l.jour_rang) && l.jour_rang > 1
const aDeplacer = (l, lignes) => l.a_deplacer
  && !(commence(l) && lignes.some((o) => o.a_deplacer && o.equipe === l.equipe && !commence(o)))

function Semaine({ jours: servis, aujourdhui, equipes, voirPlanning, technicien }) {
  const jours = semaineDe(servis, aujourdhui, equipes)
  return (
    <section className="ch-auj__panneau ch-auj__semaine" aria-label="Les 7 prochains jours">
      <h2 className="ch-auj__titre">Les 7 prochains jours</h2>
      {jours.length === 0 ? <p className="ch-auj__rien">Rien de prévu sur les 7 prochains jours.</p> : (
        <ul className="ch-auj__jours">
          {jours.map((j) => (
            <li key={j.date}>
              <span className="ch-auj__jour">{jourCourt(j.date)}</span>
              <span className="ch-auj__jour-lignes">
                {j.lignes.map((l, i) => (
                  <span key={`${l.libelle}-${l.equipe}-${i}`} data-chantier={l.installation_id ? 'oui' : undefined}>
                    {i > 0 ? ' · ' : ''}{l.texte}
                    {!technicien && aDeplacer(l, j.lignes) ? <> <strong className="ch-auj__deplacer">(à déplacer)</strong></> : null}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
      {voirPlanning ? <Link to={PLANNING} className="ch-auj__bouton ch-auj__bouton--plein">Ouvrir le planning</Link> : null}
    </section>
  )
}

/* AUJ-1 — la recherche de l'écran tient ce que son champ promet, sans accents ni casse :
   client, ville, référence et équipe de TOUS les chantiers non annulés (clôturés compris),
   numéros de série du parc posé si l'utilisateur peut le lire. Les chantiers déjà servis
   répondent tout de suite ; la liste complète est lue une fois, à la première frappe. */
const mots = (t) => normalise(t).split(/[\s—·,]+/).filter(Boolean)
const MAX_RESULTATS = 8
const SERIE_MIN = 4 // caractères, dont un chiffre : en dessous, ce n'est pas un numéro de série

function chantiersConnus(donnees, liste) {
  const par = new Map()
  const poser = (id, champs, equipe) => {
    if (!id) return
    const c = par.get(id) ?? { id, equipes: new Set() }
    for (const [cle, v] of Object.entries(champs)) if (v && !c[cle]) c[cle] = v
    if (equipe) c.equipes.add(equipe)
    par.set(id, c)
  }
  for (const c of liste) poser(c.id, { client: c.client_nom, ville: c.site_ville, reference: c.reference, statut: c.statut })
  for (const p of donnees.synthese?.positions ?? []) poser(p.installation_id, p)
  for (const l of donnees.a_regler ?? []) poser(l.installation_id, { titre: l.titre, reference: l.reference })
  for (const t of donnees.sur_le_terrain ?? []) poser(t.installation_id, { titre: t.chantier }, t.equipe)
  for (const j of donnees.jours ?? []) for (const l of j.lignes) poser(l.installation_id, { titre: l.libelle }, l.equipe)
  return par
}

function trouver(q, donnees, { liste, series }, voirPlanning) {
  const cherches = mots(q)
  const contient = (...textes) => { const t = normalise(textes.filter(Boolean).join(' ')); return cherches.every((m) => t.includes(m)) }
  const connus = chantiersConnus(donnees, liste)
  const parSerie = new Map(series.map((e) => [e.installation, e]))
  for (const e of series) if (!connus.has(e.installation)) connus.set(e.installation, { id: e.installation, equipes: new Set(), client: e.client_nom, reference: e.installation_reference })
  const chantiers = [...connus.values()]
    .filter((c) => parSerie.has(c.id) || contient(c.client ?? c.titre, c.ville, c.reference, ...c.equipes))
    .map((c) => ({
      cle: `c${c.id}`, vers: fiche(c.id), titre: c.client ? [c.client, c.ville].filter(Boolean).join(' — ') : c.titre || c.reference,
      detail: [c.reference, c.statut && statusLabel(c.statut), ...c.equipes, parSerie.has(c.id) && `n° de série ${parSerie.get(c.id).numero_serie}`].filter(Boolean).join(' · '),
    }))
  const occupees = new Set([...connus.values()].flatMap((c) => [...c.equipes]))
  const libres = (donnees.equipes_sorties?.detail ?? []).filter((e) => e.nom && !occupees.has(e.nom) && contient(e.nom))
    .map((e) => ({ cle: `e${e.nom}`, vers: voirPlanning ? PLANNING : null, titre: e.nom, detail: e.lecture_partielle ? NON_VISIBLE : 'Aucun chantier dans les 7 prochains jours' }))
  return [...libres, ...chantiers]
}

function useSources(q) {
  const [liste, setListe] = useState({ etape: 'attente', lignes: [] })
  const [parc, setParc] = useState({ q: '', lignes: [], panne: false })
  const lue = useRef(false)
  const voitParc = useDroitMetier('equipement_voir')
  const texte = q.trim()
  const actif = texte !== ''
  useEffect(() => {
    if (!actif || lue.current) return
    lue.current = true
    lireToutesLesPages((p) => installationsApi.getInstallations({ annule: 'sans', ...p }))
      .then((lignes) => setListe({ etape: 'lue', lignes }))
      .catch(() => { lue.current = false; setListe({ etape: 'panne', lignes: [] }) })
  }, [actif])
  const serie = voitParc && texte.length >= SERIE_MIN && /\d/.test(texte) ? texte : ''
  useEffect(() => {
    if (!serie) return undefined
    let perime = false
    const minuteur = setTimeout(() => {
      lireToutesLesPages((p) => savApi.getEquipements({ search: serie, ...p }))
        .then((lignes) => { if (!perime) setParc({ q: serie, panne: false, lignes: lignes.filter((e) => e.installation && normalise(e.numero_serie).includes(normalise(serie))) }) })
        .catch(() => { if (!perime) setParc({ q: serie, panne: true, lignes: [] }) })
    }, 250)
    return () => { perime = true; clearTimeout(minuteur) }
  }, [serie])
  const parcAJour = !serie || parc.q === serie
  return {
    voitParc, liste: liste.lignes, series: serie && parcAJour ? parc.lignes : [],
    enCours: (liste.etape !== 'lue' && liste.etape !== 'panne') || !parcAJour,
    panne: liste.etape === 'panne' || Boolean(serie && parcAJour && parc.panne),
  }
}

/* Verdict 3 (5) — « Chercher dans tout l'ERP » cherche le texte DÉJÀ tapé, sous le champ : la
   même recherche que la barre et la palette (`useEntitySearch`), mêmes routes, mêmes droits.
   La palette, elle, s'ouvre toujours vide. */
function ResultatsErp({ terme, onChoisir }) {
  const { groups, loading, failed } = useEntitySearch(terme)
  const { isPathVisible } = useAppVisibility()
  const lignes = groups.flatMap((g) => (ROUTE[g.type] ? g.results ?? [] : []).map((x) => ({ cle: `${g.type}${x.id}`, vers: ROUTE[g.type](x.id), titre: x.label, detail: [g.label, x.sublabel].filter(Boolean).join(' · ') })))
    .filter((x) => isPathVisible(x.vers))
  const etat = terme.length < 2 ? 'Tapez au moins deux lettres.' : loading ? 'Recherche dans tout l’ERP…'
    : failed ? 'La recherche dans tout l’ERP n’a pas abouti. Vérifiez la connexion puis réessayez.'
      : lignes.length ? null : `Rien dans tout l’ERP pour « ${terme} ».`
  return (
    <div role="group" aria-label="Dans tout l’ERP">
      {!loading && lignes.length ? (
        <ul>{lignes.map((x) => <li key={x.cle}><Link to={x.vers} state={DEPUIS_ICI} onClick={onChoisir}><strong>{x.titre}</strong><span>{x.detail}</span></Link></li>)}</ul>
      ) : null}
      <p role="status">{etat}</p>
    </div>
  )
}

function Resultats({ q, resultats, sources, onChoisir }) {
  const [toutLErp, setToutLErp] = useState(false)
  const reste = resultats.length - MAX_RESULTATS
  return (
    <div className="ch-auj__resultats" role="region" aria-label="Résultats de la recherche">
      {resultats.length ? (
        <ul>
          {resultats.slice(0, MAX_RESULTATS).map((x) => (
            <li key={x.cle}>
              {x.vers ? <Link to={x.vers} state={DEPUIS_ICI} onClick={onChoisir}><strong>{x.titre}</strong><span>{x.detail}</span></Link>
                : <p><strong>{x.titre}</strong> · {x.detail}</p>}
            </li>
          ))}
        </ul>
      ) : null}
      <p role="status">
        {sources.enCours ? 'Recherche en cours…' : null}
        {!sources.enCours && !resultats.length ? `Rien ne correspond à « ${q.trim()} ».${sources.voitParc ? ' Un numéro de série se trouve ici une fois le matériel entré au parc posé.' : ''}` : null}
        {!sources.enCours && reste > 0 ? `${reste} ${pluriel(reste, 'autre')} : précisez la recherche.` : null}
        {sources.panne ? ' La recherche est incomplète : une partie des chantiers n’a pas pu être lue.' : null}
      </p>
      <button type="button" aria-expanded={toutLErp} onClick={() => setToutLErp((o) => !o)}>Chercher dans tout l&apos;ERP</button>
      {toutLErp ? <ResultatsErp terme={q.trim()} onChoisir={onChoisir} /> : null}
    </div>
  )
}

function Recherche({ donnees, voirPlanning }) {
  const [q, setQ] = useState('')
  const [ouvert, setOuvert] = useState(false)
  const naviguer = useNavigate()
  const sources = useSources(q)
  const actif = ouvert && q.trim() !== ''
  const resultats = actif ? trouver(q, donnees, sources, voirPlanning) : []
  const fermer = () => { setOuvert(false); setQ('') }
  const surTouche = (e) => {
    if (e.key === 'Escape') fermer()
    if (e.key === 'Enter' && e.target.tagName === 'INPUT' && resultats[0]?.vers) { fermer(); naviguer(resultats[0].vers, { state: DEPUIS_ICI }) }
  }
  return (
    <div className="ch-auj__cherche" onKeyDown={surTouche} onFocus={() => setOuvert(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOuvert(false) }}>
      <ChampRechercheModule valeur={q} onChange={(v) => { setQ(v); setOuvert(true) }}
        libelle={`Rechercher un client, une ville, une référence, une équipe${sources.voitParc ? ' ou un numéro de série' : ''}`}
        placeholder={sources.voitParc ? 'Client, ville, référence ou numéro de série' : 'Client, ville, référence ou équipe'} />
      {actif ? <Resultats q={q} resultats={resultats} sources={sources} onChoisir={fermer} /> : null}
    </div>
  )
}

/* fin-ecrans (Main-N1) — outils du bandeau (maquette Main) : la recherche de l'écran et
   « Tout est à jour », à l'heure RÉELLE du dernier chargement, absent tant qu'elle n'est
   pas connue. Pas de « Nouveau chantier » : décision D8, un chantier naît d'un devis signé. */
function OutilsBandeau({ chargeA, donnees, voirPlanning }) {
  return (<>
    <Recherche donnees={donnees} voirPlanning={voirPlanning} />
    <AJourModule lueA={chargeA} />
  </>)
}

/* Verdict 3 (15) — le bas des tuiles dit toujours quelque chose, comme la maquette : qui ne sort
   pas et pourquoi ; ce qui manque quand aucun chantier n'est prêt. */
function phraseEquipes(eq, terrain) {
  const detail = eq.detail ?? []
  const indispo = detail.filter((e) => e.statut === 'indisponible')
  if (indispo.length) return indispo.map((e) => `${e.nom} : ${motifEquipe(e) || `indisponible, motif ${A_RENSEIGNER}`}`).join(' · ')
  if (eq.total === 0) return eq.lecture_partielle ? NON_VISIBLE : 'Aucune équipe active'
  const libres = detail.filter((e) => e.equipe_id && ['dispo', 'rentre', 'terminee'].includes(e.statut))
  if (!libres.length) return eq.total > 0 && eq.sorties >= eq.total && !eq.lecture_partielle ? 'Toutes les équipes sont sorties' : null
  const de = (garde) => new Set(terrain.filter(garde).map((t) => t.equipe))
  // La tuile s'appelle « Équipes sorties » : les noms seuls, pour tenir en deux lignes.
  const [attendues, revenues] = [de(() => true), de((t) => t.statut === 'rentre')]
  const quoi = (e) => (e.statut !== 'dispo' ? e.statut : revenues.has(e.nom) ? 'rentre' : attendues.has(e.nom) ? 'attendue' : e.lecture_partielle ? 'cachee' : 'libre')
  // T12-AU-3 — « Hamza : rentrée » ne se coupe pas : le dernier nom garde son état sur sa ligne.
  const dire = (es, suite) => (es.length ? `${enMots(es.map((e) => e.nom.replace(/^Équipe /, '')))}${` : ${suite(es.length > 1 ? 's' : '')}`.replaceAll(' ', '\u00a0')}` : null)
  return [['libre', () => 'sans chantier'], ['terminee', () => 'travail terminé'], ['rentre', (s) => `rentrée${s}`], ['attendue', (s) => `pas encore partie${s}`], ['cachee', (s) => `non visible${s} avec votre compte`]]
    .map(([cle, suite]) => dire(libres.filter((e) => quoi(e) === cle), suite)).filter(Boolean).join(' · ')
}

/* AU4-10 — prêt à poser = rien ne manque, daté ou non : les deux listes servies par le même verdict
   que « Prête » au Planning (`prets_a_poser`, `prets_a_dater`), chaque chantier compté une fois, que
   le serveur les serve à part ou déjà réunies. T12-AU-1 — ceux qui attendent une date d'abord : la
   tuile nomme le premier, celui qui demande un geste. `null` : compte non servi. */
function pretsAPoser(s) {
  if (!entier(s.prets_a_poser?.nombre)) return null
  return [...new Map([...(s.prets_a_dater?.chantiers ?? []), ...(s.prets_a_poser.chantiers ?? [])].map((c) => [c.installation_id, c])).values()]
}

function phrasePrets(s, prets) {
  const premier = prets?.[0]
  // Le dossier réseau n'empêche pas « prêt » : il se dit à la place du résumé, pour tenir en deux lignes.
  // Sans date, c'est elle qui se dit d'abord : le geste attendu.
  const sansDate = s.prets_a_dater?.chantiers?.some((c) => c.installation_id === premier?.installation_id)
  if (premier?.avertissement_dossier) return `${premier.client || premier.reference} : ${sansDate ? 'date à fixer' : 'prêt'}, ${minuscule(premier.avertissement_dossier)}`
  if (premier) return `${premier.client || premier.reference} : ${premier.resume ? minuscule(premier.resume) : A_RENSEIGNER}`
  if (!prets) return null
  const avantPose = (s.par_etape ?? []).filter((e) => ['signe', 'materiel_commande', 'planifie'].includes(e.cle)).reduce((n, e) => n + e.nombre, 0)
  if (!avantPose) return 'Aucun chantier à poser'
  // AU6-4 — combien de points manquent à chacun n'est pas servi : la phrase ne compte pas, et nomme
  // les points de « Prêt à poser ? », en deux lignes.
  return `${avantPose} à compléter : acompte, matériel, équipe ou accord du client`
}

export function VueAujourdhui({ donnees, routes = [], onRecharger, chargeA = null }) {
  const role = useSelector((st) => st.auth?.role) || 'normal'
  const permissions = useSelector((st) => st.auth?.permissions)
  const roleNom = useSelector((st) => st.auth?.role_nom)
  const technicien = useEstTechnicien()
  const permis = (chemin) => {
    const nu = chemin.split('?')[0]
    const route = routes.find((r) => r.path === (nu === RECEPTION ? '/chantiers' : nu))
    return Boolean(route) && (!route.roles || estAutoriseEntree(route, role, permissions, roleNom))
  }
  const cible = (geste, id) => {
    const vers = GESTES[geste]
    if (!vers || !id) return null
    const perm = PERM_GESTE[geste]
    if (perm && role !== 'admin' && !(permissions || []).includes(perm)) return null
    const chemin = vers(id)
    return permis(chemin) ? chemin : null
  }
  const s = donnees.synthese || {}
  const eq = donnees.equipes_sorties || {}
  const prets = pretsAPoser(s)
  const encaisser = Object.prototype.hasOwnProperty.call(s, 'a_encaisser') ? s.a_encaisser : undefined
  const voirPlanning = permis(PLANNING)
  const liste = useARegler(donnees, voirPlanning, technicien)
  const plein = useCadrePlein()
  const outils = <OutilsBandeau chargeA={chargeA} donnees={donnees} voirPlanning={voirPlanning} />

  return (
    <div className="ch-auj">
      {/* L5 coque-cadre — en plein cadre, l'en-tête du module dit déjà le titre et la date. */}
      {plein ? <><h1 className="sr-only">Chantiers</h1><DansEnteteModule>{outils}</DansEnteteModule></> : (
        <header className="ch-auj__entete">
          <h1 className="ch-auj__module">Chantiers</h1>
          <span className="ch-auj__date">{donnees.jour_libelle || A_RENSEIGNER}</span>
          <span className="ch-auj__entete-outils">{outils}</span>
        </header>
      )}
      <div className="ch-auj__rangee ch-auj__rangee--haut">
        <EnCours s={s} nb={liste.nb} />
        <Chiffre titre="Équipes sorties" valeur={entier(eq.sorties) ? eq.sorties : null}
          unite={entier(eq.total) ? `${pluriel(eq.sorties, 'équipe')} sur ${eq.total}` : ''} pied={phraseEquipes(eq, donnees.sur_le_terrain ?? [])} />
        <Chiffre titre="Prêts à poser" valeur={prets ? prets.length : null}
          unite={pluriel(prets?.length, 'chantier')}
          pied={phrasePrets(s, prets)} />
        {/* AU4-3 — le serveur compte les étapes dues et non PAYÉES, facturées ou non : le mot est « payées ». */}
        {encaisser !== undefined ? (
          <Chiffre titre="À encaisser" valeur={montant(encaisser?.montant_ttc)} unite="DH"
            pied={entier(encaisser?.nb_etapes) && encaisser.nb_etapes > 0
              ? `${encaisser.nb_etapes} ${pluriel(encaisser.nb_etapes, 'étape')} ${encaisser.nb_etapes > 1 ? 'atteintes' : 'atteinte'}, pas encore ${encaisser.nb_etapes > 1 ? 'payées' : 'payée'}`
              : null} />
        ) : null}
      </div>
      <div className="ch-auj__rangee ch-auj__rangee--bas">
        <ARegler donnees={donnees} liste={liste} cible={cible} onFait={onRecharger} />
        <Terrain terrain={donnees.sur_le_terrain || []} equipes={eq.detail || []} partielle={eq.lecture_partielle === true} meteo={donnees.meteo_a_risque || []}
          voirPlanning={voirPlanning} lueA={chargeA} />
        <Semaine jours={donnees.jours || []} aujourdhui={donnees.date} equipes={eq.detail || []} voirPlanning={voirPlanning} technicien={technicien} />
      </div>
    </div>
  )
}

export default function AujourdhuiChantiers({ config = null }) {
  useDocumentTitle('Chantiers — Aujourd\'hui') // ACHT1402 (T1-8) — titre d'onglet de la maquette
  const [etat, setEtat] = useState({ etape: 'chargement', donnees: null, a: null })
  const affiche = useRef(false)
  const charger = useCallback(() => Promise.resolve()
    .then(() => installationsApi.getChantiersAujourdhui())
    .then((r) => { affiche.current = Boolean(r?.data); setEtat({ etape: 'pret', donnees: r?.data ?? null, a: new Date() }) })
    .catch(() => {
      // Une actualisation ratée ne vide jamais l'écran : la journée affichée et son heure restent.
      if (affiche.current) toast.error('La journée n’a pas pu être actualisée : ce qui est affiché date du dernier chargement.')
      else setEtat({ etape: 'erreur', donnees: null })
    }), [])
  useEffect(() => { charger() }, [charger])
  const badge = etat.donnees?.synthese?.badge_materiel

  return (
    <CoqueChantiers config={config} badgeMateriel={Number.isInteger(badge) ? badge : null}>
      {etat.etape === 'pret' && etat.donnees ? <VueAujourdhui donnees={etat.donnees} routes={config?.routes ?? []} onRecharger={charger} chargeA={etat.a} /> : (
        <div className="ch-auj">
          <p className="ch-auj__etat-page" role={etat.etape === 'erreur' ? 'alert' : 'status'}>
            {etat.etape === 'chargement' ? 'Chargement de la journée…' : 'La journée n\'a pas pu être chargée. Vérifiez la connexion puis réessayez.'}
          </p>
          {etat.etape !== 'chargement' ? (
            <button type="button" className="ch-auj__bouton" onClick={() => { setEtat({ etape: 'chargement', donnees: null }); charger() }}>Réessayer</button>
          ) : null}
        </div>
      )}
    </CoqueChantiers>
  )
}
