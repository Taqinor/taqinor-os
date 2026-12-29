// VX145(c) — Barre « vues enregistrées » partagée. Vérification de SOURCE
// (JSX, pas de node_modules RTL installés dans ce lane — cf. SigneDialog.test.mjs
// / MesEquipesCard.test.mjs pour le même pattern).
//   node --test src/components/SavedViewsBar.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const SRC = readFileSync(join(HERE, 'SavedViewsBar.jsx'), 'utf8')
// L'écran des leads vit dans la page et les fichiers qu'elle assemble.
const LEADS_SRC = ['LeadsPage.jsx', 'useFiltresLeads.js', 'BarreLeads.jsx'].map((f) => readFileSync(
  join(HERE, '..', 'pages', 'crm', 'leads', f), 'utf8',
)).join('\n')
const CLIENTS_SRC = readFileSync(
  join(HERE, '..', 'pages', 'crm', 'ClientList.jsx'), 'utf8',
)

test('SavedViewsBar : rend NULL sans aucune vue enregistrée (0 rangée dédiée)', () => {
  assert.match(SRC, /if \(!savedViews \|\| savedViews\.length === 0\) return null/)
})

test('SavedViewsBar : rend une puce appliquer + supprimer par vue enregistrée', () => {
  assert.match(SRC, /lp-saved-view-chip/)
  assert.match(SRC, /onClick=\{\(\) => onApply\(v\)\}/)
  assert.match(SRC, /onClick=\{\(\) => onDelete\(v\.name\)\}/)
})

test('SaveViewButton : déclencheur exporté séparément, pas de rangée dédiée à lui seul', () => {
  assert.match(SRC, /export function SaveViewButton\(\{ onSave \}\)/)
  assert.match(SRC, /⭐ Enregistrer cette vue/)
})

test('LeadsPage : le PICKER porte les vues (LB50) — SavedViewsBar reste le composant des AUTRES écrans, LeadsPage ne le rend plus', () => {
  // LB50 (blueprint cockpit) : le titre EST le sélecteur de vues ; les chips
  // inline et l'item ⋯ « Enregistrer » ont déménagé dans LeadViewPicker.
  assert.match(LEADS_SRC, /import LeadViewPicker from '\.\/LeadViewPicker'/)
  assert.match(LEADS_SRC, /<LeadViewPicker[\s\S]*?onApply=\{applySavedView\}[\s\S]*?onSave=\{saveCurrentView\}[\s\S]*?onDelete=\{deleteSavedView\}[\s\S]*?\/>/)
  assert.doesNotMatch(LEADS_SRC, /<SavedViewsBar/)
  assert.doesNotMatch(LEADS_SRC, /lp-saved-view-chip/)
})

test('ClientList : consomme SavedViewsBar + SaveViewButton (plus de balisage inline dupliqué)', () => {
  assert.match(CLIENTS_SRC, /import SavedViewsBar, \{ SaveViewButton \} from '\.\.\/\.\.\/components\/SavedViewsBar'/)
  assert.match(CLIENTS_SRC, /<SaveViewButton onSave=\{saveCurrentView\} \/>/)
  assert.match(CLIENTS_SRC, /<SavedViewsBar[\s\S]*?onApply=\{applyView\}[\s\S]*?onDelete=\{deleteView\}[\s\S]*?\/>/)
  assert.doesNotMatch(CLIENTS_SRC, /lp-saved-view-chip/)
})

test('LeadsPage : en-tête démote Doublons/Importer/Exporter dans un menu « ⋯ » (DropdownMenu)', () => {
  assert.match(LEADS_SRC, /<DropdownMenu[ >]/)
  assert.match(LEADS_SRC, /onSelect=\{\(\) => setShowDoublons\(true\)\}/)
  assert.match(LEADS_SRC, /onSelect=\{\(\) => setShowImport\(true\)\}/)
  assert.match(LEADS_SRC, /onSelect=\{exportFiltered\}/)
})

test('LeadsPage : en-tête garde + Nouveau lead / Express / ViewSwitcher comme contrôles de premier plan', () => {
  assert.match(LEADS_SRC, /\+ Nouveau lead/)
  // VX45 — l'emoji ⚡ a été remplacé par l'icône lucide <Zap/> ; on garde le
  // contrôle « Express » au premier plan (le libellé, pas l'emoji).
  assert.match(LEADS_SRC, /> Saisie express/)
  assert.match(LEADS_SRC, /<ViewSwitcher view=\{view\} setView=\{setView\}/)
})

// ── LB26 — « Copier le lien » (blueprint D5) ────────────────────────────────
// Prop ADDITIVE optionnelle `buildShareUrl` : ClientList (autre consommateur
// du composant partagé) ne la passe pas → comportement STRICTEMENT inchangé.

test('LB26→LB46 : buildShareUrl/inline/onMove sont des props OPTIONNELLES (signature additive — ClientList inchangé)', () => {
  assert.match(
    SRC,
    /export default function SavedViewsBar\(\{ savedViews, onApply, onDelete, buildShareUrl, inline, onMove \}\)/,
  )
})

test('LB26 : le bouton « Copier le lien » ne rend QUE quand buildShareUrl est fourni', () => {
  const idx = SRC.indexOf('{buildShareUrl && (')
  assert.ok(idx > 0)
  const block = SRC.slice(idx, idx + 300)
  assert.match(block, /className="lp-saved-view-share"/)
  assert.match(block, /onClick=\{\(\) => copyLink\(v\)\}/)
  assert.match(block, /aria-label=\{`Copier le lien de la vue \$\{v\.name\}`\}/)
})

test('LB26 : copyLink écrit dans le presse-papier puis toaste succès/erreur (jamais un échec silencieux)', () => {
  const start = SRC.indexOf('const copyLink = async (v) => {')
  assert.ok(start > 0)
  const block = SRC.slice(start, start + 350)
  assert.match(block, /navigator\.clipboard\.writeText\(buildShareUrl\(v\)\)/)
  assert.match(block, /toastSuccess\('Lien copié\.'\)/)
  assert.match(block, /toastError\('Copie du lien impossible\.'\)/)
})

test('LB26 : ClientList (autre consommateur du composant partagé) n’a PAS besoin de changer — buildShareUrl absente', () => {
  const idx = CLIENTS_SRC.indexOf('<SavedViewsBar')
  assert.ok(idx > 0)
  const block = CLIENTS_SRC.slice(idx, idx + 200)
  assert.doesNotMatch(block, /buildShareUrl/)
})

test('LB26 : LeadsPage câble buildShareUrl (sérialisé via urlFilters.js, base VIERGE)', () => {
  assert.match(LEADS_SRC, /const buildShareUrl = \(v\) => \{/)
  assert.match(LEADS_SRC, /writeFiltersToParams\(new URLSearchParams\(\), vFilters, vView\)/)
  assert.match(LEADS_SRC, /buildShareUrl=\{buildShareUrl\}/)
})
