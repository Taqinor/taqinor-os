import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import motDePasseOublieApi from '../api/motDePasseOublieApi'
import { BoutonPrincipal, EcranSansSession, MessageSousLeChamp } from '../features/auth/EcranSansSession'
import LienEnvoye, { RetourConnexion } from '../features/auth/LienEnvoye'
import { refusDeDemande } from '../features/auth/refusConnexion'
import { useMarqueDuDomaine } from '../features/auth/marqueDuDomaine'

/* TR-15 — demander un lien pour choisir un nouveau mot de passe. */
export default function MotDePasseOublie() {
  const navigate = useNavigate()
  const { state } = useLocation()
  const marque = useMarqueDuDomaine()
  const [identifiant, setIdentifiant] = useState(state?.identifiant || '')
  const [demande, setDemande] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [occupe, setOccupe] = useState(false)

  const envoyer = async (e) => {
    e.preventDefault()
    if (occupe) return
    setErreur(null)
    setOccupe(true)
    try {
      const saisi = identifiant.trim()
      const { data } = await motDePasseOublieApi.demander(saisi)
      setDemande({ ...data, identifiant: saisi })
    } catch (err) {
      setErreur(refusDeDemande(err))
    } finally {
      setOccupe(false)
    }
  }

  if (demande) {
    return (
      <LienEnvoye identifiant={demande.identifiant} marque={marque}
                  onRevenir={() => navigate('/login', { state: { identifiant: demande.identifiant } })} />
    )
  }
  return (
    <EcranSansSession>
      <RetourConnexion />
      <h1>Mot de passe oublié</h1>
      <p className="cnx-texte">
        Nous envoyons à l’adresse de votre compte un lien pour choisir un nouveau mot de passe.
      </p>
      <form className="cnx-form" onSubmit={envoyer}>
        <div className="cnx-champ">
          <label htmlFor="oubli-identifiant">Identifiant</label>
          <div className="cnx-saisie">
            <input id="oubli-identifiant" type="text" value={identifiant} required autoFocus maxLength={150}
                   autoComplete="username" autoCapitalize="none" spellCheck={false}
                   aria-describedby="oubli-aide oubli-erreur" aria-invalid={!!erreur}
                   onChange={(e) => setIdentifiant(e.target.value)} />
          </div>
          <p className="cnx-aide" id="oubli-aide">Celui que vous tapez pour vous connecter.</p>
        </div>
        <MessageSousLeChamp id="oubli-erreur" message={erreur} courte />
        <BoutonPrincipal marque={marque} occupe={occupe}>
          {occupe ? 'Envoi en cours…' : 'Envoyer le lien'}
        </BoutonPrincipal>
      </form>
    </EcranSansSession>
  )
}
