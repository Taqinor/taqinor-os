// L5 lot 7 — les créances par retard ; chaque tranche mène à la balance âgée.
import { Link } from 'react-router-dom'
import { Progress } from '../../../ui'
import { toNumber } from '../../../lib/format'
import VoirEnTableau from '../socle/VoirEnTableau'
import { Bloc } from './Etats'
import { jourMois, mad } from './format'

// `bucket` : le filtre que la balance âgée sait lire (`?bucket=`).
const TRANCHES = {
  non_echu: { libelle: 'Pas encore échu' },
  '1_30': { libelle: '1 à 30 jours', bucket: '0_30' },
  '31_60': { libelle: '31 à 60 jours', bucket: '31_60' },
  '61_90': { libelle: '61 à 90 jours', bucket: '61_90' },
  '90_plus': { libelle: 'Plus de 90 jours', bucket: '90_plus' },
}

export default function Tranches({ tranches, total, aujourdhui, liens }) {
  const rows = tranches.map((t) => ({ ...t, ...TRANCHES[t.cle] }))
  const max = Math.max(0, ...rows.map((r) => toNumber(r.montant) || 0))
  const precision = `À encaisser par retard, TTC, au ${jourMois(aujourdhui)}.`
    + (total != null ? ` Total ${mad(total)}` : '')
  return (
    <Bloc titre="Depuis quand attend-on l'argent ?">
      <p className="text-xs text-muted-foreground">{precision}</p>
      {max === 0 ? <p className="text-sm text-muted-foreground">Rien à encaisser.</p> : (
        <VoirEnTableau titre="Créances par retard" rows={rows} columns={[
          { key: 'libelle', header: 'Retard' },
          { key: 'nombre', header: 'Factures', align: 'right' },
          { key: 'montant', header: 'Montant TTC', align: 'right', cell: (r) => mad(r.montant) },
        ]}>
          <ul className="space-y-1">
            {rows.map((r) => (
              <li key={r.cle} className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-2 text-xs">
                {liens.balance ? (
                  <Link to={`/reporting/balance-agee${r.bucket ? `?bucket=${r.bucket}` : ''}`}
                    className="inline-flex min-h-6 items-center text-foreground underline underline-offset-4">
                    {r.libelle}
                  </Link>
                ) : <span>{r.libelle}</span>}
                <Progress value={(toNumber(r.montant) / max) * 100} className="h-3" aria-label={r.libelle}
                  aria-valuetext={mad(r.montant)} />
                <span className="num whitespace-nowrap text-right font-semibold">{mad(r.montant)}</span>
              </li>
            ))}
          </ul>
        </VoirEnTableau>
      )}
    </Bloc>
  )
}
