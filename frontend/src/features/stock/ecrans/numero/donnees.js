import api from '../../../../api/axios'
import { lectures } from '../../commun/api'
import { jour, lieu, majuscule } from '../../commun/mots'

/* Stock L5 — la vie d'un numéro de série, lue sur les routes existantes (la frise du serveur n'est pas écrite) :
   traçabilité (réception), parc installé (pose, garantie), registre des numéros en entrepôt, réclamations,
   bilan d'un chantier. Une route qui ne répond pas laisse sa zone absente, jamais un zéro. */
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

/* Une ligne par couple (article, numéro) : l'appareil installé l'emporte sur le registre d'entrepôt. */
export function fusionner(parc, registre) {
  const unites = new Map()
  const prendre = (produit, serie, champ, valeur) => {
    if (!serie) return
    const c = { produit, serie }
    const u = unites.get(cleDe(c)) ?? c
    unites.set(cleDe(c), { ...u, [champ]: valeur, nom: u.nom ?? valeur.produit_nom })
  }
  for (const e of parc ?? []) if (!e.mis_au_rebut) prendre(e.produit, e.numero_serie, 'appareil', e)
  for (const r of registre ?? []) prendre(r.produit, r.numero_serie, 'registre', r)
  return [...unites.values()].sort((a, b) => String(a.serie).localeCompare(String(b.serie)))
}

export function etatDe(u) {
  if (u.appareil) return 'pose'
  return { en_stock: 'libre', reserve: 'promis', sorti: 'sorti', retourne: 'retourne' }[u.registre?.statut] ?? 'inconnu'
}

/** Les numéros qui contiennent la saisie. Tout en panne : erreur ; une partie en panne : on le sait. */
export async function chercherNumero(n) {
  const [parc, registre] = await Promise.allSettled([lire(PARC, { search: n }), lire(REGISTRE, { numero_serie: n })])
  if (parc.status === 'rejected' && registre.status === 'rejected') throw parc.reason
  const contient = (u) => String(u.serie).toLowerCase().includes(n.toLowerCase())
  const trouves = fusionner(lignes(parc.value), lignes(registre.value)).filter(contient)
  const exacts = trouves.filter((u) => meme(u.serie, n))
  return { exacts, trouves, partiel: parc.status === 'rejected' || registre.status === 'rejected' }
}

const lireBilan = (id) => ou(lectures.bilan(id))

/** Tout ce que les routes savent d'un appareil et de son article. */
export async function lireFiche(choisi) {
  const [produit, chaine, registre, parc] = await Promise.all([
    ou(lectures.produit(choisi.produit)),
    ou(lire('/stock/produits/tracabilite/', { serie: choisi.serie })),
    ou(lire(REGISTRE, { produit: choisi.produit })),
    ou(lire(PARC, { produit: choisi.produit })),
  ])
  const unites = fusionner(lignes(parc), lignes(registre))
  const unite = unites.find((u) => cleDe(u) === cleDe(choisi)) ?? choisi
  const appareil = unite.appareil ?? null
  const chantierId = appareil?.installation ?? unite.registre?.installation ?? null
  const aLire = [...new Set([chantierId, ...unites.filter((u) => etatDe(u) === 'promis').map((u) => u.registre.installation)].filter(Boolean))]
  const reception = chaine?.amont?.find((a) => a.produit_id == null || a.produit_id === choisi.produit) ?? null
  const [bilans, reclamations, duChantier, commandes] = await Promise.all([
    Promise.all(aLire.map(lireBilan)),
    appareil ? ou(lire(RECLAMATIONS, { equipement: appareil.id })) : null,
    appareil?.installation ? ou(lire(PARC, { installation: appareil.installation })) : null,
    reception?.reception_reference ? ou(lire('/stock/receptions-fournisseur/', { search: reception.reception_reference })) : null,
  ])
  const chantiers = Object.fromEntries(aLire.map((id, i) => [id, bilans[i]?.installation ?? null]))
  const releves = lignes(duChantier)?.filter((e) => !e.mis_au_rebut && e.numero_serie) ?? null
  return {
    produit, unite, unites, chantiers, chantierId, reception,
    complet: complet(registre) && complet(parc),
    commande: lignes(commandes)?.find((r) => r.reference === reception?.reception_reference)?.bon_commande ?? null,
    // Une réclamation porte sur un appareil du parc : sans appareil (parc lu), il n'y en a aucune.
    reclamations: !appareil && parc ? [] : lignes(reclamations),
    releves: releves && complet(duChantier) ? await releveDuChantier(releves, bilans[aLire.indexOf(appareil.installation)]) : null,
  }
}

/* « 6 sur 8 » : les numéros relevés au chantier, sur la quantité que le bilan dit posée. */
async function releveDuChantier(releves, bilan) {
  const parArticle = new Map()
  for (const e of releves) parArticle.set(e.produit, [...(parArticle.get(e.produit) ?? []), e])
  return Promise.all([...parArticle].map(async ([id, appareils]) => {
    const pose = bilan?.pose_dite ? bilan.lignes?.find((l) => l.produit_id === id)?.pose : null
    const produit = await ou(lectures.produit(id))
    return { produit: produit ?? { id, nom: appareils[0].produit_nom }, releves: appareils.length, sur: pose >= appareils.length ? pose : null }
  }))
}

export const nomChantier = (fiche, u) => fiche.chantiers[u.appareil?.installation ?? u.registre?.installation]?.nom
  ?? u.appareil?.client_nom ?? null

/** « Dépôt, allée B » : le lieu du registre, puis son casier quand il est servi. */
export function place(fiche, u) {
  const nom = fiche.produit?.stock_par_emplacement?.find((e) => e.emplacement_id === u.registre?.emplacement)?.emplacement_nom
  return [lieu(nom), u.registre?.bin_code].filter(Boolean).join(', ')
}

export const dateLongue = (iso) => {
  if (!iso) return null
  const texte = jour(iso, { relatif: false, auj: '1970-01-01' })
  return texte.replace(/ \d{4}$/, '')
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
  const etat = etatDe(u)
  const chantier = nomChantier(fiche, u)
  const ville = fiche.chantiers[fiche.chantierId]?.ville
  const depuis = u.appareil?.date_pose ? `depuis le ${dateLongue(u.appareil.date_pose)}` : null
  const lieuPose = [chantier, ville].filter(Boolean).join(', ')
  if (etat === 'pose') return { etat, mot: 'Posé', detail: [lieuPose, depuis].filter(Boolean).join(' · '), court: lieuPose ? `posé à ${lieuPose}` : 'posé' }
  if (etat === 'libre') return { etat, mot: 'En stock, libre', detail: place(fiche, u), court: 'en stock, libre' }
  if (etat === 'promis') {
    const pose = fiche.chantiers[fiche.chantierId]?.date_pose
    return { etat, mot: 'Promis', detail: [chantier && `à ${chantier}`, pose && jour(pose, { relatif: false })].filter(Boolean).join(' · '), court: chantier ? `promis à ${chantier}` : 'promis' }
  }
  const mot = { sorti: 'Sorti', retourne: 'Retourné au fournisseur' }[etat] ?? majuscule(u.registre?.statut_display) ?? 'État à renseigner'
  return { etat, mot, detail: chantier ?? '', court: mot.toLowerCase() }
}
