import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'

/* Un bouton blanc de la barre et sa liste. Échap ou un clic ailleurs la ferme. `choix` : { cle, libelle,
   to | agir, coche? }. */
export default function Menu({ libelle, icone, chevron = false, choix }) {
  const [ouvert, setOuvert] = useState(false)
  const boite = useRef(null)
  useEffect(() => {
    if (!ouvert) return undefined
    const dehors = (e) => { if (!boite.current?.contains(e.target)) setOuvert(false) }
    const echap = (e) => { if (e.key === 'Escape') setOuvert(false) }
    document.addEventListener('mousedown', dehors)
    document.addEventListener('keydown', echap)
    return () => {
      document.removeEventListener('mousedown', dehors)
      document.removeEventListener('keydown', echap)
    }
  }, [ouvert])
  return (
    <div className="pr-menu" ref={boite}>
      <button type="button" className="pr-bouton" aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)}>
        {icone ? <Icone nom={icone} taille={17} /> : null}{libelle}{chevron ? <Icone nom="bas" taille={15} /> : null}
      </button>
      {ouvert ? (
        <ul className="pr-menu__liste">
          {choix.map((c) => (
            <li key={c.cle}>
              {c.to
                ? <Link to={c.to}>{c.libelle}</Link>
                : (
                  <button type="button" aria-pressed={c.coche} onClick={() => { c.agir(); setOuvert(false) }}>
                    {c.libelle}{c.coche ? <Icone nom="coche" taille={15} /> : null}
                  </button>
                )}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
