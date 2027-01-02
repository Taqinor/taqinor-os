/* Le journal sert `avant`/`apres` coupés (« … ») quand le texte est long :
   la valeur changée pouvait alors être illisible. `old_value`/`new_value`
   arrivent entiers ; on en tire ici ce qui diffère, ou le texte complet. */

const NOMS = { residentiel: 'Résidentiel', pct: '' }
const nommer = (cle) => NOMS[cle]
  ?? String(cle).replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())

const CHAINE_OU_MOT = /'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)"|\b(True|False|None)\b/g
const MOTS = { True: 'true', False: 'false', None: 'null' }
const ECHAPPES = { n: '\n', t: '\t', r: '' }

// Un objet ou une liste écrits par le serveur (guillemets simples) ; sinon null.
function lire(brut) {
  const texte = String(brut ?? '').trim()
  if (!/^[{[]/.test(texte)) return null
  try {
    return JSON.parse(texte.replace(CHAINE_OU_MOT, (_, simple, double, mot) => (mot
      ? MOTS[mot]
      : JSON.stringify((simple ?? double).replace(/\\(.)/g, (__, c) => ECHAPPES[c] ?? c)))))
  } catch {
    return null
  }
}

const enMots = (v, cle) => {
  if (v === null || v === '') return 'vide'
  if (typeof v === 'boolean') return v ? 'oui' : 'non'
  if (typeof v === 'number') return `${String(v).replace('.', ',')}${cle === 'pct' ? ' %' : ''}`
  return String(v)
}

// `{ 'Résidentiel, Acompte': '30 %' }` : une entrée par valeur, l'ordre des
// clés ne compte pas.
function aPlat(valeur, chemin = [], sortie = new Map(), cle = '') {
  if (valeur && typeof valeur === 'object') {
    Object.entries(valeur).forEach(([k, v]) => {
      if (!Array.isArray(valeur)) {
        aPlat(v, [...chemin, nommer(k)], sortie, k)
        return
      }
      const { libelle, jalon, ...reste } = v && typeof v === 'object' ? v : {}
      const nom = libelle || (jalon && nommer(jalon))
      aPlat(nom ? reste : v, [...chemin, nom || String(Number(k) + 1)], sortie, cle)
    })
  } else sortie.set(chemin.filter(Boolean).join(', '), enMots(valeur, cle))
  return sortie
}

// `a=1; b=2` → { a: '1', b: '2' } ; sinon null.
function paires(brut) {
  const morceaux = String(brut ?? '').split(/; (?=[a-z_][a-z0-9_]*=)/)
    .map((m) => /^([a-z_][a-z0-9_]*)=([\s\S]*)$/.exec(m))
  return morceaux.every(Boolean)
    ? Object.fromEntries(morceaux.map((m) => [m[1], m[2]]))
    : null
}

const differences = (avant, apres) => [...new Set([...avant.keys(), ...apres.keys()])]
  .filter((nom) => avant.get(nom) !== apres.get(nom))
  .map((nom) => ({ nom, avant: avant.get(nom) ?? 'vide', apres: apres.get(nom) ?? 'vide' }))

/* `null` : le serveur a tout dit. `{ parties }` : seulement ce qui diffère.
   `{ avant, apres }` : les deux textes entiers. */
export function ecartsJournal(ligne) {
  const coupe = [ligne.avant, ligne.apres].some((t) => String(t ?? '').includes('…'))
  const { old_value: ancien = '', new_value: nouveau = '' } = ligne
  if (!coupe || (!ancien && !nouveau)) return null
  const [a, b] = [lire(ancien), lire(nouveau)]
  if ((a || !ancien) && (b || !nouveau) && (a || b)) {
    return { parties: differences(aPlat(a ?? {}), aPlat(b ?? {})) }
  }
  const [pa, pb] = [paires(ancien), paires(nouveau)]
  if (pa && pb) {
    const parties = differences(new Map(Object.entries(pa)), new Map(Object.entries(pb)))
    if (parties.length === 1) return { avant: parties[0].avant, apres: parties[0].apres }
    return { parties: parties.map((p) => ({ ...p, nom: nommer(p.nom) })) }
  }
  return { avant: ancien || 'vide', apres: nouveau || 'vide' }
}
