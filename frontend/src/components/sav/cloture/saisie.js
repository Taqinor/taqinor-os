// Saisie de l'écran de clôture : état de départ, manques, champs du ticket.

export const nouvelleCle = () => globalThis.crypto?.randomUUID?.() ?? `cle-${Date.now()}-${Math.random()}`

export const lignePiece = () => ({ cle: nouvelleCle(), produit: '', quantite: '1', decrement: false })

export function saisieInitiale(ticket) {
  return {
    cause: ticket?.cause ? String(ticket.cause) : '',
    remede: ticket?.remede ? String(ticket.remede) : '',
    sansCause: false,
    motifCause: '',
    sansRemede: false,
    motifRemede: '',
    canal: ticket?.canal_resolution || 'sur_site',
    enquete: true,
    // D9 — jamais cochées d'avance : { idAlarme: code }.
    alarmes: {},
    pieces: [lignePiece()],
    photos: [],
    // null = compte rendu non touché (rien à renvoyer).
    compteRendu: null,
    intervention: '',
  }
}

// XS-S5 / XS-S12 — chaque manque, dans l'ordre de l'écran.
export function manques(saisie) {
  const liste = []
  if (saisie.sansCause) {
    if (!saisie.motifCause.trim()) liste.push({ champ: 'motifCause', nom: 'le motif de la cause non trouvée' })
  } else if (!saisie.cause) liste.push({ champ: 'cause', nom: 'la cause' })
  if (saisie.sansRemede) {
    if (!saisie.motifRemede.trim()) liste.push({ champ: 'motifRemede', nom: 'le motif du « sans remède »' })
  } else if (!saisie.remede) liste.push({ champ: 'remede', nom: 'le remède' })
  return liste
}

// Valeur à écrire pour cause/remède, ou `undefined` (rien à écrire).
function valeurReferentiel(ancien, choix, sans) {
  if (sans) return ancien ? null : undefined
  return choix ? Number(choix) : undefined
}

// Champs du ticket à écrire.
export function champsDuTicket(ticket, saisie) {
  const champs = {}
  const cause = valeurReferentiel(ticket.cause, saisie.cause, saisie.sansCause)
  const remede = valeurReferentiel(ticket.remede, saisie.remede, saisie.sansRemede)
  if (cause !== undefined) champs.cause = cause
  if (remede !== undefined) champs.remede = remede
  return { ...champs, canal_resolution: saisie.canal }
}

// Ce que « résoudre » exige, dans le MÊME envoi : le serveur refuse sans lui.
export function corpsResolution(saisie) {
  const corps = { canal_resolution: saisie.canal }
  if (saisie.sansCause) corps.motif_cause = saisie.motifCause.trim()
  else if (saisie.cause) corps.cause = Number(saisie.cause)
  if (saisie.sansRemede) corps.motif_remede = saisie.motifRemede.trim()
  else if (saisie.remede) corps.remede = Number(saisie.remede)
  return corps
}

// XS-S12 — le motif de la sortie honnête, écrit au fil du ticket.
export function texteMotifs(saisie) {
  return [
    saisie.sansCause && saisie.motifCause.trim() && `Cause non trouvée : ${saisie.motifCause.trim()}`,
    saisie.sansRemede && saisie.motifRemede.trim() && `Sans remède : ${saisie.motifRemede.trim()}`,
  ].filter(Boolean).join('\n')
}

// ARC62 — message serveur réel (detail, puis erreurs par champ), sinon repli.
export function messageErreur(erreur, repli) {
  const data = erreur?.response?.data
  if (typeof data === 'string' && data.trim() && !data.startsWith('<')) return data
  if (data?.detail) return data.detail
  const premiere = data && typeof data === 'object' ? Object.entries(data)[0] : null
  if (premiere) {
    const [champ, valeur] = premiere
    return `${champ} : ${Array.isArray(valeur) ? valeur[0] : valeur}`
  }
  return repli
}
