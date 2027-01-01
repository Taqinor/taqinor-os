import { Button, Dialog, DialogContent, DialogTitle } from '../../../ui'
// CAD152 — le panneau d'appel guidé : « Appeler » l'ouvre AVANT de composer.
import PanneauScriptAppel from '../relances/PanneauScriptAppel'
// SUIVI-BLOCAGE (30/09/2026) — la fenêtre « Appeler » montre la LIGNE de la
// prochaine touche (script, questions, puis l'issue et ses boutons), la même
// que la frise du « Suivi commercial » : avant, elle n'avait AUCUN moyen de
// saisir l'issue de l'appel.
import CadenceFrise from './sections/CadenceFrise'

// L5F-202 — la fenêtre « Appeler » du rail. `appel` vient de `useAppelLead`.
export default function FenetreAppel({ appel, leadId, nom, callPhone, onAction }) {
  const {
    panneauAppel, setPanneauAppel, touchesAppel, setTouchesAppel,
    friseAppelToken, setFriseAppelToken, appelNote, setAppelNote, composer,
  } = appel
  if (!(panneauAppel && leadId)) return null
  return (
    <Dialog open onOpenChange={(o) => { if (!o) { setPanneauAppel(false); setAppelNote(false) } }}>
      <DialogContent className="lw-appel-dialog" aria-describedby={undefined}>
        <DialogTitle>Appel — {nom}</DialogTitle>
        {/* La ligne de la prochaine touche, panneau d'appel ouvert : mêmes
            boutons que la frise (Appeler, Fait, Reporter…) — l'issue se
            saisit ICI, sans quitter la fenêtre. Chaque geste rafraîchit la
            fiche (`onAction('refresh')`) et la frise embarquée. */}
        <div className="flex flex-col gap-1" data-testid="lw-appel-touches">
          <CadenceFrise
            leadId={leadId}
            reloadToken={friseAppelToken}
            seulementActionnable
            appelOuvert
            onEtapes={setTouchesAppel}
            onChanged={(geste) => {
              if (geste === 'fait') setAppelNote(true)
              setFriseAppelToken((k) => k + 1); onAction('refresh')
            }}
          />
        </div>
        {/* AERR102 — lecture des étapes en échec : jamais « relancez la cadence ». */}
        {touchesAppel === 'echec' && (
          <div className="flex flex-wrap items-center gap-2" role="alert" data-testid="lw-appel-etapes-illisibles">
            <p className="text-xs text-muted-foreground">Étapes de suivi illisibles.</p>
            <Button
              type="button" size="sm" variant="outline"
              onClick={() => { setTouchesAppel(null); setFriseAppelToken((k) => k + 1) }}
            >
              Réessayer
            </Button>
          </div>
        )}
        {Array.isArray(touchesAppel) && touchesAppel.length === 0 && appelNote && (
          <div className="flex flex-wrap items-center gap-2" role="status" data-testid="lw-appel-note">
            <p className="text-sm">Appel noté.</p>
            <Button
              type="button" size="sm" variant="outline"
              onClick={() => { setPanneauAppel(false); setAppelNote(false) }}
            >
              Fermer et continuer
            </Button>
          </div>
        )}
        {Array.isArray(touchesAppel) && touchesAppel.length === 0 && !appelNote && (
          <>
            <p className="text-xs text-muted-foreground" data-testid="lw-appel-sans-touche">
              Aucune étape de suivi ouverte sur ce lead : le script reste lisible ci-dessous ;
              notez l’issue de l’appel dans l’historique (« Journaliser ») ou relancez la cadence
              depuis « Suivi commercial ».
            </p>
            <PanneauScriptAppel
              mode="fiche"
              leadId={leadId}
              telephone={callPhone}
              onComposer={composer}
              onLeadEcrit={() => onAction('refresh')}
            />
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
