// Petits outils locaux du lot B (pose des panneaux et électrique).
// Le socle `_commun.mjs` n'est pas modifié : ce qui lui manque pour ce lot vit ici.
//   - verdict « dossier absent » (clé de la fabrique) ; attente d'un état (`interroger`, `attendreTexte`) ;
//   - adresse de l'atelier, chemin de l'API de lecture ;
//   - lectures sur la page entière (compte d'une phrase, contraste, recouvrement de cadres) ;
//   - espions de console et de réponses du serveur (lecture seule : on n'émet aucune requête).

/** Début des chemins de l'API des calepinages (même préfixe que `src/api/axios.js` + `api/calepinage/_base.js`). */
export const pivot = (id) => `/api/django/calepinage/calepinages/${id}/`

/** Dossier lu dans l'environnement (ou son défaut de la copie de revue) ; `null` s'il n'est pas fourni. */
export function optionnel(nom, defaut) {
  const brut = process.env[nom]
  if (brut) return brut
  return defaut === undefined || defaut === null ? null : String(defaut)
}

/** Adresse de l'atelier : `?onglet=<cle>` et, en mode Expert, `&mode=expert` (PARAM_ONGLET / PARAM_MODE de la coque). */
export function urlAtelier(id, onglet = null, { expert = false } = {}) {
  const parametres = []
  if (onglet) parametres.push(`onglet=${onglet}`)
  if (expert) parametres.push('mode=expert')
  return `/calepinage/${id}${parametres.length ? `?${parametres.join('&')}` : ''}`
}

/** Verdict « dossier non fourni » : la carte dit quelle FORME de dossier il faut (clé de la fabrique). */
export function dossierAbsent(cle, forme) {
  return { verdict: 'NON_PROUVE', texte_lu: null, note: `dossier non fourni : clé de la fabrique « ${cle} » (${forme})` }
}

/**
 * Interroge une lecture d'API jusqu'à ce que `pret(corps)` soit vrai (au plus `essais` fois, `pause` ms
 * entre deux lectures) : attente d'un ÉTAT, jamais un délai aveugle. Rend la dernière lecture.
 */
export async function interroger(api, chemin, pret, { essais = 20, pause = 1_500 } = {}) {
  let derniere = { statut: null, corps: null }
  for (let i = 0; i < essais; i += 1) {
    derniere = await api(chemin)
    if (derniere.statut === 200 && derniere.corps && pret(derniere.corps)) return { ...derniere, pret: true }
    await new Promise((fin) => { setTimeout(fin, pause) })
  }
  return { ...derniere, pret: false }
}

/** Attend (sans délai aveugle) que le texte d'un repère réponde à `motif` ; rend le texte lu, ou `null`. */
export async function attendreTexte(page, repere, motif, delai = 15_000) {
  try {
    await page.waitForFunction(([r, source, drapeaux]) => {
      const el = document.querySelector(r)
      return !!el && new RegExp(source, drapeaux).test((el.textContent || '').replace(/\s+/g, ' '))
    }, [repere, motif.source, motif.flags], { timeout: delai })
  } catch { /* le texte attendu n'est pas venu : on lit ce qui est affiché */ }
  const el = page.locator(repere).first()
  if (!(await el.isVisible().catch(() => false))) return null
  return nu(await el.innerText())
}

/** Texte de toute la page (contenu replié compris), espaces normalisés. */
export async function texteCorps(page) {
  return page.evaluate(() => (document.body.textContent || '').replace(/\s+/g, ' ').trim())
}

/** Nombre d'occurrences d'une expression dans la page entière (contenu replié compris). */
export async function compter(page, expression) {
  const texte = await texteCorps(page)
  const globale = new RegExp(expression.source, expression.flags.includes('g') ? expression.flags : `${expression.flags}g`)
  return (texte.match(globale) || []).length
}

/** Extrait un nombre français (« 1 142,3 », « 0,71 ») d'un texte. */
export function nombre(texte) {
  const m = String(texte).replace(/[\u00a0\u202f]/g, ' ').match(/-?\d[\d ]*(?:[.,]\d+)?/)
  return m ? Number(m[0].replace(/ /g, '').replace(',', '.')) : null
}

/** Espace les apostrophes et les espaces insécables : « l’étude » et « l'étude » se valent. */
export const nu = (texte) => String(texte ?? '').replace(/[\u00a0\u202f]/g, ' ').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()

/** Erreurs de console de la page (liste vivante) ; à lire à la fin d'une preuve « console propre ». */
export function espionConsole(page) {
  const erreurs = []
  page.on('console', (message) => { if (message.type() === 'error') erreurs.push(message.text().slice(0, 200)) })
  page.on('pageerror', (erreur) => erreurs.push(`pageerror : ${String(erreur).slice(0, 200)}`))
  return erreurs
}

/** Corps JSON des réponses du serveur dont l'adresse correspond (méthode donnée) : liste vivante, lecture seule. */
export function espionReponses(page, motif, methode = 'POST') {
  const recues = []
  page.on('response', async (reponse) => {
    if (reponse.request().method() !== methode || !motif.test(reponse.url())) return
    recues.push({ statut: reponse.status(), corps: await reponse.json().catch(() => null) })
  })
  return recues
}

/** Contraste de texte d'un repère (rapport WCAG de sa couleur au premier fond opaque de ses ancêtres). */
export async function contraste(page, repere) {
  return page.locator(repere).first().evaluate((el) => {
    const lire = (c) => { const m = c.match(/[\d.]+/g)?.map(Number); return m ? { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 } : null }
    const lum = ({ r, g, b }) => {
      const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
    }
    const texte = lire(getComputedStyle(el).color)
    let fond = null
    for (let n = el; n && !fond; n = n.parentElement) {
      const c = lire(getComputedStyle(n).backgroundColor)
      if (c && c.a > 0.95) fond = c
    }
    fond = fond || { r: 255, g: 255, b: 255 }
    const [a, b] = [lum(texte), lum(fond)].sort((x, y) => y - x)
    return Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100
  })
}

/** Vrai si deux cadres (rectangles) de la page se recouvrent. */
export async function seRecouvrent(page, reperes) {
  const cadres = []
  for (const repere of reperes) {
    const boite = await page.locator(repere).first().boundingBox().catch(() => null)
    if (!boite) return { recouvrement: null, cadres }
    cadres.push({ repere, ...boite })
  }
  for (let i = 0; i < cadres.length; i += 1) {
    for (let j = i + 1; j < cadres.length; j += 1) {
      const a = cadres[i]
      const b = cadres[j]
      if (a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height) {
        return { recouvrement: [a.repere, b.repere], cadres }
      }
    }
  }
  return { recouvrement: false, cadres }
}

/**
 * Dernière réponse du serveur (méthode donnée) dont l'adresse correspond : l'OBJET réponse est rangé tout de suite
 * (sans attendre son corps), le corps se lit ensuite avec `await suivi.reponse.json()` — plus de course entre le
 * gestionnaire asynchrone d'`espionReponses` et la lecture. Lecture seule.
 */
export function suivreReponse(page, motif, methode = 'POST') {
  const suivi = { reponse: null }
  page.on('response', (reponse) => {
    if (reponse.request().method() === methode && motif.test(reponse.url())) suivi.reponse = reponse
  })
  return suivi
}
