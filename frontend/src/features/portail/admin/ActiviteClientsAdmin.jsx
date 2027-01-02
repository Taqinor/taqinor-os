import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { History } from 'lucide-react'
import portailApi from '../../../api/portailApi'
import { formatDateTime } from '../../../lib/format'
import { Button, DataTable, EmptyState } from '../../../ui'
import EtatChargementAdmin from './EtatChargementAdmin'

/* ACT-1 — ce que les clients font par leurs liens, en un seul endroit. Un journal à lire : ce
   qui attend un geste sonne dans les notifications, et n'est pas redemandé ici. */
const GESTES = {
  lien_ouvert: 'A ouvert sa page',
  document_ouvert: 'A ouvert un document',
  document_depose: 'A déposé un document',
  virement_annonce: 'A annoncé un virement',
  devis_refuse: 'A refusé un devis',
  devis_a_modifier: 'Demande une modification du devis',
  panne_signalee: 'A signalé un problème',
  message_sav: 'A écrit au service après-vente',
}
const geste = (r) => GESTES[r.geste] ?? r.geste
const VUES = [
  ['Tout', () => true],
  ['Ouvertures', (r) => r.geste === 'lien_ouvert' || r.geste === 'document_ouvert'],
  ['Virements', (r) => r.geste === 'virement_annonce'],
  ['Devis', (r) => r.geste.startsWith('devis_')],
  ['Problèmes', (r) => r.geste === 'panne_signalee' || r.geste === 'message_sav'],
]
const COLONNES = [
  { id: 'quand', header: 'Quand', width: 160, accessor: (r) => r.quand, exportValue: (r) => formatDateTime(r.quand), cell: (_v, r) => formatDateTime(r.quand) },
  { id: 'client_nom', header: 'Client', width: 190, accessor: (r) => r.client_nom || '—' },
  { id: 'geste_dit', header: 'Ce que le client a fait', width: 260, accessor: geste },
  {
    id: 'objet', header: 'Sur quoi', width: 300, accessor: (r) => r.objet,
    cell: (_v, r) => <Link className="font-medium underline" to={r.lien}>{r.objet}</Link>,
  },
]

export default function ActiviteClientsAdmin() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [vue, setVue] = useState(0)
  const lire = () => portailApi.admin.activiteClients.liste()
    .then((r) => { setRows(r.data); setLoadError(false) })
    .catch(() => setLoadError(true))
    .finally(() => setLoading(false))
  useEffect(() => { lire() }, [])

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Ce que vos clients ont fait par leurs liens depuis 90 jours. Rien à cocher ici : ce qui attend
        une réponse arrive dans vos notifications. Pour une page, seule la dernière ouverture est notée.
      </p>
      <EtatChargementAdmin loading={loading} loadError={loadError} onRetry={() => { setLoading(true); lire() }}
                           erreur="L'activité des clients n'a pas pu être chargée. Réessayez.">
        {rows.length === 0 ? (
          <EmptyState icon={History} title="Aucune activité"
                      description="Une ligne paraît ici dès qu'un client ouvre sa page, lit un document, annonce un virement ou signale un problème." />
        ) : (
          <>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer l'activité">
              {VUES.map(([nom, garde], i) => (
                <Button key={nom} size="sm" variant={vue === i ? 'secondary' : 'outline'} className="min-h-11 rounded-full sm:min-h-0"
                        aria-pressed={vue === i} onClick={() => setVue(i)}>{`${nom} · ${rows.filter(garde).length}`}</Button>
              ))}
            </div>
            {/* F4 — la recherche lit row[id de colonne] : le geste en clair est posé sur la ligne. */}
            <DataTable data={rows.filter(VUES[vue][1]).map((r) => ({ ...r, geste_dit: geste(r) }))} columns={COLONNES} exportName="activite-clients"
                       getRowId={(r) => `${r.quand}-${r.geste}-${r.client}-${r.objet}`} emptyTitle="Aucune activité de ce type" />
          </>
        )}
      </EtatChargementAdmin>
    </div>
  )
}
