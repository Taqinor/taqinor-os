import { lazy, Suspense } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import RouteErrorBoundary from '../../../components/RouteErrorBoundary'
import { ADRESSES_CLIENT } from './adresses'
import Attente from './Attente'
import HorsDuClient from './HorsDuClient'

const PAGES = {
  '/dossier/:token': lazy(() => import('../../portail/dossier/DossierClientPage')),
  '/intervention/:token': lazy(() => import('../../../pages/installations/InterventionSuiviPublicPage')),
  '/intervention-rapport/:token': lazy(() => import('../../../pages/installations/InterventionRapportPublicPage')),
  '/suivi/:token': lazy(() => import('../../../pages/sav/TicketSuiviPage')),
  '/e/:token': lazy(() => import('../../../pages/sav/EquipementSignalerPage')),
  '/payer/:token': lazy(() => import('../../../pages/ventes/factureList/PagePaiementPublic')),
  '/acte/:token': lazy(() => import('../../../pages/installations/contrats/ActePublicPage')),
  '/pre-visite/:token': lazy(() => import('../../../pages/visites/PreVisitePublicPage')),
  '/rdv/:token': lazy(() => import('../../../pages/crm/PublicBookingPage')),
  '/ged/signature/:token': lazy(() => import('../../../pages/ged/PublicSignaturePage')),
  '/ged/signataire/:token': lazy(() => import('../../../pages/ged/PublicSignaturePage')),
  '/ged/partage/:token': lazy(() => import('../../../pages/ged/PublicPartagePage')),
  '/ged/depot/:token': lazy(() => import('../../../pages/ged/PublicDepotPage')),
  '/portail/invitation/accepter': lazy(() => import('../../portail/PortailInvitationAccepter')),
}

// Un destinataire d'un circuit a son propre jeton : même page, autre adresse du serveur.
const REGLAGES = { '/ged/signataire/:token': { mode: 'signataire' } }

const routeur = createBrowserRouter([
  ...ADRESSES_CLIENT.map((path) => {
    const Page = PAGES[path]
    return { path, element: <RouteErrorBoundary key={path}><Suspense fallback={<Attente />}><Page {...REGLAGES[path]} /></Suspense></RouteErrorBoundary> }
  }),
  { path: '*', element: <HorsDuClient /> },
])

export default function AppliClient() {
  return <RouterProvider router={routeur} />
}
