// Tests du module canonique des étapes pipeline (vue kanban & co).
// Exécutés en CI : node --test src/features/crm/stages.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import {
  PIPELINE_STAGES,
  STAGE_LABELS,
  STAGE_COLORS,
  groupLeadsByStage,
  filterLeads,
  neufChiffresTel,
  isPerdu,
  tagList,
  latestDevisTotal,
  montantsDevis,
  devisRetenu,
  initials,
  EMPTY_FILTERS,
  funnelRank,
  isStageMoveAllowed,
  isStageMoveBackward,
  LEAD_SORTERS,
  TRI_OPTIONS,
  sortLeads,
  archivedParam,
  nomLead,
  relanceEnRetard,
  toucheEnRetard,
} from './stages.js'

// ── Ordre fondateur 2026-09-01 — tri des leads ──────────────────────────────
// Défaut « recent » : le DERNIER lead arrivé en haut. Priorité et score
// deviennent des OPTIONS (avant : priorité haute imposée en tête de colonne).
const L = (id, date, priorite = 'normale', score = 0, stage = 'NEW') => ({
  id, date_creation: date, priorite, score, stage,
})

test('tri par défaut « recent » : le dernier lead arrivé en haut, priorité IGNORÉE', () => {
  const vieuxHaute = L(1, '2026-01-01T10:00:00Z', 'haute')
  const recentNormale = L(2, '2026-08-30T10:00:00Z', 'normale')
  const milieu = L(3, '2026-05-15T10:00:00Z', 'basse')
  const tries = sortLeads([vieuxHaute, milieu, recentNormale], 'recent')
  assert.deepEqual(tries.map((l) => l.id), [2, 3, 1])
  // Clé inconnue / absente → repli « recent », jamais un ordre surprise.
  assert.deepEqual(sortLeads([vieuxHaute, recentNormale], 'inconnu').map((l) => l.id), [2, 1])
})

test('tri « ancien » : inverse exact de « recent »', () => {
  const a = L(1, '2026-01-01T10:00:00Z')
  const b = L(2, '2026-08-30T10:00:00Z')
  assert.deepEqual(sortLeads([a, b], 'ancien').map((l) => l.id), [1, 2])
})

test('tri « priorite » : haute d’abord puis récent (l’ancien ordre kanban, devenu une OPTION)', () => {
  const hauteVieille = L(1, '2026-01-01T10:00:00Z', 'haute')
  const normaleRecente = L(2, '2026-08-30T10:00:00Z', 'normale')
  const hauteRecente = L(3, '2026-06-01T10:00:00Z', 'haute')
  const tries = sortLeads([normaleRecente, hauteVieille, hauteRecente], 'priorite')
  assert.deepEqual(tries.map((l) => l.id), [3, 1, 2])
})

test('tri « score » : chauds d’abord, récent à égalité', () => {
  const froid = L(1, '2026-08-30T10:00:00Z', 'normale', 10)
  const chaud = L(2, '2026-01-01T10:00:00Z', 'normale', 90)
  const chaudRecent = L(3, '2026-08-01T10:00:00Z', 'normale', 90)
  assert.deepEqual(
    sortLeads([froid, chaud, chaudRecent], 'score').map((l) => l.id), [3, 2, 1])
})

test('groupLeadsByStage : défaut « recent » DANS chaque colonne ; « priorite » disponible', () => {
  const leads = [
    L(1, '2026-01-01T10:00:00Z', 'haute', 0, 'NEW'),
    L(2, '2026-08-30T10:00:00Z', 'normale', 0, 'NEW'),
  ]
  const colNew = groupLeadsByStage(leads).find((c) => c.key === 'NEW')
  assert.deepEqual(colNew.leads.map((l) => l.id), [2, 1])
  const colNewPrio = groupLeadsByStage(leads, 'priorite').find((c) => c.key === 'NEW')
  assert.deepEqual(colNewPrio.leads.map((l) => l.id), [1, 2])
})

test('« tri » est un ORDRE, pas un filtre : défaut « recent », ignoré par filterLeads, options complètes', () => {
  // Le neutre reste « recent » (vues et adresses d'avant) ; l'ouverture pose « urgence ».
  assert.equal(EMPTY_FILTERS.tri, 'recent')
  assert.deepEqual(TRI_OPTIONS.map((o) => o.value),
    ['urgence', 'recent', 'contact', 'facture', 'nom', 'ancien', 'priorite', 'score'])
  for (const { value } of TRI_OPTIONS) {
    assert.ok(LEAD_SORTERS[value], `comparateur manquant pour ${value}`)
  }
  const leads = [L(1, '2026-01-01T10:00:00Z'), L(2, '2026-08-30T10:00:00Z')]
  assert.equal(filterLeads(leads, { ...EMPTY_FILTERS, tri: 'ancien' }).length, 2)
})

// ENF19 — la vérité des libellés est STAGES.py (règle n°2) : le miroir est
// comparé au fichier racine au lieu d'en recopier les libellés ici.
function libellesDeStagesPy() {
  const texte = readFileSync(new URL('../../../../STAGES.py', import.meta.url), 'utf8')
  const debut = texte.indexOf('STAGE_LABELS')
  const bloc = texte.slice(debut, texte.indexOf('}', debut))
  const paires = {}
  for (const ligne of bloc.split('\n').slice(1)) {
    const sep = ligne.indexOf(':')
    if (sep < 0) continue
    const cle = ligne.slice(0, sep).trim()
    const valeur = ligne.slice(sep + 1).trim().replace(/,$/, '')
    paires[cle] = JSON.parse(valeur)
  }
  return paires
}

test('les 6 étapes canoniques, dans l’ordre de l’entonnoir (STAGES.py)', () => {
  assert.deepEqual(PIPELINE_STAGES, [
    'NEW', 'CONTACTED', 'QUOTE_SENT', 'FOLLOW_UP', 'SIGNED', 'COLD',
  ])
  const attendus = libellesDeStagesPy()
  assert.equal(Object.keys(attendus).length, 6)
  assert.deepEqual(STAGE_LABELS, attendus)
  for (const key of PIPELINE_STAGES) {
    assert.ok(STAGE_COLORS[key], `couleur manquante pour ${key}`)
  }
})

test('groupLeadsByStage rend TOUJOURS 6 colonnes, même sans aucun lead', () => {
  const cols = groupLeadsByStage([])
  assert.equal(cols.length, 6)
  assert.deepEqual(cols.map((c) => c.key), PIPELINE_STAGES)
  for (const c of cols) {
    assert.deepEqual(c.leads, [])
    assert.equal(c.count, 0)
    assert.equal(c.totalDevis, 0)
  }
})

test('groupLeadsByStage répartit, compte et totalise les devis par colonne', () => {
  const leads = [
    { id: 1, stage: 'NEW', priorite: 'normale', date_creation: '2026-06-01', devis: [{ total_ttc: '10000.00', retenu: true }] },
    { id: 2, stage: 'NEW', priorite: 'haute', date_creation: '2026-05-01', devis: [] },
    { id: 3, stage: 'SIGNED', priorite: 'basse', date_creation: '2026-06-02', devis: [{ total_ttc: '2500.50', retenu: true }, { total_ttc: '999.00' }] },
  ]
  const cols = groupLeadsByStage(leads)
  const byKey = Object.fromEntries(cols.map((c) => [c.key, c]))
  assert.equal(byKey.NEW.count, 2)
  // Ordre fondateur 2026-09-01 : DÉFAUT « recent » — le dernier lead arrivé
  // en haut, la priorité ne force plus l'ordre (elle reste l'option 'priorite').
  assert.deepEqual(byKey.NEW.leads.map((l) => l.id), [1, 2])
  assert.equal(byKey.NEW.totalDevis, 10000)
  // Seul le devis le plus récent du lead compte (le serializer trie déjà).
  assert.equal(byKey.SIGNED.totalDevis, 2500.5)
  assert.equal(byKey.CONTACTED.count, 0)
})

test('groupLeadsByStage : un lead PERDU compte dans `count` mais JAMAIS dans totalDevis (mêmes chiffres que la tuile Pipeline)', () => {
  const leads = [
    { id: 1, stage: 'NEW', date_creation: '2026-06-01', devis: [{ total_ttc: '10000.00', retenu: true }] },
    { id: 2, stage: 'NEW', perdu: true, date_creation: '2026-06-02', devis: [{ total_ttc: '5000.00', retenu: true }] },
  ]
  const byKey = Object.fromEntries(groupLeadsByStage(leads).map((c) => [c.key, c]))
  assert.equal(byKey.NEW.count, 2)
  assert.equal(byKey.NEW.totalDevis, 10000)
})

test('perdu = drapeau booléen `perdu`, jamais le texte du motif ni une colonne', () => {
  assert.equal(isPerdu({ perdu: true }), true)
  assert.equal(isPerdu({ perdu: true, motif_perte: '' }), true) // perdu sans motif tapé
  assert.equal(isPerdu({ perdu: false, motif_perte: 'Trop cher' }), false) // motif résiduel ≠ perdu
  assert.equal(isPerdu({ motif_perte: 'Trop cher' }), false)
  assert.equal(isPerdu({ perdu: false }), false)
  assert.equal(isPerdu({}), false)
  // Un lead perdu garde son étape dans le regroupement.
  const cols = groupLeadsByStage([{ id: 9, stage: 'FOLLOW_UP', perdu: true }])
  assert.equal(cols.find((c) => c.key === 'FOLLOW_UP').count, 1)
})

test('filterLeads : texte libre, canal, responsable, priorité, tag', () => {
  const leads = [
    { id: 1, stage: 'NEW', nom: 'Alaoui', ville: 'Rabat', canal: 'site_web', owner_nom: 'meryem', priorite: 'haute', tags: 'VIP, 82-21' },
    { id: 2, stage: 'COLD', nom: 'Bennani', telephone: '0612345678', canal: 'telephone', owner_nom: 'demo_admin', priorite: 'normale', tags: '' },
  ]
  assert.deepEqual(filterLeads(leads, { q: 'rabat' }).map((l) => l.id), [1])
  assert.deepEqual(filterLeads(leads, { q: '06123' }).map((l) => l.id), [2])
  assert.deepEqual(filterLeads(leads, { canal: 'site_web' }).map((l) => l.id), [1])
  assert.deepEqual(filterLeads(leads, { owner: 'demo_admin' }).map((l) => l.id), [2])
  assert.deepEqual(filterLeads(leads, { priorite: 'haute' }).map((l) => l.id), [1])
  assert.deepEqual(filterLeads(leads, { tag: 'VIP' }).map((l) => l.id), [1])
  assert.equal(filterLeads(leads, EMPTY_FILTERS).length, 2)
})

// ── L5F-085 — un cas par filtre : `garde` passe, `ecarte` ne diffère que sur lui.
const MAROC = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Casablanca' })
const PAR_FILTRE = {
  vue: ['retard', { groupe: 'retard' }, { groupe: 'jour' }],
  q: ['rabat', { nom: 'Rabat' }, { nom: 'Fes' }],
  canal: ['site_web', { canal: 'site_web' }, { canal: 'walk_in' }],
  owner: ['sara', { owner_nom: 'sara' }, { owner_nom: 'moi' }],
  priorite: ['haute', { priorite: 'haute' }, { priorite: 'basse' }],
  tag: ['VIP', { tags: 'VIP, toit' }, { tags: 'toit' }],
  stage: ['SIGNED', { stage: 'SIGNED' }, { stage: 'NEW' }],
  ville: ['FES', { ville: 'Fès' }, { ville: 'Agadir' }],
  type_installation: ['agricole', { type_installation: 'agricole' }, { type_installation: 'residentiel' }],
  relance: ['aujourdhui', { relance_date: MAROC }, { relance_date: '2000-01-03' }],
  perdus: ['seuls', { perdu: true }, { perdu: false }],
  contact_preference: ['phone_ok', { contact_preference: 'phone_ok' }, { contact_preference: 'whatsapp_only' }],
  mesLeads: [true, { owner_nom: 'moi' }, { owner_nom: 'sara' }],
  score: ['chaud', { score_label: 'Chaud' }, { score_label: 'Froid' }],
  touche: ['retard', { touche_en_retard: true }, { touche_en_retard: false }],
  tentatives: ['7plus', { nb_tentatives: 7 }, { nb_tentatives: 6 }],
}
// Ni l'un ni l'autre ne trie ici : `archived` est lu par le serveur, `tri` est un ordre.
const SANS_EFFET = ['archived', 'tri']
const OPTIONS = { myUsername: 'moi', groupeUrgence: (l) => l.groupe ?? '' }

test('L5F-085 : chaque clé de EMPTY_FILTERS a son cas', () => {
  assert.deepEqual([...Object.keys(PAR_FILTRE), ...SANS_EFFET].sort(), Object.keys(EMPTY_FILTERS).sort())
})
for (const [cle, [valeur, garde, ecarte]] of Object.entries(PAR_FILTRE)) {
  test(`L5F-085 : filtre « ${cle} » seul : il garde l'un, écarte l'autre ; vide, il garde les deux`, () => {
    const leads = [{ id: 1, stage: 'NEW', ...garde }, { id: 2, stage: 'NEW', ...ecarte }]
    const ouvert = { ...EMPTY_FILTERS, perdus: 'avec' }
    assert.deepEqual(filterLeads(leads, { ...ouvert, [cle]: valeur }, OPTIONS).map((l) => l.id), [1])
    assert.equal(filterLeads(leads, ouvert, OPTIONS).length, 2)
  })
}

test("filterLeads : un numéro dans n'importe quel format retrouve le téléphone stocké", () => {
  const leads = [
    { id: 1, stage: 'QUOTE_SENT', nom: 'Mr', telephone: '212661826837' },
    { id: 2, stage: 'NEW', nom: 'Bennani', whatsapp: '+212 6 12 34 56 78' },
  ]
  for (const q of ['+212 661-826837', '0661826837', '06 61 82 68 37']) {
    assert.deepEqual(filterLeads(leads, { q }).map((l) => l.id), [1], q)
  }
  assert.deepEqual(filterLeads(leads, { q: '0612345678' }).map((l) => l.id), [2])
  // Moins de 9 chiffres : la règle ne s'applique pas (recherche partielle inchangée).
  assert.equal(neufChiffresTel('826837'), '')
  assert.equal(neufChiffresTel('Mr 0661826837'), '')
})

test('WREF — la référence client du site retrouve le lead', () => {
  const leads = [
    { id: 1, stage: 'NEW', nom: 'Alaoui', client_ref: 'TQ-PKEA' },
    { id: 2, stage: 'NEW', nom: 'Bennani' },
  ]
  // Le code remis au client sur l'écran de succès du site (casse indifférente).
  assert.deepEqual(filterLeads(leads, { q: 'tq-pkea' }).map((l) => l.id), [1])
  assert.deepEqual(filterLeads(leads, { q: 'PKEA' }).map((l) => l.id), [1])
})

test('VX224 : filterLeads — toggle « Mes leads » (mesLeads) scope à myUsername', () => {
  const leads = [
    { id: 1, stage: 'NEW', nom: 'Alaoui', owner_nom: 'meryem' },
    { id: 2, stage: 'NEW', nom: 'Bennani', owner_nom: 'demo_admin' },
  ]
  // mesLeads ON + myUsername fourni → scope à ce seul owner_nom.
  assert.deepEqual(
    filterLeads(leads, { mesLeads: true }, { myUsername: 'meryem' }).map((l) => l.id),
    [1],
  )
  // mesLeads ON mais SANS myUsername (repli) → aucun effet, jamais une liste
  // vidée par accident.
  assert.equal(filterLeads(leads, { mesLeads: true }).length, 2)
  // mesLeads OFF (défaut EMPTY_FILTERS) → aucun effet même avec myUsername.
  assert.equal(filterLeads(leads, EMPTY_FILTERS, { myUsername: 'meryem' }).length, 2)
  // `owner` (filtre manager, n'importe quel responsable) reste INDÉPENDANT de
  // mesLeads — les deux peuvent coexister sans collision.
  assert.deepEqual(
    filterLeads(leads, { owner: 'demo_admin', mesLeads: false }, { myUsername: 'meryem' })
      .map((l) => l.id),
    [2],
  )
})

test('filterLeads : inclure / exclure / seulement les perdus', () => {
  const leads = [
    { id: 1, stage: 'NEW', nom: 'A', perdu: true },
    // motif résiduel mais perdu=false → compte comme NON perdu désormais.
    { id: 2, stage: 'NEW', nom: 'B', motif_perte: 'Ancien motif' },
  ]
  assert.equal(filterLeads(leads, { perdus: 'avec' }).length, 2)
  assert.deepEqual(filterLeads(leads, { perdus: 'sans' }).map((l) => l.id), [2])
  assert.deepEqual(filterLeads(leads, { perdus: 'seuls' }).map((l) => l.id), [1])
})

test('filterLeads : sans perdus écarte aussi les opposés (CADV62, défaut)', () => {
  const leads = [
    { id: 1, stage: 'FOLLOW_UP', nom: 'A' },
    { id: 2, stage: 'FOLLOW_UP', nom: 'B', perdu: true },
    { id: 3, stage: 'FOLLOW_UP', nom: 'C', ne_plus_contacter: true },
  ]
  assert.equal(EMPTY_FILTERS.perdus, 'sans')
  assert.deepEqual(filterLeads(leads, {}).map((l) => l.id), [1])
  assert.deepEqual(filterLeads(leads, { perdus: 'avec' }).map((l) => l.id), [1, 2, 3])
})

test('filterLeads : recherche WhatsApp distinct du téléphone', () => {
  const leads = [
    { id: 1, stage: 'NEW', nom: 'A', telephone: '0611111111', whatsapp: '0622222222' },
    { id: 2, stage: 'NEW', nom: 'B', telephone: '0633333333' },
  ]
  // Un numéro WhatsApp trouve le lead même si telephone diffère.
  assert.deepEqual(filterLeads(leads, { q: '0622222222' }).map((l) => l.id), [1])
})

test('filterLeads : filtre par étape et par type d’installation', () => {
  const leads = [
    { id: 1, stage: 'NEW', nom: 'A', type_installation: 'agricole' },
    { id: 2, stage: 'SIGNED', nom: 'B', type_installation: 'residentiel' },
  ]
  assert.deepEqual(filterLeads(leads, { stage: 'SIGNED' }).map((l) => l.id), [2])
  assert.deepEqual(
    filterLeads(leads, { type_installation: 'agricole' }).map((l) => l.id), [1])
})

test('filterLeads : relances en retard et cette semaine', () => {
  const pad = (n) => String(n).padStart(2, '0')
  const local = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  const past = new Date(); past.setDate(past.getDate() - 5)
  const todayD = new Date()
  const future = new Date(); future.setDate(future.getDate() + 60)
  const leads = [
    { id: 1, stage: 'NEW', nom: 'Retard', relance_date: local(past) },
    { id: 2, stage: 'NEW', nom: "Aujourd'hui", relance_date: local(todayD) },
    { id: 3, stage: 'NEW', nom: 'Loin', relance_date: local(future) },
    { id: 4, stage: 'NEW', nom: 'Sans' },
  ]
  // Le retard n'est plus calculé ici : la règle est passée par la page (L5F-163).
  const groupeUrgence = (l) => (l.id === 1 ? 'retard' : 'plus')
  assert.deepEqual(filterLeads(leads, { relance: 'retard' }, { groupeUrgence }).map((l) => l.id), [1])
  // « cette semaine » inclut aujourd'hui, exclut le passé et le lointain.
  const week = filterLeads(leads, { relance: 'semaine' }).map((l) => l.id)
  assert.ok(week.includes(2))
  assert.ok(!week.includes(1))
  assert.ok(!week.includes(3))
})

test('LB4 : funnelRank — COLD au rang -1 (parking, PAS le plus avancé), miroir apps/crm/services.py _rang_funnel', () => {
  assert.equal(funnelRank('COLD'), -1)
  assert.equal(funnelRank('NEW'), 0)
  assert.equal(funnelRank('CONTACTED'), 1)
  assert.equal(funnelRank('QUOTE_SENT'), 2)
  assert.equal(funnelRank('FOLLOW_UP'), 3)
  assert.equal(funnelRank('SIGNED'), 4)
  // COLD est bien SOUS toute étape active (y compris NEW, rang 0).
  assert.ok(funnelRank('COLD') < funnelRank('NEW'))
})

test('LB4 : isStageMoveAllowed — miroir byte-à-byte de _bulk_stage_allowed', () => {
  // même étape → non (rien à faire).
  assert.equal(isStageMoveAllowed('NEW', 'NEW'), false)
  assert.equal(isStageMoveAllowed('COLD', 'COLD'), false)
  // Froid → n'importe quelle étape active → oui (réactivation, bug #7).
  assert.equal(isStageMoveAllowed('COLD', 'NEW'), true)
  assert.equal(isStageMoveAllowed('COLD', 'CONTACTED'), true)
  assert.equal(isStageMoveAllowed('COLD', 'SIGNED'), true)
  // vers Froid → oui, mise au parking autorisée depuis n'importe où.
  assert.equal(isStageMoveAllowed('NEW', 'COLD'), true)
  assert.equal(isStageMoveAllowed('SIGNED', 'COLD'), true)
  // sinon → uniquement vers une étape PLUS avancée (jamais de recul).
  assert.equal(isStageMoveAllowed('NEW', 'CONTACTED'), true)
  assert.equal(isStageMoveAllowed('FOLLOW_UP', 'NEW'), false) // recul refusé
  assert.equal(isStageMoveAllowed('SIGNED', 'CONTACTED'), false) // recul refusé
  assert.equal(isStageMoveAllowed('QUOTE_SENT', 'FOLLOW_UP'), true)
})

test("ordre fondateur 2026-08-01 : isStageMoveBackward — « ce mouvement RECULE ? »", () => {
  // Question COMPLÉMENTAIRE, jamais un élargissement d'isStageMoveAllowed :
  // celui-ci reste le miroir byte-à-byte de _bulk_stage_allowed (le bulk
  // demeure en avant seulement).
  assert.equal(isStageMoveBackward('NEW', 'NEW'), false)
  assert.equal(isStageMoveBackward('FOLLOW_UP', 'NEW'), true)
  assert.equal(isStageMoveBackward('SIGNED', 'CONTACTED'), true)
  assert.equal(isStageMoveBackward('CONTACTED', 'QUOTE_SENT'), false)
  // COLD est HORS recul dans les DEUX sens : y aller est un parking, en venir
  // est une réactivation — isStageMoveAllowed les autorise déjà, ils n'ont
  // donc JAMAIS besoin d'une confirmation (c'est le piège du bug #7, où COLD
  // classé au rang le plus haut faisait passer COLD→actif pour un recul).
  assert.equal(isStageMoveBackward('SIGNED', 'COLD'), false)
  assert.equal(isStageMoveBackward('COLD', 'NEW'), false)
  assert.equal(isStageMoveBackward('COLD', 'SIGNED'), false)
})

test('ordre fondateur 2026-08-01 : les deux prédicats sont EXCLUSIFS et COUVRANTS', () => {
  // C'est l'invariant sur lequel reposent les trois surfaces (drag, sélecteur
  // de carte, liste) : « autorisé = avance OU recul-confirmé » ne peut laisser
  // aucun couple d'étapes sans réponse, ni en donner deux contradictoires.
  for (const a of PIPELINE_STAGES) {
    for (const b of PIPELINE_STAGES) {
      const avance = isStageMoveAllowed(a, b)
      const recule = isStageMoveBackward(a, b)
      assert.ok(!(avance && recule), `${a}→${b} classé dans les DEUX sens`)
      assert.equal(avance || recule, a !== b, `${a}→${b} sans réponse`)
    }
  }
})

test('LB24 : filterLeads — relance "aujourdhui" (tuile KPI « Dû aujourd\'hui »)', () => {
  const pad = (n) => String(n).padStart(2, '0')
  const local = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  const past = new Date(); past.setDate(past.getDate() - 5)
  const todayD = new Date()
  const future = new Date(); future.setDate(future.getDate() + 2)
  const leads = [
    { id: 1, stage: 'NEW', nom: 'Retard', relance_date: local(past) },
    { id: 2, stage: 'NEW', nom: "Aujourd'hui", relance_date: local(todayD) },
    { id: 3, stage: 'NEW', nom: 'Demain', relance_date: local(future) },
    { id: 4, stage: 'NEW', nom: 'Sans' },
  ]
  assert.deepEqual(filterLeads(leads, { relance: 'aujourdhui' }).map((l) => l.id), [2])
})

test('LB24 : filterLeads — score "chaud" (tuile KPI « Chauds ») lit score_label du serializer', () => {
  const leads = [
    { id: 1, nom: 'A', score_label: 'Chaud' },
    { id: 2, nom: 'B', score_label: 'Tiède' },
    { id: 3, nom: 'C', score_label: 'Froid' },
    { id: 4, nom: 'D' }, // score_label absent → jamais « chaud »
  ]
  assert.deepEqual(filterLeads(leads, { score: 'chaud' }).map((l) => l.id), [1])
  assert.equal(filterLeads(leads, EMPTY_FILTERS).length, 4)
})

test('EMPTY_FILTERS : score (LB24) rejoint le trio existant, défaut vide', () => {
  assert.equal(EMPTY_FILTERS.score, '')
})

test('MRY16 : EMPTY_FILTERS porte touche et tentatives, défauts vides', () => {
  assert.equal(EMPTY_FILTERS.touche, '')
  assert.equal(EMPTY_FILTERS.tentatives, '')
})

test('MRY16 : filterLeads — touche "due" lit prochaine_touche_at (aucun appel réseau)', () => {
  const leads = [
    { id: 1, nom: 'A', prochaine_touche_at: '2026-09-06T09:33:00Z' },
    { id: 2, nom: 'B', prochaine_touche_at: null },
    { id: 3, nom: 'C' }, // champ absent (lead sans cadence)
  ]
  assert.deepEqual(filterLeads(leads, { touche: 'due' }).map((l) => l.id), [1])
  assert.equal(filterLeads(leads, EMPTY_FILTERS).length, 3)
})

test('MRY16 : filterLeads — touche "retard" lit le drapeau serveur touche_en_retard', () => {
  const leads = [
    { id: 1, nom: 'A', prochaine_touche_at: '2026-09-05T09:00:00Z', touche_en_retard: true },
    { id: 2, nom: 'B', prochaine_touche_at: '2026-09-10T09:00:00Z', touche_en_retard: false },
  ]
  assert.deepEqual(filterLeads(leads, { touche: 'retard' }).map((l) => l.id), [1])
})

test('MRY16 : filterLeads — tentatives "7plus" (nb_tentatives >= 7)', () => {
  const leads = [
    { id: 1, nom: 'A', nb_tentatives: 7 },
    { id: 2, nom: 'B', nb_tentatives: 6 },
    { id: 3, nom: 'C' }, // absent → 0, jamais retenu
  ]
  assert.deepEqual(filterLeads(leads, { tentatives: '7plus' }).map((l) => l.id), [1])
})

test('helpers de carte : tags, initiales, total du dernier devis', () => {
  assert.deepEqual(tagList({ tags: ' VIP , 82-21 ,, ' }), ['VIP', '82-21'])
  assert.deepEqual(tagList({}), [])
  assert.equal(initials('meryem'), 'ME')
  assert.equal(initials('Reda Kasri'), 'RK')
  assert.equal(initials(null), '')
  // C-11 — des lettres seulement (la parenthèse de la fiche d'exemple n'en est pas une).
  assert.equal(initials('Exemple (votre fiche d’essai)'), 'EV')
  assert.equal(initials('z5_(essai)'), 'ZE')
  assert.equal(latestDevisTotal({ devis: [{ total_ttc: '1234.56', retenu: true }] }), 1234.56)
  assert.equal(latestDevisTotal({ devis: [] }), 0)
  assert.equal(latestDevisTotal({}), 0)
})

// ── L5F-085 — gel de la liste : un cas PAR clé de EMPTY_FILTERS ─────────────
// Chaque cas n'exerce qu'UNE clé de filtre, avec ses propres leads inventés :
// une condition retirée de filterLeads se lit au nom du cas qui rougit.
const [ETAPE_A, ETAPE_B] = PIPELINE_STAGES
const F = (id, champs = {}) => ({ id, stage: ETAPE_A, ...champs })
const idsFiltres = (leads, filtres, options) =>
  filterLeads(leads, filtres, options).map((l) => l.id)
const isoLocal = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const dansNJours = (n) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return isoLocal(d)
}

test('L5F-085 : valeurs de départ de EMPTY_FILTERS figées (clés et valeurs)', () => {
  assert.deepEqual(EMPTY_FILTERS, {
    vue: '', ville: '', q: '',
    canal: '',
    owner: '',
    priorite: '',
    tag: '',
    stage: '',
    type_installation: '',
    relance: '',
    perdus: 'sans',
    archived: 'actifs',
    contact_preference: '',
    mesLeads: false,
    score: '',
    tri: 'recent',
    touche: '',
    tentatives: '',
  })
})

test('L5F-085 : clé « q » — tous les champs cherchés, casse indifférente, espaces rognés', () => {
  const leads = [
    F(1, { nom: 'Zorvane' }),
    F(2, { prenom: 'Ilyanor' }),
    F(3, { societe: 'Atelier Quillon' }),
    F(4, { email: 'contact@brumelle.example' }),
    F(5, { telephone: 'poste-4411' }),
    F(6, { whatsapp: 'poste-7722' }),
    F(7, { ville: 'Vallorine' }),
    F(8, { client_ref: 'TQ-ZZAA' }),
    F(9, { client_ref_provisoire: 'TQ-YYBB' }),
    F(10, { telephone: '212600000042' }),
  ]
  for (const [q, id] of [
    ['zorvane', 1], ['ILYANOR', 2], ['quillon', 3], ['BRUMELLE', 4], ['4411', 5],
    ['7722', 6], ['  vallor ', 7], ['tq-zzaa', 8], ['yybb', 9], ['06 00 00 00 42', 10],
  ]) {
    assert.deepEqual(idsFiltres(leads, { q }), [id], q)
  }
  assert.deepEqual(idsFiltres(leads, { q: 'introuvable' }), [])
  assert.equal(idsFiltres(leads, { q: '   ' }).length, leads.length)
})

test('L5F-085 : clé « canal »', () => {
  const leads = [F(1, { canal: 'site_web' }), F(2, { canal: 'telephone' }), F(3)]
  assert.deepEqual(idsFiltres(leads, { canal: 'site_web' }), [1])
})

test('L5F-085 : clé « owner » (owner_nom)', () => {
  const leads = [F(1, { owner_nom: 'resp_un' }), F(2, { owner_nom: 'resp_deux' }), F(3)]
  assert.deepEqual(idsFiltres(leads, { owner: 'resp_deux' }), [2])
})

test('L5F-085 : clé « mesLeads » (avec et sans myUsername)', () => {
  const leads = [F(1, { owner_nom: 'resp_un' }), F(2, { owner_nom: 'resp_deux' })]
  assert.deepEqual(idsFiltres(leads, { mesLeads: true }, { myUsername: 'resp_un' }), [1])
  assert.deepEqual(idsFiltres(leads, { mesLeads: true }), [1, 2])
  assert.deepEqual(idsFiltres(leads, { mesLeads: false }, { myUsername: 'resp_un' }), [1, 2])
})

test('L5F-085 : clé « priorite » — un lead sans priorité vaut « normale »', () => {
  const leads = [F(1, { priorite: 'haute' }), F(2), F(3, { priorite: 'basse' })]
  assert.deepEqual(idsFiltres(leads, { priorite: 'normale' }), [2])
  assert.deepEqual(idsFiltres(leads, { priorite: 'haute' }), [1])
})

test('L5F-085 : clé « tag » — étiquette exacte, jamais une sous-chaîne', () => {
  const leads = [F(1, { tags: 'Alpha, Beta' }), F(2, { tags: 'Alphabet' }), F(3)]
  assert.deepEqual(idsFiltres(leads, { tag: 'Alpha' }), [1])
})

test('L5F-085 : clé « stage »', () => {
  const leads = [F(1), F(2, { stage: ETAPE_B })]
  assert.deepEqual(idsFiltres(leads, { stage: ETAPE_B }), [2])
})

test('L5F-085 : clé « type_installation »', () => {
  const leads = [F(1, { type_installation: 'agricole' }), F(2, { type_installation: 'residentiel' }), F(3)]
  assert.deepEqual(idsFiltres(leads, { type_installation: 'residentiel' }), [2])
})

test('L5F-085 : clé « relance » — aujourdhui, retard, semaine (bornes dimanche/lundi)', () => {
  const joursAvantDimanche = 6 - ((new Date().getDay() + 6) % 7)
  const leads = [
    F(1, { relance_date: dansNJours(-1) }),
    F(2, { relance_date: dansNJours(0) }),
    F(3, { relance_date: dansNJours(joursAvantDimanche) }),
    F(4, { relance_date: dansNJours(joursAvantDimanche + 1) }),
    F(5),
  ]
  // Un dimanche, la borne de fin de semaine EST aujourd'hui.
  const duJour = joursAvantDimanche === 0 ? [2, 3] : [2]
  assert.deepEqual(idsFiltres(leads, { relance: 'aujourdhui' }), duJour)
  const groupeUrgence = (l) => (l.id === 1 ? 'retard' : 'plus')
  assert.deepEqual(filterLeads(leads, { relance: 'retard' }, { groupeUrgence }).map((l) => l.id), [1])
  assert.deepEqual(idsFiltres(leads, { relance: 'semaine' }), [2, 3])
})

test('L5F-085 : clé « perdus » — sans (défaut, opposés écartés), seuls, avec', () => {
  const leads = [F(1), F(2, { perdu: true }), F(3, { ne_plus_contacter: true })]
  assert.deepEqual(idsFiltres(leads, {}), [1])
  assert.deepEqual(idsFiltres(leads, { perdus: 'seuls' }), [2])
  assert.deepEqual(idsFiltres(leads, { perdus: 'avec' }), [1, 2, 3])
})

test('L5F-085 : clé « archived » — dimension SERVEUR, ignorée par filterLeads', () => {
  const leads = [F(1), F(2, { is_archived: true })]
  for (const archived of ['actifs', 'tous', 'seuls']) {
    assert.deepEqual(idsFiltres(leads, { archived }), [1, 2], archived)
  }
  assert.deepEqual(archivedParam('actifs'), {})
  assert.deepEqual(archivedParam('tous'), { archived: 'all' })
  assert.deepEqual(archivedParam('seuls'), { archived: 'only' })
})

test('L5F-085 : clé « contact_preference »', () => {
  const leads = [F(1, { contact_preference: 'phone_ok' }), F(2, { contact_preference: 'autre' }), F(3)]
  assert.deepEqual(idsFiltres(leads, { contact_preference: 'phone_ok' }), [1])
})

test('L5F-085 : clé « score » — « chaud » lit score_label', () => {
  const leads = [F(1, { score_label: 'Chaud' }), F(2, { score_label: 'Tiède' }), F(3)]
  assert.deepEqual(idsFiltres(leads, { score: 'chaud' }), [1])
})

test('L5F-085 : clé « tri » — un ordre, jamais un filtre : filterLeads garde l’ordre reçu', () => {
  const leads = [F(1, { date_creation: '2026-01-01' }), F(2, { date_creation: '2026-08-01' })]
  for (const { value } of TRI_OPTIONS) {
    assert.deepEqual(idsFiltres(leads, { tri: value }), [1, 2], value)
  }
})

test('L5F-085 : clé « touche » — due (date posée) et retard (drapeau serveur)', () => {
  const leads = [
    F(1, { prochaine_touche_at: '2026-09-06T09:00:00Z' }),
    F(2, { prochaine_touche_at: '2026-09-05T09:00:00Z', touche_en_retard: true }),
    F(3),
  ]
  assert.deepEqual(idsFiltres(leads, { touche: 'due' }), [1, 2])
  assert.deepEqual(idsFiltres(leads, { touche: 'retard' }), [2])
})

test('L5F-085 : clé « tentatives » — 7plus', () => {
  const leads = [F(1, { nb_tentatives: 7 }), F(2, { nb_tentatives: 6 }), F(3)]
  assert.deepEqual(idsFiltres(leads, { tentatives: '7plus' }), [1])
})

test('L5F-085 : tris exportés — clés, libellés, et sortLeads ne mute pas son entrée', () => {
  assert.deepEqual(Object.keys(LEAD_SORTERS),
    ['urgence', 'recent', 'contact', 'facture', 'nom', 'ancien', 'priorite', 'score'])
  assert.deepEqual(TRI_OPTIONS.map((o) => `${o.value} : ${o.label}`), [
    'urgence : La plus urgente d’abord', 'recent : Le plus récent d’abord',
    'contact : Dernier contact (jamais d’abord)',
    'facture : Facture d’hiver', 'nom : Nom', 'ancien : Plus ancien d’abord',
    'priorite : Priorité haute d’abord', 'score : Score (chauds d’abord)',
  ])
  const entree = [F(1, { date_creation: '2026-01-01' }), F(2, { date_creation: '2026-08-01' })]
  const sortie = sortLeads(entree)
  assert.deepEqual(sortie.map((l) => l.id), [2, 1])
  assert.deepEqual(entree.map((l) => l.id), [1, 2])
})

test('L5F-164 : tris « Facture d’hiver » (sans facture à la fin), « Nom », et « urgence » qui garde l’ordre reçu', () => {
  const leads = [
    F(1, { nom: 'Zed', facture_hiver: null }),
    F(2, { nom: 'Émile', facture_hiver: '900.00' }),
    F(3, { nom: 'Ali', facture_hiver: '1500' }),
  ]
  assert.deepEqual(sortLeads(leads, 'facture').map((l) => l.id), [3, 2, 1])
  assert.deepEqual(sortLeads(leads, 'nom').map((l) => l.id), [3, 2, 1])
  assert.deepEqual(sortLeads(leads, 'urgence').map((l) => l.id), [1, 2, 3])
})

// ── Le montant de devis lu d'un lead ────────────────────────────────────────
// Lignes du contrat ``lead_devis_ligne.json`` (statut, is_active, superseded_by),
// servies du plus récent au plus ancien.
const D = (id, total_ttc, champs = {}) => ({
  id, total_ttc, statut: 'envoye', is_active: true, superseded_by: null, ...champs,
})

test('montant de devis : jamais celui d’un devis refusé, même le plus récent', () => {
  const lead = { devis: [D(2, '90000.00', { statut: 'refuse' }), D(1, '48500.00', { retenu: true })] }
  assert.equal(latestDevisTotal(lead), 48500)
  assert.equal(devisRetenu(lead).id, 1)
})

test('montant de devis : jamais celui d’un devis remplacé', () => {
  const lead = {
    devis: [D(2, '47200.00', { is_active: false, superseded_by: 3 }), D(3, '48500.00', { retenu: true })],
  }
  assert.equal(latestDevisTotal(lead), 48500)
})

test('montant de devis : que des devis refusés ou remplacés = aucun montant', () => {
  const lead = {
    devis: [D(2, '90000.00', { statut: 'refuse' }), D(1, '47200.00', { is_active: false })],
  }
  assert.equal(latestDevisTotal(lead), 0)
  assert.equal(devisRetenu(lead), null)
  assert.equal(groupLeadsByStage([{ id: 1, stage: ETAPE_A, ...lead }])[0].totalDevis, 0)
})

// Devis à DEUX options : le serveur sert dans ``total_ttc`` le total d'UNE
// option (l'acceptée, sinon celle du total affiché ; ``Devis._totaux_argent``),
// jamais la somme. L'écran prend ce chiffre tel quel. Lu dans le code du
// serveur, NON vérifié sur l'ERP d'essai.
test('montant de devis à deux options : le total servi est repris tel quel', () => {
  const lead = { devis: [D(1, '48500.00', { option_acceptee: null, retenu: true })] }
  assert.equal(latestDevisTotal(lead), 48500)
})

const idsTrouves = (leads, q) => filterLeads(leads, { q }).map((l) => l.id)

test('recherche : accents et majuscules sont ignorés, dans les deux sens', () => {
  const leads = [
    { id: 1, stage: 'NEW', nom: 'Essai', ville: 'Kénitra' },
    { id: 2, stage: 'NEW', nom: 'Témoin', societe: 'ELECTRICITE MODELE', ville: 'Safi' },
  ]
  for (const q of ['kenitra', 'KENITRA', 'Kénitra']) assert.deepEqual(idsTrouves(leads, q), [1], q)
  assert.deepEqual(idsTrouves(leads, 'temoin'), [2])
  assert.deepEqual(idsTrouves(leads, 'électricité modèle'), [2])
})

test('recherche : « Prénom Nom » et « Nom Prénom », noms composés compris', () => {
  const leads = [
    { id: 1, stage: 'NEW', nom: 'Essai', prenom: 'Nadia' },
    { id: 2, stage: 'NEW', nom: 'El Exemple', prenom: 'Fatima-Zahra' },
  ]
  for (const q of ['Nadia Essai', 'essai nadia', '  Nadia   Essai ']) {
    assert.deepEqual(idsTrouves(leads, q), [1], q)
  }
  for (const q of ['Fatima-Zahra El Exemple', 'El Exemple Fatima Zahra', 'fatima zahra']) {
    assert.deepEqual(idsTrouves(leads, q), [2], q)
  }
  // Deux champs sans rapport ne se recollent pas.
  assert.deepEqual(idsTrouves([{ id: 3, stage: 'NEW', nom: 'Essai', ville: 'Safi' }], 'essai safi'), [])
})

test('recherche : un numéro tapé en partie, avec espaces, 0, +212 ou 00212', () => {
  const leads = [
    { id: 1, stage: 'NEW', nom: 'A', telephone: '+212600012345' },
    { id: 2, stage: 'NEW', nom: 'B', telephone: '0711 22 33 44' },
    { id: 3, stage: 'NEW', nom: 'C', whatsapp: '00212 6 99 88 77 66' },
  ]
  for (const q of ['06000', '06 00 01', '+212 6000', '00212 6000', '600012345', '12345']) {
    assert.deepEqual(idsTrouves(leads, q), [1], q)
  }
  for (const q of ['071122', '+212 7 11', '00212711', '223344', '711223344']) {
    assert.deepEqual(idsTrouves(leads, q), [2], q)
  }
  for (const q of ['069988', '06 99 88', '+212 699', '0699887766']) {
    assert.deepEqual(idsTrouves(leads, q), [3], q)
  }
  // Un début « 0… » ou « +212… » désigne le début du numéro, pas son milieu.
  assert.deepEqual(idsTrouves(leads, '0223'), [])
})

test('recherche : le texte d’un lead est préparé une seule fois, pas à chaque frappe', () => {
  let lectures = 0
  const lead = { id: 1, stage: 'NEW', nom: 'Essai', get ville() { lectures += 1; return 'Safi' } }
  for (const q of ['s', 'sa', 'saf', 'safi']) assert.deepEqual(idsTrouves([lead], q), [1], q)
  assert.equal(lectures, 1)
  // Un lead modifié arrive comme un nouvel objet : il est préparé à nouveau.
  assert.deepEqual(idsTrouves([{ id: 1, stage: 'NEW', nom: 'Essai', ville: 'Rabat' }], 'rabat'), [1])
})

test('recherche : filtrer 1 530 leads d’essai prend 50 ms au plus (médiane)', () => {
  const leads = Array.from({ length: 1530 }, (_, i) => ({
    id: i,
    stage: 'NEW',
    nom: `Nom-Essai ${i}`,
    prenom: `Prénom ${i % 40}`,
    societe: `Société Modèle ${i % 90}`,
    email: `contact${i}@exemple.invalid`,
    ville: i % 3 ? 'Kénitra' : 'Salé',
    telephone: `+2126000${String(i).padStart(5, '0')}`,
    whatsapp: `06 11 ${String(i).padStart(6, '0')}`,
    client_ref: `TQ-${i}`,
  }))
  const frappes = ['k', 'kenitra', 'essai 12', '06000', '+212 6 00', 'zzzz']
  const durees = []
  for (let passe = 0; passe < 5; passe += 1) {
    for (const q of frappes) {
      const debut = performance.now()
      filterLeads(leads, { q })
      durees.push(performance.now() - debut)
    }
  }
  durees.sort((a, b) => a - b)
  const mediane = durees[Math.floor(durees.length / 2)]
  console.log(`# mesure : médiane ${mediane.toFixed(2)} ms, max (première passe comprise) ${durees.at(-1).toFixed(2)} ms`)
  assert.ok(mediane <= 50, `médiane ${mediane.toFixed(2)} ms`)
})

// ── L5F-312 — le jour bascule à minuit au MAROC, quel que soit le fuseau du poste
// (poste ici à Paris, UTC+1 : à 23 h 30 UTC il se croit déjà au lendemain).
test('L5F-312 — « Aujourd’hui » et « Cette semaine » : jour du Maroc à 23 h 30 et 00 h 30 UTC', (t) => {
  const poste = process.env.TZ
  process.env.TZ = 'Europe/Paris'
  t.after(() => { if (poste === undefined) delete process.env.TZ; else process.env.TZ = poste })
  // Dimanche 3 puis lundi 4 janvier 2027.
  const leads = [{ id: 1, relance_date: '2027-01-03' }, { id: 2, relance_date: '2027-01-04' }]
  const ids = (relance) => filterLeads(leads, { ...EMPTY_FILTERS, relance }).map((l) => l.id)
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-03T23:30:00Z') })
  assert.deepEqual(ids('aujourdhui'), [1])
  assert.deepEqual(ids('semaine'), [1])
  t.mock.timers.setTime(Date.parse('2027-01-04T00:30:00Z'))
  assert.deepEqual(ids('aujourdhui'), [2])
  assert.deepEqual(ids('semaine'), [2])
})

test('L5F-164 : « Dernier contact » — les « Jamais » en tête, puis le plus ancien contact', () => {
  const C = (id, dernier, cree = '2026-01-01T10:00:00Z') => ({
    id, date_creation: cree, ...(dernier === undefined ? {} : { dernier_contact_le: dernier }),
  })
  const leads = [
    C(1, '2026-12-20T09:00:00Z'),
    C(2, undefined),
    C(3, null, '2026-02-01T10:00:00Z'),
    C(4, '2025-11-05T09:00:00Z'),
    C(5, null, '2026-03-01T10:00:00Z'),
  ]
  // Sans le champ (inconnu) : à la fin, jamais compté comme « Jamais ».
  assert.deepEqual(sortLeads(leads, 'contact').map((l) => l.id), [5, 3, 4, 1, 2])
  assert.equal(TRI_OPTIONS.find((o) => o.value === 'contact').label, 'Dernier contact (jamais d’abord)')
})

// ── « Relance en retard » et « aujourd'hui » : une seule règle ──────────────
// Les cas où les écrans différaient : un lead perdu (rouge dans le tableau, pas
// dans le calendrier) et un poste hors du fuseau du Maroc (le jour du poste).
// Règle gardée : un lead perdu n'est jamais en retard, le jour est celui du
// Maroc, et la date recopiée de la touche ouverte suit le verdict du serveur.
test('relance en retard : passée oui ; du jour, à venir ou absente non', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-04T10:00:00Z') })
  assert.equal(relanceEnRetard({ relance_date: '2027-01-03' }), '2027-01-03')
  assert.equal(relanceEnRetard({ relance_date: '2027-01-04' }), null)
  assert.equal(relanceEnRetard({ relance_date: '2027-01-05' }), null)
  assert.equal(relanceEnRetard({}), null)
})

test('relance en retard : jamais pour un lead perdu', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-04T10:00:00Z') })
  assert.equal(relanceEnRetard({ perdu: true, relance_date: '2026-12-01' }), null)
  assert.equal(relanceEnRetard({ perdu: true, relance_date: '2026-12-01', touche_en_retard: true }), null)
})

test('relance en retard : le jour est celui du Maroc, quel que soit le fuseau du poste', (t) => {
  const avant = process.env.TZ
  t.after(() => { process.env.TZ = avant ?? 'UTC' })
  // 23 h 30 le 4 au Maroc ; à Tokyo on est déjà le 5.
  process.env.TZ = 'Asia/Tokyo'
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-04T23:30:00Z') })
  assert.equal(relanceEnRetard({ relance_date: '2027-01-04' }), null)
  // 00 h 30 le 5 au Maroc ; à Los Angeles on est encore le 4.
  process.env.TZ = 'America/Los_Angeles'
  t.mock.timers.setTime(Date.parse('2027-01-05T00:30:00Z'))
  assert.equal(relanceEnRetard({ relance_date: '2027-01-04' }), '2027-01-04')
})

test('relance recopiée de la touche ouverte : le serveur dit seul le retard', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-04T10:00:00Z') })
  const recopie = { relance_date: '2027-01-02', prochaine_touche_at: '2027-01-02T09:00:00Z' }
  assert.equal(relanceEnRetard(recopie), null)
  assert.equal(relanceEnRetard({ ...recopie, touche_en_retard: true }), '2027-01-02')
  assert.equal(relanceEnRetard({ ...recopie, touche_en_retard: true }, { rappelSeul: true }), null)
  assert.equal(toucheEnRetard({ touche_en_retard: true, jours_ouvres_retard: 0 }), false)
})

// ── Nom d'un lead : « Nom Prénom », sinon la société ────────────────────────
test('nom d’un lead : nom puis prénom, sinon société, sinon vide', () => {
  assert.equal(nomLead({ nom: 'Alpha', prenom: 'Bêta', societe: 'Gamma SARL' }), 'Alpha Bêta')
  assert.equal(nomLead({ nom: 'Alpha' }), 'Alpha')
  assert.equal(nomLead({ nom: '', prenom: 'Bêta' }), 'Bêta')
  assert.equal(nomLead({ nom: null, prenom: '  ', societe: ' Gamma SARL ' }), 'Gamma SARL')
  assert.equal(nomLead({}), '')
  assert.equal(nomLead(null), '')
})

// L5F-115 — essai 5 : devis à deux options (42 500 / 75 500), la fiche n'écrivait que 75 500.
test('montantsDevis : deux options non choisies, les DEUX totaux ; sinon le seul total servi', () => {
  const ligne = { total_ttc: '75500.00', retenu: true, statut: 'envoye', nb_options: 2,
    comparaison_options: { sans: { ttc: 42500 }, avec: { ttc: '75500.00' } } }
  assert.deepEqual(montantsDevis({ devis: [ligne] }), [42500, 75500])
  // Accepté : un seul montant, celui de l'option acceptée (servi dans `total_ttc`).
  assert.deepEqual(montantsDevis({ devis: [{ ...ligne, statut: 'accepte', total_ttc: '42500.00' }] }), [42500])
  // Les deux totaux ne sont pas servis (ou un seul) : jamais un montant inventé, le total servi.
  assert.deepEqual(montantsDevis({ devis: [{ ...ligne, comparaison_options: undefined }] }), [75500])
  assert.deepEqual(montantsDevis({ devis: [{ ...ligne, comparaison_options: { sans: { ttc: 42500 } } }] }), [75500])
  assert.deepEqual(montantsDevis({ devis: [{ ...ligne, nb_options: 1 }] }), [75500])
  // Un devis non retenu (refusé, remplacé) ne compte pas.
  assert.deepEqual(montantsDevis({ devis: [{ ...ligne, retenu: false }] }), [])
})
