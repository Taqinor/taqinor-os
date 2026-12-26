import { lazy, Suspense, useEffect, useRef, useState } from 'react'

const ProduitDetail = lazy(() => import('../../../../pages/stock/ProduitDetail'))
const Rebut = lazy(() => import('../../../../pages/stock/ProduitDetail').then((m) => ({ default: m.RebutModal })))
const ProduitForm = lazy(() => import('../../../../pages/stock/ProduitForm'))

/* La fiche complète s'ouvre sur l'onglet demandé : on le choisit dans la fenêtre, sans la modifier. */
function useOnglet(onglet) {
  useEffect(() => {
    if (!onglet) return undefined
    let essais = 0
    const minuterie = setInterval(() => {
      essais += 1
      const cible = [...document.querySelectorAll('[role="tab"]')].find((t) => t.textContent.trim().startsWith(onglet))
      if (cible) cible.focus()
      if (cible || essais > 40) clearInterval(minuterie)
    }, 50)
    return () => clearInterval(minuterie)
  }, [onglet])
}

/* Les fenêtres des écrans d'avant, reprises telles quelles : fiche complète, modification, mise au rebut. */
export default function Fenetres({ produit, lieux, fenetre, ouvrir, peutModifier, peutMouvement, relire }) {
  useOnglet(fenetre?.genre === 'detail' ? fenetre.onglet : null)
  const fermer = () => ouvrir(null)
  if (!fenetre) return null
  return (
    <Suspense fallback={null}>
      {fenetre.genre === 'detail' && (
        <ProduitDetail produit={produit} onClose={fermer}
          onEdit={peutModifier ? (_, champ) => ouvrir({ genre: 'modifier', champ }) : null}
          onRebut={peutMouvement ? relire : null} onPanneauParDefaut={relire} />
      )}
      {fenetre.genre === 'modifier' && (
        <ProduitForm produit={produit} champInitial={fenetre.champ ?? null} onClose={fermer} onSaved={relire} />
      )}
      {fenetre.genre === 'rebut' && (
        <Rebut produit={produit} emplacements={lieux ?? []} onClose={fermer} onDone={relire} />
      )}
    </Suspense>
  )
}

export function AutresActions({ ouvrir, peutModifier, peutMouvement }) {
  const [ouvert, setOuvert] = useState(false)
  const racine = useRef(null)
  useEffect(() => {
    if (!ouvert) return undefined
    const hors = (e) => { if (!racine.current?.contains(e.target)) setOuvert(false) }
    const echap = (e) => { if (e.key === 'Escape') setOuvert(false) }
    document.addEventListener('mousedown', hors)
    document.addEventListener('keydown', echap)
    return () => { document.removeEventListener('mousedown', hors); document.removeEventListener('keydown', echap) }
  }, [ouvert])
  const choix = [
    ['Fiche complète', { genre: 'detail' }, true],
    ["Modifier l'article", { genre: 'modifier' }, peutModifier],
    ['Mettre au rebut', { genre: 'rebut' }, peutMouvement],
  ].filter((c) => c[2])
  return (
    <div className="sfi-autres" ref={racine}>
      <button type="button" className="sfi-autres__bouton" aria-haspopup="menu" aria-expanded={ouvert} onClick={() => setOuvert((v) => !v)}>
        Autres actions
      </button>
      {ouvert && (
        <div role="menu">
          {choix.map(([mot, valeur]) => (
            <button key={mot} type="button" role="menuitem" onClick={() => { setOuvert(false); ouvrir(valeur) }}>{mot}</button>
          ))}
        </div>
      )}
    </div>
  )
}
