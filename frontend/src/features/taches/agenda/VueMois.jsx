import { jourLong } from '../lib/textes'

/* ============================================================================
   TCH104 — vue Mois de l'Agenda : la grille lun.→dim. des semaines du mois (`du` → `au`,
   42 jours au plus), un point par tâche du jour (trois au plus, puis « +{n} »), un point gris
   par élément de l'ERP ou rendez-vous externe, « Férié », jours non travaillés grisés.
   Toucher un jour le choisit (la page montre sa liste, puis « Jour » au besoin). Au bureau la case dit les TITRES (R2-109).
   Maquette : docs/taches/maquettes/agenda-mois.html. Lit `agenda.json` (`jours[]`) tel quel.
   ========================================================================== */

const ENTETES = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.']
const POINTS_MAX = 3

function datesEntre(du, au) {
  const [a, m, j] = du.split('-').map(Number)
  const [b, n, k] = au.split('-').map(Number)
  const fin = Date.UTC(b, n - 1, k)
  const dates = []
  for (let t = Date.UTC(a, m - 1, j); t <= fin; t += 86400000) dates.push(new Date(t).toISOString().split('T')[0])
  return dates
}

const jourSemaine = (iso) => (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7 // lundi = 0

/** R2-109 — les jours de la semaine (0 = lundi) qui sont non travaillés PARTOUT où la lecture les sert : un jour que la
 *  lecture ne sert pas reprend ce que ses pareils servis disent (le week-end est teinté sur toutes les semaines). */
function joursDeRepos(jours) {
  const vus = new Map()
  for (const j of jours ?? []) {
    const rang = jourSemaine(j.jour)
    vus.set(rang, (vus.get(rang) ?? true) && !j.ouvre)
  }
  return new Set([...vus].filter(([, repos]) => repos).map(([rang]) => rang))
}

/** R3-124 — les tâches PRÉVUES ce jour-là (à l'heure ou sans heure) sont les titres et les points ; celles dont c'est
 *  seulement l'ÉCHÉANCE sont déjà écrites à leur jour prévu : ici elles sont une MARQUE « · échéance » (jamais un titre de
 *  plus, jamais comptées dans les trois titres), et une tâche déjà prévue ce jour-là n'est pas marquée deux fois. */
const tachesDuJour = (jour) => [...(jour?.blocs ?? []), ...(jour?.sans_heure ?? [])]
const echeancesDuJour = (jour) => {
  const prevues = new Set(tachesDuJour(jour).map((t) => t.id))
  return (jour?.echeances ?? []).filter((t) => !prevues.has(t.id))
}
const erpDuJour = (jour) => [...(jour?.toute_la_journee ?? []), ...(jour?.externes ?? [])]
/** Un jour passé dit ce qui y a été FINI (`faites_nb`, le nombre de la Semaine et de Mon rythme) quand ses titres ne le
 *  montrent pas tous : une tâche faite sans avoir été prévue n'a de place dans aucune case, le jour semblait vide. */
const faitesNonMontrees = (jour, aujourdhui) => {
  if (!jour || !(jour.jour < aujourdhui) || !(jour.faites_nb > 0)) return 0
  return jour.faites_nb > tachesDuJour(jour).filter((t) => t.statut === 'fait').length ? jour.faites_nb : 0
}
const texteFaites = (n) => `${n} ${n >= 2 ? 'faites' : 'faite'}`
const texteEcheances = (n) => (n >= 2 ? `${n} échéances` : 'échéance')

/** couture L7 — un texte DESSINÉ (`data-texte`, peint par `::before`, agenda.css) : la case du jour est un bouton nommé
 *  « Mardi 17 novembre · 2 tâches… » ; son seul texte visible doit être un mot de ce nom (axe-core 4.14,
 *  `label-content-name-mismatch`, WCAG 2.5.3 : on la nomme à la voix par son numéro). Titres, « +n » et « · échéance »
 *  redisent ce que le nom porte déjà ; ils restent visibles sans être du texte de la case. */
const dessine = (texte) => ({ 'data-texte': texte })

function Points({ jour, faites }) {
  const taches = tachesDuJour(jour)
  const erp = erpDuJour(jour)
  const garni = taches.length || erp.length || echeancesDuJour(jour).length || faites
  // un férié qui porte des tâches les montre : sur iPhone les points remplacent le mot (la case reste grisée, son nom lu le dit)
  const ferie = jour?.ferie ? <span className={garni ? 'pts ferie garni' : 'pts ferie'} {...dessine('Férié')} /> : null
  if (ferie && !garni) return ferie
  const montrees = taches.slice(0, POINTS_MAX)
  const reste = taches.length - montrees.length
  return (
    <>
      {ferie}
      <span className="pts" aria-hidden="true">
        {montrees.map((t) => <i key={`t${t.id}`} data-p={t.projet?.couleur || undefined} />)}
        {faites && !taches.length ? <i className="fait" /> : null}
        {erp.length ? <i className="erp" /> : null}
        {echeancesDuJour(jour).length ? <i className="ech" /> : null}
        {/* au-delà de 99, le nombre déborderait sur le jour voisin : le nom lu de la case garde le compte exact */}
        {reste > 0 ? <em {...dessine(reste > 99 ? '99+' : `+${reste}`)} /> : null}
      </span>
    </>
  )
}

/** R2-109 — au bureau (≥ 1024 px, agenda.css) la case dit les TITRES (3 au plus, puis « +n ») au lieu de points muets. */
function Titres({ jour, faites }) {
  const taches = tachesDuJour(jour)
  const echeances = echeancesDuJour(jour)
  if (!taches.length && !echeances.length && !faites) return null
  const montrees = taches.slice(0, POINTS_MAX)
  const reste = taches.length - montrees.length
  return (
    <span className="ag-mj-titres" aria-hidden="true">
      {montrees.map((t) => (
        <span key={`t${t.id}`} className={t.statut === 'fait' ? 'faite' : undefined}>
          <i className="point" data-p={t.projet?.couleur || undefined} />
          <span className="t" {...dessine(t.titre)} />
        </span>
      ))}
      {reste > 0 ? <em className="plus" {...dessine(`+${reste}`)} /> : null}
      {faites ? <span className="ag-mj-ech" {...dessine(texteFaites(faites))} /> : null}
      {echeances.length ? <span className="ag-mj-ech" {...dessine(`· ${texteEcheances(echeances.length)}`)} /> : null}
    </span>
  )
}

function libelleJour(iso, jour, faites) {
  const n = tachesDuJour(jour).length
  const e = echeancesDuJour(jour).length
  const morceaux = [jourLong(iso)]
  if (jour?.ferie) morceaux.push('Férié')
  else if (jour && !jour.ouvre) morceaux.push('Jour non travaillé')
  if (n || (!e && !faites)) morceaux.push(n >= 2 ? `${n} tâches` : `${n} tâche`)
  if (faites) morceaux.push(texteFaites(faites))
  if (e) morceaux.push(texteEcheances(e))
  return morceaux.join(' · ')
}

export default function VueMois({ du, au, mois, jours, aujourdhui, jourChoisi, onChoisir }) {
  const parJour = Object.fromEntries((jours ?? []).map((j) => [j.jour, j]))
  const reposHabituels = joursDeRepos(jours)
  const dates = datesEntre(du, au)
  return (
    <div className="ag-mois chiffres" role="grid" aria-label="Mois">
      <div role="row" className="ag-mois-ligne">
        {ENTETES.map((e) => <span key={e} className="jsem" role="columnheader">{e}</span>)}
      </div>
      {Array.from({ length: Math.ceil(dates.length / 7) }, (_, rang) => (
        <div role="row" className="ag-mois-ligne" key={dates[rang * 7]}>
          {dates.slice(rang * 7, rang * 7 + 7).map((iso) => {
            const jour = parJour[iso]
            const faites = faitesNonMontrees(jour, aujourdhui)
            const classes = ['ag-mj',
              iso.slice(0, 7) !== mois ? 'hors' : '',
              (jour ? !jour.ouvre : reposHabituels.has(jourSemaine(iso))) ? 'repos' : '',
              iso === aujourdhui ? 'auj' : '',
              iso === jourChoisi ? 'choisi' : ''].filter(Boolean).join(' ')
            return (
              <button
                key={iso}
                type="button"
                role="gridcell"
                className={classes}
                aria-selected={iso === jourChoisi}
                aria-current={iso === aujourdhui ? 'date' : undefined}
                aria-label={libelleJour(iso, jour, faites)}
                onClick={() => onChoisir?.(iso)}
              >
                <b>{Number(iso.slice(8, 10))}</b>
                <Points jour={jour} faites={faites} />
                <Titres jour={jour} faites={faites} />
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}
