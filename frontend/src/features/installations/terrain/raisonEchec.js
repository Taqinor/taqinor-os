import { apiErrorMessage } from '../../../lib/apiError'

/* Verdict du tour 1 (G1) — pour un geste qui n'a PAS de file hors ligne. Le message commun d'une panne de réseau
   promet « Vos saisies sont conservées et repartiront » : c'est faux ici, rien n'est mis en attente. Sans réponse du
   serveur, on dit donc seulement qu'il est injoignable ; un refus du serveur garde sa phrase. */
export const INJOIGNABLE = 'pas de réseau, ou serveur injoignable'
export const raisonEchec = (err, repli) => (err?.response ? apiErrorMessage(err, repli) : INJOIGNABLE)
