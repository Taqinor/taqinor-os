import api from '../../../../api/axios'
import { lectures } from '../../commun/api'
import { lieu, majuscule, nomCourt } from '../../commun/mots'
import { dateComplete, dateDite } from './dates'
import { phraseFrise } from './frise'

/* Stock L5 — la vie d'un numéro de série : la frise du serveur (`series/frise/`) pour les étapes, le parc installé
   (pose, garantie), le registre des numéros en entrepôt, les réclamations, le bilan d'un chantier.
   Une route qui ne répond pas laisse sa zone absente, jamais un zéro. */
const muet = { suppressErrorToast: true }
const lire = (url, params) => api.get(url, { params, ...muet }).then((r) => r.data)
const ou = (promesse) => promesse.catch(() => null)
const lignes = (d) => d?.results ?? d ?? null
const complet = (d) => Boolean(d) && (d.count ?? lignes(d).length) <= lignes(d).length
const meme = (a, b) => String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase()
export const cleDe = (c) => `${c.produit}|${String(c.serie).toLowerCase()}`

export const PARC = '/sav/equipements/'
export const REGISTRE = '/installations/series-entrepot/'
export const RECLAMATIONS = '/sav/warranty-claims/'
const lireParc = (params) => lire(PARC, { ...params, rebut: 'tous', page_size: 200 })
const lireRegistre = (params) => lire(REGISTRE, { ...params, page_size: 200 })
const lu = (promesse) => promesse.then(
  (d) => ({ d, etat: 'lu' }),
  (e) => ({ d: null, etat: e?.response?.status === 403 ? 'refuse' : 'panne' }),
)

/* Le parc sans le droit de le voir : la réponse est connue, la route n'est pas appelée. */
const parcSi = (voit, params) => (voit ? lu(lireParc(params)) : Promise.resolve({ d: null, etat: 'refuse' }))

/* Une ligne par couple (article, numéro) : l'appareil installé l'emporte sur le registre d'entrepôt. */
export function fusionner(parc, registre) {
  const unites = new Map()
  const prendre = (produit, serie, champ, valeur) => {
    if (!serie) return
    const c = { produit, serie }
    const u = unites.get(cleDe(c)) ?? c
    unites.set(cleDe(c), { ...u, [champ]: valeur, nom: u.nom ?? valeur.produit_nom })
  }
  for (const e of parc ?? []) prendre(e.produit, e.numero_serie, 'appareil', e)
  for (const r of registre ?? []) prendre(r.produit, r.numero_serie, 'registre', r)
  return [...unites.values()].sort((a, b) => String(a.serie).localeCompare(String(b.serie)))
}

/* Le statut réel de l'appareil passe avant « Posé ». Sorti du stock sans lire le parc : on ne sait pas. */
export function etatDe(u, parc = 'lu') {
  const a = u.appareil
  if (a) {
    if (a.mis_au_rebut) return 'rebut'
    return { remplace: 'remplace', hors_service: 'hors' }[a.statut] ?? 'pose'
  }
  const s = u.registre?.statut
  if (s === 'sorti' && parc !== 'lu') return 'douteux'
  return { en_stock: 'libre', reserve: 'promis', sorti: 'sorti', retourne: 'retourne' }[s] ?? 'inconnu'
}
export const MOTS_ETAT = { rebut: 'Au rebut', remplace: 'Remplacé', hors: 'Hors service', sorti: 'Sorti', retourne: 'Retourné au fournisseur', douteux: 'Posé ou sorti' }
export const pourquoiParc = (etat) => (etat === 'refuse' ? 'Votre compte ne voit pas le parc installé.' : 'Le parc installé ne répond pas.')

/** Les numéros qui contiennent la saisie. Tout en panne : erreur ; une partie en panne : on le sait. */
export async function chercherNumero(n, voitParc = true) {
  const [parc, registre, frise] = await Promise.all([
    parcSi(voitParc, { search: n }), lu(lireRegistre({ numero_serie: n })), ou(lectures.frise({ numero: n })),
  ])
  const contient = (u) => String(u.serie).toLowerCase().includes(n.toLowerCase())
  const connus = fusionner(lignes(parc.d), lignes(registre.d)).filter(contient)
  // Un numéro que seule la frise connaît n'est pas « hors registre ».
  const vus = new Set(connus.map(cleDe))
  const servis = (frise?.appareils ?? []).map((a) => ({ produit: a.produit_id, serie: a.numero_serie, nom: a.nom })).filter((u) => !vus.has(cleDe(u)))
  const trouves = [...connus, ...servis]
  if (parc.etat !== 'lu' && registre.etat !== 'lu' && !trouves.length) throw new Error('numero')
  const coupe = [parc, registre].some((r) => r.d && !complet(r.d))
  // Seul le registre filtre sur le numéro seul : son compte est un plancher sûr.
  return { exacts: trouves.filter((u) => meme(u.serie, n)), trouves, coupe, auMoins: Math.max(trouves.length, registre.d?.count ?? 0), parc: parc.etat }
}

const lireBilan = (id) => ou(lectures.bilan(id))

/** Tout ce que les routes savent d'un appareil et de son article. */
export async function lireFiche(choisi, voitParc = true) {
  const [produit, registre, parc, servie] = await Promise.all([
    ou(lectures.produit(choisi.produit)),
    ou(lireRegistre({ produit: choisi.produit })),
    parcSi(voitParc, { produit: choisi.produit }),
    ou(lectures.frise({ numero: choisi.serie, produit: choisi.produit })),
  ])
  const frise = meme(servie?.appareil?.numero_serie, choisi.serie) ? servie.appareil : null
  // La frise dit déjà d'où vient l'appareil ; la traçabilité (404 sans réception) ne sert que sans elle.
  const chaine = frise ? null : await ou(lire('/stock/produits/tracabilite/', { serie: choisi.serie }))
  const unites = fusionner(lignes(parc.d), lignes(registre))
  const unite = unites.find((u) => cleDe(u) === cleDe(choisi)) ?? choisi
  const appareil = unite.appareil ?? null
  const chantierId = appareil?.installation ?? unite.registre?.installation ?? null
  const aLire = [...new Set([chantierId, ...unites.filter((u) => etatDe(u) === 'promis').map((u) => u.registre.installation)].filter(Boolean))]
  const reception = chaine?.amont?.find((a) => a.produit_id == null || a.produit_id === choisi.produit) ?? null
  const reference = frise?.frise.find((e) => e.etape === 'recu')?.reception?.reference ?? reception?.reception_reference
  const [bilans, reclamations, duChantier, receptions] = await Promise.all([
    Promise.all(aLire.map(lireBilan)),
    appareil ? ou(lire(RECLAMATIONS, { equipement: appareil.id })) : null,
    appareil?.installation && voitParc ? ou(lireParc({ installation: appareil.installation })) : null,
    reference ? ou(lire('/stock/receptions-fournisseur/', { search: reference })) : null,
  ])
  const chantiers = Object.fromEntries(aLire.map((id, i) => [id, bilans[i]?.installation ?? null]))
  const releves = lignes(duChantier)
  const recu = lignes(receptions)?.find((r) => r.reference === reference)
  // « Aucune réclamation » n'est dit que si on le sait : parc lu, et pas un appareil sorti qu'on ne voit pas.
  const sansAppareil = parc.etat === 'lu' && unite.registre?.statut !== 'sorti' ? [] : null
  return {
    produit, unite, unites, chantiers, chantierId, reception, frise, parc: parc.etat,
    complet: complet(registre) && complet(parc.d),
    posesSurs: parc.etat === 'lu' && !unites.some((u) => !u.appareil && u.registre?.statut === 'sorti'),
    commande: recu?.bon_commande ?? null,
    recuPar: recu?.recu_par_username || null,
    reclamations: appareil ? lignes(reclamations) : sansAppareil,
    releves: releves && complet(duChantier) ? await releveDuChantier(releves, bilans[aLire.indexOf(appareil.installation)]) : null,
  }
}

/* « 6 sur 9 » : la quantité vient du bilan ; un appareil remplacé ou au rebut garde sa ligne mais ne compte pas. */
const enPlace = (e) => Boolean(e.numero_serie) && !e.mis_au_rebut && e.statut !== 'remplace'
async function releveDuChantier(releves, bilan) {
  const parArticle = new Map()
  for (const e of releves) parArticle.set(e.produit, [...(parArticle.get(e.produit) ?? []), e])
  return Promise.all([...parArticle].map(async ([id, appareils]) => {
    const pose = bilan?.pose_dite ? bilan.lignes?.find((l) => l.produit_id === id)?.pose : null
    const comptes = appareils.filter(enPlace)
    // Rien de posé, ou un remplaçant déjà relevé à côté de l'appareil retiré : le total attendu n'est pas sûr, on ne le dit pas.
    const retires = appareils.length - comptes.length
    const sur = pose > 0 && pose >= comptes.length && !(comptes.length && retires && pose > comptes.length && pose <= appareils.length)
    const produit = await ou(lectures.produit(id))
    return { produit: produit ?? { id, nom: appareils[0].produit_nom }, series: comptes.map((e) => e.numero_serie), releves: comptes.length, sur: sur ? pose : null }
  }))
}

export const nomChantier = (fiche, u) => fiche.chantiers[u.appareil?.installation ?? u.registre?.installation]?.nom
  ?? u.registre?.installation_nom ?? u.appareil?.client_nom ?? null

/** « Dépôt, allée B » : le lieu du registre, puis son casier quand il est servi. */
export const place = (u) => [lieu(u.registre?.emplacement_nom), u.registre?.bin_code].filter(Boolean).join(', ')

export { dateComplete, dateDite }

const MOTS_GARANTIE = { sous_garantie: 'Sous garantie', expire_bientot: 'Expire bientôt', hors_garantie: 'Garantie terminée' }
/** La garantie servie par l'appareil : `{ mot, fin }`, ou null s'il n'en dit rien (on lit alors l'article). */
export function garantieAppareil(appareil) {
  const fin = dateComplete(appareil?.date_fin_garantie_effective)
  const mot = MOTS_GARANTIE[appareil?.garantie_etat]
  return fin || mot ? { mot: mot ?? 'Garantie', fin: fin ? `jusqu’au ${fin}` : null } : null
}

export function dureeGarantie(produit) {
  const mois = Number(produit?.garantie_mois)
  if (!mois) return null
  if (mois % 12) return `${mois} mois`
  return `${mois / 12} ${mois >= 24 ? 'ans' : 'an'}`
}

/* Les mots de l'état : le grand mot de la carte, puis la ligne qui le précise. */
export function phraseEtat(fiche) {
  const u = fiche.unite
  // Sans appareil au parc, l'état servi fait foi (« chargé » n'existe que là).
  const servi = !u.appareil && fiche.frise ? phraseFrise(fiche.frise) : null
  if (servi) return servi.etat === 'libre' ? { ...servi, detail: place(u) || servi.detail } : servi
  const etat = etatDe(u, fiche.parc)
  const chantier = nomChantier(fiche, u)
  const ville = fiche.chantiers[fiche.chantierId]?.ville
  const depuis = u.appareil?.date_pose ? `depuis le ${dateDite(u.appareil.date_pose)}` : null
  const lieuPose = [chantier, ville].filter(Boolean).join(', ')
  if (etat === 'pose') return { etat, mot: 'Posé', detail: [lieuPose, depuis].filter(Boolean).join(' · '), court: lieuPose ? `posé à ${lieuPose}` : 'posé' }
  if (etat === 'libre') return { etat, mot: 'En stock, libre', detail: place(u), court: 'en stock, libre' }
  if (etat === 'promis') {
    const pose = fiche.chantiers[fiche.chantierId]?.date_pose
    return { etat, mot: 'Promis', detail: [chantier && `à ${chantier}`, dateDite(pose)].filter(Boolean).join(' · '), court: chantier ? `promis à ${chantier}` : 'promis' }
  }
  const mot = MOTS_ETAT[etat] ?? majuscule(u.registre?.statut_display) ?? 'État à renseigner'
  return { etat, mot, detail: etat === 'douteux' ? pourquoiParc(fiche.parc) : lieuPose, court: mot.toLowerCase() }
}

export const nomArticle = (fiche) => nomCourt(fiche.produit) || fiche.unite.nom
