/* ROUND 5 — « ce qui manque » et le REPLI AUTOMATIQUE, en logique pure.
   L'ordre des sections ne bouge JAMAIS : ce qu'on teste ici, c'est ce qui
   remplace le réordonnancement — un bandeau qui pointe, et un repli qui met
   de côté ce qui est fini.
     node --test src/features/crm/workspace/missingFields.test.mjs */
import test from 'node:test'
import assert from 'node:assert/strict'
import { chipsAComplete, sectionsPointees, missingFieldTarget } from './missingFields.js'
import { sectionAutoRepliee, sectionCoeurGroupes, sectionEstVide } from './draftCore.js'
import { QUOTE_SENT_STAGE, FOLLOW_UP_STAGE, PIPELINE_STAGES } from '../stages.js'

const etat = (server = {}, draft = {}) => ({ server, draft, mode: 'edit' })
// QJR601 — les manquants du devis sont servis STRUCTURÉS (`manquants_detail`
// [{champ, label}], contrat devis_auto_pret.json) : la cible vient du champ.
const detail = (...paires) => paires.map(([champ, label]) => ({ champ, label }))

test('les noms scalaires d’étape sont DÉRIVÉS de la liste canonique (règle #2)', () => {
  assert.equal(QUOTE_SENT_STAGE, PIPELINE_STAGES[2])
  assert.equal(FOLLOW_UP_STAGE, PIPELINE_STAGES[3])
  assert.equal(QUOTE_SENT_STAGE, 'QUOTE_SENT')
  assert.equal(FOLLOW_UP_STAGE, 'FOLLOW_UP')
})

test('rien ne manque → AUCUNE chip (donc aucun bandeau rendu)', () => {
  const s = etat({ stage: PIPELINE_STAGES[0], devis_auto: { pret: true, manquants: [] } })
  assert.deepEqual(chipsAComplete(s), [])
  // C'est l'invariant « zéro chrome quand tout va bien » : le composant ne
  // rend le bandeau QUE si ce tableau n'est pas vide.
})

// L5F-286 — « ville » après un rattachement à une ville voisine. La cause est au serveur (`devis_auto.py` ne lisait que
// `ville`) ; l'écran, lui, ne décide rien : il montre « ville » tant que le serveur la sert manquante, et plus dès qu'il
// ne la sert plus, même si la ville tapée reste inconnue. Ce test prouve que la correction du serveur suffit à l'écran.
test('ville rattachée à une voisine : la puce « ville » suit le serveur, l\'écran n\'en ajoute ni n\'en garde aucune', () => {
  const fiche = (manquants) => etat({
    stage: PIPELINE_STAGES[0], ville: 'Douar Exemple', ville_reference: 'Casablanca',
    devis_auto: { pret: manquants.length === 0, manquants: manquants.map(([, l]) => l), manquants_detail: detail(...manquants) },
  })
  assert.deepEqual(chipsAComplete(fiche([['ville', 'ville']])).map((c) => c.label), ['ville'])
  assert.deepEqual(chipsAComplete(fiche([])), [])
  assert.deepEqual(chipsAComplete(fiche([['facture_hiver', 'facture hiver']])).map((c) => c.label), ['facture hiver'])
})

test('les manquants du devis deviennent des chips cliquables, libellés serveur intacts', () => {
  const s = etat({
    stage: PIPELINE_STAGES[0],
    devis_auto: {
      pret: false,
      manquants: ['facture hiver', 'facture été'],
      manquants_detail: detail(['facture_hiver', 'facture hiver'], ['facture_ete', 'facture été']),
    },
  })
  const chips = chipsAComplete(s)
  assert.deepEqual(chips.map((c) => c.label), ['facture hiver', 'facture été'])
  // Chaque chip sait où sauter — c'est la MÊME carte que l'onglet Devis.
  assert.deepEqual(
    chips.map((c) => [c.section, c.field]),
    [['energie', 'lf-facture-hiver'], ['energie', 'lf-facture-ete']],
  )
  assert.deepEqual(missingFieldTarget('facture_hiver'), chips[0] && { field: chips[0].field, section: chips[0].section })
})

test('chips exactes par type_installation — résidentiel vs agricole', () => {
  // Le serveur produit déjà la bonne liste (devis_auto.py) : on vérifie que
  // les DEUX familles de libellés trouvent leur champ, sans quoi une chip
  // agricole serait un bouton mort.
  const residentiel = chipsAComplete(etat({
    stage: PIPELINE_STAGES[0], type_installation: 'residentiel',
    devis_auto: { pret: false, manquants: ['facture hiver'], manquants_detail: detail(['facture_hiver', 'facture hiver']) },
  }))
  assert.deepEqual(residentiel.map((c) => c.section), ['energie'])

  const agricole = chipsAComplete(etat({
    stage: PIPELINE_STAGES[0], type_installation: 'agricole',
    devis_auto: {
      pret: false,
      manquants: ['pompe (CV)', 'HMT', 'débit souhaité'],
      manquants_detail: detail(['pompe_cv', 'pompe (CV)'], ['pompe_hmt_m', 'HMT'], ['pompe_debit_m3h', 'débit souhaité']),
    },
  }))
  assert.deepEqual(agricole.map((c) => c.section), ['pompage', 'pompage', 'pompage'])
  assert.deepEqual(
    agricole.map((c) => c.field),
    ['lf-pompe-actuelle-cv', 'lf-pompe-hmt', 'lf-pompe-debit'],
  )
})

test('« Relance non planifiée » n’apparaît QUE là où elle est attendue', () => {
  const sansRelance = (stage) => etat({ stage, devis_auto: { pret: true, manquants: [] } })
  const aRelance = (stage) => chipsAComplete(sansRelance(stage)).some((c) => c.id === 'relance')
  // Devis parti / relance en cours : ne pas savoir quand rappeler est une
  // vraie lacune.
  assert.equal(aRelance(QUOTE_SENT_STAGE), true)
  assert.equal(aRelance(FOLLOW_UP_STAGE), true)
  // Avant l'envoi du devis, ou une fois signé/froid : c'est normal, on se tait.
  // Un signal qu'on apprend à ignorer ne vaut rien.
  for (const s of [PIPELINE_STAGES[0], PIPELINE_STAGES[1], PIPELINE_STAGES[4], PIPELINE_STAGES[5]]) {
    assert.equal(aRelance(s), false, `${s} ne devrait rien signaler`)
  }
  // Et elle disparaît dès qu'une relance est posée.
  const planifiee = etat({
    stage: FOLLOW_UP_STAGE, relance_date: '2026-09-01', devis_auto: { pret: true, manquants: [] },
  })
  assert.equal(chipsAComplete(planifiee).some((c) => c.id === 'relance'), false)
})

test('la chip lit le DRAFT, pas seulement le serveur (une relance tapée compte tout de suite)', () => {
  const s = etat({ stage: FOLLOW_UP_STAGE, devis_auto: { pret: true, manquants: [] } },
    { relance_date: '2026-09-01' })
  assert.equal(chipsAComplete(s).length, 0)
})

test('sectionsPointees rassemble les sections visées par le bandeau', () => {
  const chips = chipsAComplete(etat({
    stage: FOLLOW_UP_STAGE,
    devis_auto: { pret: false, manquants: ['facture hiver'], manquants_detail: detail(['facture_hiver', 'facture hiver']) },
  }))
  assert.deepEqual([...sectionsPointees(chips)].sort(), ['energie', 'pipeline'])
})

/* ── Repli automatique ─────────────────────────────────────────────────── */

test('le cœur « énergie » LIT la règle servie (devis_auto.requis) — QJR601', () => {
  const coeur = (requis) => sectionCoeurGroupes(etat({ devis_auto: { requis } }), 'energie').flat()
  assert.deepEqual(coeur([['facture_hiver']]), ['facture_hiver'])
  assert.deepEqual(coeur([['facture_hiver'], ['facture_ete']]), ['facture_hiver', 'facture_ete'])
  assert.deepEqual(coeur([['conso_mensuelle_kwh', 'bill_kwh']]), ['conso_mensuelle_kwh', 'bill_kwh'])
  // En agricole l'énergie ne se saisit pas ici : tout est dans « Pompage ».
  assert.deepEqual(coeur([['pompe_cv'], ['pompe_hmt_m'], ['pompe_debit_m3h']]), [])
  // Aucune règle servie (création) : aucun cœur, jugée sur le vide.
  assert.deepEqual(sectionCoeurGroupes(etat({}), 'energie').flat(), [])
})

test('une section dont le CŒUR est complet s’ouvre repliée', () => {
  const s = etat({ telephone: '0600000000', ville: 'Marrakech' })
  assert.equal(sectionAutoRepliee(s, 'contact'), true)
  // Un seul champ du cœur manquant suffit à la garder ouverte : c'est bien le
  // cœur qu'on juge, pas « au moins quelque chose ».
  assert.equal(sectionAutoRepliee(etat({ telephone: '0600000000' }), 'contact'), false)
})

test('une section VIDE sans cœur déclaré s’ouvre repliée ; dès qu’elle porte quelque chose, non', () => {
  assert.equal(sectionEstVide(etat({}), 'visite'), true)
  assert.equal(sectionAutoRepliee(etat({}), 'visite'), true)
  assert.equal(sectionAutoRepliee(etat({ visite_notes: 'RDV pris' }), 'visite'), false)
  assert.equal(sectionAutoRepliee(etat({}), 'divers'), true)
  assert.equal(sectionAutoRepliee(etat({ note: 'à rappeler' }), 'divers'), false)
})

test('une section POINTÉE par le bandeau reste ouverte, même si son cœur est complet', () => {
  // Se replier tout en se montrant du doigt serait se contredire dans le même
  // écran.
  const s = etat({ telephone: '0600000000', ville: 'Marrakech' })
  assert.equal(sectionAutoRepliee(s, 'contact', { porteUnManquant: true }), false)
})

test('la zone de TRAVAIL (pipeline) n’est JAMAIS repliée automatiquement', () => {
  // Complète, vide, pointée : dans tous les cas elle reste ouverte — c'est
  // l'outil qu'on a en main.
  assert.equal(sectionAutoRepliee(etat({}), 'pipeline'), false)
  assert.equal(sectionAutoRepliee(etat({ relance_date: '2026-09-01', priorite: 'haute' }), 'pipeline'), false)
  assert.equal(sectionAutoRepliee(etat({}), 'pipeline', { porteUnManquant: true }), false)
})

test('toiture : cœur = surface + orientation + type', () => {
  assert.deepEqual(sectionCoeurGroupes(etat({}), 'toiture').flat(),
    ['surface_toiture_m2', 'orientation', 'type_toiture'])
  const complete = etat({ surface_toiture_m2: 90, orientation: 'sud', type_toiture: 'terrasse' })
  assert.equal(sectionAutoRepliee(complete, 'toiture'), true)
  // Une toiture où on n'a rempli QUE des détails reste ouverte.
  assert.equal(sectionAutoRepliee(etat({ ombrage_notes: 'arbre au sud' }), 'toiture'), false)
})

// ADEV89 × ALEA53 — la phase d'un lead pro est dans la section « pro », celle
// d'un résidentiel reste dans « énergie » ; les autres champs ne bougent pas.
test('« Compléter : phase » cible la section pro pour un commercial / industriel', () => {
  assert.deepEqual(missingFieldTarget('raccordement', 'commercial'), { field: 'lf-raccordement', section: 'pro' })
  assert.deepEqual(missingFieldTarget('raccordement', 'industriel'), { field: 'lf-raccordement', section: 'pro' })
  assert.equal(missingFieldTarget('raccordement', 'residentiel').section, 'energie')
  assert.equal(missingFieldTarget('raccordement').section, 'energie')
  assert.equal(missingFieldTarget('bill_kwh', 'commercial').section, 'energie')
  assert.equal(missingFieldTarget('champ_inconnu', 'commercial'), null)
})
