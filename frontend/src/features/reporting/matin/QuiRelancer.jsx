// L5 lot 7 — la seule liste des impayés du matin ; deux étages au téléphone.
import { Link } from 'react-router-dom'
import { formatPhoneMA } from '../../../lib/format'
import { Bloc } from './Etats'
import { jourMois, madExact } from './format'

const RANG = 'grid grid-cols-[1fr_auto] items-center gap-x-3 sm:grid-cols-[1.6fr_1fr_1fr_auto]'
const LIEN = 'inline-block min-h-6 text-foreground underline underline-offset-4'

export default function QuiRelancer({ donnees, aujourdhui, liens, className }) {
  const { lignes = [], nb_clients: nb, montant } = donnees
  const total = `Total en retard, ${nb} client${nb > 1 ? 's' : ''}`
  return (
    <Bloc titre="Qui relancer ?" className={className}
      precision={`impayés en retard, TTC, au ${jourMois(aujourdhui)}, les plus gros d'abord`}>
      {!lignes.length ? <p className="text-sm text-muted-foreground">Aucun impayé en retard.</p> : (
        <table className="block w-full text-sm">
          <thead className="hidden text-left text-xs text-muted-foreground sm:block">
            <tr className={`${RANG} border-b border-border py-2`}>
              <th scope="col" className="font-medium">Client</th>
              <th scope="col" className="font-medium">Plus ancien retard</th>
              <th scope="col" className="font-medium">Téléphone</th>
              <th scope="col" className="w-32 text-right font-medium">En retard, TTC</th>
            </tr>
          </thead>
          <tbody className="block">
            {lignes.map((l) => (
              <tr key={l.client_id} className={`${RANG} border-b border-border py-1.5`}>
                <td className="min-w-0">
                  {liens.ventes
                    ? <Link to={`/ventes/relances?client=${l.client_id}`} className={LIEN}>{l.client}</Link>
                    : l.client}
                </td>
                <td className="text-xs text-destructive max-sm:col-start-1 max-sm:row-start-2">
                  <span aria-hidden="true">● </span>{`${l.jours_retard} jour${l.jours_retard > 1 ? 's' : ''}`}
                </td>
                <td className="max-sm:col-start-2 max-sm:row-start-2 max-sm:text-right">
                  {l.telephone && <a href={`tel:${l.telephone}`} className={LIEN}>{formatPhoneMA(l.telephone)}</a>}
                </td>
                <td className="num w-32 whitespace-nowrap text-right max-sm:col-start-2 max-sm:row-start-1 max-sm:w-auto">
                  {madExact(l.montant)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="block">
            <tr className="flex items-center justify-between gap-3 pt-2 font-semibold">
              <td>
                {liens.balance
                  ? <Link to="/reporting/balance-agee" className={LIEN}>{`${total} : voir la Balance âgée`}</Link>
                  : total}
              </td>
              <td className="num whitespace-nowrap text-right">{madExact(montant)}</td>
            </tr>
          </tfoot>
        </table>
      )}
    </Bloc>
  )
}
