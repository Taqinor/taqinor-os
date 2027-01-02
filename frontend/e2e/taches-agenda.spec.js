// R2 (lane L7) — Tâches, bout en bout : L'AGENDA et « Planifier ma semaine » sur la vraie pile.
//
// Mesures faites DANS le navigateur (CSS réel) que les tests de composants (jsdom) ne voient pas :
//   · R2-104 — sur iPhone (tactile), la case d'un bloc horaire est un rond, pas une pilule de 44 px ;
//   · R2-107 / R2-108 / R2-110 / R2-111 — la grille au clavier, Planifier ma semaine et la vue Jour au bureau, le libellé
//     « Toute la journée ».
//
// Chaque test repart d'un compte effacé (`reinitialiser`) et crée ses propres tâches (titres uniques).
import { test, expect } from '@playwright/test'
import { creerTaches, jourServeur, lireTache, ouvrirEcran, reinitialiser, titreUnique } from './taches-aides'

const IPHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
const plusJours = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
/** Le lundi de la semaine SUIVANTE (serveur) : sept jours à venir, sans ligne « maintenant ». */
async function lundiProchain(page) {
  const jour = await jourServeur(page)
  return plusJours(jour, 7 - ((new Date(`${jour}T00:00:00Z`).getUTCDay() + 6) % 7))
}
const BUREAU = { viewport: { width: 1440, height: 900 } }

test.describe('Tâches — l\'Agenda sur iPhone (tactile)', () => {
  test.use(IPHONE)

  test('R2-104 — la case d\'un bloc horaire est un rond (≤ 20 px), la cible tactile reste de 44 px', async ({ page }) => {
    await reinitialiser(page)
    const jour = await jourServeur(page)
    const titre = titreUnique('Appeler le fournisseur')
    await creerTaches(page, [titre], { jour_prevu: jour, heure_debut: '10:00', estimation_minutes: 60 })
    await ouvrirEcran(page, '/taches/agenda?vue=jour', 'agenda')
    const caseBloc = page.getByRole('checkbox', { name: `Fait : ${titre}` })
    await expect(caseBloc).toBeVisible()
    const rond = await caseBloc.boundingBox()
    expect(rond.height, 'hauteur de la case').toBeLessThanOrEqual(20)
    expect(rond.width, 'largeur de la case').toBeLessThanOrEqual(20)
    // la zone qui répond au doigt (pseudo-élément `::after`) reste de 44 × 44 : on la lit dans le style calculé
    const cible = await caseBloc.evaluate((el) => {
      const s = getComputedStyle(el, '::after')
      return { w: parseFloat(s.width), h: parseFloat(s.height) }
    })
    expect(cible.w).toBeGreaterThanOrEqual(44)
    expect(cible.h).toBeGreaterThanOrEqual(44)
  })

  test('R2-111 — « Toute la journée » tient sur UNE ligne, dans la gouttière', async ({ page }) => {
    await reinitialiser(page)
    const jour = await jourServeur(page)
    // une tâche prévue aujourd'hui, à échéance DEMAIN : demain, « Toute la journée » porte sa puce « · échéance »
    const demain = new Date(`${jour}T12:00:00Z`)
    demain.setUTCDate(demain.getUTCDate() + 1)
    await creerTaches(page, [titreUnique('Envoyer le devis')], { jour_prevu: jour, echeance: demain.toISOString().split('T')[0] })
    await ouvrirEcran(page, '/taches/agenda?vue=a-venir', 'agenda')
    const libelle = page.locator('.ag-tj-label').first()
    await expect(libelle).toBeVisible()
    const boite = await libelle.boundingBox()
    expect(boite.height, 'une seule ligne de 0,75 rem').toBeLessThan(24)
    expect(boite.x, 'dans la gouttière, jamais hors de l\'écran').toBeGreaterThanOrEqual(0)
  })

  test('§2.8 — tenir un bloc au doigt le choisit, le créneau touché ensuite le déplace, puis sa durée se touche', async ({ page }) => {
    await reinitialiser(page)
    const jour = await jourServeur(page)
    const titre = titreUnique('Passer chez le fournisseur')
    const [tache] = await creerTaches(page, [titre], { jour_prevu: jour, heure_debut: '10:00', estimation_minutes: 60 })
    await ouvrirEcran(page, `/taches/agenda?vue=jour&jour=${jour}`, 'agenda')
    const bloc = page.locator(`[data-bloc="${tache.id}"]`)
    await bloc.scrollIntoViewIfNeeded()
    const b = await bloc.boundingBox()
    const cdp = await page.context().newCDPSession(page)
    const doigt = [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }]
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: doigt })
    // le bandeau paraît quand l'appui long est reconnu, doigt encore posé : c'est lui qu'on attend avant de lever
    await expect(page.getByText(`Touche un créneau pour déplacer ${titre}`)).toBeVisible()
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(page.getByText(`Touche un créneau pour déplacer ${titre}`)).toBeVisible()
    await page.getByRole('button', { name: 'Placer à 13:00' }).tap()
    await expect.poll(async () => (await lireTache(page, tache.id)).heure_debut).toMatch(/^13:00/)
    await page.getByRole('group', { name: `Durée de ${titre}` }).getByRole('radio', { name: '2 h' }).tap()
    await expect.poll(async () => (await lireTache(page, tache.id)).estimation_minutes).toBe(120)
  })
})

test.describe('Tâches — l\'Agenda au bureau', () => {
  test.use(BUREAU)

  test('R2-110 — vue Jour : en-tête court, la grille commence haut (07:00 sous 360 px, 575 px avant)', async ({ page }) => {
    await reinitialiser(page)
    const jour = await jourServeur(page)
    await creerTaches(page, [titreUnique('Relire le contrat')], { jour_prevu: jour })
    await ouvrirEcran(page, '/taches/agenda?vue=jour', 'agenda')
    const sept = page.locator('.agenda-heures > div').first()
    await expect(sept).toHaveText('07:00')
    const boite = await sept.boundingBox()
    // Un samedi ou un jour férié, le bandeau « Jour non travaillé » s'ajoute au-dessus de la grille :
    // sa hauteur ne compte pas dans l'en-tête que ce test mesure (le test ne dépend plus du jour où il tourne).
    const repos = page.getByText('Jour non travaillé', { exact: true }).first()
    const bandeau = (await repos.isVisible()) ? (await repos.boundingBox()).height : 0
    expect(boite.y - bandeau, 'la grille commence haut').toBeLessThan(360)
    // les vues et la navigation sont UNE ligne
    const vues = await page.locator('.ag-vues').boundingBox()
    const nav = await page.locator('.ag-nav').boundingBox()
    expect(Math.abs(vues.y - nav.y), 'vues et navigation sur la même ligne').toBeLessThan(30)
  })

  test('R2-108 / R3-122 — Planifier ma semaine : sept jours sur UNE rangée, colonnes d\'au moins 100 px, panneau ≤ 360 px, aucun débordement horizontal', async ({ page }) => {
    await reinitialiser(page)
    const jour = await jourServeur(page)
    await creerTaches(page, [titreUnique('Commander les rails'), titreUnique('Envoyer le devis')], { jour_prevu: jour })
    await ouvrirEcran(page, '/taches/agenda?vue=semaine&placer=1', 'agenda')
    await expect(page.getByRole('list', { name: 'Jours de la semaine' })).toBeVisible()
    const colonnes = await page.locator('.ag-planifier .ag-pj-place:not(.repos)').evaluateAll(
      (els) => els.map((e) => Math.round(e.getBoundingClientRect().width)))
    expect(colonnes.length, 'des jours travaillés sont affichés').toBeGreaterThan(0)
    // sept jours sur une rangée à 1440 : ~127 px par jour ouvré (la 2e rangée de R2-108 laissait sam./dim. sous la ligne)
    for (const largeur of colonnes) expect(largeur, 'largeur d\'une colonne').toBeGreaterThanOrEqual(100)
    const hauts = await page.locator('.ag-planifier .ag-pj-place').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)))
    expect(hauts, 'les sept jours sont sur la même rangée').toHaveLength(7)
    expect(Math.max(...hauts) - Math.min(...hauts), 'même ligne de haut en bas').toBeLessThanOrEqual(2)
    const panneau = await page.locator('.ag-planifier .ag-aside').boundingBox()
    expect(panneau.width, 'panneau « À placer »').toBeLessThanOrEqual(360)
    const deborde = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
    expect(deborde, 'aucun défilement horizontal de la page').toBe(false)
  })

  test('R3-120 — Semaine : colonnes ≥ 120 px, deux tâches à la même heure côte à côte sans se recouvrir', async ({ page }) => {
    await reinitialiser(page)
    const jour = await jourServeur(page)
    const [a, b] = await creerTaches(page, [titreUnique('Envoyer le devis'), titreUnique('Appeler le fournisseur')],
      { jour_prevu: jour, heure_debut: '10:00', estimation_minutes: 60 })
    await ouvrirEcran(page, '/taches/agenda?vue=semaine', 'agenda')
    const blocA = page.locator(`.semaine [data-bloc="${a.id}"]`)
    const blocB = page.locator(`.semaine [data-bloc="${b.id}"]`)
    await expect(blocA).toBeVisible()
    await expect(blocB).toBeVisible()
    const colonnes = await page.locator('.semaine .ag-colonne:not(.repos-col)').evaluateAll(
      (els) => els.map((e) => Math.round(e.getBoundingClientRect().width)))
    expect(colonnes.length, 'des jours travaillés sont affichés').toBeGreaterThan(0)
    for (const largeur of colonnes) expect(largeur, 'largeur d\'une colonne de jour ouvré').toBeGreaterThanOrEqual(120)
    const [boiteA, boiteB] = [await blocA.boundingBox(), await blocB.boundingBox()]
    expect(boiteA.width, 'une voie lisible').toBeGreaterThanOrEqual(50)
    expect(boiteB.width, 'la même largeur que sa voisine').toBeGreaterThanOrEqual(50)
    expect(Math.abs(boiteA.width - boiteB.width), 'deux voies égales').toBeLessThanOrEqual(3)
    const cote = boiteA.x + boiteA.width <= boiteB.x + 1 || boiteB.x + boiteB.width <= boiteA.x + 1
    expect(cote, 'côte à côte, jamais l\'une sur l\'autre').toBe(true)
    const deborde = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
    expect(deborde, 'aucun défilement horizontal de la page').toBe(false)
  })

  test('R3-120 — Semaine : « À placer (n) » ouvre un panneau (Échap le referme) et une tâche GLISSÉE dessus se pose sur le créneau', async ({ page }) => {
    await reinitialiser(page)
    const jour = await jourServeur(page)
    const titre = titreUnique('Relire le contrat')
    const [tache] = await creerTaches(page, [titre], { jour_prevu: jour })
    await ouvrirEcran(page, '/taches/agenda?vue=semaine', 'agenda')
    const volet = page.locator('.ag-corps-semaine .ag-aside')
    await expect(volet).toBeHidden() // 1440 px : le panneau est replié
    const bouton = page.getByRole('button', { name: /^À placer \(\d+\)$/ })
    await bouton.click()
    await expect(volet).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(volet).toBeHidden()
    // le glisser : le premier jour de la semaine (jamais sous le panneau, qui s'ouvre à droite), sur une heure pleine
    // VISIBLE panneau ouvert (couture L7 : « 15:00 » en dur dépendait de l'heure du passage — la grille se place sur
    // « maintenant » ; à 17:17, 15:00 était hors de vue et le glisser faisait défiler la page, le panneau avec)
    await bouton.click()
    await expect(volet).toBeVisible()
    const colonne = page.locator('.semaine .ag-colonne').first()
    const jourCible = await colonne.getAttribute('data-jour')
    const minutes = await colonne.evaluate((c) => {
      const vus = [...c.querySelectorAll('.ag-creneau-vide[data-m]')].filter((e) => {
        const b = e.getBoundingClientRect()
        return Number(e.dataset.m) % 60 === 0 && b.top >= 0 && b.bottom <= window.innerHeight
      })
      return vus.length ? Number(vus[Math.floor(vus.length / 2)].dataset.m) : null
    })
    expect(minutes, 'une heure pleine visible dans la colonne').not.toBeNull()
    const creneau = colonne.locator(`.ag-creneau-vide[data-m="${minutes}"]`)
    const reponse = page.waitForResponse((r) => /\/taches\/\d+\/planifier\//.test(r.url()) && r.request().method() === 'POST')
    await volet.getByRole('button', { name: new RegExp(titre) }).dragTo(creneau)
    expect((await reponse).ok(), 'planifier/ répond').toBeTruthy()
    const posee = await lireTache(page, tache.id)
    expect(posee.jour_prevu, 'le jour de la colonne déposée').toBe(jourCible)
    expect(posee.heure_debut, 'l\'heure du créneau déposé').toMatch(new RegExp(`^${String(minutes / 60).padStart(2, '0')}:00`))
  })

  test('R2-107 — mode « placer » : Tab atteint le menu en moins de 15 arrêts (un seul arrêt pour la grille)', async ({ page }) => {
    await reinitialiser(page)
    const jour = await jourServeur(page)
    const titre = titreUnique('Appeler le fournisseur')
    await creerTaches(page, [titre], { jour_prevu: jour })
    await ouvrirEcran(page, '/taches/agenda?vue=jour', 'agenda')
    await page.getByRole('button', { name: new RegExp(titre) }).first().click() // dans « À placer »
    const arrets = await page.evaluate(() => document.querySelectorAll('.grille-agenda .ag-creneau-vide:not([tabindex="-1"])').length)
    expect(arrets, 'un seul arrêt de Tab dans la grille').toBe(1)
  })

  /** Glisse `de` vers `vers` à la souris réelle (le glisser natif du navigateur), lâché à `y` px du haut de la cible. */
  const glisser = (de, vers, y) => de.dragTo(vers, { sourcePosition: { x: 30, y: 8 }, targetPosition: { x: 40, y } })

  test('§1.7 / TT-62 — Semaine à la souris : changer de jour et d\'heure, tirer le bas, passer « Toute la journée » et en revenir', async ({ page }) => {
    await reinitialiser(page)
    const lundi = await lundiProchain(page)
    const [mardi, mercredi] = [plusJours(lundi, 1), plusJours(lundi, 2)]
    const [tache] = await creerTaches(page, [titreUnique('Monter la structure')], { jour_prevu: mardi, heure_debut: '10:00', estimation_minutes: 60 })
    await ouvrirEcran(page, `/taches/agenda?vue=semaine&jour=${lundi}`, 'agenda')
    const bloc = page.locator(`.semaine [data-bloc="${tache.id}"]`)
    const colonne = page.locator(`.semaine .ag-colonne[data-jour="${mercredi}"]`)
    await expect(bloc).toBeVisible()
    const heure = await colonne.evaluate((c) => c.getBoundingClientRect().height / 14)
    await glisser(bloc, colonne, heure * 5 + 8) // 07:00 + 5 h
    await expect.poll(async () => { const t = await lireTache(page, tache.id); return `${t.jour_prevu} ${t.heure_debut?.slice(0, 5)}` }).toBe(`${mercredi} 12:00`)

    await expect(page.getByText('Placée à 12:00').first()).toBeVisible()
    const b = await bloc.boundingBox()
    await page.mouse.move(b.x + b.width / 2, b.y + b.height - 3)
    await page.mouse.down()
    await page.mouse.move(b.x + b.width / 2, b.y + b.height - 3 + heure, { steps: 6 })
    await expect(bloc.locator('.ag-etirer')).toHaveAttribute('data-duree', '2 h')
    await page.mouse.up()
    await expect.poll(async () => (await lireTache(page, tache.id)).estimation_minutes).toBe(120)
    expect((await bloc.boundingBox()).height, 'le bloc garde sa nouvelle hauteur').toBeGreaterThan(b.height + heure * 0.9)

    const caseJeudi = page.locator(`.semaine [data-journee="${plusJours(lundi, 3)}"]`)
    await glisser(bloc, caseJeudi, 8)
    await expect.poll(async () => { const t = await lireTache(page, tache.id); return `${t.jour_prevu} ${t.heure_debut}` }).toBe(`${plusJours(lundi, 3)} null`)
    await expect(bloc).toHaveCount(0)
    await caseJeudi.locator('.ag-tj-tache').dragTo(colonne.locator('.ag-creneau-vide[data-m="540"]')) // visible sans défiler
    await expect.poll(async () => { const t = await lireTache(page, tache.id); return `${t.jour_prevu} ${t.heure_debut?.slice(0, 5)} ${t.estimation_minutes}` })
      .toBe(`${mercredi} 09:00 120`)
  })

  test('une tâche qui passe minuit : sa suite le lendemain, dite dans « Toute la journée » ; glissée, elle garde sa durée', async ({ page }) => {
    await reinitialiser(page)
    const lundi = await lundiProchain(page)
    const [mardi, mercredi] = [plusJours(lundi, 1), plusJours(lundi, 2)]
    const titre = titreUnique('Basculer le serveur')
    const [tache] = await creerTaches(page, [titre], { jour_prevu: mardi, heure_debut: '23:00', estimation_minutes: 120 })
    await ouvrirEcran(page, `/taches/agenda?vue=semaine&jour=${lundi}`, 'agenda')
    await expect(page.locator(`.semaine [data-journee="${mercredi}"]`).getByText(`${titre} · jusqu'à 01:00`)).toBeVisible()
    const bloc = page.locator(`.semaine .ag-colonne[data-jour="${mardi}"] [data-bloc="${tache.id}"]`)
    await bloc.scrollIntoViewIfNeeded()
    const colonne = page.locator(`.semaine .ag-colonne[data-jour="${mercredi}"]`)
    const heure = await colonne.evaluate((c) => c.getBoundingClientRect().height / 17) // la grille va de 07:00 à 24:00
    await glisser(bloc, colonne, heure * 15 + 8)
    await expect.poll(async () => { const t = await lireTache(page, tache.id); return `${t.jour_prevu} ${t.heure_debut?.slice(0, 5)} ${t.estimation_minutes}` })
      .toBe(`${mercredi} 22:00 120`)
    await expect(page.locator(`.semaine [data-journee="${plusJours(lundi, 3)}"]`).getByText(titre)).toHaveCount(0) // finie à minuit pile
  })
})
