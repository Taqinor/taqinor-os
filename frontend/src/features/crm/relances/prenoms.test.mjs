// Aucun prénom en dur dans les deux dossiers du suivi commercial, tests compris
// (le dépôt est public). Zéro dépendance : `node --test`.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join, relative } from 'node:path'

const RELANCES = dirname(fileURLToPath(import.meta.url))
const SRC = join(RELANCES, '..', '..', '..')
const PAGES = join(SRC, 'pages', 'crm')

// Dans `pages/crm`, seuls les fichiers du suivi sont à nous.
const PAGES_DU_SUIVI = /^(Relances|ControleSuivi|controleSuivi|CrmCockpit|CockpitEquipe|Placement|ListeFroide|KpiRelances)/

// Les noms déjà rencontrés dans ces dossiers. Un prénom neuf s'ajoute ICI.
const PRENOMS = [
  'Meryem', 'Meriem', 'Reda', 'Réda', 'Sami', 'Sara', 'Salma', 'Fatima', 'Youssef',
  'Karim', 'Leila', 'Mehdi', 'Yassine', 'Abderrahmane', 'Aziz',
  // L5S-231 — et les noms de famille trouvés dans les jeux de test.
  'Alami', 'Benali', 'Bennani', 'Lahlou', 'Essaidi',
]
const MOTIF = new RegExp(`(?<![\\p{L}])(${PRENOMS.join('|')})(?![\\p{L}])`, 'iu')
// Des identifiants qui existent ailleurs dans le dépôt (chemins, clé de message
// partagée avec le serveur) : ils ne se renomment pas depuis l'écran.
const IDENTIFIANTS_CONNUS = /docs\/meryem\/|messages_meryem\.md|annonce_appel_reda/g

const CE_FICHIER = fileURLToPath(import.meta.url)

function fichiers(dossier) {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    const chemin = join(dossier, e.name)
    return e.isDirectory() ? fichiers(chemin) : [chemin]
  })
}

test('aucun prénom dans les deux dossiers du suivi, tests compris', () => {
  const cibles = [
    ...fichiers(RELANCES).filter((f) => f !== CE_FICHIER),
    ...readdirSync(PAGES).filter((n) => PAGES_DU_SUIVI.test(n)).map((n) => join(PAGES, n)),
  ]
  const trouves = []
  for (const fichier of cibles) {
    readFileSync(fichier, 'utf8').split('\n').forEach((ligne, i) => {
      if (MOTIF.test(ligne.replace(IDENTIFIANTS_CONNUS, ''))) {
        trouves.push(`${relative(SRC, fichier)}:${i + 1} ${ligne.trim()}`)
      }
    })
  }
  assert.deepEqual(trouves, [])
})
