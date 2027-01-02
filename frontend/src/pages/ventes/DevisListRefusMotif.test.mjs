// QX26 — Structured loss reasons: refusal reason moves from an OPTIONAL
// window.prompt free-text to a MANDATORY modal with a MotifPerte select
// (company-scoped endpoint) + optional detail note. Verified against SOURCE
// (no node_modules in this worktree/lane).
//   node --test src/pages/ventes/DevisListRefusMotif.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { lireSourcesDevisList } from './devisList/lireSources.mjs'

// SPL203 — DevisList.jsx + devisList/*.{js,jsx} (le code suit ses déplacements).
const SRC = lireSourcesDevisList()

test('QX26 : plus aucun window.prompt pour le motif de refus', () => {
  assert.doesNotMatch(SRC, /window\.prompt\('Motif du refus/)
})

test('QX26 : crmApi.getMotifsPerte alimente la liste des motifs (taxonomie partagée)', () => {
  assert.match(SRC, /import crmApi from '\.\.\/\.\.\/api\/crmApi'/)
  // ENF15 — toutes les pages : l'appel porte désormais page/page_size (fetchAllPages).
  assert.match(SRC, /crmApi\.getMotifsPerte\(/)
})

test('QX26 : le bouton de confirmation reste désactivé sans motif sélectionné', () => {
  const start = SRC.indexOf('open={!!refusTarget}')
  assert.ok(start > 0, 'modale de refus introuvable')
  const modalBlock = SRC.slice(start, start + 1200)
  assert.match(modalBlock, /disabled=\{!refusMotifId\}/)
})

test('QX26 : submitRefus bloque sans refusMotifId (mandatory — jamais un refus silencieux)', () => {
  const body = SRC.slice(SRC.indexOf('const submitRefus = async'), SRC.indexOf('const submitRefus = async') + 500)
  assert.match(body, /if \(!d \|\| !refusMotifId\) return/)
  // ADEV44 — le corps est construit par corpsRefus (contrat devis_refuser.json),
  // plus jamais la clé non déclarée `motif_perte`.
  assert.match(body, /corpsRefus\(\{/)
  assert.doesNotMatch(SRC, /motif_perte: refusMotifId/)
})

test('QX26 : « Refuser » (fiche), « Il a dit non » (panneau) et l\'entrée du menu ouvrent la modale (openRefusModal), plus de handleRefuser direct', () => {
  assert.doesNotMatch(SRC, /onClick=\{\(\) => handleRefuser\(d\)\}/)
  assert.match(SRC, /onClick=\{\(\) => ctx\.openRefusModal\(d\)\}/)
  assert.match(SRC, /libelle: 'Le client a dit non',[^\n]*faire: \(\) => ctx\.openRefusModal\(d\)/)
})

test('ADEV119 : motifs archivés exclus de la modale', () => {
  // C-ADEV-VER4-030 — `motif_refus_valide` n'accepte qu'un motif ACTIF : un
  // motif archivé listé produisait un 409. Même forme que PerduPopover.jsx.
  const body = SRC.slice(SRC.indexOf('const openRefusModal = (d) =>'),
    SRC.indexOf('const closeRefusModal'))
  assert.match(body, /setMotifsPerte\(\(Array\.isArray\(rows\).*\.filter\(\(m\) => !m\.archived\)\)/)
})
