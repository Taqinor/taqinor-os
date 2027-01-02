import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import motDePasseOublieApi from './motDePasseOublieApi'
import { BoutonPrincipal, Champ, EcranSansSession, MessageSousLeChamp } from './EcranSansSession'
import LienEnvoye, { RetourConnexion } from './LienEnvoye'
import { refusDeDemande } from './refusConnexion'
import { useMarqueDuDomaine } from './marqueDuDomaine'
import { useManques } from './useManques'

/* TR-15 — demander un lien pour choisir un nouveau mot de passe. */
export default function MotDePasseOublie() {
  const navigate = useNavigate()
  const { state } = useLocation()
  const marque = useMarqueDuDomaine()
  const [identifiant, setIdentifiant] = useState(state?.identifiant || '')
  const [demande, setDemande] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const [manques, toutEstRempli] = useManques({ 'oubli-identifiant': 'Tapez votre identifiant ou votre adresse e-mail.' })

  const envoyer = async (e) => {
    setErreur(null)
    if (!toutEstRempli(e) || occupe) return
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
      <LienEnvoye demande={demande} marque={marque}
                  onRevenir={() => navigate('/login', {
                    // Une adresse ne connecte pas : le courriel donne l'identifiant.
                    state: demande.identifiant.includes('@') ? null : { identifiant: demande.identifiant },
                  })} />
    )
  }
  return (
    <EcranSansSession titre="Mot de passe oublié">
      <RetourConnexion />
      <h1>Mot de passe oublié</h1>
      <p className="cnx-texte">
        Nous envoyons à l’adresse de votre compte un lien pour choisir un nouveau mot de passe.
      </p>
      <form className="cnx-form" noValidate onSubmit={envoyer}>
        <Champ id="oubli-identifiant" label="Identifiant ou adresse e-mail" aide="L’identifiant que vous tapez pour vous connecter, ou l’adresse de votre compte."
               manque={manques['oubli-identifiant']} decritPar="oubli-erreur" value={identifiant} autoFocus
               maxLength={254} autoComplete="username" onChange={(e) => setIdentifiant(e.target.value)} />
        <MessageSousLeChamp id="oubli-erreur" message={erreur} courte />
        <BoutonPrincipal marque={marque} occupe={occupe}>
          {occupe ? 'Envoi en cours…' : 'Envoyer le lien'}
        </BoutonPrincipal>
      </form>
    </EcranSansSession>
  )
}
