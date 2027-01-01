// Les panneaux « Reporter » et « Sauter » d'une ligne de relance : AFFICHAGE
// seul. L'état reste dans `RelanceEtapeRow.jsx`, l'envoi dans `envoiFait.js`.
import { useState } from 'react'
import {
  Button, Textarea, Input, Label,
} from '../../../ui'
import BoutonDore from './BoutonDore'
import BoutonChoix from './BoutonChoix'
import ReporterRapide from './ReporterRapide'
import { joursEntre } from './brouillonTouche'
import { aujourdhuiCasa } from './datesSuivi'
import { suiteDuSaut } from './suite'
import { GLISSEMENT_DU_PLAN, VEILLE_PROPOSEE_APRES_JOURS } from './envoiFait'
import { LONGUEUR_NOTE } from './suiviApi'

// Le choix entre décaler et mettre en veille, avec ce qui les sépare dit en clair.
function GenreReport({ modeReport, reportMode, setReportMode, veilleProposee }) {
  return (
    <>
      {/* CAD26 — DEUX gestes : décaler (quelques jours, la suite glisse)
          ou mettre en veille (la cadence se tait et reprend au même
          barreau ; au-delà d'un mois, réveil daté). Au-delà de 7 jours,
          la veille est proposée d'elle-même — le choix explicite prime. */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Geste de report">
        <BoutonChoix
          type="button" size="sm"
          choisi={modeReport === 'decaler'}
          aria-pressed={modeReport === 'decaler'}
          onClick={() => setReportMode('decaler')}
        >
          Décaler ce rappel
        </BoutonChoix>
        <BoutonChoix
          type="button" size="sm"
          choisi={modeReport === 'veille'}
          aria-pressed={modeReport === 'veille'}
          onClick={() => setReportMode('veille')}
        >
          Mettre en veille jusqu’au…
        </BoutonChoix>
      </div>
      <p className="text-xs text-muted-foreground" data-testid="suite-report">
        {modeReport === 'veille'
          ? 'Le suivi se tait jusqu’à cette date et reprend à cette même étape — aucune relance ne part d’ici là. Au-delà d’un mois, elle bascule en réveil daté.'
          : 'Cette étape est déplacée à la date choisie.'}
      </p>
      {veilleProposee && !reportMode && (
        <p className="text-xs text-warning-text" data-testid="veille-proposee">
          Report de plus de {VEILLE_PROPOSEE_APRES_JOURS} jours : la mise en veille est proposée.
        </p>
      )}
    </>
  )
}

/* L5S-150 — « Reporter » sous une ligne de la file : des jours à toucher (`ReporterRapide`), avec le même choix
   « décaler » ou « mettre en veille ». Au-delà de 7 jours, une date précise propose la veille, comme sur la fiche. */
export function ReporterLigne({ etape, libelle, joursOuvres, occupe, refus, onReporter, onFerme }) {
  const [reportMode, setReportMode] = useState(null)
  const [date, setDate] = useState('')
  const veilleProposee = Boolean(date) && joursEntre(aujourdhuiCasa(), date) > VEILLE_PROPOSEE_APRES_JOURS
  const modeReport = reportMode || (veilleProposee ? 'veille' : 'decaler')
  return (
    <div className="cs-ligne__hors cs-ligne__hors--large" role="group" aria-label={`${libelle} : ${etape.lead_nom}`} data-testid="panneau-reporter">
      <ReporterRapide
        etape={etape} joursOuvres={joursOuvres} occupe={occupe} refus={refus} onDate={setDate} onFerme={onFerme}
        avant={<GenreReport modeReport={modeReport} reportMode={reportMode} setReportMode={setReportMode} veilleProposee={veilleProposee} />}
        suite={modeReport === 'decaler' && <p className="text-xs text-muted-foreground">{GLISSEMENT_DU_PLAN}</p>}
        onChoisir={({ rappelLe, rappelHeure, note }) => onReporter({
          rappel_le: rappelLe, ...(rappelHeure && { rappel_heure: rappelHeure }), ...(modeReport === 'veille' ? { mode: 'veille' } : {}), ...(note ? { note } : {}),
        })}
      />
    </div>
  )
}

export default function PanneauReporter({
  etape, busy, aujourdhui, modeReport, reportMode, setReportMode, veilleProposee, reportPasse,
  reportDate, setReportDate, reportHeure, setReportHeure,
  erreurRappel, setErreurRappel, erreurOutcome, onAnnuler, onConfirmer,
}) {
  // L5S-265 — la note du report : envoyée avec la date, le serveur la rend sur la ligne (`note`).
  const [noteReport, setNoteReport] = useState('')
  return (
    <div className="mt-2 flex flex-col gap-1.5">
      <GenreReport modeReport={modeReport} reportMode={reportMode} setReportMode={setReportMode} veilleProposee={veilleProposee} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <Label className="text-xs" htmlFor={`report-date-${etape.id}`}>Reporter au</Label>
          <Input id={`report-date-${etape.id}`} type="date" className="w-40"
                 min={aujourdhui} aria-invalid={reportPasse || Boolean(erreurRappel)}
                 aria-describedby={reportPasse || erreurRappel ? `erreur-report-date-${etape.id}` : undefined}
                 value={reportDate}
                 onChange={(e) => { setReportDate(e.target.value); setErreurRappel('') }} />
        </div>
        <div className="flex flex-col gap-1">
          <Label className="text-xs" htmlFor={`report-heure-${etape.id}`}>Heure</Label>
          <Input id={`report-heure-${etape.id}`} type="time" className="w-28"
                 aria-describedby={reportPasse || erreurRappel ? `erreur-report-date-${etape.id}` : undefined}
                 value={reportHeure}
                 onChange={(e) => { setReportHeure(e.target.value); setErreurRappel('') }} />
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <Label className="text-xs" htmlFor={`report-note-${etape.id}`}>Note</Label>
        <Textarea
          id={`report-note-${etape.id}`} rows={1} maxLength={LONGUEUR_NOTE} value={noteReport} dir="auto"
          placeholder="Facultatif : revient sur la ligne ce jour-là" onChange={(e) => setNoteReport(e.target.value)}
        />
      </div>
      {/* CAD46 — décaler une touche décale TOUT le plan (les touches
          suivantes et l'ancre `cadence_depart`, du même écart : garde
          CAD17 `GlissementDuPlanTests`). Sans cette phrase, la commerciale croyait
          bouger un rendez-vous et découvrait des semaines plus tard que le
          dossier avait dérivé. */}
      {modeReport === 'decaler' && (
        <p className="text-xs text-muted-foreground" data-testid="glissement-plan">
          {GLISSEMENT_DU_PLAN}
        </p>
      )}
      {/* SUIVI-REFUS — la date refusée par le serveur (400
          `erreurs.rappel_le`, message qui nomme « Reporter au ») s'affiche
          dans le MÊME emplacement que le refus d'écran, sous son champ. */}
      {(reportPasse || erreurRappel) && (
        <p className="text-xs cs-refus" role="alert" data-testid="erreur-report-date"
           id={`erreur-report-date-${etape.id}`}>
          {reportPasse
            ? '« Reporter au » : cette date est déjà passée — choisissez aujourd’hui ou une date à venir.'
            : erreurRappel}
        </p>
      )}
      {/* SUIVI-REFUS — les autres refus (touche déjà traitée, rôle,
          réseau…) : sous le geste, le même `erreur-outcome` que « Fait ». */}
      {erreurOutcome && (
        <p className="text-xs cs-refus" role="alert" data-testid="erreur-outcome">
          {erreurOutcome}
        </p>
      )}
      <div className="flex justify-end gap-1.5">
        <Button size="sm" variant="outline" disabled={busy} onClick={onAnnuler}>
          Annuler
        </Button>
        <BoutonDore size="sm" disabled={busy || !reportDate || reportPasse} onClick={() => onConfirmer(noteReport)}>
          Confirmer
        </BoutonDore>
      </div>
    </div>
  )
}

export function PanneauSauter({
  etape, busy, note, setNote, erreurOutcome, onAnnuler, onConfirmer,
}) {
  return (
    <div className="mt-2 flex flex-col gap-1.5">
      <Textarea
        rows={2} placeholder="Note (optionnelle) — pourquoi sauter cette relance ?"
        value={note} onChange={(e) => setNote(e.target.value)}
      />
      {/* CAD47 — « Sauter » faisait peur : rien ne disait que la cadence
          continue. La phrase vient du SERVEUR (`etape.suites.sauter`,
          dérivée du moteur, garde CAD17) : la touche suivante est
          programmée — ou, sur la dernière touche / une étape posée par le
          moteur, ce qui se passe réellement. */}
      <p className="text-xs text-muted-foreground" data-testid="suite-sauter">
        {suiteDuSaut(etape)}
      </p>
      {/* SUIVI-REFUS — ce que le serveur a refusé (touche déjà traitée,
          rôle, réseau…), SOUS le geste et en clair : le même `erreur-outcome`
          que le panneau « Fait » (un seul panneau est ouvert à la fois). */}
      {erreurOutcome && (
        <p className="text-xs cs-refus" role="alert" data-testid="erreur-outcome">
          {erreurOutcome}
        </p>
      )}
      <div className="flex justify-end gap-1.5">
        <Button size="sm" variant="outline" disabled={busy} onClick={onAnnuler}>
          Annuler
        </Button>
        <BoutonDore size="sm" disabled={busy} onClick={onConfirmer}>
          Confirmer
        </BoutonDore>
      </div>
    </div>
  )
}
