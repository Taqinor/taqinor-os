/* PEM31 — l'écran d'accueil de la première connexion (maquette `Bienvenue`).
   Une page ordinaire : on la quitte par le menu, rien ne bloque.
   PEM36 — celui du Technicien, au téléphone (maquette `TelBienvenue`).
   Passé le premier jour, la même adresse montre l'état courant (maquette `TelCommercial`). */
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import {
  ArrowRight, Calendar, CalendarClock, Check, ChevronLeft, CircleHelp, Ellipsis, ListChecks, MessageCircle, Phone,
  Smartphone, SquarePen, Sun, Users, X,
} from 'lucide-react'
import { telHref, waHref } from '../../../lib/contactLinks'
import {
  BOUTON, JETONS, OR, PANNEAU, TITRE, aFaire, chemin, dateDite, estTechnicien, heure, prenomDe, retourDuMetier, signalerClic, useActionDoree, useMoi,
} from './commun'
import { usePourLeCompte } from './acces'
import CartePriseEnMain from './CartePriseEnMain'
import EtatsDeFin from './EtatsDeFin'
import Nouvelles from './Nouvelles'
import PanneauAide from './PanneauAide'
import { remettrePlusTard } from './priseEnMainApi'
import useFicheExemple from './useFicheExemple'
import { surLaFiche, designerDesQuIlParait } from './viser'
import DoreDuJour from './DoreDuJour'
import BoutonAide from '../../installations/terrain/BoutonAide'
import useEstTelephone from '../../../hooks/useEstTelephone'
import { getApiError } from '../../../lib/apiError'
import { ecrireStockage } from '../../../lib/stockageBestEffort'

const ICONES = {
  ouvrir_file_du_jour: ListChecks, noter_appel: Phone,
  envoyer_whatsapp: MessageCircle, fixer_rappel: CalendarClock,
}

// `moi` ne nomme la personne qui a ouvert que dans la preuve d'un « sait déjà ».
function ouvertPar(donnees) {
  for (const g of donnees.paliers.flatMap((p) => p.gestes)) {
    const nom = g.etat === 'sait_deja' && g.preuve?.match(/^Coché par (.+), à l'accord$/)?.[1]
    if (nom) return nom
  }
  return null
}

function Referent({ referent }) {
  const nom = prenomDe(referent.nom)
  const tel = telHref(referent.telephone)
  const wa = waHref(referent.telephone)
  return (
    <div className="mt-9 flex flex-col gap-3 rounded-2xl bg-[var(--s)] p-4 shadow-[0_8px_24px_rgba(12,19,53,0.07)]">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex size-11 flex-none items-center justify-center rounded-full bg-[var(--a)] font-bold text-[color:var(--at)]">{nom[0]}</span>
        <span>
          <span className="block text-base font-semibold">{nom}</span>
          <span className="block text-[13px] text-[color:var(--d)]">{[referent.role, 'votre référent'].filter(Boolean).join(', ')}</span>
        </span>
      </div>
      <div className="flex gap-2">
        {tel && <a href={tel} aria-label={`Appeler ${nom}`} className={`${BOUTON} bg-[var(--f)]`}><Phone size={16} aria-hidden="true" />Appeler</a>}
        {wa && <a href={wa} target="_blank" rel="noreferrer" aria-label={`Écrire à ${nom} sur WhatsApp`} className={`${BOUTON} bg-[var(--f)]`}><MessageCircle size={16} aria-hidden="true" />WhatsApp</a>}
      </div>
    </div>
  )
}

function ReferentTelephone({ referent }) {
  if (!referent) return <p className="m-0 mt-3 rounded-[18px] bg-[var(--s)] p-3.5">Pas de référent désigné : adressez-vous au Directeur.</p>
  const nom = prenomDe(referent.nom)
  const liens = [
    { href: telHref(referent.telephone), Icone: Phone, texte: 'Appeler', dit: `Appeler ${nom}` },
    { href: waHref(referent.telephone), Icone: MessageCircle, texte: 'WhatsApp', dit: `Écrire à ${nom} sur WhatsApp`, target: '_blank' },
  ]
  return (
    <div className="mt-3 rounded-[18px] bg-[var(--s)] px-3.5 pb-3 pt-2.5 shadow-[0_8px_24px_rgba(12,19,53,0.07)]">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex size-10 flex-none items-center justify-center rounded-full bg-[var(--a)] font-bold text-[color:var(--at)]">{nom[0]}</span>
        <span>
          <span className="block text-[17px] font-semibold">{nom}</span>
          <span className="block text-[color:var(--d)]">{['Votre référent', referent.role?.toLowerCase()].filter(Boolean).join(', ')}</span>
        </span>
      </div>
      <div className="mt-2 flex gap-2">
        {liens.filter((l) => l.href).map((l) => (
          <a key={l.texte} href={l.href} target={l.target} rel="noreferrer" aria-label={l.dit}
            className={`${BOUTON} !min-h-12 flex-1 !border !border-solid !border-[rgba(12,19,53,0.14)] bg-[var(--f)] !text-[15px]`}><l.Icone size={17} aria-hidden="true" />{l.texte}</a>
        ))}
      </div>
    </div>
  )
}

function AccueilTechnicien({ donnees, premier, prenom, societe, ouvrir, plusTard, quitter }) {
  const [aide, setAide] = useState(false)
  const action = useActionDoree()
  const maintenant = new Date().toISOString()
  const date = dateDite(maintenant, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const journee = premier.gestes.find((g) => g.cle === 'ouvrir_ma_journee') ?? premier.gestes[0]
  // Portée sur `body` : la coquille enferme la page sous son en-tête et sa barre d'onglets.
  return createPortal(
    <div className={`${JETONS} fixed inset-0 z-[var(--z-overlay)] overflow-y-auto bg-[var(--f)] text-[15px]`}>
      <div className="mx-auto flex min-h-full max-w-[480px] flex-col px-4 pb-4">
        <div className="flex h-16 flex-none items-center gap-1">
          {/* Une seule ligne (maquette) : un nom de société long est coupé, jamais « Prise en main ». */}
          <p className={`${TITRE} flex min-w-0 flex-1 whitespace-pre text-[15px] font-bold text-[color:var(--d)]`}>
            {societe && <span className="truncate">{societe}</span>}<span className="flex-none">{societe ? ' · ' : ''}Prise en main</span>
          </p>
          <button type="button" onClick={() => setAide(true)} className={`${BOUTON} !min-h-12 !border !border-solid !border-[rgba(12,19,53,0.14)] bg-[var(--s)] !text-[15px]`}>
            <span aria-hidden="true" className="flex size-[22px] items-center justify-center rounded-full bg-[var(--a)] text-[13px] font-bold text-[color:var(--at)]">?</span>Aide
          </button>
          <button type="button" aria-label="Fermer l’accueil" onClick={quitter} className={`${BOUTON} size-12 bg-[var(--p)] !px-0`}><X size={20} aria-hidden="true" /></button>
        </div>
        <h1 className={`${TITRE} text-[30px] font-bold leading-[34px] !tracking-[-0.02em]`}>Bienvenue {prenom}</h1>
        <p className="m-0 mt-1 text-[color:var(--d)]">{date[0].toUpperCase() + date.slice(1)} · {heure(maintenant)}</p>
        <ReferentTelephone referent={donnees.referent} />
        <h2 className="m-0 mb-2 mt-3 text-[17px] font-semibold leading-[23px]">Aujourd’hui, {premier.gestes.length} gestes sur votre premier chantier</h2>
        <ol className="m-0 list-none rounded-[18px] bg-[var(--s)] px-3.5 py-0 shadow-[0_8px_24px_rgba(12,19,53,0.07)]">
          {premier.gestes.map((g, i) => (
            <li key={g.cle} className="flex min-h-[60px] items-center gap-3 border-0 border-t border-solid border-[var(--t)] py-1 first:border-t-0">
              <span className="box-border flex size-[30px] flex-none items-center justify-center rounded-full border-2 border-solid border-[#9aa0bb] text-[15px] font-bold">
                {g.etat === 'fait' ? <Check size={16} strokeWidth={3} aria-label="Fait" /> : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-semibold leading-[21px]">{g.titre}</span>
                <span className="block leading-5 text-[color:var(--d)]">{g.pourquoi}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="m-0 mt-3 flex items-start gap-2">
          <Smartphone size={18} aria-hidden="true" className="flex-none text-[color:var(--v)]" />
          {/* « Presque » : quelques gestes demandent le réseau, et l'écran le dit à ce moment-là. */}
          <span><strong className="block">Presque tout marche sans réseau.</strong>Chaque geste se coche tout seul.</span>
        </p>
        <div className="min-h-3 flex-1" />
        <Link to={chemin(journee)} onClick={() => ouvrir(journee)} className={`${action} !rounded-2xl !text-[17px]`}>Ouvrir ma journée<ArrowRight size={18} aria-hidden="true" /></Link>
        <button type="button" onClick={plusTard} className={`${BOUTON} !min-h-12 self-center bg-transparent underline !text-[15px] !text-[color:var(--info)]`}>Plus tard</button>
      </div>
      {aide && <PanneauAide donnees={donnees} ecran={chemin(journee)} onFermer={() => setAide(false)} />}
    </div>, document.body,
  )
}

/* Le premier jour : rien de fait, rien remis à plus tard, et la page jamais vue un autre jour
   (gardé sur ce poste, aucun champ serveur). */
const DEJA_VUE = 'taqinor.priseEnMain.bienvenue.'
function premierJour(donnees, userId) {
  if (donnees.plus_tard_le || donnees.paliers.some((p) => p.faits > 0)) return false
  if (!donnees.paliers[0].gestes.some(aFaire)) return false // tout est déjà su : rien à découvrir
  try {
    const vue = window.localStorage.getItem(DEJA_VUE + userId)
    return !vue || vue === new Date().toDateString()
  } catch { return true }
}

// Maquette `TelCommercial` — les quatre onglets sous le pouce, vers les écrans de l'ERP.
const ONGLETS = [
  { vers: '/activites', texte: 'Ma file', Icone: Sun, ici: true }, { vers: '/crm/leads', texte: 'Leads', Icone: Users },
  { vers: '/calendrier', texte: 'Agenda', Icone: Calendar }, { vers: '/apps', texte: 'Plus', Icone: Ellipsis },
]

/* FB-04 — la commerciale au téléphone (maquette `TelCommercial`) : retour et date en tête, la carte
   qui défile, le bouton doré et les onglets toujours dans la fenêtre. */
function AccueilCommercial({ donnees, date, quitter }) {
  const action = useActionDoree()
  return createPortal(
    <div className={`${JETONS} fixed inset-0 z-[var(--z-overlay)] flex flex-col bg-[var(--f)] text-[15px]`}>
      <header className="mx-auto flex w-full max-w-[480px] flex-none items-center gap-2 px-3 py-2">
        <button type="button" aria-label="Retour" onClick={quitter} className={`${BOUTON} size-11 flex-none !rounded-full bg-[var(--s)] !px-0`}><ChevronLeft size={22} aria-hidden="true" /></button>
        <div className="min-w-0 flex-1">
          <h1 className={`${TITRE} truncate text-xl font-bold leading-6`}>Ma prise en main</h1>
          <p className="m-0 text-sm text-[color:var(--d)]">{date}</p>
        </div>
        <BoutonAide donnees={donnees} />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-2">
        <div className="mx-auto max-w-[480px]">
          <CartePriseEnMain variante="paliers" sansPlusTard donnees={{ ...donnees, plus_tard_le: null }} />
        </div>
      </div>
      <div className="mx-auto w-full max-w-[480px] flex-none px-3 py-2">
        <DoreDuJour donnees={donnees} className={`${action} !rounded-2xl !text-[17px]`} />
      </div>
      <nav aria-label="Navigation principale" className="flex flex-none border-0 border-t border-solid border-[var(--t)] bg-[var(--s)] pb-[env(safe-area-inset-bottom)]">
        {ONGLETS.map((o) => (
          <Link key={o.vers} to={o.vers} className={`flex h-16 flex-1 flex-col items-center justify-center gap-0.5 text-[13px] font-semibold no-underline ${o.ici ? 'text-[color:var(--e)]' : 'text-[color:var(--l)]'}`}>
            <span className={`flex h-7 w-14 items-center justify-center rounded-full ${o.ici ? 'bg-[var(--a)] text-[color:var(--at)]' : ''}`}><o.Icone size={20} aria-hidden="true" /></span>{o.texte}
          </Link>
        ))}
      </nav>
    </div>, document.body,
  )
}

function EtatCourant({ donnees, quitter }) {
  const action = useActionDoree()
  const telephone = useEstTelephone()
  const jourDit = dateDite(new Date().toISOString(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const date = jourDit[0].toUpperCase() + jourDit.slice(1)
  if (telephone && retourDuMetier(donnees).vers === '/crm/relances') {
    return <AccueilCommercial donnees={donnees} date={date} quitter={quitter} />
  }
  return (
    <div className={`${JETONS} mx-auto flex w-full max-w-[480px] flex-col gap-2`}>
      <div>
        <h1 className={`${TITRE} text-2xl font-bold`}>Ma prise en main</h1>
        <p className="m-0 text-sm text-[color:var(--d)]">{date}</p>
      </div>
      {/* Elle est venue la lire : « Plus tard » déjà dit ne la replie pas ici. */}
      <CartePriseEnMain variante="paliers" donnees={{ ...donnees, plus_tard_le: null }} />
      <DoreDuJour donnees={donnees} className={`${action} !rounded-2xl !text-[17px]`} />
    </div>
  )
}

export default function BienvenuePage({ lire }) {
  const navigate = useNavigate()
  const prenom = useSelector((s) => s.auth.user?.first_name)
  const userId = useSelector((s) => s.auth.user?.id)
  const societe = useSelector((s) => s.parametres?.profile?.nom)
  const donnees = usePourLeCompte(useMoi(lire))
  const bienvenue = Boolean(donnees) && premierJour(donnees, userId)
  const exemple = useFicheExemple(bienvenue && !estTechnicien(donnees))
  const [refus, setRefus] = useState(null)
  const [enCours, setEnCours] = useState(false)
  useEffect(() => {
    // `bienvenue` n'est vrai que si la page n'a pas été vue un AUTRE jour : écrire la date du jour suffit.
    // Stockage fermé ou plein : l'écran reste, il redira seulement bienvenue demain.
    if (bienvenue) ecrireStockage('local', DEJA_VUE + userId, new Date().toDateString())
  }, [bienvenue, userId])

  if (donnees === undefined) return <p role="status" className="p-6 text-sm">Chargement…</p>
  if (!donnees) return <Navigate to="/apps" replace />
  const aNouveau = donnees.paliers.some((p) => p.gestes.some((g) => g.etat === 'nouveau'))
  if (donnees.pret || aNouveau) return <EtatsDeFin donnees={donnees} />

  const { referent } = donnees
  const premier = donnees.paliers.find((p) => p.cle === 'aujourd_hui') ?? donnees.paliers[0]
  const aEssayer = premier.gestes.find((g) => g.etat === 'a_faire' || g.etat === 'nouveau') ?? premier.gestes[0]
  const par = ouvertPar(donnees)

  const ouvrir = (g) => signalerClic(g)
  // La fiche d'exemple n'est annoncée que si sa route a répondu.
  const proposee = exemple.fiche !== undefined
  // Z18 A3-01 — sur la fiche ouverte, on montre le geste qui suit celui que l'essai vient de cocher.
  const suivant = premier.gestes.find((g) => g !== aEssayer && g.etat === 'a_faire' && surLaFiche(g))
  const essayer = async () => {
    ouvrir(aEssayer)
    setRefus(null)
    setEnCours(true)
    try {
      const fiche = exemple.fiche ?? await exemple.creer()
      navigate(`/crm/leads/${fiche.lead}`, { state: { avisExemple: fiche.avis } })
      if (suivant) designerDesQuIlParait(suivant)
    } catch (erreur) {
      setRefus(getApiError(erreur).message)
      setEnCours(false)
    }
  }
  const plusTard = () => {
    Promise.resolve(remettrePlusTard()).catch(() => {})
    navigate('/apps')
  }
  if (!bienvenue) return <EtatCourant donnees={donnees} quitter={() => navigate('/apps')} />
  if (estTechnicien(donnees)) {
    return <AccueilTechnicien donnees={donnees} premier={premier} prenom={prenom} societe={societe} ouvrir={ouvrir} plusTard={plusTard} quitter={() => navigate('/apps')} />
  }

  return (
    <div className={`${JETONS} mx-auto flex max-w-[1076px] flex-col gap-4 lg:min-h-[640px] lg:flex-row`}>
      <section aria-labelledby="bienvenue-titre" className="flex flex-col justify-center lg:w-[460px] lg:flex-none lg:pr-7">
        <p className="m-0 text-[13px] font-semibold text-[#8a6a12] dark:text-[#e2b54a]">Prise en main</p>
        <h1 id="bienvenue-titre" className={`${TITRE} mt-2 text-[40px] font-bold leading-[1.08] !tracking-[-0.03em] lg:text-[58px]`}>
          Bienvenue<br />{prenom}
        </h1>
        <p className="m-0 mt-3 text-base leading-[1.55] lg:mt-6 lg:text-lg">
          {societe ? `Bienvenue chez ${societe}. ` : ''}Prenez vos marques à votre rythme{referent ? `, ${prenomDe(referent.nom)} est avec vous` : ''}.
        </p>
        {par && <p className="m-0 mt-2 text-[13px] text-[color:var(--l)]">{par} vous a ouvert cette prise en main.</p>}
        {referent && <Referent referent={referent} />}
        <Nouvelles donnees={donnees} className="mt-4" />
      </section>

      <section aria-labelledby="premiere-journee" className={`${PANNEAU} flex min-w-0 flex-1 flex-col px-5 pb-6 pt-4 lg:px-9 lg:pt-[34px]`}>
        <h2 id="premiere-journee" className={`${TITRE} text-2xl font-semibold`}>
          Votre première journée en {premier.gestes.length} geste{premier.gestes.length > 1 ? 's' : ''}
        </h2>
        <p className="m-0 mt-2 text-sm leading-normal text-[color:var(--d)]">
          Dans l’ordre que vous voulez. Chaque geste se coche tout seul quand vous faites le vrai travail.
        </p>
        <ul className="m-0 mt-2 list-none p-0 lg:mt-[22px]">
          {premier.gestes.map((g) => {
            const Icone = ICONES[g.cle] ?? SquarePen
            return (
              <li key={g.cle} className="flex min-h-[66px] items-center gap-3.5 border-0 border-t border-solid border-[var(--t)] py-1">
                <span aria-hidden="true" className="flex size-10 flex-none items-center justify-center rounded-xl bg-[var(--f)]"><Icone size={18} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold">{g.titre}</span>
                  <span className="block text-[13px] text-[color:var(--d)]">{g.pourquoi}</span>
                </span>
                {(g.etat === 'sait_deja' || g.etat === 'fait') && (
                  <span className="flex h-[26px] flex-none items-center rounded-[9px] bg-[var(--p)] px-2.5 text-[13px] font-semibold text-[color:var(--d)]">
                    {g.etat === 'fait' ? 'Fait' : 'Vous savez déjà'}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
        <div className="min-h-4 flex-1" />
        {proposee ? (
          <>
            {/* Z18 A3-10 — au téléphone, l'action dorée reste dans le premier écran. */}
            <div className="flex flex-col max-lg:sticky max-lg:bottom-0 max-lg:z-10 max-lg:bg-[var(--s)] max-lg:py-2">
              <button type="button" onClick={essayer} disabled={enCours} className={OR}>Essayer sur la fiche d’exemple<ArrowRight size={18} aria-hidden="true" /></button>
            </div>
            {refus && <p role="alert" className="m-0 mt-2 text-center text-[13px] font-semibold text-destructive">{refus}</p>}
            <p className="m-0 mt-2 text-center text-[13px] text-[color:var(--l)]">Une fausse fiche, rien que pour vous. Elle n’entre dans aucun chiffre.</p>
          </>
        ) : (
          <Link to={chemin(aEssayer)} onClick={() => ouvrir(aEssayer)} className={OR}>Commencer<ArrowRight size={18} aria-hidden="true" /></Link>
        )}
        <button type="button" onClick={plusTard} className={`${BOUTON} self-center bg-transparent underline !text-[color:var(--info)]`}>Plus tard, je connais déjà</button>
        <p className="m-0 mt-1 flex items-center justify-center gap-1.5 text-center text-[13px] text-[color:var(--l)]">
          <CircleHelp size={14} aria-hidden="true" />Tout se retrouve sous « ? Aide », en haut de chaque écran.
        </p>
      </section>
    </div>
  )
}
