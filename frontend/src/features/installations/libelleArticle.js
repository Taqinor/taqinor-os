// Le libellé d'un article : une seule écriture, lue par l'écran Matériel (et son imprimé) et par « Ma journée ».
const minus = (s) => (/^[A-ZÀ-Ý][a-zà-ÿ]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s)
// Un article vendu « (au mètre) » se compte en mètres (« 20 m de câble »), la
// mention quitte alors la désignation. Une quantité à la pièce (« u », « unité »)
// se dit sans unité, comme la maquette (« 1 coffret AC », « × 1 »). Seules la
// quantité, l'unité et la désignation SERVIES sont lues.
const AU_METRE = /\s*\((?:au|le|par) m[eè]tre\)\s*$/i
const EN_LETTRES = new Set(['unité', 'unite', 'unités', 'unites'])
export const mesure = (l) => {
  const auMetre = AU_METRE.test(l.designation ?? '')
  const designation = auMetre ? l.designation.replace(AU_METRE, '') : (l.designation ?? '')
  const code = String(l.unite ?? '').trim()
  const lettres = EN_LETTRES.has(code.toLowerCase())
  if (auMetre && (!code || code === 'u' || lettres)) return { unite: 'm', designation }
  if (!code || code === 'u' || lettres) return { unite: '', designation }
  return { unite: code, designation }
}
export const unite = (l) => { const u = mesure(l).unite; return u ? ` ${u}` : '' }
export const de = (l) => (unite(l) ? (/^[aeiouyéèêh]/i.test(mesure(l).designation) ? 'd’' : 'de ') : '')
/* « 12 panneaux », « 2 onduleurs hybrides » : seuls ces noms (et l'adjectif qui les
   suit) prennent le pluriel ; une marque ou un modèle n'est jamais accordé. */
const NOM = 'panneau|tableau|coffret|rail|crochet|onduleur|batterie|connecteur|module|structure|support|fixation|disjoncteur|parafoudre|pompe|variateur'
const ACCORD = new RegExp(`^((?:micro-)?(?:${NOM}))((?: (?:solaire|hybride|photovolta[iï]que|monophasé|triphasé))*)(?![\\p{L}-])`, 'iu')
export const accord = (l) => {
  const nom = minus(mesure(l).designation)
  if (!(Number(l.quantite) > 1) || unite(l)) return nom
  return nom.replace(ACCORD, (_, n, adj) => `${n}${/eau$/i.test(n) ? 'x' : 's'}${adj.replace(/(\S)(?= |$)/g, '$1s')}`)
}
export const deLigne = (l) => `${l.quantite}${unite(l)} ${de(l)}${accord(l)}`

/* La demande du terrain au pied d'une carte (maquette « Crochets 3 demandés ») : le premier mot de
   l'article et sa quantité, ou le nombre d'articles ; `entiere` dit tout, au survol. */
const FEMININ = /^(?:batterie|structure|fixation|pompe|prise|vis|bo[iî]te|gaine|barre|bride|cosse|équerre|patte|goulotte|plaque|attache|borne|vanne)s?$/i
/** « demandé », accordé aux lignes : une seule pièce au féminin, sinon le masculin. */
export const accordDemande = (lignes) => {
  const [l] = lignes
  const seule = lignes.length === 1
  const e = seule && !unite(l) && FEMININ.test(accord(l).split(' ')[0]) ? 'e' : ''
  return `demandé${e}${!seule || Number(l.quantite) > 1 ? 's' : ''}`
}
export const demandeCourte = (lignes) => {
  const servies = (lignes ?? []).filter((l) => l.designation && Number(l.quantite) > 0).map((l) => ({ ...l, quantite: Number(l.quantite) }))
  if (servies.length === 0) return null
  const entiere = `Demande du chantier : ${servies.map(deLigne).join(', ')}`
  if (servies.length > 1) return { nom: null, compte: `${servies.length} articles demandés`, entiere }
  const [l] = servies
  const mot = accord(l).split(' ')[0]
  const compte = `${String(l.quantite).replace('.', ',')}${unite(l)} ${accordDemande(servies)}`
  return { nom: mot.charAt(0).toUpperCase() + mot.slice(1), compte, entiere }
}
