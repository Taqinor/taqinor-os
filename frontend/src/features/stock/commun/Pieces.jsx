import { useId, useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import Icone from '../dessin/Icone'
import { frenchError } from '../../../lib/frenchError'
import { compte, quantite } from './mots'
import useEnvois from './useEnvois'
import { passerQuandMeme } from './fileEnvois'
import { useConfirmation } from '../useConfirmation'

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

/** « − 5 + » : la quantité se corrige aussi au clavier. `min` borne les boutons, jamais la frappe. Le stock se compte en
    nombres entiers : une frappe comme « 2,5 » reste affichée telle quelle, l'écran le dit, et la valeur rendue est ''
    (rien à envoyer) ; jamais un « 25 » silencieux. */
export function Compteur({ valeur, onChange, libelle, min = 0, unite = '', className = '', onEntree = null }) {
  const [refusee, setRefusee] = useState(null)
  const idMotif = useId()
  const n = Number(valeur) || 0
  const pas = (v) => { setRefusee(null); onChange(v) }
  const saisir = (e) => {
    const t = e.target.value.trim()
    if (/^\d*$/.test(t)) pas(t === '' ? '' : Number(t))
    else { setRefusee(e.target.value); onChange('') }
  }
  return (
    <div className={`st-compteur ${className}`} role="group" aria-label={libelle} data-refus={refusee === null ? undefined : 'oui'}>
      <button type="button" aria-label="Un de moins" disabled={n <= min} onClick={() => pas(Math.max(min, n - 1))}><Icone nom="moins" taille={18} trait={2.2} /></button>
      <input type="text" inputMode="numeric" aria-label={libelle} value={refusee ?? valeur ?? ''} aria-invalid={refusee !== null}
        aria-describedby={refusee === null ? undefined : idMotif} onChange={saisir}
        enterKeyHint={onEntree ? 'next' : undefined} onKeyDown={onEntree ? (e) => { if (e.key === 'Enter') { e.preventDefault(); onEntree() } } : undefined} />
      {unite ? <span className="st-compteur__unite">{unite}</span> : null}
      <button type="button" aria-label="Un de plus" onClick={() => pas(n + 1)}><Icone nom="plus" taille={18} trait={2.2} /></button>
      {refusee === null ? null : <span className="st-compteur__motif" id={idMotif} role="alert">Un nombre entier seulement</span>}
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

/** État d'envoi réel du téléphone (A2-DECISIONS, règle 5) : trois textes possibles, jamais une phrase fixe. Un geste
    refusé après coup compte « à envoyer » et se lit dessous, avec sa raison, jusqu'à la décision de la personne. */
export function EtatEnvoi({ apres = null, appareil = 'le téléphone' }) {
  const { aEnvoyer, sansReseau, refuses = [], rejouer, abandonner } = useEnvois()
  const [confirmer, dialogue] = useConfirmation()
  const reste = aEnvoyer + refuses.length
  const texte = sansReseau ? `Sans réseau : gardé sur ${appareil}` : reste > 0 ? `${reste} à envoyer` : 'Tout est envoyé'
  const laisser = async ({ cle, titre, corps }) => {
    const n = corps?.lignes?.length ?? 0
    const oui = await confirmer({ title: 'Abandonner cet envoi ?', description: `« ${titre} »${n > 0 ? `, ${compte(n, 'article')},` : ''} sera effacé de cet appareil et ne sera pas compté.${n > 0 ? ' Pour le refaire, il faudra le ressaisir.' : ''}`, confirmLabel: 'Abandonner' })
    if (oui) await abandonner(cle)
  }
  return (
    <>
      <p className="st-envoi" role="status" data-ton={sansReseau || reste > 0 ? 'attente' : 'ok'}>
        <Icone nom="nuage" taille={18} trait={2} />{texte}{apres ? <> · {apres}</> : null}
      </p>
      {refuses.length > 0 && (
        <ul className="st-refuses" aria-label="Envois refusés">
          {refuses.map((r) => (
            <li key={r.cle}>
              <Icone nom="alerte" taille={18} trait={2} />
              <p><strong>Refusé : {r.titre}</strong><span>{r.raison}</span></p>
              <div>
                {r.chantiers
                  ? <Link className="st-bouton st-bouton--contour" to={`/stock/rendre?reserve=${r.corps.source}&choisir=${r.cle}`}>Choisir le chantier</Link>
                  : r.depassement
                  ? <button type="button" className="st-bouton st-bouton--contour" aria-label={`Passer quand même : ${r.titre}`} onClick={() => passerQuandMeme(r.cle)}>Passer quand même</button>
                  : <button type="button" className="st-bouton st-bouton--contour" aria-label={`Réessayer : ${r.titre}`} onClick={() => rejouer(r.cle)}>Réessayer</button>}
                <button type="button" className="st-bouton st-bouton--lien" aria-label={`Abandonner : ${r.titre}`} onClick={() => laisser(r)}>Abandonner</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {dialogue}
    </>
  )
}

/** Au bureau, l'état d'envoi ne se montre que quand quelque chose attend : l'appli rouverte dit ce qui n'est pas parti. */
export function AttenteBureau() {
  const { aEnvoyer, refuses = [] } = useEnvois()
  if (!aEnvoyer && !refuses.length) return null
  const etat = <EtatEnvoi appareil="cet ordinateur" />
  if (!refuses.length) return <div className="st-attente">{etat}</div>
  return (
    <details className="st-attente">
      <summary>{compte(refuses.length, 'envoi refusé', 'envois refusés')}</summary>
      <div>{etat}</div>
    </details>
  )
}

/** Tête d'un écran du téléphone : retour de 48 px, titre, une ou deux lignes. */
export function TeteTelephone({ titre, retour = null, children }) {
  const naviguer = useNavigate()
  // Page ouverte directement : rien derrière elle, on revient à l'accueil du téléphone.
  const direct = useLocation().key === 'default'
  return (
    <header className="st-tete">
      {retour === null
        ? <button type="button" className="st-tete__retour" aria-label="Revenir" onClick={() => (direct ? naviguer('/stock/aujourdhui') : naviguer(-1))}><Icone nom="gauche" taille={20} trait={2.2} /></button>
        : <Link to={retour} className="st-tete__retour" aria-label="Revenir"><Icone nom="gauche" taille={20} trait={2.2} /></Link>}
      <div className="st-tete__textes"><h1>{titre}</h1>{children}</div>
    </header>
  )
}
