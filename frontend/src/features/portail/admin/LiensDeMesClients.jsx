import { useSearchParams } from 'react-router-dom'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../../ui'
import ATraiterPortail from './ATraiterPortail'
import LiensEnvoyesAdmin from './LiensEnvoyesAdmin'

// Questions M et S (fondateur, 02/01/2027) — la page de la commerciale : ce que SES clients attendent, puis
// leurs liens, qu'elle envoie et copie sans jamais les couper.
export default function LiensDeMesClients() {
  const [params, setParams] = useSearchParams()
  const onglet = params.get('onglet') === 'liens-envoyes' ? 'liens-envoyes' : 'a-traiter'
  return (
    <div className="ui-root mx-auto flex max-w-6xl flex-col gap-5 p-1">
      <h1 className="font-display text-2xl font-bold tracking-tight">Portail de mes clients</h1>
      <Tabs value={onglet} onValueChange={(o) => setParams({ onglet: o }, { replace: true })}>
        <TabsList className="flex w-full flex-wrap justify-start">
          <TabsTrigger className="min-h-11 sm:min-h-0" value="a-traiter">À traiter</TabsTrigger>
          <TabsTrigger className="min-h-11 sm:min-h-0" value="liens-envoyes">Liens envoyés</TabsTrigger>
        </TabsList>
        <TabsContent value="a-traiter"><ATraiterPortail commerciale /></TabsContent>
        <TabsContent value="liens-envoyes"><LiensEnvoyesAdmin commerciale /></TabsContent>
      </Tabs>
    </div>
  )
}
