// Lot 69 — mesures de hauteur de l'atelier Calepinage (suite de calepinage-mesures-ecran.spec.js, qui dépasse 2 000 lignes :
// ces cas vivent ici). Mesure DOM (boîtes), fond de repli de carte (pas de clé MapTiler sur le runner), calepinages créés par
// l'API. Écrit pour la CI (pas de pile locale : non lancé sur le poste de rédaction).
//   (a) Résultats Guidé 1440 × 900 : le tracé du graphique « Mois par mois » garde au moins 150 px, et ses noms de mois sont au-dessus du pied.
//   (b) Tracé Expert 1440 × 900 : la carte ne bouge pas quand la rangée des cotes cède la place à la saisie du coin.
//   (c) Téléphone 390 × 664, étape Toit : la scène (la carte) mesure au moins 299 px (SCENE_COURTE_PX).
//   (d) Tablette au doigt 1180 × 820, étape Panneaux : 22 commandes au plus (D-ACAL-283), cartes chiffrées entières après un recalcul.
//   (e) Vue client à 1440 et 1024 (titre long, boussole), téléphone 390 × 664 (bandeau du brouillon, bouton dans une phrase).
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect } from '@playwright/test'
import { testSessionFraiche as test, uniq, API_DJANGO, lireJson, telephoneMobileUnique, poserToitParApi, repondreEnModifiant } from './helpers'

const CAL = `${API_DJANGO}/calepinage`
const CONTRAT_RESULTAT = join(dirname(fileURLToPath(import.meta.url)),
  '../../backend/django_core/apps/calepinage/contract_samples/calepinage_resultat.json')

// Fond de repli (ACAL377), comme calepinage-mesures-ecran.spec.js::carteRefusee.
async function carteRefusee(context) {
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    await repondreEnModifiant(route, (corps) => {
      corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-lot69', mapboxToken: null }
    })
  })
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
}

async function amorcerSession(page) {
  await page.goto('/apps')
  await expect(page.getByRole('heading', { name: 'Mes applications' })).toBeVisible({ timeout: 30_000 })
}

// Lead + calepinage par l'API ; `toit` pose un toit tracé (garde « aucun toit tracé » des étapes après le Toit).
async function calepinageParApi(request, prefixe, { toit = false } = {}) {
  const T = { timeout: 120_000 }
  const lead = await lireJson(await request.post(`${API_DJANGO}/crm/leads/`, {
    ...T,
    data: { nom: uniq(prefixe), ville: 'Casablanca', telephone: telephoneMobileUnique(), type_installation: 'residentiel', facture_hiver: '800' },
  }), 'lead')
  const cal = await lireJson(await request.post(`${CAL}/calepinages/`, { ...T, data: { lead: lead.id, titre: uniq(prefixe) } }), 'calepinage')
  await lireJson(await request.get(`${CAL}/calepinages/${cal.id}/design-context/`, T), 'design-context (amorce)')
  if (toit) await poserToitParApi(request, cal.id)
  return cal.id
}

async function ouvrirAtelier(page, id, { largeur, hauteur }) {
  await page.setViewportSize({ width: largeur, height: hauteur })
  await page.goto(`/calepinage/${id}`)
  await expect.poll(() => page.evaluate(() => Boolean(window.__taqinorRoofBooted)), { timeout: 240_000 }).toBe(true)
  await expect(page.getByTestId('cal-rail-etapes')).toBeVisible()
  await expect(page.locator('#rp9-status')).not.toHaveText(/^Chargement/)
  await page.waitForLoadState('networkidle').catch(() => {})
}

// Deux images d'animation : la mise en page a rendu la main avant la mesure.
const apresMiseEnPage = (page) => page.evaluate(() => new Promise((fin) => requestAnimationFrame(() => requestAnimationFrame(fin))))

// ACAL2170 — le graphique « Mois par mois » n'existe que sur un résultat SIMULÉ avec une série mensuelle : la CI n'a ni météo ni
// PVGIS, on sert donc l'exemple simulé du contrat committé (`calepinage_resultat.json`, `exemple`) à la place de `resultat/`.
// Le dossier RÉEL sert aussi ce que l'exemple laisse vide et qui mange la hauteur : la conception (bloc au-dessus ou sous les
// tuiles), les chutes de tension des câbles et un motif de durée qui grandit le pied (rejeu du 26/12 : noms à 877, pied à 699).
async function resultatSimule(context) {
  const contrat = JSON.parse(readFileSync(CONTRAT_RESULTAT, 'utf8'))
  const exemple = {
    ...contrat.exemple,
    conception: contrat.acal2015_conception,
    // Lot 90 — une conception refusée et des panneaux non raccordés : deux alertes de plus, au-dessus des tuiles avant la correction.
    conception_refusee: contrat.lot42_conception_refusee.conception_refusee,
    panneaux_non_raccordes: contrat.acal1623_non_raccordes.panneaux_non_raccordes,
    cables: [
      { repere: 'W1', longueur_m: 14, section_mm2: 6, chute_tension_pct: 0.63 },
      { repere: 'W2', longueur_m: 10, section_mm2: 10, chute_tension_pct: 0.7 },
    ],
    // Lot 90 — les trois pertes que le pied annonce en pastilles : avec le motif de durée, c'est le pied haut du dossier réel.
    cascade: {
      ...contrat.exemple.cascade,
      etapes: [...contrat.exemple.cascade.etapes, ...['salissure', 'lid', 'mismatch_fabricant'].map((etape) => ({
        ...contrat.exemple.cascade.etapes[0], etape, libelle: etape, perte_pct: 2 }))],
    },
    production: {
      ...contrat.exemple.production,
      duree_de_vie: {
        ...contrat.exemple.production.duree_de_vie,
        motif_omission: 'la fiche du module ne porte pas sa dégradation. Non renseigné(s) : « dégradation annuelle du module (%/an) », « dégradation du module la première année (%) ».',
      },
    },
  }
  await context.route(/\/calepinage\/calepinages\/\d+\/resultat\/(\?.*)?$/, (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    const id = Number(route.request().url().match(/calepinages\/(\d+)\//)[1])
    return route.fulfill({ json: { ...exemple, calepinage: id } })
  })
}

// ACAL2170 — plancher du TRACÉ en Guidé large : le `min-height: 150px` de `.cal-res-graphe` (`54-etape-resultats.css`, budget
// ACAL2077 « titre 38, graphe 150, noms des mois 20, marges 52 »). La carte entière garde sa hauteur même graphique écrasé.
const TRACE_PLANCHER_PX = 150

test('Lot 69 (a): Résultats Guidé 1440 × 900 — « Mois par mois » garde sa hauteur et ses noms de mois restent au-dessus du pied', async ({ page }) => {
  test.setTimeout(900_000)
  await carteRefusee(page.context())
  await resultatSimule(page.context())
  await amorcerSession(page)
  const id = await calepinageParApi(page.request, 'Lot69 Resultats', { toit: true })
  await ouvrirAtelier(page, id, { largeur: 1440, hauteur: 900 })
  await page.getByTestId('cal-etape-resultats').click()
  await expect(page.getByTestId('cal-etape-resultats')).toHaveAttribute('aria-current', 'step')
  const mois = page.getByTestId('cal-resultats-mois')
  await expect(page.getByTestId('cal-conception-refusee'), 'l’alerte de conception reste lisible sans défiler').toBeInViewport({ timeout: 180_000 })
  await expect(mois, 'le graphique « Mois par mois » est servi sur un résultat simulé').toBeVisible({ timeout: 180_000 })
  await expect(page.getByTestId('p102-chutes-tension'), 'le bloc des câbles est servi (cas réel)').toBeAttached()
  await expect(page.getByTestId('cal-resultats-pied-motif'), 'le pied porte le motif de durée (cas réel)').toBeVisible()
  await expect(page.locator('[data-zone="pied-suppose"]'), 'les pertes supposées sont annoncées (pied haut)').toBeVisible()
  await apresMiseEnPage(page)
  const lu = await page.evaluate(() => {
    const boite = (el) => { const r = el.getBoundingClientRect(); return { haut: r.top, bas: r.bottom, h: r.height } }
    const trace = document.querySelector('[data-testid="cal-resultats-mois"] .cal-res-graphe .cal-res-mois')
    const noms = document.querySelector('[data-testid="cal-resultats-mois"] .cal-res-mois-noms')
    const pied = document.querySelector('[data-testid="cal-resultats-pied"]')
    return {
      trace: trace ? boite(trace) : null,
      noms: noms ? boite(noms) : null,
      pied: pied ? boite(pied) : null,
      fenetre: window.innerHeight,
    }
  })
  // Lot 92 (P3a, maquette v2) — pertes, motif et bouton tiennent dans la rangée de 104 px (168 px avant : le motif avait sa carte).
  expect(lu.pied?.h, 'le pied mesuré est le pied HAUT (pertes, motif, bouton)').toBeGreaterThanOrEqual(104)
  expect(lu.trace, 'le tracé du graphique (.cal-res-graphe .cal-res-mois) est servi').not.toBeNull()
  expect(lu.trace.h, `hauteur du tracé : ${Math.round(lu.trace.h)} px`).toBeGreaterThanOrEqual(TRACE_PLANCHER_PX)
  expect(lu.noms, 'les noms de mois (.cal-res-mois-noms) sont dans le graphique').not.toBeNull()
  expect(lu.noms.bas, `bas des noms de mois (${Math.round(lu.noms.bas)}) sous la fenêtre (${lu.fenetre})`).toBeLessThanOrEqual(lu.fenetre)
  if (lu.pied) expect(lu.noms.bas, `bas des noms de mois (${Math.round(lu.noms.bas)}) sous le haut du pied (${Math.round(lu.pied.haut)})`).toBeLessThanOrEqual(lu.pied.haut + 1)
  // Lot 90 (B42) — les douze noms restent lisibles avec 0, 1 et 2 bandeaux au-dessus de l'écran (le second est une copie du premier).
  await expect(page.locator('.cal-coque-alertes')).toBeVisible()
  for (const bandeaux of [1, 2, 0]) {
    await page.evaluate((n) => {
      const [premier, ...copies] = document.querySelectorAll('.cal-coque-alertes')
      copies.forEach((c) => c.remove())
      premier.style.display = n === 0 ? 'none' : ''
      if (n === 2) premier.after(premier.cloneNode(true))
      // B56 — sur un vrai dossier la carte porte une ligne de plus (« Consommation non tracée… ») : elle ne rogne pas ses noms.
      document.querySelector('.cal-res-carte-mois .cal-res-entete').style.paddingBottom = '34px'
    }, bandeaux)
    await apresMiseEnPage(page)
    const m = await page.evaluate(() => {
      const cadre = document.querySelector('.cal-coque-plein').getBoundingClientRect()
      const carte = document.querySelector('.cal-res-carte-mois').getBoundingClientRect()
      const noms = [...document.querySelectorAll('.cal-res-mois-noms > span')].map((x) => x.getBoundingClientRect())
      return { visibles: noms.filter((r) => r.height > 0 && r.bottom <= Math.min(cadre.bottom, carte.bottom) && r.top >= Math.max(cadre.top, carte.top)).length, trace: document.querySelector('.cal-res-graphe .cal-res-mois').getBoundingClientRect().height, milieu: document.querySelector('.cal-res-milieu').getBoundingClientRect().height }
    })
    expect(m.visibles, `noms de mois entiers avec ${bandeaux} bandeau(x)`).toBe(12)
    if (bandeaux < 2) expect(m.milieu, `le milieu garde sa plage (ACAL1832) avec ${bandeaux} bandeau(x)`).toBeGreaterThanOrEqual(260)
    expect(m.milieu, 'plafond de la maquette').toBeLessThanOrEqual(448)
    expect(m.trace, `hauteur du tracé avec ${bandeaux} bandeau(x)`).toBeGreaterThanOrEqual(TRACE_PLANCHER_PX)
  }
})

test('Lot 90 (B78): Résultats Guidé 1280 × 720 — les douze initiales des mois (maquette : J à D) sont visibles sans défiler', async ({ page }) => {
  test.setTimeout(300_000)
  await carteRefusee(page.context())
  await resultatSimule(page.context())
  await amorcerSession(page)
  const id = await calepinageParApi(page.request, 'Lot90 Resultats 720', { toit: true })
  await ouvrirAtelier(page, id, { largeur: 1280, hauteur: 720 })
  await page.getByTestId('cal-etape-resultats').click()
  await expect(page.getByTestId('cal-resultats-mois')).toBeVisible({ timeout: 180_000 })
  await expect(page.locator('.cal-coque-alertes')).toBeVisible()
  for (const bandeaux of [1, 2]) {
    if (bandeaux === 2) await page.evaluate(() => { const b = document.querySelector('.cal-coque-alertes'); b.after(b.cloneNode(true)) })
    await apresMiseEnPage(page)
    const m = await page.evaluate(() => {
      const bas = Math.min(innerHeight, document.querySelector('.cal-coque-centre').getBoundingClientRect().bottom)
      const noms = [...document.querySelectorAll('.cal-res-mois-noms > span')].map((x) => x.getBoundingClientRect())
      return { visibles: noms.filter((r) => r.height > 0 && r.bottom <= bas).length, bas: noms.at(-1)?.bottom, limite: bas, trace: document.querySelector('.cal-res-graphe .cal-res-mois').getBoundingClientRect().height }
    })
    expect(m.visibles, `${bandeaux} bandeau(x) : bas des initiales ${m.bas}, limite ${m.limite}`).toBe(12)
    expect(m.trace, `hauteur du tracé, ${bandeaux} bandeau(x)`).toBeGreaterThanOrEqual(TRACE_PLANCHER_PX)
  }
})

// Limite assumée : aucun spec existant ne pose un coin par un clic sur la carte (le fond de repli ne place pas de point : « Surface
// trop petite » dans calepinage-mesures-ecran.spec.js). On rejoue donc l'échange que fait le script au premier coin — la rangée
// `#rp9-toit-cotes` reçoit `hidden`, la saisie `#rp9-cote` le perd — et on mesure la carte avant / après. Le vrai clic reste à la
// charge du test unitaire de BandeauxCoque et de la revue visuelle.
test('Lot 69 (b): tracé Expert 1440 × 900 — la carte garde sa place quand la saisie du coin remplace la rangée des cotes', async ({ page }) => {
  test.setTimeout(600_000)
  await carteRefusee(page.context())
  await amorcerSession(page)
  const id = await calepinageParApi(page.request, 'Lot69 Trace')
  await ouvrirAtelier(page, id, { largeur: 1440, hauteur: 900 })
  await page.getByTestId('cal-barre-projet').getByRole('button', { name: 'Expert' }).click()
  await expect(page.locator('.cal-coque[data-expert="1"]')).toBeVisible({ timeout: 60_000 })
  await expect(page.locator('#rp9-toit-cotes')).toBeAttached()
  await expect(page.locator('#rp9-cote')).toBeAttached()
  await apresMiseEnPage(page)
  const carte = () => page.evaluate(() => {
    const r = document.querySelector('#rp9-studio-scene .rp9-map-wrap:not([data-plein-ecran="1"])').getBoundingClientRect()
    return { haut: r.top, h: r.height }
  })
  const avant = await carte()
  expect(avant.h, 'la carte a une hauteur avant la pose du coin').toBeGreaterThan(0)
  await page.evaluate(() => {
    document.getElementById('rp9-toit-cotes').hidden = true
    document.getElementById('rp9-cote').hidden = false
  })
  await apresMiseEnPage(page)
  const apres = await carte()
  expect(Math.abs(apres.haut - avant.haut), `haut de la carte : ${avant.haut} → ${apres.haut}`).toBeLessThanOrEqual(1)
  expect(Math.abs(apres.h - avant.h), `hauteur de la carte : ${avant.h} → ${apres.h}`).toBeLessThanOrEqual(1)
})

test('Lot 69 (c): téléphone 390 × 664, étape Toit — la scène mesure au moins 299 px (45 % de la hauteur, SCENE_COURTE_PX)', async ({ page }) => {
  test.setTimeout(600_000)
  await carteRefusee(page.context())
  await amorcerSession(page)
  const id = await calepinageParApi(page.request, 'Lot69 Telephone')
  await ouvrirAtelier(page, id, { largeur: 390, hauteur: 664 })
  await page.getByTestId('cal-etape-toit').click()
  await expect(page.getByTestId('cal-etape-toit')).toHaveAttribute('aria-current', 'step')
  await apresMiseEnPage(page)
  const scene = await page.evaluate(() => document.querySelector('#rp9-studio-scene').getBoundingClientRect().height)
  expect(scene, `hauteur de la scène : ${Math.round(scene)} px`).toBeGreaterThanOrEqual(299)
})

// Lot 90 (B22, ACAL1835) — le compte est celui des commandes qu'on peut toucher à l'ouverture (dans l'écran, non rangées dans un
// « Plus » fermé, non cachées sous le pied) ; l'avis d'ombre de la maquette, absent de ce toit, en ajoute deux : 20 + 2 = 22.
const COMMANDES_TABLETTE = 22
const COMMANDES_AVIS_OMBRE = 2
test.describe('Lot 90 (d): tablette au doigt', () => {
  test.use({ hasTouch: true })
  test('ACAL1835: 1180 × 820, étape Panneaux — 22 commandes au plus, cartes chiffrées entières après un recalcul', async ({ page, context }) => {
    test.setTimeout(300_000)
    await carteRefusee(context)
    await resultatSimule(context)
    const cible = JSON.parse(readFileSync(join(dirname(CONTRAT_RESULTAT), 'calepinage_cible_factures.json'), 'utf8')).exemple
    await context.route(/\/cible-factures\//, (route) => route.fulfill({ json: cible }))
    await amorcerSession(page)
    const id = await calepinageParApi(page.request, 'E2E tablette commandes', { toit: true })
    await ouvrirAtelier(page, id, { largeur: 1180, hauteur: 820 })
    await page.getByTestId('cal-etape-panneaux').click()
    await expect(page.getByTestId('cal-panneaux-option-facture')).toContainText('12 panneaux')
    await expect(page.locator('.cal-pan-legende')).toBeVisible()
    await apresMiseEnPage(page)
    const commandes = await page.evaluate(() => [...document.querySelectorAll('button, a[href], input, select, textarea, [role=tab]')]
      .filter((el) => {
        if (el.closest('.cal-coque-alertes, [data-sonner-toast]') || !el.checkVisibility({ visibilityProperty: true })) return false
        const r = el.getBoundingClientRect()
        const [x, y] = [r.x + r.width / 2, r.y + r.height / 2]
        if (r.width < 2 || r.height < 2 || x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false
        const dessus = document.elementFromPoint(x, y)
        return dessus != null && (el.contains(dessus) || dessus.contains(el))
      }).map((el) => el.getAttribute('aria-label') || el.innerText.trim()))
    // Lot 92 — le curseur d'heure est DESSINÉ sur la maquette sans y être un contrôle : la liste de D-ACAL-283 ne le compte pas.
    const comptees = commandes.filter((nom) => nom !== 'Heure du soleil')
    expect(commandes.length - comptees.length, 'un seul curseur d’heure hors compte').toBe(1)
    expect(comptees.length, comptees.join(' | ')).toBeLessThanOrEqual(COMMANDES_TABLETTE - COMMANDES_AVIS_OMBRE)
    // Rien n'est retiré : ce qui a quitté l'écran est dans « Plus ».
    // Lot 92 (P1, D-ACAL-233) — Guidé | Expert est dans le bandeau, comme sur la maquette.
    expect(commandes).toEqual(expect.arrayContaining(['Guidé', 'Expert']))
    await page.locator('.cal-barre-plus > summary').click()
    const plus = page.locator('.cal-barre-plus-menu')
    for (const nom of ['Plein écran', 'Remettre le nord', 'Colorer selon l’ensoleillement']) {
      await expect(plus.getByRole('button', { name: nom, exact: true })).toBeVisible()
    }
    await page.keyboard.press('Escape')
    await page.getByTestId('cal-panneaux-option-max').click()
    await expect(page.getByTestId('cal-panneaux-option-max')).toHaveAttribute('aria-pressed', 'true')
    await apresMiseEnPage(page)
    const coupees = await page.evaluate(() => {
      const pied = document.querySelector('.cal-panneau-etape-pied').getBoundingClientRect().top
      return [...document.querySelectorAll('.cal-pan-option-pose, .cal-pan-legende, .cal-pan-puce')].flatMap((carte) => {
        const boite = carte.getBoundingClientRect()
        const bas = Math.max(...[...carte.querySelectorAll('*')].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect().bottom))
        const limite = carte.closest('.cal-panneau-etape') ? Math.min(boite.bottom, pied) : boite.bottom
        return bas > limite + 0.5 || boite.bottom > limite + 0.5 ? [`${carte.className} : contenu ${bas}, carte ${boite.bottom}, limite ${limite}`] : []
      })
    })
    expect(coupees).toEqual([])
  })

  // B77 — dossier NON simulé : quatre raisons, un avis et le « total du site » prenaient 3 à 4 rangées (193 px).
  test('Lot 90 (B77): 1180 × 820, étape Panneaux sans simulation — la bande des chiffres tient sur une rangée', async ({ page, context }) => {
    test.setTimeout(300_000)
    await carteRefusee(context)
    await amorcerSession(page)
    const id = await calepinageParApi(page.request, 'E2E tablette sans simulation', { toit: true })
    await ouvrirAtelier(page, id, { largeur: 1180, hauteur: 820 })
    await page.getByTestId('cal-etape-panneaux').click()
    const bande = page.getByTestId('cal-sur-carte-resume')
    await expect(bande).toContainText('Production')
    await apresMiseEnPage(page)
    // `longs` : les textes les plus longs de la bande (estimation nommée, total chiffré), marqués comme `PuceResume` les marque. Posés, mesurés
    // et RENDUS dans le même appel : ces nœuds sont à React.
    const mesure = (longs) => bande.evaluate((el, textes) => {
      const avant = el.innerHTML
      const copie = el.cloneNode(false)
      copie.innerHTML = avant
      el.after(copie)
      el.style.display = 'none'
      for (const [nom, texte] of textes) {
        const c = [...copie.querySelectorAll('.cal-indicateur')].find((x) => x.textContent.startsWith(nom))
        if (c) { c.querySelector('.cal-indicateur-valeur').textContent = texte; c.classList.add('cal-pan-puce-long') }
      }
      const cases = [...copie.children].map((e) => e.getBoundingClientRect())
      const lu = { h: copie.getBoundingClientRect().height, n: cases.length, rangees: cases.filter((r, i) => i > 0 && r.left < cases[i - 1].right - 1).length + 1, deborde: copie.scrollWidth - copie.clientWidth }
      copie.remove()
      el.style.display = ''
      return lu
    }, longs)
    const m = await mesure([])
    expect(m.n, 'les chiffres et le bouton des sources').toBeGreaterThanOrEqual(4)
    const pire = await mesure([['Production', '≈ 210 400 kWh/an · hors ombres proches'], ['De la consommation', '≈ 100 % · estimation'], ['Total du site', '148 panneaux · 106,56 kWc']])
    for (const lu of [m, pire]) {
      expect(lu.rangees, JSON.stringify(lu)).toBe(1)
      expect(lu.h, JSON.stringify(lu)).toBeLessThanOrEqual(84)
      expect(lu.deborde, JSON.stringify(lu)).toBeLessThanOrEqual(1)
    }
    // ACAL1312 — étape Électrique, câble sans longueur : la case tient dans la bande de 62 px avec de l'air, sa raison se touche.
    const elec = await bande.evaluate((el) => {
      const copie = document.createElement('div')
      copie.className = 'cal-carte-flottante cel-pastille'
      const cas = (libelle, valeur) => `<div class="cel-pastille-case"><span class="cal-indicateur"><span class="cal-indicateur-libelle">${libelle}</span><span class="cal-indicateur-valeur">${valeur}</span></span></div>`
      copie.innerHTML = cas('Chaînes', '2 × 6') + cas('Onduleur', '10 kW')
        + cas('Câble côté panneaux', '<span class="cel-pastille-omise"><span>—</span><details><summary>non tracé</summary></details></span>')
      el.after(copie)
      const [b, c, s] = [copie, copie.lastElementChild.firstElementChild, copie.querySelector('summary')].map((e) => e.getBoundingClientRect())
      const [x, y] = [s.left + s.width / 2, s.top + s.height / 2]
      const cible = [-21, 0, 21].map((d) => document.elementFromPoint(x, y + d)?.closest('summary') !== null)
      copie.remove()
      return { h: b.height, haut: c.top - b.top, bas: b.bottom - c.bottom, cible }
    })
    expect(elec.h).toBeLessThanOrEqual(64)
    expect(Math.min(elec.haut, elec.bas), JSON.stringify(elec)).toBeGreaterThanOrEqual(6)
    expect(elec.cible).toEqual([true, true, true])
  })
})

const chevauchement = (a, b) => Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 0.5
  && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 0.5

test('Lot 90 (e): vue client — un titre long ne passe sous aucun bouton, aucune commande de la carte ne dépasse', async ({ page }) => {
  test.setTimeout(300_000)
  await carteRefusee(page.context())
  await amorcerSession(page)
  const id = await calepinageParApi(page.request, 'Calepinage au titre vraiment très long pour la villa et ses dépendances', { toit: true })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`/calepinage/${id}/client`)
  await expect(page.getByTestId('client-aide-geste')).toBeVisible({ timeout: 240_000 })
  for (const largeur of [1440, 1024]) {
    await page.setViewportSize({ width: largeur, height: largeur === 1440 ? 900 : 768 })
    await apresMiseEnPage(page)
    const puce = await page.getByTestId('client-projet').boundingBox()
    for (const autre of [page.getByTestId('client-aide-geste'), page.getByTestId('client-retour-atelier')]) {
      const boite = await autre.boundingBox()
      expect(chevauchement(puce, boite), `à ${largeur} px : titre ${JSON.stringify(puce)}, à côté ${JSON.stringify(boite)}`).toBe(false)
    }
    await expect(page.locator('#rp9-compass')).toBeHidden()
  }
})

test('Lot 90 (e): téléphone 390 × 664 — « Reprendre », « Détail » et « +1 alerte » du brouillon côte à côte, phrase à interligne simple', async ({ page }) => {
  test.setTimeout(300_000)
  const T = { timeout: 120_000 }
  await carteRefusee(page.context())
  await resultatSimule(page.context())
  await amorcerSession(page)
  const id = await calepinageParApi(page.request, 'E2E brouillon telephone', { toit: true })
  const lu = await lireJson(await page.request.get(`${CAL}/calepinages/${id}/layout/`, T), 'layout (empreinte)')
  await lireJson(await page.request.put(`${CAL}/calepinages/${id}/brouillon/`, { ...T,
    data: { layout: { schema_version: 2, zones: [{ id: 1 }] }, horodatage: new Date().toISOString(), base_empreinte: lu.empreinte_document || '' } }), 'brouillon serveur')
  await ouvrirAtelier(page, id, { largeur: 390, hauteur: 664 })
  await expect(page.getByTestId('cal-brouillon-bandeau')).toBeVisible({ timeout: 60_000 })
  for (const etape of ['panneaux', 'documents', 'resultats']) {
    await page.getByTestId(`cal-etape-${etape}`).click()
    await expect(page.getByTestId(`cal-etape-${etape}`)).toHaveAttribute('aria-current', 'step')
    await apresMiseEnPage(page)
    const boites = []
    for (const lieu of [page.getByTestId('cal-brouillon-detail-toggle'), page.getByTestId('cal-brouillon-reprendre'),
      page.getByTestId('cal-brouillon-ignorer'), page.locator('.cal-coque-alertes-plus')]) {
      if (await lieu.first().isVisible()) boites.push(await lieu.first().boundingBox())
    }
    expect(boites.length).toBeGreaterThanOrEqual(3)
    for (const [i, a] of boites.entries()) for (const b of boites.slice(i + 1)) {
      expect(chevauchement(a, b), `étape ${etape} : ${JSON.stringify(a)} et ${JSON.stringify(b)}`).toBe(false)
    }
  }
  const phrase = page.getByTestId('cal-res-points-electriques')
  await expect(phrase).toBeVisible()
  const lignes = await phrase.evaluate((p) => {
    const plage = document.createRange()
    plage.selectNodeContents(p)
    const hauts = new Set([...plage.getClientRects()].filter((r) => r.height < 30).map((r) => Math.round(r.top / 8)))
    return { hauteur: p.offsetHeight, interligne: parseFloat(getComputedStyle(p).lineHeight), n: hauts.size }
  })
  expect(lignes.hauteur, JSON.stringify(lignes)).toBeLessThanOrEqual(lignes.interligne * Math.max(2, lignes.n) + 2)
})

// L92K-1 — un bilan de révision long (8 avis, 12 lignes) : la boîte « À vérifier » avait 404 px de contenu dans 270 px, et « Rester ici » /
// « Ouvrir la nouvelle version » étaient sous le bas de l'écran. La réponse de `reviser/` est servie ici, aucun devis n'est révisé.
test('Lot 92 (V3): fenêtre de révision 1440 × 900 — aucun avis coupé, une seule zone qui défile, les boutons à l’écran', async ({ page, context }) => {
  test.setTimeout(180_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await amorcerSession(page)
  const T = { timeout: 120_000 }
  const lead = await lireJson(await page.request.post(`${API_DJANGO}/crm/leads/`, {
    ...T, data: { nom: uniq('E2E bilan revision'), ville: 'Casablanca', telephone: telephoneMobileUnique(), type_installation: 'residentiel', facture_hiver: '800' },
  }), 'lead')
  const devis = await lireJson(await page.request.post(`${API_DJANGO}/ventes/devis/`, { ...T,
    data: { lead: lead.id, taux_tva: '20.00', mode_installation: 'residentiel' } }), 'devis')
  const produits = await lireJson(await page.request.get(`${API_DJANGO}/stock/produits/?page_size=200`, T), 'catalogue')
  const materiel = [/^panneau/i, /^onduleur réseau/i].map((nom) => (produits.results ?? produits).find((p) => nom.test(p.nom) && parseFloat(p.prix_vente) > 0))
  await lireJson(await page.request.post(`${API_DJANGO}/ventes/devis/${devis.id}/replace-lines/`, { ...T, data: { lignes: materiel.map((p, ordre) => ({
    produit: p.id, designation: p.nom, quantite: ordre ? '1.00' : '10.00', prix_unitaire: '5000.00', remise: '0.00', taux_tva: '20.00', type_ligne: 'produit', ordre })) } }), 'lignes')
  await lireJson(await page.request.post(`${API_DJANGO}/ventes/devis/${devis.id}/whatsapp/`, { ...T, data: {} }), 'envoi du devis')
  const avis = Array.from({ length: 8 }, (_, i) => ({ champ: `c${i}`,
    raison: `Coffret de protection AC/DC numéro ${i + 1} : gardée, à vérifier : peut faire double avec « Tableau De Protection AC/DC », gardez une seule des deux lignes.` }))
  const lignes = Array.from({ length: 12 }, (_, i) => ({ designation: `Article changé ${i + 1}`, avant: '12', apres: '18', prix_avant: '450.00', prix_apres: '416.67' }))
  await context.route(/\/ventes\/devis\/\d+\/reviser\/$/, (route) => route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({
    id: devis.id, reference: 'DEV-V3', version: 2, statut: 'brouillon',
    revision: { lignes_changees: lignes, non_appliquees: avis, total_ttc_avant: '68600.00', total_ttc_apres: '74300.00' } }) }))
  await page.goto(`/ventes/devis/${devis.id}`)
  await page.getByRole('button', { name: /Plus d'actions/ }).first().click()
  await page.getByRole('menuitem', { name: /Réviser/ }).click()
  const fenetre = page.getByRole('alertdialog')
  await expect(fenetre.getByRole('listitem')).toHaveCount(20, { timeout: 30_000 })
  await apresMiseEnPage(page)
  const mesure = await fenetre.evaluate((f) => {
    const defile = [f, ...f.querySelectorAll('*')].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1)
    const boite = (e) => { const r = e.getBoundingClientRect(); return { haut: r.top, bas: r.bottom, gauche: r.left, droite: r.right } }
    const avis = f.querySelector('[aria-label="À vérifier"]')
    return { fenetre: boite(f), boutons: [...f.querySelectorAll('button')].map(boite), nbDefile: defile.length,
      coupe: avis.scrollHeight - avis.clientHeight, large: Math.max(...[f, ...f.querySelectorAll('*')].map((e) => e.scrollWidth - e.clientWidth)) }
  })
  const trace = JSON.stringify(mesure)
  expect(mesure.boutons.length, trace).toBe(2)
  for (const b of [...mesure.boutons, mesure.fenetre]) {
    expect(b.haut, trace).toBeGreaterThanOrEqual(0)
    expect(b.bas, trace).toBeLessThanOrEqual(900)
  }
  for (const b of mesure.boutons) expect(b.bas, trace).toBeLessThanOrEqual(mesure.fenetre.bas)
  expect(mesure.coupe, trace).toBeLessThanOrEqual(1)
  expect(mesure.nbDefile, trace).toBe(1)
  // Le dernier avis et le total s'atteignent en défilant la fenêtre.
  await fenetre.locator('[data-zone="total-version"]').scrollIntoViewIfNeeded()
  await expect(fenetre.locator('[data-zone="total-version"]')).toBeInViewport()
  await fenetre.getByRole('button', { name: 'Rester ici' }).click()
})
