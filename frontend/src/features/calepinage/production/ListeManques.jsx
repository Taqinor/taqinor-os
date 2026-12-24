import { Link } from 'react-router-dom'
import { destinationManque, lienManque, sansDoublon } from './lienManque'

/* ACAL397 — « Ce qui manque encore » en liste d'ACTIONS. Une ligne par entrée
   de `parcours.manque` (déjà dédupliquée par code + cible côté serveur,
   ACAL392 ; contrat `calepinage_parcours_guide.json`), triée par gravité ;
   chaque ligne mène au champ exact : onglet + `champ`, ou l'écran des
   réglages (`cible.onglet === 'reglages'`). Rien n'est deviné ici. */
const ORDRE_GRAVITE = { bloquant: 0, a_regler: 1, info: 2 }
const rang = (g) => ORDRE_GRAVITE[g] ?? ORDRE_GRAVITE.info

/* Lot 65 — UNE ligne par geste. Le serveur sert la même demande sous plusieurs formes (`parcours_guide.py::regrouper_manque`
   ne fond que des textes identiques) : « module PV non désigné — … », « onduleur : aucun onduleur désigné — … », et la
   phrase du contrôle « Matériel électrique désigné » qui les joint par « ; ». Désigner un matériel est un seul geste par
   rôle : la phrase jointe se coupe en une ligne par rôle, puis une ligne par rôle reste (la première dans l'ordre de
   gravité, avec sa cible servie). Toute autre ligne garde la règle ACAL2037 (même texte ET même destination). */
const DESIGNATION = /^(?:(?:module(?: PV)?|onduleur)\s*:\s*)?(?:aucun (module(?: PV)?|onduleur) désigné|(module(?: PV)?|onduleur) non désigné)/i
const gesteDesignation = (texte) => {
  const r = DESIGNATION.exec(String(texte || ''))
  if (!r) return null
  return /^module/i.test(r[1] || r[2]) ? 'designer:module' : 'designer:onduleur'
}
const parGeste = (m) => {
  const parties = m?.message ? String(m.message).split(' ; ') : []
  return parties.length > 1 && parties.every(gesteDesignation) ? parties.map((message) => ({ ...m, message })) : [m]
}
// Lot 65 — chaque ligne commence par une majuscule (le serveur en sert en minuscule : « aucun cheminement… »).
const majuscule = (s) => (s ? `${s.charAt(0).toLocaleUpperCase('fr')}${s.slice(1)}` : s)

export default function ListeManques({ calepinageId, manque = [], refus = [] }) {
  // ACAL2037 — un manque se dit UNE fois : même texte ET même destination ne font qu'une ligne. Deux textes différents,
  // ou un même texte qui mène à deux endroits, restent deux lignes : aucun geste ne disparaît.
  const vus = new Set()
  const uniques = manque
    .map((m, i) => ({ m, i }))
    .sort((a, b) => rang(a.m.gravite) - rang(b.m.gravite) || a.i - b.i)
    .flatMap(({ m, i }) => parGeste(m).map((p, j) => ({ m: p, i: `${i}-${j}` })))
    .filter(({ m }) => {
      if (!m?.message) return true
      const cle = gesteDesignation(m.message) ?? JSON.stringify([m.message, destinationManque(calepinageId, m)])
      if (vus.has(cle)) return false
      vus.add(cle)
      return true
    })
  // ACAL700 — puis un même geste dit par deux phrases (la règle de « Pour un résultat complet ») : une ligne, deux phrases.
  const lignes = sansDoublon(uniques, (m) => destinationManque(calepinageId, m).to)
  // ACAL1650 — le refus 409 de la simulation nomme LE vrai blocage : ses lignes (servies) passent en tête, les autres
  // restent dessous sous « Pour un résultat complet ».
  const duRefus = Array.isArray(refus) ? refus.filter((l) => l && typeof l.motif === 'string') : []
  return (
    <>
    {duRefus.length > 0 && (
      <ul className="list-disc pl-5 text-xs" data-testid="acal1650-refus-liste">
        {duRefus.map((l, i) => (
          <li key={`${l.champ}-${i}`} data-gravite="bloquant">
            <Link to={lienManque(calepinageId, l.cible)} className="text-primary underline" data-testid="calx48-manque-ligne">
              {l.motif}
            </Link>
          </li>
        ))}
      </ul>
    )}
    {duRefus.length > 0 && lignes.length > 0 && (
      <p className="mt-2 text-xs font-medium text-muted-foreground">Pour un résultat complet</p>
    )}
    <ul className="list-disc pl-5 text-xs" data-testid="calx48-manques-liste">
      {lignes.map(({ m, i, doublons = [] }) => {
        // R5B-N5 — LA destination des lignes de manque (`lienManque.js::destinationManque`), la même qu'aux Résultats :
        // la ligne des ombres ouvre l'étape Panneaux, jamais l'onglet Production où elle se lit déjà.
        const vers = destinationManque(calepinageId, m)
        return (
          <li key={`${m.code}-${m.cible?.onglet}-${m.cible?.champ}-${i}`}
            data-gravite={m.gravite}>
            <Link to={vers.to} state={vers.state} className="text-primary underline"
              data-testid="calx48-manque-ligne">
              {majuscule(m.message)}
            </Link>
            {m.nombre > 1 && <span className="ml-1 tabular-nums">{`× ${m.nombre}`}</span>}
            {doublons.map((d) => <span key={d.message} className="block text-muted-foreground">{majuscule(d.message)}</span>)}
          </li>
        )
      })}
    </ul>
    </>
  )
}
