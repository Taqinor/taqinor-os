// L5F-213 — la question du 409 de « Relancer la cadence » (état :
// `useRelanceCadence`) : en place dans la section Suivi commercial, en boîte
// depuis le menu « ⋯ » de la fiche.
import { useId } from 'react'
import { Button, FormField, Input } from '../../../ui'
import { ResponsiveDialog } from '../../../ui/ResponsiveDialog'

const dateFr = (iso) => (iso ? iso.split('-').reverse().join('/') : '')

export default function QuestionsRelance({ relance }) {
  const {
    busy, questions, erreurs, motifRemplacement, setMotifRemplacement,
    devisChoisi, setDevisChoisi, confirmer, fermerQuestions,
  } = relance
  // Champs de la CONFIRMATION de relance, pas des champs du lead : ids
  // générés (hors `fieldLabels`, qui ne cartographie que les colonnes du
  // lead) — leurs erreurs 400 s'affichent directement sous eux.
  const idMotif = useId()
  const idDevis = useId()

  if (!questions) return null

  const erreurMotif = erreurs.motif?.[0]
  const erreurDevis = erreurs.devis?.[0]
  const libelleConfirmer = questions.remplacement
    ? `Arrêter ${questions.remplacement.cadences_arretees_libelles.map((l) => `« ${l} »`).join(', ')} et relancer`
    : questions.sansDevis ? 'Lancer sans devis' : 'Relancer avec ce devis'
  const confirmationIncomplete = (!!questions.remplacement && !motifRemplacement.trim())
    || (!!questions.devisAChoisir && !devisChoisi)

  return (
    <div
      className="flex flex-col gap-1.5 rounded-md border border-warning/40 bg-warning/10 p-2"
      data-testid="lf-relance-confirmation" role="alertdialog"
      aria-label="Confirmer avant de relancer la cadence"
    >
      {questions.remplacement && (
        <div className="flex flex-col gap-1.5" data-testid="cad51-confirmer-remplacement">
          <p className="text-xs">{questions.messageRemplacement}</p>
          <FormField
            label="Motif d’arrêt de la cadence en cours" required
            htmlFor={idMotif} error={erreurMotif} errorKind="required"
          >
            <Input
              id={idMotif} invalid={!!erreurMotif}
              value={motifRemplacement}
              onChange={(e) => setMotifRemplacement(e.target.value)}
              data-testid="lf-remplacement-motif"
            />
          </FormField>
        </div>
      )}
      {questions.devisAChoisir && (
        <div className="flex flex-col gap-1.5" data-testid="cad55-choix-devis">
          <p className="text-xs">{questions.messageDevis}</p>
          <FormField label="Devis cité par le suivi" htmlFor={idDevis} error={erreurDevis}>
            <select
              id={idDevis}
              className={erreurDevis ? 'form-select is-invalid' : 'form-select'}
              aria-invalid={erreurDevis ? true : undefined}
              value={devisChoisi} onChange={(e) => setDevisChoisi(e.target.value)}
            >
              {questions.devisAChoisir.choix.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.reference}{d.date_envoi ? ` — envoyé le ${dateFr(d.date_envoi)}` : ''}
                </option>
              ))}
            </select>
          </FormField>
        </div>
      )}
      {questions.sansDevis && (
        <p className="text-xs" data-testid="cad55-sans-devis" role="status">
          {questions.messageDevis}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          type="button" size="sm" variant="outline" disabled={busy}
          onClick={fermerQuestions}
        >
          Annuler
        </Button>
        <Button
          type="button" size="sm" disabled={busy || confirmationIncomplete}
          data-testid="lf-relance-confirmer" onClick={confirmer}
        >
          {libelleConfirmer}
        </Button>
      </div>
    </div>
  )
}

/** Depuis le menu de la fiche : la même question, dans une boîte. */
export function DialogueQuestionsRelance({ relance }) {
  if (!relance.questions) return null
  return (
    <ResponsiveDialog
      open onOpenChange={(o) => { if (!o) relance.fermerQuestions() }}
      className="sm:max-w-md" showClose={false}
    >
      <div className="modal-header">
        <h3 className="modal-title">Relancer la cadence</h3>
      </div>
      <div className="modal-body">
        <QuestionsRelance relance={relance} />
      </div>
    </ResponsiveDialog>
  )
}
