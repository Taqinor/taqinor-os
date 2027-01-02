// NT-19 — les onglets « À faire », « Pour information »… de la cloche et de la
// page complète. Les flèches passent d'un onglet à l'autre (NT-37).
export default function VuesNotification({ onglets, vue, onChoisir }) {
  const surTouche = (e) => {
    const sens = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!sens) return
    e.preventDefault()
    const i = (onglets.findIndex(([id]) => id === vue) + sens + onglets.length) % onglets.length
    onChoisir(onglets[i][0])
    e.currentTarget.children[i].focus()
  }
  return (
    <div className="nb-vues" role="tablist" aria-label="Notifications" onKeyDown={surTouche}>
      {onglets.map(([id, libelle, n]) => (
        <button key={id} type="button" role="tab" aria-selected={vue === id}
                tabIndex={vue === id ? 0 : -1} className="nb-vue" onClick={() => onChoisir(id)}>
          {libelle}{n > 0 && ` · ${n > 99 ? '99+' : n}`}
        </button>
      ))}
    </div>
  )
}
