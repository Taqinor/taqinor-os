import useEstTelephone from '../../../../hooks/useEstTelephone'
import BandeauSuivi from './BandeauSuivi'
import RailCrm from './RailCrm'

/* L5S-206 — coque du suivi : fond papier, bandeau flottant, rail, puis les pièces
   blanches de l'écran (`Piece`). Pose la portée des jetons du CRM (`.crm-jetons`).
   Elle remplit la fenêtre : sa route doit être servie hors du cadre de l'ERP sur
   ordinateur (elle porte le repère `main`). Au téléphone : ni bandeau ni rail, le
   cadre de l'ERP (et son `main`) reste. Les autres propriétés vont au bandeau. */
export default function CoqueSuivi({ config, compteControle = null, children, ...bandeau }) {
  const telephone = useEstTelephone()
  if (telephone) {
    return (
      <div className="crm-jetons cs-coque" data-cadre="telephone">
        <div className="cs-corps">{children}</div>
      </div>
    )
  }
  return (
    <div className="crm-jetons cs-coque" data-cadre="plein">
      <BandeauSuivi {...bandeau} />
      <RailCrm config={config} compteControle={compteControle} />
      <main className="cs-corps">{children}</main>
    </div>
  )
}
