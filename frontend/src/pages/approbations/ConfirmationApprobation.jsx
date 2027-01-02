import { Button } from '../../ui'
import { ResponsiveDialog } from '../../ui/ResponsiveDialog'
import { formatMAD } from '../../lib/format'
import { CIBLE_TELEPHONE, aUnMontant, cleDe, titreDe } from './mots'

/* L5 H8 — ce qui ne se défait pas, et tout lot, se confirme : l'effet, le
   montant et la personne sont nommés ; l'envoi suit sans délai. */

// « Omar (2) et Youssef (1) » ; demandeur non servi : non cité.
function personnes(items) {
  const compte = new Map()
  items.forEach((r) => r.demandeur && compte.set(r.demandeur, (compte.get(r.demandeur) || 0) + 1))
  return new Intl.ListFormat('fr').format([...compte].map(([nom, n]) => `${nom} (${n})`))
}

function resumeDuLot(items) {
  const chiffrees = items.filter(aUnMontant)
  const total = chiffrees.reduce((s, r) => s + Number(r.montant), 0)
  const sansMontant = items.length - chiffrees.length
  const qui = personnes(items)
  return [
    chiffrees.length > 0 && (sansMontant === 0
      ? `${formatMAD(total)} au total`
      : `${formatMAD(total)} au total pour ${items.length} demandes, dont ${sansMontant} sans montant lisible,`),
    qui && `demandées par ${qui}`,
  ].filter(Boolean).join(' ')
}

export default function ConfirmationApprobation({
  items, retour = 'Revenir à la liste', onAnnuler, onConfirmer,
}) {
  const lot = items.length > 1
  const [premiere] = items
  const definitifs = items.filter((r) => r.irreversible)
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => { if (!o) onAnnuler() }}
      title={lot ? `Approuver ${items.length} demandes ?` : `Approuver « ${titreDe(premiere)} » ?`}
      description={definitifs.length > 0 ? 'Ne se défait pas' : 'Confirmation d’un lot'}
      footer={(
        <>
          <Button variant="ghost" className={CIBLE_TELEPHONE} onClick={onAnnuler}>
            {retour}
          </Button>
          <Button className={CIBLE_TELEPHONE} onClick={onConfirmer}>
            {lot ? `Approuver les ${items.length}` : 'Approuver'}
          </Button>
        </>
      )}
    >
      <div className="flex flex-col gap-3 text-sm">
        {lot ? <p>{resumeDuLot(items)}</p> : (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {aUnMontant(premiere) && (
              <><dt className="text-muted-foreground">Montant</dt>
                <dd className="font-semibold tabular-nums">{formatMAD(premiere.montant)}</dd></>
            )}
            {premiere.demandeur && (
              <><dt className="text-muted-foreground">Demandée par</dt><dd>{premiere.demandeur}</dd></>
            )}
          </dl>
        )}
        {definitifs.filter((r) => r.effet).map((r) => (
          <p key={cleDe(r)}>{lot ? `${titreDe(r)} : ${r.effet}` : r.effet}</p>
        ))}
      </div>
    </ResponsiveDialog>
  )
}
