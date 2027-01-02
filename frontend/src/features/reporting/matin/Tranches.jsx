// L5 lot 7 — les créances par retard ; chaque tranche ouvre SES factures
// (la balance âgée mêle « pas encore échu » et « 1 à 30 jours »).
import { Link } from 'react-router-dom'
import { Progress } from '../../../ui'
import { toNumber } from '../../../lib/format'
import VoirEnTableau from '../socle/VoirEnTableau'
import { Bloc } from './Etats'
import { jourMois, madExact } from './format'

const LIBELLES = {
  non_echu: 'Pas encore échu',
  '1_30': '1 à 30 jours',
  '31_60': '31 à 60 jours',
  '61_90': '61 à 90 jours',
  '90_plus': 'Plus de 90 jours',
}

export default function Tranches({ tranches, total, aujourdhui, liens, onOuvrir }) {
  const rows = tranches.map((t) => ({ ...t, libelle: LIBELLES[t.cle] }))
  const max = Math.max(0, ...rows.map((r) => toNumber(r.montant) || 0))
  const precision = `À encaisser par retard, TTC, au ${jourMois(aujourdhui)}.`
    + (total != null ? ` Total ${madExact(total)}` : '')
  return (
    <Bloc titre="Depuis quand attend-on l'argent ?">
      <p className="text-xs text-muted-foreground">{precision}</p>
      {max === 0 ? <p className="text-sm text-muted-foreground">Rien à encaisser.</p> : (
        <VoirEnTableau titre="Créances par retard" rows={rows} columns={[
          { key: 'libelle', header: 'Retard' },
          { key: 'nombre', header: 'Factures', align: 'right' },
          { key: 'montant', header: 'Montant TTC', align: 'right', cell: (r) => madExact(r.montant) },
        ]}>
          <ul className="space-y-1">
            {rows.map((r) => (
              <li key={r.cle} className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-2 text-xs">
                {r.nombre > 0 ? (
                  <button type="button"
                    className="inline-flex min-h-6 items-center text-left text-foreground underline underline-offset-4"
                    onClick={() => onOuvrir({
                      chiffre: `retard_${r.cle}`, titre: r.libelle, precision: `au ${jourMois(aujourdhui)}`,
                    })}>
                    {r.libelle}
                  </button>
                ) : <span>{r.libelle}</span>}
                <Progress value={(toNumber(r.montant) / max) * 100} className="h-3" aria-label={r.libelle}
                  aria-valuetext={madExact(r.montant)} />
                <span className="num whitespace-nowrap text-right font-semibold">{madExact(r.montant)}</span>
              </li>
            ))}
          </ul>
        </VoirEnTableau>
      )}
      {liens.balance && (
        <Link to="/reporting/balance-agee"
          className="mt-2 inline-block min-h-6 text-xs text-foreground underline underline-offset-4">
          Voir la balance âgée
        </Link>
      )}
    </Bloc>
  )
}
