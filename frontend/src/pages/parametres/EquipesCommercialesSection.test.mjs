// ZSAL3 — Admin CRUD des équipes commerciales (Paramètres → CRM). Vérification
// de SOURCE (JSX, pas de node_modules installés dans ce lane).
//   node --test src/pages/parametres/EquipesCommercialesSection.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const SRC = readFileSync(join(HERE, 'EquipesCommercialesSection.jsx'), 'utf8')
const LEADS_SRC = readFileSync(join(HERE, 'LeadsSection.jsx'), 'utf8')
const CRMAPI_SRC = readFileSync(
  join(HERE, '..', '..', 'api', 'crmApi.js'), 'utf8')

test('crmApi expose getEquipes / saveEquipe / deleteEquipe (CRUD complet)', () => {
  assert.match(CRMAPI_SRC, /getEquipes: \(params\) => api\.get\('\/crm\/equipes\/', \{ params \}\)/)
  assert.match(CRMAPI_SRC, /saveEquipe: \(id, data\) =>/)
  assert.match(CRMAPI_SRC, /deleteEquipe: \(id\) => api\.delete\(`\/crm\/equipes\/\$\{id\}\/`\)/)
})

// TP-34 (D-PP-46) — les gestes sur les équipes sont dans EquipeSection.
const EQUIPE = readFileSync(join(HERE, 'EquipeSection.jsx'), 'utf8')

test('création et modification : crmApi.saveEquipe dans Équipe — pas de company envoyée par le front', () => {
  assert.match(EQUIPE, /crmApi\.saveEquipe\(id, donnees\)/)
  const dialogue = EQUIPE.slice(EQUIPE.indexOf('function EquipeDialog'), EQUIPE.indexOf('function PosteDialog'))
  assert.doesNotMatch(dialogue, /company/)
})

test('archivage écrit actif sans supprimer (distinct de la suppression définitive)', () => {
  assert.match(EQUIPE, /\{ actif: archivee \}/)
  assert.match(EQUIPE, /crmApi\.deleteEquipe\(equipe\.id\)/)
})

test('suppression définitive demande confirmation (jamais silencieuse)', () => {
  const delBody = EQUIPE.slice(EQUIPE.indexOf('const supprimer ='), EQUIPE.indexOf('function PosteDialog'))
  // APAR41 — dialogue de confirmation MAISON (useConfirmDialog), jamais window.confirm ;
  // la suppression n'est appelée qu'après un accord explicite.
  assert.match(delBody, /if \(!\(await confirmDelete\(/)
  assert.doesNotMatch(delBody, /window\.confirm\(/)
})

test('la liste des Leads ne modifie plus les équipes', () => {
  assert.doesNotMatch(SRC, /saveEquipe\(|deleteEquipe\(/)
})

test('LeadsSection monte EquipesCommercialesSection avec les assignables déjà chargés', () => {
  assert.match(LEADS_SRC, /import EquipesCommercialesSection from '\.\/EquipesCommercialesSection'/)
  assert.match(LEADS_SRC, /<EquipesCommercialesSection assignables=\{assignables\} \/>/)
})

test('commercial par défaut : choisi par le responsable, envoyé aux réglages d’attribution (vide = null)', () => {
  // Fondateur 13/11/2026 — un lead que le responsable n'attribue pas part
  // chez ce commercial au délai ; le choix passe par PATCH crm/dispatch/reglages/.
  const EDITEUR = readFileSync(join(HERE, 'ReglesAttributionEditor.jsx'), 'utf8')
  assert.match(EDITEUR, /value=\{equipe\.commercial_par_defaut \?\? ''\}/)
  assert.match(EDITEUR, /commercial_par_defaut: e\.target\.value === '' \? null : Number\(e\.target\.value\)/)
  assert.match(CRMAPI_SRC, /saveReglagesDispatch: \(equipeId, data\) => api\.patch\(`\/crm\/dispatch\/reglages\/\$\{equipeId\}\/`, data\)/)
})
