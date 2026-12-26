import { toNumber } from '../../../../lib/format'
import { lectures } from '../../commun/api'
import { genreArticle } from '../../dessin/genreArticle'
import { garder, relu } from '../../commun/memoire'
import { quantite, uniteDe } from '../../commun/mots'

/* Stock L5 — ce que « Charger » et « Rendre » lisent, et les mots qu'ils partagent. */
const ORDRE = ['panneau', 'rail', 'crochet', 'onduleur', 'batterie', 'variateur', 'coffret', 'cable', 'connecteur', 'pompe']
const MOTS = { panneau: ['panneau', 'panneaux'], rail: ['rail', 'rails'], crochet: ['crochet', 'crochets'], onduleur: ['onduleur', 'onduleurs'], batterie: ['batterie', 'batteries'], variateur: ['variateur', 'variateurs'], coffret: ['coffret', 'coffrets'], cable: ['câble', 'câbles'], connecteur: ['connecteur', 'connecteurs'], pompe: ['pompe', 'pompes'] }
const A_SERIE = ['onduleur', 'batterie', 'variateur']

export const nombre = (v) => toNumber(v) ?? 0
export const aSerie = (article) => A_SERIE.includes(genreArticle(article))
export const motArticle = (article, n = 1) => MOTS[genreArticle(article)]?.[n >= 2 && article.unite !== 'm' ? 1 : 0] ?? article.court
const rang = (article) => { const i = ORDRE.indexOf(genreArticle(article)); return i < 0 ? ORDRE.length : i }
export const trier = (lignes) => [...lignes].sort((a, b) => rang(a) - rang(b))
/** « 6 rails » ; au mètre : « 40 m de câble ». */
export const enMots = (article, n) => (article.unite === 'm'
  ? `${quantite(n, 'm')} de ${motArticle(article)}`
  : `${quantite(n)} ${motArticle(article, n)}`)
export const liste = (mots) => (mots.length > 1 ? `${mots.slice(0, -1).join(', ')} et ${mots[mots.length - 1]}` : mots[0] ?? '')

/** Une fiche réduite à ce que ces écrans montrent : jamais un prix (elle se garde sur le téléphone). */
export function article(p) {
  const depot = (p.stock_par_emplacement ?? []).find((e) => e.is_principal)
  return {
    id: p.id, nom: p.nom, court: p.nom_court ?? p.nom, unite: uniteDe(p), rangement: p.rangement ?? null, image_url: p.image_url ?? null,
    categorie: p.categorie ? { nom: p.categorie.nom, type_equipement: p.categorie.type_equipement } : null,
    depot: depot ? nombre(depot.quantite) : null,
  }
}

/** Une ligne de `gestes/a-charger/` : ce qui reste à charger, tel que le serveur le dit. */
const aCharger = (l) => ({
  id: l.produit_id, nom: l.nom, court: l.nom_court ?? l.nom, unite: uniteDe(l), rangement: l.rangement ?? null,
  quantite: nombre(l.quantite), depot: toNumber(l.au_depot), resteApres: toNumber(l.reste_au_depot_apres), manque: nombre(l.manque),
  pret: Boolean(l.pret), promis: l.numeros_serie ?? [],
})

export async function lireChargement(installation) {
  const jour = lectures.aujourdhui()
  let lus
  try {
    lus = await Promise.all([jour, lectures.aCharger(installation), lectures.lieux()])
  } catch (err) {
    // Sans le droit de charger, la liste est refusée : c'est le droit qui se dit, pas ce chantier-ci.
    const auj = err?.response?.status === 403 ? await jour.catch(() => null) : null
    if (!auj?.droits || auj.droits.charger === true) throw err
    lus = [auj, {}, []]
  }
  const [auj, liste, lieux] = lus
  const lignes = liste.lignes ?? []
  return {
    auj, lieux, installation: liste.installation, equipe: liste.equipe ?? null, camionnette: liste.camionnette ?? null,
    raison: liste.camionnette_raison ?? null,
    lignes: lignes.map(aCharger).filter((l) => l.quantite > 0), prevus: lignes.length,
  }
}
export async function lireReserve() {
  const [auj, lieux] = await Promise.all([lectures.aujourdhui(), lectures.lieux()])
  return { auj, lieux, installation: null, equipe: null, camionnette: null, lignes: [], prevus: 0 }
}
/** Le chantier à rendre : le bilan chargé / posé / à rendre. */
export async function lireRetour(installation) {
  const [auj, bilan, lieux] = await Promise.all([lectures.aujourdhui(), lectures.bilan(installation), lectures.lieux()])
  const lignes = bilan.lignes ?? []
  const vus = await Promise.all(lignes.map((l) => // Une fiche illisible ne bloque pas le retour : la ligne du bilan suffit, sans image ni rangement.
    lectures.produit(l.produit_id).then(article).catch(() => article({ id: l.produit_id, nom: l.nom, unite_stock: l.unite }))))
  return {
    auj, lieux, installation: bilan.installation, poseDite: bilan.pose_dite !== false,
    lignes: trier(vus.map((a, k) => ({
      ...a, unite: uniteDe(lignes[k]) || a.unite, charge: nombre(lignes[k].charge), pose: nombre(lignes[k].pose), aRendre: nombre(lignes[k].a_rendre), emplacement: lignes[k].emplacement,
    }))),
  }
}

/* Ce que le téléphone garde si on ferme : les quantités corrigées à la main, les numéros lus et les articles
   ajoutés, par compte et par chantier (ou camionnette). « Prêt » est la marque partagée du serveur. */
export const VIDE = { qtes: {}, series: {}, sans: {}, ajoutes: [] }
export function lireBrouillon(cle) {
  return { ...VIDE, ...relu(cle, {}) }
}
export function garderBrouillon(cle, brouillon) {
  garder(cle, Object.values(brouillon).some((v) => Object.keys(v).length) ? brouillon : null)
}
