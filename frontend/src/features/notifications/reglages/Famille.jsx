import { ChevronDown } from 'lucide-react'
import { Segmented, Switch } from '../../../ui'
import { QUAND, niveauDe, niveauxDe, reglagesPour } from './niveaux'

/* Une famille de réglages : son niveau, et le détail replié (NT-30). */
export default function Famille({ nom, types, ouverte, basculer, regler, vise, avecEmail, children }) {
  const niveaux = niveauxDe(types)
  const niveau = niveauDe(types)
  const detail = `detail-${nom.replace(/\W+/g, '-')}`
  const choisir = (value) => regler(
    reglagesPour(types, value),
    `${nom} sur « ${niveaux.find((n) => n.value === value).label} »`)
  return (
    <li className="border-t border-border py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" aria-expanded={ouverte} aria-controls={ouverte ? detail : undefined} onClick={basculer}
                className="focus-ring flex min-h-11 min-w-0 flex-1 basis-[min(14rem,100%)] items-center gap-3 rounded-lg text-left">
          <ChevronDown aria-hidden="true"
                       className={`size-4 shrink-0 transition-transform ${ouverte ? '' : '-rotate-90'}`} />
          <span className="min-w-0">
            <span className="block font-semibold">{nom}</span>
            <span className="block truncate text-sm text-muted-foreground">
              {niveau === null ? 'Réglée ligne par ligne'
                : types.slice(0, 2).map((t) => t.event_label).join(', ')}
            </span>
          </span>
        </button>
        <Segmented options={niveaux} value={niveau} onChange={choisir} aria-label={nom}
                   className="max-sm:w-full max-sm:flex-wrap [&>[aria-checked=true]]:bg-foreground [&>[aria-checked=true]]:text-background [&>button]:min-h-11 max-sm:[&>button]:flex-1 [&>button]:justify-center" />
      </div>
      {ouverte && (
        <ul id={detail} className="mt-2 rounded-lg bg-muted/40 px-3">
          {types.map((t) => (
            <li key={t.event_type} id={`np-row-${t.event_type}`}
                className={`flex flex-wrap items-center justify-between gap-x-4 border-b border-border py-1 last:border-0 ${
                  vise === t.event_type ? 'rounded-md outline outline-2 outline-primary' : ''}`}>
              <span className="min-w-0 flex-1 basis-[min(12rem,100%)]">
                {t.event_label}
                {QUAND[t.event_type] && <span className="block text-sm text-muted-foreground">{QUAND[t.event_type]}</span>}
                {t.du_role && <span className="block text-sm text-muted-foreground">Réglé pour votre rôle</span>}
              </span>
              <span className="flex flex-wrap items-center gap-4 text-sm">
                {!t.in_app && (
                  <button type="button" className="focus-ring min-h-11 rounded-md underline"
                          aria-label={`Remettre dans la cloche : ${t.event_label}`}
                          onClick={() => regler([{ event_type: t.event_type, in_app: true }],
                            `${t.event_label} dans la cloche`)}>
                    Remettre dans la cloche
                  </button>
                )}
                {[['push', 'Appareils', 'sur mes appareils'],
                  ...(avecEmail ? [['email', 'E-mail', 'par e-mail']] : [])]
                  .map(([canal, court, long]) => (
                    <label key={canal} className="flex min-h-11 items-center gap-2">
                      {court}
                      {/* La cible de 44 px est l’étiquette : l’interrupteur garde sa forme. */}
                      <Switch className="min-h-0!" checked={t[canal]} aria-label={`${t.event_label} ${long}`}
                              onCheckedChange={(oui) => regler(
                                [{ event_type: t.event_type, [canal]: oui }],
                                `${t.event_label} ${oui ? '' : 'coupé '}${long}`)} />
                    </label>
                  ))}
              </span>
            </li>
          ))}
        </ul>
      )}
      {children}
    </li>
  )
}
