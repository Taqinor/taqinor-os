import { genreArticle } from '../../dessin/genreArticle'
import { jour, libre, lieu, majuscule, pluriel, quantite, uniteDe } from '../../commun/mots'
import { parseSeries } from '../../../../pages/stock/numerosSerie'

/* Stock L5 — réception : les calculs sans écran. Tout part du bon de commande servi et de ce qui est tapé. */
const NOMS = { panneau: 'panneau', onduleur: 'onduleur', batterie: 'batterie', cable: 'câble', coffret: 'coffret', rail: 'rail', connecteur: 'connecteur', pompe: 'pompe', variateur: 'variateur', crochet: 'crochet', boite: 'article' }
const PLURIELS = { panneau: 'panneaux', rail: 'rails' }
const SUIVIS = ['onduleur', 'batterie', 'pompe', 'variateur']

export const nombre = (v) => Number(v) || 0
/* `quantite_restante` servie retire aussi ce qu'on n'attend plus (avoir, remboursement) ; sans elle, commandé moins reçu. */
export const resteDe = (l) => Math.max(nombre(l.quantite_restante ?? nombre(l.quantite) - nombre(l.quantite_recue)), 0)
export const genreDe = (l) => (l.article ? genreArticle(l.article) : 'boite')
export const suivi = (l) => SUIVIS.includes(genreDe(l))
export const nomLong = (l) => l.produit_nom || l.designation || 'Article sans nom'
export const nomCourt = (l) => l.article?.nom_court || nomLong(l)
export const nomGenre = (l) => NOMS[genreDe(l)]

/** « 70 panneaux, 1 onduleur » à partir de [ligne, nombre] ; un article compté en mètres : « 100 m de câble ». */
export function enMots(paires, liaison = ', ') {
  const totaux = new Map()
  for (const [l, n] of paires) {
    if (!(n > 0)) continue
    const cle = `${nomGenre(l)}|${uniteDe(l.article)}`
    totaux.set(cle, { mot: nomGenre(l), unite: uniteDe(l.article), n: (totaux.get(cle)?.n ?? 0) + n })
  }
  const morceaux = [...totaux.values()].map(({ mot, unite, n }) => {
    const combien = quantite(n, unite)
    return combien === quantite(n) ? `${combien} ${pluriel(n, mot, PLURIELS[mot])}` : `${combien} de ${mot}`
  })
  if (liaison === ', ' || morceaux.length < 2) return morceaux.join(', ')
  return `${morceaux.slice(0, -1).join(', ')} et ${morceaux.at(-1)}`
}

const VIDE = { bon: '', abime: 0, series: '', suite: 'garde', attente: 'a_decider', seriesAbimes: '', photos: [] }
export const saisieDe = (saisie, l) => ({ ...VIDE, ...saisie[l.id] })
export const SUITES = [['refuse', 'Repartis avec le camion'], ['garde', 'Gardés à part au dépôt']]
export const ATTENTES = [['remplacement', 'Un remplacement'], ['avoir', 'Un avoir'], ['remboursement', 'Un remboursement'], ['a_decider', 'À décider']]
/* Avoir et remboursement : le fournisseur ne renverra rien, la quantité n'est plus attendue (reception_abimes.json). */
const clos = (s) => (s.attente === 'avoir' || s.attente === 'remboursement' ? nombre(s.abime) : 0)
export const bons = (lignes, saisie) => lignes.map((l) => [l, nombre(saisieDe(saisie, l).bon)])
/** Ce qui entrera vraiment : le serveur ne prend jamais plus que le reste dû. */
export const entre = (lignes, saisie) => bons(lignes, saisie).map(([l, n]) => [l, Math.min(n, resteDe(l))])
/** Ce qui restera à recevoir de cette ligne une fois la saisie validée. */
export const resteApres = (l, s) => Math.max(resteDe(l) - nombre(s.bon) - clos(s), 0)
export const attendus = (lignes, saisie) => lignes.map((l) => [l, resteApres(l, saisieDe(saisie, l))])

/** Ce que le serveur dit avoir fait entrer : `trop_recu[].entre` pour les lignes en trop, le compte sinon. */
export function recusSelon(comptes, trop = []) {
  const libres = trop.filter((t) => t.attendu !== 0) // attendu 0 : « autre chose », sur aucune ligne
  return comptes.map(([l, n]) => {
    const i = libres.findIndex((t) => t.produit_id === l.produit && t.compte === n)
    return [l, i >= 0 ? libres.splice(i, 1)[0].entre : n]
  })
}

const FEMININS = ['pompe', 'batterie']
/** « 1 pompe abîmée » : au féminin seulement quand tout ce qui est compté l'est. */
export function motAbime(paires, n) {
  const comptees = paires.filter(([, x]) => x > 0)
  const feminin = comptees.length > 0 && comptees.every(([l]) => FEMININS.includes(genreDe(l)))
  return pluriel(n, feminin ? 'abîmée' : 'abîmé')
}
/** Ce qui ne sera plus « En route » : le bon état entré et les abîmés qu'on ne remplace pas. */
export const sortiDeRoute = (l, n, saisie) => Math.min(n + clos(saisieDe(saisie, l)), resteDe(l))
export const totalAbimes = (lignes, saisie) => lignes.reduce((t, l) => t + nombre(saisieDe(saisie, l).abime), 0)

/** Ce qui arrive : les nombres de la commande, sans toucher aux abîmés ni aux numéros déjà écrits. */
export const toutArrive = (lignes, saisie) => Object.fromEntries(lignes.map((l) => {
  const s = saisieDe(saisie, l)
  return [l.id, { ...s, bon: Math.max(resteDe(l) - nombre(s.abime), 0) }]
}))

/** « Abîmé + 1 » reprend une unité « en bon état » quand le total dépasserait la commande ; « − 1 » la rend. */
export function changerAbime(l, s, abime) {
  const bon = nombre(s.bon)
  const avant = nombre(s.abime)
  const reste = resteDe(l)
  let suite = s.bon
  if (abime > avant && bon + abime > reste && bon <= reste) suite = Math.max(reste - abime, 0)
  else if (abime < avant && s.bon !== '' && bon + avant === reste) suite = reste - abime
  return { ...s, abime, bon: suite }
}

const SORT = { remplacement: () => 'à remplacer', avoir: () => 'en avoir', remboursement: () => 'à rembourser', a_decider: (n, l) => motAbime([[l, n]], n) }

export function phraseLigne(l, s) {
  const bon = nombre(s.bon)
  const abime = nombre(s.abime)
  if (!bon && !abime) return null
  const reste = resteDe(l)
  if (bon > reste) return { ton: 'trop', texte: `${quantite(bon - reste)} en trop : ${bon - reste > 1 ? "ils n'entreront" : "il n'entrera"} pas en stock.` }
  const manque = reste - bon - abime
  const deja = nombre(l.quantite_recue)
  const plus = Math.max(nombre(l.quantite) - deja - reste, 0)
  const somme = deja + plus + bon + abime + Math.max(manque, 0)
  const morceaux = [
    deja ? `${quantite(deja)} déjà reçu` : null,
    plus ? `${quantite(plus)} plus ${pluriel(plus, 'attendu')}` : null,
    `${quantite(bon)} en bon état`,
    abime ? `${quantite(abime)} ${SORT[s.attente](abime, l)}` : null,
    manque > 0 ? `${quantite(manque)} encore ${pluriel(manque, 'attendu')}` : null,
  ].filter(Boolean)
  // Plus de cartons que commandé (des abîmés en trop) : on les a comptés, on ne les a pas commandés.
  const comptes = somme > nombre(l.quantite) || (!manque && abime && s.attente === 'a_decider')
  return { ton: 'ok', texte: `${morceaux.join(' + ')} = ${quantite(somme)} ${pluriel(somme, comptes ? 'compté' : 'commandé')}` }
}

/** Les lignes comptées : `quantite` = le bon état seulement, les abîmés à part (reception_abimes.json). */
export const lignesServeur = (lignes, saisie) => lignes.map((l) => [l, saisieDe(saisie, l)])
  .filter(([, s]) => nombre(s.bon) > 0 || nombre(s.abime) > 0).map(([l, s]) => {
    const series = parseSeries(s.series)
    const abimes = nombre(s.abime) > 0
      ? { quantite: nombre(s.abime), suite: s.suite, attente: s.attente, numeros_serie: parseSeries(s.seriesAbimes), note: '' } : null
    return { ligne_commande: l.id, quantite: nombre(s.bon), ...(series.length ? { numeros_serie: series } : {}), ...(abimes ? { abimes } : {}) }
  })

/** « Autre chose est arrivé » : ce qui n'est sur aucune ligne ; rien n'en entre en stock. */
export const autresServeur = (enPlus) => enPlus.filter((a) => nombre(a.quantite) > 0)
  .map((a) => ({ produit: a.produit, quantite: nombre(a.quantite), numeros_serie: parseSeries(a.series) }))
export const nomAutre = (a) => a?.article?.nom_court || a?.article?.nom || a?.nom || 'Autre article'
export const signatureAutres = (autres) => JSON.stringify((autres ?? [])
  .map((a) => [a.produit, nombre(a.quantite), a.numeros_serie ?? []]).sort((a, b) => a[0] - b[0]))

/** Les lignes d'un brouillon servi, avec ses abîmés rattachés à leur ligne de réception. */
export const lignesDuBrouillon = (brouillon) => (brouillon.lignes ?? []).map((x) => {
  const a = (brouillon.abimes ?? []).find((y) => y.ligne_reception === x.id)
  return { ...x, abimes: a ? { quantite: a.quantite, suite: a.suite, attente: a.attente, numeros_serie: a.numeros_serie ?? [], note: a.note ?? '' } : undefined }
})

export const signature = (lignes) => JSON.stringify(lignes.map((x) => [
  x.ligne_commande, nombre(x.quantite), x.numeros_serie ?? [], x.abimes ? [nombre(x.abimes.quantite), x.abimes.suite, x.abimes.attente, x.abimes.numeros_serie] : null,
]).sort((a, b) => a[0] - b[0]))

/** Les photos déjà au serveur pour les abîmés de cette ligne du brouillon. */
export const photosServies = (brouillon, l) => (brouillon?.abimes ?? [])
  .filter((a) => brouillon.lignes?.some((x) => x.id === a.ligne_reception && x.ligne_commande === l.id))
  .flatMap((a) => a.photos ?? [])

/** Reprend un brouillon gardé par le serveur. */
export function depuisBrouillon(lignes, brouillon) {
  if (!brouillon) return { saisie: {}, bl: '' }
  const servies = lignesDuBrouillon(brouillon)
  const saisie = {}
  for (const l of lignes) {
    const d = servies.find((x) => x.ligne_commande === l.id)
    if (!d) continue
    const a = d.abimes
    saisie[l.id] = {
      bon: d.quantite, series: (d.numeros_serie ?? []).join(', '), abime: a?.quantite ?? 0,
      ...(a ? { suite: a.suite, attente: a.attente, seriesAbimes: a.numeros_serie.join(', ') } : {}),
    }
  }
  return { saisie, bl: brouillon.numero_bon ?? '' }
}

/* Une réception confirmée après le brouillon : sa marchandise est peut-être déjà entrée, il ne se valide plus. */
export function trierBrouillons(receptions) {
  const derniere = Math.max(0, ...receptions.filter((r) => r.statut === 'confirme').map((r) => Date.parse(r.date_creation)))
  const perime = (r) => Date.parse(r.modifiee_le ?? r.date_creation) <= derniere
  const brouillons = receptions.filter((r) => r.statut === 'brouillon')
  return { brouillon: brouillons.find((r) => !perime(r)) ?? null, perimes: brouillons.filter(perime), autres: brouillons.filter((r) => !perime(r)).slice(1) }
}

/** « attendue aujourd'hui », « en retard de 4 jours », « attendue mercredi 30 ». */
export function echeance(bc, auj) {
  const iso = bc.date_confirmee_fournisseur || bc.date_livraison_prevue
  if (!iso) return { retard: false, texte: 'date à renseigner' }
  const n = Math.round((Date.parse(auj) - Date.parse(iso)) / 86400000)
  if (n > 0) return { retard: true, texte: `En retard de ${n} ${pluriel(n, 'jour')}` }
  return { retard: false, texte: `${majuscule('attendue')} ${jour(iso, { auj })}` }
}

/** Avant et après, pour la colonne « Ce que cela change ». */
export function effet(l, n, destination, route = n) {
  const p = l.article
  if (!p) return null
  const lieux = (p.stock_par_emplacement ?? []).map((e) => ({
    principal: e.is_principal, nom: lieu(e.emplacement_nom),
    quantite: nombre(e.quantite) + ((destination ? e.emplacement_id === destination : e.is_principal) ? n : 0),
  })).filter((e) => e.quantite > 0)
  // Jamais de négatif affiché : 0, et le manque dit à part.
  const paire = (cle, delta) => {
    if (p[cle] === null || p[cle] === undefined) return null
    const apres = libre(nombre(p[cle]) + delta)
    return [libre(nombre(p[cle])).disponible, apres.disponible, apres.manque]
  }
  return {
    rangs: [['En stock', paire('quantite_stock', n)], ['Disponible', paire('quantite_disponible', n)], ['En route', paire('quantite_en_route', -route)]].filter(([, v]) => v),
    principal: lieux.find((e) => e.principal),
    autres: lieux.filter((e) => !e.principal),
    rangement: p.rangement || null,
  }
}

const aRecevoir = (bc) => bc.statut === 'envoye' && (bc.lignes ?? []).some((l) => resteDe(l) > 0)
export const livraisonsAttendues = (liste) => (liste ?? []).filter(aRecevoir)
  .sort((a, b) => String(a.date_confirmee_fournisseur || a.date_livraison_prevue || '9')
    .localeCompare(String(b.date_confirmee_fournisseur || b.date_livraison_prevue || '9')))

/** `null` = la commande peut être réceptionnée. */
export function motifBloquant({ bc, lignes, droit }) {
  if (!bc) return 'attente'
  return (!droit && "Vous n'avez pas le droit de réceptionner. Prévenez le magasinier.")
    || (bc.statut === 'annule' && 'Cette commande est annulée.')
    || (bc.statut === 'brouillon' && "Cette commande n'est pas encore envoyée au fournisseur.")
    || (!lignes.length && 'Tout est déjà reçu sur cette commande.') || null
}

export function libelleValider({ encours, rienAValider, recu, lignes, saisie }) {
  if (encours) return 'Envoi…'
  if (rienAValider) return 'Écrivez ce qui est arrivé'
  // Au-delà de deux genres le bouton grandirait sans fin : on compte les articles.
  const dire = (paires) => {
    const mots = enMots(paires)
    return mots.split(', ').length > 2 ? `${paires.filter(([, n]) => n > 0).length} articles` : mots
  }
  if (recu.some(([, n]) => n > 0)) return `Valider : ${dire(recu)}`
  const abimes = lignes.map((l) => [l, nombre(saisieDe(saisie, l).abime)])
  if (!totalAbimes(lignes, saisie)) return 'Valider : rien en stock'
  return `Valider : ${dire(abimes)} ${motAbime(abimes, totalAbimes(lignes, saisie))}, rien en stock`
}

/** Un refus qui vise un numéro ou `autres` porte sur la saisie : ce n'est pas un conflit de brouillon. */
export const surLaSaisie = (data) => data?.numero != null || Boolean(data?.autres)
