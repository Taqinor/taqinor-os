/* PEM27 — la carte « Ma prise en main ». Dessin : docs/audits/l5-onboarding/maquettes
   (`Main` = bureau, `TelJournee` = « journee », `TelCommercial` = « paliers »). */
import { useEffect, useState, Fragment } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight, Check, ChevronDown, ChevronUp, MessageCircle, Minus, Phone, X,
} from 'lucide-react'
import useEstTelephone from '../../../hooks/useEstTelephone'
import { telHref, waHref } from '../../../lib/contactLinks'
import { fuseauMaroc } from '../../../lib/dateLocale'
import { remettrePlusTard } from './priseEnMainApi'
import usePriseEnMain from './usePriseEnMain'
import {
  PASTILLE_NOUVEAU, PHRASE_VRAI_CLIENT, decompte, estTechnicien, marquerFinVue, poserCarteDoree, surUnVraiClient,
  signalerClic, useActionDoree, useAideOuverte, useFin, heure,
  phraseAConfirmer,
} from './commun'
import { ouFaire } from './nomEcran'
import useFicheExemple from './useFicheExemple'
import GesteAbsent from './GesteAbsent'
import { Nouveaute } from './EtatsDeFin'
import Nouvelles from './Nouvelles'
import { cibleDe, useViser } from './viser'
import { getApiError } from '../../../lib/apiError'
import PastilleEnvoi from '../../installations/terrain/PastilleEnvoi'
import { useFieldOutbox } from '../../installations/offline/useFieldOutbox'

// Jetons du langage v2 (LANGAGE.md), clair puis sombre.
const JETONS = [
  '[--e:#0c1335] dark:[--e:#f3f5fb] [--d:#4a5072] dark:[--d:#a4abcb] [--l:#656b8c] dark:[--l:#8087a9]',
  '[--s:#fff] dark:[--s:#121a3f] [--f:#f5f4f0] dark:[--f:#1a2350] [--p:#ebe9e2] dark:[--p:#2a3566]',
  '[--t:rgba(12,19,53,0.1)] dark:[--t:rgba(255,255,255,0.14)] [--v:#1e7a57] dark:[--v:#3dbe8b]',
  '[--a:#0c1335] dark:[--a:#e2b54a] [--at:#fff] dark:[--at:#0c1335] [--ao:#f0d48a] dark:[--ao:#0c1335]',
  'text-[color:var(--e)] tabular-nums text-left',
].join(' ')
const CARTE = 'rounded-[20px] bg-[var(--s)] shadow-[0_8px_24px_rgba(12,19,53,0.07),0_1px_2px_rgba(12,19,53,0.06)]'
const OR = 'flex h-[52px] w-full flex-none items-center justify-center gap-2 bg-[#e2b54a] px-3 font-bold text-[#0c1335] no-underline shadow-[0_8px_20px_rgba(201,154,43,0.38)]'
const BOUTON = 'flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-0 font-semibold text-[color:var(--e)] no-underline'
const TITRE = 'm-0 font-[family-name:var(--font-display)] tracking-[-0.01em]'

// Heure du Maroc, quelle que soit la base de fuseaux du poste (P94-08).
const format = (instant, options) => new Intl.DateTimeFormat('fr-FR', { timeZone: fuseauMaroc(instant), ...options }).format(instant)
const jour = (instant) => format(instant, { weekday: 'short', day: 'numeric', month: 'short' })

// « 9 h 12 » le jour même, « lun. 4 janv. » ensuite.
function quand(iso, maintenant) {
  const d = new Date(iso)
  if (jour(d) !== jour(maintenant)) return { aujourdhui: false, texte: jour(d) }
  return { aujourdhui: true, texte: heure(iso) }
}

const fait = (g) => g.etat === 'fait'
const dejaSu = (g) => g.etat === 'sait_deja'
// Les gestes comptés d'abord, les « sait déjà » sous la liste.
const ordonnes = (gestes) => [...gestes.filter((g) => !dejaSu(g)), ...gestes.filter(dejaSu)]
// Une ouverture d'écran n'a pas de client à citer.
const client = (g) => (g.cle.startsWith('ouvrir_') ? null : g.preuve?.replace(/\s*\([^)]*\)$/, ''))
const chemin = (g) => g.chemin.replace(/\/:[^/]+/g, '')

// A2-02 — le bouton doré de la carte se signale à l'écran qui la porte.
function LienDore(props) {
  useEffect(poserCarteDoree, [])
  return <Link {...props} />
}
const prenomDe = (nom) => nom.split(' ')[0]
// Ouvrir l'écran d'un geste se signale ; un échec ne gêne pas la navigation.
const ouvrir = (g) => () => signalerClic(g)

function detailDe(g, maintenant) {
  if (dejaSu(g)) {
    const par = g.preuve?.split(',')[0]
    return par ? `Vous savez déjà, ${par[0].toLowerCase()}${par.slice(1)}` : 'Vous savez déjà'
  }
  if (g.attente) return 'Fait, à envoyer'
  if (g.refus) return `À refaire : ${g.refus}`
  if (g.moitie) return g.moitie
  if (!fait(g)) return g.etat === 'nouveau' ? 'Nouveau' : null
  if (!g.fait_le) return 'Fait'
  const q = quand(g.fait_le, maintenant)
  return [`Fait ${q.aujourdhui ? 'à ' : ''}${q.texte}`, client(g)].filter(Boolean).join(' · ')
}

function Pastille({ geste }) {
  const rond = 'box-border flex size-6 flex-none items-center justify-center rounded-full'
  if (fait(geste)) return <span aria-hidden="true" className={`${rond} bg-[var(--v)] text-[color:var(--s)]`}><Check size={14} strokeWidth={3} /></span>
  if (dejaSu(geste)) return <span aria-hidden="true" className={`${rond} bg-[var(--p)] text-[color:var(--d)]`}><Minus size={14} strokeWidth={3} /></span>
  return <span aria-hidden="true" className={`${rond} border-2 border-solid border-[var(--a)]`} />
}

function Ligne({ geste, maintenant }) {
  const detail = detailDe(geste, maintenant)
  return (
    <li className="flex min-h-12 items-center gap-3 py-1">
      <Pastille geste={geste} />
      <span className="min-w-0 flex-1">
        <span className={`block text-sm font-semibold ${dejaSu(geste) ? 'text-[color:var(--d)]' : ''}`}>{geste.titre}</span>
        {detail && <span className={`block text-xs ${fait(geste) ? 'font-semibold text-[color:var(--v)]' : geste.attente || geste.refus || geste.moitie ? 'font-semibold text-[color:var(--d)]' : 'text-[color:var(--l)]'}`}>{detail}</span>}
      </span>
    </li>
  )
}

function Barre({ palier, courant }) {
  const comptes = palier.gestes.filter((g) => !dejaSu(g) && g.etat !== 'nouveau')
  const { dits, total, aEnvoyer, texte } = decompte(palier.gestes)
  return (
    <div role="img" aria-label={`${palier.titre} : ${total ? [`${dits} sur ${total}`, aEnvoyer].filter(Boolean).join(', ') : texte}`} className="flex gap-[5px]">
      {comptes.map((g) => (
        <span key={g.cle} className={`h-1.5 flex-1 rounded-full ${fait(g) ? 'bg-[var(--v)]' : g.cle === courant ? 'bg-[var(--a)]' : 'bg-[var(--p)]'}`} />
      ))}
    </div>
  )
}

// Un palier replié : « Cette semaine · 5 gestes », qui s'ouvre sur sa liste.
function PalierReplie({ palier, maintenant, className, pastille }) {
  const [ouvert, setOuvert] = useState(false)
  const { faits, dits, total, fini, annexe, texte } = decompte(palier.gestes)
  const avec = (debut) => [debut, annexe].filter(Boolean).join(' · ')
  const compte = fini
    ? avec(`${faits} sur ${total}, fait`)
    : pastille || dits || !total ? texte : avec(`${total} ${total > 1 ? 'gestes' : 'geste'}`)
  return (
    <div className={className}>
      <button type="button" aria-expanded={ouvert} onClick={() => setOuvert((v) => !v)}
        className="flex min-h-[46px] w-full items-center gap-2.5 border-0 bg-transparent p-0 text-left text-sm font-semibold text-[color:var(--e)]">
        {pastille && fini && <span aria-hidden="true" className="flex size-[26px] flex-none items-center justify-center rounded-full bg-[var(--v)] text-white"><Check size={15} strokeWidth={3} /></span>}
        <span className="flex-1">{palier.titre}</span>
        <span className={`text-[13px] font-medium ${fini ? 'text-[color:var(--v)]' : 'text-[color:var(--l)]'}`}>{compte}</span>
        <ChevronDown size={16} aria-hidden="true" className={`text-[color:var(--l)] ${ouvert ? 'rotate-180' : ''}`} />
      </button>
      {ouvert && <ul className="m-0 list-none p-0">{ordonnes(palier.gestes).map((g) => <Ligne key={g.cle} geste={g} maintenant={maintenant} />)}</ul>}
    </div>
  )
}

function Contacts({ referent, classe }) {
  const nom = prenomDe(referent.nom)
  const tel = telHref(referent.telephone)
  const wa = waHref(referent.telephone)
  return (
    <>
      {tel && <a href={tel} aria-label={`Appeler ${nom}`} className={`${BOUTON} ${classe}`}><Phone size={15} aria-hidden="true" />Appeler</a>}
      {wa && <a href={wa} target="_blank" rel="noreferrer" aria-label={`Écrire à ${nom} sur WhatsApp`} className={`${BOUTON} ${classe}`}><MessageCircle size={15} aria-hidden="true" />WhatsApp</a>}
    </>
  )
}

// Maquette `TelCommercial` — ce qui attend sur ce téléphone, sous la date de l'hôte (même file qu'en journée).
function EtatEnvoi({ enAttente }) {
  const { online, pending, pendingPhotos, failed, flushing } = useFieldOutbox()
  return (
    <PastilleEnvoi echecs={failed.length} attente={pending + pendingPhotos || enAttente} enCours={flushing} horsLigne={!online}
      className="-mb-0.5 flex items-center gap-1 pl-[52px] text-[13px] leading-4 font-semibold text-[color:var(--d)] data-[etat=tout]:text-[color:var(--v)] [&>svg]:size-3.5 [&>svg]:flex-none" />
  )
}

// La fiche d'exemple se rouvre (ou se crée) d'ici ; rien tant que sa route n'a pas répondu.
function LigneExemple() {
  const navigate = useNavigate()
  const { fiche, creer } = useFicheExemple(true)
  const [refus, setRefus] = useState(null)
  const [enCours, setEnCours] = useState(false)
  if (fiche === undefined) return null

  const classe = `${CARTE} !rounded-[14px] flex min-h-11 w-full items-center justify-between gap-2 border-0 px-3.5 text-left text-sm font-semibold text-[color:var(--e)] no-underline`
  const creerEtOuvrir = async () => {
    setRefus(null)
    setEnCours(true)
    try {
      const creee = await creer()
      navigate(`/crm/leads/${creee.lead}`, { state: { avisExemple: creee.avis } })
    } catch (erreur) {
      setRefus(getApiError(erreur).message)
      setEnCours(false)
    }
  }
  return (
    <>
      {fiche ? (
        <Link to={`/crm/leads/${fiche.lead}`} className={classe}>
          <span>Ma fiche d’exemple</span><span className="text-[color:var(--info)]">Rouvrir</span>
        </Link>
      ) : (
        <button type="button" onClick={creerEtOuvrir} disabled={enCours} className={classe}>Créer ma fiche d’exemple</button>
      )}
      {refus && <p role="alert" className="m-0 text-sm font-semibold text-destructive">{refus}</p>}
    </>
  )
}

/**
 * Carte « Ma prise en main ». Ne rend rien sans accord.
 * @param {string} [prenom] prénom de l'employé (« Bonjour … », bureau)
 * @param {'bureau'|'journee'|'paliers'} [variante] défaut : selon la taille d'écran
 * @param {() => Promise<object>} [lire] source des données (stable)
 * @param {object} [donnees] réponse « moi » que l'hôte a DÉJÀ lue : la carte ne la relit pas
 * @param {string} [ecran] clé du geste que prouve l'ouverture de l'écran hôte
 * @param {Date} [maintenant] « aujourd'hui »
 * @param {boolean} [sansPlusTard] paliers : l'hôte a son propre retour (maquette `TelCommercial`)
 * @param {() => void} [onFermer] prévient l'hôte quand la croix ferme la carte
 */
export default function CartePriseEnMain({ prenom, variante, lire, donnees: lues, ecran, maintenant = new Date(), onFermer, sansPlusTard, ligne, className = '' }) {
  const action = useActionDoree(OR)
  const relues = usePriseEnMain(lues ? null : lire, ecran)
  const donnees = lues ?? relues
  const telephone = useEstTelephone()
  const [repliChoisi, setRepliChoisi] = useState(null)
  const [fermee, setFermee] = useState(false)
  const { absent, viser } = useViser()
  const { fin, retiree } = useFin(donnees)
  const aideOuverte = useAideOuverte()
  useEffect(() => { if (fin && !retiree) marquerFinVue(fin) }, [fin, retiree])
  if (!donnees || fermee || retiree) return null

  const { referent } = donnees
  // A4-14 — un palier sans geste ne s'affiche pas (sauf s'ils le sont tous).
  const remplis = donnees.paliers.filter((p) => p.gestes.length)
  const paliers = remplis.length ? remplis : donnees.paliers
  const tous = paliers.flatMap((p) => p.gestes)
  const aFaire = (g) => (g.etat === 'a_faire' || g.etat === 'nouveau') && !g.attente
  const aEnvoyer = tous.filter((g) => g.attente)
  const geste = tous.find((g) => g.cle === donnees.geste_suivant && aFaire(g)) ?? tous.find(aFaire)
  const palier = paliers.find((p) => p.gestes.includes(geste ?? aEnvoyer[0])) ?? paliers[paliers.length - 1]
  const compte = decompte(palier.gestes)
  const forme = variante ?? (telephone ? 'journee' : 'bureau')
  // Maquette `Geste` — « ? Aide » prend la colonne de la carte.
  if (aideOuverte && forme === 'bureau') return null
  const nouveaux = tous.filter((g) => g.etat === 'nouveau')
  const replie = repliChoisi ?? Boolean(donnees.plus_tard_le)
  const nomReferent = referent ? prenomDe(referent.nom) : null
  const suite = phraseAConfirmer(donnees)
  const aConfirmer = suite && (
    <p role="status" className="m-0 my-2 text-[15px] font-semibold leading-[21px] text-[color:var(--v)]">{suite}</p>
  )

  const plusTard = () => {
    setRepliChoisi(true)
    Promise.resolve(remettrePlusTard()).catch(() => {}) // le repli reste, même hors ligne
  }
  const fermer = () => { setFermee(true); onFermer?.() }
  const croix = (
    <button type="button" aria-label="Fermer la prise en main" onClick={fermer} className={`${BOUTON} size-11 flex-none bg-[var(--f)]`}>
      <X size={18} aria-hidden="true" />
    </button>
  )
  // A-19 — dépliée, la carte dit déjà le geste : AidePosee ne pose alors aucune bande.
  // Pas chez le technicien, dont les repères se règlent sur « Ma journée ».
  const cadre = (contenu, classes, detaillee = false) => (
    <aside aria-label="Ma prise en main" data-variante={forme} data-carte-detaillee={detaillee && !estTechnicien(donnees) ? '' : undefined}
      className={`${JETONS} box-border max-w-full ${classes} ${className}`}>{contenu}</aside>
  )

  // K11 — validée, un geste arrivé depuis : la petite carte seule, ni paliers ni bouton doré.
  if (forme === 'bureau' && donnees.pret && nouveaux.length) {
    return cadre(<Nouveaute donnees={donnees} nouveaux={nouveaux} titre="h2" onPlusTard={fermer} />, 'ml-auto w-[340px]', true)
  }

  // Z10 N-09 — l'état de fin : ni barre, ni geste, ni bouton doré.
  if (fin) {
    return cadre(
      <>
        {forme !== 'paliers' && (
          <div className="flex h-11 items-center gap-2"><h2 className={`${TITRE} flex-1 text-base font-semibold`}>Ma prise en main</h2>{croix}</div>
        )}
        <Nouvelles donnees={donnees} lien />
        <p className="m-0 mt-2 text-[13px] text-[color:var(--d)]">Tout reste sous ? Aide.</p>
      </>, forme === 'paliers' ? '' : `${CARTE} px-3.5 py-2`,
    )
  }

  // Z24 A4-13 — aucune visite à son nom : la carte le dit, sans geste ni bouton vers une journée vide.
  if (donnees.attente) {
    return cadre(
      <>
        {forme !== 'paliers' && (
          <div className="flex h-11 items-center gap-2"><h2 className={`${TITRE} flex-1 text-base font-semibold`}>Ma prise en main</h2>{croix}</div>
        )}
        <p className="m-0 mt-2 text-[13px] text-[color:var(--d)]">{donnees.attente}</p>
        {donnees.a_venir?.length > 0 && (
          <ul aria-label="Vos gestes à venir" className="m-0 mt-2 list-none p-0 text-[13px] text-[color:var(--l)]">
            {donnees.a_venir.map((titre) => <li key={titre} className="py-1">{titre}</li>)}
          </ul>
        )}
        {referent && <p className="m-0 mt-2 text-[13px] font-semibold">Votre référent : {referent.nom}</p>}
      </>, forme === 'paliers' ? '' : `${CARTE} px-3.5 py-2`,
    )
  }

  if (replie) {
    return cadre(
      <>
        <button type="button" aria-expanded="false" onClick={() => setRepliChoisi(false)}
          className="flex h-[52px] w-full items-center gap-2.5 border-0 bg-transparent px-3.5 text-left text-[color:var(--e)]">
          <span className={`${TITRE} flex-1 text-base font-semibold`}>Ma prise en main</span>
          <span className="text-[13px] font-semibold text-[color:var(--d)]">{compte.texte}</span>
          <ChevronDown size={18} aria-hidden="true" />
        </button>
        <Nouvelles donnees={donnees} lien className="mx-2 mb-2" />
        {aConfirmer && <div className="px-3.5">{aConfirmer}</div>}
      </>, CARTE,
    )
  }

  const termine = !geste && !aEnvoyer.length && !aConfirmer && <p className="my-3 text-sm font-semibold text-[color:var(--v)]">Tous vos gestes sont faits.</p>
  const coche = geste && `Se coche tout seul quand ${geste.se_coche_quand}.`
  const faire = (g) => (clic) => { viser(g, clic); ouvrir(g)() }
  // A2-01 — introuvable ici, le bouton doré ne peut rien : le message prend sa place (empilé sous
  // lui, il coupait la liste). Le bouton revient dès que le repère reparaît.
  const introuvable = geste && absent?.cle === geste.cle && !cibleDe(geste) && <GesteAbsent geste={geste} donnees={donnees} />

  if (forme === 'journee') {
    // Une moitié en file se liste quand un autre geste est en cours (sinon elle est dite au-dessus).
    const aDire = (g) => g.attente || (g.moitie && g !== geste)
    const lien = referent && (waHref(referent.telephone) ?? telHref(referent.telephone))
    return cadre(
      <>
        <div className="flex h-11 items-center gap-2">
          <h2 className={`${TITRE} flex-1 text-lg font-semibold`}>Ma prise en main</h2>
          <button type="button" aria-expanded="true" aria-label="Replier Ma prise en main en une ligne" onClick={() => setRepliChoisi(true)}
            className={`${BOUTON} bg-transparent px-2.5 text-[15px] !text-[color:var(--d)]`}>Replier<ChevronUp size={18} aria-hidden="true" /></button>
          {croix}
        </div>
        <Nouvelles donnees={donnees} lien className="mb-2" />
        {aConfirmer}
        <p className="m-0 text-[15px] leading-[22px] text-[color:var(--d)]">{palier.titre} · {compte.total ? <><strong className="text-[color:var(--e)]">{compte.dits}</strong> sur {compte.total}{compte.aEnvoyer && ` · ${compte.aEnvoyer}`}{compte.annexe && ` · ${compte.annexe}`}</> : compte.annexe}</p>
        <div className="mt-1.5"><Barre palier={palier} courant={geste?.cle} /></div>
        {termine}
        {geste && (
          <>
            {geste.refus && <p role="status" className="m-0 mt-2.5 text-[15px] font-bold">À refaire : {geste.refus}</p>}
            {geste.moitie && <p role="status" className="m-0 mt-2.5 text-[15px] font-bold">{geste.moitie}</p>}
            {geste.etat === 'nouveau' && <span className={`${PASTILLE_NOUVEAU} mt-3 self-start`}>Nouveau</span>}
            <h3 className={`${TITRE} mt-3 text-lg font-bold leading-6`}>{geste.titre}</h3>
            <p className="m-0 mt-0.5 text-[15px] leading-[21px]">{geste.pourquoi}</p>
            <p className="m-0 mt-0.5 text-[15px] leading-[21px] text-[color:var(--d)]">{ouFaire(geste)}<br />{coche}</p>
            {surUnVraiClient(geste) ? <p className="m-0 mt-2.5 text-[15px] font-semibold leading-[21px]">{PHRASE_VRAI_CLIENT}</p>
              : introuvable || <LienDore to={chemin(geste)} onClick={faire(geste)} className={`${action} mt-2.5 rounded-2xl text-[17px]`}>Le faire maintenant<ArrowRight size={20} aria-hidden="true" /></LienDore>}
          </>
        )}
        {/* Chaque palier qui attend un envoi liste les siens sous son titre (C11). */}
        {paliers.filter((p) => p.gestes.some(aDire)).sort((a, b) => (b === palier) - (a === palier)).map((p) => (
          <Fragment key={p.cle}>
            {(p !== palier || geste) && <p className="m-0 mt-2.5 text-[15px] leading-[22px] text-[color:var(--d)]">{p === palier ? 'À envoyer' : `${p.titre} · ${decompte(p.gestes).texte}`}</p>}
            <ul className="m-0 mt-1.5 list-none p-0">{p.gestes.filter(aDire).map((g) => <Ligne key={g.cle} geste={g} maintenant={maintenant} />)}</ul>
          </Fragment>
        ))}
        {!estTechnicien(donnees) && <div className="mt-2.5 empty:hidden"><LigneExemple /></div>}
        <div className="mt-2.5 flex gap-2">
          {lien && <a href={lien} target="_blank" rel="noreferrer" className={`${BOUTON} min-h-12 flex-1 !border border-solid border-[var(--t)] bg-[var(--f)] text-[15px]`}>Demander à {nomReferent}</a>}
          <button type="button" onClick={plusTard} className={`${BOUTON} ml-auto min-h-12 bg-transparent px-3 text-[15px] !text-[color:var(--info)]`}>Plus tard</button>
        </div>
      </>, `${CARTE} px-3.5 pb-2 pt-2`, true,
    )
  }

  if (forme === 'paliers') {
    const bloc = `${CARTE} !rounded-2xl px-3.5`
    return cadre(
      <>
        {sansPlusTard && <EtatEnvoi enAttente={aEnvoyer.length} />}
        <Nouvelles donnees={donnees} lien className="!bg-[var(--s)]" />
        {paliers.map((p) => (<Fragment key={p.cle}>{p.cle === 'ensuite' && aConfirmer}{p !== palier || !geste ? <PalierReplie pastille palier={p} maintenant={maintenant} className={bloc} /> : (
          <section aria-label={p.titre} className={`${CARTE} px-3.5 pt-2`}>
            <h2 className={`${TITRE} text-[17px] font-semibold leading-[30px]`}>{p.titre} · {decompte(p.gestes).texte}</h2>
            <ul className="m-0 list-none p-0">
              {ordonnes(p.gestes).map((g) => (g !== geste ? <Ligne key={g.cle} geste={g} maintenant={maintenant} /> : (
                <li key={g.cle} aria-current="step" className="-mx-1.5 rounded-2xl bg-[var(--a)] px-3.5 py-3 text-[color:var(--at)]">
                  <span className="block text-sm font-bold text-[color:var(--ao)]">Le geste en cours</span>
                  {surUnVraiClient(g) ? (
                    <>
                      <span className={`${TITRE} block py-2.5 text-[19px] font-bold leading-[23px]`}>{g.titre}</span>
                      <p className="m-0 mb-2 text-[15px] font-semibold leading-5">{PHRASE_VRAI_CLIENT}</p>
                    </>
                  ) : (
                    <Link to={chemin(g)} onClick={faire(g)} className="flex min-h-11 items-center justify-between gap-2 text-[color:var(--at)] no-underline">
                      <span className={`${TITRE} text-[19px] font-bold leading-[23px]`}>{g.titre}</span>
                      <ArrowRight size={20} aria-hidden="true" className="flex-none" />
                    </Link>
                  )}
                  <p className="m-0 text-[15px] leading-5">À quoi ça sert : {g.pourquoi}</p>
                  <p className="m-0 mt-1.5 text-sm leading-[19px] opacity-80">{coche}<br />{ouFaire(g)}</p>
                  {g.moitie && <p className="m-0 mt-1 text-sm font-bold">{g.moitie}</p>}
                  {introuvable}
                </li>
              )))}
            </ul>
          </section>
        )}</Fragment>))}
        {!paliers.some((p) => p.cle === 'ensuite') && aConfirmer}
        {termine}
        {!estTechnicien(donnees) && <LigneExemple />}
        {referent && (
          <div className="flex items-center gap-2">
            {/* D3 — sans numéro, rien à toucher : son nom en clair, pas un faux bouton. */}
            <span className="flex-1 text-sm font-semibold">{telHref(referent.telephone) ? 'Demander à' : 'Votre référent :'} {nomReferent}</span>
            <Contacts referent={referent} classe={`${CARTE} !rounded-xl px-3 text-sm`} />
          </div>
        )}
        {!sansPlusTard && <button type="button" onClick={plusTard} className={`${BOUTON} self-end bg-transparent px-3 text-sm !text-[color:var(--info)]`}>Plus tard</button>}
      </>, 'flex flex-col gap-1.5', true,
    )
  }

  return cadre(
    <>
      <div className="flex h-11 flex-none items-center gap-2">
        <span className="flex-1 text-[13px] font-semibold text-[color:var(--d)]">Ma prise en main</span>
        <button type="button" onClick={plusTard} className={`${BOUTON} bg-transparent px-3 text-[13px] !text-[color:var(--d)]`}>Plus tard</button>
        {croix}
      </div>
      <h2 className={`${TITRE} mt-0.5 text-2xl font-bold leading-[30px]`}>{prenom ? `Bonjour ${prenom}` : 'Bonjour'}</h2>
      <Nouvelles donnees={donnees} lien className="mt-3 flex-none" />
      {referent && (
        <div className="mt-3 flex flex-none items-center gap-2 rounded-[14px] bg-[var(--f)] px-2 py-2.5">
          <span aria-hidden="true" className="flex size-9 flex-none items-center justify-center rounded-full bg-[var(--a)] text-[13px] font-bold text-[color:var(--ao)]">{nomReferent[0]}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">{nomReferent}</span>
            <span className="block text-xs text-[color:var(--d)]">Votre référent</span>
          </span>
          <Contacts referent={referent} classe="bg-[var(--s)] px-[9px] text-[13px]" />
        </div>
      )}
      {aConfirmer}
      <div className="mt-4 flex items-baseline gap-2.5">
        <h3 className={`${TITRE} flex-1 text-lg font-semibold`}>{palier.titre}</h3>
        <span className="text-[13px] text-[color:var(--d)]">{compte.total ? <><strong className="text-[color:var(--e)]">{compte.dits} sur {compte.total}</strong> {palier.titre.toLowerCase()}{compte.aEnvoyer && ` · ${compte.aEnvoyer}`}{compte.annonce && ` · ${compte.annonce}`}</> : compte.annexe}</span>
      </div>
      <div className="mt-2.5"><Barre palier={palier} /></div>
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 -mx-3">
        <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0">
          {ordonnes(palier.gestes).map((g) => (g !== geste ? <Ligne key={g.cle} geste={g} maintenant={maintenant} /> : (
            <li key={g.cle} aria-current="step" className="-mx-3 my-0.5 flex gap-3 rounded-[14px] p-3 shadow-[inset_0_0_0_2px_var(--a)]">
              <Pastille geste={g} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">{g.titre}</span>
                {g.etat === 'nouveau' && <span className={`${PASTILLE_NOUVEAU} mt-1`}>Nouveau</span>}
                <span className="mt-1 block text-[13px] leading-[1.4] text-[color:var(--d)]">{g.pourquoi}</span>
                <span className="mt-1 block text-xs leading-[1.4] text-[color:var(--l)]">{ligne && g.cle === 'envoyer_whatsapp' ? 'Bouton WhatsApp de la ligne. Se coche tout seul quand vous ouvrez WhatsApp depuis là.' : <>{ouFaire(g)} {coche}</>}</span>
                {g.moitie && <span className="mt-1 block text-[13px] font-semibold">{g.moitie}</span>}
              </span>
            </li>
          )))}
        </ul>
        {termine}
      </div>
      {paliers.filter((p) => p !== palier).map((p) => (
        <PalierReplie key={p.cle} palier={p} maintenant={maintenant} className="max-h-[40%] flex-none overflow-y-auto border-0 border-t border-solid border-[var(--t)]" />
      ))}
      {!estTechnicien(donnees) && !ligne && <div className="mt-2 flex-none empty:hidden"><LigneExemple /></div>}
      {geste && surUnVraiClient(geste) && <p className="m-0 mt-2.5 flex-none text-sm font-semibold">{PHRASE_VRAI_CLIENT}</p>}
      {geste && !surUnVraiClient(geste) && !introuvable && (
        <LienDore to={chemin(geste)} onClick={faire(geste)} className={`${action} mt-2.5 rounded-[14px] text-sm`}>
          {geste.cle.includes('whatsapp') ? <MessageCircle size={18} aria-hidden="true" /> : <ArrowRight size={18} aria-hidden="true" />}
          {geste.titre}
        </LienDore>
      )}
      {introuvable}
    </>,
    'flex h-full w-[400px] flex-col rounded-[22px] bg-[var(--s)] px-5 pb-5 pt-4 shadow-[0_18px_48px_rgba(12,19,53,0.14)]', true,
  )
}
