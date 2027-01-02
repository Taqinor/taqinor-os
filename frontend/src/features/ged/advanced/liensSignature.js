// N1 — ce que le bureau sait des liens de signature et de leurs courriels.
const EN_COURS = ['en_attente', 'notifie']

/** Un lien par personne qui n'a pas encore répondu ; `parti` : vrai, faux, ou null (on ne sait pas). */
export function liensDe(demande) {
  const destinataires = demande.signataires ?? []
  const personnes = destinataires.length
    ? destinataires.filter((s) => EN_COURS.includes(s.statut))
    : [{ nom: demande.signataire_nom, email: demande.signataire_email, ...demande }]
  return personnes.filter((p) => p.lien_signature).map((p) => ({
    cle: p.id, nom: p.nom, email: p.email, lien: p.lien_signature, parti: p.email_envoye ?? null,
  }))
}

/** Ce qu'un envoi en masse a fait : `[réussi, phrase]`. */
export function bilanDuLot(lot) {
  const faites = (lot?.resultats ?? []).filter((r) => r.ok)
  const partis = faites.filter((r) => r.email_envoye).length
  const creees = `${lot?.nb_envoyes ?? 0} demande(s) créée(s) sur ${lot?.total ?? 0}`
  return partis === faites.length
    ? [true, `${creees}, ${partis} courriel(s) parti(s).`]
    : [false, `${creees}, mais ${faites.length - partis} courriel(s) non parti(s) : `
        + 'dans « Signatures », ouvrez « Lien à envoyer » sur chaque demande.']
}
