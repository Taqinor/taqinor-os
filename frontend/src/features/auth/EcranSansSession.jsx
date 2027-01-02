import { useState } from 'react'
import { Eye, EyeOff, TriangleAlert } from 'lucide-react'
import TaqinorMark from '../../ui/TaqinorMark'
import './connexion.css'

/* Pièces communes des écrans sans session : connexion, mot de passe oublié,
   nouveau mot de passe (maquettes Roles-TelConnexion et Roles-TelOublie). */

export function EcranSansSession({ children, pied }) {
  return (
    <main className="cnx">
      <div className="cnx-page">
        {children}
        {pied ? <div className="cnx-pied">{pied}</div> : null}
      </div>
    </main>
  )
}

export function MarqueDeLEcran({ marque }) {
  if (marque.logoUrl) {
    return <div className="cnx-marque"><img src={marque.logoUrl} alt={marque.nom} /></div>
  }
  return (
    <div className="cnx-marque">
      {marque.deSociete ? (
        <span className="cnx-tuile cnx-tuile--initiale" aria-hidden="true"
              style={marque.couleur ? { background: marque.couleur } : undefined}>
          {marque.nom.charAt(0).toUpperCase()}
        </span>
      ) : (
        <span className="cnx-tuile"><TaqinorMark size={30} /></span>
      )}
      {/* VX150 — le nom est écrit dans la police de marque. */}
      <span className="cnx-nom" style={{ fontFamily: 'var(--font-display)' }}>{marque.nom}</span>
    </div>
  )
}

/** TR-12 — mot de passe avec un vrai bouton « Afficher », atteint au clavier. */
export function ChampMotDePasse({ id, label, aide, refChamp, ...champ }) {
  const [visible, setVisible] = useState(false)
  const Icone = visible ? EyeOff : Eye
  return (
    <div className="cnx-champ">
      <label htmlFor={id}>{label}</label>
      <div className="cnx-saisie cnx-saisie--secret">
        <input id={id} ref={refChamp} type={visible ? 'text' : 'password'} required
               autoCapitalize="none" spellCheck={false} {...champ} />
        <button type="button" className="cnx-voir" onClick={() => setVisible((v) => !v)}
                aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}>
          <Icone size={20} aria-hidden="true" />
          {visible ? 'Masquer' : 'Afficher'}
        </button>
      </div>
      {aide ? <p className="cnx-aide">{aide}</p> : null}
    </div>
  )
}

/** TR-13 — l'erreur sous le champ. Sa place est toujours réservée (rien ne
    saute) et la zone existe avant le message, pour être lue à voix haute. */
export function MessageSousLeChamp({ id, message, courte = false }) {
  return (
    <div id={id} role="alert" className={`cnx-message${courte ? ' cnx-message--courte' : ''}`}>
      {message ? (
        <div>
          <TriangleAlert size={20} aria-hidden="true" />
          <div>
            <p>{message.titre}</p>
            {message.suite ? <p>{message.suite}</p> : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

/** Le seul bouton doré de l'écran. Jamais désactivé : il dit qu'il travaille. */
export function BoutonPrincipal({ marque, occupe = false, children, ...props }) {
  return (
    <button type="submit" {...props} aria-busy={occupe}
            className={`cnx-principal${marque?.deSociete ? ' cnx-principal--societe' : ''}`}
            style={{ background: marque?.deSociete ? 'var(--login-azur)' : 'var(--login-brass)' }}>
      {children}
    </button>
  )
}
