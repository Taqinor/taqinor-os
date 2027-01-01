// Les gestes « Annuler » et « Arrêter la cadence » d'une ligne de l'écran
// « Suivi des relances » (`pages/crm/RelancesSuiviPage.jsx`).
import { useState } from 'react'
import { Button } from '../../../ui'
import ArretCadenceChamps from './ArretCadenceChamps'

// CAD50 — « Annuler » (retour arrière 24h, `crmApi.annulerRelanceEtape`) et
// « Arrêter la cadence » (motif obligatoire, `crmApi.arreterCadence` — même
// contrat que `SectionPipeline.jsx RelanceCadenceControls`) directement sur
// la ligne : les deux actions n'existaient jusqu'ici que sur la fiche du
// lead (`apps/crm/services.py annuler_touche_relance` porte déjà la fenêtre
// 24h, refus motivé au-delà). Contrairement au Cockpit
// (`RelancesDuJourWidget.jsx`), cet écran sert TOUS les statuts
// (`relance_etapes_periode`) : une touche fait/sautée récente est déjà dans
// `donnees.results`, aucun suivi local séparé n'est nécessaire ici. Rendu en
// `<li>` SIBLING de `RelanceEtapeRow` (jamais à l'intérieur — composant
// possédé par une autre lane) via un `Fragment` keyé.
// N8 — la règle est celle du serveur (`annulation`), la même que « Fait aujourd'hui » du cockpit ; les 24 h ne
// jugent que si elle n'est pas servie.
function estAnnulable(etape) {
  if (etape.annulation) return etape.statut !== 'a_faire' && Boolean(etape.annulation.possible)
  if (!etape.traite_le) return false
  if (etape.statut !== 'fait' && etape.statut !== 'sautee') return false
  return Date.now() - new Date(etape.traite_le).getTime() < 24 * 3600 * 1000
}

// L5S-280 — `enLigne` : rendu DANS la ligne (à la place des gestes), plus en rangée à part dessous.
export function AnnulerArreterControl({ etape, onAnnuler, onArreter, enLigne = false }) {
  const [ouvert, setOuvert] = useState(false)
  const [motif, setMotif] = useState('')
  const [busy, setBusy] = useState(false)
  const annulable = estAnnulable(etape)
  const arretable = etape.statut === 'a_faire'
  const motifServi = enLigne && !annulable && !arretable ? etape.annulation?.motif : ''
  if (!annulable && !arretable && !motifServi) return null

  const annuler = async () => {
    setBusy(true)
    try {
      await onAnnuler(etape.id)
    } finally {
      setBusy(false)
    }
  }

  const confirmerArret = async () => {
    const m = motif.trim()
    if (!m) return
    setBusy(true)
    try {
      const ok = await onArreter(etape.lead, m)
      if (ok) { setOuvert(false); setMotif('') }
    } finally {
      setBusy(false)
    }
  }

  const Balise = enLigne ? 'div' : 'li'
  return (
    <Balise
      className={enLigne ? 'cs-ligne__fait' : 'cs-ligne-suite flex flex-wrap items-center gap-1.5 pb-1 pl-1'}
      data-testid="cad50-controls"
    >
      {motifServi && <span className="cs-faite__motif">{motifServi}</span>}
      {annulable && (
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={annuler}>
          Annuler
        </Button>
      )}
      {arretable && (
        <ArretCadenceChamps
          ouvert={ouvert} motif={motif} busy={busy}
          onOuvrir={() => setOuvert(true)}
          onFermer={() => { setOuvert(false); setMotif('') }}
          onMotif={setMotif} onConfirmer={confirmerArret}
        />
      )}
    </Balise>
  )
}
