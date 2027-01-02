// L5 accueil (H1, H2) — UN SEUL appel pour l'accueil : `GET reporting/a-traiter/`,
// qui sert à la fois la bande « À traiter » et le chiffre des tuiles.
//   • JAMAIS BLOQUANT — la grille est peinte d'abord ;
//   • relu à chaque montage, la dernière réponse affichée en attendant ;
//   • une panne se DIT (`etat` 'panne'), elle ne devient jamais un zéro ;
//   • poste partagé : la déconnexion oublie tout.
import { useEffect, useState } from 'react'
import reportingApi from '../../api/reportingApi'
import { AUTH_LOGOUT_EVENT } from '../../providers/session-bridge'

const plur = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`

/* H2 — le chiffre d'une tuile : les choses qui attendent la personne dans
   l'application, dites avec leur mot ; les autres familles n'en posent aucun. */
const TUILES = {
  relances_retard: ['crm', (n, l) => `${n} en retard${l.equipe ? ' (équipe)' : ''}`],
  visites: ['visites', (n) => plur(n, 'visite')],
  taches: ['taches', (n) => plur(n, 'tâche')],
  approbations: ['approbations', (n) => `${n} à approuver`],
}

/** `{ [cleApp]: « 7 en retard » }` depuis les lignes de `a-traiter`. */
export function badgesDepuisLignes(lignes) {
  return Object.fromEntries(lignes.flatMap((l) => {
    const tuile = TUILES[l.cle]
    return tuile ? [[tuile[0], tuile[1](l.n, l)]] : []
  }))
}

/* ── L5 H1 — `GET reporting/a-traiter/` : ce qui attend CE compte ──────────────
   Relu à chaque montage de l'accueil (le nombre doit être la longueur de la
   liste ouverte) ; la dernière réponse s'affiche en attendant la suivante. */
const FAMILLES = ['approbations', 'relances_retard', 'relances_jour', 'visites', 'taches']
const RIEN = { lignes: [], nonCharge: [] }

let dernier = null
let lectureEnVol = null

/** Vide la dernière réponse — à la déconnexion, et par les tests. */
export function _resetATraiterCache() {
  dernier = null
  lectureEnVol = null
}
if (typeof window !== 'undefined') window.addEventListener(AUTH_LOGOUT_EVENT, _resetATraiterCache)

/** La réponse du contrat, ou `null` si elle n'en a pas la forme. */
export function indexerATraiter(payload) {
  if (!Array.isArray(payload?.lignes) || !Array.isArray(payload?.non_charge)) return null
  return {
    lignes: payload.lignes.filter(
      (l) => FAMILLES.includes(l?.cle) && Number.isInteger(l.n) && l.n > 0),
    nonCharge: payload.non_charge.filter((c) => FAMILLES.includes(c)),
  }
}

/** Un seul appel en vol ; `null` = route absente ou en panne (jamais d'exception). */
function chargerATraiter() {
  if (lectureEnVol) return lectureEnVol
  const requete = Promise.resolve()
    .then(() => reportingApi.aTraiter())
    .then((res) => indexerATraiter(res?.data))
    .catch(() => null)
    .then((lu) => {
      // Cache vidé entre-temps (déconnexion) : réponse du compte parti.
      if (lectureEnVol !== requete) return null
      lectureEnVol = null
      dernier = lu
      return lu
    })
  lectureEnVol = requete
  return requete
}

/** `{ etat, lignes, nonCharge, relire }` — etat : 'attente' → 'lente' (1 s) →
    'lue' | 'panne' → 'relance' (nouvel essai). */
export function useATraiter() {
  const [etat, setEtat] = useState(() => (dernier ? 'lue' : 'attente'))
  const [donnees, setDonnees] = useState(() => dernier ?? RIEN)
  const [essai, setEssai] = useState(0)
  useEffect(() => {
    let vivant = true
    const lenteur = setTimeout(() => setEtat((e) => (e === 'attente' ? 'lente' : e)), 1000)
    chargerATraiter().then((lu) => {
      if (!vivant) return
      clearTimeout(lenteur)
      setDonnees(lu ?? RIEN)
      setEtat(lu ? 'lue' : 'panne')
    })
    return () => { vivant = false; clearTimeout(lenteur) }
  }, [essai])
  const relire = () => { setEtat('relance'); setEssai((n) => n + 1) }
  return { etat, ...donnees, relire }
}
