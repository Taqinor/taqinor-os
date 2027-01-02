// VX222 — « Relancer ce devis » : le pendant devis de la relance facture.
// Un devis « Envoyé » propose « Relancer » → MÊME modale WhatsApp en mode
// relance (message de rappel, pas envoi initial) + note au chatter (VX97) ;
// aperçu-puis-clic, jamais d'envoi automatique ; l'action n'existe que sur
// `statut === 'envoye'`. Test SOURCE (aucun node_modules dans ce worktree).
//   node --test src/pages/ventes/DevisListVX222Relance.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { lireSourcesDevisList } from './devisList/lireSources.mjs'

// SPL203 — DevisList.jsx + devisList/*.{js,jsx} (le code suit ses déplacements).
const SRC = lireSourcesDevisList()

test('VX222 : un bouton « Relancer » n\'apparaît que sur un devis « envoye »', () => {
  // Lot 8 — la table des actions décide QUAND, le bouton partagé dit QUOI.
  assert.match(SRC, /const attendReponse = \(d\) => d\.statut === 'envoye' && d\.is_active !== false/)
  assert.match(SRC, /cle: 'relancer', libelle: 'Relancer',\s*quand: \(d, droits\) => attendReponse\(d\) && droits\.peutModifier/)
  assert.match(SRC, /relancer: \(\) => ctx\.handleRelancer\(d\)/)
})

test('VX222 : « Relancer » rouvre l\'aperçu WhatsApp EXISTANT en mode relance (lecture seule)', () => {
  // handleRelancer arme le mode relance PUIS réutilise handleEnvoyer
  // (whatsappPreviewDevis) — aucune action mutante à l\'ouverture.
  assert.match(SRC, /const handleRelancer = \(d\) => \{ setRelanceMode\(true\); handleEnvoyer\(d\) \}/)
  assert.match(SRC, /const \[relanceMode, setRelanceMode\] = useState\(false\)/)
})

test('VX222 : fermer la modale réinitialise le mode relance (un « Envoyer » ultérieur repart en mode initial)', () => {
  const closeBody = SRC.slice(SRC.indexOf('const closeWaModal ='),
    SRC.indexOf('const closeWaModal =') + 160)
  assert.match(closeBody, /setRelanceMode\(false\)/)
})

test('VX222 : le clic réel « Ouvrir WhatsApp » en mode relance porte un message de RAPPEL', () => {
  const openBody = SRC.slice(SRC.indexOf('const openWhatsApp = async'),
    SRC.indexOf('const openWhatsApp = async') + 900)
  assert.match(openBody, /if \(relanceMode\)/)
  assert.match(openBody, /buildRelanceWaUrl\(waData, waTarget\.reference\)/)
})

test('VX222 : la relance est consignée au chatter du devis (noterDevis) et jamais bloquante', () => {
  const openBody = SRC.slice(SRC.indexOf('const openWhatsApp = async'),
    SRC.indexOf('const openWhatsApp = async') + 1200)
  assert.match(openBody, /if \(relanceMode\) demanderSiEnvoyee\(waTarget\)/)
  // L5 ventes lot 6 — la note dit « préparée » à l'ouverture, « envoyée » quand la
  // personne le confirme ; aucune des deux n'est attendue, un refus est rattrapé.
  const demande = SRC.match(/const demanderSiEnvoyee = \(d\) => \{[\s\S]*?\n  \}/)?.[0] ?? ''
  assert.match(demande, /noterRelanceDevis\(d, 'préparée'\)\.catch\(/)
  assert.match(demande, /onClick: \(\) => noterRelanceDevis\(d, 'envoyée'\)[\s\S]*?\.catch\(/)
  assert.doesNotMatch(demande, /await/)
  const note = readFileSync(new URL('../../features/ventes/aFaire/useRelances.js', import.meta.url), 'utf8')
  assert.match(note, /noterRelanceDevis = [^\n]*\n\s*ventesApi\.noterDevis\(d\.id, `Relance du devis /)
})

test('AMSG37 : le message de rappel est le texte SERVI (waData.message_relance), jamais un texte codé', () => {
  const helper = SRC.slice(SRC.indexOf('function buildRelanceMessage'),
    SRC.indexOf('function buildRelanceMessage') + 500)
  assert.match(helper, /waData\?\.message_relance/)
  assert.doesNotMatch(helper, /petit rappel concernant votre devis/)
})
