import { useState } from 'react'
import { useT } from '../../lien/langueLien'
import { formatMAD } from '../../../lib/format'
import { Button } from '../../../ui/Button'

// Banque, ville, compte, clé : lu par groupes comme sur un relevé, copié sans espace. Autre longueur : tel que saisi.
const ribLisible = (rib) => {
  const g = /^(\d{3})(\d{3})(\d{16})(\d{2})$/.exec(rib.replace(/\s/g, ''))
  return g ? g.slice(1).join(' ') : rib
}

/* MAQ-3 (maquette Portail-TelPayer) — chaque valeur du virement se copie d'un appui : un RIB
   de 24 chiffres ne se recopie pas à la main. */
function Champ({ nom, copie, children }) {
  const t = useT()
  const [etat, setEtat] = useState('Copier')
  const copier = () => Promise.resolve().then(() => navigator.clipboard.writeText(copie))
    .then(() => setEtat('Copié'), () => setEtat('Copie impossible'))
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
      <p className="min-w-0 flex-1 basis-40">
        <span className="block text-muted-foreground">{t(nom)}</span>{' '}
        <span className="break-words font-medium">{children}</span>
      </p>
      <Button size="sm" variant="outline" className="min-h-11 shrink-0" aria-live="polite"
        aria-label={`${t(etat)} ${t(nom).replace(/\s*:$/, '')}`} onClick={copier}>{t(etat)}</Button>
    </div>
  )
}

// Sous le bouton appuyé, pas en haut de la liste : au téléphone, il y serait hors de l'écran.
export default function CommentPayer({ paiement }) {
  const t = useT()
  const { virement } = paiement
  if (!virement?.rib) {
    return <p role="status" className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">{t('Contactez-nous pour recevoir les coordonnées bancaires.')}</p>
  }
  return (
    <div role="status" className="flex flex-col divide-y divide-border rounded-md border border-border px-3 text-sm">
      <Champ nom="À l’ordre de" copie={virement.beneficiaire}>
        {virement.beneficiaire}{virement.banque ? ` (${virement.banque})` : ''}
      </Champ>
      <Champ nom="RIB :" copie={virement.rib.replace(/\s/g, '')}>
        <bdi dir="ltr" className="break-all tabular-nums">{ribLisible(virement.rib)}</bdi>
      </Champ>
      <Champ nom="Montant à virer :" copie={String(paiement.montant).replace('.', ',')}>
        <bdi className="tabular-nums">{formatMAD(paiement.montant)}</bdi>
      </Champ>
      <Champ nom="Référence à écrire sur le virement :" copie={paiement.reference}>{paiement.reference}</Champ>
    </div>
  )
}
