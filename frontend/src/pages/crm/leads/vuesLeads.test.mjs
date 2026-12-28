// Nouveau fichier car : vuesLeads.js est la règle neuve des nombres de la rangée
// des vues ; aucun test existant ne la porte.
//   node --test src/pages/crm/leads/vuesLeads.test.mjs
import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'

// Le produit importe sans extension (Vite) : Node a besoin qu'on ajoute « .js ».
register(`data:text/javascript,${encodeURIComponent(`
  export async function resolve(spec, contexte, suivant) {
    try { return await suivant(spec, contexte) } catch (e) {
      if (!spec.startsWith('.')) throw e
      return suivant(spec + '.js', contexte)
    }
  }
`)}`)
process.env.TZ = 'Africa/Casablanca'

const {
  LISTES, VUES_URGENCE, compterVues, fichesMasquees, filtrerLeads, filtresDeListe, filtresDeVue,
} = await import('./vuesLeads.js')
const {
  COLD_STAGE, EMPTY_FILTERS, NEW_STAGE, SIGNED_STAGE,
} = await import('../../../features/crm/stages.js')

// Vendredi 12 juin 2026, 10 h au Maroc.
test.beforeEach(() => {
  mock.timers.reset()
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-12T09:00:00Z') })
})

const leads = [
  { touche_en_retard: true, prochaine_touche_at: '2026-06-11T09:00:00Z', owner_nom: 'moi' },
  { relance_date: '2026-06-12' },
  { owner_nom: 'autre' },
  { relance_date: '2026-06-20', owner_nom: 'moi' },
  { stage: COLD_STAGE },
  { stage: SIGNED_STAGE, owner_nom: 'moi' },
  { perdu: true },
].map((l, id) => ({ id, stage: NEW_STAGE, ...l }))

const options = { myUsername: 'moi', complet: true }

test('En retard + Aujourd’hui + Rien de prévu + Plus tard = À traiter', () => {
  for (const extra of [{}, { mesLeads: true }, { owner: 'autre' }]) {
    const c = compterVues(leads, { ...EMPTY_FILTERS, ...extra }, options)
    assert.equal(c.retard + c.jour + c.rien + c.plus, c.a_traiter)
  }
  const c = compterVues(leads, EMPTY_FILTERS, options)
  assert.deepEqual(
    [c.a_traiter, c.retard, c.jour, c.rien, c.plus, c.mesLeads],
    [4, 1, 1, 1, 1, 2],
  )
})

test('chaque nombre est celui que le clic affiche, et ne bouge pas quand on change de vue', () => {
  const avant = compterVues(leads, EMPTY_FILTERS, options)
  for (const { cle } of VUES_URGENCE) {
    const f = filtresDeVue(EMPTY_FILTERS, cle)
    assert.equal(filtrerLeads(leads, f, options).length, avant[cle], cle)
    assert.deepEqual(compterVues(leads, f, options), avant, cle)
  }
  for (const { cle } of LISTES) {
    const f = filtresDeListe(EMPTY_FILTERS, cle)
    if (avant[cle] != null) assert.equal(filtrerLeads(leads, f, options).length, avant[cle], cle)
  }
})

test('total inconnu : aucun nombre', () => {
  assert.deepEqual(compterVues(leads, EMPTY_FILTERS, { complet: false }), {})
  // Les archivés ne sont pas chargés : « Archivés » et « Tous » restent sans nombre.
  const c = compterVues(leads, EMPTY_FILTERS, options)
  assert.equal(c.archives, undefined)
  assert.equal(c.tous, undefined)
  // « Archivés seuls » chargé : rien à dire des leads actifs.
  const archives = compterVues([], filtresDeListe(EMPTY_FILTERS, 'archives'), options)
  assert.deepEqual(archives, { archives: 0 })
})

test('quitter une liste pour une vue retire ce que la liste avait posé', () => {
  const f = filtresDeVue(filtresDeListe({ ...EMPTY_FILTERS, q: 'x' }, 'froid'), 'retard')
  assert.deepEqual(f, { ...EMPTY_FILTERS, q: 'x', vue: 'retard' })
})

test('L5F-164 : le tri « urgence » rend les retards, puis aujourd’hui, rien de prévu, plus tard, puis le reste', () => {
  const L = (id, champs) => ({ id, stage: NEW_STAGE, date_creation: '2026-01-01', ...champs })
  const leads = [
    L(1, { stage: COLD_STAGE }),
    L(2, { relance_date: '2026-06-20' }),
    L(3, {}),
    L(4, { relance_date: '2026-06-12' }),
    L(5, { relance_date: '2026-06-01', touche_en_retard: true }),
  ]
  const ordre = (tri) => filtrerLeads(leads, { ...EMPTY_FILTERS, tri }).map((l) => l.id)
  assert.deepEqual(ordre('urgence'), [5, 4, 3, 2, 1])
  assert.deepEqual(ordre('recent'), [1, 2, 3, 4, 5])
})

test('L5F-165 : ce que « À traiter » masque — raisons réellement présentes, nombre seulement s’il est exact', () => {
  const L = (id, champs) => ({ id, stage: NEW_STAGE, ...champs })
  const actifs = [L(1, {}), L(2, { stage: COLD_STAGE }), L(3, { stage: SIGNED_STAGE })]
  const tous = [...actifs, L(4, { is_archived: true })]
  const vue = { ...EMPTY_FILTERS, vue: 'a_traiter' }
  // Archivés pas chargés : ni cités, ni comptés.
  const partiel = fichesMasquees(actifs, vue, { complet: true })
  assert.deepEqual(partiel.raisons, ['Froid', 'Signé'])
  assert.equal(partiel.nombre, null)
  const complet = fichesMasquees(tous, { ...vue, archived: 'tous' }, { complet: true })
  assert.deepEqual(complet.raisons, ['Froid', 'Archivées', 'Signé'])
  assert.equal(complet.nombre, tous.length - filtrerLeads(tous, { ...vue, archived: 'tous' }).length)
  // Une vue d'urgence compte depuis « À traiter » ; « Tout montrer » garde la recherche.
  const retard = fichesMasquees(tous, { ...vue, vue: 'retard', q: 'x', archived: 'tous' }, { complet: true })
  assert.equal(retard.tout.q, 'x')
  assert.equal(retard.tout.vue, '')
  assert.deepEqual(fichesMasquees([L(1, {})], vue, { complet: true }).raisons, [])
})
