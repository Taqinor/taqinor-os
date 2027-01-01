// T9 — Modale d'acceptation inline (nom / date / option), tiroir bas plein écran sur mobile (MB4).
// Sortie de DevisList.jsx sans changement : l'état et l'envoi restent dans l'écran.
import { Check } from 'lucide-react'
import { Button, RadioGroup, RadioGroupItem, Label, Input } from '../../../ui'
import { ResponsiveDialog } from '../../../ui/ResponsiveDialog'
// CIQ324 — identité d'entreprise facultative à l'acceptation d'un C&I.
import IdentiteEntrepriseFields from '../../../features/ventes/quote/IdentiteEntrepriseFields'
import { estDevisCi } from '../../../features/ventes/quote/acceptationEntreprise'
import { todayLocalIso } from '../../../lib/dateLocale.js'

export default function DialogueAcceptation({
  acceptTarget, setAcceptTarget, acceptBlocage, acceptBusy, acceptErreurs, peutNoter, submitAccept,
  acceptNom, setAcceptNom, acceptDate, setAcceptDate, acceptOption, setAcceptOption, optionRecommandee,
  acceptEntreprise, setAcceptEntreprise,
}) {
  return (
    <ResponsiveDialog
      open={!!acceptTarget}
      onOpenChange={(o) => { if (!o) setAcceptTarget(null) }}
      title={`Accepter le devis — ${acceptTarget?.reference ?? ''}`}
      footer={(
        <>
          <Button variant="ghost" onClick={() => setAcceptTarget(null)}>Annuler</Button>
          {acceptBlocage && peutNoter && (
            <Button
              variant="outline"
              loading={acceptBusy}
              onClick={() => submitAccept(acceptBlocage.nature === 'credit_hold'
                ? { override_credit: true } : { override_avertissement: true })}
            >
              Passer outre
            </Button>
          )}
          <Button onClick={() => submitAccept()} loading={acceptBusy}
                  disabled={acceptTarget?.nb_options === 2 && !acceptOption}>
            <Check /> Confirmer l'acceptation
          </Button>
        </>
      )}
    >
        <div className="flex flex-col gap-4">
          {acceptErreurs.errors.submit && (
            <p className="text-sm text-destructive">{acceptErreurs.errors.submit}</p>
          )}
          {acceptBlocage && (
            <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              {acceptBlocage.detail}
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="accept-nom">Nom de la personne qui accepte</Label>
            <Input id="accept-nom" value={acceptNom}
                   onChange={e => setAcceptNom(e.target.value)}
                   placeholder="Nom et prénom" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="accept-date">Date d'acceptation</Label>
            <Input id="accept-date" type="date" value={acceptDate} max={todayLocalIso()}
                   onChange={e => setAcceptDate(e.target.value)} />
            {(acceptErreurs.errors.date || acceptErreurs.errors.date_acceptation) && (
              <p className="text-xs text-destructive">{acceptErreurs.errors.date || acceptErreurs.errors.date_acceptation}</p>
            )}
          </div>
          {acceptTarget?.nb_options === 2 && (
            <div className="grid gap-2">
              <Label>Option retenue par le client</Label>
              <RadioGroup value={acceptOption} onValueChange={setAcceptOption} className="flex flex-col gap-2">
                {[['sans_batterie', 'Sans batterie'], ['avec_batterie', 'Avec batterie']].map(([valeur, libelle]) => (
                  <label key={valeur} className="flex items-center gap-2 text-sm">
                    <RadioGroupItem value={valeur} aria-label={libelle} />
                    <span>{libelle}</span>
                    {optionRecommandee(acceptTarget) === valeur && (
                      <span className="text-xs text-muted-foreground" data-testid="accept-option-recommandee">
                        · recommandée par le devis
                      </span>
                    )}
                  </label>
                ))}
              </RadioGroup>
              {!acceptOption && (
                <p className="text-xs text-muted-foreground">Choisissez l’option que le client a retenue.</p>
              )}
            </div>
          )}
          {estDevisCi(acceptTarget) && (
            <IdentiteEntrepriseFields value={acceptEntreprise} onChange={setAcceptEntreprise}
                                      idPrefix="accept" errors={acceptErreurs.errors} />
          )}
        </div>
    </ResponsiveDialog>
  )
}
