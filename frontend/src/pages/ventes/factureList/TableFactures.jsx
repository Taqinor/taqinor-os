// Le tableau des factures sur le frame `ui/datatable` (lignes rendues par FactureRow).
// À côté d'une fiche ouverte il se réduit à trois colonnes ; au téléphone, à des cartes.
import { Checkbox } from '../../../ui'
import { DataTable } from '../../../ui/datatable'
import { EnTeteTri } from '../gabaritListe'
import FactureRow from './FactureRow'

const colonne = (id, header, droite) => ({
  id, header, sortable: false, hideable: false, reorderable: false, ...(droite ? { align: 'right' } : {}),
})
const FACTURE_DT_COLUMNS = [
  colonne('client', 'Client'), colonne('type', 'Type et date'), colonne('etat', 'Où ça en est'),
  colonne('total_ttc', 'Total TTC', true), colonne('reste', 'Reste à payer', true), colonne('actions', 'Gestes'),
]

function EnTetes({ liste, lot, factures, aCote }) {
  const tri = { tri: liste.tri, onTri: liste.trierPar }
  const { selectedIds, setSelectedIds } = lot
  // Dans l'ordre servi, jamais celui du tri affiché : un lot émis garde l'ordre de ses numéros.
  const ids = factures.filter((f) => liste.visibles.includes(f)).map((f) => f.id)
  if (aCote) {
    return (
      <>
        <EnTeteTri cle="client" libelle="Client" {...tri} />
        <th scope="col">État</th>
        <EnTeteTri cle="reste" libelle="Reste à payer" droite {...tri} />
      </>
    )
  }
  return (
    <>
      <th scope="col" className="w-10 !pr-0">
        <Checkbox checked={ids.every((id) => selectedIds.includes(id))}
          onCheckedChange={(v) => setSelectedIds(v ? ids : [])} aria-label="Tout sélectionner" />
      </th>
      <EnTeteTri cle="client" libelle="Client" {...tri} />
      <EnTeteTri cle="date" libelle="Type et date" {...tri} />
      <th scope="col">Où ça en est</th>
      <EnTeteTri cle="total" libelle="Total TTC" droite {...tri} />
      <EnTeteTri cle="reste" libelle="Reste à payer" droite {...tri} />
      <th scope="col"><span className="sr-only">Gestes</span></th>
    </>
  )
}

export default function TableFactures({ liste, lot, ctx }) {
  const { visibles } = liste
  return (
    <DataTable
      data={visibles}
      columns={FACTURE_DT_COLUMNS}
      getRowId={(f) => f.id}
      manualSorting
      manualFiltering
      manualPagination
      rowCount={visibles.length}
      pageSize={visibles.length}
      pageSizeOptions={[visibles.length]}
      searchable={false}
      hideToolbar
      hidePagination
      tableClassName="data-table liste-argent"
      tableRole="table"
      aria-label="Factures"
      renderHeaderRow={() => <EnTetes liste={liste} lot={lot} factures={ctx.factures} aCote={!!ctx.factureOuverteId} />}
      renderRow={(f) => <FactureRow key={f.id} f={f} ctx={ctx} />}
    />
  )
}
