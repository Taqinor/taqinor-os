import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, Mail } from 'lucide-react'
import { Link } from 'react-router-dom'
import motDePasseOublieApi from './motDePasseOublieApi'
import { BoutonPrincipal, EcranSansSession } from './EcranSansSession'
import { dureeEnMots, refusDeDemande } from './refusConnexion'

export function RetourConnexion() {
  return (
    <Link className="cnx-retour" to="/login">
      <ChevronLeft size={22} aria-hidden="true" />Connexion
    </Link>
  )
}

const ETAPES = [
  ['Ouvrez le lien', 'Il sert une seule fois, pendant 30 minutes.'],
  ['Choisissez un nouveau mot de passe', 'Vos autres appareils seront déconnectés.'],
  ['Connectez-vous', 'Avec votre code si la double vérification est active.'],
]

/** Les secondes qui restent, relues sur l'horloge (un onglet en veille reprend juste). */
function Attente({ secondes }) {
  const [reste, setReste] = useState(secondes)
  useEffect(() => {
    const fin = Date.now() + secondes * 1000
    const minuterie = setInterval(() => {
      const r = Math.max(0, Math.ceil((fin - Date.now()) / 1000))
      setReste(r)
      if (r === 0) clearInterval(minuterie)
    }, 1000)
    return () => clearInterval(minuterie)
  }, [secondes])
  return reste > 0
    ? <span role="timer">Vous pourrez en demander un autre dans {dureeEnMots(reste)}.</span>
    : 'Vous pouvez en demander un autre.'
}

/** TR-16 — « Renvoyer le lien » : trop tôt, rien ne part et l'écran dit sur
    place combien attendre. La limite suit l'identifiant tapé, jamais le compte. */
function Renvoyer({ identifiant, premiere }) {
  const [reponse, setReponse] = useState(premiere.accepte ? null : premiere)
  const [refus, setRefus] = useState(null)
  const [essai, setEssai] = useState(0)
  const occupe = useRef(false)

  const renvoyer = async () => {
    if (occupe.current) return
    occupe.current = true
    setRefus(null)
    try {
      setReponse((await motDePasseOublieApi.demander(identifiant)).data)
      setEssai((n) => n + 1)
    } catch (err) {
      setRefus(refusDeDemande(err))
    } finally {
      occupe.current = false
    }
  }

  let message = null
  if (refus) message = `${refus.titre} ${refus.suite || ''}`
  else if (reponse?.accepte) message = 'Un autre lien vient de partir, si le compte existe.'
  else if (reponse) {
    message = <>Un lien a déjà été demandé. <Attente key={essai} secondes={reponse.renvoyer_dans_s} /></>
  }
  return (
    <>
      <button type="button" className="cnx-second" onClick={renvoyer}>Renvoyer le lien</button>
      <p role="status">{message}</p>
    </>
  )
}

/** TR-15 — maquette Roles-TelOublie : l'écran qui suit toute demande de lien,
    identique que le compte existe ou non. */
export default function LienEnvoye({ demande, marque, onRevenir }) {
  const { identifiant } = demande
  const titre = useRef(null)
  useEffect(() => { titre.current?.focus() }, [])
  return (
    <EcranSansSession pied={(
      <section className="cnx-rien" aria-label="Rien reçu">
        <h2>Rien reçu&nbsp;?</h2>
        <p>
          Regardez dans les indésirables. Sinon, demandez à la personne qui gère {marque.nom} dans
          votre entreprise&nbsp;: elle peut vous donner un nouveau mot de passe.
        </p>
        <Renvoyer identifiant={identifiant} premiere={demande} />
      </section>
    )}>
      <RetourConnexion />
      <span className="cnx-tuile cnx-tuile--grande"><Mail size={30} aria-hidden="true" /></span>
      {/* L'écran vient de changer : le curseur va au titre, lu à voix haute. */}
      <h1 tabIndex={-1} ref={titre}>Regardez vos courriels</h1>
      <p className="cnx-texte">
        Si un compte existe pour <strong>{identifiant}</strong>, un lien vient de partir à
        l’adresse de ce compte.
      </p>
      <ol className="cnx-etapes">
        {ETAPES.map(([titre, suite], i) => (
          <li key={titre}>
            <span aria-hidden="true">{i + 1}</span>
            <div><h2>{titre}</h2><p>{suite}</p></div>
          </li>
        ))}
      </ol>
      <BoutonPrincipal type="button" marque={marque} onClick={onRevenir}>
        Revenir à la connexion
      </BoutonPrincipal>
    </EcranSansSession>
  )
}
