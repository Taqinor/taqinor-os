import { useSearchParams } from 'react-router-dom'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../ui'
import { PageHeader } from '../../ui/PageHeader'
import MesRapportsEnregistres from './MesRapportsEnregistres'
import RapportBuilderPage from './RapportBuilderPage'

/* D12 — « Mes rapports » : une seule entrée de menu, deux onglets. L'adresse
   `/reporting/rapport-builder` est conservée ; `?onglet=enregistres` ouvre les
   rapports enregistrés. */

export default function MesRapportsPage() {
  const [params, setParams] = useSearchParams()
  const onglet = params.get('onglet') === 'enregistres' ? 'enregistres' : 'croises'
  return (
    <div className="page">
      <PageHeader title="Mes rapports" subtitle="Rapports croisés et rapports enregistrés." />
      <Tabs value={onglet} onValueChange={(v) => setParams(v === 'croises' ? {} : { onglet: v }, { replace: true })}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="croises">Rapports croisés</TabsTrigger>
          <TabsTrigger value="enregistres">Rapports enregistrés</TabsTrigger>
        </TabsList>
        <TabsContent value="croises"><RapportBuilderPage sansEntete /></TabsContent>
        <TabsContent value="enregistres"><MesRapportsEnregistres /></TabsContent>
      </Tabs>
    </div>
  )
}
