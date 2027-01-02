import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import motDePasseOublieApi from './motDePasseOublieApi'
import {
  BoutonPrincipal, ChampMotDePasse, EcranSansSession, MarqueDeLEcran, MessageSousLeChamp, TitreAnnonce,
} from './EcranSansSession'
import LienEnvoye from './LienEnvoye'
import { useMarqueDuDomaine } from './marqueDuDomaine'
import { refusDeDemande } from './refusConnexion'
import { useManques } from './useManques'

/* TR-15 — l'écran ouvert par le lien reçu (`/nouveau-mot-de-passe#<jeton>`).
   Le jeton est après le `#` : le navigateur ne l'envoie à aucun serveur dans
   l'adresse, et l'écran l'en retire dès l'ouverture. */
const FERME = {
  expire: ['Ce lien a expiré', 'Un lien sert pendant 30 minutes, et le changement du mot de passe ferme les liens déjà partis.'],
  utilise: ['Ce lien a déjà servi', 'Un lien sert une seule fois. Si votre mot de passe ne marche pas, demandez-en un autre.'],
  inconnu: ['Ce lien ne marche pas', 'Il est peut-être coupé : ouvrez-le depuis le courriel reçu, ou demandez-en un autre.'],
}

export default function NouveauMotDePasse() {
  const navigate = useNavigate()
  const { hash, pathname } = useLocation()
  const marque = useMarqueDuDomaine()
  const [jeton] = useState(() => hash.slice(1))
  const [lien, setLien] = useState(jeton ? null : { etat: 'inconnu', identifiant: '' })
  const [panne, setPanne] = useState(null)
  const [essai, setEssai] = useState(0)
  const [nouveau, setNouveau] = useState('')
  const [erreur, setErreur] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const [demande, setDemande] = useState(null)
  const champ = useRef(null)
  const [manques, toutEstRempli] = useManques({ 'nouveau-mot-de-passe': 'Tapez le mot de passe que vous choisissez.' })

  useEffect(() => {
    if (hash) navigate(pathname, { replace: true })
  }, [hash, pathname, navigate])

  useEffect(() => {
    if (!jeton) return undefined
    let annule = false
    motDePasseOublieApi.etat(jeton)
      .then(({ data }) => { if (!annule) setLien(data) })
      .catch((err) => { if (!annule) setPanne(refusDeDemande(err)) })
    return () => { annule = true }
  }, [jeton, essai])

  const enregistrer = async (e) => {
    setErreur(null)
    if (!toutEstRempli(e) || occupe) return
    setOccupe(true)
    try {
      await motDePasseOublieApi.choisir(jeton, nouveau)
      navigate('/login', {
        replace: true, state: { identifiant: lien.identifiant, nouveauMotDePasse: true },
      })
    } catch (err) {
      const corps = err?.response?.data || {}
      if (typeof corps.code === 'string' && corps.code.startsWith('lien_')) {
        setLien({ ...lien, etat: corps.code.slice('lien_'.length) })
      } else {
        const refus = [].concat(corps.mot_de_passe || [])
        setErreur(refus.length ? { titre: refus.join(' '), saisie: true } : refusDeDemande(err))
        if (refus.length) champ.current?.focus()
      }
      setOccupe(false)
    }
  }

  // TR-17 — un lien fermé se remplace ici même, sans rien retaper.
  const renvoyer = async () => {
    if (occupe) return
    setErreur(null)
    setOccupe(true)
    try {
      const { data } = await motDePasseOublieApi.demander(lien.identifiant)
      setDemande({ ...data, identifiant: lien.identifiant })
    } catch (err) {
      setErreur(refusDeDemande(err))
    }
    setOccupe(false)
  }

  if (demande) {
    return (
      <LienEnvoye demande={demande} marque={marque}
                  onRevenir={() => navigate('/login', { state: { identifiant: demande.identifiant } })} />
    )
  }
  if (panne) {
    return (
      <EcranSansSession titre="Lien illisible">
        <MarqueDeLEcran marque={marque} />
        <TitreAnnonce>Nous ne pouvons pas lire ce lien</TitreAnnonce>
        <p className="cnx-texte" role="alert">{panne.titre} {panne.suite}</p>
        <BoutonPrincipal type="button" marque={marque}
                         onClick={() => { setPanne(null); setEssai((n) => n + 1) }}>
          Recommencer
        </BoutonPrincipal>
      </EcranSansSession>
    )
  }
  if (!lien) {
    return (
      <EcranSansSession titre="Ouverture du lien">
        <MarqueDeLEcran marque={marque} />
        <p className="cnx-texte" role="status">Ouverture du lien…</p>
      </EcranSansSession>
    )
  }
  // TR-24 — une invitation se renvoie par la personne qui l'a faite.
  if (lien.invitation && lien.etat === 'expire') {
    return (
      <EcranSansSession titre="Invitation terminée">
        <MarqueDeLEcran marque={marque} />
        <TitreAnnonce>Cette invitation ne sert plus</TitreAnnonce>
        <p className="cnx-texte">
          Demandez à la personne qui vous a invité de vous renvoyer un lien. Si elle vient de le faire,
          ouvrez le dernier reçu.
        </p>
        <Link className="cnx-lien" to="/login">Aller à la connexion</Link>
      </EcranSansSession>
    )
  }
  if (lien.etat !== 'valide') {
    const [titre, suite] = FERME[lien.etat] || FERME.inconnu
    return (
      <EcranSansSession titre={titre}>
        <MarqueDeLEcran marque={marque} />
        <TitreAnnonce>{titre}</TitreAnnonce>
        <p className="cnx-texte">{suite}</p>
        {lien.identifiant ? (
          <>
            <p className="cnx-texte">Compte : <strong>{lien.identifiant}</strong></p>
            <MessageSousLeChamp id="lien-erreur" message={erreur} courte />
            <BoutonPrincipal type="button" marque={marque} occupe={occupe} onClick={renvoyer}>
              {occupe ? 'Envoi en cours…' : 'Renvoyer un lien'}
            </BoutonPrincipal>
          </>
        ) : (
          <BoutonPrincipal type="button" marque={marque} onClick={() => navigate('/mot-de-passe-oublie')}>
            Demander un lien
          </BoutonPrincipal>
        )}
        <Link className="cnx-lien" to="/login">Revenir à la connexion</Link>
      </EcranSansSession>
    )
  }
  const accueil = lien.invitation ? 'Bienvenue' : 'Votre nouveau mot de passe'
  return (
    <EcranSansSession titre={accueil}>
      <MarqueDeLEcran marque={marque} />
      <h1>{accueil}</h1>
      <p className="cnx-texte">
        {lien.invitation
          ? <>Choisissez votre mot de passe. Votre identifiant est <strong>{lien.identifiant}</strong>.</>
          : <>Pour le compte <strong>{lien.identifiant}</strong>.</>}
      </p>
      <form className="cnx-form" noValidate onSubmit={enregistrer}>
        {/* Le gestionnaire de mots de passe range le nouveau sous ce compte. */}
        <input type="text" name="username" autoComplete="username" value={lien.identifiant} readOnly hidden />
        <ChampMotDePasse id="nouveau-mot-de-passe" label={lien.invitation ? 'Mot de passe' : 'Nouveau mot de passe'} refChamp={champ} autoFocus
                         autoComplete="new-password" maxLength={128} value={nouveau}
                         decritPar="nouveau-erreur" aria-invalid={!!erreur?.saisie}
                         manque={manques['nouveau-mot-de-passe']}
                         aide={[
                           lien.longueur_minimale && `Au moins ${lien.longueur_minimale} caractères, sans signe obligatoire.`,
                           !lien.invitation && 'Vos autres appareils seront déconnectés.',
                         ].filter(Boolean).join(' ')}
                         onChange={(e) => setNouveau(e.target.value)} />
        <MessageSousLeChamp id="nouveau-erreur" message={erreur} courte />
        <BoutonPrincipal marque={marque} occupe={occupe}>
          {occupe ? 'Enregistrement…' : 'Enregistrer'}
        </BoutonPrincipal>
      </form>
    </EcranSansSession>
  )
}
