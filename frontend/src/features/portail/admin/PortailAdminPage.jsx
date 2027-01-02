// PACT96-101 — écran ERP interne « Portail client — Administration ».
// ----------------------------------------------------------------------------
// `apps/portail` a un backend entier et testé (comptes d'accès, preuve
// d'acceptation de devis, paiements en ligne, documents client, jalons de
// chantier, demandes de ticket SAV) mais aucun écran ERP ne l'exposait avant
// PACT96 : seul le client final voyait son propre espace self-service
// (`/portail/client`, hors de ce fichier). Une seule route/entrée de nav à
// onglets — chaque ressource est montée par sa propre tâche PACT (même
// patron que `pages/sav/SavParametresPage.jsx`) : chaque tâche suivante
// ajoute SON onglet ici, jamais un re-routage.
import { useSearchParams } from 'react-router-dom'
import {
  TooltipProvider, Tabs, TabsList, TabsTrigger, TabsContent,
} from '../../../ui'
import ComptesPortailAdmin from './ComptesPortailAdmin'
import AcceptationsDevisPortailAdmin from './AcceptationsDevisPortailAdmin'
import PaiementsFacturePortailAdmin from './PaiementsFacturePortailAdmin'
import DocumentsClientPortailAdmin from './DocumentsClientPortailAdmin'
import JalonsChantierPortailAdmin from './JalonsChantierPortailAdmin'
import DemandesTicketPortailAdmin from './DemandesTicketPortailAdmin'
import LiensEnvoyesAdmin from './LiensEnvoyesAdmin'

const ONGLETS = ['comptes', 'liens-envoyes', 'acceptations-devis', 'paiements-facture', 'documents-client', 'jalons-chantier', 'demandes-ticket']

export default function PortailAdminPage() {
  // NT-10 — `?onglet=` : la notification « demande d'un client » ouvre SON onglet, y compris
  // quand la page est déjà ouverte. L'adresse porte l'onglet choisi.
  const [searchParams, setSearchParams] = useSearchParams()
  const demande = searchParams.get('onglet')
  const tab = ONGLETS.includes(demande) ? demande : 'comptes'
  const setTab = (onglet) => setSearchParams((prev) => {
    const suite = new URLSearchParams(prev)
    suite.set('onglet', onglet)
    return suite
  }, { replace: true })

  return (
    <TooltipProvider delayDuration={200}>
      <div className="ui-root mx-auto flex max-w-6xl flex-col gap-5 p-1">
        <header>
          <h1 className="font-display text-2xl font-bold tracking-tight">
            Portail client — Administration
          </h1>
          <p className="text-sm text-muted-foreground">
            Ouvrez ou retirez l'accès d'un client à son espace, et traitez ce
            qu'il y fait : devis signés, paiements, documents, demandes.
          </p>
        </header>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="flex w-full flex-wrap justify-start">
            <TabsTrigger value="comptes">Comptes d'accès</TabsTrigger>
            <TabsTrigger value="liens-envoyes">Liens envoyés</TabsTrigger>
            <TabsTrigger value="acceptations-devis">Acceptations de devis</TabsTrigger>
            <TabsTrigger value="paiements-facture">Paiements de facture</TabsTrigger>
            <TabsTrigger value="documents-client">Documents client</TabsTrigger>
            <TabsTrigger value="jalons-chantier">Jalons de chantier</TabsTrigger>
            <TabsTrigger value="demandes-ticket">Demandes de ticket</TabsTrigger>
          </TabsList>

          <TabsContent value="comptes">
            <ComptesPortailAdmin />
          </TabsContent>
          <TabsContent value="liens-envoyes">
            <LiensEnvoyesAdmin />
          </TabsContent>
          <TabsContent value="acceptations-devis">
            <AcceptationsDevisPortailAdmin />
          </TabsContent>
          <TabsContent value="paiements-facture">
            <PaiementsFacturePortailAdmin />
          </TabsContent>
          <TabsContent value="documents-client">
            <DocumentsClientPortailAdmin />
          </TabsContent>
          <TabsContent value="jalons-chantier">
            <JalonsChantierPortailAdmin />
          </TabsContent>
          <TabsContent value="demandes-ticket">
            <DemandesTicketPortailAdmin />
          </TabsContent>
        </Tabs>
      </div>
    </TooltipProvider>
  )
}
