import { ShieldCheck } from 'lucide-react'
import { Button, Card, CardContent } from '../../../ui'

const COMBIEN = 6

/* NT-47 — ce qui est vraiment arrivé cette semaine, du plus fréquent au moins,
   et de quoi le couper sur place. */
export default function RecuSemaine({ types, regler }) {
  const recues = types.filter((t) => t.recues_7_jours > 0)
    .sort((a, b) => b.recues_7_jours - a.recues_7_jours)
    .slice(0, COMBIEN)
  if (recues.length === 0) return null
  return (
    <Card role="region" aria-label="Reçu ces 7 derniers jours">
      <CardContent className="pt-4 sm:pt-6">
        <h3 className="text-lg font-semibold">Reçu ces 7 derniers jours</h3>
        <p className="py-2 text-sm text-muted-foreground">
          « Couper » arrête les appareils et l’e-mail. La cloche garde la liste.
        </p>
        <ul>
          {recues.map((t) => (
            <li key={t.event_type} className="flex items-center gap-3 border-t border-border py-1">
              <span className="min-w-0 flex-1 text-sm">{t.event_label}</span>
              <span className="font-semibold tabular-nums">{t.recues_7_jours}</span>
              <span className="flex w-28 justify-end text-sm text-muted-foreground">
                {t.obligatoire ? (
                  <ShieldCheck className="my-3.5 size-4" role="img" aria-label="Toujours envoyée" />
                ) : t.push || t.email ? (
                  <Button variant="ghost" className="-mr-4 min-h-11 text-info" aria-label={`Couper : ${t.event_label}`}
                          onClick={() => regler([{ event_type: t.event_type, push: false, email: false }],
                            `${t.event_label} coupé`)}>
                    Couper
                  </Button>
                ) : <span className="py-3">Cloche seule</span>}
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
