// VX239 — Doublons : prévenir à la création CLIENT (part a). Vérifié contre
// la SOURCE (pas de node_modules dans ce worktree/lane, donc pas de rendu RTL
// possible), même convention que
// `pages/crm/leads/views/ListViewCallReady.test.mjs`.
//   node --test src/hooks/useDuplicateCheckWiring.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const read = (rel) => readFileSync(join(HERE, rel), 'utf8')

// LW37 — le câblage VX239 a migré de LeadForm.jsx (fondue en adaptateur en LW13)
// vers SectionContact du cockpit ; LeadExpressModal/ClientForm/ClientQuick sont
// inchangés.
const SECTION_CONTACT = read('../features/crm/workspace/sections/SectionContact.jsx')
const LEAD_WORKSPACE = read('../features/crm/workspace/LeadWorkspace.jsx')
// L5F-185 — la règle du doublon d'un lead, écrite une fois : c'est elle qui appelle le hook.
const DOUBLONS_LEAD = read('../features/crm/doublonsLead.js')
const LEAD_EXPRESS = read('../pages/crm/leads/LeadExpressModal.jsx')
const CLIENT_FORM = read('../pages/crm/ClientForm.jsx')
const CLIENT_QUICK = read('../pages/ventes/ClientQuickCreateModal.jsx')

test('VX239 : SectionContact cherche les doublons par useDoublonsLead → useDuplicateCheck (exclut son propre lead en édition)', () => {
  assert.match(SECTION_CONTACT, /import \{ useDoublonsLead \} from '\.\.\/\.\.\/doublonsLead'/)
  assert.match(DOUBLONS_LEAD, /import \{ useDuplicateCheck \} from '\.\.\/\.\.\/hooks\/useDuplicateCheck'/)
  assert.match(DOUBLONS_LEAD, /const trouves = useDuplicateCheck\(cherche, email, options\)/)
  // L5F-212 — la fiche cherche UNE fois (saisie en cours, lead courant exclu) et
  // passe le résultat ; montée seule, la section cherche elle-même.
  // L5F-185 — le numéro n'est cherché qu'à partir de 8 chiffres.
  assert.match(LEAD_WORKSPACE, /const doublonsEnDirect = useDuplicateCheck\(\s*numeroCherchable\(getField\(state, 'telephone'\)\), getField\(state, 'email'\),\s*\{ exclude: state\.leadId \?\? undefined \},?\s*\)/)
  assert.match(LEAD_WORKSPACE, /refData=\{\{[\s\S]*?\bdoublonsEnDirect\b/)
  assert.match(SECTION_CONTACT, /const propres = useDoublonsLead\(recus \? '' : numeroCherchable\(v\('telephone'\)\), recus \? '' : v\('email'\), \{/)
  assert.match(SECTION_CONTACT, /const dupMatches = doublonsEnDirect \?\? propres/)
  assert.match(SECTION_CONTACT, /exclude: mode === 'edit' \? leadId : undefined/)
})

test('VX239 : SectionContact/LeadExpressModal posent <PhoneHint> (extrait de ClientForm)', () => {
  assert.match(SECTION_CONTACT, /import PhoneHint from '\.\.\/\.\.\/\.\.\/\.\.\/components\/PhoneHint'/)
  assert.match(SECTION_CONTACT, /<PhoneHint value=\{v\('telephone'\)\} testId="lf-tel-hint" \/>/)
  assert.match(LEAD_EXPRESS, /import PhoneHint from '..\/..\/..\/components\/PhoneHint'/)
  assert.match(LEAD_EXPRESS, /<PhoneHint value=\{telephone\} testId="lem-tel-hint" \/>/)
})

test('VX239 : ClientForm pose useDuplicateCheck ET <PhoneHint> (jusqu\'ici limité à l\'autocomplete NOM)', () => {
  assert.match(CLIENT_FORM, /import \{ useDuplicateCheck \} from '..\/..\/hooks\/useDuplicateCheck'/)
  assert.match(CLIENT_FORM, /import PhoneHint from '..\/..\/components\/PhoneHint'/)
  assert.match(CLIENT_FORM, /const dupMatches = useDuplicateCheck\(fields\.telephone, fields\.email\)/)
  assert.match(CLIENT_FORM, /<PhoneHint value=\{fields\.telephone\} testId="cf-tel-hint" \/>/)
  // ENF19 — l'avertissement est rendu par <AvertissementDoublons> (components/).
  assert.match(CLIENT_FORM, /<AvertissementDoublons matches=\{dupMatches\}/)
})

test('VX239 : ClientQuickCreateModal pose useDuplicateCheck ET <PhoneHint>', () => {
  assert.match(CLIENT_QUICK, /import \{ useDuplicateCheck \} from '..\/..\/hooks\/useDuplicateCheck'/)
  assert.match(CLIENT_QUICK, /import PhoneHint from '..\/..\/components\/PhoneHint'/)
  assert.match(CLIENT_QUICK, /const dupMatches = useDuplicateCheck\(telephone, email\)/)
  assert.match(CLIENT_QUICK, /<PhoneHint value=\{telephone\} testId="cqc-tel-hint" \/>/)
})
