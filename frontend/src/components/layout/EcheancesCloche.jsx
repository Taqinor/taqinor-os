// NT-19 — dans « À faire » : ce que l'ERP calcule à la lecture (approbations en
// attente, activités en retard, garanties, contrats, visites, factures). Ces
// lignes n'ont pas de notification : elles partent quand le dossier est traité.
import { createElement } from 'react'
import { Inbox } from 'lucide-react'
import { parUrgence, visibles } from './echeances'

export default function EcheancesCloche({ data, approbations, isPathVisible, onOuvrir }) {
  return (
    <>
      {approbations > 0 && isPathVisible('/approbations') && (
        <div className="nb-group">
          <div className="nb-group-title">
            <Inbox size={13} aria-hidden="true" /> Approbations
            <span className="vx-pastille vx-pastille-mine" aria-hidden="true"
                  title="Vous attend personnellement" />
          </div>
          <button type="button" className="nb-item" onClick={() => onOuvrir('/approbations')}>
            <span className="nb-overdue">
              {approbations} approbation{approbations > 1 ? 's' : ''} en attente
            </span>
          </button>
        </div>
      )}
      {visibles(data, isPathVisible).map(({ id, titre, Icone, pastille, chemin, lien, retard, detail }) => (
        // Ce qui est à moi est déplié ; les listes de la société se déplient.
        <details key={id} className="nb-group nb-echeances" open={pastille === 'vx-pastille-mine'}>
          <summary className="nb-group-title">
            {createElement(Icone, { size: 13, 'aria-hidden': true })} {titre} · {data[id].length}
            <span className={`vx-pastille ${pastille}`} aria-hidden="true" />
          </summary>
          {parUrgence(data[id]).map((e) => (
            <button key={e.id} type="button" className="nb-item"
                    onClick={() => onOuvrir(lien ? lien(e) : chemin)}>
              <span className={retard(e) ? 'nb-overdue' : undefined}>{e.label}</span>
              {detail(e) && <span className="nb-item-date">{detail(e)}</span>}
            </button>
          ))}
        </details>
      ))}
    </>
  )
}
