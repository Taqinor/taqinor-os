/* PEM31 — l'écran d'accueil de la première connexion (maquette `Bienvenue`).
   Une page ordinaire : on la quitte par le menu, rien ne bloque. */
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import {
  ArrowRight, CalendarClock, CircleHelp, ListChecks, MessageCircle, Phone, SquarePen,
} from 'lucide-react'
import { telHref, waHref } from '../../../lib/contactLinks'
import {
  BOUTON, JETONS, OR, PANNEAU, TITRE, chemin, prenomDe, useMoi,
} from './commun'
import EtatsDeFin from './EtatsDeFin'
import { remettrePlusTard, signalerOuverture } from './priseEnMainApi'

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

export default function BienvenuePage({ lire }) {
  const navigate = useNavigate()
  const prenom = useSelector((s) => s.auth.user?.first_name)
  const societe = useSelector((s) => s.parametres?.profile?.nom)
  const donnees = useMoi(lire)

  if (donnees === undefined) return <p role="status" className="p-6 text-sm">Chargement…</p>
  if (!donnees) return <Navigate to="/apps" replace />
  const aNouveau = donnees.paliers.some((p) => p.gestes.some((g) => g.etat === 'nouveau'))
  if (donnees.pret || aNouveau) return <EtatsDeFin donnees={donnees} />

  const { referent } = donnees
  const premier = donnees.paliers.find((p) => p.cle === 'aujourd_hui') ?? donnees.paliers[0]
  const aEssayer = premier.gestes.find((g) => g.etat === 'a_faire' || g.etat === 'nouveau') ?? premier.gestes[0]
  const par = ouvertPar(donnees)

  const essayer = () => { Promise.resolve(signalerOuverture(aEssayer.cle)).catch(() => {}) }
  const plusTard = () => {
    Promise.resolve(remettrePlusTard()).catch(() => {})
    navigate('/apps')
  }

  return (
    <div className={`${JETONS} mx-auto flex max-w-[1076px] flex-col gap-4 lg:min-h-[640px] lg:flex-row`}>
      <section aria-labelledby="bienvenue-titre" className="flex flex-col justify-center lg:w-[460px] lg:flex-none lg:pr-7">
        <p className="m-0 text-[13px] font-semibold text-[#8a6a12] dark:text-[#e2b54a]">Prise en main</p>
        <h1 id="bienvenue-titre" className={`${TITRE} mt-2 text-[40px] font-bold leading-[1.08] !tracking-[-0.03em] lg:text-[58px]`}>
          Bienvenue<br />{prenom}
        </h1>
        <p className="m-0 mt-6 text-lg leading-[1.55]">
          {societe ? `Bienvenue chez ${societe}. ` : ''}Prenez vos marques à votre rythme{referent ? `, ${prenomDe(referent.nom)} est avec vous` : ''}.
        </p>
        {par && <p className="m-0 mt-2 text-[13px] text-[color:var(--l)]">{par} vous a ouvert cette prise en main.</p>}
        {referent && <Referent referent={referent} />}
      </section>

      <section aria-labelledby="premiere-journee" className={`${PANNEAU} flex min-w-0 flex-1 flex-col px-5 pb-6 pt-7 lg:px-9 lg:pt-[34px]`}>
        <h2 id="premiere-journee" className={`${TITRE} text-2xl font-semibold`}>Votre première journée</h2>
        <p className="m-0 mt-2 text-sm leading-normal text-[color:var(--d)]">
          Dans l’ordre que vous voulez. Chaque geste se coche tout seul quand vous le faites, sur la fiche d’exemple comme sur une vraie.
        </p>
        <ul className="m-0 mt-[22px] list-none p-0">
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
                  <span className="flex h-[26px] flex-none items-center rounded-[9px] bg-[var(--p)] px-2.5 text-xs font-semibold text-[color:var(--d)]">
                    {g.etat === 'fait' ? 'Fait' : 'Vous savez déjà'}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
        <div className="min-h-4 flex-1" />
        <Link to={chemin(aEssayer)} onClick={essayer} className={OR}>Essayer sur la fiche d’exemple<ArrowRight size={18} aria-hidden="true" /></Link>
        <p className="m-0 mt-2 text-center text-[13px] text-[color:var(--l)]">Une fausse fiche, rien que pour vous. Elle n’entre dans aucun chiffre.</p>
        <button type="button" onClick={plusTard} className={`${BOUTON} self-center bg-transparent underline !text-[color:var(--info)]`}>Plus tard, je connais déjà</button>
        <p className="m-0 mt-1 flex items-center justify-center gap-1.5 text-center text-[13px] text-[color:var(--l)]">
          <CircleHelp size={14} aria-hidden="true" />Tout se retrouve sous « ? Aide », en haut de chaque écran.
        </p>
      </section>
    </div>
  )
}
