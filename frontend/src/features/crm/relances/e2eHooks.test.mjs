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
import { dirname, join } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const DOC_PATH = join(HERE, 'E2E_HOOKS.md')
const SRC_ROOT = join(HERE, '..', '..', '..')

// Liste normative des accroches, par leur NOM seul : une accroche ajoutée, renommée
// ou retirée passe par une entrée ICI + une ligne dans E2E_HOOKS.md, dans le MÊME
// commit. Le fichier qui la porte ne se lit que dans le relevé : un rangement qui
// déménage une accroche corrige la colonne « Fichier », jamais ce test.
export const ALL_HOOKS = [
  'bouton-deleguer-dossiers',
  'delegation-apercu',
  'delegation-dialog',
  'panneau-proposer-visite',
  'a-noter',
  'aucune-question',
  'bandeau-profil-suppose',
  'consigne-24h-*',
  'consigne-contrat-inconnu',
  'consigne-hmt-inconnue',
  'consigne-issue',
  'consigne-question-*',
  'creneau-propose',
  'erreur-question-*',
  'fenetre-du-jour',
  'fenetre-plage',
  'fermeture-aucun-mois',
  'garde-fou-segment',
  'groupe-appel-visible',
  'jour-non-appelable',
  'ligne-visite-client',
  'mention-d7',
  'non-compte',
  'non-compte-equipement-*',
  'non-compte-futures-charges',
  'non-compte-tranche-onee',
  'objection-*',
  'objections-appel',
  'panneau-script-appel',
  'periode-*',
  'question-appel-*',
  'questions-appel',
  'ramadan-pas-de-soir',
  'score-recalcule',
  'script-accroche',
  'sous-question-*',
  'texte-touche',
  'texte-touche-contenu',
  'unite-*',
  'visite-avant-devis-pro',
  'visite-point-eau',
  'creneaux-client',
  'aide-frein-principal',
  'avertissement-reponse',
  'badge-famille',
  'badge-langue',
  'badge-reportee',
  'badge-tache',
  'canal-adapte',
  'confirmation-reponse',
  'confirmer-sans-ouverture',
  'erreur-frein-principal',
  'erreur-langue',
  'erreur-motif-perte',
  'erreur-motif-refus',
  'erreur-perdu-junk',
  'erreur-outcome',
  'erreur-piece-recue',
  'erreur-raison-attente',
  'erreur-rappel-le',
  'erreur-report-date',
  'frein-principal',
  'glissement-plan',
  'motif-perte',
  'motif-perte-aucun',
  'motif-perte-illisibles',
  'ne-parle-que-darija',
  'ouvrir-messagerie',
  'panneau-piece-recue',
  'preference-contact',
  'proposition-perdu-junk',
  'raison-appeler',
  'raison-attente',
  'raison-confirmer',
  'raison-whatsapp',
  'rappel-message-ouvert',
  'relance-etape-row',
  'reponse-en-avance',
  'sous-reponses-*',
  'suite-piece-recue',
  'suite-reponse',
  'suite-sauter',
  'texte-touche-destinataire',
  'texte-touche-objet',
  'texte-touche-pdf',
  'touche-en-avance',
  'veille-proposee',
  'visite-infos',
  'crochets-a-completer',
  'enregistrer-langue-client',
  'preuve-manquante',
  'repli-langue',
  'script-vocal',
  'touche-appel-dialogue',
  'cockpit-periode',
  'cockpit-total-objectifs',
  'controle-aide-*',
  'controle-bascule-detail',
  'controle-comment-lire',
  'controle-commercial-actif',
  'controle-comparaison',
  'controle-detail',
  'controle-detail-corps',
  'controle-erreur-autre',
  'controle-erreur-jours',
  'controle-erreur-owner',
  'controle-erreur-segment',
  'controle-exception-*',
  'controle-exception-ligne',
  'controle-exceptions',
  'controle-frise',
  'controle-jour-*',
  'controle-jour-annulees',
  'controle-jour-ligne',
  'controle-jour-liste',
  'controle-lecture-*',
  'controle-legende',
  'controle-ligne-etiquette',
  'controle-panne',
  'controle-pas-a-jour',
  'controle-phrase-periode',
  'controle-premier-contact',
  'controle-reste-*',
  'controle-resultats',
  'controle-segment-actif',
  'controle-selecteurs',
  'controle-seuils',
  'controle-squelette',
  'controle-squelette-detail',
  'controle-suivi-panel',
  'controle-total-*',
  'controle-type-*',
  'controle-verdict',
  'chaine-commerciale-panel',
  'chaine-total-*',
  'chaine-tuile-*',
  'cockpit-controle-suivi',
  'cockpit-file',
  'crm-cockpit-stats',
  'kpi-relances-panel',
  'liste-froide-card',
  'liste-froide-ouverts',
  'liste-froide-succes',
  'liste-froide-vivier',
  'placement-anciens-leads-card',
  'bandeau-geste',
  'ordre-file',
  'rappels-manuels',
  'echec-ligne',
  'cad50-arreter-motif',
  'cad99-cadences-echues',
  'file-filtre-vide',
  'file-pas-a-jour',
  'file-progression',
  'file-vide',
  'relances-du-jour-widget',
  'equipe-barres',
  'equipe-legende-commercial',
  'equipe-legende-jours',
  'equipe-ligne-*',
  'equipe-tuile-a-temps',
  'equipe-tuile-attente',
  'equipe-tuile-reportees',
  'equipe-tuile-retard',
  'equipe-tuiles',
  'equipe-vide',
  'relances-equipe-panel',
  'aide-incoherents',
  'mesure-attentes-par-raison',
  'mesure-cadence-panel',
  'mesure-delais-signature',
  'mesure-gestes-appareil',
  'mesure-joints-par-creneau',
  'mesure-par-segment',
  'mesure-segment-*',
  'mesure-taux-joint',
  'mesure-touches-converties',
  'suivi-pas-a-jour',
  'pv-date-prevue',
  'liste-froide-nombre-aide',
  'liste-froide-motif',
  'suivi-liste',
  'geste-* (data-aide)',
  'geste-noter-appel',
  'geste-envoyer-whatsapp',
  'geste-fixer-rappel',
  'geste-planifier-visite',
  'data-niveau',
  'data-etat',
  'data-serie',
  'border-dashed',
  'ring-2',
  'is-invalid',
  'overflow-x-auto',
  'md:grid-cols-2',
  'taqinor.relance.appel',
  'taqinor.relance.brouillon.<id> (session)',
  'crm.cockpit.controle.detail (local)',
  'crm.priseEnMainFermee.<compte> (session)',
  'relances:montrer-exemple (nom)',
  'relances:montrer-exemple (écoute)',
  'priseEnMain:copie',
  'taqinor:auth-logout',
  '/crm/relances',
  '/crm/cockpit',
  '/crm/cockpit-equipe',
  '?statut=',
  '/crm/relances (lien du contrôle)',
  '/crm/leads?lead= (contrôle)',
  '/crm/leads?lead= (cockpit)',
  '/crm/leads?lead= (file du jour)',
  '/ventes/devis/nouveau?lead=',
  '/ventes/devis?devis=',
  '/visites/<id>',
  '/parametres',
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
  const documentees = [...new Set(lignesDuReleve().map((l) => l.accroche))]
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

// L5S-185 / L5S-168 — ce que le relevé dit « là » ou « déplacé » est encore écrit dans le fichier qui le porte.
function titresDuTableau(titre) {
  const section = readFileSync(DOC_PATH, 'utf8').split(titre)[1].split(/\n#{2,3} /)[0]
  return section.split(/\r?\n/).filter((l) => l.startsWith('| ') && !l.startsWith('| Ancien')).map((l) => l.slice(1, -1).split('|').map((c) => c.trim()))
}
// Guillemets français ; l'apostrophe se lit dans ses trois écritures.
const cites = (texte) => [...texte.matchAll(/« ([^»]+) »/g)].map((m) => m[1])
const plat = (t) => t.replace(/&apos;|’/g, "'")

test('L5S-185 chaque filtre de l’ancienne page de suivi a sa place, et son libellé existe', () => {
  const page = plat(readFileSync(join(SRC_ROOT, 'pages/crm/RelancesSuiviPage.jsx'), 'utf8'))
  const lignes = titresDuTableau("### Les filtres de l'ancienne page `/crm/relances`\n")
  assert.equal(lignes.length, 7)
  for (const [ancien, ou, etat] of lignes) {
    assert.ok(ou && etat, `sans réponse : ${ancien}`)
    const libelles = cites(/^renommé/.test(etat) ? ou : ancien).filter((l) => l !== 'Afficher' && l !== 'Déléguer')
    for (const l of libelles) assert.ok(page.includes(l), `« ${l} » n'est plus sur la page`)
  }
  assert.ok(page.includes('<MenuAfficher') && page.includes('<BoutonDeleguerDossiers'))
})

test('L5S-168 chaque nombre de l’ancien bloc d’équipe est sur la page Équipe, et l’ancienne adresse y mène', () => {
  const lire = (f) => plat(readFileSync(join(SRC_ROOT, f), 'utf8'))
  const bloc = lire('pages/crm/RelancesEquipePanel.jsx') + lire('features/crm/relances/libellesSuivi.js')
  const lignes = titresDuTableau("## Où est passé l'ancien bloc d'équipe (L5S-168)\n")
  assert.equal(lignes.length, 8)
  for (const [ancien, ou, etat] of lignes) {
    assert.ok(ou && etat, `sans réponse : ${ancien}`)
    for (const l of cites(ancien)) assert.ok(bloc.includes(l), `« ${l} » n'est plus dans la « Vue d'équipe »`)
  }
  assert.match(lire('pages/crm/CockpitEquipePage.jsx'), /<RelancesEquipePanel /)
  assert.match(lire('features/crm/relances/ColonneSuivi.jsx'), /<Link to="\/crm\/cockpit-equipe"/)
})
