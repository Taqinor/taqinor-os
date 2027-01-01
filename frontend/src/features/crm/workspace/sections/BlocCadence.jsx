// L5F-206 — bloc de cadence du Suivi commercial, sorti de SectionPipeline.jsx.
// Le compteur de rechargement de la frise reste tenu par SectionPipeline.
import { useState } from 'react'
import { Button, Input } from '../../../../ui'
import { formatDate } from '../../../../lib/format'
import crmApi from '../../../../api/crmApi'
import { toastPromise } from '../../../../ui/confirm'
import useRelanceCadence from '../useRelanceCadence'
import QuestionsRelance from '../QuestionsRelance'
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
  const [arretOpen, setArretOpen] = useState(false)
  const [motif, setMotif] = useState('')
  // L5F-213 — appel, refus et question partagés avec le menu « ⋯ » de la fiche.
  const relance = useRelanceCadence({ leadId, cadence, onRelancee: onChanged })
  const { busy, setBusy, questions, erreurs, relancer, fermerQuestions } = relance

  if (leadId == null) return null

  const erreurCadence = erreurs.cadence?.[0]
  const erreurDevis = erreurs.devis?.[0]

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
      <QuestionsRelance relance={relance} />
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
