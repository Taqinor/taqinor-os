import stockApi from '../../../../api/stockApi'
import { todayLocalIso } from '../../../../lib/dateLocale'
import { lireToutesLesPages } from '../../../../utils/fetchAllPages'
import { makeOpId } from '../../../../lib/offlineOutbox'
import { adresses } from '../../commun/api'
import { heure, majuscule } from '../../commun/mots'
import { enMots, lignesDuBrouillon, recusSelon, signature, signatureAutres, surLaSaisie, trierBrouillons } from './modele'

/* Stock L5 — réception : les échanges à plusieurs temps avec le serveur, sans écran. */
/* La fiche relue : elle seule sert les abîmés et leurs photos. */
const fiche = (servie) => stockApi.getReceptionFournisseur(servie.id).then((r) => ({ ...servie, ...r.data })).catch(() => servie)

/** Les lignes comme une modification les accepte : mêmes nombres et numéros, `abimes` sur chaque ligne. */
const aModifier = (corpsLignes, anciennes) => corpsLignes.map((x) => {
  const note = anciennes.find((a) => a.ligne_commande === x.ligne_commande)?.abimes?.note ?? ''
  return { ligne_commande: x.ligne_commande, quantite: x.quantite, numeros_serie: x.numeros_serie ?? [], abimes: x.abimes ? { ...x.abimes, note } : null }
})

const liste = (d) => d?.results ?? d ?? []
const lireFiche = (id) => stockApi.getReceptionFournisseur(id).then((r) => r.data)

/** Ce qu'un brouillon dit, pour comparer deux versions. */
export const contenu = (lignes, autres, bl) => JSON.stringify([signature(lignes), signatureAutres(autres), bl || ''])
const contenuServi = (f) => contenu(lignesDuBrouillon(f), f.autres, f.numero_bon)

/** Pas de réponse, ou une réponse qui demande seulement d'attendre : rien n'est refusé. */
export const passager = (err) => {
  const { status, data } = err?.response ?? {}
  return !status || [401, 408, 425, 429].includes(status) || status >= 500 || data?.code === 'idempotency_en_cours'
}
const refus = (detail) => Object.assign(new Error(detail), { response: { status: 409, data: { detail } }, relire: true })

/* Notre propre écriture, restée sans réponse : même auteur, et un contenu que cet appareil a envoyé. */
export const aNous = (f, local, moi) => f.statut === 'brouillon' && Boolean(moi) && f.created_by_username === moi
  && local.envois.includes(contenuServi(f))

export const relu = async (id, local, moi) => {
  const f = await lireFiche(id)
  return aNous(f, local, moi) ? f : null
}

/** Le brouillon ouvert de la commande que notre envoi sans réponse a créé, s'il y en a un. */
export async function retrouver(bc, local, moi) {
  const { data } = await stockApi.getReceptionsFournisseur({ bon_commande: bc.id })
  const ouvert = trierBrouillons(liste(data)).brouillon
  return ouvert ? relu(ouvert.id, local, moi) : null
}

/* Met la saisie gardée SUR la commande, tout de suite (jamais par la file). Avant de créer, on relit : jamais deux
   brouillons. Un brouillon se corrige sur place (même id, photos gardées) ; `modifiee_le_lu` : le serveur refuse (409)
   s'il a changé depuis la lecture. `noter` écrit sur l'appareil ce qui va partir, avant qu'il parte. */
export async function enregistrer({ bc, local, noter, envoyer, moi }) {
  const voulu = contenu(local.lignes, local.autres, local.bl)
  let note = local
  const partir = async (requete) => {
    const sig = JSON.stringify(requete)
    const cle = note.cles[sig] ?? makeOpId()
    note = noter({ cles: { ...note.cles, [sig]: cle }, envois: [...new Set([...note.envois, voulu])] })
    return (await envoyer({ gardable: false, titre: `Réception ${bc.reference}`, ...requete, cle })).donnees
  }
  const bl = local.bl ? { numero_bon: local.bl } : {}
  const autres = local.autres.length ? { autres: local.autres } : {}
  const { data } = await stockApi.getReceptionsFournisseur({ bon_commande: bc.id })
  const toutes = liste(data)
  if (toutes.some((r) => r.statut === 'confirme' && !local.confirmees.includes(r.id))) {
    throw refus("Une réception de cette commande a été validée depuis : rien n'a été enregistré.")
  }
  const corriger = async (servie, lu) => {
    const r = await partir({
      methode: 'patch', url: `${adresses.receptions}${servie.id}/`,
      corps: {
        lignes: aModifier(local.lignes, lignesDuBrouillon(servie)), note: servie.note ?? '', numero_bon: local.bl, autres: local.autres,
        ...(lu ? { modifiee_le_lu: lu } : {}),
      },
    })
    return fiche({ ...servie, numero_bon: local.bl, autres: local.autres, ...r, id: servie.id })
  }
  if (local.brouillon) {
    const servie = await lireFiche(local.brouillon)
    try {
      return await corriger(servie, local.lu)
    } catch (err) {
      if (err?.response?.status !== 409 || surLaSaisie(err.response.data)) throw err
      const neuve = await relu(local.brouillon, note, moi)
      if (!neuve) throw err
      return contenuServi(neuve) === voulu ? neuve : corriger(neuve, neuve.modifiee_le)
    }
  }
  const ouvert = trierBrouillons(toutes).brouillon
  if (ouvert) {
    const servie = await lireFiche(ouvert.id)
    if (contenuServi(servie) === voulu) return servie
    if (aNous(servie, note, moi)) return corriger(servie, servie.modifiee_le)
    throw refus(`Un brouillon de cette commande existe déjà (${servie.reference}) : rien n'a été enregistré.`)
  }
  return fiche(await partir({
    url: adresses.receptions,
    corps: { bon_commande: bc.id, date_reception: todayLocalIso(), ...bl, lignes: local.lignes, ...autres },
  }))
}

/* Un refus à la validation : quelqu'un a-t-il validé cette commande depuis notre lecture ? Qui, quand, et ses nombres. */
export async function dejaValidee({ commande, connues, lignes, moi }) {
  const toutes = await lireToutesLesPages((p) => stockApi.getReceptionsFournisseur({ bon_commande: commande, ...p }))
  const autre = toutes.filter((r) => r.statut === 'confirme' && !connues.includes(r.id))
    .sort((a, b) => String(b.modifiee_le ?? '').localeCompare(String(a.modifiee_le ?? '')))[0]
  if (!autre) return null
  const nombres = enMots((autre.lignes ?? []).map((x) => [lignes.find((l) => l.id === x.ligne_commande), x.quantite]).filter(([l]) => l))
  const qui = autre.recu_par_username
  const debut = qui && qui === moi ? 'Vous l’avez' : qui ? `${majuscule(qui)} l’a` : 'Elle a été'
  return `${debut} déjà validée${heure(autre.modifiee_le) ? ` à ${heure(autre.modifiee_le)}` : ''}${nombres ? ` : ${nombres}` : ''}. Vos nombres ne sont pas partis.`
}

/* Une réception gardée vient de partir : on la retrouve (confirmée, inconnue avant, mêmes lignes) pour dire ce qui est
   entré. Introuvable : rien n'est annoncé. */
export async function bilanEnvoi(commande, { corps, lignes, connues }) {
  const envoyees = corps?.receptions ?? []
  const memes = (servies) => JSON.stringify((servies ?? []).map((x) => [x.ligne_commande, x.quantite]).sort((a, b) => a[0] - b[0]))
    === JSON.stringify(envoyees.map((x) => [x.ligne, x.quantite]).sort((a, b) => a[0] - b[0]))
  const toutes = await lireToutesLesPages((p) => stockApi.getReceptionsFournisseur({ bon_commande: commande, ...p }))
  const trouvee = toutes.find((r) => r.statut === 'confirme' && !connues.includes(r.id) && memes(r.lignes))
  if (!trouvee) return null
  const trop = (await stockApi.getReceptionFournisseur(trouvee.id)).data.trop_recu ?? []
  const comptes = envoyees.map((e) => [lignes.find((l) => l.id === e.ligne), e.quantite]).filter(([l]) => l)
  return { recus: enMots(recusSelon(comptes, trop)), trop }
}
