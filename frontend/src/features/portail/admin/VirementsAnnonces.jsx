import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import portailApi from '../../../api/portailApi'
import { formatDate, formatMAD } from '../../../lib/format'
import { DataTable, StatusPill } from '../../../ui'
import EtatChargementAdmin from './EtatChargementAdmin'

/* BUR-5 — ce que les clients disent avoir viré (« J'ai effectué le virement »). Un avis,
   jamais un règlement : il se vérifie en banque et s'enregistre sur la facture. */
const etat = (r) => (r.a_verifier ? 'À vérifier en banque' : 'Traité')
const COLONNES = [
  { id: 'client', header: 'Client', width: 170, accessor: (r) => r.client_nom || '—' },
  {
    id: 'facture', header: 'Facture', width: 170, exportValue: (r) => r.facture_reference, accessor: (r) => r.facture_reference,
    cell: (_v, r) => <Link className="font-medium underline" to={`/ventes/factures?facture=${r.facture}`}>{r.facture_reference}</Link>,
  },
  {
    // Question P — ce que le client avait dit avant de corriger se lit sous le montant.
    id: 'montant', header: 'Montant annoncé', width: 230, accessor: (r) => formatMAD(r.montant),
    exportValue: (r) => [formatMAD(r.montant), ...r.corrections].join(' — '),
    cell: (_v, r) => (
      <span className="flex flex-col whitespace-normal">
        <span>{formatMAD(r.montant)}</span>
        {r.corrections.map((dite) => <span key={dite} className="text-xs text-muted-foreground">{dite}</span>)}
      </span>
    ),
  },
  { id: 'reste', header: 'Reste dû', width: 140, accessor: (r) => formatMAD(r.reste_du) },
  { id: 'date', header: 'Viré le', width: 110, accessor: (r) => formatDate(r.date_virement) },
  {
    id: 'recu', header: 'Reçu', width: 150, accessor: (r) => (r.recu_joint ? 'Joint à la facture' : 'Non joint'),
    cell: (_v, r) => (r.recu ? <a className="font-medium underline" href={r.recu} target="_blank" rel="noreferrer">Voir le reçu</a> : 'Non joint'),
  },
  {
    id: 'etat', header: 'État', width: 180, sortable: false, exportValue: etat,
    cell: (_v, r) => <StatusPill tone={r.a_verifier ? 'warning' : 'success'} label={etat(r)} />,
  },
]

export default function VirementsAnnonces() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const lire = () => portailApi.admin.virementsAnnonces.liste()
    .then((r) => { setRows(r.data); setLoadError(false) })
    .catch(() => setLoadError(true))
    .finally(() => setLoading(false))
  useEffect(() => { lire() }, [])

  return (
    <section className="flex flex-col gap-3" aria-label="Virements annoncés">
      <h2 className="font-display text-lg font-semibold">Virements annoncés</h2>
      <p className="text-sm text-muted-foreground">
        Ce que les clients disent avoir viré. La facture reste due : si l&apos;argent est arrivé,
        enregistrez le règlement sur la facture ; sinon, appelez le client.
      </p>
      <EtatChargementAdmin loading={loading} loadError={loadError} onRetry={() => { setLoading(true); lire() }}
                           erreur="Les virements annoncés n'ont pas pu être chargés. Réessayez.">
        {rows.length === 0 ? <p className="text-sm">Aucun virement annoncé.</p> : (
          <DataTable data={rows} columns={COLONNES} getRowId={(r) => r.id} searchable={false}
                     exportName="virements-annonces" emptyTitle="Aucun virement annoncé" />
        )}
      </EtatChargementAdmin>
    </section>
  )
}
