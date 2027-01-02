// « Noter un paiement » : on choisit la facture (par montant, client ou référence), puis
// le dialogue de paiement EXISTANT prend la suite. Aucune règle d'argent ici.
import { useEffect, useState } from 'react'
import ventesApi from '../../../api/ventesApi'
import fetchAllPages from '../../../utils/fetchAllPages'
import { formatMAD } from '../../../lib/format'
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../../../ui'
import { AlerteErreur } from '../../../ui/AlertesServeur'
import { RechercheListe } from '../gabaritListe'
import PaiementDialog from '../PaiementDialog'
import { decimalesDe } from '../triListe.js'
import { montantPropose } from '../factureList/factureHelpers.js'
import { facturesAEncaisser } from './vuePaiements.js'

const MONTREES = 20

export default function NoterPaiement({ recherche = '', onFermer, relire }) {
  const [q, setQ] = useState(recherche)
  const [factures, setFactures] = useState(null)
  const [erreur, setErreur] = useState('')
  const [choisie, setChoisie] = useState(null)

  useEffect(() => {
    let vivant = true
    fetchAllPages((page) => ventesApi.getFactures({ page, page_size: 200 }).then((r) => r.data))
      .then((liste) => { if (vivant) setFactures(liste) })
      .catch(() => { if (vivant) setErreur('Impossible de charger les factures. Fermez puis réessayez.') })
    return () => { vivant = false }
  }, [])

  if (choisie) {
    return <PaiementDialog facture={choisie} onOpenChange={(o) => { if (!o) onFermer() }} onSaved={relire} />
  }

  const trouvees = facturesAEncaisser(factures ?? [], q)
  const decimals = decimalesDe(trouvees.map((f) => montantPropose(f)))
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onFermer() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Noter un paiement</DialogTitle>
          <DialogDescription>Choisissez la facture payée. Le montant qui reste à payer sera déjà rempli.</DialogDescription>
        </DialogHeader>
        <RechercheListe valeur={q} onChange={setQ} invite="Montant, client ou facture" className="w-full" />
        <AlerteErreur error={erreur} />
        {!erreur && factures === null && <p role="status" className="text-sm text-muted-foreground">Chargement des factures…</p>}
        {factures !== null && trouvees.length === 0 && (
          <p role="status" className="text-sm text-muted-foreground">Aucune facture à encaisser ne correspond.</p>
        )}
        {trouvees.length > 0 && (
          <ul aria-label="Factures à encaisser" className="-mx-2 grid max-h-96 overflow-y-auto">
            {trouvees.slice(0, MONTREES).map((f) => (
              <li key={f.id} className="border-b border-border last:border-b-0">
                <Button type="button" variant="ghost" onClick={() => setChoisie(f)}
                  className="h-auto min-h-12 w-full justify-between gap-3 px-2 py-2 text-left font-normal">
                  <span className="grid min-w-0">
                    <span className="truncate font-semibold">{f.client_nom || 'Client non renseigné'}</span>
                    <span className="text-xs text-muted-foreground">{f.reference}</span>
                  </span>
                  <span className="shrink-0 tabular-nums">
                    <span className="text-xs text-muted-foreground">reste </span>
                    <strong className="font-semibold">{formatMAD(montantPropose(f), { decimals })}</strong>
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        )}
        {trouvees.length > MONTREES && (
          <p className="text-xs text-muted-foreground">{trouvees.length - MONTREES} autres factures : précisez la recherche.</p>
        )}
      </DialogContent>
    </Dialog>
  )
}
