// L5F-268 — l'adresse du suivi lue par la fiche.
// Nouveau fichier car : module neuf (`lienSuivi.js`), sans test voisin.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lireLienSuivi, etapeDuLien } from './lienSuivi.js'

const adresse = (texte) => new URLSearchParams(texte)
const ETAPES = [{ id: 7, lead: 12, statut: 'a_faire' }, { id: 8, lead: 12, statut: 'fait' }, { id: 9, lead: 99, statut: 'a_faire' }]

test('adresse complète : le lead et l’étape sont lus', () => {
  assert.deepEqual(lireLienSuivi(adresse('lead=12&file=suivi&etape=7')), { lead: 12, etape: 7 })
})

test('sans `file=suivi`, ou avec un numéro illisible : rien ne change', () => {
  assert.equal(lireLienSuivi(adresse('lead=12')), null)
  assert.equal(lireLienSuivi(adresse('lead=12&file=autre&etape=7')), null)
  assert.equal(lireLienSuivi(adresse('lead=abc&file=suivi&etape=7')), null)
  assert.deepEqual(lireLienSuivi(adresse('lead=12&file=suivi&etape=x')), { lead: 12, etape: null })
})

test('l’étape du lien, à faire : montrée', () => {
  assert.deepEqual(etapeDuLien({ lead: 12, etape: 7 }, 12, ETAPES), { etape: ETAPES[0], traitee: false })
})

test('étape déjà traitée : rendue, et dite traitée', () => {
  assert.deepEqual(etapeDuLien({ lead: 12, etape: 8 }, 12, ETAPES), { etape: ETAPES[1], traitee: true })
})

test('étape d’un autre lead, étape inconnue, fiche d’un autre lead : ignorée', () => {
  assert.equal(etapeDuLien({ lead: 12, etape: 9 }, 12, ETAPES), null)
  assert.equal(etapeDuLien({ lead: 12, etape: 404 }, 12, ETAPES), null)
  assert.equal(etapeDuLien({ lead: 12, etape: 7 }, 13, ETAPES), null)
  assert.equal(etapeDuLien({ lead: 12, etape: null }, 12, ETAPES), null)
  assert.equal(etapeDuLien(null, 12, ETAPES), null)
})

test('la fiche vient-elle du suivi, et où revenir', async () => {
  const { CHEMIN_SUIVI, vientDuSuivi } = await import('./lienSuivi.js')
  assert.equal(vientDuSuivi(adresse('lead=12&file=suivi&etape=7')), true)
  assert.equal(vientDuSuivi(adresse('lead=12')), false)
  assert.equal(CHEMIN_SUIVI, '/crm/relances')
})

test('L5F-269 — la file du suivi : les leads des étapes servies, dans leur ordre, une fois chacun', async () => {
  const { fileDuSuivi } = await import('./lienSuivi.js')
  const servies = [{ id: 5, lead: 40 }, { id: 6, lead: 12 }, { id: 7, lead: 40 }, { id: 8, lead: null }, { id: 9, lead: 3 }]
  assert.deepEqual(fileDuSuivi(servies), [{ id: 40, etape: 5 }, { id: 12, etape: 6 }, { id: 3, etape: 9 }])
  assert.deepEqual(fileDuSuivi(null), [])
})
