import { useState } from 'react'

/* ============================================================================
   PT-15 — Ce qu'une répétition permet, réglable dans la fiche et plus seulement dans la phrase tapée : les jours de la
   semaine, « toutes les 2 semaines », « le premier lundi du mois », une fin (une date, ou après N fois).
   Chaque réglage est UN `PATCH recurrences/{id}/` ; les valeurs se lisent de la règle servie, rien n'est gardé ici sauf
   le nombre en cours de frappe. Textes : textes.md « Répéter ».
   ========================================================================== */

const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
const RANGS = [[1, 'premier'], [2, 'deuxième'], [3, 'troisième'], [4, 'quatrième'], [-1, 'dernier']]
const UNITES = { quotidien: 'jour', jours_ouvres: 'jour travaillé', hebdo: 'semaine', mensuel: 'mois', annuel: 'an' }
const FOIS_PROPOSEES = 5

const masqueDe = (indices) => JOURS.map((_, i) => (indices.includes(i) ? '1' : '0')).join('')
const joursDe = (masque) => JOURS.map((_, i) => i).filter((i) => masque?.[i] === '1')
const unite = (regle, n) => {
  const mot = UNITES[regle.frequence] ?? 'jour'
  return n < 2 || mot === 'mois' ? mot : mot.split(' ').map((m) => `${m}s`).join(' ')
}

/** Un nombre écrit à la sortie du champ ou à Entrée ; vide ou hors bornes, il reprend la valeur de la règle. */
function Nombre({ nom, valeur, max, onPoser }) {
  const [tape, setTape] = useState(null)
  const poser = () => {
    const n = Number(tape)
    setTape(null)
    if (tape !== null && Number.isInteger(n) && n >= 1 && n <= max && n !== valeur) onPoser(n)
  }
  return (
    <input type="number" inputMode="numeric" min="1" max={max} step="any" className="champ-discret chiffres champ-nombre"
      aria-label={nom} value={tape ?? valeur} onChange={(e) => setTape(e.target.value)} onBlur={poser}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); poser() } }} />
  )
}

function Jours({ regle, defaut, modifier }) {
  const retenus = joursDe(regle.jours_semaine)
  const jours = retenus.length ? retenus : [defaut]
  const basculer = (i) => {
    const suite = jours.includes(i) ? jours.filter((j) => j !== i) : [...jours, i]
    if (suite.length) modifier({ jours_semaine: masqueDe(suite) }) // un jour au moins : le dernier ne s'enlève pas
  }
  return (
    <div className="puces repeter-jours" role="group" aria-label="Jours de la semaine">
      {JOURS.map((nom, i) => (
        <button key={nom} type="button" className="puce" aria-pressed={jours.includes(i)} aria-label={nom} onClick={() => basculer(i)}>
          {nom.slice(0, 3)}
        </button>
      ))}
    </div>
  )
}

function DansLeMois({ regle, jour, modifier }) {
  const jourMois = jour.getUTCDate()
  const jourSemaine = joursDe(regle.jours_semaine)[0] ?? (jour.getUTCDay() + 6) % 7
  const rang = regle.rang_dans_mois
  const auRang = (r, j) => modifier({ rang_dans_mois: r, jours_semaine: masqueDe([j]), jour_du_mois: null })
  const changer = (valeur) => {
    if (valeur === 'quantieme') modifier({ rang_dans_mois: null, jours_semaine: '0000000', jour_du_mois: jourMois })
    else if (valeur === 'fin') modifier({ rang_dans_mois: null, jours_semaine: '0000000', jour_du_mois: -1 })
    else auRang(Number(valeur), jourSemaine)
  }
  return (
    <div className="fiche-ajout">
      <select className="champ-discret" aria-label="Quel jour du mois" value={rang ?? (regle.jour_du_mois === -1 ? 'fin' : 'quantieme')}
        onChange={(e) => changer(e.target.value)}>
        <option value="quantieme">{`le ${regle.jour_du_mois > 0 ? regle.jour_du_mois : jourMois}`}</option>
        {RANGS.map(([r, nom]) => <option key={r} value={r}>{`le ${nom}`}</option>)}
        <option value="fin">le dernier jour</option>
      </select>
      {rang ? (
        <select className="champ-discret" aria-label="Jour de la semaine" value={jourSemaine} onChange={(e) => auRang(rang, Number(e.target.value))}>
          {JOURS.map((nom, i) => <option key={nom} value={i}>{nom}</option>)}
        </select>
      ) : null}
      <span>du mois</span>
    </div>
  )
}

function Fin({ regle, aujourdhui, modifier }) {
  const [demandee, setDemandee] = useState(null)
  const posee = regle.date_fin ? 'date' : regle.fin_apres ? 'fois' : 'jamais'
  const choix = demandee ?? posee
  const choisir = (cle) => {
    setDemandee(cle === 'date' && posee !== 'date' ? 'date' : null) // la date se choisit d'abord, rien n'est écrit
    if (cle === 'jamais' && posee !== 'jamais') modifier({ date_fin: null, fin_apres: null })
    if (cle === 'fois' && posee !== 'fois') modifier({ date_fin: null, fin_apres: FOIS_PROPOSEES })
  }
  const aLaDate = (jour) => {
    if (!jour) return
    setDemandee(null)
    modifier({ date_fin: jour, fin_apres: null })
  }
  return (
    <>
      <div className="segmente" role="radiogroup" aria-label="Fin de la répétition">
        {[['jamais', 'Sans fin'], ['date', 'Une date'], ['fois', 'Après…']].map(([cle, libelle]) => (
          <button key={cle} type="button" role="radio" aria-checked={choix === cle} onClick={() => choisir(cle)}>{libelle}</button>
        ))}
      </div>
      {choix === 'date' ? (
        <input type="date" className="champ-discret chiffres" aria-label="Dernier jour de la répétition" min={aujourdhui}
          value={regle.date_fin ?? ''} onChange={(e) => aLaDate(e.target.value)} />
      ) : null}
      {choix === 'fois' ? (
        <label className="fiche-ajout">
          <Nombre nom="Nombre de fois" valeur={regle.fin_apres ?? FOIS_PROPOSEES} max={999} onPoser={(n) => modifier({ date_fin: null, fin_apres: n })} />
          <span>fois, celle-ci comprise</span>
        </label>
      ) : null}
    </>
  )
}

/** `jour` : le jour de la tâche (`Date` UTC) ; `modifier(corps)` écrit la règle. */
export default function ReglageRepetition({ regle, jour, aujourdhui, modifier }) {
  return (
    <>
      {regle.frequence === 'hebdo' ? <Jours regle={regle} defaut={(jour.getUTCDay() + 6) % 7} modifier={modifier} /> : null}
      {regle.frequence === 'mensuel' && regle.mode !== 'apres_fait' ? <DansLeMois regle={regle} jour={jour} modifier={modifier} /> : null}
      <label className="fiche-ajout">
        <span>Intervalle</span>
        <Nombre nom="Intervalle" valeur={regle.intervalle} max={99} onPoser={(n) => modifier({ intervalle: n })} />
        <span>{unite(regle, regle.intervalle)}</span>
      </label>
      <Fin regle={regle} aujourdhui={aujourdhui} modifier={modifier} />
    </>
  )
}
