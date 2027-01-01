// V-E-12 — la saisie retrouvée sur l'appareil a été remise en place toute seule :
// le bandeau le DIT, et offre de repartir de zéro. Phrase courte sur téléphone.
import { X } from 'lucide-react'
import { Button } from '../../../ui'
import { heureMaroc, jourCourtMaroc } from '../../../lib/dateLocale'

const quand = (instant) => {
  const heure = heureMaroc(instant)
  if (!heure) return ''
  const jour = jourCourtMaroc(instant)
  return jour === jourCourtMaroc(Date.now()) ? `de ${heure}` : `du ${jour} à ${heure}`
}

// `dejaCree` : la référence du devis que cette saisie a déjà créé — on le continue, on n'en crée pas un second.
export default function BandeauReprise({ reprise, dejaCree = null, onRepartir, onFermer }) {
  if (!reprise && !dejaCree) return null
  const moment = quand(reprise?.savedAt)
  const saisie = (debut) => [debut, moment].filter(Boolean).join(' ')
  return (
    <div data-testid="draft-repris-banner" role="status"
         className="flex flex-wrap items-center gap-2 rounded-lg border border-info/30 bg-info/10 p-3 text-sm">
      <p className="min-w-0 flex-1">
        {dejaCree && <span>Le devis {dejaCree} est déjà créé : vous le continuez ici. </span>}
        {reprise && (
          <>
            <span className="max-sm:hidden">{saisie('Votre saisie')} a été retrouvée sur cet appareil et remise en place.</span>
            <span className="sm:hidden">{saisie('Saisie')} retrouvée.</span>
          </>
        )}
      </p>
      <Button type="button" size="sm" variant="outline" onClick={onRepartir}>
        {dejaCree ? 'Commencer un autre devis' : 'Repartir de zéro'}
      </Button>
      {!dejaCree && (
        <Button type="button" size="sm" variant="ghost" aria-label="Fermer ce message" onClick={onFermer}><X /></Button>
      )}
    </div>
  )
}
