import { Link, useNavigate } from 'react-router-dom'
import Icone from '../dessin/Icone'
import { frenchError } from '../../../lib/frenchError'
import { quantite } from './mots'
import useEnvois from './useEnvois'

/* Stock L5 — pièces communes aux écrans de la maquette (styles : 75-commun-l5.css). */

/** Chargement, panne ou liste vide, en clair. `relire` donne le bouton « Réessayer ». */
export function EtatLecture({ chargement, erreur, relire, vide }) {
  if (chargement) return <p className="st-etat" role="status">Chargement…</p>
  if (erreur) {
    return (
      <div className="st-etat" role="alert">
        <p>{frenchError(erreur, "Le stock n'a pas répondu.")}</p>
        {relire && <button type="button" className="st-bouton st-bouton--contour" onClick={relire}>Réessayer</button>}
      </div>
    )
  }
  return vide ? <p className="st-etat">{vide}</p> : null
}

/** « − 5 + » : la quantité se corrige aussi au clavier. `min` borne les boutons, jamais la frappe. */
export function Compteur({ valeur, onChange, libelle, min = 0, unite = '', className = '' }) {
  const n = Number(valeur) || 0
  return (
    <div className={`st-compteur ${className}`} role="group" aria-label={libelle}>
      <button type="button" aria-label="Un de moins" disabled={n <= min} onClick={() => onChange(Math.max(min, n - 1))}><Icone nom="moins" taille={18} trait={2.2} /></button>
      <input type="text" inputMode="numeric" aria-label={libelle} value={valeur ?? ''}
        onChange={(e) => { const t = e.target.value.replace(/\D/g, ''); onChange(t === '' ? '' : Number(t)) }} />
      {unite ? <span className="st-compteur__unite">{unite}</span> : null}
      <button type="button" aria-label="Un de plus" onClick={() => onChange(n + 1)}><Icone nom="plus" taille={18} trait={2.2} /></button>
    </div>
  )
}

const ETATS = {
  a_commander: { icone: 'panier', mot: 'À commander', ton: 'manque' },
  en_retard: { icone: 'alerte', mot: 'En retard', ton: 'manque' },
  bas_en_route: { icone: 'boite', mot: 'En route', ton: 'route' },
  bon: { icone: null, mot: 'Bon', ton: 'ok' },
  seuil_a_definir: { icone: 'reglages', mot: 'Seuil à définir', ton: 'neutre' },
}
/** État d'un article : couleur, forme ET mot. `mot` remplace le mot par défaut (« En retard de 4 jours »). */
export function EtatArticle({ etat, mot = null, detail = null }) {
  const e = ETATS[etat]
  if (!e) return null
  return (
    <span className="st-etat-article" data-ton={e.ton}>
      {e.icone ? <Icone nom={e.icone} taille={14} trait={2} /> : <span className="st-rond" aria-hidden="true" />}
      <span><strong>{mot ?? e.mot}</strong>{detail ? <small>{detail}</small> : null}</span>
    </span>
  )
}

/** « 640 m », avec l'unité en plus petit. */
export function Nombre({ valeur, unite = '' }) {
  const texte = quantite(valeur, unite)
  if (texte === null) return <span>à renseigner</span>
  const [n, u] = texte.split(' ').length > 1 && unite ? [texte.slice(0, -(String(unite).length + 1)), unite] : [texte, '']
  return <span className="st-nombre">{n}{u ? <small> {u}</small> : null}</span>
}

/** État d'envoi réel du téléphone (A2-DECISIONS, règle 5) : trois textes possibles, jamais une phrase fixe. */
export function EtatEnvoi({ apres = null }) {
  const { aEnvoyer, sansReseau } = useEnvois()
  const texte = sansReseau ? 'Sans réseau : gardé sur le téléphone' : aEnvoyer > 0 ? `${aEnvoyer} à envoyer` : 'Tout est envoyé'
  return (
    <p className="st-envoi" role="status" data-ton={sansReseau || aEnvoyer > 0 ? 'attente' : 'ok'}>
      <Icone nom="nuage" taille={18} trait={2} />{texte}{apres ? <> · {apres}</> : null}
    </p>
  )
}

/** Tête d'un écran du téléphone : retour de 48 px, titre, une ou deux lignes. */
export function TeteTelephone({ titre, retour = null, children }) {
  const naviguer = useNavigate()
  return (
    <header className="st-tete">
      {retour === null
        ? <button type="button" className="st-tete__retour" aria-label="Revenir" onClick={() => naviguer(-1)}><Icone nom="gauche" taille={20} trait={2.2} /></button>
        : <Link to={retour} className="st-tete__retour" aria-label="Revenir"><Icone nom="gauche" taille={20} trait={2.2} /></Link>}
      <div className="st-tete__textes"><h1>{titre}</h1>{children}</div>
    </header>
  )
}
