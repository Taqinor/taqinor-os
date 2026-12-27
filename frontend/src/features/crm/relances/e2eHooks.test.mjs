// Contrat des accroches du suivi commercial (relevé : E2E_HOOKS.md).
// Zéro dépendance (node:test + node:fs, patron `features/calepinage/e2eHooks.test.mjs`) :
// exécutable via `node --test` sans npm/vitest installés.
//
// Trois garanties :
//  1. Aucune accroche du contrat ne peut disparaître de `E2E_HOOKS.md`.
//  2. `E2E_HOOKS.md` ne documente aucune accroche hors d'`ALL_HOOKS`.
//  3. Chaque accroche du relevé existe encore dans le fichier qu'il nomme ;
//     sinon le message la nomme.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { basename, dirname, join } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const DOC_PATH = join(HERE, 'E2E_HOOKS.md')
const SRC_ROOT = join(HERE, '..', '..', '..')

// Liste normative « accroche @ fichier » — toute extension passe par une entrée
// ICI + une ligne dans E2E_HOOKS.md, dans le MÊME commit.
export const ALL_HOOKS = [
  // ── DelegationDialog.jsx ──
  'bouton-deleguer-dossiers @ DelegationDialog.jsx',
  'delegation-apercu @ DelegationDialog.jsx',
  // ── PanneauProposerVisite.jsx ──
  'panneau-proposer-visite @ PanneauProposerVisite.jsx',
  // ── PanneauScriptAppel.jsx ──
  'a-noter @ PanneauScriptAppel.jsx',
  'aucune-question @ PanneauScriptAppel.jsx',
  'bandeau-profil-suppose @ PanneauScriptAppel.jsx',
  'consigne-24h-* @ PanneauScriptAppel.jsx',
  'consigne-contrat-inconnu @ PanneauScriptAppel.jsx',
  'consigne-hmt-inconnue @ PanneauScriptAppel.jsx',
  'consigne-issue @ PanneauScriptAppel.jsx',
  'consigne-question-* @ PanneauScriptAppel.jsx',
  'creneau-propose @ PanneauScriptAppel.jsx',
  'erreur-question-* @ PanneauScriptAppel.jsx',
  'fenetre-du-jour @ PanneauScriptAppel.jsx',
  'fenetre-plage @ PanneauScriptAppel.jsx',
  'fermeture-aucun-mois @ PanneauScriptAppel.jsx',
  'garde-fou-segment @ PanneauScriptAppel.jsx',
  'groupe-appel-visible @ PanneauScriptAppel.jsx',
  'jour-non-appelable @ PanneauScriptAppel.jsx',
  'ligne-visite-client @ PanneauScriptAppel.jsx',
  'mention-d7 @ PanneauScriptAppel.jsx',
  'non-compte @ PanneauScriptAppel.jsx',
  'non-compte-equipement-* @ PanneauScriptAppel.jsx',
  'non-compte-futures-charges @ PanneauScriptAppel.jsx',
  'non-compte-tranche-onee @ PanneauScriptAppel.jsx',
  'objection-* @ PanneauScriptAppel.jsx',
  'objections-appel @ PanneauScriptAppel.jsx',
  'panneau-script-appel @ PanneauScriptAppel.jsx',
  'periode-* @ PanneauScriptAppel.jsx',
  'question-appel-* @ PanneauScriptAppel.jsx',
  'questions-appel @ PanneauScriptAppel.jsx',
  'ramadan-pas-de-soir @ PanneauScriptAppel.jsx',
  'score-recalcule @ PanneauScriptAppel.jsx',
  'script-accroche @ PanneauScriptAppel.jsx',
  'sous-question-* @ PanneauScriptAppel.jsx',
  'texte-touche @ PanneauScriptAppel.jsx',
  'texte-touche-contenu @ PanneauScriptAppel.jsx',
  'unite-* @ PanneauScriptAppel.jsx',
  'visite-avant-devis-pro @ PanneauScriptAppel.jsx',
  'visite-point-eau @ PanneauScriptAppel.jsx',
  // ── PlanifierVisiteModal.jsx ──
  'creneaux-client @ PlanifierVisiteModal.jsx',
  // ── RelanceEtapeRow.jsx ──
  'aide-frein-principal @ RelanceEtapeRow.jsx',
  'avertissement-reponse @ RelanceEtapeRow.jsx',
  'badge-famille @ RelanceEtapeRow.jsx',
  'badge-langue @ RelanceEtapeRow.jsx',
  'badge-reportee @ RelanceEtapeRow.jsx',
  'badge-tache @ RelanceEtapeRow.jsx',
  'canal-adapte @ RelanceEtapeRow.jsx',
  'confirmation-reponse @ RelanceEtapeRow.jsx',
  'confirmer-sans-ouverture @ RelanceEtapeRow.jsx',
  'erreur-frein-principal @ RelanceEtapeRow.jsx',
  'erreur-langue @ RelanceEtapeRow.jsx',
  'erreur-outcome @ RelanceEtapeRow.jsx',
  'erreur-piece-recue @ RelanceEtapeRow.jsx',
  'erreur-raison-attente @ RelanceEtapeRow.jsx',
  'erreur-rappel-le @ RelanceEtapeRow.jsx',
  'erreur-report-date @ RelanceEtapeRow.jsx',
  'frein-principal @ RelanceEtapeRow.jsx',
  'glissement-plan @ RelanceEtapeRow.jsx',
  'motif-perte @ RelanceEtapeRow.jsx',
  'motif-perte-aucun @ RelanceEtapeRow.jsx',
  'motif-perte-illisibles @ RelanceEtapeRow.jsx',
  'ne-parle-que-darija @ RelanceEtapeRow.jsx',
  'ouvrir-messagerie @ RelanceEtapeRow.jsx',
  'panneau-piece-recue @ RelanceEtapeRow.jsx',
  'preference-contact @ RelanceEtapeRow.jsx',
  'proposition-perdu-junk @ RelanceEtapeRow.jsx',
  'raison-appeler @ RelanceEtapeRow.jsx',
  'raison-attente @ RelanceEtapeRow.jsx',
  'raison-confirmer @ RelanceEtapeRow.jsx',
  'raison-whatsapp @ RelanceEtapeRow.jsx',
  'rappel-message-ouvert @ RelanceEtapeRow.jsx',
  'relance-etape-row @ RelanceEtapeRow.jsx',
  'reponse-en-avance @ RelanceEtapeRow.jsx',
  'sous-reponses-* @ RelanceEtapeRow.jsx',
  'suite-piece-recue @ RelanceEtapeRow.jsx',
  'suite-reponse @ RelanceEtapeRow.jsx',
  'suite-sauter @ RelanceEtapeRow.jsx',
  'texte-touche @ RelanceEtapeRow.jsx',
  'texte-touche-contenu @ RelanceEtapeRow.jsx',
  'texte-touche-destinataire @ RelanceEtapeRow.jsx',
  'texte-touche-objet @ RelanceEtapeRow.jsx',
  'texte-touche-pdf @ RelanceEtapeRow.jsx',
  'touche-en-avance @ RelanceEtapeRow.jsx',
  'veille-proposee @ RelanceEtapeRow.jsx',
  'visite-infos @ RelanceEtapeRow.jsx',
  // ── ToucheMessageDialog.jsx ──
  'crochets-a-completer @ ToucheMessageDialog.jsx',
  'enregistrer-langue-client @ ToucheMessageDialog.jsx',
  'preuve-manquante @ ToucheMessageDialog.jsx',
  'repli-langue @ ToucheMessageDialog.jsx',
  'script-vocal @ ToucheMessageDialog.jsx',
  'touche-appel-dialogue @ ToucheMessageDialog.jsx',
  // ── CockpitEquipePage.jsx ──
  'cockpit-periode @ CockpitEquipePage.jsx',
  // ── ControleSuiviPanel.jsx ──
  'controle-aide-* @ ControleSuiviPanel.jsx',
  'controle-bascule-detail @ ControleSuiviPanel.jsx',
  'controle-comment-lire @ ControleSuiviPanel.jsx',
  'controle-commercial-actif @ ControleSuiviPanel.jsx',
  'controle-comparaison @ ControleSuiviPanel.jsx',
  'controle-detail @ ControleSuiviPanel.jsx',
  'controle-detail-corps @ ControleSuiviPanel.jsx',
  'controle-erreur-jours @ ControleSuiviPanel.jsx',
  'controle-erreur-owner @ ControleSuiviPanel.jsx',
  'controle-erreur-segment @ ControleSuiviPanel.jsx',
  'controle-exception-* @ ControleSuiviPanel.jsx',
  'controle-exception-ligne @ ControleSuiviPanel.jsx',
  'controle-exceptions @ ControleSuiviPanel.jsx',
  'controle-frise @ ControleSuiviPanel.jsx',
  'controle-jour-* @ ControleSuiviPanel.jsx',
  'controle-jour-annulees @ ControleSuiviPanel.jsx',
  'controle-jour-ligne @ ControleSuiviPanel.jsx',
  'controle-jour-liste @ ControleSuiviPanel.jsx',
  'controle-lecture-* @ ControleSuiviPanel.jsx',
  'controle-legende @ ControleSuiviPanel.jsx',
  'controle-ligne-etiquette @ ControleSuiviPanel.jsx',
  'controle-panne @ ControleSuiviPanel.jsx',
  'controle-pas-a-jour @ ControleSuiviPanel.jsx',
  'controle-phrase-periode @ ControleSuiviPanel.jsx',
  'controle-premier-contact @ ControleSuiviPanel.jsx',
  'controle-reste-* @ ControleSuiviPanel.jsx',
  'controle-resultats @ ControleSuiviPanel.jsx',
  'controle-segment-actif @ ControleSuiviPanel.jsx',
  'controle-selecteurs @ ControleSuiviPanel.jsx',
  'controle-seuils @ ControleSuiviPanel.jsx',
  'controle-squelette @ ControleSuiviPanel.jsx',
  'controle-squelette-detail @ ControleSuiviPanel.jsx',
  'controle-suivi-panel @ ControleSuiviPanel.jsx',
  'controle-total-* @ ControleSuiviPanel.jsx',
  'controle-type-* @ ControleSuiviPanel.jsx',
  'controle-verdict @ ControleSuiviPanel.jsx',
  // ── CrmCockpit.jsx ──
  'chaine-commerciale-panel @ CrmCockpit.jsx',
  'chaine-total-* @ CrmCockpit.jsx',
  'chaine-tuile-* @ CrmCockpit.jsx',
  'cockpit-controle-suivi @ CrmCockpit.jsx',
  'cockpit-file @ CrmCockpit.jsx',
  'crm-cockpit-stats @ CrmCockpit.jsx',
  // ── KpiRelancesPanel.jsx ──
  'kpi-relances-panel @ KpiRelancesPanel.jsx',
  // ── ListeFroideCard.jsx ──
  'liste-froide-ouverts @ ListeFroideCard.jsx',
  'liste-froide-succes @ ListeFroideCard.jsx',
  'liste-froide-vivier @ ListeFroideCard.jsx',
  // ── PlacementAnciensLeadsCard.jsx ──
  'placement-anciens-leads-card @ PlacementAnciensLeadsCard.jsx',
  // ── RelancesDuJourWidget.jsx ──
  'cad50-annuler-liste @ RelancesDuJourWidget.jsx',
  'cad99-cadences-echues @ RelancesDuJourWidget.jsx',
  'file-filtre-vide @ RelancesDuJourWidget.jsx',
  'file-pas-a-jour @ RelancesDuJourWidget.jsx',
  'file-progression @ RelancesDuJourWidget.jsx',
  'file-vide @ RelancesDuJourWidget.jsx',
  'relances-du-jour-widget @ RelancesDuJourWidget.jsx',
  // ── RelancesEquipePanel.jsx ──
  'equipe-legende-commercial @ RelancesEquipePanel.jsx',
  'equipe-legende-jours @ RelancesEquipePanel.jsx',
  'equipe-ligne-* @ RelancesEquipePanel.jsx',
  'equipe-tuile-a-temps @ RelancesEquipePanel.jsx',
  'equipe-tuile-attente @ RelancesEquipePanel.jsx',
  'equipe-tuile-reportees @ RelancesEquipePanel.jsx',
  'equipe-tuile-retard @ RelancesEquipePanel.jsx',
  'equipe-tuiles @ RelancesEquipePanel.jsx',
  'equipe-vide @ RelancesEquipePanel.jsx',
  'relances-equipe-panel @ RelancesEquipePanel.jsx',
  // ── RelancesSuiviPage.jsx ──
  'aide-incoherents @ RelancesSuiviPage.jsx',
  'mesure-attentes-par-raison @ RelancesSuiviPage.jsx',
  'mesure-cadence-panel @ RelancesSuiviPage.jsx',
  'mesure-delais-signature @ RelancesSuiviPage.jsx',
  'mesure-gestes-appareil @ RelancesSuiviPage.jsx',
  'mesure-joints-par-creneau @ RelancesSuiviPage.jsx',
  'mesure-par-segment @ RelancesSuiviPage.jsx',
  'mesure-segment-* @ RelancesSuiviPage.jsx',
  'mesure-taux-joint @ RelancesSuiviPage.jsx',
  'mesure-touches-converties @ RelancesSuiviPage.jsx',
  'suivi-pas-a-jour @ RelancesSuiviPage.jsx',
  // ── PlanifierVisiteModal.jsx ──
  'pv-date-prevue @ PlanifierVisiteModal.jsx',
  // ── ListeFroideCard.jsx ──
  'liste-froide-nombre-aide @ ListeFroideCard.jsx',
  'liste-froide-motif @ ListeFroideCard.jsx',
  // ── RelancesSuiviPage.jsx ──
  'suivi-liste @ RelancesSuiviPage.jsx',
  // ── RelanceEtapeRow.jsx ──
  'geste-* (data-aide) @ RelanceEtapeRow.jsx',
  'geste-noter-appel @ RelanceEtapeRow.jsx',
  'geste-envoyer-whatsapp @ RelanceEtapeRow.jsx',
  'geste-fixer-rappel @ RelanceEtapeRow.jsx',
  // ── PlanifierVisiteModal.jsx ──
  'geste-planifier-visite @ PlanifierVisiteModal.jsx',
  // ── ControleSuiviPanel.jsx ──
  'data-niveau @ ControleSuiviPanel.jsx',
  'data-etat @ ControleSuiviPanel.jsx',
  // ── RelancesEquipePanel.jsx ──
  'data-serie @ RelancesEquipePanel.jsx',
  // ── ControleSuiviPanel.jsx ──
  'opacity-50 @ ControleSuiviPanel.jsx',
  'ring-2 @ ControleSuiviPanel.jsx',
  // ── RelanceEtapeRow.jsx ──
  'is-invalid @ RelanceEtapeRow.jsx',
  // ── RelancesSuiviPage.jsx ──
  'overflow-x-auto @ RelancesSuiviPage.jsx',
  // ── CrmCockpit.jsx ──
  'md:grid-cols-2 @ CrmCockpit.jsx',
  // ── RelanceEtapeRow.jsx ──
  'taqinor.relance.brouillon.<id> (session) @ RelanceEtapeRow.jsx',
  // ── ControleSuiviPanel.jsx ──
  'crm.cockpit.controle.detail (local) @ ControleSuiviPanel.jsx',
  // ── RelancesSuiviPage.jsx ──
  'crm.priseEnMainFermee.<compte> (session) @ RelancesSuiviPage.jsx',
  // ── commun.js ──
  'relances:montrer-exemple (nom) @ commun.js',
  // ── RelancesSuiviPage.jsx ──
  'relances:montrer-exemple (écoute) @ RelancesSuiviPage.jsx',
  // ── copieLocale.js ──
  'priseEnMain:copie @ copieLocale.js',
  // ── session-bridge.js ──
  'taqinor:auth-logout @ session-bridge.js',
  // ── module.config.jsx ──
  '/crm/relances @ module.config.jsx',
  '/crm/cockpit @ module.config.jsx',
  '/crm/cockpit-equipe @ module.config.jsx',
  // ── RelancesSuiviPage.jsx ──
  '?statut= @ RelancesSuiviPage.jsx',
  // ── ControleSuiviPanel.jsx ──
  '/crm/relances (lien du contrôle) @ ControleSuiviPanel.jsx',
  '/crm/leads?lead= (contrôle) @ ControleSuiviPanel.jsx',
  // ── CrmCockpit.jsx ──
  '/crm/leads?lead= (cockpit) @ CrmCockpit.jsx',
  // ── RelancesDuJourWidget.jsx ──
  '/crm/leads?lead= (file du jour) @ RelancesDuJourWidget.jsx',
  // ── RelanceEtapeRow.jsx ──
  '/ventes/devis/nouveau?lead= @ RelanceEtapeRow.jsx',
  '/ventes/devis?devis= @ RelanceEtapeRow.jsx',
  '/visites/<id> @ RelanceEtapeRow.jsx',
  // ── ToucheMessageDialog.jsx ──
  '/parametres @ ToucheMessageDialog.jsx',
]

// Une cellule en code : `x`, ou `` x `` quand x contient lui-même un accent grave.
function cellule(brut) {
  const t = brut.trim()
  if (t.startsWith('``')) return t.slice(2, -2).trim()
  return t.startsWith('`') ? t.slice(1, -1) : t
}

// Lignes de tableau : 4 colonnes (data-testid) ou 5 (fragment explicite).
function lignesDuReleve() {
  const lignes = []
  for (const ligne of readFileSync(DOC_PATH, 'utf8').split(/\r?\n/)) {
    if (!ligne.startsWith('| `')) continue
    const cellules = ligne.slice(1, -1).split('|')
    const [accroche, ...reste] = cellules
    const fragment = cellules.length === 5 ? cellule(reste.shift()) : null
    const [fichier, fois] = reste
    lignes.push({ accroche: cellule(accroche), fragment, fichier: cellule(fichier), fois: Number(fois) })
  }
  return lignes
}

// Les écritures qui posent un `data-testid` donné.
function ecritures({ accroche, fragment }) {
  if (fragment) return [fragment]
  if (accroche.endsWith('*')) return ['data-testid={`' + accroche.slice(0, -1) + '${']
  return [`data-testid="${accroche}"`, `testId="${accroche}"`]
}

test('E2E_HOOKS.md publie exactement les accroches de la liste normative', () => {
  const documentees = lignesDuReleve().map((l) => `${l.accroche} @ ${basename(l.fichier)}`)
  const manquantes = ALL_HOOKS.filter((h) => !documentees.includes(h))
  const inconnues = documentees.filter((h) => !ALL_HOOKS.includes(h))
  assert.deepEqual(manquantes, [], `accroches manquantes dans E2E_HOOKS.md : ${manquantes.join(', ')}`)
  assert.deepEqual(inconnues, [], `accroches hors de la liste normative : ${inconnues.join(', ')}`)
})

test('chaque accroche du relevé existe encore dans le fichier qu’il nomme', () => {
  const perdues = []
  for (const ligne of lignesDuReleve()) {
    const source = readFileSync(join(SRC_ROOT, ligne.fichier), 'utf8')
    const trouvees = ecritures(ligne).reduce((n, e) => n + source.split(e).length - 1, 0)
    if (!(ligne.fois >= 1) || trouvees < ligne.fois) {
      perdues.push(`« ${ligne.accroche} » dans ${ligne.fichier} (attendue ${ligne.fois} fois, trouvée ${trouvees})`)
    }
  }
  assert.deepEqual(perdues, [], `accroches introuvables : ${perdues.join(' ; ')}`)
})
