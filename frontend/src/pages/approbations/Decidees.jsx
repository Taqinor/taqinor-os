import { Check, Inbox, X } from 'lucide-react'
import { Badge, Card, EmptyState, Spinner } from '../../ui'
import { formatMAD } from '../../lib/format'
import useVue from './useVue'
import { EchecChargement } from './commun'
import { aUnMontant, cleDe, ecritDe, jourEnMots, nomDe, titreDe } from './mots'

/* Onglet « Décidées » : les décisions déjà prises (`?vue=decidees`, 60 jours
   côté serveur), dans l'ordre servi. Lecture seule. */

// Leurs propriétaires ne servent pas encore ces décisions (ACHT2038, ASEC102).
const ABSENTES = 'Les demandes d’achat et les circuits décidés n’y figurent pas encore.'

// « par Karim au nom de Reda » ; chaque morceau non servi est omis.
function auteur(r) {
  const par = nomDe(r.decide_par)
  const pour = nomDe(r.au_nom_de)
  return [par && `par ${par}`, pour && `au nom de ${pour}`].filter(Boolean).join(' ')
}

export default function Decidees() {
  const { lignes, etat, reload } = useVue('decidees')

  if (etat === 'chargement') return <Spinner />
  if (etat === 'echec') {
    return <EchecChargement titre="Chargement des décisions impossible" onReessayer={reload} />
  }
  if (etat === 'indisponible') {
    return <p className="text-sm text-muted-foreground">Cette vue n’est pas encore disponible.</p>
  }
  if (lignes.length === 0) {
    return <EmptyState icon={Inbox} title="Aucune décision récente"
                       description={`Les décisions prises apparaîtront ici. ${ABSENTES}`} />
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">Les décisions déjà prises, la plus récente d’abord. {ABSENTES}</p>
      <ul className="flex flex-col gap-2">
        {lignes.map((r) => {
          const refusee = r.etat === 'refusee'
          const detail = [
            r.demandeur,
            [auteur(r), jourEnMots(r.decide_le)].filter(Boolean).join(', '),
            r.motif && `motif : « ${r.motif} »`,
          ].filter(Boolean).join(' · ')
          return (
            <li key={cleDe(r)}>
              <Card className="flex flex-wrap items-start gap-3 p-3 sm:p-4">
                {/* Le rouge reste réservé au retard et à l'urgent : un refus se lit en mots. */}
                {(r.etat === 'approuvee' || refusee) && (
                  <Badge tone={refusee ? 'neutral' : 'success'} className="gap-1">
                    {refusee ? <X className="size-3.5" aria-hidden="true" /> : <Check className="size-3.5" aria-hidden="true" />}
                    {refusee ? 'Refusée' : 'Approuvée'}
                  </Badge>
                )}
                <span className="flex min-w-0 flex-1 basis-48 flex-col">
                  <span className="font-semibold">{titreDe(r)}</span>
                  <span className="text-sm text-muted-foreground">{detail}</span>
                  {ecritDe(r) && <span className="text-sm">{ecritDe(r)}</span>}
                </span>
                {aUnMontant(r) && (
                  <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums">{formatMAD(r.montant)}</span>
                )}
              </Card>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
