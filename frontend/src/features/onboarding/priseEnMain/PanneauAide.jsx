/* PEM32 — le panneau « ? Aide » (maquette `Geste`) : les gestes de l'écran, le
   référent. La page « tous mes gestes » reprend le même panneau, palier par palier. */
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { Check, MessageCircle, Minus, Phone, X } from 'lucide-react'
import { telHref, waHref } from '../../../lib/contactLinks'
import {
  BOUTON, JETONS, PANNEAU, TITRE, aFaire, chemin, heure, jour, prenomDe, useMoi,
} from './commun'
import { signalerOuverture } from './priseEnMainApi'

const surCetEcran = (g, ecran) => Boolean(document.querySelector(`[data-aide="${g.ancre}"]`)) || chemin(g) === ecran

function etatDit(g) {
  if (g.etat === 'sait_deja') return 'Vous savez déjà'
  if (g.etat !== 'fait') return g.etat === 'nouveau' ? 'Nouveau' : 'À faire'
  if (!g.fait_le) return 'Fait'
  return jour(g.fait_le) === jour(new Date().toISOString()) ? `Fait à ${heure(g.fait_le)}` : `Fait ${jour(g.fait_le)}`
}

function Geste({ geste, courant, onAller }) {
  const [ouvert, setOuvert] = useState(false)
  const fait = geste.etat === 'fait'
  const su = geste.etat === 'sait_deja'
  const rond = 'box-border flex size-6 flex-none items-center justify-center rounded-full'
  return (
    <li className={`border-0 border-t border-solid border-[var(--t)] ${courant ? 'rounded-2xl !border-transparent bg-[var(--f)]' : ''}`}>
      <button type="button" aria-expanded={ouvert} aria-current={courant ? 'step' : undefined} onClick={() => setOuvert((v) => !v)}
        className="flex min-h-[69px] w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-2.5 py-2 text-left text-[color:var(--e)]">
        {fait ? <span aria-hidden="true" className={`${rond} bg-[var(--v)] text-[color:var(--s)]`}><Check size={14} strokeWidth={3} /></span>
          : su ? <span aria-hidden="true" className={`${rond} bg-[var(--p)] text-[color:var(--d)]`}><Minus size={14} strokeWidth={3} /></span>
            : <span aria-hidden="true" className={`${rond} border-2 border-solid border-[var(--a)]`} />}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{geste.titre}</span>
          <span className={`block text-xs font-semibold ${fait ? 'text-[color:var(--v)]' : su ? 'text-[color:var(--l)]' : ''}`}>{etatDit(geste)}</span>
        </span>
      </button>
      {ouvert && (
        <div className="px-2.5 pb-2 pl-[46px] text-[13px] text-[color:var(--d)]">
          <p className="m-0">{geste.pourquoi}</p>
          <p className="m-0 mt-1">Se coche tout seul quand {geste.se_coche_quand}.</p>
          <Link to={chemin(geste)} onClick={() => { Promise.resolve(signalerOuverture(geste.cle)).catch(() => {}); onAller?.() }}
            className="inline-flex min-h-11 items-center font-semibold text-[color:var(--info)]">Y aller</Link>
        </div>
      )}
    </li>
  )
}

function Demander({ referent }) {
  const nom = prenomDe(referent.nom)
  const tel = telHref(referent.telephone)
  const wa = waHref(referent.telephone)
  return (
    <div className="mt-auto flex flex-col gap-3 rounded-2xl bg-[var(--f)] p-4">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex size-10 flex-none items-center justify-center rounded-full bg-[var(--a)] text-[13px] font-bold text-[color:var(--at)]">{nom[0]}</span>
        <span>
          <span className="block text-base font-semibold">Demander à {nom}</span>
          <span className="block text-[13px] text-[color:var(--d)]">Votre référent</span>
        </span>
      </div>
      <div className="flex gap-2">
        {tel && <a href={tel} aria-label={`Appeler ${nom}`} className={`${BOUTON} flex-1 bg-[var(--s)]`}><Phone size={15} aria-hidden="true" />Appeler</a>}
        {wa && <a href={wa} target="_blank" rel="noreferrer" aria-label={`Écrire à ${nom} sur WhatsApp`} className={`${BOUTON} flex-1 bg-[var(--s)]`}><MessageCircle size={15} aria-hidden="true" />WhatsApp</a>}
      </div>
    </div>
  )
}

const liste = (gestes, courant, onAller) => (
  <ul className="m-0 list-none p-0">
    {gestes.map((g) => <Geste key={g.cle} geste={g} courant={g.cle === courant} onAller={onAller} />)}
  </ul>
)

export default function PanneauAide({ donnees, ecran, onFermer }) {
  const croix = useRef(null)
  useEffect(() => {
    const avant = document.activeElement
    croix.current?.focus()
    const echap = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) onFermer() }
    document.addEventListener('keydown', echap)
    return () => { document.removeEventListener('keydown', echap); avant?.focus?.() }
  }, [onFermer])

  const tous = donnees.paliers.flatMap((p) => p.gestes)
  const ici = tous.filter((g) => surCetEcran(g, ecran))
  const courant = (ici.find((g) => g.cle === donnees.geste_suivant && aFaire(g)) ?? ici.find(aFaire))?.cle
  const premier = donnees.paliers.find((p) => p.cle === 'aujourd_hui')

  return (
    <aside aria-label="Aide" className={`${JETONS} ${PANNEAU} fixed bottom-4 right-4 top-[88px] z-40 flex w-[384px] max-w-[calc(100vw-2rem)] flex-col overflow-y-auto p-5 !shadow-[0_18px_48px_rgba(12,19,53,0.18)]`}>
      <div className="flex items-center justify-between">
        <h2 className={`${TITRE} text-2xl font-bold`}>? Aide</h2>
        <button ref={croix} type="button" aria-label="Fermer l’aide" onClick={onFermer} className={`${BOUTON} size-11 bg-[var(--f)] !px-0`}><X size={18} aria-hidden="true" /></button>
      </div>
      <div className="mb-2 mt-3 flex items-baseline justify-between gap-2 text-[13px]">
        <h3 className="m-0 text-[13px] font-semibold">Les gestes de cet écran</h3>
        {premier && <span className="text-[color:var(--d)]"><strong className="text-[color:var(--e)]">{premier.faits} sur {premier.total}</strong> aujourd’hui</span>}
      </div>
      {ici.length ? liste(ici, courant, onFermer) : <p className="m-0 text-[13px] text-[color:var(--d)]">Aucun geste sur cet écran.</p>}
      <Link to="/prise-en-main/gestes" onClick={onFermer} className="inline-flex min-h-11 flex-none items-center self-start px-2.5 text-sm font-semibold text-[color:var(--info)] no-underline">Voir tous mes gestes</Link>
      {(donnees.pret || donnees.paliers.some((p) => p.gestes.some((g) => g.etat === 'nouveau'))) && (
        <Link to="/prise-en-main" onClick={onFermer} className="inline-flex min-h-11 flex-none items-center self-start px-2.5 text-sm font-semibold text-[color:var(--info)] no-underline">Voir ma prise en main</Link>
      )}
      {donnees.referent && <Demander referent={donnees.referent} />}
    </aside>
  )
}

export function PageGestes({ lire }) {
  const donnees = useMoi(lire)
  if (donnees === undefined) return <p role="status" className="p-6 text-sm">Chargement…</p>
  if (!donnees) return <Navigate to="/apps" replace />
  return (
    <div className={`${JETONS} ${PANNEAU} mx-auto flex max-w-[640px] flex-col gap-4 p-6`}>
      <h1 className={`${TITRE} text-2xl font-bold`}>Tous mes gestes</h1>
      {donnees.paliers.map((p) => (
        <section key={p.cle} aria-label={p.titre}>
          <h2 className="m-0 mb-2 flex justify-between text-base font-semibold">{p.titre}<span className="text-[13px] text-[color:var(--d)]">{p.faits} sur {p.total}</span></h2>
          {liste(p.gestes, donnees.geste_suivant)}
        </section>
      ))}
      {donnees.referent && <Demander referent={donnees.referent} />}
    </div>
  )
}
