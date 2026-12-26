import { genreArticle } from '../../dessin/genreArticle'
import { jour, libre, lieu, majuscule, pluriel, quantite, uniteDe } from '../../commun/mots'
import { parseSeries } from '../../../../pages/stock/numerosSerie'

/* Stock L5 — réception : les calculs sans écran. Tout part du bon de commande servi et de ce qui est tapé. */
const NOMS = { panneau: 'panneau', onduleur: 'onduleur', batterie: 'batterie', cable: 'câble', coffret: 'coffret', rail: 'rail', connecteur: 'connecteur', pompe: 'pompe', variateur: 'variateur', crochet: 'crochet', boite: 'article' }
const PLURIELS = { panneau: 'panneaux', rail: 'rails' }
const SUIVIS = ['onduleur', 'batterie', 'pompe', 'variateur']

export const nombre = (v) => Number(v) || 0
export const resteDe = (l) => Math.max(nombre(l.quantite) - nombre(l.quantite_recue), 0)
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

export const saisieDe = (saisie, l) => saisie[l.id] ?? { bon: '', abime: 0, series: '' }
export const bons = (lignes, saisie) => lignes.map((l) => [l, nombre(saisieDe(saisie, l).bon)])
/** Ce qui entrera vraiment : le serveur ne prend jamais plus que le reste dû. */
export const entre = (lignes, saisie) => bons(lignes, saisie).map(([l, n]) => [l, Math.min(n, resteDe(l))])
export const attendus = (lignes, saisie) => entre(lignes, saisie).map(([l, n]) => [l, resteDe(l) - n])
export const totalAbimes = (lignes, saisie) => lignes.reduce((t, l) => t + nombre(saisieDe(saisie, l).abime), 0)

/** Ce qui arrive : les nombres de la commande, sans toucher aux abîmés ni aux numéros déjà écrits. */
export const toutArrive = (lignes, saisie) => Object.fromEntries(lignes.map((l) => {
  const s = saisieDe(saisie, l)
  return [l.id, { ...s, bon: Math.max(resteDe(l) - nombre(s.abime), 0) }]
}))

/** « Abîmé + 1 » reprend une unité « en bon état » quand le total dépasserait la commande. */
export function changerAbime(l, s, abime) {
  const bon = nombre(s.bon)
  const reste = resteDe(l)
  const depasse = abime > nombre(s.abime) && bon + abime > reste && bon <= reste
  return { ...s, abime, bon: depasse ? Math.max(reste - abime, 0) : s.bon }
}

export function phraseLigne(l, s) {
  const bon = nombre(s.bon)
  const abime = nombre(s.abime)
  if (!bon && !abime) return null
  const reste = resteDe(l)
  if (bon > reste) return { ton: 'trop', texte: `${quantite(bon - reste)} en trop : ${bon - reste > 1 ? "ils n'entreront" : "il n'entrera"} pas en stock.` }
  const manque = reste - bon - abime
  const deja = nombre(l.quantite_recue)
  const morceaux = [
    deja ? `${quantite(deja)} déjà reçu` : null,
    `${quantite(bon)} en bon état`,
    abime ? `${quantite(abime)} ${pluriel(abime, 'abîmé')}` : null,
    manque > 0 ? `${quantite(manque)} encore ${pluriel(manque, 'attendu')}` : null,
  ].filter(Boolean)
  const fin = !manque && abime ? 'comptés' : pluriel(nombre(l.quantite), 'commandé')
  return { ton: 'ok', texte: `${morceaux.join(' + ')} = ${quantite(Math.max(nombre(l.quantite), deja + bon + abime))} ${fin}` }
}

/* La note de la réception porte ce que le serveur ne range pas encore ailleurs (bon du livreur, abîmés). */
export function composerNote(lignes, saisie, bl) {
  const abimes = lignes.filter((l) => nombre(saisieDe(saisie, l).abime) > 0)
    .map((l) => `${saisieDe(saisie, l).abime} × ${l.produit_sku || nomLong(l)}`)
  return [
    bl.trim() ? `Bon de livraison : ${bl.trim()}.` : null,
    abimes.length ? `Abîmés, pas entrés en stock : ${abimes.join(' ; ')}.` : null,
  ].filter(Boolean).join('\n')
}

export const lignesServeur = (lignes, saisie) => lignes.filter((l) => nombre(saisieDe(saisie, l).bon) > 0).map((l) => {
  const series = parseSeries(saisieDe(saisie, l).series)
  return { ligne_commande: l.id, quantite: nombre(saisieDe(saisie, l).bon), ...(series.length ? { numeros_serie: series } : {}) }
})

export const signature = (lignes) => JSON.stringify(lignes.map((x) => [x.ligne_commande, x.quantite, x.numeros_serie ?? []]).sort((a, b) => a[0] - b[0]))

/** Reprend un brouillon gardé par le serveur. */
export function depuisBrouillon(lignes, brouillon) {
  if (!brouillon) return { saisie: {}, bl: '' }
  const note = brouillon.note || ''
  const saisie = {}
  for (const l of lignes) {
    const d = (brouillon.lignes ?? []).find((x) => x.ligne_commande === l.id)
    const ab = note.split('Abîmés, pas entrés en stock : ')[1]?.replace(/\.\s*$/, '').split(' ; ')
      .map((t) => t.split(' × ')).find(([, sku]) => sku === (l.produit_sku || nomLong(l)))
    if (d || ab) saisie[l.id] = { bon: d ? d.quantite : '', abime: ab ? Number(ab[0]) : 0, series: (d?.numeros_serie ?? []).join(', ') }
  }
  return { saisie, bl: /Bon de livraison : (.*)\.(\n|$)/.exec(note)?.[1] ?? '' }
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
export function effet(l, n, destination) {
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
    rangs: [['En stock', paire('quantite_stock', n)], ['Disponible', paire('quantite_disponible', n)], ['En route', paire('quantite_en_route', -n)]].filter(([, v]) => v),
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

export function libelleValider({ encours, rienAValider, recu }) {
  if (encours) return 'Envoi…'
  return rienAValider ? 'Écrivez ce qui est arrivé' : `Valider : ${enMots(recu)}`
}
