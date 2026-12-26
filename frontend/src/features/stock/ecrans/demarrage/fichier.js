/* Démarrage guidé — lecture du tableur choisi (CSV ou XLSX) sur l'appareil, mêmes règles que le serveur
   (apps/dataimport/services.py) : les lignes qui bloquent sont montrées et corrigées AVANT l'écriture. */
export const CHAMPS = { nom: 'nom', sku: 'référence', marque: 'marque', quantite_stock: 'quantité', prix_achat: "prix d'achat", prix_vente: 'prix de vente', description: 'description' }
const PRIX = ['prix_vente', 'prix_achat']

function decouper(texte, sep) {
  const lignes = []
  let ligne = []
  let cellule = ''
  let guillemets = false
  for (let i = 0; i < texte.length; i += 1) {
    const c = texte[i]
    if (guillemets) {
      if (c !== '"') cellule += c
      else if (texte[i + 1] === '"') { cellule += '"'; i += 1 } else guillemets = false
    } else if (c === '"' && !cellule) guillemets = true
    else if (c === sep) { ligne.push(cellule); cellule = '' } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texte[i + 1] === '\n') i += 1
      ligne.push(cellule); lignes.push(ligne); ligne = []; cellule = ''
    } else cellule += c
  }
  if (cellule || ligne.length) lignes.push([...ligne, cellule])
  return lignes
}

const compter = (texte, c) => texte.slice(0, 2000).split(c).length - 1
const separateur = (texte) => (compter(texte, ';') > compter(texte, ',') ? ';' : ',')

function lireCsv(octets) {
  let texte
  try { texte = new TextDecoder('utf-8', { fatal: true }).decode(octets) } catch { texte = new TextDecoder('latin1').decode(octets) }
  return decouper(texte, separateur(texte))
}

/* XLSX : une archive zip de XML. Seule la première feuille est lue. */
async function deziper(octets) {
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength)
  let fin = octets.length - 22
  while (fin > 0 && vue.getUint32(fin, true) !== 0x06054b50) fin -= 1
  const parts = {}
  let p = vue.getUint32(fin + 16, true)
  for (let i = 0; i < vue.getUint16(fin + 10, true); i += 1) {
    const longueurNom = vue.getUint16(p + 28, true)
    const nom = new TextDecoder().decode(octets.subarray(p + 46, p + 46 + longueurNom))
    const local = vue.getUint32(p + 42, true)
    const debut = local + 30 + vue.getUint16(local + 26, true) + vue.getUint16(local + 28, true)
    parts[nom] = { methode: vue.getUint16(p + 10, true), donnees: octets.subarray(debut, debut + vue.getUint32(p + 20, true)) }
    p += 46 + longueurNom + vue.getUint16(p + 30, true) + vue.getUint16(p + 32, true)
  }
  return async (nom) => {
    const part = parts[nom]
    if (!part) return ''
    if (part.methode === 0) return new TextDecoder().decode(part.donnees)
    const flux = new Response(part.donnees).body.pipeThrough(new DecompressionStream('deflate-raw'))
    return new Response(flux).text()
  }
}

const entites = (t) => t.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[0-9a-f]+);/gi, (tout, e) => (
  { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[e.toLowerCase()]
  ?? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)))))
const textes = (xml) => entites([...xml.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((m) => m[1]).join(''))
const colonne = (ref) => [...ref.replace(/\d/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1

async function lireXlsx(octets) {
  const part = await deziper(octets)
  const partages = [...(await part('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textes(m[1]))
  const feuille = await part('xl/worksheets/sheet1.xml')
  return [...feuille.matchAll(/<row[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)].map((row) => {
    const cellules = []
    for (const [, attributs, corps = ''] of (row[1] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const type = /\bt="(\w+)"/.exec(attributs)?.[1]
      const brut = /<v>([^<]*)<\/v>/.exec(corps)?.[1] ?? ''
      const valeur = type === 's' ? partages[Number(brut)] : type === 'inlineStr' ? textes(corps) : entites(brut)
      cellules[colonne(/\br="([A-Z]+\d+)"/.exec(attributs)[1])] = valeur ?? ''
    }
    return Array.from(cellules, (v) => v ?? '')
  })
}

/** Fichier choisi → `{ entetes, lignes }` (les lignes vides sont sautées, comme au serveur). */
export async function lireTableur(fichier) {
  const octets = new Uint8Array(await fichier.arrayBuffer())
  const [entetes = [], ...lignes] = /\.xlsx$/i.test(fichier.name) ? await lireXlsx(octets) : lireCsv(octets)
  return { entetes, lignes: lignes.filter((l) => l.some((c) => String(c).trim())) }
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

const nombre = (t) => Number(String(t).replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'))
export const quantiteValide = (t) => !String(t).trim() || (Number.isInteger(nombre(t)) && nombre(t) >= 0)
const prixValide = (t) => !String(t).trim() || (nombre(t) >= 0 && /^[\d\s\u00a0\u202f]*([.,]\d{0,2})?$/.test(String(t).trim()))

/** « 900 m » → { valeur: '900', unite: 'm' } ; rien à proposer → valeur vide. */
export function proposition(texte) {
  const m = /^\s*(\d[\d\s\u00a0\u202f]*?)\s*([^\d\s,.][^\d]*)?\s*$/.exec(texte)
  return m ? { valeur: m[1].replace(/\s/g, ''), unite: (m[2] || '').trim() } : { valeur: '', unite: '' }
}

/** Chaque ligne avec ses valeurs corrigées et ce qui la bloque (`blocage` nul = prête). */
export function analyser({ lignes, colonnes, conflits = [], corrections = {}, ecartees = [] }) {
  const auCatalogue = new Set(conflits.filter((c) => c.action === 'ignoree').map((c) => c.ligne))
  const vues = new Map()
  return lignes.map((brut, i) => {
    const n = i + 1
    const corrige = corrections[n] || {}
    const l = { n, ecartee: ecartees.includes(n), blocage: null }
    Object.keys(CHAMPS).forEach((champ) => { l[champ] = String(corrige[champ] ?? brut[colonnes[champ]] ?? '').trim() })
    if (l.ecartee) return l
    const cle = l.sku || l.nom
    const prix = PRIX.find((champ) => !prixValide(l[champ]))
    if (!l.nom) l.blocage = { sorte: 'nom' }
    else if (!quantiteValide(l.quantite_stock)) l.blocage = { sorte: 'quantite' }
    else if (prix) l.blocage = { sorte: 'prix', champ: prix }
    else if (auCatalogue.has(n) && corrige.sku === undefined && corrige.nom === undefined) l.blocage = { sorte: 'catalogue' }
    else if (vues.has(cle)) l.blocage = { sorte: 'doublon', autre: vues.get(cle) }
    else vues.set(cle, n)
    return l
  })
}

/** Les seules lignes prêtes, avec les en-têtes d'origine : le fichier envoyé à l'import existant. */
export function fichierCorrige({ entetes, lignes, colonnes, corrections = {} }, pretes, nom) {
  const table = [entetes, ...pretes.map(({ n }) => entetes.map((_, i) => {
    const champ = Object.keys(colonnes).find((c) => colonnes[c] === i)
    return String(corrections[n]?.[champ] ?? lignes[n - 1][i] ?? '')
  }))]
  const ecrire = (sep) => table.map((l) => l.map((c) => (/[;,"\r\n]/.test(c) ? `"${c.replaceAll('"', '""')}"` : c)).join(sep)).join('\n')
  let texte = ecrire(';')
  if (separateur(texte) !== ';') texte = ecrire(',')
  return new File([texte], `${nom}.csv`, { type: 'text/csv' })
}
