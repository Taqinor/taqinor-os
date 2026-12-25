import TableauDefilant from '../../../ui/TableauDefilant'
import { TABLEAU_ENVELOPPE, TABLEAU_CLASSE, enTeteTableau } from '../../../pages/installations/approvisionnementShared'

const TITRE = 'Nomenclature vs séries capturées'

/* 0 relevé = rouge, partiel = ambre, complet = vert. */
function tons({ releve, attendu }) {
  if (releve >= attendu) return { ligne: '', compte: 'text-success-text' }
  if (releve === 0) return { ligne: 'bg-destructive/5', compte: 'text-destructive' }
  return { ligne: 'bg-warning/10', compte: 'text-warning-foreground' }
}

/* Numéros de série relevés et attendus : le compte SERVI par le détail du chantier
   (`series_chantier`), le même que la capture et la journée ; rien n'est recompté ici.
   `null` = ce compte ne lit pas les séries ; `undefined` = détail pas encore lu. */
export default function SeriesDuChantier({ series }) {
  if (series === null) {
    return <p className="text-sm text-muted-foreground">Les numéros de série ne sont pas ouverts à votre compte.</p>
  }
  if (!series?.lignes.length) return null
  return (
    <section aria-label={TITRE} className="rounded-lg border border-border p-2">
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{TITRE}</p>
      <TableauDefilant enveloppe={TABLEAU_ENVELOPPE} className={TABLEAU_CLASSE}>
        {enTeteTableau(['Composant', 'Attendu', 'Capturés'])}
        <tbody>
          {series.lignes.map((l) => {
            const ton = tons(l)
            return (
              <tr key={l.produit_id} className={`border-t border-border ${ton.ligne}`}>
                <td className="px-3 py-2">{l.designation}</td>
                <td className="px-3 py-2">{l.attendu}</td>
                <td className="px-3 py-2"><strong className={ton.compte}>{l.releve}/{l.attendu}</strong></td>
              </tr>
            )
          })}
          <tr className="border-t border-border font-semibold">
            <td className="px-3 py-2">Total</td>
            <td className="px-3 py-2">{series.nb_attendus}</td>
            <td className="px-3 py-2">{series.nb_releves}/{series.nb_attendus}</td>
          </tr>
        </tbody>
      </TableauDefilant>
    </section>
  )
}

/* Parc sans ligne à montrer : dit que c'est du parc qu'on parle, jamais des relevés. */
export function ParcSansLigne({ ouvert }) {
  return (
    <p className="text-sm text-muted-foreground">
      {ouvert
        ? 'Parc SAV : aucun équipement pour l’instant. Les numéros relevés sur le chantier y entrent quand l’intervention est terminée.'
        : 'Le parc SAV n’est pas ouvert à votre compte.'}
    </p>
  )
}
