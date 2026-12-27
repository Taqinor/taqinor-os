/* PEM45/46 — les composants partagés des écrans du Directeur. */
import { Link } from 'react-router-dom'
import { SlidersHorizontal, UserPlus, Users } from 'lucide-react'
import { CARTE, LIEN, NOUVEL_EMPLOYE, PAGE, erreursDe, jourAHeure } from './outils'

const RAIL = [
  ['suivi', '/prises-en-main', 'Qui en est où', Users],
  ['nouveau', NOUVEL_EMPLOYE, 'Nouvel employé', UserPlus],
  ['reglages', '/prises-en-main/reglages', 'Réglages', SlidersHorizontal],
]

// Le rail des maquettes `Dir*` : à gauche, en haut sur mobile.
export function Cadre({ actif, children }) {
  return (
    <div className={`${PAGE} flex flex-col gap-4 md:flex-row md:items-start`}>
      <nav aria-label="Prises en main" className={`${CARTE} flex flex-none gap-1 p-1.5 md:w-[76px] md:flex-col`}>
        {RAIL.map((entree) => {
          const [cle, vers, libelle, Icone] = entree
          return (
            <Link key={cle} to={vers} aria-current={actif === cle ? 'page' : undefined}
              className={`flex min-h-[60px] flex-1 flex-col items-center justify-center gap-1 rounded-2xl text-center text-xs font-semibold leading-tight no-underline ${actif === cle ? 'bg-[#0c1335] text-white dark:bg-[#e2b54a] dark:text-[#0c1335] [&>svg]:text-[#e2b54a] dark:[&>svg]:text-[#0c1335]' : 'text-[color:var(--d)]'}`}>
              <Icone size={18} aria-hidden="true" />
              {libelle}
            </Link>
          )
        })}
      </nav>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

export function Erreur({ children }) {
  return children ? <p role="alert" className="m-0 text-[13px] font-semibold text-[#b3261e] dark:text-[#ff9d95]">{children}</p> : null
}

export function Attente({ erreur }) {
  if (!erreur) return <p className="p-6 text-sm">Chargement…</p>
  if (erreur.response?.status === 404) return <p role="alert" className="p-6 text-sm">Cette page n’est pas disponible.</p>
  return <div className="p-6"><Erreur>{erreursDe(erreur).detail ?? 'La lecture n’a pas abouti.'}</Erreur></div>
}

export function Avatar({ nom, discret }) {
  return (
    <span aria-hidden="true" className={`flex size-10 flex-none items-center justify-center rounded-full font-[family-name:var(--font-display)] text-[15px] font-semibold ${discret ? 'bg-[var(--p)] text-[color:var(--d)]' : 'bg-[#0c1335] text-[#e2b54a]'}`}>
      {nom.charAt(0).toUpperCase()}
    </span>
  )
}

export function Interrupteur({ libelle, actif, onChange, disabled }) {
  return (
    <button type="button" role="switch" aria-checked={actif} disabled={disabled} onClick={() => onChange(!actif)}
      className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 border-0 bg-transparent p-0 text-left text-sm font-semibold text-[color:var(--e)]">
      {libelle}
      <span aria-hidden="true" className={`relative h-[26px] w-[46px] flex-none rounded-full ${actif ? 'bg-[#0c1335] dark:bg-[#e2b54a]' : 'bg-[#c9c6bb]'}`}>
        <span className={`absolute top-[3px] size-5 rounded-full bg-white ${actif ? 'left-[23px]' : 'left-[3px]'}`} />
      </span>
    </button>
  )
}

/* Z10 N-15 — « Je l’ai vu faire » est définitif : il se confirme, sur place (aucune boîte). */
export function ConfirmerVuFaire({ nom, disabled, oui, annuler, classe }) {
  return (
    <div role="group" aria-label="Confirmer la validation" className="flex flex-wrap items-center gap-2">
      <p className="m-0 w-full text-[13px]">Vous avez vu {nom} faire ces gestes ? Sa prise en main sera terminée, sans retour possible.</p>
      <button type="button" className={classe} disabled={disabled} onClick={oui}>Oui, je l’ai vu faire</button>
      <button type="button" className={LIEN} disabled={disabled} onClick={annuler}>Annuler</button>
    </div>
  )
}

/* Z10 N-07 — tous les mots laissés, le dernier en tête : aucun n'en écrase un autre.
   `retirer` (le Directeur) ne retire que le dernier. */
export function MotsLaisses({ mots = [], retirer, disabled }) {
  if (!mots.length) return null
  return (
    <ul aria-label="Mots laissés" className="m-0 flex list-none flex-col gap-2 p-0">
      {mots.map((m, i) => (
        <li key={`${m.le}-${m.texte}`} className="border-0 border-t border-solid border-[var(--t)] pt-2">
          <p className="m-0 text-[13px] font-semibold">« {m.texte} »</p>
          <p className="m-0 text-xs text-[color:var(--d)]">{[m.le && jourAHeure(m.le), m.auteur && `par ${m.auteur}`].filter(Boolean).join(', ')}</p>
          {i === 0 && retirer && <button type="button" className={`${LIEN} self-start`} disabled={disabled} onClick={retirer}>Retirer le mot</button>}
        </li>
      ))}
    </ul>
  )
}
