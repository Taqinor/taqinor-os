import { useT } from '../../lien/langueLien'
import { formatDate, formatMAD } from '../../../lib/format'

/* PT-28 — ce qui attend le client, en premier sur la page ; et quand rien ne l'attend, la
   page le dit au lieu de se taire. */
const LIEN = 'inline-flex min-h-11 items-center font-medium underline underline-offset-2'

function Ligne({ tache }) {
  const t = useT()
  if (tache.type === 'signer_devis') {
    return tache.url
      ? <a className={LIEN} href={tache.url}>{t(`Lire et signer le devis ${tache.reference}`)}</a>
      : <span>{t(`Le devis ${tache.reference} est prêt à signer : demandez-nous son lien.`)}</span>
  }
  return (
    <>
      <a className={LIEN} href={`#facture-${tache.id}`}>{t(`Régler la facture ${tache.reference}`)}</a>
      <span className="block text-muted-foreground">
        {t(`${formatMAD(tache.montant)}${tache.date_echeance ? `, avant le ${formatDate(tache.date_echeance)}` : ''}`)}
      </span>
    </>
  )
}

export default function AFaire({ taches }) {
  const t = useT()
  return (
    <section aria-label={t('À faire de votre côté')} className="rounded-lg border border-border bg-card p-4 text-sm">
      <h2 className="text-lg font-semibold">{t('À faire de votre côté')}</h2>
      {taches.length === 0
        ? <p className="mt-1">{t('Rien pour le moment. Vous n’avez aucune action à faire.')}</p>
        : (
          <ul className="mt-1 flex flex-col">
            {taches.map((x) => <li key={`${x.type}-${x.id}`} className="pb-1"><Ligne tache={x} /></li>)}
          </ul>
        )}
    </section>
  )
}
