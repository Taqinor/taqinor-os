import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { formatDate } from '../../../lib/format'
import { fuseauMaroc } from '../../../lib/dateLocale'

/* Qui a coché la pièce, et quel jour : servis par le journal du chantier (`remise.remis`). La ligne dit « 26 déc. » ;
   la date entière reste dans l'infobulle. */
const jourCourt = (le) => new Date(le).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: fuseauMaroc(le) })
const phraseDuGeste = ({ le, par }, entiere) => [
  'cochée', le && `le ${entiere ? formatDate(le, { timeZone: fuseauMaroc(le) }) : jourCourt(le)}`, par && `par ${par}`].filter(Boolean).join(' ')

/* Une pièce au dossier porte la CASE de la maquette dès que le serveur garde les coches (`remise`) ; sinon, et pour
   une pièce qui manque (on ne remet pas ce qui n'existe pas), un ÉTAT lu : pastille ronde ou tiret (RC6-5). */
const lignePiece = (l, cocher) => {
  // UNE ligne sous le nom (« facultatif · cochée le … ») : deux n'entraient pas dans les 48 px de la rangée.
  const petitMot = (entiere) => [l.sous, l.cochable && l.geste ? phraseDuGeste(l.geste, entiere) : null].filter(Boolean).join(' · ')
  const petit = petitMot()
  const texte = (
    <>
      <span><strong>{l.libelle}</strong>{petit ? <small title={petitMot(true)}>{petit}</small> : null}</span>
      {l.droite ? <span className="ch-reception__droit">{l.droite}</span> : null}
    </>
  )
  return (
    <li key={l.cle} className="ch-reception__piece" data-present={l.sans ? 'sans' : l.coche ? 'oui' : 'non'}>
      {l.cochable ? (
        <label className="ch-reception__coche">
          <input type="checkbox" checked={l.remis} disabled={!cocher} aria-label={`${l.libelle} : remis au client`}
            onChange={(e) => cocher?.(l, e.target.checked)} />
          {texte}
        </label>
      ) : <><span className="ch-reception__puce ch-reception__case" aria-hidden="true">{l.coche ? '✓' : '—'}</span>{texte}</>}
    </li>
  )
}

const HAUTEUR_PIED = 44 // la cible du doigt : ce que le pied prend à la liste

/* Ce que la liste montre : tout, ou une partie. `lignes` = pièces encore plus bas. La mesure part de la place
   DISPONIBLE (la zone, qui ne dépend pas de son contenu), jamais de la vue : montrer le pied ne la change pas. */
function mesurer(zone, vue, piedFixe) {
  const place = zone.clientHeight
  if (!place || vue.scrollHeight <= place - (piedFixe ? HAUTEUR_PIED : 0) + 1) return null
  const bas = vue.getBoundingClientRect().bottom + 1
  const lignes = [...vue.querySelectorAll('li')].filter((li) => li.getBoundingClientRect().bottom > bas).length
  return { lignes, fin: vue.scrollTop + vue.clientHeight >= vue.scrollHeight - 2 }
}
const memeMesure = (a, b) => a === b || (!!a && !!b && a.lignes === b.lignes && a.fin === b.fin)
const libelleSuite = ({ lignes, fin }) => (fin ? 'Revenir en haut de la liste'
  : lignes ? `Encore ${lignes} pièce${lignes > 1 ? 's' : ''} plus bas` : 'Voir la fin de la liste')

/* La liste des pièces remises : elle prend la place libre par lignes entières ; ce qui ne tient pas est ANNONCÉ dessous,
   et le même bouton y mène. `action` : le geste du pack, sur le même rang. */
export default function ListePieces({ lignes, cocher, detail, action }) {
  const zone = useRef(null)
  const vue = useRef(null)
  const [suite, setSuite] = useState(null)
  const relever = useCallback(() => {
    if (!zone.current || !vue.current) return
    const mesure = mesurer(zone.current, vue.current, !!action)
    setSuite((avant) => (memeMesure(avant, mesure) ? avant : mesure))
  }, [action])
  // Relevé après chaque rendu (une pièce de plus, le pied qui paraît) et à chaque changement de taille.
  useLayoutEffect(relever)
  useLayoutEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined
    const guet = new ResizeObserver(relever)
    guet.observe(zone.current)
    guet.observe(vue.current)
    return () => guet.disconnect()
  }, [relever])
  const suivre = () => {
    vue.current?.scrollTo?.({ top: suite.fin ? 0 : vue.current.scrollTop + vue.current.clientHeight })
    relever()
  }
  return (
    <div ref={zone} className="ch-reception__defile" data-pied={suite || action ? 'oui' : 'non'}>
      <div ref={vue} className="ch-reception__vue" role="group" aria-label="Pièces remises" tabIndex={0} onScroll={relever}>
        <ul className="ch-reception__pieces">{lignes.map((l) => lignePiece(l, cocher))}</ul>
        {/* RC10-2 — les précisions suivent la liste DANS la zone qui défile : dessous, elles lui prenaient deux lignes. */}
        {detail ? <p className="ch-reception__detail" title={detail}>{detail}</p> : null}
      </div>
      {suite || action ? (
        <p className="ch-reception__note ch-reception__liens ch-reception__encore">
          {suite ? <button type="button" className="ch-reception__lien" onClick={suivre}>{libelleSuite(suite)}</button> : null}
          {action}
        </p>
      ) : null}
    </div>
  )
}
