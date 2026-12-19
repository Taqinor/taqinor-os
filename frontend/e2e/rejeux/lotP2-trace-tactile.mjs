// Lot P2 — atelier de calepinage, tracé en cours, au doigt : ACAL1272 à 390 × 664 (téléphone) puis 820 × 1180 (tablette portrait).
// « Terminer le tracé » et « Annuler le dernier point » : une ligne, entiers dans la carte, au moins 44 × 44 px ; un tap dans la
// carte pose un coin ; rien ne recouvre les deux boutons.
// Compte : un compte de revue de la société de revue. Navigateur : Chromium (le tactile est le contexte `hasTouch` du socle ;
// `isMobile` n'y est pas disponible, la spec calepinage_tactile.spec.js le demandait en plus : écart dit sur la carte).
// Dossier : CALEPINAGE_TRACE = un calepinage SANS toit (carte vide, on y trace) ; sans lui, le script crée un lead et un calepinage
// jetables par l'API (écriture : ils sont listés à la fin par `brouillon()`, jamais supprimés ici).
// Carte : le fond MapTiler est refusé (clé factice, tuiles en 403) comme dans la spec : seul le dessin des boutons est jugé.
// Durée : 3 minutes. Aucun enregistrement du tracé : « Terminer » n'est pas cliqué.
import { rejeu } from './_commun.mjs'
import { boite, serecouvrent, dire } from './lotP2-outils.mjs'

const CALEPINAGE_TRACE = process.env.CALEPINAGE_TRACE || null
const TAILLES_TACTILES = [['téléphone 390 × 664', { width: 390, height: 664 }], ['tablette 820 × 1180', { width: 820, height: 1180 }]]
const API = '/api/django'
const attendre = (ms) => new Promise((resolu) => setTimeout(resolu, ms))

async function attendreVrai(fonction, { delai = 10_000, pas = 150 } = {}) {
  const fin = Date.now() + delai
  while (Date.now() < fin) {
    if (await fonction().catch(() => false)) return true
    await attendre(pas)
  }
  return false
}

/** Fond de carte refusé (clé factice, tuiles en 403) : la carte démarre sans réseau de tuiles, comme dans la spec. */
async function carteRefusee(contexte) {
  await contexte.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    try {
      const reelle = await route.fetch()
      const corps = await reelle.json()
      corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-acal1272', mapboxToken: null }
      await route.fulfill({ response: reelle, json: corps })
    } catch { /* page ou contexte fermés pendant la requête */ }
  })
  await contexte.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}' }))
}

/** Lead + calepinage vides par l'API (session de la page). Rend l'identifiant du calepinage. */
async function calepinageVide(page, brouillon) {
  const suffixe = `${Date.now()}`.slice(-8)
  const lead = await page.request.post(`${API}/crm/leads/`, { data: { nom: `Rejeu P2 ACAL1272 ${suffixe}`, ville: 'Casablanca', telephone: `+2126${suffixe}`, type_installation: 'residentiel', facture_hiver: '800' } })
  if (!lead.ok()) throw new Error(`création du lead : HTTP ${lead.status()} ${(await lead.text()).slice(0, 160)}`)
  const leadJson = await lead.json()
  brouillon('lead', leadJson.id, 'jetable, créé par lotP2-trace-tactile (à supprimer à la main si inutile)')
  const cal = await page.request.post(`${API}/calepinage/calepinages/`, { data: { lead: leadJson.id, titre: `Rejeu P2 ACAL1272 ${suffixe}` } })
  if (!cal.ok()) throw new Error(`création du calepinage : HTTP ${cal.status()} ${(await cal.text()).slice(0, 160)}`)
  const calJson = await cal.json()
  brouillon('calepinage', calJson.id, `lead ${leadJson.id}, sans toit`)
  await page.request.get(`${API}/calepinage/calepinages/${calJson.id}/design-context/`)
  return calJson.id
}

/** Trois coins à des pixels fixes dans la zone libre du canvas (ni puce ni contrôle) ; un doigt couvre ~16 px. */
async function coinsLibres(page, { depart = null, exclure = null } = {}) {
  return page.evaluate(({ depart, exclure }) => {
    const canvas = document.querySelector('#rp9-map canvas')
    const b = canvas.getBoundingClientRect()
    const ok1 = (x, y) => document.elementFromPoint(x, y) === canvas && !(exclure && y > exclure[0] && y < exclure[1] && x > exclure[2] && x < exclure[3])
    const ok = (x, y) => ok1(x, y) && ok1(x - 16, y) && ok1(x + 16, y) && ok1(x, y - 16) && ok1(x, y + 16)
    const bas = Math.min(b.bottom, innerHeight) - 20
    if (depart) {
      const x = depart.x + 120
      for (let y = Math.max(b.top, 0) + 20; y < bas; y += 10) {
        if (!ok(x, y)) continue
        for (let y2 = Math.max(b.top, 0) + 20; y2 < bas; y2 += 10) {
          for (let x2 = b.left + 20; x2 < b.right - 20; x2 += 10) {
            const croix = Math.abs((x - depart.x) * (y2 - depart.y) - (y - depart.y) * (x2 - depart.x))
            if (croix >= 3000 && Math.hypot(x2 - x, y2 - y) >= 40 && Math.hypot(x2 - depart.x, y2 - depart.y) >= 40 && ok(x2, y2)) return [[depart.x, depart.y], [x, y], [x2, y2]]
          }
        }
      }
      return null
    }
    for (let y = Math.max(b.top, 0) + 20; y < Math.min(b.bottom, innerHeight) - 100; y += 10) {
      for (let x = b.left + 20; x < b.right - 140; x += 10) {
        if (ok(x, y) && ok(x + 120, y) && ok(x + 120, y + 90) && ok(x + 60, y + 45)) return [[x, y], [x + 120, y], [x + 120, y + 90]]
      }
    }
    return null
  }, { depart, exclure }).then((l) => (l ? l.map(([x, y]) => ({ x, y })) : null))
}

const hautCarte = (page) => page.locator('#rp9-map canvas').first().evaluate((el) => el.getBoundingClientRect().top)
async function attendreCarteStable(page) {
  let dernier = null
  let egales = 0
  const stable = await attendreVrai(async () => {
    const h = await hautCarte(page)
    egales = h === dernier ? egales + 1 : 0
    dernier = h
    return egales >= 2
  })
  return stable ? dernier : null
}

/** Pose les trois coins au doigt (tap) ; rend le nombre de coins pris (canvas modifié après le tap). */
async function poserTroisCoins(page) {
  await attendreCarteStable(page)
  let coins = await coinsLibres(page)
  if (!coins) return { pris: 0, raison: 'aucune zone libre de 120 × 90 px sur la carte' }
  const haut0 = await hautCarte(page)
  let pris = 0
  for (let i = 0; i < 3; i++) {
    const canvas = page.locator('#rp9-map canvas').first()
    const lire = async () => (await canvas.screenshot({ animations: 'disabled' })).toString('base64')
    let coinPris = false
    for (let essai = 0; essai < 2 && !coinPris; essai++) {
      const avant = await lire()
      await page.touchscreen.tap(coins[i].x, coins[i].y)
      coinPris = await attendreVrai(async () => (await lire()) !== avant, { delai: 4_000 })
    }
    if (!coinPris) return { pris, raison: `le tap ${i + 1} en (${Math.round(coins[i].x)}, ${Math.round(coins[i].y)}) n'a posé aucun coin` }
    pris += 1
    if (i === 0) {
      // Le premier coin fait grandir l'en-tête et apparaître la paire « Annuler / Terminer » : on replanifie B et C hors d'elle.
      const dernier = await attendreCarteStable(page)
      coins = [{ x: coins[0].x, y: coins[0].y + ((dernier ?? haut0) - haut0) }, coins[1], coins[2]]
      let exclure = null
      let avant = ''
      let egales = 0
      await attendreVrai(async () => {
        exclure = await page.locator('#rp9-finish').evaluate((el) => {
          const r = el.parentElement.getBoundingClientRect()
          return [r.top - 52, r.bottom + 4, r.left - 4, r.right + 4]
        })
        const cle = JSON.stringify(exclure)
        egales = cle === avant ? egales + 1 : 0
        avant = cle
        return egales >= 2
      })
      const suite = await coinsLibres(page, { depart: coins[0], exclure })
      if (!suite) return { pris, raison: 'aucune zone libre pour les coins B et C hors de la paire « Annuler / Terminer »' }
      coins = suite
    }
    await attendre(350) // anti-double-clic de l'atelier
  }
  return { pris, raison: null }
}

/** Mesure d'un bouton : boîte, nombre de lignes du libellé, fenêtre, et ce qui le recouvre aux quatre coins et au centre. */
async function mesurer(page, selecteur) {
  return page.locator(selecteur).first().evaluate((el) => {
    const r = el.getBoundingClientRect()
    const plage = document.createRange()
    plage.selectNodeContents(el)
    const lignes = new Set([...plage.getClientRects()].map((l) => Math.round(l.top))).size
    const points = [[0.15, 0.2], [0.85, 0.2], [0.15, 0.8], [0.85, 0.8], [0.5, 0.5]].map(([fx, fy]) => [r.left + r.width * fx, r.top + r.height * fy])
    const recouvert = points.map(([x, y]) => document.elementFromPoint(x, y)).filter((e) => e && e !== el && !el.contains(e) && !e.contains(el)) // un ancêtre n'est pas un recouvrement
      .map((e) => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''} « ${(e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60)} »`)
    const carte = document.querySelector('#rp9-map')?.getBoundingClientRect()
    return {
      libelle: (el.textContent || '').replace(/\s+/g, ' ').trim(), x: Math.round(r.left), y: Math.round(r.top), droite: Math.round(r.right), bas: Math.round(r.bottom),
      l: Math.round(r.width), h: Math.round(r.height), lignes, fenetre: window.innerWidth, hauteurFenetre: window.innerHeight,
      carte: carte ? { x: Math.round(carte.left), y: Math.round(carte.top), droite: Math.round(carte.right), bas: Math.round(carte.bottom) } : null, recouvert,
    }
  }, null, { timeout: 5_000 }).catch(() => null)
}

await rejeu('lotP2-trace-tactile', { taille: TAILLES_TACTILES[0][1], tactile: true }, async (outils) => {
  const { page, contexte, preuve, changerTaille, brouillon } = outils
  await carteRefusee(contexte)
  let idCree = null

  for (const [nom, viewport] of TAILLES_TACTILES) {
    await changerTaille(viewport)
    // Chaque taille repart d'une carte vide (un tracé en cours ne se rejoue pas) : le même calepinage est rouvert.
    const id = CALEPINAGE_TRACE || (idCree ??= await calepinageVide(page, brouillon))
    // Un tracé non enregistré ouvre la garde « quitter la page » (que le socle refuse) : on défait les coins posés au doigt
    // par « Annuler le dernier point » (le geste de l'utilisateur), l'atelier redevient propre avant de changer de taille.
    for (let i = 0; i < 4 && await page.locator('#rp9-undo-point').isVisible().catch(() => false); i++) {
      await page.locator('#rp9-undo-point').click().catch(() => {})
      await attendre(350)
    }
    await page.goto(`/calepinage/${id}?mode=expert`)
    const demarre = await attendreVrai(() => page.evaluate(() => Boolean(window.__taqinorRoofBooted)), { delai: 120_000, pas: 500 })
    await page.locator('#rp9-map canvas').first().scrollIntoViewIfNeeded().catch(() => {})
    await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {})
    const pose = demarre ? await poserTroisCoins(page) : { pris: 0, raison: "la carte n'a pas démarré (window.__taqinorRoofBooted)" }
    const actif = pose.pris === 3 && await page.locator('#rp9-finish').isEnabled().catch(() => false)

    await preuve('ACAL1272', `Quand l'atelier est à ${nom}, tracé en cours (calepinage ${id}), un tap dans la carte pose un coin : trois taps, trois coins, « Terminer le tracé » s'active`, async () => {
      const lu = `coins posés au doigt : ${pose.pris}/3${pose.raison ? ` (${pose.raison})` : ''} ; « Terminer le tracé » ${actif ? 'actif' : 'non actif'}`
      if (!demarre || pose.pris === 0) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'tracé non commencé : rejouer sur un calepinage sans toit (CALEPINAGE_TRACE)' }
      return { verdict: actif ? 'PASS' : 'FAIL', texte_lu: lu }
    })

    for (const [selecteur, nomBouton] of [['#rp9-finish', 'Terminer le tracé'], ['#rp9-undo-point', 'Annuler le dernier point']]) {
      await preuve('ACAL1272', `Then à ${nom}, « ${nomBouton} » tient sur une ligne, entier dans la carte, au moins 44 × 44 px, sans rien par-dessus`, async () => {
        const m = await mesurer(page, selecteur)
        if (!m) return { verdict: 'NON_PROUVE', texte_lu: null, note: `${selecteur} non trouvé : tracé non commencé` }
        const dedans = m.x >= 0 && m.droite <= m.fenetre && m.y >= 0 && m.bas <= m.hauteurFenetre
        const dansCarte = m.carte ? m.x >= m.carte.x && m.droite <= m.carte.droite && m.y >= m.carte.y && m.bas <= m.carte.bas : null
        const lu = `« ${m.libelle} » : ${m.l} × ${m.h} px en (${m.x}, ${m.y}), ${m.lignes} ligne(s), fenêtre ${m.fenetre} × ${m.hauteurFenetre} ; carte ${dire(m.carte)} ; recouvert par : ${m.recouvert.length ? m.recouvert.join(' | ') : 'rien'}`
        const bon = m.lignes === 1 && dedans && Math.min(m.l, m.h) >= 44 && m.recouvert.length === 0
        return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: lu, note: dansCarte === false ? "le bouton sort de la boîte de #rp9-map (il reste dans la fenêtre) : « entier dans la carte » à juger sur la capture" : undefined }
      })
    }

    await preuve('ACAL1272', `Et à ${nom}, aucune puce d'aide n'est posée sur la carte, au-dessus de la paire de boutons`, async () => {
      const [fin, annule] = [await boite(page, '#rp9-finish'), await boite(page, '#rp9-undo-point')]
      const bulle = await boite(page, '#rp9-status')
      const texteBulle = await page.locator('#rp9-status').first().innerText({ timeout: 2_000 }).then((t) => t.replace(/\s+/g, ' ').trim()).catch(() => null)
      if (!fin || !annule) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'boutons non trouvés : tracé non commencé' }
      const lu = `bulle d'état #rp9-status : ${bulle ? dire(bulle) : 'absente'} « ${texteBulle ?? ''} » ; Terminer ${dire(fin)} ; Annuler ${dire(annule)}`
      if (!bulle) return { verdict: 'PASS', texte_lu: lu }
      const touche = serecouvrent(bulle, fin) || serecouvrent(bulle, annule)
      return { verdict: touche ? 'FAIL' : 'PASS', texte_lu: lu, note: touche ? "la bulle d'état recouvre au moins un bouton (défaut déjà lu le 15/12 à 820 × 1180)" : undefined }
    })
  }
})
