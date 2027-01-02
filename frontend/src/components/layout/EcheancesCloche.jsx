// NT-19 — dans « À faire » : ce que l'ERP calcule à la lecture (approbations en
// attente, activités en retard, garanties, contrats, visites, factures). Ces
// lignes n'ont pas de notification : elles partent quand le dossier est traité.
import { createElement } from 'react'
import ApprobationsCloche from './ApprobationsCloche'
import { parUrgence, visibles } from './echeances'

export default function EcheancesCloche({ data, approbations, isPathVisible, onOuvrir, onDecidee }) {
  return (
    <>
      {approbations > 0 && isPathVisible('/approbations') && (
        <ApprobationsCloche total={approbations} onDecidee={onDecidee} onOuvrir={onOuvrir} />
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
