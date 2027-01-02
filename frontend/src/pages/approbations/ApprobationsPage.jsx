import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../../ui'
import ADecider from './ADecider'
import MesDemandes from './MesDemandes'
import Decidees from './Decidees'
import DelegationsTab from './DelegationsTab'

const ONGLETS = ['a_decider', 'mes_demandes', 'decidees', 'delegations']

/* Boîte d'approbations centralisée (XKB1/ZCTR7-9, L5 H4/H6) : un écran, quatre
   onglets. Les demandes libres sont des demandes comme les autres : elles se
   décident dans « À décider » et se suivent dans « Mes demandes ». */
export default function ApprobationsPage() {
  // Nombre de demandes à décider ; inconnu tant que la file entière n'a pas été
  // lue (jamais un compte d'une liste filtrée).
  const [compte, setCompte] = useState(null)
  const retrait = useCallback(() => setCompte((n) => (n === null ? n : Math.max(0, n - 1))), [])
  // `/approbations?vue=mes_demandes` : le lien d'une notification ouvre l'onglet.
  const [params, setParams] = useSearchParams()
  const onglet = ONGLETS.includes(params.get('vue')) ? params.get('vue') : ONGLETS[0]
  const ouvrir = (vue) => setParams((p) => {
    p.set('vue', vue)
    return p
  }, { replace: true })

  return (
    <div className="page">
      <div className="page-header">
        <h1 className="page-title">Approbations en attente</h1>
        <div className="page-subtitle max-md:hidden">
          Ce qui attend votre décision, le suivi de vos demandes et votre suppléant
          pendant une absence.
        </div>
      </div>

      <Tabs value={onglet} onValueChange={ouvrir}>
        <TabsList className="max-w-full overflow-x-auto">
          <TabsTrigger value="a_decider">{compte === null ? 'À décider' : `À décider (${compte})`}</TabsTrigger>
          <TabsTrigger value="mes_demandes">Mes demandes</TabsTrigger>
          <TabsTrigger value="decidees">Décidées</TabsTrigger>
          <TabsTrigger value="delegations">Délégations</TabsTrigger>
        </TabsList>
        <TabsContent value="a_decider">
          <ADecider onCompte={setCompte} onRetrait={retrait} />
        </TabsContent>
        <TabsContent value="mes_demandes">
          <MesDemandes />
        </TabsContent>
        <TabsContent value="decidees">
          <Decidees />
        </TabsContent>
        <TabsContent value="delegations">
          <DelegationsTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}
