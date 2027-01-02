/* TR-13 — ce que l'écran de connexion dit d'un refus : une phrase, puis ce
   qu'il faut faire. Un identifiant inconnu, un mauvais mot de passe et un
   compte verrouillé reçoivent la même (ASEC14). */
const COUPURE = {
  titre: 'Le serveur ne répond pas.',
  suite: 'Vérifiez votre connexion internet, puis recommencez.',
}
const INCORRECT = {
  titre: 'Identifiant ou mot de passe incorrect.',
  saisie: true, // ce que la personne a tapé est en cause : le champ le dit et reprend le curseur
  suite: 'Vérifiez les deux. Si vous avez essayé beaucoup de fois, attendez '
    + '15 minutes ou choisissez un nouveau mot de passe.',
}

export function refusDeConnexion(err, { codeEnvoye = false } = {}) {
  const reponse = err?.response
  const corps = reponse?.data || {}
  if (!reponse) return COUPURE
  if (corps.otp_required) {
    if (!codeEnvoye) return null // on demande le code, ce n'est pas un refus
    return {
      titre: corps.code === 'otp_deja_utilise' ? corps.detail : 'Ce code ne marche pas.',
      saisie: true,
      suite: 'Tapez le code affiché maintenant par votre application, ou un code de secours.',
    }
  }
  if (reponse.status === 401) return INCORRECT
  if (reponse.status === 429) {
    return {
      titre: 'Trop d’essais en peu de temps.',
      suite: 'Attendez une minute, puis recommencez.',
    }
  }
  if (reponse.status < 500 && typeof corps.detail === 'string') {
    return { titre: corps.detail }
  }
  return {
    titre: 'La connexion n’a pas marché.',
    suite: 'Votre mot de passe n’est pas en cause. Recommencez dans une minute.',
  }
}

/** L'attente que le serveur demande sur un 429 (en-tête `Retry-After`). Sans cet
    en-tête, le refus vient de la porte d'entrée (nginx), qui rouvre dans la minute. */
export function attenteDemandee(err) {
  return dureeEnMots(Number(err?.response?.headers?.['retry-after']) || 60)
}

/** TR-15 — le refus d'une demande de lien ou de son ouverture. */
export function refusDeDemande(err) {
  const reponse = err?.response
  if (!reponse) return COUPURE
  if (reponse.status === 429) {
    return {
      titre: 'Trop de demandes depuis votre connexion internet.',
      suite: `Recommencez dans ${attenteDemandee(err)}.`,
    }
  }
  const detail = reponse.data?.detail
  return { titre: typeof detail === 'string' ? detail : 'L’envoi n’a pas marché. Recommencez dans une minute.' }
}

/** TR-16 — une attente dite simplement (« 42 secondes », « 12 minutes »,
    « une heure »). */
export function dureeEnMots(secondes) {
  if (secondes < 90) return `${secondes} seconde${secondes > 1 ? 's' : ''}`
  const minutes = Math.ceil(secondes / 60)
  if (minutes < 55) return `${minutes} minutes`
  const heures = Math.ceil(minutes / 60)
  return heures === 1 ? 'une heure' : `${heures} heures`
}
