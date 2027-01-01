// L5F-206 — bloc de cadence du Suivi commercial, sorti de SectionPipeline.jsx.
// Le compteur de rechargement de la frise reste tenu par SectionPipeline.
import { useId, useState } from 'react'
import { Button, FormField, Input } from '../../../../ui'
import { formatDate } from '../../../../lib/format'
import crmApi from '../../../../api/crmApi'
import { toast, toastPromise } from '../../../../ui/confirm'
import { getApiError } from '../../../../lib/apiError'
import CadenceFrise from './CadenceFrise'
// QJ-ARBRE — l'historique condensé du client, colonne droite du Suivi
// commercial (données déjà chargées par le shell — aucun appel réseau ici).
import ArbreHistorique from './ArbreHistorique'
// RLC2 — le journal « ce qui s'est passé » du PLAN DE RELANCE (avec la cause de
// chaque ligne) + l'état courant en une phrase. Lecture serveur dédiée.
import JournalRelance from './JournalRelance'
import { CADENCE_CHOICES } from './choixPipeline'

// MRY15 — remplace l'ancien « Initialiser le plan de relance » (fondation
// relance du 24/08/2026, revue Fable finale) : le moteur démarre maintenant
// SEUL à l'arrivée d'un lead vivant (MRY6) — ce contrôle sert à RELANCER une
// cadence manuellement (choix contact/après devis/réveil, appel IDEMPOTENT
// par cadence, `apps/crm/views.py initialiser_relance`) ou à L'ARRÊTER
// (motif obligatoire, `arreter_relance` — MRY9). `onChanged` fait recharger
// la frise juste en dessous (CadenceFrise) sans dupliquer sa logique réseau.
function RelanceCadenceControls({ leadId, onChanged, exemple = false }) {
  const [cadence, setCadence] = useState('contact')
  const [busy, setBusy] = useState(false)
  const [arretOpen, setArretOpen] = useState(false)
  const [motif, setMotif] = useState('')
  // CAD51 — relancer une cadence PLUS prioritaire ARRÊTE celle en cours : le
  // serveur refuse (409) tant que ce n'est pas confirmé, et renvoie ce qui
  // serait perdu (`remplacement` : cadence(s) arrêtée(s), touches ouvertes).
  // L'écran le dit, demande un motif (comme « Arrêter la cadence ») et ne
  // relance qu'après. CAD55 — « Après devis » cite le devis envoyé du lead :
  // plusieurs → « lequel ? » en une ligne (`devis_a_choisir`, le plus récent
  // proposé) ; aucun → l'avertissement AVANT le lancement (`sans_devis`).
  // Toutes les questions arrivent dans UN 409 et repartent ensemble.
  // Contrat : apps/crm/contract_samples/lead_relance_initialiser.json.
  const [questions, setQuestions] = useState(null)
  const [motifRemplacement, setMotifRemplacement] = useState('')
  const [devisChoisi, setDevisChoisi] = useState('')
  const [erreurs, setErreurs] = useState({})
  // Champs de la CONFIRMATION de relance, pas des champs du lead : ids
  // générés (hors `fieldLabels`, qui ne cartographie que les colonnes du
  // lead) — leurs erreurs 400 s'affichent directement sous eux.
  const idMotif = useId()
  const idDevis = useId()

  if (leadId == null) return null

  const fermerQuestions = () => {
    setQuestions(null)
    setMotifRemplacement('')
    setDevisChoisi('')
    setErreurs({})
  }

  const relancer = async (reponses = {}) => {
    setBusy(true)
    setErreurs({})
    try {
      await crmApi.initialiserRelance(leadId, { cadence, ...reponses }, { suppressErrorToast: true })
      toast.success('Cadence relancée.')
      fermerQuestions()
      onChanged?.()
    } catch (err) {
      const data = err?.response?.data
      const aDesQuestions = !!(data && (data.remplacement || data.devis_a_choisir || data.sans_devis))
      if (err?.response?.status === 409 && aDesQuestions) {
        // Les textes qui NOMMENT ce qui se passera viennent du serveur.
        setQuestions({
          remplacement: data.remplacement ?? null,
          messageRemplacement: data.erreurs?.confirmer_remplacement?.[0] ?? '',
          devisAChoisir: data.devis_a_choisir ?? null,
          sansDevis: !!data.sans_devis,
          messageDevis: data.erreurs?.devis?.[0] ?? '',
        })
        if (data.devis_a_choisir) setDevisChoisi(String(data.devis_a_choisir.propose))
      } else if (data?.erreurs) {
        // 400 qui nomme le champ (motif, devis, cadence) : affiché dessous.
        setErreurs(data.erreurs)
      } else {
        toast.error(getApiError(err, 'Relance de la cadence impossible.').message)
      }
    } finally {
      setBusy(false)
    }
  }

  const confirmer = () => {
    const reponses = {}
    if (questions.remplacement) {
      reponses.confirmer_remplacement = true
      reponses.motif = motifRemplacement.trim()
    }
    if (questions.devisAChoisir) reponses.devis = Number(devisChoisi)
    if (questions.sansDevis) reponses.sans_devis_confirme = true
    relancer(reponses)
  }

  const erreurCadence = erreurs.cadence?.[0]
  const erreurMotif = erreurs.motif?.[0]
  const erreurDevis = erreurs.devis?.[0]
  const libelleConfirmer = !questions ? ''
    : questions.remplacement
      ? `Arrêter ${questions.remplacement.cadences_arretees_libelles.map((l) => `« ${l} »`).join(', ')} et relancer`
      : questions.sansDevis ? 'Lancer sans devis' : 'Relancer avec ce devis'
  const confirmationIncomplete = !!questions && (
    (!!questions.remplacement && !motifRemplacement.trim())
    || (!!questions.devisAChoisir && !devisChoisi))
  const dateFr = (iso) => (iso ? iso.split('-').reverse().join('/') : '')

  const arreter = async () => {
    const m = motif.trim()
    if (!m) return
    setBusy(true)
    try {
      await toastPromise(crmApi.arreterCadence(leadId, { motif: m }), {
        loading: 'Arrêt de la cadence…',
        success: 'Cadence arrêtée.',
        error: 'Arrêt de la cadence impossible.',
      })
      setArretOpen(false)
      setMotif('')
      onChanged?.()
    } catch {
      console.warn("SectionPipeline (arreter) : toastPromise a déjà affiché l'erreur — rien de plus à faire ici.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-1.5 flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <select
          className={erreurCadence ? 'form-select is-invalid' : 'form-select'}
          aria-label="Cadence à relancer" value={cadence}
          aria-invalid={erreurCadence ? true : undefined}
          aria-describedby={erreurCadence ? 'lf-relance-cadence-erreur' : undefined}
          onChange={(e) => { setCadence(e.target.value); fermerQuestions() }} disabled={busy}
        >
          {CADENCE_CHOICES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <Button
          type="button" size="sm" variant="outline" disabled={busy || exemple}
          data-testid="lf-relance-cadence" onClick={() => relancer()}
        >
          Relancer la cadence
        </Button>
        <Button
          type="button" size="sm" variant="outline" disabled={busy || exemple}
          data-testid="lf-arreter-cadence" onClick={() => setArretOpen((o) => !o)}
        >
          Arrêter la cadence
        </Button>
      </div>
      {exemple && (
        <p className="text-xs text-muted-foreground">
          Fiche d’exemple : relancer ou arrêter la cadence ne vaut que sur une vraie fiche.
        </p>
      )}
      {erreurCadence && (
        <p id="lf-relance-cadence-erreur" role="alert" className="text-xs text-destructive">
          {erreurCadence}
        </p>
      )}
      {erreurDevis && !questions?.devisAChoisir && (
        <p role="alert" className="text-xs text-destructive">{erreurDevis}</p>
      )}
      {questions && (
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
      )}
      {arretOpen && (
        <div className="flex flex-wrap items-center gap-1.5">
          <Input
            placeholder="Motif d'arrêt (obligatoire)" value={motif}
            onChange={(e) => setMotif(e.target.value)}
            data-testid="lf-arreter-cadence-motif"
          />
          <Button
            type="button" size="sm" variant="outline" disabled={busy}
            onClick={() => { setArretOpen(false); setMotif('') }}
          >
            Annuler
          </Button>
          <Button type="button" size="sm" disabled={busy || !motif.trim()} onClick={arreter}>
            Confirmer
          </Button>
        </div>
      )}
    </div>
  )
}

/* QJ-ARBRE (fondateur 09/09/2026) — le Suivi commercial se scinde en
 deux : à GAUCHE la cadence (contrôles + frise des touches, DOM
 inchangé — mêmes composants, seul l'emplacement bouge), à DROITE
 l'arbre « Historique en un coup d'œil » (ce qui s'est passé avec ce
 client, condensé — recherche marché dans ArbreHistorique.jsx). Sur
 panneau étroit les deux colonnes s'empilent (auto-fit). */
export default function BlocCadence({ state, refData, reloadToken, onCadenceChanged, onFriseChanged }) {
  return (
    <div className="lw-suivi-split">
      <div className="lw-suivi-split-col">
        <RelanceCadenceControls
          leadId={state.leadId} exemple={!!state.server?.exemple}
          onChanged={onCadenceChanged}
        />
        {/* ERR-CADV-STANDBY-FICHE (CADV77) — le parcage daté se lit sur la fiche : lecture seule. */}
        {state.server?.parc_etat === 'standby' && state.server?.parc_jusqu_au && (
          <p className="mt-1.5 text-xs font-medium text-warning" data-testid="parc-standby">
            Standby jusqu’au {formatDate(state.server.parc_jusqu_au)}
          </p>
        )}
        <div className="mt-1.5">
          <CadenceFrise
            leadId={state.leadId} reloadToken={reloadToken}
            onChanged={onFriseChanged}
          />
        </div>
      </div>
      <div className="lw-suivi-split-col">
        <ArbreHistorique
          historique={refData.historique}
          chatterRecent={state.server?.chatter_recent}
          nonLu={refData.historiqueNonLu}
          onReessayer={refData.onRelireHistorique}
        />
        {/* RLC2 — sous l'arbre du client, l'histoire du PLAN : chaque
            ligne dit sa cause. Même jeton de rechargement que la frise
            (un geste de relance change les deux). */}
        <JournalRelance
          leadId={state.leadId}
          reloadToken={reloadToken}
        />
      </div>
    </div>
  )
}
