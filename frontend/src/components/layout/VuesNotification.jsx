// NT-19 — les onglets « À faire », « Pour information »… de la cloche et de la
// page complète. Les flèches, Début et Fin passent d'un onglet à l'autre (NT-37).
import { ongletDeVue } from './vuesAria'

export default function VuesNotification({ id: nom, onglets, vue, onChoisir }) {
  const surTouche = (e) => {
    const sens = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    const bout = { Home: 0, End: onglets.length - 1 }[e.key]
    if (!sens && bout === undefined) return
    e.preventDefault()
    const i = bout ?? (onglets.findIndex(([id]) => id === vue) + sens + onglets.length) % onglets.length
    onChoisir(onglets[i][0])
    e.currentTarget.children[i].focus()
  }
  return (
    <div className="nb-vues" role="tablist" aria-label="Notifications" onKeyDown={surTouche}>
      {onglets.map(([id, libelle, n]) => (
        <button key={id} type="button" role="tab" id={ongletDeVue(nom, id)}
                aria-selected={vue === id} aria-controls={vue === id ? `${nom}-contenu` : undefined}
                tabIndex={vue === id ? 0 : -1} className="nb-vue" onClick={() => onChoisir(id)}>
          {libelle}{n > 0 && ` · ${n > 99 ? '99+' : n}`}
        </button>
      ))}
    </div>
  )
}
