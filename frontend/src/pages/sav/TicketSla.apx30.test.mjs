// APX30 — SLA par ticket : echeance + compte-a-rebours, rouge PERSISTANT.
// ----------------------------------------------------------------------------
// La logique d'echeance est PURE et exportee : elle se teste sur des tickets
// reels, sans navigateur ni node_modules. Le reste (rendu ligne/carte/detail,
// tri, multi-tenant) est verrouille contre la SOURCE.
//   node --test src/pages/sav/TicketSla.apx30.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const lf = (s) => s.replace(/\r\n/g, '\n')
const lire = (nom) => lf(readFileSync(join(HERE, nom), 'utf8'))
// La liste, les chips (TicketBadges) et la fiche (TicketDetail*) vivent dans
// des fichiers distincts : SRC reste la page, ECRAN est tout l'ecran.
const SRC = lire('TicketsPage.jsx')
const COMPOSANTS = join(HERE, '../../components/sav')
const lireComposant = (nom) => lf(readFileSync(join(COMPOSANTS, nom), 'utf8'))
const BADGES = lireComposant('TicketBadges.jsx')
const COLONNES = lireComposant('colonnesTickets.jsx')
const ECRAN = [SRC, BADGES, COLONNES, lireComposant('EnteteTickets.jsx'), ...readdirSync(COMPOSANTS)
  .filter((n) => /^TicketDetail[A-Za-z]*\.jsx$/.test(n) && !n.includes('.test.'))
  .sort()
  .map(lireComposant)].join('\n')
const SERIALIZER = lf(readFileSync(
  join(HERE, '../../../../backend/django_core/apps/sav/serializers.py'), 'utf8'))
// ENF28 — la logique PURE vit dans ticketsLogique.js (sans JSX, importable
// par node) : le test exerce LA fonction de production, plus une copie.
const LOGIQUE = lf(readFileSync(join(HERE, 'ticketsLogique.js'), 'utf8'))
const { ticketSlaEcheance } = await import('./ticketsLogique.js')

// Un « maintenant » FIGE : sinon ce test devient flaky autour de minuit
// (classe de bug connue du depot).
const MAINTENANT = new Date('2026-08-01T10:00:00')

test('APX30 : aucune echeance quand la societe n\'a pas active le SLA', () => {
  assert.equal(ticketSlaEcheance({ statut: 'nouveau' }, MAINTENANT), null)
  assert.equal(ticketSlaEcheance({ statut: 'nouveau', sla_due_at: null }, MAINTENANT), null)
})

test('APX30 : compte-a-rebours en jours, positif avant l\'echeance', () => {
  const e = ticketSlaEcheance({ statut: 'en_cours', sla_due_at: '2026-08-04' }, MAINTENANT)
  assert.equal(e.jours, 3)
  assert.equal(e.depasse, false)
  assert.equal(e.ouvert, true)
  assert.equal(ticketSlaEcheance({ statut: 'en_cours', sla_due_at: '2026-08-01' }, MAINTENANT).jours, 0)
})

test('APX30 : un ticket OUVERT dont l\'echeance est passee est en depassement', () => {
  const e = ticketSlaEcheance({ statut: 'en_cours', sla_due_at: '2026-07-30' }, MAINTENANT)
  assert.equal(e.jours, -2)
  assert.equal(e.depasse, true)
})

test('APX30 : le depassement RESTE marque apres resolution/cloture (tracabilite)', () => {
  for (const statut of ['resolu', 'cloture']) {
    const e = ticketSlaEcheance(
      { statut, sla_due_at: '2026-07-20', sla_breach: true }, MAINTENANT)
    assert.equal(e.ouvert, false)
    assert.equal(e.depasse, true, `le rouge doit persister sur un ticket ${statut}`)
  }
  // ... et un ticket resolu DANS les temps n'est jamais marque a posteriori.
  const propre = ticketSlaEcheance(
    { statut: 'resolu', sla_due_at: '2026-07-20', sla_breach: false }, MAINTENANT)
  assert.equal(propre.depasse, false)
})

test('APX30 : l\'echeance EFFECTIVE (pause client, XSAV5) prime sur la brute', () => {
  const t = {
    statut: 'en_cours',
    sla_due_at: '2026-07-28',            // brute : deja depassee
    sla_due_at_effectif: '2026-08-05',   // decalee des jours de pause
    en_attente_client: true,
  }
  const e = ticketSlaEcheance(t, MAINTENANT)
  assert.equal(e.dueIso, '2026-08-05')
  assert.equal(e.depasse, false, 'une pause client ne doit pas compter comme un retard')
  assert.equal(e.enPause, true)
})

test('APX30 : un ticket ANNULE n\'est jamais « ouvert »', () => {
  const e = ticketSlaEcheance(
    { statut: 'en_cours', annule: true, sla_due_at: '2026-07-01' }, MAINTENANT)
  assert.equal(e.ouvert, false)
  assert.equal(e.depasse, false) // pas de sla_breach serveur
})

test('APX30 : le TRI remonte les depassements et rejette les sans-SLA en fin', () => {
  const tickets = [
    { id: 'sans', statut: 'nouveau' },
    { id: 'dans3j', statut: 'en_cours', sla_due_at: '2026-08-04' },
    { id: 'retard2j', statut: 'en_cours', sla_due_at: '2026-07-30' },
    { id: 'aujourdhui', statut: 'nouveau', sla_due_at: '2026-08-01' },
  ]
  const cle = (t) => {
    const e = ticketSlaEcheance(t, MAINTENANT)
    return e ? e.jours : Number.MAX_SAFE_INTEGER
  }
  const ordre = [...tickets].sort((a, b) => cle(a) - cle(b)).map((t) => t.id)
  assert.deepEqual(ordre, ['retard2j', 'aujourdhui', 'dans3j', 'sans'])
})

test('APX30 : l\'ecran utilise LA logique testee (ticketsLogique.js)', () => {
  assert.match(LOGIQUE, /export function ticketSlaEcheance\(ticket, now = new Date\(\)\) \{/)
  assert.match(LOGIQUE, /const dueIso = ticket\?\.sla_due_at_effectif \|\| ticket\?\.sla_due_at \|\| null/)
  assert.match(LOGIQUE, /depasse: ouvert \? jours < 0 : !!ticket\?\.sla_breach,/)
  assert.match(LOGIQUE, /export function ticketSlaTri\(ticket, now = new Date\(\)\) \{/)
  // L'ecran importe ces deux fonctions, il n'en garde aucune copie.
  assert.match(COLONNES, /import \{ ticketSlaEcheance, ticketSlaTri \} from '\.\.\/\.\.\/pages\/sav\/ticketsLogique'/)
  assert.doesNotMatch(ECRAN, /function ticketSlaEcheance\(/)
})

test('APX30 : ZERO backend — tous les champs lus existent deja au serializer', () => {
  for (const champ of [
    'sla_due_at', 'sla_due_at_effectif', 'sla_breach',
    'jours_pause', 'en_attente_client', 'attente_depuis', 'date_premiere_reponse',
  ]) {
    assert.match(SERIALIZER, new RegExp(`\\b${champ}\\b`), `${champ} absent du serializer SAV`)
  }
  // Aucun nouvel appel reseau introduit par cette tache.
  // L'extraction s'arrete a la FIN de la DERNIERE declaration APX30, jamais sur
  // un repere voisin : ce test bornait autrefois le bloc par « export function
  // TicketDetail », qui n'appartient PAS a APX30 et ne le suivait que par
  // hasard. Des qu'une tache voisine (PACT142, memo vocal) s'est intercalee, la
  // garde avalait son appel reseau parfaitement legitime. Bornes recalculees
  // depuis les declarations APX30 elles-memes : tout ce que APX30 possede reste
  // couvert, y compris un helper ajoute au milieu du bloc.
  // ENF28 — ymdLocal / ticketSlaEcheance / ticketSlaTri vivent dans
  // ticketsLogique.js (dernier bloc du module) : il passe la meme garde.
  const debutSla = LOGIQUE.indexOf('export function ymdLocal(d) {')
  assert.notEqual(debutSla, -1, 'ymdLocal absent de ticketsLogique.js')
  assert.doesNotMatch(LOGIQUE.slice(debutSla), /api\.|savApi|fetch\(|useEffect/)
  const DECLARATIONS_APX30 = [
    'export function TicketSlaEcheanceChip({ ticket }) {',
    'export function TicketPremiereReponseChip({ ticket }) {',
  ]
  const finDeclaration = (entete) => {
    const i = BADGES.indexOf(entete)
    assert.notEqual(i, -1, `declaration APX30 absente de la source : ${entete}`)
    // Les declarations sont au premier niveau du module : leur accolade
    // fermante est seule en colonne 0.
    const fin = BADGES.indexOf('\n}\n', i)
    assert.notEqual(fin, -1, `fin de declaration APX30 introuvable : ${entete}`)
    return fin + 2
  }
  const debut = BADGES.indexOf('APX30 — SLA PAR TICKET')
  assert.notEqual(debut, -1, 'la banniere APX30 a disparu de la source')
  const bloc = BADGES.slice(debut, Math.max(...DECLARATIONS_APX30.map(finDeclaration)))
  // Un bloc tronque (ou vide) ferait passer la garde en silence : on exige que
  // CHAQUE declaration APX30 soit reellement dans l'extrait analyse.
  for (const entete of DECLARATIONS_APX30) {
    assert.ok(bloc.includes(entete), `le bloc APX30 extrait ne couvre plus : ${entete}`)
  }
  assert.doesNotMatch(bloc, /api\.|savApi|fetch\(|useEffect/)
})

test('APX30 : DEUX horloges distinctes — 1re reponse et resolution', () => {
  assert.match(BADGES, /export function TicketPremiereReponseChip\(\{ ticket \}\) \{/)
  assert.match(BADGES, /if \(ticket\.date_premiere_reponse\) return null/)
  assert.match(BADGES, /1ʳᵉ réponse à faire/)
  assert.match(BADGES, /À résoudre sous \$\{e\.jours\} j/)
})

test('APX30 : les chips sont rendues en LIGNE, en CARTE et au DETAIL', () => {
  // Ligne et carte passent par LE meme composant (TicketDelai) ; le detail rend
  // les deux chips lui-meme (TicketDetailCadre).
  assert.match(COLONNES, /<TicketDelai ticket=\{row\} \/>/)
  assert.match(SRC, /<TicketDelai ticket=/)
  const delai = BADGES.slice(BADGES.indexOf('export function TicketDelai('))
  for (const source of [delai, lireComposant('TicketDetailCadre.jsx')]) {
    assert.match(source, /<TicketSlaEcheanceChip ticket=/)
    assert.match(source, /<TicketPremiereReponseChip ticket=/)
  }
})

test('APX30 : la colonne SLA devient triable par echeance', () => {
  const colonne = COLONNES.slice(COLONNES.indexOf("id: 'sla',"))
  const bloc = colonne.slice(0, colonne.indexOf('\n    },'))
  assert.match(bloc, /sortable: true/)
  assert.match(bloc, /accessor: \(row\) => ticketSlaTri\(row\)/)
  assert.match(bloc, /exportValue:/)
})

test('APX30 : les statuts ouverts viennent de la source unique, jamais d\'un litteral recopie', () => {
  assert.match(COLONNES, /import \{[^}]*TICKET_OPEN_STATUSES,[^}]*\} from '[^']*features\/sav\/ticketStatuses'/)
  // L'ancien litteral en dur de la colonne a disparu.
  assert.doesNotMatch(ECRAN, /\['nouveau', 'planifie', 'en_cours'\]\.includes\(row\.statut\)/)
})

test('APX30 : le panneau detail passe a 32rem (un seul hit, comme verifie)', () => {
  assert.equal((ECRAN.match(/w-\[32rem\]/g) || []).length, 1)
  assert.doesNotMatch(ECRAN, /w-\[26rem\]/)
})
