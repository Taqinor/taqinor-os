/* PEM45/46 — les composants partagés des écrans du Directeur. */
import { erreursDe } from './outils'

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
