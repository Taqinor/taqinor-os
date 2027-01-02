// Les envois de la clôture, un par un. Ce qui est parti est retenu : un nouvel
// essai ne le renvoie pas (rien n'est saisi deux fois, rien n'est perdu).
import savApi from '../../../api/savApi'
import recordsApi from '../../../api/recordsApi'
import installationsApi from '../../../api/installationsApi'
import { compressImage } from '../../../ui/file-utils'
import { champsDuTicket, corpsResolution, texteMotifs } from './saisie'

// D21 — depuis « Nouveau » ou « Planifié », le geste à distance joue les deux étapes.
const AVANT_EN_COURS = ['nouveau', 'planifie']

function envoiStatut({ ticket, saisie, cible }) {
  if (cible !== 'resolu') return savApi.cloturerTicket(ticket.id, corpsResolution(saisie))
  if (saisie.canal === 'a_distance' && AVANT_EN_COURS.includes(ticket.statut)) {
    return savApi.reglerADistanceTicket(ticket.id, corpsResolution(saisie))
  }
  return savApi.resoudreTicket(ticket.id, corpsResolution(saisie))
}

function envoisTicket(contexte) {
  const { ticket, saisie, cible, refus, partis = {} } = contexte
  const id = ticket.id
  const liste = []
  // À la clôture, passer à « À distance » (ou en revenir) part AVANT : le
  // serveur s'en sert pour savoir si un déplacement payant reste à facturer.
  const distance = (canal) => canal === 'a_distance'
  // Après un refus, le serveur garde le dernier lieu parti, pas celui de la fiche.
  const lieux = Object.keys(partis).filter((cle) => cle.startsWith('lieu-'))
  const auServeur = lieux.length ? lieux.at(-1).split('/')[1] : ticket.canal_resolution
  if (cible !== 'resolu' && distance(saisie.canal) !== distance(auServeur)) {
    liste.push({
      cle: `lieu-${lieux.length}/${saisie.canal}`,
      bloquant: true,
      libelle: 'À distance ou sur site',
      envoyer: () => savApi.updateTicket(id, { canal_resolution: saisie.canal }),
    })
  }
  liste.push({
    cle: 'statut',
    bloquant: true, // refus serveur : rien d'autre n'est écrit (ASAV42/54)
    libelle: cible === 'resolu' ? 'Ticket résolu' : 'Ticket clôturé',
    envoyer: () => envoiStatut(contexte),
  })
  // Cause, remède et motifs partent avec le statut. Seule exception : clôture refusée
  // « non facturé », où ils s'enregistrent avant la clôture sans facture de la fiche.
  if (!refus) return liste
  const champs = champsDuTicket(ticket, saisie)
  liste.push({ cle: 'champs', libelle: 'Cause, remède et lieu', envoyer: () => savApi.updateTicket(id, champs) })
  const motifs = texteMotifs(saisie)
  if (motifs) {
    liste.push({ cle: 'motifs', libelle: 'Motif écrit sur le ticket', envoyer: () => savApi.noterTicket(id, motifs) })
  }
  return liste
}

// À la clôture, les pièces partent AVANT le statut et bloquent la suite : le
// serveur doit les voir pour refuser un ticket « facturable sans facture »
// (ACSV60). À la résolution, ce contrôle se joue plus tard : statut d'abord.
function envoisPieces({ ticket, saisie, produits, cible }) {
  const id = ticket.id
  return saisie.pieces.filter((p) => p.produit).map((p) => ({
    cle: `piece-${p.cle}`,
    bloquant: cible === 'cloture',
    libelle: `Pièce : ${produits.find((x) => x.id === p.produit)?.nom ?? p.produit}`,
    // ACNC26 — même clé à chaque essai : le serveur ne pose qu'une pièce.
    envoyer: () => savApi.addTicketPiece(id,
      { produit: p.produit, quantite: p.quantite || '1', decrement: p.decrement },
      { idempotencyKey: p.cle }),
  }))
}

function envoisTerrain({ ticket, saisie, intervention }) {
  const id = ticket.id
  const photos = saisie.photos.map((ph) => ({
    cle: `photo-${ph.cle}`,
    libelle: `Photo : ${ph.fichier.name}`,
    envoyer: async () => recordsApi.uploadAttachment('sav.ticket', id, await compressImage(ph.fichier)),
  }))
  return [...photos, ...envoisCompteRendu(id, saisie.compteRendu, intervention)]
}

// Sur l'intervention quand il y en a une, sinon en note sur le ticket.
function envoisCompteRendu(id, texte, intervention) {
  if (texte === null) return [] // pas touché
  if (intervention ? texte === (intervention.compte_rendu || '') : !texte.trim()) return []
  return [{
    cle: 'compte-rendu',
    libelle: 'Compte rendu',
    envoyer: () => (intervention
      ? installationsApi.updateIntervention(intervention.id, { compte_rendu: texte })
      : savApi.noterTicket(id, `Compte rendu : ${texte.trim()}`)),
  }]
}

export function construireEnvois(contexte) {
  const { ticket, saisie } = contexte
  const lien = saisie.enquete
    ? [{ cle: 'lien', libelle: 'Lien d\'enquête', envoyer: () => savApi.lienClientTicket(ticket.id) }]
    : []
  const pieces = envoisPieces(contexte)
  const debut = contexte.cible === 'cloture'
    ? [...pieces, ...envoisTicket(contexte)] : [...envoisTicket(contexte), ...pieces]
  // D9 — seulement les cases cochées, après le statut.
  const alarmes = Object.entries(saisie.alarmes ?? {}).filter(([, code]) => code)
    .map(([id, code]) => ({
      cle: `alarme-${id}`,
      libelle: `Alarme ${code} résolue`,
      envoyer: () => savApi.resoudreAlarme(Number(id)),
    }))
  return [...debut, ...alarmes, ...envoisTerrain(contexte), ...lien]
}

// Joue les envois pas encore partis ; `partis` (clé → { libelle, reponse }) est
// complété au fil de l'eau. Rend les échecs.
export async function lancerEnvois(envois, partis) {
  const echecs = []
  for (const envoi of envois) {
    if (partis[envoi.cle]) continue
    try {
      partis[envoi.cle] = { libelle: envoi.libelle, reponse: await envoi.envoyer() }
    } catch (erreur) {
      echecs.push({ cle: envoi.cle, libelle: envoi.libelle, erreur })
      if (envoi.bloquant) break
    }
  }
  return echecs
}
