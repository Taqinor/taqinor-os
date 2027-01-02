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
import { useSelector } from 'react-redux'
import { useSearchParams } from 'react-router-dom'
import {
  EmptyState, TooltipProvider, Tabs, TabsList, TabsTrigger, TabsContent,
} from '../../../ui'
import ATraiterPortail from './ATraiterPortail'
import ComptesPortailAdmin from './ComptesPortailAdmin'
import AcceptationsDevisPortailAdmin from './AcceptationsDevisPortailAdmin'
import PaiementsFacturePortailAdmin from './PaiementsFacturePortailAdmin'
import DocumentsClientPortailAdmin from './DocumentsClientPortailAdmin'
import JalonsChantierPortailAdmin from './JalonsChantierPortailAdmin'
import DemandesTicketPortailAdmin from './DemandesTicketPortailAdmin'
import LiensEnvoyesAdmin from './LiensEnvoyesAdmin'
import ActiviteClientsAdmin from './ActiviteClientsAdmin'
import { ongletsPermis } from './ongletsPermis'

const ONGLETS = {
  'a-traiter': { nom: 'À traiter', Ecran: ATraiterPortail },
  comptes: { nom: "Comptes d'accès", Ecran: ComptesPortailAdmin },
  'liens-envoyes': { nom: 'Liens envoyés', Ecran: LiensEnvoyesAdmin },
  activite: { nom: 'Activité des clients', Ecran: ActiviteClientsAdmin },
  'acceptations-devis': { nom: 'Acceptations de devis', Ecran: AcceptationsDevisPortailAdmin },
  'paiements-facture': { nom: 'Paiements de facture', Ecran: PaiementsFacturePortailAdmin },
  'documents-client': { nom: 'Documents client', Ecran: DocumentsClientPortailAdmin },
  'jalons-chantier': { nom: 'Jalons de chantier', Ecran: JalonsChantierPortailAdmin },
  'demandes-ticket': { nom: 'Demandes de ticket', Ecran: DemandesTicketPortailAdmin },
}

export default function PortailAdminPage() {
  // NT-10 — `?onglet=` : la notification « demande d'un client » ouvre SON onglet, y compris
  // quand la page est déjà ouverte. L'adresse porte l'onglet choisi.
  const [searchParams, setSearchParams] = useSearchParams()
  const demande = searchParams.get('onglet')
  const auth = useSelector((s) => s.auth)
  const permis = ongletsPermis(auth)
  const tab = permis.includes(demande) ? demande : permis[0]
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

        {tab ? (
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="flex w-full flex-wrap justify-start">
              {permis.map((o) => <TabsTrigger key={o} value={o} className="min-h-11 sm:min-h-0">{ONGLETS[o].nom}</TabsTrigger>)}
            </TabsList>
            {permis.map((o) => {
              const { Ecran } = ONGLETS[o]
              return <TabsContent key={o} value={o}><Ecran /></TabsContent>
            })}
          </Tabs>
        ) : (
          <EmptyState title="Rien à gérer ici avec votre rôle"
                      description="Cette page demande un droit sur les clients, les ventes, les chantiers ou l'après-vente. Un administrateur peut vous le donner." />
        )}
      </div>
    </TooltipProvider>
  )
}
