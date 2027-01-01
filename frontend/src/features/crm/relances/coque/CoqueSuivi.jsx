import { Suspense, lazy } from 'react'
import useEstTelephone from '../../../../hooks/useEstTelephone'
import useDocumentTitle from '../../../../hooks/useDocumentTitle'
import BandeauSuivi from './BandeauSuivi'
import RailCrm from './RailCrm'
import AideSuivi from './AideSuivi'
import CompteSuivi from './CompteSuivi'

/* La cloche du cadre de l'ERP, telle quelle : la coque remplace ce cadre au bureau. */
const NotificationBell = lazy(() => import('../../../../components/layout/NotificationBell'))

/* L5S-206 — coque du suivi : fond papier, bandeau flottant, rail, puis les pièces
   blanches de l'écran (`Piece`). Pose la portée des jetons du CRM (`.crm-jetons`).
   Elle remplit la fenêtre : sa route doit être servie hors du cadre de l'ERP sur
   ordinateur (elle porte le repère `main`). Au téléphone : ni bandeau ni rail, le
   cadre de l'ERP (et son `main`) reste, avec son « ? Aide ». Les autres propriétés vont au bandeau ;
   son `titre` est aussi celui de l'onglet du navigateur (L5S-184), au téléphone compris. */
export default function CoqueSuivi({ config, children, actions = null, ...bandeau }) {
  const telephone = useEstTelephone()
  useDocumentTitle(bandeau.titre)
  if (telephone) {
    return (
      <div className="crm-jetons cs-coque" data-cadre="telephone">
        <div className="cs-corps">{children}</div>
      </div>
    )
  }
  return (
    <div className="crm-jetons cs-coque" data-cadre="plein">
      <BandeauSuivi {...bandeau} actions={<>
        {actions}
        <Suspense fallback={null}><NotificationBell /></Suspense>
        <CompteSuivi />
        <AideSuivi />
      </>} />
      <RailCrm config={config} />
      <main className="cs-corps">{children}</main>
    </div>
  )
}
