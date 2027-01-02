import { useT } from '../../lien/langueLien'
import { formatMAD } from '../../../lib/format'

// Sous le bouton appuyé, pas en haut de la liste : au téléphone, il y serait hors de l'écran.
export default function CommentPayer({ paiement }) {
  const t = useT()
  const { virement } = paiement
  return (
    <div role="status" className="flex flex-col gap-1 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
      {virement?.rib ? (
        <>
          <p>
            {t('Montant à virer :')} <span className="font-medium">{formatMAD(paiement.montant)}</span>
          </p>
          <p>
            {t('À l’ordre de')} <span className="font-medium">{virement.beneficiaire}</span>
            {virement.banque ? ` (${virement.banque})` : ''}
          </p>
          <p>
            {t('RIB :')} <span dir="ltr" className="break-all font-mono">{virement.rib}</span>
          </p>
          <p>
            {t('Référence à écrire sur le virement :')} <span className="font-medium">{paiement.reference}</span>
          </p>
        </>
      ) : (
        <p>{t('Contactez-nous pour recevoir les coordonnées bancaires.')}</p>
      )}
    </div>
  )
}
