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
const { COLD_STAGE, PIPELINE_STAGES, SIGNED_STAGE, NEW_STAGE } = await import('../../../../features/crm/stages.js')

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

test('date de relance : passée, du jour, à venir, absente', () => {
  assert.equal(groupeUrgence(lead({ relance_date: '2026-06-11' })), 'jour')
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

test('minuit : la relance de demain devient celle du jour, sans passer en retard', () => {
  const l = lead({ relance_date: '2026-06-13' })
  figer('2026-06-12T22:59:00Z')
  assert.equal(groupeUrgence(l), 'plus')
  figer('2026-06-12T23:00:00Z')
  assert.equal(groupeUrgence(l), 'jour')
  figer('2026-06-14T12:00:00Z')
  assert.equal(groupeUrgence(l), 'jour')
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
