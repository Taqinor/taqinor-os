// Nouveau fichier car : groupesUrgence.js est une règle pure neuve (les quatre
// groupes de « À traiter »), sans rendu ; aucun test existant ne la porte.
//   node --test src/pages/crm/leads/views/groupesUrgence.test.mjs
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

const { GROUPES_URGENCE, estATraiter, groupeUrgence, grouperParUrgence, titreGroupe } = await import('./groupesUrgence.js')
const { toucheEnRetard } = await import('./carteLead.js')
const { sectionsUrgence } = await import('./sectionsUrgence.js')
// L5F-163 à 165 — les vues de la liste et leurs nombres lisent les mêmes groupes.
const {
  LISTES, VUES_URGENCE, compterVues, fichesMasquees, garderComptes, filtrerLeads, filtresDeListe, filtresDeVue,
  vuesEnTrop,
} = await import('../vuesLeads.js')
const { COLD_STAGE, EMPTY_FILTERS, PIPELINE_STAGES, SIGNED_STAGE, NEW_STAGE } = await import('../../../../features/crm/stages.js')

// Vendredi 12 juin 2026, 10 h au Maroc (UTC+1 à cette date).
const figer = (iso) => {
  mock.timers.reset()
  mock.timers.enable({ apis: ['Date'], now: Date.parse(iso) })
}
test.beforeEach(() => figer('2026-06-12T09:00:00Z'))

const lead = (champs) => ({ stage: NEW_STAGE, ...champs })

test('chaque lead est dans un groupe et un seul ; la somme des quatre = « À traiter »', () => {
  const tous = []
  for (const stage of PIPELINE_STAGES) {
    for (const is_archived of [false, true]) {
      for (const perdu of [false, true]) {
        for (const relance_date of [null, '2026-06-11', '2026-06-12', '2026-06-13']) {
          for (const touche of [{}, { prochaine_touche_at: '2026-06-11T09:00:00Z', touche_en_retard: true },
            { prochaine_touche_at: '2026-06-20T09:00:00Z' }]) {
            for (const next_activity of [null, { state: 'overdue', due_date: '2026-06-01' }]) {
              tous.push({ id: tous.length, stage, is_archived, perdu, relance_date, ...touche, next_activity })
            }
          }
        }
      }
    }
  }
  const { groupes, horsATraiter, total } = grouperParUrgence(tous)
  const ranges = [...groupes.flatMap((g) => g.leads), ...horsATraiter]
  assert.equal(ranges.length, tous.length)
  assert.equal(new Set(ranges.map((l) => l.id)).size, tous.length)
  assert.equal(total, tous.filter(estATraiter).length)
  assert.equal(groupes.reduce((s, g) => s + g.nombre, 0), total)
  assert.deepEqual(groupes.map((g) => g.cle), GROUPES_URGENCE.map((g) => g.cle))
  for (const g of groupes) assert.equal(g.nombre, g.leads.length)
  // Ce que la carte dit en retard n'est jamais rangé ailleurs.
  for (const l of tous.filter(estATraiter)) {
    if (toucheEnRetard(l)) assert.equal(groupeUrgence(l), 'retard')
  }
})

test('Froid, Signé, perdu et archivé sont hors de « À traiter », même en retard', () => {
  for (const hors of [{ stage: COLD_STAGE }, { stage: SIGNED_STAGE }, { perdu: true }, { is_archived: true }]) {
    const l = lead({ touche_en_retard: true, ...hors })
    assert.equal(estATraiter(l), false)
    assert.equal(groupeUrgence(l), null)
  }
})

test('perdu : le verdict de retard reste vrai, ce sont les groupes qui l’écartent', () => {
  const l = lead({ touche_en_retard: true, perdu: true })
  assert.equal(toucheEnRetard(l), true)
  assert.equal(groupeUrgence(l), null)
})

test('date de relance : passée, du jour, à venir, absente', () => {
  assert.equal(groupeUrgence(lead({ relance_date: '2026-06-11' })), 'retard')
  assert.equal(groupeUrgence(lead({ relance_date: '2026-06-12' })), 'jour')
  assert.equal(groupeUrgence(lead({ relance_date: '2026-06-13' })), 'plus')
  assert.equal(groupeUrgence(lead({})), 'rien')
})

test('une échéance passée que le serveur ne dit pas en retard va sous « Aujourd’hui »', () => {
  // Touche du vendredi lue le dimanche, sans date de relance.
  figer('2026-06-14T09:00:00Z')
  const touche = { prochaine_touche_at: '2026-06-12T09:00:00Z', touche_en_retard: false }
  assert.equal(groupeUrgence(lead(touche)), 'jour')
  assert.equal(groupeUrgence(lead({ ...touche, touche_en_retard: true })), 'retard')
  // La date de relance du vendredi, lue le dimanche, ne fait pas un retard.
  assert.equal(groupeUrgence(lead({ ...touche, relance_date: '2026-06-12' })), 'jour')
})

test('le nombre de jours ouvrés servi prime sur le drapeau', () => {
  assert.equal(groupeUrgence(lead({ jours_ouvres_retard: 2 })), 'retard')
  assert.equal(groupeUrgence(lead({ jours_ouvres_retard: 0, touche_en_retard: true })), 'rien')
})

test('activité planifiée : même état que la carte', () => {
  const activite = (state, due_date) => lead({ next_activity: { state, due_date } })
  assert.equal(groupeUrgence(activite('overdue', '2026-06-10')), 'retard')
  assert.equal(groupeUrgence(activite('today', '2026-06-12')), 'jour')
  assert.equal(groupeUrgence(activite('upcoming', '2026-06-20')), 'plus')
})

test('minuit au Maroc : la touche change de jour à minuit marocain, pas UTC', () => {
  const touche = (iso) => lead({ prochaine_touche_at: iso })
  // UTC+1 en juin 2026 : 23:00Z le 12 est déjà le 13 au Maroc.
  assert.equal(groupeUrgence(touche('2026-06-12T22:59:00Z')), 'jour')
  assert.equal(groupeUrgence(touche('2026-06-12T23:00:00Z')), 'plus')
  // Retour à GMT (20/09/2026) : le jour du Maroc est le jour UTC.
  process.env.TZ = 'UTC'
  figer('2026-12-28T12:00:00Z')
  assert.equal(groupeUrgence(touche('2026-12-28T23:59:00Z')), 'jour')
  assert.equal(groupeUrgence(touche('2026-12-29T00:00:00Z')), 'plus')
  process.env.TZ = 'Africa/Casablanca'
})

test('minuit : la relance de demain devient celle du jour, puis passe en retard', () => {
  const l = lead({ relance_date: '2026-06-13' })
  figer('2026-06-12T22:59:00Z')
  assert.equal(groupeUrgence(l), 'plus')
  figer('2026-06-12T23:00:00Z')
  assert.equal(groupeUrgence(l), 'jour')
  figer('2026-06-14T12:00:00Z')
  assert.equal(groupeUrgence(l), 'retard')
})

test('dans un groupe, la plus urgente d’abord', () => {
  const { groupes } = grouperParUrgence([
    lead({ id: 'retard-recent', relance_date: '2026-06-11', touche_en_retard: true }),
    lead({ id: 'retard-ancien', relance_date: '2026-06-02', touche_en_retard: true }),
    lead({ id: 'jour-15h', prochaine_touche_at: '2026-06-12T14:00:00Z' }),
    lead({ id: 'jour-sans-heure', relance_date: '2026-06-12' }),
    lead({ id: 'jour-11h', prochaine_touche_at: '2026-06-12T10:00:00Z' }),
    lead({ id: 'rien-vieux', date_creation: '2026-01-01T00:00:00Z' }),
    lead({ id: 'rien-neuf', date_creation: '2026-06-01T00:00:00Z' }),
    lead({ id: 'loin', relance_date: '2026-07-01' }),
    lead({ id: 'proche', relance_date: '2026-06-15' }),
  ])
  assert.deepEqual(groupes.map((g) => g.leads.map((l) => l.id)), [
    ['retard-ancien', 'retard-recent'],
    ['jour-sans-heure', 'jour-11h', 'jour-15h'],
    ['rien-neuf', 'rien-vieux'],
    ['proche', 'loin'],
  ])
})

test('titres de la maquette ; un titre vide n’est pas écrit', () => {
  assert.equal(titreGroupe('retard', 41), 'En retard · 41')
  assert.equal(titreGroupe('jour', 12), "Aujourd'hui · 12")
  assert.equal(titreGroupe('rien', 27), 'Rien de prévu · 27')
  assert.equal(titreGroupe('plus', 83), 'Plus tard · 83')
  assert.equal(titreGroupe('plus', 0), null)
  assert.deepEqual(grouperParUrgence([lead({})]).groupes.map((g) => g.titre), [null, null, 'Rien de prévu · 1', null])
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
  assert.deepEqual(f, { ...EMPTY_FILTERS, q: 'x', vue: 'retard', tri: 'urgence' })
})

test('une vue d’urgence range par urgence ; un autre tri choisi reste', () => {
  const tri = (depart) => filtresDeVue({ ...EMPTY_FILTERS, tri: depart }, 'a_traiter').tri
  assert.equal(tri(EMPTY_FILTERS.tri), 'urgence')
  assert.equal(tri(undefined), 'urgence')
  assert.equal(tri('nom'), 'nom')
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

test('« Perdus seuls » : les fiches masquées sont des leads en cours, jamais dits « Perdues »', () => {
  const L = (id, champs) => ({ id, stage: NEW_STAGE, ...champs })
  const leads = [L(1, { perdu: true }), L(2, {}), L(3, {})]
  const masque = fichesMasquees(leads, { ...EMPTY_FILTERS, perdus: 'seuls' }, { complet: true })
  assert.deepEqual(masque.raisons, ['En cours'])
})

test('rangée de vues : quand la place manque, les dernières sortent, jamais la vue active', () => {
  const rangee = [
    { cle: 'a_traiter', largeur: 100, fixe: true },
    { cle: 'retard', largeur: 100 },
    { cle: 'plus_tard', largeur: 100 },
    { cle: 'mes_leads', largeur: 100 },
    { cle: 'autres_listes', largeur: 100, fixe: true },
  ]
  const sorties = (liste, place, ecart) => [...vuesEnTrop(liste, place, ecart)]
  assert.deepEqual(sorties(rangee, 500), [])
  assert.deepEqual(sorties(rangee, 420), ['mes_leads'])
  assert.deepEqual(sorties(rangee, 320), ['mes_leads', 'plus_tard'])
  // L'écart entre boutons compte dans la place prise.
  assert.deepEqual(sorties(rangee, 500, 6), ['mes_leads'])
  const active = rangee.map((v) => (v.cle === 'mes_leads' ? { ...v, fixe: true } : v))
  assert.deepEqual(sorties(active, 420), ['plus_tard'])
  // Rien à mesurer (jsdom, barre masquée) : tout reste.
  assert.deepEqual(sorties(rangee, 0), [])
})

// Les perdus (lead 4) sont déjà écartés par le filtre « Perdu » par défaut.
test('« Hors « À traiter » » : Froid, Signé, perdus, archivés ; jamais dans une vue d’urgence', () => {
  const tous = [
    lead({ id: 1 }),
    lead({ id: 2, stage: COLD_STAGE }),
    lead({ id: 3, stage: SIGNED_STAGE }),
    lead({ id: 4, perdu: true }),
    lead({ id: 5, is_archived: true }),
  ]
  const autres = (vue) => sectionsUrgence(
    filtrerLeads(tous, { ...EMPTY_FILTERS, archived: 'tous', tri: 'urgence', vue }),
  )?.find((s) => s.cle === 'autres')
  assert.deepEqual(autres('').leads.map((l) => l.id), [2, 3, 5])
  assert.equal(autres('').titre, 'Hors « À traiter » · 3')
  for (const vue of ['a_traiter', ...GROUPES_URGENCE.map((g) => g.cle)]) {
    assert.equal(autres(vue), undefined, vue)
  }
})

// Un rappel manuel dont la date est passée (jour du Maroc) est un retard. Avec
// une touche ouverte le même jour, la date est celle de la touche : seul le
// serveur dit son retard.
const RAPPELS = [
  ['rappel d’hier', { relance_date: '2026-12-27' }, 'retard'],
  ['rappel de trois semaines', { relance_date: '2026-12-07' }, 'retard'],
  ['rappel du jour', { relance_date: '2026-12-28' }, 'jour'],
  ['rappel de demain', { relance_date: '2026-12-29' }, 'plus'],
  ['rappel d’hier, touche à venir', { relance_date: '2026-12-27', prochaine_touche_at: '2027-01-05T10:00:00Z' }, 'retard'],
  ['rappel de trois semaines, touche du jour', { relance_date: '2026-12-07', prochaine_touche_at: '2026-12-28T15:00:00Z' }, 'retard'],
  ['touche d’un jour non ouvré que le serveur ne dit pas en retard', { relance_date: '2026-12-26', prochaine_touche_at: '2026-12-26T14:00:00Z' }, 'jour'],
  ['la même, dite en retard par le serveur', { relance_date: '2026-12-26', prochaine_touche_at: '2026-12-26T14:00:00Z', touche_en_retard: true }, 'retard'],
  ['rappel à venir, touche à venir', { relance_date: '2027-01-05', prochaine_touche_at: '2027-01-05T10:00:00Z' }, 'plus'],
]
for (const [nom, champs, attendu] of RAPPELS) {
  test(`28/12 : ${nom} → ${attendu}`, () => {
    figer('2026-12-28T11:00:00Z')
    assert.equal(groupeUrgence(lead(champs)), attendu)
    assert.equal(compterVues([lead({ id: 1, ...champs })], EMPTY_FILTERS, { complet: true }).retard, attendu === 'retard' ? 1 : 0)
  })
}

// L5F-163 — « chaque vue porte son nombre exact et le garde quand une autre est active ».
test('« Archivés » ouvert : les autres vues gardent leur nombre ; un geste ou un autre filtre les oublie', () => {
  const o = { ...options, gestes: 3 }
  const avant = garderComptes(null, compterVues(leads, EMPTY_FILTERS, options), EMPTY_FILTERS, o)
  const f = filtresDeListe(EMPTY_FILTERS, 'archives')
  const apres = garderComptes(avant, compterVues([], f, options), f, o)
  for (const { cle } of VUES_URGENCE) assert.equal(apres.comptes[cle], avant.comptes[cle], cle)
  assert.equal(apres.comptes.archives, 0) // et la liste ouverte a le sien
  assert.equal(garderComptes(apres, {}, f, o), apres) // rien de neuf : même objet
  assert.deepEqual(garderComptes(apres, {}, f, { ...o, gestes: 4 }).comptes, {})
  assert.deepEqual(garderComptes(apres, {}, { ...f, canal: 'telephone' }, o).comptes, {})
})
