// FG43/WR2b — gestes sur plusieurs factures cochées (visible dès une sélection).
import { X } from 'lucide-react'

const BOUTON = 'inline-flex min-h-10 items-center gap-2 rounded-md border border-white/20 px-3 text-sm font-medium text-white transition-colors hover:bg-white/10 disabled:opacity-50'

export default function BarreLotFactures({ lot, gestes }) {
  const { selectedIds, retirees, clearSelection, bulkBusy, BULK_LABELS, handleBulkAction, facturesEncaissables, clientSelectionUnique } = lot
  const { peutEncaisser, peutModifier, peutPdf, wir183Busy, openEncaissementGroupe } = gestes
  const sorties = retirees > 0 && `${retirees} décochée${retirees > 1 ? 's' : ''} : plus à l’écran.`
  if (selectedIds.length === 0 && sorties) {
    return <p role="status" className="mt-3 text-sm text-muted-foreground">{sorties}</p>
  }
  // ADRG128 — un geste de lot par code de route ; aucun droit (Viewer) ⇒ aucune barre.
  if (selectedIds.length === 0 || !(peutModifier || peutPdf || peutEncaisser)) return null
  // ADRG18 — « Émettre » en masse exige `encaisser` (AARG9).
  const permis = (action) => (action === 'emettre' ? peutEncaisser : action === 'generer-pdf' ? peutPdf : peutModifier)
  const s = selectedIds.length > 1 ? 's' : ''
  return (
    <div role="region" aria-label="Actions factures en masse"
      className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-nuit px-4 py-2 text-white shadow-ui-md">
      <div className="text-sm">
        <strong className="tabular-nums">{selectedIds.length}</strong> facture{s} sélectionnée{s}
        {sorties && <span role="status" className="ml-2 opacity-80">{sorties}</span>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {Object.entries(BULK_LABELS).filter(([action]) => permis(action)).map(([action, label]) => (
          <button key={action} type="button" disabled={bulkBusy} onClick={() => handleBulkAction(action)} className={BOUTON}>
            {label}
          </button>
        ))}
        {/* WIR183/ZFAC6 — un seul règlement réparti sur plusieurs factures d'UN client ;
            le bouton désactivé dit pourquoi. */}
        {peutEncaisser && (
          <button type="button" disabled={bulkBusy || wir183Busy || !clientSelectionUnique}
            title={clientSelectionUnique ? undefined
              : facturesEncaissables.length === 0 ? 'Aucune facture sélectionnée n’est encaissable'
                : 'Sélectionnez des factures d’un SEUL client'}
            onClick={openEncaissementGroupe} className={BOUTON}>
            Encaissement groupé
          </button>
        )}
        <button type="button" disabled={bulkBusy} onClick={clearSelection} className={`${BOUTON} border-transparent`}>
          <X className="size-4" /> Désélectionner
        </button>
      </div>
    </div>
  )
}
