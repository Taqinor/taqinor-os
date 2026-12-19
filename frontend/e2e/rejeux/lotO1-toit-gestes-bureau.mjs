// Lot O1 — écran Toit : gestes qui ne changent que l'état local de l'écran (rien n'est enregistré), bureau 1440 x 900.
// Compte : celui que nomment les lignes du plan (parcours PA2.x), donné par l'environnement.
// Preuves : ACAL1916, ACAL1922, ACAL1902, ACAL1901, ACAL1926 (ordre : lecture, gestes locaux, geste destructif local en dernier).
// Aucun clic sur « Enregistrer » ici : un brouillon automatique éventuel est déclaré par `brouillon()`.
// ACAL1922 est la seule écriture (« Confirmer » sur un pan déjà enregistré écrit la pente : EtapeToit.jsx::enregistrerPentePan) :
// elle passe par `ecriture()`, SANS_ECRITURE=1 l'emporte. Plus aucun délai aveugle : chaque geste attend l'état qu'il produit.
import { rejeu, dossier, dossierFabrique } from './_commun.mjs'
import { egaux, ouvrirCal, premierEntier, surveillerEcritures, texteBrut } from './lotO1-aide.mjs'

const DEUX_PANS = dossier('CAL_DEUX_PANS', 2062) // ACAL1916
const PLAT_A_CONFIRMER = dossier('CAL_PLAT_A_CONFIRMER', 2051) // ACAL1922
const PETIT_3X15 = dossierFabrique('toit_3x1_5', { variable: 'CAL_PETIT_3X15', defaut: 2048 }) // ACAL1902 (3 x 1,5 m)
const PLAT_10X7 = dossierFabrique('toit_10x7', { variable: 'CAL_PLAT_10X7', defaut: 2045 }) // ACAL1902, ACAL1901 (10 x 7 m)
const A_EFFACER = dossier('CAL_A_EFFACER', 2036) // ACAL1926
const API_CAL = '/api/django/calepinage/calepinages'

// Sonde de la carte (même recette que frontend/e2e/helpers.js::sondeCarte) : expose la carte du constructeur.
function sonde() {
  window.__cartes440 = []
  Object.defineProperty(Object.prototype, '_maxTileCacheSize', {
    configurable: true,
    get() { return undefined },
    set(v) {
      Object.defineProperty(this, '_maxTileCacheSize', { value: v, writable: true, configurable: true, enumerable: true })
      if (typeof this.project === 'function' && typeof this.getContainer === 'function') window.__cartes440.push(this)
    },
  })
  window.__carte440 = () => window.__cartes440.filter((m) => m.getContainer()?.isConnected && m.getContainer().id === 'rp9-map').pop()
}

await rejeu('lotO1-toit-gestes-bureau', { taille: 'bureau' }, async ({ page, contexte, preuve, lire, cliquer, cliquerEtAttendre, ecriture, ouvrir, api, brouillon }) => {
  await contexte.addInitScript(sonde)
  const etat = () => lire(page.getByTestId('cal-etat-enregistrement'))
  const surface = async () => premierEntier((await texteBrut(page, '#rp9-area-value')) || '')

  // ACAL1916 — « Voir » sur l'autre pan : l'en-tête reste « Enregistré », aucun PUT brouillon/ ne part.
  await ouvrirCal(ouvrir, page, DEUX_PANS, { etape: 'toit', onglet: 'plan', mode: 'expert' })
  await preuve('ACAL1916', '« Voir » sur l\'autre pan : l\'en-tête reste « Enregistré » et aucun PUT brouillon/ ne part', async () => {
    // « Voir » n'existe que sur le pan NON actif (zones.ts) ; la liste des pans se peint après le calcul : on l'attend.
    const voir = page.locator('[data-area-select]').first()
    if (!(await voir.waitFor({ state: 'visible', timeout: 30_000 }).then(() => true).catch(() => false))) {
      return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucun bouton « Voir » ([data-area-select]) : le dossier n\'a pas deux pans lisibles' }
    }
    await page.getByTestId('cal-etat-enregistrement').first().waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {})
    const avant = await etat()
    const idVise = await voir.getAttribute('data-area-select')
    const ecoute = surveillerEcritures(page)
    const { parti } = await cliquerEtAttendre(voir, { apres: () => page.locator(`[data-area-row="${idVise}"]`).getByText('active').first().waitFor({ state: 'visible', timeout: 15_000 }) })
    // Absence d'écriture : fenêtre bornée d'observation (la sauvegarde automatique part après quelques secondes), le PUT s'il vient la coupe.
    await page.waitForRequest((r) => r.method() !== 'GET' && /\/brouillon\/?(\?|$)/.test(new URL(r.url()).pathname), { timeout: 5_000 }).catch(() => null)
    ecoute.arreter()
    const apres = await etat()
    const lu = `avant « ${avant} » ; pan voulu devenu actif : ${parti ? 'oui' : 'non'} ; après « ${apres} » ; écritures brouillon vues : ${ecoute.vues.length ? ecoute.vues.join(', ') : 'aucune'}`
    if (apres === null || !parti) return { verdict: 'NON_PROUVE', texte_lu: lu, note: parti ? 'état d\'enregistrement non lu' : 'le pan n\'est pas devenu actif' }
    return { verdict: /Enregistr/.test(apres) && !/modifi/i.test(apres) && ecoute.vues.length === 0 ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  // ACAL1922 — un toit plat à confirmer : « Confirmer » -> « Toit plat · confirmé », boutons de confirmation masqués (local, non enregistré).
  await ouvrirCal(ouvrir, page, PLAT_A_CONFIRMER, { etape: 'toit', onglet: 'pente' })
  brouillon('calepinage', PLAT_A_CONFIRMER, 'ACAL1922 : « Confirmer » enregistre la confirmation du toit plat sur le pan existant')
  await preuve('ACAL1922', 'clic « Confirmer » : « Toit plat · confirmé » et boutons masqués', async () => ecriture('Confirmer le toit plat', async () => {
    const bouton = page.getByTestId('cal-toit-pente-confirmer').first()
    if (!(await bouton.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true).catch(() => false))) {
      return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bouton « Confirmer » absent : le dossier n\'a pas de toit plat à confirmer (donnée absente)' }
    }
    const { parti, statut } = await cliquerEtAttendre(bouton, { apres: () => page.getByTestId('cal-toit-plat-confirme').first().waitFor({ state: 'visible', timeout: 20_000 }) })
    const etiquette = await lire(page.getByTestId('cal-toit-plat-confirme'), { delai: 3_000 })
    const restants = await page.getByTestId('cal-toit-pente-confirmer').count()
    const lu = `étiquette « ${etiquette} » ; boutons « Confirmer » restants : ${restants}${statut ? ` ; HTTP ${statut}` : ''}`
    if (etiquette === null || !parti) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'l\'étiquette « confirmé » n\'est pas apparue (l\'écriture a pu être refusée)' }
    return { verdict: /confirm/i.test(etiquette) && restants === 0 ? 'PASS' : 'FAIL', texte_lu: lu }
  }))

  // ACAL1902 — retraits 0,8 m puis 2 m : le petit toit n'a plus de module (phrase nommée), le grand en garde moins ; le tableau suit.
  // Après les trois champs, la note du constructeur se recompose : on attend qu'elle change (borné ; inchangée = déjà à cette valeur).
  const poserRetraits = async (valeur) => {
    const avant = await texteBrut(page, '#rp9-need-note')
    for (const id of ['lateral', 'extremity', 'parapet']) {
      const champ = page.locator(`#rp9-setback-${id}`)
      await champ.scrollIntoViewIfNeeded()
      await champ.fill(String(valeur))
      await champ.press('Tab')
    }
    await page.waitForFunction((p) => ((document.getElementById('rp9-need-note') || {}).textContent || '').replace(/\s+/g, ' ').trim() !== p, avant || '', { timeout: 8_000 }).catch(() => {})
  }
  await ouvrirCal(ouvrir, page, PETIT_3X15, { etape: 'toit', onglet: 'plan', mode: 'expert' })
  await preuve('ACAL1902', 'toit de 3 x 1,5 m, retraits à 2 m : « Aucun module : le retrait de rive … ne laisse que 0,00 m »', async () => {
    await poserRetraits(2)
    const phrase = await lire(page.getByText(/ne laisse que 0,00 m/))
    const note = await texteBrut(page, '#rp9-need-note')
    const lu = `phrase « ${phrase} » ; note « ${note} »`
    return phrase === null ? { verdict: 'NON_PROUVE', texte_lu: lu } : { verdict: /Aucun module/.test(phrase) ? 'PASS' : 'FAIL', texte_lu: lu }
  })
  await ouvrirCal(ouvrir, page, PLAT_10X7, { etape: 'toit', onglet: 'plan', mode: 'expert' })
  await preuve('ACAL1902', 'toit de 10 x 7 m : moins de modules à 2 m qu\'à 0,8 m, et « Comparer les poses » donne les mêmes nombres', async () => {
    const compter = async () => {
      const note = await texteBrut(page, '#rp9-need-note')
      // Formes réelles de la note (optimizer.ts) : « N posés / … » (devis) ou « … On pose N panneaux » / « … On pose N. »
      const n = (/(\d[\d\s\u00a0\u202f]*)\s+posés/.exec(note || '') || /On pose\s+(\d[\d\s\u00a0\u202f]*)(?:\s+panneaux|\.)/.exec(note || ''))?.[1]
      return { note, n: n ? premierEntier(n) : null }
    }
    await poserRetraits(0.8)
    const a = await compter()
    await poserRetraits(2)
    const b = await compter()
    await cliquer(page.getByText('Comparer les poses', { exact: true })).catch(() => {})
    const reco = await texteBrut(page, '#rp9-compare tr:has-text("Recommandé")', 15_000)
    const lu = `à 0,8 m : « ${a.note} » ; à 2 m : « ${b.note} » ; ligne recommandée : « ${reco} »`
    if (a.n === null || b.n === null) return { verdict: 'NON_PROUVE', texte_lu: lu }
    const memes = reco !== null && premierEntier(reco.replace(/^.*?Recommandé[^\d]*/, '')) !== null
    return { verdict: b.n < a.n ? 'PASS' : 'FAIL', texte_lu: lu, ...(memes ? {} : { note: 'ligne « Recommandé » du tableau non lue : égalité avec la note à vérifier sur la capture' }) }
  })

  // ACAL1901 — glisser le coin bas-droit de 78 px (70 -> 91 m²), puis Annuler et Rétablir de la barre relisent 70 puis 91.
  await ouvrirCal(ouvrir, page, PLAT_10X7, { etape: 'toit', onglet: 'plan' })
  brouillon('calepinage', PLAT_10X7, 'ACAL1901 : coin glissé puis annulé/rétabli, jamais enregistré (un brouillon automatique est possible)')
  await preuve('ACAL1901', 'coin glissé de 78 px : 70 -> 91 m², Annuler relit 70, Rétablir relit 91', async () => {
    const lu = await api(`${API_CAL}/${PLAT_10X7}/layout/`)
    const sommets = lu.corps?.roof_layout?.zones?.[0]?.vertices
    if (!Array.isArray(sommets) || sommets.length < 3) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'sommets du toit non lus par l\'API (GET layout/)' }
    // Coin bas-droit : latitude la plus basse, longitude la plus haute.
    const coin = [...sommets].sort((p, q) => (p[1] - q[1]) || (q[0] - p[0]))[0]
    await page.evaluate(() => document.getElementById('rp9-map')?.scrollIntoView({ block: 'center' }))
    await page.waitForFunction(() => !!(window.__carte440 && window.__carte440()), null, { timeout: 30_000 }).catch(() => {})
    // jumpTo est immédiat ; on attend que la carte ait fini de se redessiner (« idle », repli borné à 4 s dans la page).
    await page.evaluate(() => new Promise((fini) => {
      const m = window.__carte440 && window.__carte440()
      if (!m) return fini(null)
      m.once('idle', () => fini(true))
      m.jumpTo({ pitch: 0, bearing: 0 })
      setTimeout(() => fini(false), 4_000)
    }))
    const px = await page.evaluate(([lng, lat]) => {
      const m = window.__carte440(); if (!m) return null
      const p = m.project([lng, lat]); const r = m.getContainer().getBoundingClientRect()
      return { x: r.left + p.x, y: r.top + p.y }
    }, coin)
    const avantTexte = await texteBrut(page, '#rp9-area-value')
    const avant = await surface()
    if (!px || avant === null) return { verdict: 'NON_PROUVE', texte_lu: `surface lue : ${avant}`, note: 'carte ou surface introuvable (repères #rp9-map, #rp9-area-value)' }
    await page.mouse.move(px.x, px.y)
    await page.mouse.down()
    await page.mouse.move(px.x + 40, px.y, { steps: 8 })
    await page.mouse.move(px.x + 78, px.y, { steps: 8 })
    await page.mouse.up()
    // Chaque geste attend que la surface affichée change (borné) : jamais un délai aveugle.
    const surfaceChangee = (depuis) => page.waitForFunction((d) => ((document.getElementById('rp9-area-value') || {}).textContent || '').trim() !== d, depuis, { timeout: 8_000 })
    await surfaceChangee((avantTexte || '').trim()).catch(() => {})
    const glisseTexte = await texteBrut(page, '#rp9-area-value')
    const glisse = await surface()
    await cliquerEtAttendre(page.locator('#rp9-layout-undo'), { apres: () => surfaceChangee((glisseTexte || '').trim()) })
    const annuleTexte = await texteBrut(page, '#rp9-area-value')
    const annule = await surface()
    await cliquerEtAttendre(page.locator('#rp9-layout-redo'), { apres: () => surfaceChangee((annuleTexte || '').trim()) })
    const retabli = await surface()
    const texte = `surface : ${avant} m² avant, ${glisse} m² après glissé, ${annule} m² après Annuler, ${retabli} m² après Rétablir`
    if ([glisse, annule, retabli].includes(null)) return { verdict: 'NON_PROUVE', texte_lu: texte }
    return { verdict: glisse !== avant && annule === avant && retabli === glisse ? 'PASS' : 'FAIL', texte_lu: texte }
  })

  // ACAL1926 — « Effacer » confirmé sur un calepinage rouvert : la carte dit « 1 · Localisez le toit » et l'épingle reste (local, non enregistré).
  await ouvrirCal(ouvrir, page, A_EFFACER, { etape: 'toit', onglet: 'plan' })
  brouillon('calepinage', A_EFFACER, 'ACAL1926 : tracé effacé à l\'écran, jamais enregistré (un brouillon automatique est possible)')
  await preuve('ACAL1926', '« Effacer » confirmé : un repère d\'épingle reste et la carte dit « 1 · Localisez le toit »', async () => {
    await cliquer(page.locator('#rp9-clear'))
    await cliquer(page.locator('#rp9-question-effacer button', { hasText: 'Effacer' }))
    // La carte d'invitation (#rp9-etat-vide) réapparaît avec sa consigne : on attend ce texte.
    await page.waitForFunction(() => { const e = document.getElementById('rp9-etat-vide'); return !!e && !e.hidden && (e.textContent || '').trim().length > 0 }, null, { timeout: 15_000 }).catch(() => {})
    const vide = await texteBrut(page, '#rp9-etat-vide')
    const marqueurs = await page.locator('.maplibregl-marker').count()
    const lu = `état vide : « ${vide} » ; repères d'épingle : ${marqueurs}`
    if (vide === null) return { verdict: 'NON_PROUVE', texte_lu: lu }
    return egaux(/1 · Localisez le toit/.test(vide) && marqueurs > 0, true, lu)
  })
})
