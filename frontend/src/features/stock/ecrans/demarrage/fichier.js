/* Démarrage guidé — lecture du tableur choisi (CSV ou XLSX) sur l'appareil, mêmes règles que le serveur
   (apps/dataimport/parsing.py et services.py) : les lignes qui bloquent sont montrées et corrigées AVANT l'écriture. */
import lireXlsx from './xlsx'

export const CHAMPS = { nom: 'nom', sku: 'référence', marque: 'marque', quantite_stock: 'quantité', prix_achat: "prix d'achat", prix_vente: 'prix de vente', description: 'description' }
const PRIX = ['prix_vente', 'prix_achat']

/* Comme au serveur : seule une ligne STRICTEMENT vide est sautée ; « ;; » compte (les numéros en dépendent). */
function decouper(texte, sep) {
  const lignes = []
  let ligne = []
  let cellule = ''
  let guillemets = false
  let ecrite = false
  const finir = () => {
    if (ecrite) lignes.push([...ligne, cellule])
    ligne = []; cellule = ''; ecrite = false
  }
  for (let i = 0; i < texte.length; i += 1) {
    const c = texte[i]
    if (guillemets) {
      if (c !== '"') cellule += c
      else if (texte[i + 1] === '"') { cellule += '"'; i += 1 } else guillemets = false
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texte[i + 1] === '\n') i += 1
      finir()
    } else {
      ecrite = true
      if (c === '"' && !cellule) guillemets = true
      else if (c === sep) { ligne.push(cellule); cellule = '' } else cellule += c
    }
  }
  finir()
  return lignes
}

const compter = (texte, c) => texte.slice(0, 2000).split(c).length - 1
const separateur = (texte) => (compter(texte, ';') > compter(texte, ',') ? ';' : ',')

function lireCsv(octets) {
  let texte
  try { texte = new TextDecoder('utf-8', { fatal: true }).decode(octets) } catch { texte = new TextDecoder('latin1').decode(octets) }
  texte = texte.replace(/^\ufeff+/, '')
  return decouper(texte, separateur(texte))
}

/** Fichier choisi → `{ entetes, lignes }`, une entrée par ligne que le serveur numérote. */
export async function lireTableur(fichier) {
  const octets = new Uint8Array(await fichier.arrayBuffer())
  const [entetes = [], ...lignes] = /\.xlsx$/i.test(fichier.name) ? await lireXlsx(octets) : lireCsv(octets)
  return { entetes, lignes }
}

/** champ du serveur → indice de colonne, d'après la correspondance rendue par l'aperçu. */
export function colonnesDe(entetes, mapping) {
  const indices = {}
  Object.entries(mapping || {}).forEach(([entete, champ]) => {
    const i = entetes.findIndex((e) => e.trim() === entete.trim())
    if (i >= 0) indices[champ] = i
  })
  return indices
}

const serre = (t) => String(t).replace(/[\s\u00a0\u202f]/g, '')
export const quantiteValide = (t) => !serre(t) || /^\d+([.,]0*)?$/.test(serre(t))
const prixValide = (t) => !serre(t) || (/^(\d+([.,]\d{0,2})?|[.,]\d{1,2})$/.test(serre(t)) && Number(serre(t).replace(',', '.')) < 1e8)

/** « 900 m » → { valeur: '900', unite: 'm' } ; rien à proposer → valeur vide. */
export function proposition(texte) {
  const m = /^\s*(\d[\d\s\u00a0\u202f]*?)\s*([^\d\s,.][^\d]*)?\s*$/.exec(texte)
  return m ? { valeur: serre(m[1]), unite: (m[2] || '').trim() } : { valeur: '', unite: '' }
}

/** Chaque ligne non vide, avec ses corrections, ce qui la bloque, et si elle est déjà traitée (`faite`). */
export function analyser({ lignes, colonnes, conflits = [], corrections = {}, ecartees = [], faites = [], refus = {}, vides = [] }) {
  const auCatalogue = new Map(conflits.filter((c) => c.action === 'ignoree').map((c) => [c.ligne, c.raison]))
  const vues = new Map()
  return lignes.flatMap((brut, i) => {
    const n = i + 1
    const corrige = corrections[n] || {}
    if (vides.includes(n)) return []
    const l = { n, ecartee: ecartees.includes(n), faite: faites.includes(n), blocage: null }
    Object.keys(CHAMPS).forEach((champ) => { l[champ] = String(corrige[champ] ?? brut[colonnes[champ]] ?? '').trim() })
    const cle = l.sku ? `r:${l.sku}` : `n:${l.nom}`
    if (l.ecartee) return [l]
    if (l.faite) { vues.set(cle, n); return [l] }
    const prix = PRIX.find((champ) => !prixValide(l[champ]))
    if (refus[n]) l.blocage = { sorte: 'refus', raison: refus[n] }
    else if (!l.nom) l.blocage = { sorte: 'nom' }
    else if (!quantiteValide(l.quantite_stock)) l.blocage = { sorte: 'quantite' }
    else if (prix) l.blocage = { sorte: 'prix', champ: prix }
    else if (auCatalogue.has(n) && corrige.sku === undefined && corrige.nom === undefined) {
      l.blocage = { sorte: 'catalogue', par: /nom/.test(auCatalogue.get(n)) ? 'nom' : 'référence' }
    } else if (vues.has(cle)) l.blocage = { sorte: 'doublon', autre: vues.get(cle), par: l.sku ? 'référence' : 'nom' }
    else vues.set(cle, n)
    return [l]
  })
}

const citer = (c) => (/[;,"\r\n]/.test(c) ? `"${c.replaceAll('"', '""')}"` : c)

/** Un CSV que le serveur relit à l'identique : une ligne par entrée, même vide. */
function enCsv(table, nom) {
  const ecrire = (sep) => table.map((l) => l.map(citer).join(sep) || '""').join('\n')
  let texte = ecrire(';')
  if (separateur(texte) !== ';') texte = ecrire(',')
  return new File([texte], `${nom}.csv`, { type: 'text/csv' })
}

/** Le reste du tableur, pour juger les lignes que l'aperçu n'a pas détaillées. */
export const fichierDepuis = ({ entetes, lignes }, debut, nom) => enCsv(
  [entetes, ...lignes.slice(debut).map((l) => entetes.map((_, i) => String(l[i] ?? '')))], nom)

/** Les seules lignes prêtes, avec les en-têtes d'origine : le fichier envoyé à l'import existant.
    Un champ corrigé qui n'avait pas de colonne en reçoit une ; les nombres partent sans espaces. */
export function fichierCorrige({ entetes, lignes, colonnes, corrections = {} }, pretes, nom) {
  const ajouts = Object.keys(CHAMPS).filter((champ) => colonnes[champ] === undefined && pretes.some(({ n }) => corrections[n]?.[champ] !== undefined))
  const champs = [...entetes.map((_, i) => Object.keys(colonnes).find((c) => colonnes[c] === i)), ...ajouts]
  const table = [[...entetes, ...ajouts], ...pretes.map(({ n }) => champs.map((champ, i) => {
    const valeur = String(corrections[n]?.[champ] ?? lignes[n - 1][i] ?? '')
    return champ === 'quantite_stock' || PRIX.includes(champ) ? serre(valeur) : valeur
  }))]
  return enCsv(table, nom)
}
