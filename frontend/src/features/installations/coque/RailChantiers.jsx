import { useEffect, useId, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, useLocation } from 'react-router-dom'
import { estAutoriseEntree } from '../../../router/moduleGating'
import { peutOuvrirVue, useCadrePlein, useCoqueChantiers } from './contexteCoque'

/* ACHT1101 — rail du module Chantiers : cinq vues et « Plus ». Aucune liste
   d'entrées n'est recopiée ici : chaque vue pointe un chemin, prend les droits
   de la route qui porte ce chemin (L5 coque-cadre), et « Plus » liste
   toutes les autres entrées du menu du module, filtrées par la garde du menu
   (estAutoriseEntree, celle du Sidebar). Aucun import du registre des modules :
   ce fichier est chargé PAR un module.config (cycle sinon). */

const TRAIT = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }
const Picto = ({ children }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false" {...TRAIT}>{children}</svg>
)

// Aujourd'hui : visible seulement quand son écran est routé (ACHT1311).
// Matériel : la vue de tous les chantiers (ACHT1321) ; l'approvisionnement reste dans « Plus ».
const VUES_RAIL = [
  { cle: 'aujourdhui', libelle: "Aujourd'hui", to: '/chantiers/aujourdhui',
    picto: <Picto><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" /></Picto> },
  { cle: 'chantiers', libelle: 'Chantiers', to: '/chantiers',
    picto: <Picto><rect x="3.5" y="4.5" width="5" height="15" rx="1.5" /><rect x="10" y="4.5" width="5" height="10" rx="1.5" /><rect x="16.5" y="4.5" width="4" height="7" rx="1.5" /></Picto> },
  { cle: 'planning', libelle: 'Planning', to: '/planification',
    picto: <Picto><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></Picto> },
  { cle: 'materiel', libelle: 'Matériel', to: '/chantiers/materiel',
    picto: <Picto><path d="M12 3l8.5 4.5v9L12 21l-8.5-4.5v-9z" /><path d="M3.5 7.5L12 12l8.5-4.5M12 12v9" /></Picto> },
  { cle: 'parc', libelle: 'Parc posé', to: '/parc',
    picto: <Picto><path d="M3 11.5L12 4l9 7.5" /><path d="M5.5 10v9.5h13V10" /><path d="M9 14h6" /></Picto> },
]

const couvre = (to, chemin) => chemin === to || chemin.startsWith(`${to}/`)

/* Vues visibles + entrées de « Plus », PURE (testable sans React). */
function repartirRail(config, role, permissions, roleNom) {
  const declares = config?.nav?.items ?? []
  const menu = declares.filter((it) => estAutoriseEntree(it, role, permissions, roleNom))
  // L5 coque-cadre — une vue s'affiche dès que l'utilisateur a le DROIT de l'ouvrir :
  // la garde de SA route (celle du routeur), jamais plus large. Une route sans rôle
  // (/chantiers, /parc) s'ouvre pour tout connecté : la vue reste visible pour un
  // commercial ou un technicien même si l'entrée de menu restreint son palier.
  const vues = VUES_RAIL.filter((vue) => peutOuvrirVue(config, vue.to, role, permissions, roleNom))
  const plus = menu.filter((it) => !vues.some((vue) => vue.to === it.to))
  return { vues, plus }
}

/* L'entrée la plus précise qui couvre le chemin courant (vue ou entrée de Plus). */
function entreeCourante(chemin, entrees) {
  return entrees
    .filter((e) => couvre(e.to, chemin))
    .sort((a, b) => b.to.length - a.to.length)[0]?.to ?? null
}

export default function RailChantiers({ config, badgeMateriel = null }) {
  const role = useSelector((s) => s.auth?.role) || 'normal'
  const permissions = useSelector((s) => s.auth?.permissions)
  const roleNom = useSelector((s) => s.auth?.role_nom)
  const { pathname } = useLocation()
  const [ouvert, setOuvert] = useState(false)
  const idListe = useId()
  const zone = useRef(null)
  const { vues, plus } = repartirRail(config, role, permissions, roleNom)
  const courante = entreeCourante(pathname, [...vues, ...plus])
  // ACHT1525 — plein cadre : plus de barre latérale de l'ERP, la sortie vit donc dans « Plus ».
  const plein = useCadrePlein()
  const geste = useCoqueChantiers()?.geste
  const plusCourant = plus.some((it) => it.to === courante)

  useEffect(() => {
    if (!ouvert) return undefined
    const fermerClic = (e) => { if (zone.current && !zone.current.contains(e.target)) setOuvert(false) }
    const fermerTouche = (e) => { if (e.key === 'Escape') setOuvert(false) }
    document.addEventListener('mousedown', fermerClic)
    document.addEventListener('keydown', fermerTouche)
    return () => {
      document.removeEventListener('mousedown', fermerClic)
      document.removeEventListener('keydown', fermerTouche)
    }
  }, [ouvert])

  return (
    <nav className="ch-rail" aria-label="Vues du module">
      {vues.map((vue) => {
        const actif = courante === vue.to
        const badge = vue.cle === 'materiel' && Number.isInteger(badgeMateriel) && badgeMateriel > 0
        return (
          <Link key={vue.cle} to={vue.to} className="ch-rail__vue" aria-current={actif ? 'page' : undefined}>
            {vue.picto}
            <span>{vue.libelle}</span>
            {badge && (
              <span className="ch-rail__badge">
                {badgeMateriel}
                <span className="sr-only">{badgeMateriel > 1 ? ' chantiers avec un manque' : ' chantier avec un manque'}</span>
              </span>
            )}
          </Link>
        )
      })}
      {(plus.length > 0 || plein) && (
        <div className="ch-rail__plus" ref={zone}>
          <button
            type="button"
            className="ch-rail__vue ch-rail__vue--plus"
            aria-expanded={ouvert}
            aria-controls={idListe}
            data-courant={plusCourant ? 'oui' : undefined}
            onClick={() => setOuvert((v) => !v)}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
              <circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" />
            </svg>
            <span>Plus</span>
          </button>
          {ouvert && (
            <ul id={idListe} className="ch-rail__liste" aria-label="Autres écrans du module">
              {plein && (
                <li className="ch-rail__sortie">
                  <Link to="/apps" className="ch-rail__lien" onClick={() => setOuvert(false)}>Toutes les applications</Link>
                </li>
              )}
              {geste && (
                <li>
                  <button type="button" className="ch-rail__lien" onClick={() => { setOuvert(false); geste.onClick() }}>{geste.label}</button>
                </li>
              )}
              {plus.map((it) => (
                <li key={it.to}>
                  <Link
                    to={it.to}
                    className="ch-rail__lien"
                    aria-current={courante === it.to ? 'page' : undefined}
                    onClick={() => setOuvert(false)}
                  >
                    {it.label}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </nav>
  )
}
