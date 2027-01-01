// VX50 — garde CI anti-régression : sous 768px, `.data-table` se replie en
// cartes qui n'affichent le nom du champ que via `content: attr(data-label)`
// (index.css). Un fichier de page qui rend un tableau `className="data-table"`
// avec des `<td>` mais AUCUN `data-label` produit une pile de valeurs nues sur
// mobile (bug FactureList/RelancesPage corrigé par VX50). Ce test statique
// (fs + regex, ZÉRO dépendance) échoue si un tel fichier réapparaît.
//
// Runnable en Node pur : `node --test src/ui/datatable/data-label.guard.test.mjs`
// — ramassé par le job CI `node --test "src/**/*.test.mjs"` (frontend-static,
// .github/workflows/ci.yml). Extension .mjs délibérée (ERR-QAH-CI-TESTS-JS-
// JAMAIS-EXECUTES, 28/09/2026) : ce fichier était en `.js` et n'était donc
// ramassé NULLE PART (ni par ce glob node:test, ni par le glob vitest, limité
// à `*.test.jsx`) — jamais exécuté depuis sa création (VX50). Le renommer en
// `.mjs` le fait matcher le glob node:test EXISTANT sans toucher au workflow ;
// exclu du glob vitest `src/**/*.test.{jsx,js}` (voir vitest.config.js) —
// jamais double-exécuté.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
// frontend/src/ui/datatable → frontend/src
const SRC_DIR = join(__dirname, '..', '..')
const PAGES_DIR = join(SRC_DIR, 'pages')

// VX50 corrige FactureList.jsx + RelancesPage.jsx (portée de la tâche). Ces
// deux fichiers préexistants ont le MÊME bug (table.data-table + <td> sans
// data-label) mais sont HORS PÉRIMÈTRE ici — à corriger dans une tâche dédiée
// (voir docs/PLAN2.md/ERROR_PLAN.md) ; whitelist temporaire et EXPLICITE pour
// que la garde reste verte sans masquer une VRAIE régression ailleurs.
const PRE_EXISTING_EXCEPTIONS = new Set([
  join(PAGES_DIR, 'admin', 'TenantsConsole.jsx'),
  join(PAGES_DIR, 'ventes', 'BonCommandeList.jsx'),
])

// Liste récursive des fichiers .jsx sous src/pages/**.
function listJsxFiles(dir) {
  const out = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    const stat = statSync(full)
    if (stat.isDirectory()) {
      out.push(...listJsxFiles(full))
    } else if (entry.endsWith('.jsx') && !entry.endsWith('.test.jsx')) {
      out.push(full)
    }
  }
  return out
}

// SPL203 — une page découpée (move only) en un dossier frère de même nom à
// minuscule initiale (pages/ventes/DevisList.jsx → pages/ventes/devisList/,
// où vit la ligne DevisRow et ses `data-label`) est jugée comme UNE unité :
// la page + ses fichiers extraits. Sans dossier frère, rien ne change.
function lirePageEtSesExtraits(file) {
  const nom = file.slice(dirname(file).length + 1).replace(/\.jsx$/, '')
  const dossier = join(dirname(file), nom.charAt(0).toLowerCase() + nom.slice(1))
  let extraits = []
  try {
    if (nom.charAt(0) !== nom.charAt(0).toLowerCase() && statSync(dossier).isDirectory()) {
      extraits = readdirSync(dossier)
        .filter((f) => /\.jsx?$/.test(f) && !f.includes('.test.'))
        .map((f) => readFileSync(join(dossier, f), 'utf8'))
    }
  } catch { /* pas de dossier frère */ }
  const page = readFileSync(file, 'utf8')
  // L5F-149 — la ligne d'un tableau peut vivre dans un fichier voisin importé par la page
  // (`views/ListView.jsx` → `./LigneLead`) : une page qui pose elle-même le tableau est jugée
  // avec ses imports directs du même dossier, sinon le déplacement de la ligne ferait croire les libellés perdus.
  const voisins = !page.includes('className="data-table') ? [] : [...page.matchAll(/from '\.\/([A-Za-z0-9_]+)'/g)].map((m) => {
    for (const ext of ['.jsx', '.js']) {
      try { return readFileSync(join(dirname(file), m[1] + ext), 'utf8') } catch { /* autre extension */ }
    }
    return ''
  })
  return [page, ...extraits, ...voisins].join('\n')
}

test('tout fichier de page rendant un tableau data-table avec des <td> porte au moins un data-label', () => {
  const files = listJsxFiles(PAGES_DIR)
  const offenders = []

  for (const file of files) {
    if (PRE_EXISTING_EXCEPTIONS.has(file)) continue
    const content = lirePageEtSesExtraits(file)
    if (!content.includes('className="data-table')) continue
    const hasTd = /<td[\s>]/.test(content)
    if (!hasTd) continue
    const hasDataLabel = /data-label=/.test(content)
    if (!hasDataLabel) offenders.push(file)
  }

  assert.deepEqual(
    offenders, [],
    `Fichier(s) avec table.data-table + <td> mais ZÉRO data-label (carte mobile `
    + `sans libellé lisible) : ${offenders.join(', ')}`,
  )
})

test('sanity — au moins un fichier de page utilise réellement data-table (le test précédent ne passe pas par défaut d\'absence)', () => {
  const files = listJsxFiles(PAGES_DIR)
  const withDataTable = files.filter(
    (f) => readFileSync(f, 'utf8').includes('className="data-table'),
  )
  assert.ok(withDataTable.length > 0, 'aucun fichier pages/** ne rend .data-table — vérifier le scan')
})
