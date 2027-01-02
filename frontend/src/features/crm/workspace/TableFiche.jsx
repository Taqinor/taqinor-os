/* L5F-263 — « Le reste de la fiche » : une table des matières, une ligne par groupe ;
   ouvrir une ligne déplie son contenu dessous, sur toute la largeur, sans rien déplacer
   au-dessus. Les contenus fermés restent montés (`hidden`) : les champs gardent leur
   identifiant et leur saisie.

   Props :
   - groupes        [{ cle, nom, icone?, compte, contenu, enErreur? }], dans l'ordre ;
                    compte = { remplis, total } (« 4 / 9 ») ou { nombre } (« 1 »)
                    ou { texte, classe? } (« 3 devis ») ;
                    icone = nœud React (sinon le signe par défaut de la clé) ;
                    un groupe `enErreur` est ouvert d'office ;
   - ouverts        Set des clés ouvertes (état tenu par l'appelant) ;
   - onBasculer(cle)
   - onToutOuvrir() */
import { useId } from 'react'
import {
  CalendarDays, ChartColumn, ChevronRight, FileSpreadsheet, FileText, House, Users, Warehouse,
} from 'lucide-react'

const SIGNES = {
  contact: <Users size={16} strokeWidth={1.8} />,
  toit: <Warehouse size={16} strokeWidth={1.8} />,
  origine: <ChartColumn size={16} strokeWidth={1.8} />,
  documents: <FileText size={16} strokeWidth={1.8} />,
  devis: <FileSpreadsheet size={16} strokeWidth={1.8} />,
  visite: <CalendarDays size={16} strokeWidth={1.8} />,
  type: <House size={16} strokeWidth={1.8} />,
}
const AUCUN = new Set()

function Compte({ compte }) {
  if (!compte) return null
  if (compte.texte) return <span className={`lw-table-compte ${compte.classe ?? ''}`}>{compte.texte}</span>
  if (compte.nombre !== undefined) return <span className="lw-table-compte">{compte.nombre}</span>
  return (
    <span className="lw-table-compte">
      <span className="lw-table-court" aria-hidden="true">{compte.remplis} / {compte.total}</span>
      <span className="lw-table-long">{compte.remplis} rempli{compte.remplis > 1 ? 's' : ''}</span>
    </span>
  )
}

export default function TableFiche({ groupes = [], ouverts = AUCUN, onBasculer, onToutOuvrir }) {
  const id = useId()
  const n = groupes.length
  return (
    <section className="lw-table" data-testid="table-fiche" aria-labelledby={`${id}-titre`}>
      <div className="lw-table-tete">
        <h3 className="lw-table-titre" id={`${id}-titre`}>
          <span className="lw-table-titre-bureau">Le reste de la fiche</span>
          <span className="lw-table-titre-tel">La fiche</span>
        </h3>
        <button type="button" className="lw-table-tout" onClick={() => onToutOuvrir?.()}>Tout ouvrir</button>
      </div>
      <div className="lw-table-grille">
        {groupes.map(({ cle, nom, icone, compte, contenu, enErreur }, i) => {
          const ouvert = ouverts.has(cle) || !!enErreur
          const bas = i >= n - (n % 2 || 2)
          return [
            <button
              key={cle} type="button" id={`${id}-l-${cle}`} data-groupe={cle}
              className={`lw-table-ligne${bas ? ' lw-table-bas' : ''}${enErreur ? ' lw-table-erreur' : ''}`}
              aria-expanded={ouvert} aria-controls={`${id}-c-${cle}`}
              onClick={() => onBasculer?.(cle)}
            >
              <span className="lw-table-signe" aria-hidden="true">{icone ?? SIGNES[cle]}</span>
              <span className="lw-table-nom">{nom}</span>
              {enErreur && <span className="lw-table-faute">à corriger</span>}
              <Compte compte={compte} />
              <ChevronRight className="lw-table-chevron" size={16} strokeWidth={1.8} aria-hidden="true" />
            </button>,
            <div
              key={`${cle}-contenu`} id={`${id}-c-${cle}`} className="lw-table-contenu"
              role="region" aria-labelledby={`${id}-l-${cle}`} hidden={!ouvert}
            >
              {contenu}
            </div>,
          ]
        })}
      </div>
    </section>
  )
}
