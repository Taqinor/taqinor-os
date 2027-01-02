// La logique d'envoi des panneaux de `RelanceEtapeRow.jsx`, SANS affichage :
// chaque fonction reçoit en arguments les valeurs, les setters et les
// callbacks du parent qu'elle utilise. L'état, lui, reste dans la ligne.
import { direVeille } from './direGeste'
import crmApi from '../../../api/crmApi'
import { toastInfo } from '../../../lib/toast'
import { messageProchaineTouche, effacerBrouillon } from './brouillonTouche'

// CAD46 — la conséquence COMMUNE de « Reporter au » (décaler) et de
// « À rappeler le… » : `reporter_prochaine_touche` décale la touche, TOUTES
// les suivantes et l'ancre `cadence_depart` du même écart (vérifié par la
// garde CAD17 `GlissementDuPlanTests`). Une seule constante, deux champs.
export const GLISSEMENT_DU_PLAN = 'Le reste du suivi glisse du même nombre de jours.'

// CAD26 — au-delà de ce report (7 à 10 jours dans l'audit : on retient le bas
// de la fourchette), « Mettre en veille jusqu'au… » est PROPOSÉ de lui-même :
// un client qui fixe une date lointaine demande du temps, pas que tout le plan
// glisse. Le serveur, lui, bascule la veille en réveil daté au-delà d'un mois.
export const VEILLE_PROPOSEE_APRES_JOURS = 7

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
  etape, onFait, fermer, onOuvrirMessage, afficherRefus, annoncer = true,
}) {
  Promise.resolve(onFait(etape.id, payload)).then((data) => {
    // CAD80 — la touche est enregistrée : le brouillon n'a plus d'objet.
    effacerBrouillon(etape.id)
    fermer()
    // Dans la file (`annoncer` faux), c'est « Dernier geste » qui dit la suite, une seule fois.
    const message = annoncer && messageProchaineTouche(data?.prochaine_touche)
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

/** Une réponse envoyée d'un seul geste depuis la ligne : le MÊME corps que « Fait » puis « Confirmer », sans
 *  autre champ que la date d'un rappel. `reponseDirecte` dit si rien d'autre n'est exigé. */
export function envoyerDirect(etape, reponse, { rappelLe = '', rappelHeure = '', note = '' }, contexte) {
  const toucheMessage = ['whatsapp', 'email'].includes(etape.canal)
  const rien = () => {}
  envoyerFait(composerPayload({
    reponseChoisie: reponse, note, rappelLe, rappelHeure, toucheMessage,
    messageOuvertLe: etape.message_ouvert_le, reponseParTelephone: reponse.id === 'joint_telephone',
    setErreurOutcome: rien, setErreurLangue: rien,
  }), reponse.message, { etape, fermer: rien, annoncer: false, ...contexte })
}

/** Vrai quand une réponse n'attend plus rien : ni date, ni confirmation, ni ce que « Fait » demande. */
export const reponseSansSaisie = (etape, reponse) => reponseDirecte(etape, reponse) && !reponse.date && !reponse.confirmation

/** Vrai quand une réponse peut partir sans passer par « Fait » (le panneau de la ligne demande lui-même la
 *  date d'un rappel et la confirmation de « Ne plus me contacter »). */
export function reponseDirecte(etape, reponse) {
  return Boolean(reponse) && !reponse.geste && !reponse.raison && !reponse.motif_perte
    && !(etape.appel_decision && reponse.outcome === 'joint')
}

export function confirmerReporter({
  etape, reportDate, reportHeure, reportPasse, modeReport,
  onReporter, fermer, afficherRefus, setErreurOutcome, setErreurRappel, annoncer = true, note = '',
}) {
  if (!reportDate || reportPasse) return
  // F1 — forme SÛRE ancrée Casablanca CÔTÉ SERVEUR (`_parse_rappel`) :
  // jamais un `new Date(...).toISOString()`, qui interprète
  // `${date}T${heure}:00` dans le fuseau du NAVIGATEUR et décale l'heure
  // réellement reportée dès que l'agent n'est pas sur ce fuseau.
  // Dans la file, sans heure saisie, rien n'est inventé : le serveur choisit l'heure et la rend (`due_at`). La frise
  // de la fiche envoie encore 09:00 (`RelanceEtapeRow`), demande écrite à la session fiche.
  const payload = { rappel_le: reportDate, ...(reportHeure && { rappel_heure: reportHeure }) }
  const enVeille = modeReport === 'veille'
  if (enVeille) payload.mode = 'veille'
  // L5S-265 — la note du report, seulement si elle est écrite (jamais une note vide envoyée).
  const noteEcrite = typeof note === 'string' ? note.trim() : ''
  if (noteEcrite) payload.note = noteEcrite
  // SUIVI-REFUS (incident du double clic sur « Reporter », SUIVI E8) : le
  // serveur répond 400 `erreurs.etape` (touche déjà traitée) — le parent
  // relance l'erreur, le panneau RESTE ouvert et le message exact s'affiche
  // sous le geste, comme pour « Fait ». Avant, l'erreur était avalée : le
  // panneau se refermait « comme réussi » et un toast générique passait seul.
  // Un nouvel envoi efface d'abord le refus du précédent.
  setErreurOutcome(''); setErreurRappel('')
  Promise.resolve(onReporter(etape.id, payload)).then((data) => {
    // SUIVI-BLOCAGE — le panneau se referme : sur la fiche, la ligne reste
    // montée après un report (la touche est déplacée, pas retirée) et
    // affichait encore « Confirmer » cliquable.
    fermer()
    const veille = annoncer && direVeille(etape, payload, data)
    if (veille) toastInfo(veille)
  }).catch(afficherRefus)
}

// SUIVI-REFUS — « Sauter » suit le même chemin que « Fait » et « Reporter » :
// succès → panneau refermé (la touche est close, le parent retire ou relit la
// ligne) ; refus → panneau ouvert, note conservée, message exact du serveur
// SOUS le geste (`erreur-outcome`), jamais un toast générique seul.
export function confirmerSauter({
  etape, note, onSauter, fermer, afficherRefus, setErreurOutcome,
}) {
  setErreurOutcome('')
  Promise.resolve(onSauter(etape.id, note)).then(() => fermer()).catch(afficherRefus)
}

// CAD101 — « pièce reçue » : un geste humain, envoyé tel quel au serveur
// (qui clôt la touche, attache le document et pose « préparer le devis »).
// La confirmation affichée vient de LA RÉPONSE (`prochaine_touche`),
// jamais d'un calcul d'écran ; un refus s'affiche SOUS le panneau.
export function confirmerPiece({
  etape, typePiece, envoiPiece, note, fichierPiece, fermer, onPieceRecue, onVisiteChanged,
  setEnvoiPiece, setErreurPiece,
}) {
  if (!typePiece || envoiPiece) return
  if (typeof crmApi.enregistrerPieceRecue !== 'function') return
  setEnvoiPiece(true); setErreurPiece('')
  Promise.resolve()
    .then(() => crmApi.enregistrerPieceRecue(etape.id, {
      type_piece: typePiece, note: note.trim() || undefined,
      fichier: fichierPiece || undefined,
    }))
    .then((r) => {
      const data = r?.data
      toastInfo(messageProchaineTouche(data?.prochaine_touche)
        ?? 'Pièce reçue enregistrée.')
      fermer()
      const rafraichir = onPieceRecue ?? onVisiteChanged
      rafraichir?.(etape.id, data)
    })
    .catch((err) => {
      const statutPiece = err?.response?.status
      const erreurs = (statutPiece === 400 || statutPiece === 409) ? err?.response?.data?.erreurs : null
      setErreurPiece(
        (erreurs && (erreurs.type_piece || erreurs.fichier || erreurs.etape))
        || 'La pièce n’a pas pu être enregistrée — réessayez.')
    })
    .finally(() => setEnvoiPiece(false))
}
