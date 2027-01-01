import { ChevronRight } from 'lucide-react'

// L5F-240 — une ligne de la carte « La fiche » qui n'est pas un groupe de champs : Énergie, Le fil.
export default function LigneFiche({ cle, nom, icone, compte, ouverte, onBascule }) {
  const Icone = icone
  return (
    <button
      type="button" className={`lw-fiche-ligne lw-fiche-ligne--${cle}`} data-groupe={cle}
      aria-expanded={ouverte} onClick={onBascule}
    >
      <Icone size={18} strokeWidth={1.8} aria-hidden="true" />
      <span className="lw-fiche-ligne__nom">{nom}</span>
      {compte && <span className="lw-fiche-ligne__compte">{compte}</span>}
      <ChevronRight className="lw-fiche-ligne__chevron" size={18} strokeWidth={1.8} aria-hidden="true" />
    </button>
  )
}
