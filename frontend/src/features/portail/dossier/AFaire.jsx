import { formatDate, formatMAD } from '../../../lib/format'

/* PT-28 — ce qui attend le client, en premier sur la page ; et quand rien ne l'attend, la
   page le dit au lieu de se taire. */
const LIEN = 'inline-flex min-h-11 items-center font-medium underline underline-offset-2'

function Ligne({ tache: t }) {
  if (t.type === 'signer_devis') {
    return t.url
      ? <a className={LIEN} href={t.url}>Lire et signer le devis {t.reference}</a>
      : <span>Le devis {t.reference} est prêt à signer : demandez-nous son lien.</span>
  }
  return (
    <>
      <a className={LIEN} href={`#facture-${t.id}`}>Régler la facture {t.reference}</a>
      <span className="block text-muted-foreground">
        {formatMAD(t.montant)}{t.date_echeance ? `, avant le ${formatDate(t.date_echeance)}` : ''}
      </span>
    </>
  )
}

export default function AFaire({ taches }) {
  return (
    <section aria-label="À faire de votre côté" className="rounded-lg border border-border bg-card p-4 text-sm">
      <h2 className="text-lg font-semibold">À faire de votre côté</h2>
      {taches.length === 0
        ? <p className="mt-1">Rien pour le moment. Vous n’avez aucune action à faire.</p>
        : (
          <ul className="mt-1 flex flex-col">
            {taches.map((t) => <li key={`${t.type}-${t.id}`} className="pb-1"><Ligne tache={t} /></li>)}
          </ul>
        )}
    </section>
  )
}
