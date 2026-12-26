/* XLSX : une archive zip de XML. On lit la feuille ACTIVE du classeur, comme le serveur. */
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
const attribut = (balise, nom) => new RegExp(`(?:^|\\s)${nom}="([^"]*)"`).exec(balise)?.[1]

async function feuilleActive(part) {
  const classeur = await part('xl/workbook.xml')
  const feuilles = [...classeur.matchAll(/<sheet\b([^>]*)>/g)].map((m) => attribut(m[1], 'r:id'))
  const active = feuilles[Number(/\bactiveTab="(\d+)"/.exec(classeur)?.[1] ?? 0)]
  const lien = [...(await part('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\b([^>]*)>/g)]
    .find((m) => attribut(m[1], 'Id') === active)
  const cible = lien && attribut(lien[1], 'Target')
  if (!cible) return part('xl/worksheets/sheet1.xml')
  return part(cible.startsWith('/') ? cible.slice(1) : `xl/${cible}`)
}

/** Lignes de la feuille active. Une ligne sans aucune valeur est sautée (comme au serveur) ; les autres comptent. */
export default async function lireXlsx(octets) {
  const part = await deziper(octets)
  const partages = [...(await part('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textes(m[1]))
  const lignes = []
  for (const row of (await feuilleActive(part)).matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const cellules = []
    let porte = false
    for (const [, attributs, corps = ''] of (row[1] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const type = attribut(attributs, 't')
      const brut = /<v>([^<]*)<\/v>/.exec(corps)?.[1]
      if (brut === undefined && type !== 'inlineStr') continue
      porte = true
      let valeur
      if (type === 's') valeur = partages[Number(brut)]
      else if (type === 'inlineStr') valeur = textes(corps)
      // Un nombre d'Excel (« 2.2999999999999998 ») se lit arrondi, comme au serveur (« 2.3 »).
      else valeur = !type || type === 'n' ? String(Number(brut)) : entites(brut ?? '')
      cellules[colonne(attribut(attributs, 'r'))] = valeur ?? ''
    }
    if (porte) lignes.push(Array.from(cellules, (v) => v ?? ''))
  }
  return lignes
}
