// La logique d'envoi des panneaux de `RelanceEtapeRow.jsx`, SANS affichage :
// chaque fonction reçoit en arguments les valeurs, les setters et les
// callbacks du parent qu'elle utilise. L'état, lui, reste dans la ligne.
import { toastInfo } from '../../../lib/toast'
import { messageProchaineTouche, effacerBrouillon } from './brouillonTouche'

// CAD46 — la conséquence COMMUNE de « Reporter au » (décaler) et de
// « À rappeler le… » : `reporter_prochaine_touche` décale la touche, TOUTES
// les suivantes et l'ancre `cadence_depart` du même écart (vérifié par la
// garde CAD17 `GlissementDuPlanTests`). Une seule constante, deux champs.
export const GLISSEMENT_DU_PLAN = 'Le reste du suivi glisse du même nombre de jours.'

// CKP4 — `onFait` renvoie une promesse (widget/frise/suivi) : succès →
// message de confirmation lu de LA RÉPONSE serveur uniquement (jamais
// calculé ici), panneau refermé (la ligne peut rester à l'écran : une étape
// déplacée à une date, une ligne que la fiche garde montée) ; 400 →
// affiché SOUS le contrôle, la ligne reste ouverte (le parent ne l'a pas
// retirée sur un échec). `messageAPropose` (CAD-A) : le texte d'accusé à
// PROPOSER après une réponse du client, lu par l'appelant AVANT l'envoi (le
// state se réinitialise dès le succès dans les parents qui retirent la
// ligne).
export function envoyerFait(payload, messageAPropose, {
  etape, onFait, fermer, onOuvrirMessage, afficherRefus,
}) {
  Promise.resolve(onFait(etape.id, payload)).then((data) => {
    // CAD80 — la touche est enregistrée : le brouillon n'a plus d'objet.
    effacerBrouillon(etape.id)
    fermer()
    const message = messageProchaineTouche(data?.prochaine_touche)
    if (message) toastInfo(message)
    // CAD-A — l'accusé convenu (« je ne vous rappellerai plus »…) est
    // PROPOSÉ dans la modale d'aperçu du parent (elle survit au retrait de
    // cette ligne) : rien ne part sans le clic « Ouvrir WhatsApp ».
    if (messageAPropose) onOuvrirMessage?.({ ...etape, message_cle: messageAPropose })
  }).catch(afficherRefus)
}

// Le corps envoyé au serveur pour la réponse choisie — lu dans la table.
export function composerPayload({
  reponseChoisie, note, issueAppel, rappelLe, rappelHeure, motifRefus, motifPerte,
  raisonEffective, exigeFrein, freinEffectif, perduJunk, motifJunkEffectif,
  toucheMessage, messageOuvertLe, reponseParTelephone, queDarija, afficherDarija,
  setErreurOutcome, setErreurLangue,
}) {
  const payload = {}
  // CAD13 — la PRÉCISION de la réponse (« Répondeur », « Occupé »,
  // « Numéro invalide »…) SURVIT à la note tapée : elle ouvre la note, la
  // saisie libre la complète (« Répondeur — sonne dans le vide, à retenter
  // le soir »). L'écraser faisait dire « Pas de réponse » à l'historique
  // sans jamais dire qu'un répondeur avait été atteint — ce qui distingue
  // un numéro qui existe d'un numéro mort. Le serveur ne garde qu'un champ.
  const noteTapee = note.trim()
  if (reponseChoisie.note && noteTapee) payload.note = `${reponseChoisie.note} — ${noteTapee}`
  else if (noteTapee) payload.note = noteTapee
  else if (reponseChoisie.note) payload.note = reponseChoisie.note
  if (reponseChoisie.outcome) payload.outcome = reponseChoisie.outcome
  if (issueAppel) payload.canal_reel = 'appel'
  // CAD-A — une réponse du client part sous sa CLÉ ; l'issue est dérivée
  // côté serveur (jamais envoyée d'ici).
  if (reponseChoisie.reponse) payload.reponse = reponseChoisie.reponse
  if (reponseChoisie.date && rappelLe) {
    payload.rappel_le = rappelLe
    if (rappelHeure) payload.rappel_heure = rappelHeure
  }
  // CAD10 — le motif n'accompagne QUE le refus, et seulement s'il est choisi.
  if (reponseChoisie.outcome === 'refuse' && motifRefus) payload.motif_refus = motifRefus
  // « Perdu — clore le dossier » : le motif de perte est obligatoire.
  if (reponseChoisie.motif_perte && motifPerte) payload.motif_perte = motifPerte
  // CIQ509 — « En attente d'un accord » : la raison de l'attente part avec
  // la réponse (liste fermée du serveur, valeur lue dans la table).
  if (reponseChoisie.raison && raisonEffective) payload.raison_attente = raisonEffective
  // CADV119 — appel de décision joint : le frein part avec la réponse.
  if (exigeFrein && freinEffectif) payload.frein_principal = freinEffectif
  // CAD11 — « perdu, motif junk » seulement si la case est COCHÉE.
  if (reponseChoisie.junk && perduJunk && motifJunkEffectif) {
    payload.perdu_junk = motifJunkEffectif
  }
  // RLC3 — le geste assumé est TRACÉ : `body` s'ajoute à la ligne de chatter
  // de la touche (`marquer_etape_relance`), sans toucher à la note libre.
  if (toucheMessage && !messageOuvertLe && !reponseParTelephone) {
    payload.body = 'Marquée faite sans ouverture du message depuis l’ERP.'
  }
  // CAD63 — « ne parle que darija » : la langue part AVEC la réponse ; le
  // serveur ne la pose sur la fiche que si la touche est enregistrée.
  if (queDarija && afficherDarija) payload.langue = 'darija'
  setErreurOutcome(''); setErreurLangue('')
  return payload
}
