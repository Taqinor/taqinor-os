// Le tableau des encaissements sur le frame `ui/datatable` : six colonnes au bureau,
// une carte au téléphone. Un paiement rejeté reste visible, barré et nommé.
import { Link } from 'react-router-dom'
import { Ban, Filter, MoreHorizontal, Shuffle, Trash2, Undo2 } from 'lucide-react'
import { Button, DropdownMenuItem, DropdownMenuLabel, StatusPill } from '../../../ui'
import { DataTable } from '../../../ui/datatable'
import MenuActionsLigne from '../../../ui/MenuActionsLigne'
import { formatMAD } from '../../../lib/format'
import { EnTeteTri } from '../gabaritListe'
import { dateCourte } from '../triListe.js'
import { estAnnuleSaisie, estCompte, estRejete } from './vuePaiements.js'

const COLONNES = ['date', 'client', 'facture', 'mode', 'montant', 'actions'].map((id) => ({
  id, header: id, sortable: false, hideable: false, reorderable: false, ...(id === 'montant' ? { align: 'right' } : {}),
}))

const modeDe = (p) => p.mode_display || p.mode || 'Mode non précisé'

function EtatPaiement({ p }) {
  if (estAnnuleSaisie(p)) {
    return <StatusPill tone="neutral" label="Annulé (saisie)" title={p.motif_annulation || 'Saisie annulée'} />
  }
  if (!estRejete(p)) return null
  return (
    <StatusPill tone="danger" className="font-semibold" title={p.motif_rejet || 'Règlement rejeté'}
      label={p.mode === 'cheque' ? 'Chèque rejeté' : 'Rejeté'} />
  )
}

function Montant({ p, decimals }) {
  const texte = formatMAD(p.montant, { decimals })
  return estCompte(p) ? <strong className="font-semibold">{texte}</strong> : <s className="text-muted-foreground">{texte}</s>
}

/** VX231(b) — le nom du client restreint la liste à ses paiements. */
function NomClient({ p, ctx }) {
  if (!p.client || !p.client_nom) return <span className="font-semibold">{p.client_nom || 'Client non renseigné'}</span>
  return (
    <button type="button" onClick={() => ctx.filtrerClient(p.client)} title={`Voir les paiements de ${p.client_nom}`}
      className="a-imprimer max-w-full truncate rounded text-left font-semibold text-foreground hover:underline focus-ring max-md:min-w-11">
      {p.client_nom}
    </button>
  )
}

function LienFacture({ p }) {
  if (!p.facture) return <span className="text-muted-foreground">Sans facture</span>
  return (
    <Link className="text-info hover:underline max-md:inline-flex max-md:min-h-11 max-md:items-center" to={`/ventes/factures?facture=${p.facture}`}>
      {p.facture_reference || `Facture nº ${p.facture}`}
    </Link>
  )
}

function MenuPaiement({ p, ctx }) {
  const corrigeable = ctx.peutEncaisser && estCompte(p)
  return (
    <MenuActionsLigne declencheur={(
      <Button variant="ghost" size="icon" className="max-md:min-w-11" title="Plus d'actions" loading={ctx.suppression === p.id}
        aria-label={`Actions sur le paiement de ${p.client_nom || 'ce client'}, ${formatMAD(p.montant)}`}>
        <MoreHorizontal aria-hidden="true" />
      </Button>
    )}>
      {p.created_by_username && (
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Noté par {p.created_by_username}</DropdownMenuLabel>
      )}
      {p.client && (
        <DropdownMenuItem onSelect={() => ctx.filtrerClient(p.client)}><Filter /> Voir les paiements de ce client</DropdownMenuItem>
      )}
      {corrigeable && (
        <>
          <DropdownMenuItem onSelect={() => ctx.corriger('rejeter', p)} title="Chèque impayé ou virement rejeté"><Ban /> Rejeter</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => ctx.corriger('reaffecter', p)} title="Noté sur la mauvaise facture"><Shuffle /> Réaffecter</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => ctx.corriger('annuler', p)} title="Le paiement sort du payé"><Undo2 /> Annuler (erreur de saisie)</DropdownMenuItem>
        </>
      )}
      {ctx.estDirecteur && (
        <DropdownMenuItem destructive onSelect={() => ctx.supprimer(p)}><Trash2 /> Supprimer</DropdownMenuItem>
      )}
    </MenuActionsLigne>
  )
}

function LigneBureau({ p, ctx }) {
  return (
    <tr>
      <td className="whitespace-nowrap tabular-nums">{dateCourte(p.date_paiement, ctx.aujourdhui) || '—'}</td>
      <td className="max-w-64"><NomClient p={p} ctx={ctx} /></td>
      <td className="whitespace-nowrap"><LienFacture p={p} /></td>
      <td><span className="flex flex-wrap items-center gap-2">{modeDe(p)} <EtatPaiement p={p} /></span></td>
      <td className="ta-right whitespace-nowrap"><Montant p={p} decimals={ctx.decimals} /></td>
      <td className="w-14"><MenuPaiement p={p} ctx={ctx} /></td>
    </tr>
  )
}

function CarteTelephone({ p, ctx }) {
  return (
    <tr>
      <td className="!flex w-full items-center gap-2 !py-2 !text-left">
        <span className="grid min-w-0 flex-1">
          <span className="flex items-center justify-between gap-3">
            <NomClient p={p} ctx={ctx} />
            <span className="shrink-0 tabular-nums"><Montant p={p} decimals={ctx.decimals} /></span>
          </span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <EtatPaiement p={p} />
            <span>{modeDe(p)}, reçu le {dateCourte(p.date_paiement, ctx.aujourdhui) || '—'}</span>
            <LienFacture p={p} />
          </span>
        </span>
        <MenuPaiement p={p} ctx={ctx} />
      </td>
    </tr>
  )
}

export default function TablePaiements({ paiements, tri, onTri, ctx }) {
  const Ligne = ctx.telephone ? CarteTelephone : LigneBureau
  return (
    <DataTable
      data={paiements}
      columns={COLONNES}
      getRowId={(p) => p.id}
      manualSorting
      manualFiltering
      manualPagination
      rowCount={paiements.length}
      pageSize={paiements.length}
      pageSizeOptions={[paiements.length]}
      searchable={false}
      hideToolbar
      hidePagination
      tableClassName="data-table liste-argent"
      tableRole="table"
      aria-label="Encaissements"
      renderHeaderRow={() => (
        <>
          <EnTeteTri cle="date" libelle="Reçu le" tri={tri} onTri={onTri} />
          <EnTeteTri cle="client" libelle="Client" tri={tri} onTri={onTri} />
          <th scope="col">Facture</th>
          <th scope="col">Mode</th>
          <EnTeteTri cle="montant" libelle="Montant" droite tri={tri} onTri={onTri} />
          <th scope="col"><span className="sr-only">Gestes</span></th>
        </>
      )}
      renderRow={(p) => <Ligne key={p.id} p={p} ctx={ctx} />}
    />
  )
}
