import { formatMAD } from '../../../lib/format'

// Sous le bouton appuyé, pas en haut de la liste : au téléphone, il y serait hors de l'écran.
export default function CommentPayer({ paiement }) {
  const { virement } = paiement
  return (
    <div role="status" className="flex flex-col gap-1 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
      {virement?.rib ? (
        <>
          <p>
            Montant à virer : <span className="font-medium">{formatMAD(paiement.montant)}</span>
          </p>
          <p>
            À l’ordre de <span className="font-medium">{virement.beneficiaire}</span>
            {virement.banque ? ` (${virement.banque})` : ''}
          </p>
          <p>
            RIB : <span className="break-all font-mono">{virement.rib}</span>
          </p>
          <p>
            Référence à écrire sur le virement : <span className="font-medium">{paiement.reference}</span>
          </p>
        </>
      ) : (
        <p>Contactez-nous pour recevoir les coordonnées bancaires.</p>
      )}
    </div>
  )
}
