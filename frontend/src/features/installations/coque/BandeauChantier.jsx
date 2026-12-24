import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

/* ACHT1102 — bandeau d'en-tête d'un chantier (maquette Fiche). Props pures :
   rien n'est chargé ni calculé ici. Le retard est celui SERVI (`retard`
   { en_retard, jours }) ; une donnée absente s'affiche « à renseigner ». */

const A_RENSEIGNER = 'à renseigner'
const Svg = ({ children, plein = false, taille = 20 }) => (
  <svg width={taille} height={taille} viewBox="0 0 24 24" aria-hidden="true" focusable="false"
    fill={plein ? 'currentColor' : 'none'} stroke={plein ? 'none' : 'currentColor'}
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
)

// `etat` ({ niveau, libelle }) = l'état servi de la carte : « à régler » (rouge
// dans la liste) n'est jamais « à l'heure » ici.
function etatDelai(retard, etat) {
  if (!retard || typeof retard.en_retard !== 'boolean') return { texte: `Délai : ${A_RENSEIGNER}`, ton: 'neutre' }
  if (!retard.en_retard && etat?.niveau === 'a_regler' && etat.libelle) return { texte: etat.libelle, ton: 'retard' }
  if (!retard.en_retard) return { texte: "À l'heure", ton: 'ok' }
  if (!Number.isInteger(retard.jours)) return { texte: 'En retard', ton: 'retard' }
  return { texte: `En retard de ${retard.jours} jour${retard.jours > 1 ? 's' : ''}`, ton: 'retard' }
}

export default function BandeauChantier({
  entete = null, reference = null, retard = null, etat = null, annule = false,
  retourVers = '/chantiers', onApercuClient, action = null, gestes = [],
}) {
  const [menuOuvert, setMenuOuvert] = useState(false)
  const idMenu = useId()
  const zone = useRef(null)
  const boutonMenu = useRef(null)
  const lieu = [entete?.client, entete?.ville].filter(Boolean).join(' — ')
  const sousLigne = [reference, entete?.type_libelle, entete?.resume_materiel].filter(Boolean).join(' · ')
  const delai = etatDelai(retard, etat)

  useEffect(() => {
    if (!menuOuvert) return undefined
    const clic = (e) => { if (zone.current && !zone.current.contains(e.target)) setMenuOuvert(false) }
    // Capture sur `window` : passe avant le dialogue Radix (capture sur `document`),
    // sinon Échap fermerait toute la fiche au lieu du seul menu.
    const touche = (e) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      setMenuOuvert(false)
      boutonMenu.current?.focus()
    }
    document.addEventListener('mousedown', clic)
    window.addEventListener('keydown', touche, true)
    return () => { document.removeEventListener('mousedown', clic); window.removeEventListener('keydown', touche, true) }
  }, [menuOuvert])

  return (
    <header className="ch-bandeau">
      <Link to={retourVers} className="ch-bandeau__retour" aria-label={retourVers === '/chantiers' ? 'Retour aux chantiers' : 'Retour à l’écran précédent'}>
        <Svg><path d="M15 18l-6-6 6-6" /></Svg>
      </Link>
      <span className="ch-bandeau__filet" aria-hidden="true" />
      <div className="ch-bandeau__titres">
        <span className="ch-bandeau__titre">{lieu || `Chantier : ${A_RENSEIGNER}`}</span>
        <span className="ch-bandeau__sous">{sousLigne || A_RENSEIGNER}</span>
      </div>
      <span className="ch-bandeau__espace" />
      {annule ? (
        <span className="ch-bandeau__pastille">Annulé</span>
      ) : (
        <span className="ch-bandeau__delai" data-ton={delai.ton}>
          {delai.ton === 'ok' && <Svg taille={16}><path d="M20 6L9 17l-5-5" /></Svg>}
          {delai.ton === 'retard' && <Svg taille={16}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Svg>}
          {delai.texte}
        </span>
      )}
      {typeof onApercuClient === 'function' && (
        <button type="button" className="ch-bandeau__bouton" onClick={onApercuClient}>
          <Svg taille={16}><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></Svg>
          Ce que voit le client
        </button>
      )}
      {action}
      {gestes.length > 0 && (
        <div className="ch-bandeau__autres" ref={zone}>
          <button
            ref={boutonMenu} type="button" className="ch-bandeau__bouton ch-bandeau__bouton--carre"
            aria-label={`Autres actions : ${gestes.map((g) => g.libelle.toLowerCase()).join(', ')}`}
            aria-expanded={menuOuvert} aria-controls={idMenu}
            onClick={() => setMenuOuvert((v) => !v)}
          >
            <Svg plein><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></Svg>
          </button>
          {menuOuvert && (
            <ul id={idMenu} className="ch-bandeau__menu" aria-label="Autres actions">
              {gestes.map((g) => (
                <li key={g.cle}>
                  <button type="button" className="ch-bandeau__geste"
                    onClick={() => { setMenuOuvert(false); g.onClick?.() }}>{g.libelle}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </header>
  )
}
