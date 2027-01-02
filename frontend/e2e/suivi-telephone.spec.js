// L5S-251 — le suivi commercial au téléphone (390 × 844) : la page ne défile pas de côté, et le dernier
// onglet des périodes (« 7 derniers jours ») s'amène à l'écran et se clique. Aucune donnée créée : les
// onglets existent que la file soit vide ou non.
import { readFileSync } from 'node:fs'
import { expect, test as base } from '@playwright/test'
import { ciblesFautives, contratSuivi, lisibilite, simulerSuivi, testSessionFraiche as test } from './helpers'

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

async function ouvrir(page, chemin) {
  await page.goto(chemin)
  // Au téléphone le cadre de l'ERP reste : son titre, puis la coque du suivi.
  await expect(page.locator('.header-title')).toBeVisible()
  await expect(page.locator('.cs-coque')).toBeVisible()
  await page.waitForLoadState('networkidle').catch(() => {})
}

async function pasDeDefilementDeCote(page, chemin) {
  const depasse = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(depasse, `défilement de côté sur ${chemin}`).toBeLessThanOrEqual(0)
}

test('suivi au téléphone : le cockpit ne défile pas de côté', async ({ page }) => {
  await ouvrir(page, '/crm/cockpit')
  await pasDeDefilementDeCote(page, '/crm/cockpit')
})

test('suivi au téléphone : « 7 derniers jours » s’atteint sans que la page défile de côté', async ({ page }) => {
  await ouvrir(page, '/crm/relances')
  await pasDeDefilementDeCote(page, '/crm/relances')
  const onglet = page.getByRole('tab', { name: '7 derniers jours' })
  await onglet.scrollIntoViewIfNeeded()
  await expect(onglet).toBeInViewport()
  await onglet.click()
  await expect(onglet).toHaveAttribute('aria-selected', 'true')
  await pasDeDefilementDeCote(page, '/crm/relances')
})

test('suivi au téléphone : les quatre périodes sont entières à l’écran, sans les faire défiler', async ({ page }) => {
  await ouvrir(page, '/crm/relances')
  const onglets = page.locator('[role="tab"][aria-controls="suivi-liste"]')
  await expect(onglets).toHaveCount(4)
  for (const onglet of await onglets.all()) {
    // ratio 1 : l'onglet tient tout entier dans l'écran, son libellé n'est pas coupé par le bord.
    await expect(onglet).toBeInViewport({ ratio: 1 })
    const boite = await onglet.boundingBox()
    expect(boite.height).toBeGreaterThanOrEqual(44)
  }
})

// ── Les mesures, sur une file simulée (`simulerSuivi`) : mêmes lignes partout, jamais une base vide. ──────────
const bureau = { storageState: { cookies: [], origins: [] }, serviceWorkers: 'block', isMobile: false, hasTouch: false }
const telephone = { ...bureau, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
const ECRANS = ['/crm/relances', '/crm/cockpit']
const lignes = (page) => page.locator('.cs-file li[data-ligne]')

async function monter(page, chemin, options) {
  const api = await simulerSuivi(page, options)
  await page.goto(chemin)
  if (!options?.tenir) await expect(lignes(page)).toHaveCount(10)
  return api
}
const tailler = (page, width, height = 900) => page.setViewportSize({ width, height })
// La file posée : plus rien ne bouge (polices, pièces au-dessus) entre deux mesures.
async function poser(page) {
  await page.evaluate(() => document.fonts.ready)
  let avant = null
  await expect.poll(async () => {
    const haut = (await page.locator('.cs-file li').first().boundingBox())?.y
    const pareil = haut === avant
    avant = haut
    return pareil
  }, { intervals: [250] }).toBe(true)
}
const boites = (page) => page.locator('.cs-file li[data-ligne] > .cs-ligne__rang').evaluateAll((rangs) => rangs.map((e) => {
  const r = e.getBoundingClientRect()
  return { haut: r.top, bas: r.bottom, hauteur: r.height }
}))
const debord = (page) => page.evaluate(() => Math.max(
  document.documentElement.scrollWidth - document.documentElement.clientWidth,
  ...[...document.querySelectorAll('.cs-corps')].map((e) => e.scrollWidth - e.clientWidth),
))
// Un nom ou une heure que le bord de la ligne coupe (le nom de quarante lettres est sur la dernière ligne). Les mots
// « lus seulement » ne comptent pas.
const coupes = (page) => page.locator('.cs-file .cs-ligne__nom, .cs-file .cs-ligne__quand').evaluateAll((es) => es.filter((e) => {
  const tete = e.closest('.cs-ligne__texte').getBoundingClientRect()
  const marche = document.createTreeWalker(e, NodeFilter.SHOW_TEXT)
  while (marche.nextNode()) {
    const noeud = marche.currentNode
    if (noeud.parentElement.closest('.sr-only')) continue
    const texte = document.createRange()
    texte.selectNodeContents(noeud)
    const t = texte.getBoundingClientRect()
    if (t.right > tete.right + 1 || t.bottom > tete.bottom + 1) return true
  }
  return e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible'
}).map((e) => e.textContent))
// Les boutons dorés visibles, panneaux compris : un fond doré, ou le bouton principal de l'ERP.
const dores = (page, zone = '.cs-coque') => page.locator(zone).first().evaluate((zone) => [...zone.querySelectorAll('button, a')].filter((e) => {
  if (!e.getClientRects().length) return false
  return /(^|\s)bg-primary(\s|$)/.test(e.className) || /gradient/.test(getComputedStyle(e).backgroundImage)
}).map((e) => e.textContent.trim()))

base.describe('suivi : les mesures au bureau', () => {
  base.use(bureau)

  for (const chemin of ECRANS) {
    base(`L5S-134 ${chemin} : la première ligne entière tient sous 320 px à 1440 x 900 et à 1279`, async ({ page }) => {
      await tailler(page, 1440)
      await monter(page, chemin)
      for (const largeur of [1440, 1279]) {
        await tailler(page, largeur)
        await poser(page)
        expect((await boites(page))[0].bas, `bas de la première ligne à ${largeur}`).toBeLessThanOrEqual(320)
      }
    })

    base(`L5S-138 L5S-139 L5S-211 ${chemin} : lignes de 64 px, gestes alignés, aucun défilement de côté`, async ({ page }) => {
      await tailler(page, 1440)
      await monter(page, chemin)
      for (const largeur of [1280, 1366, 1440, 1920]) {
        await tailler(page, largeur)
        await poser(page)
        const rangs = await boites(page)
        expect(Math.max(...rangs.map((r) => r.hauteur)), `hauteur des lignes à ${largeur}`).toBeLessThanOrEqual(64.5)
        // Trois couleurs de texte et deux fonds au plus par ligne, la pastille de retard à part.
        const teintes = await lignes(page).evaluateAll((lis) => lis.map((li) => {
          const vus = [li, ...li.querySelectorAll('*')].filter((e) => e.getClientRects().length && !e.closest('.cs-pastille, svg'))
          const ecrit = (e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
          const de = (es, prop) => [...new Set(es.map((e) => getComputedStyle(e)[prop]))]
          return { textes: de(vus.filter(ecrit), 'color'), fonds: de(vus, 'backgroundColor').filter((c) => c !== 'rgba(0, 0, 0, 0)') }
        }))
        for (const t of teintes) {
          expect(t.textes.length, `couleurs de texte à ${largeur} : ${t.textes}`).toBeLessThanOrEqual(3)
          expect(t.fonds.length, `fonds à ${largeur} : ${t.fonds}`).toBeLessThanOrEqual(2)
        }
        if (largeur === 1440) expect(rangs.filter((r) => r.bas <= 900).length, 'lignes entières à 1440 x 900').toBeGreaterThanOrEqual(7)
        expect(await debord(page), `défilement de côté à ${largeur}`).toBeLessThanOrEqual(0)
        // Chaque colonne de gestes commence au même endroit sur toutes les lignes.
        const colonnes = await lignes(page).evaluateAll((lis) => lis.map((li) => [...li.querySelectorAll('.cs-ligne__gestes > *')].map((g) => Math.round(g.getBoundingClientRect().left))))
        for (const c of colonnes) expect(c, `colonnes de gestes à ${largeur}`).toEqual(colonnes[0])
        expect(await coupes(page), `nom ou heure coupés à ${largeur}`).toEqual([])
      }
    })

    for (const [width, height] of [[1440, 900], [390, 844]]) {
      base(`L5S-174 ${chemin} ${width} x ${height} : 0 px entre la ligne grise et la première ligne`, async ({ page }) => {
        await tailler(page, width, height)
        const { lacher } = await monter(page, chemin, { tenir: true })
        await expect(page.locator('[data-testid="file-chargement"] li').first()).toBeVisible()
        await poser(page)
        const gris = (await page.locator('[data-testid="file-chargement"] li').first().boundingBox()).y
        lacher()
        await expect(lignes(page)).toHaveCount(10)
        await poser(page)
        expect(Math.abs((await boites(page))[0].haut - gris), 'décalage de la première ligne').toBeLessThanOrEqual(0.5)
      })
    }
  }

  base('L5S-211 l’équipe et le contrôle : aucun défilement de côté de 1280 à 1920', async ({ page }) => {
    await simulerSuivi(page)
    for (const [chemin, repere] of [['/crm/cockpit-equipe', 'equipe-jour-total'], ['/crm/cockpit?vue=controle', 'controle-page']]) {
      await page.goto(chemin)
      await expect(page.getByTestId(repere)).toBeVisible()
      for (const largeur of [1280, 1366, 1440, 1920]) {
        await tailler(page, largeur)
        await expect.poll(() => debord(page), { message: `${chemin} à ${largeur}` }).toBeLessThanOrEqual(0)
      }
    }
  })

  base('L5S-161 une valeur identique a la même hauteur dans les cartes du contrôle ; fermer garde la ligne et le défilement', async ({ page }) => {
    await tailler(page, 1440)
    await monter(page, '/crm/cockpit')
    await poser(page)
    await lignes(page).nth(6).locator('.cs-ligne__phrase').focus()
    await expect(lignes(page).nth(6)).toHaveAttribute('aria-current', 'true')
    const corps = page.locator('.cs-corps')
    await corps.evaluate((e) => { e.scrollTop = 120 })
    const avant = await corps.evaluate((e) => e.scrollTop)
    await page.getByRole('button', { name: 'Ouvrir le contrôle' }).click()
    await expect(page.getByTestId('controle-page')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('controle-page')).toHaveCount(0)
    await expect(lignes(page).nth(6)).toHaveAttribute('aria-current', 'true')
    expect(await corps.evaluate((e) => e.scrollTop)).toBe(avant)
    await page.goto('/crm/cockpit?vue=controle')
    const cartes = page.locator('.cs-controle__tete > *')
    await expect(cartes).toHaveCount(4)
    const hauts = await page.locator('.cs-controle__tete .cs-nuit__nombre, .cs-controle__tete .cs-controle__nombre').evaluateAll((es) => es.map((e) => Math.round(e.getBoundingClientRect().height)))
    const boitesCartes = await cartes.evaluateAll((es) => es.map((e) => Math.round(e.getBoundingClientRect().height)))
    expect(new Set(boitesCartes).size, `hauteurs des cartes ${boitesCartes}, des nombres ${hauts}`).toBe(1)
  })

  base('L5S-155 pendant l’appel, 1440 x 900 : script entier ouvert, composer et noter sans défiler, aucun doré', async ({ page }) => {
    await tailler(page, 1440)
    await monter(page, '/crm/relances')
    await poser(page)
    await lignes(page).first().getByRole('button', { name: 'Appeler' }).click()
    await expect(page.getByTestId('issues-appel')).toBeVisible()
    await expect(page.locator('.cs-appel__zone [data-testid^="question-appel-"]').first()).toBeAttached()
    for (const nom of [/^Composer le numéro/, /^Pas de réponse/, /^Fermer sans noter/]) {
      await expect(page.getByTestId('issues-appel').getByText(nom).first()).toBeInViewport({ ratio: 1 })
    }
    expect(await dores(page)).toEqual([])
  })
})

base.describe('suivi : les mesures au téléphone', () => {
  base.use(telephone)

  for (const chemin of ECRANS) {
    base(`L5S-134 L5S-176 ${chemin} : première ligne sous 420 px, quatre lignes, un seul doré, rien de côté`, async ({ page }) => {
      await monter(page, chemin)
      await poser(page)
      expect((await boites(page))[0].bas, 'bas de la première ligne').toBeLessThanOrEqual(420)
      expect(await debord(page), 'défilement de côté').toBeLessThanOrEqual(0)
      expect(await dores(page), 'boutons dorés').toHaveLength(1)
      expect(await coupes(page), 'nom ou heure coupés').toEqual([])
      await page.locator('.cs-file').evaluate((e) => e.scrollIntoView({ block: 'start' }))
      const bas = await page.evaluate(() => {
        const barre = document.querySelector('.cs-onglets-bas, .mobile-tabbar, nav[class*="tabbar"]')
        return barre ? barre.getBoundingClientRect().top : window.innerHeight
      })
      expect((await boites(page)).filter((r) => r.haut >= 0 && r.bas <= bas).length, 'lignes entières').toBeGreaterThanOrEqual(4)
    })
  }

  // L5S-176 — un nom démesuré ne repousse pas la première ligne : pliée, elle en montre deux lignes ; touchée, tout.
  for (const chemin of ECRANS) {
    base(`L5S-176 ${chemin} : un nom très long laisse la première ligne sous 420 px, et se lit entier une fois la ligne touchée`, async ({ page }) => {
      await monter(page, chemin)
      const nom = lignes(page).first().locator('.cs-ligne__nom')
      await nom.evaluate((e) => { e.textContent = 'Société Anonyme des Établissements Industriels et Agricoles du Grand Sud, Agence de la Côte' })
      await poser(page)
      expect((await boites(page))[0].bas, 'bas de la première ligne').toBeLessThanOrEqual(420)
      expect(await nom.evaluate((e) => e.scrollHeight > e.clientHeight), 'nom plié sur deux lignes').toBe(true)
      await lignes(page).first().locator('.cs-ligne__phrase').click()
      expect(await nom.evaluate((e) => e.scrollHeight > e.clientHeight), 'nom entier une fois la ligne touchée').toBe(false)
    })
  }

  // L5S-187 — le passage d'étape causé par le geste, tel que le serveur le sert (exemple du contrat).
  const { passage } = JSON.parse(readFileSync(new URL('../../backend/django_core/apps/crm/contract_samples/relance_etape_v2.json', import.meta.url), 'utf8'))
    .ajout_l5s088_passage.exemple
  for (const chemin of ECRANS) {
    base(`L5S-187 ${chemin} : le bandeau du passage se lit entier, « Annuler » fait 44 px à 8 px de ses voisins`, async ({ page }) => {
      const { etapes } = await monter(page, chemin)
      await poser(page)
      const id = Number(await lignes(page).first().getAttribute('data-ligne'))
      etapes.find((e) => e.id === id).passage = passage
      await lignes(page).first().locator('.cs-geste[data-code="pasjoint"]').click()
      const bandeau = page.getByTestId('bandeau-geste')
      await expect(bandeau).toContainText('a fait passer la fiche de «')
      await expect(bandeau).toContainText(`(${passage.raison})`)
      const annuler = bandeau.getByRole('button', { name: 'Annuler', exact: true })
      await expect(annuler).toBeInViewport({ ratio: 1 })
      await posee(page)
      const boite = await annuler.boundingBox()
      expect(boite.width, 'largeur de « Annuler »').toBeGreaterThanOrEqual(44)
      expect(boite.height, 'hauteur de « Annuler »').toBeGreaterThanOrEqual(44)
      // Dans le bandeau : 0 cible sous 44 px, 0 écart sous 8 px.
      expect((await ciblesFautives(page, '.cs-dernier')).fautes).toEqual([])
      // Hors du bandeau : « Annuler » est à 8 px de son bord, et rien (barre du bas comprise) ne le recouvre.
      const mesure = await annuler.evaluate((e) => {
        const b = e.getBoundingClientRect()
        const c = e.closest('.cs-dernier').getBoundingClientRect()
        const points = [[b.left + b.width / 2, b.top + b.height / 2], [b.left + b.width / 2, b.top + 2], [b.left + b.width / 2, b.bottom - 2], [b.left + 12, b.top + b.height / 2], [b.right - 12, b.top + b.height / 2]]
        return {
          marge: Math.min(b.left - c.left, c.right - b.right, b.top - c.top, c.bottom - b.bottom),
          couvert: points.filter(([x, y]) => !e.contains(document.elementFromPoint(x, y))).length,
        }
      })
      expect(mesure.marge, 'écart au bord du bandeau').toBeGreaterThanOrEqual(7.9)
      expect(mesure.couvert, 'points de « Annuler » recouverts').toBe(0)
      expect(await debord(page), 'défilement de côté').toBeLessThanOrEqual(0)
      const coupe = await bandeau.locator('.cs-dernier__texte').evaluate((e) => {
        const texte = document.createRange()
        texte.selectNodeContents(e)
        const t = texte.getBoundingClientRect()
        const c = e.closest('.cs-dernier').getBoundingClientRect()
        return e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1
          || t.left < c.left || t.right > c.right + 0.5 || t.top < c.top || t.bottom > c.bottom + 0.5 || c.top < 0 || c.bottom > window.innerHeight
      })
      expect(coupe, 'texte du bandeau coupé').toBe(false)
    })
  }

  for (const chemin of ECRANS) {
    base(`L5S-187 L5S-145 ${chemin} : une issue notée dans le panneau d’appel, « Annuler » est à l’écran et la ligne suivante n’est pas couverte`, async ({ page }) => {
      await monter(page, chemin)
      await poser(page)
      // Une autre ligne restée ouverte ne chasse pas le bandeau sous la file.
      await lignes(page).nth(3).locator('.cs-ligne__phrase').click()
      for (const issue of [/^Pas de réponse/, /^Client joint/]) {
        // Par son numéro : pendant l'appel, la ligne n'a plus le bouton qui la ferait retrouver.
        const id = await lignes(page).filter({ has: page.locator('.cs-geste[data-code="appeler"]') }).first().getAttribute('data-ligne')
        const ligne = page.locator(`.cs-file li[data-ligne="${id}"]`)
        await ligne.locator('.cs-ligne__phrase').click()
        await ligne.getByRole('button', { name: /Script d/ }).click()
        await ligne.getByTestId('issues-appel').getByRole('button', { name: issue }).click()
        const bandeau = page.getByTestId('bandeau-geste')
        await expect(bandeau).toBeVisible()
        await posee(page)
        // Le repli de la ligne faite, puis la place rendue à la suivante : une autre ligne est marquée, et plus rien ne bouge.
        await expect(page.locator('.cs-file li[data-marquee]')).not.toHaveAttribute('data-ligne', id)
        await expect.poll(() => page.evaluate(() => new Promise((fini) => {
          const haut = () => document.querySelector('.cs-file li[data-marquee]').getBoundingClientRect().top
          const avant = haut()
          let images = 0
          const voir = () => { images += 1; if (images < 12) requestAnimationFrame(voir); else fini(Math.abs(haut() - avant)) }
          requestAnimationFrame(voir)
        }))).toBe(0)
        await expect(bandeau.getByRole('button', { name: 'Annuler', exact: true })).toBeInViewport({ ratio: 1 })
        const couvre = await page.evaluate(() => {
          const b = document.querySelector('.cs-dernier').getBoundingClientRect()
          const l = document.querySelector('li[data-marquee] > .cs-ligne__rang').getBoundingClientRect()
          return { couvre: Math.round(Math.min(b.bottom, l.bottom) - Math.max(b.top, l.top)), haut: l.top >= 0 && l.top < window.innerHeight }
        })
        expect(couvre.couvre, 'px de la ligne marquée sous le bandeau').toBeLessThanOrEqual(0)
        expect(couvre.haut, 'ligne marquée à l’écran').toBe(true)
      }
    })
  }

  base('L5S-176 noms longs, étapes longues, motif d’une étape arrêtée : 140 px au plus par ligne pliée', async ({ page }) => {
    const { etapes } = await simulerSuivi(page)
    const long = { lead_nom: 'Client Essai Société De Distribution Et De Négoce Général Du Sud', libelle: 'Rappeler le client : il attendait le devis corrigé depuis lundi, avant la visite technique gratuite' }
    for (const i of [1, 2, 4, 5, 7, 8]) Object.assign(etapes[i], long)
    Object.assign(etapes[2], { jours_ouvres_retard: 0 })
    Object.assign(etapes[7], { rappel_convenu_le: etapes.jour })
    Object.assign(etapes[5], {
      statut: 'annulee', statut_libelle: 'Annulée (moteur)', traite_le: etapes[5].due_at, traite_par_nom: 'commerciale',
      annulation: { possible: false, motif: 'Cette étape a été arrêtée par le moteur : elle ne se rouvre pas depuis le suivi. Seule une nouvelle étape reprend le suivi de cette fiche, à la date que vous choisirez.' },
    })
    await page.goto('/crm/relances')
    await expect(lignes(page).filter({ has: page.locator('.cs-ligne__motif') })).toHaveCount(1)
    await poser(page)
    // La seule ligne qui dit la suite de « Pas joint » pour toute la file (L5S-142) porte sa phrase en plus.
    const hautes = await lignes(page).evaluateAll((l) => l.map((e) => Math.round(e.getBoundingClientRect().height - (e.querySelector(':scope > .cs-ligne__effet')?.offsetHeight ?? 0))))
    expect(hautes.filter((h) => h > 140), `hauteurs : ${hautes}`).toEqual([])
  })

  base('L5S-135 la pastille choisie est entière à l’écran', async ({ page }) => {
    await monter(page, '/crm/relances')
    await poser(page)
    const derniere = page.locator('.cs-filtres button').last()
    await derniere.evaluate((e) => e.click())
    await expect(derniere).toHaveAttribute('aria-pressed', 'true')
    // 0,99 : le bord d'une pastille tombe entre deux pixels.
    await expect(derniere).toBeInViewport({ ratio: 0.99 })
  })

  base('L5S-160 repliés, le contrôle et l’équipe tiennent chacun sur une ligne', async ({ page }) => {
    await monter(page, '/crm/cockpit')
    await poser(page)
    const pieces = await page.locator('.cs-etages button[aria-expanded]').evaluateAll((es) => es.map((e) => Math.round(e.getBoundingClientRect().height)))
    expect(pieces.length).toBeGreaterThanOrEqual(1)
    for (const h of pieces) expect(h).toBeLessThanOrEqual(56)
  })

  // N1 — une issue touchée dans « Script d'appel » ouvre son formulaire ENTIER à l'écran. Jouée aussi sur WebKit
  // réel (`@webkit`, projet `suivi-webkit`) et, ici, sans l'ancrage de défilement que WebKit n'a pas.
  for (const chemin of ECRANS) {
    for (const ancrage of [true, false]) {
      base(`N1 ${chemin} ${ancrage ? '' : 'sans ancrage '}: l’issue touchée pendant l’appel ouvre son formulaire entier à l’écran @webkit`, async ({ page }) => {
        await monter(page, chemin)
        await poser(page)
        if (!ancrage) await page.addStyleTag({ content: '* { overflow-anchor: none !important; }' })
        for (const issue of [/^À rappeler/, /^Visite acceptée/, /^Autre issue/]) {
          const id = await lignes(page).filter({ has: page.locator('.cs-geste[data-code="appeler"]') }).first().getAttribute('data-ligne')
          const ligne = page.locator(`.cs-file li[data-ligne="${id}"]`)
          await ligne.locator('.cs-ligne__phrase').click()
          await ligne.getByRole('button', { name: /Script d/ }).click()
          // Le bouton de l'issue est attendu par son rôle avant le toucher (WebKit le rend un instant plus tard).
          const bouton = ligne.getByTestId('issues-appel').getByRole('button', { name: issue })
          await expect(bouton).toBeVisible()
          await expect(bouton).toBeEnabled()
          await bouton.click()
          const champs = ligne.locator('.cs-ligne__dessous :is(input, textarea, select)')
          await expect(champs.first()).toBeVisible()
          // Le script se replie, le formulaire se place : deux mesures de suite identiques.
          let avant = null
          await expect.poll(async () => {
            const y = (await champs.first().boundingBox())?.y
            const pareil = y === avant
            avant = y
            return pareil
          }, { intervals: [400] }).toBe(true)
          const hors = await ligne.evaluate((li) => {
            const barre = document.querySelector('.bottom-tabbar')?.getBoundingClientRect()
            const bas = Math.min(window.innerHeight, barre?.height ? barre.top : Infinity)
            const confirmer = [...li.querySelectorAll('.cs-ligne__dessous button')].filter((b) => /^(Confirmer|Enregistrer)/.test(b.textContent.trim()))
            return [...li.querySelectorAll('.cs-ligne__dessous :is(input, textarea, select)'), ...confirmer]
              .map((e) => [e.type || e.textContent.trim(), e.getBoundingClientRect()])
              .filter(([, r]) => r.top < 0 || r.bottom > bas).map(([nom, r]) => `${nom} ${Math.round(r.top)}–${Math.round(r.bottom)}`)
          })
          expect(hors, `${issue} : champs ou « Confirmer » hors de l’écran`).toEqual([])
          await expect(ligne.locator('.cs-ligne__dessous button').filter({ hasText: /^(Confirmer|Enregistrer)/ }).first()).toBeInViewport({ ratio: 1 })
          await ligne.locator('.cs-ligne__phrase').click()
        }
      })
    }
  }

  // F7 — toucher « Appeler » sur la ligne compose le numéro ET ouvre la ligne sur son script.
  for (const chemin of ECRANS) {
    base(`F7 ${chemin} : « Appeler » sur la ligne compose et ouvre le script d’appel`, async ({ page }) => {
      await monter(page, chemin)
      await poser(page)
      await page.evaluate(() => window.addEventListener('click', (e) => {
        const lien = e.target.closest?.('a[href^="tel:"]')
        if (lien) window.__appel = { compose: !e.defaultPrevented && lien.isConnected }
      }))
      await lignes(page).nth(1).locator('a.cs-geste[data-code="appeler"]').click()
      await expect(lignes(page).nth(1).getByTestId('issues-appel')).toBeVisible()
      await expect(lignes(page).nth(1).locator('.cs-appel__zone')).toBeInViewport()
      expect(await page.evaluate(() => window.__appel), 'le lien d’appel est suivi').toEqual({ compose: true })
    })
  }

  // F8 — « Ouvrir la fiche » dit tout de suite qu'elle arrive : le lien est occupé, avec un signe à l'écran.
  base('F8 « Ouvrir la fiche » : occupé dès le toucher, libre une fois la fiche affichée', async ({ page }) => {
    await monter(page, '/crm/relances')
    let lacher = () => {}
    const barriere = new Promise((r) => { lacher = r })
    await page.route(/\/crm\/leads\/800\/$/, async (route) => { await barriere; await route.fulfill({ json: { id: 800, nom: 'Client Essai 1' } }) })
    await lignes(page).first().locator('.cs-ligne__phrase').click()
    const lien = lignes(page).first().getByRole('link', { name: 'Ouvrir la fiche' })
    await lien.click()
    await expect(lien).toHaveAttribute('aria-busy', 'true', { timeout: 500 })
    await expect(lien.locator('svg')).toBeInViewport()
    lacher()
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
    await expect(page.locator('.lw-root')).toBeVisible()
  })

  // N2 — « Pas sur WhatsApp » : sa case et « Confirmer » sont à l’écran à l’ouverture ; confirmé, le panneau part.
  for (const chemin of ECRANS) {
    base(`N2 ${chemin} : « Pas sur WhatsApp » montre sa case et « Confirmer », puis se ferme @webkit`, async ({ page }) => {
      await monter(page, chemin)
      await poser(page)
      await page.addStyleTag({ content: '* { overflow-anchor: none !important; }' })
      const id = await lignes(page).filter({ has: page.locator('.cs-geste[data-code="whatsapp"]') }).first().getAttribute('data-ligne')
      const ligne = page.locator(`.cs-file li[data-ligne="${id}"]`)
      await ligne.locator('.cs-plus__bouton').click()
      await page.locator('.cs-plus__feuille').getByRole('button', { name: 'Pas sur WhatsApp' }).click()
      const caseACocher = ligne.getByTestId('confirmer-sans-ouverture')
      const confirmer = ligne.locator('.cs-ligne__dessous button').filter({ hasText: /^Confirmer/ })
      await expect(caseACocher).toBeInViewport({ ratio: 1 })
      await expect(confirmer).toBeInViewport({ ratio: 1 })
      await caseACocher.locator('input').check()
      await confirmer.click()
      await expect(page.locator('.cs-file .cs-ligne__dessous')).toHaveCount(0)
    })
  }

  // B1 / M1 — TOUTE ouverture d'une ligne (réponses de « Il a répondu », Perdu, Ne plus me contacter, Pas joint,
  // Reporter, Noter, Confier, Classer, Pas sur WhatsApp) montre ses champs, leurs libellés et son bouton de
  // confirmation ENTIERS entre le bas de l'en-tête et le haut de la barre d'onglets. Jouée sur WebKit réel (`@webkit`)
  // et, ici, sans l'ancrage de défilement que WebKit n'a pas. Une ouverture = un chemin : le geste de la ligne
  // (`data-code`, ou « ⋯ »), puis les boutons à toucher.
  const OUVERTURES = [
    ['appeler', 'repondu', /^À rappeler/], ['appeler', 'repondu', /^Question de prix/], ['appeler', 'repondu', /^Client refuse/],
    ['appeler', 'repondu', /^Ne plus me contacter/], ['appeler', 'repondu', /^Perdu/], ['appeler', 'repondu', /^Autre réponse/],
    ['appeler', 'pasjoint'], ['appeler', 'reporter'], ['appeler', '⋯', /^Noter/], ['appeler', '⋯', /^Confier/], ['appeler', '⋯', /^Classer/],
    ['whatsapp', 'sansreponse'], ['whatsapp', 'repondu', /^Autre réponse/], ['whatsapp', '⋯', /^Pas sur WhatsApp/],
  ]
  const horsEcran = (ligne) => ligne.evaluate((li) => {
    const entete = document.querySelector('header.header')?.getBoundingClientRect()
    const barre = document.querySelector('.bottom-tabbar')?.getBoundingClientRect()
    const haut = entete?.height ? entete.bottom : 0
    const bas = Math.min(window.innerHeight, barre?.height ? barre.top : Infinity)
    const visible = (e) => e.getClientRects().length > 0
    const champs = [...li.querySelectorAll('input, textarea, select')].filter((e) => e.type !== 'hidden' && visible(e))
    const libelles = champs.map((c) => (c.id && li.querySelector(`label[for="${c.id}"]`)) || c.closest('label')).filter((l) => l && visible(l))
    const confirmer = [...li.querySelectorAll('button')].filter((b) => visible(b) && (b.type === 'submit' || /^(Confirmer|Enregistrer|Valider|Marquer|Classer la fiche|Confier la fiche|Reporter au)/.test(b.textContent.trim())))
    const pieces = [...champs, ...libelles, ...confirmer]
    return {
      mesurees: pieces.length,
      hors: pieces.map((e) => [e.tagName.toLowerCase() + ' ' + (e.textContent.trim().slice(0, 30) || e.type || ''), e.getBoundingClientRect()])
        .filter(([, r]) => r.top < haut - 0.5 || r.bottom > bas + 0.5).map(([nom, r]) => `${nom} ${Math.round(r.top)}–${Math.round(r.bottom)} (écran ${Math.round(haut)}–${Math.round(bas)})`),
    }
  })
  for (const chemin of ECRANS) {
    for (const ancrage of [true, false]) {
      base(`B1 ${chemin} ${ancrage ? '' : 'sans ancrage '}: toute ouverture d’une ligne est entière entre l’en-tête et la barre d’onglets @webkit`, async ({ page }) => {
        base.setTimeout(240_000)
        let mesurees = 0
        for (const [geste, entree, ...boutons] of OUVERTURES) {
          const nom = [geste, entree, ...boutons.map(String)].join(' › ')
          await monter(page, chemin)
          await poser(page)
          if (!ancrage) await page.addStyleTag({ content: '* { overflow-anchor: none !important; }' })
          // La dernière ligne de ce canal : celle que la page doit faire défiler pour la montrer.
          const ligne = lignes(page).filter({ has: page.locator(`.cs-geste[data-code="${geste}"]`) }).last()
          await ligne.scrollIntoViewIfNeeded()
          if (entree === '⋯') {
            await ligne.locator('.cs-plus__bouton').click()
            await page.getByRole('dialog').getByRole('button', { name: boutons.shift() }).click()
          } else await ligne.locator(`.cs-geste[data-code="${entree}"]`).click()
          for (const bouton of boutons) await ligne.getByRole('button', { name: bouton }).first().click()
          // L'ouverture se place, les replis finissent : deux mesures de suite identiques.
          let avant = null
          await expect.poll(async () => {
            const y = JSON.stringify(await ligne.boundingBox())
            const pareil = y === avant
            avant = y
            return pareil
          }, { intervals: [400] }).toBe(true)
          const etat = await horsEcran(ligne)
          expect(etat.hors, `${nom} : champ, libellé ou confirmation hors de l’écran`).toEqual([])
          mesurees += etat.mesurees > 0 ? 1 : 0
        }
        // Une ouverture sans champ (réponse envoyée directement) ne compte pas ; la plupart en ont.
        expect(mesurees, 'ouvertures mesurées').toBeGreaterThanOrEqual(10)
      })
    }
  }

  // B-1 (L5S-153, D-SUIVI-6) — à l'ouverture du script, la phrase à dire est entière dans sa zone, et elle y RESTE
  // quand les questions servies arrivent après coup (l'une porte un champ) : rien ne fait défiler la zone.
  for (const chemin of ECRANS) {
    base(`B-1 ${chemin} : la phrase à dire reste entière quand les questions du script arrivent en retard @webkit`, async ({ page }) => {
      await monter(page, chemin)
      await poser(page)
      // La réponse du panneau d'appel est retenue, puis lâchée par le test : aucune attente fixe.
      let lacher
      const retenue = new Promise((r) => { lacher = r })
      let vues = 0
      // Les questions du contrat ; une question qui porte un champ était prise pour un formulaire ouvert.
      const panneau = contratSuivi('crm', 'panneau_appel').exemple
      // La question que le script montre en tête porte ici un champ à saisir (`nature` « nombre », sans choix).
      const questions = panneau.champs_a_poser.map((q, i) => (i === 0 ? { ...q, choix: null, nature: 'nombre' } : q))
      await page.route(/\/panneau-appel\/$/, async (route) => { vues += 1; await retenue; await route.fulfill({ json: { ...panneau, prefill: {}, champs_a_poser: questions } }) })
      // Par son numéro : pendant l'appel, la ligne n'a plus le bouton qui la ferait retrouver.
      const id = await lignes(page).filter({ has: page.locator('.cs-geste[data-code="appeler"]') }).first().getAttribute('data-ligne')
      const ligne = page.locator(`.cs-file li[data-ligne="${id}"]`)
      await ligne.locator('.cs-ligne__phrase').click()
      await ligne.getByRole('button', { name: /Script d/ }).click()
      await expect(ligne.locator('.cs-appel')).toBeVisible()
      await expect.poll(() => vues).toBeGreaterThan(0)
      lacher()
      await expect(ligne.locator('.cs-appel__zone [data-testid^="question-appel-"]').first()).toBeAttached()
      await expect(ligne.locator('.cs-appel__dire').first()).toBeVisible()
      // La place prise : deux mesures de suite identiques (le placement différé de 0,3 s est passé).
      const mesure = () => ligne.evaluate((li) => {
        const zone = li.querySelector('.cs-appel__zone')
        const z = zone.getBoundingClientRect()
        const p = li.querySelector('.cs-appel__dire').getBoundingClientRect()
        const vu = Math.max(0, Math.min(p.bottom, z.bottom) - Math.max(p.top, z.top))
        return { defile: Math.round(zone.scrollTop), phrase: Math.round(p.height), vu: Math.round(vu), possible: Math.round(Math.min(p.height, z.bottom - Math.max(p.top + zone.scrollTop, z.top))) }
      })
      let avant = null
      await expect.poll(async () => {
        const m = JSON.stringify(await mesure())
        const pareil = m === avant
        avant = m
        return pareil
      }, { intervals: [400] }).toBe(true)
      const m = await mesure()
      expect(await ligne.locator('.cs-appel__zone :is(input, textarea, select)').count(), 'une question servie porte un champ').toBeGreaterThan(0)
      expect(m.defile, 'la zone du script a défilé').toBe(0)
      expect(m.vu, `px de phrase visibles (phrase ${m.phrase} px)`).toBeGreaterThanOrEqual(m.possible)
      expect(m.vu).toBeGreaterThan(0)
    })
  }

  // B-2 — une note de 500 signes dont une longue chaîne d'un seul tenant se coupe dans la ligne ouverte.
  base('B-2 une note de 500 signes d’un seul tenant se lit entière sans faire déborder la ligne @webkit', async ({ page }) => {
    const { etapes } = await monter(page, '/crm/relances')
    const note = `Lien envoyé : ${'x'.repeat(480)} fin.`
    // Un devis passe devant dans la phrase : la note se lit quand même, entière.
    Object.assign(etapes[0], { note, nb_reports: 1, note_personne: { texte: note, report: true }, phrase: { code: 'devis', texte: 'Devis envoyé, jamais ouvert : renvoyez-lui le lien.' } })
    await page.reload()
    await expect(lignes(page)).toHaveCount(10)
    const ligne = page.locator(`.cs-file li[data-ligne="${etapes[0].id}"]`)
    await ligne.locator('.cs-ligne__phrase').click()
    const ecrite = ligne.locator('.cs-depliee__note')
    await expect(ecrite).toHaveText(`Note du report : « ${note} »`)
    const m = await ecrite.evaluate((e) => {
      const li = e.closest('li.cs-ligne').getBoundingClientRect()
      const r = e.getBoundingClientRect()
      return { dehors: Math.round(Math.max(li.left - r.left, r.right - li.right, 0)), cote: document.documentElement.scrollWidth - document.documentElement.clientWidth, lignes: Math.round(r.height / parseFloat(getComputedStyle(e).lineHeight)) }
    })
    expect(m.dehors, 'px de note hors de la ligne').toBe(0)
    expect(m.cote, 'défilement de côté').toBeLessThanOrEqual(0)
    expect(m.lignes, 'la note se coupe sur plusieurs lignes').toBeGreaterThan(3)
  })

  base('L5S-155 pendant l’appel : script entier ouvert, composer et noter sans défiler, aucun doré', async ({ page }) => {
    await monter(page, '/crm/relances')
    await poser(page)
    await lignes(page).first().locator('.cs-ligne__phrase').click()
    await lignes(page).first().getByRole('button', { name: /Script d/ }).click()
    await expect(page.locator('.cs-appel__zone [data-testid^="question-appel-"]').first()).toBeAttached()
    const issues = page.getByTestId('issues-appel')
    for (const nom of [/^Composer le numéro/, /^Pas de réponse/, /^Fermer sans noter/]) {
      await expect(issues.getByText(nom).first()).toBeInViewport({ ratio: 1 })
    }
    expect(await dores(page)).toEqual([])
  })

  for (const chemin of ECRANS) {
    base(`N4 ${chemin} pendant l’appel : la suite de chaque réponse est entière, cibles 44 px à 8 px`, async ({ page }) => {
      await monter(page, chemin)
      await lignes(page).first().locator('.cs-ligne__phrase').click()
      await lignes(page).first().getByRole('button', { name: /Script d/ }).click()
      const issues = page.getByTestId('issues-appel')
      await expect(issues).toBeVisible()
      const coupes = await issues.locator('.cs-issue > span').evaluateAll((es) => es.map((e) => e.scrollHeight - e.clientHeight))
      expect(coupes.length).toBeGreaterThanOrEqual(6)
      expect(coupes.filter((d) => d > 1), `suites coupées (px cachés) : ${coupes}`).toEqual([])
      expect((await ciblesFautives(page, '[data-testid="issues-appel"]')).fautes).toEqual([])
    })
  }

  base('L5S-178 au retour d’un appel : la feuille tient sans défiler, et l’issue se note en deux touchers', async ({ page }) => {
    const { ecritures } = await monter(page, '/crm/relances')
    const id = await lignes(page).first().getAttribute('data-ligne')
    await page.evaluate((i) => { localStorage.setItem('taqinor.relance.appel', i); document.dispatchEvent(new Event('visibilitychange')) }, id)
    const feuille = page.locator('.cs-retour')
    await expect(feuille).toBeVisible()
    await expect.poll(() => feuille.evaluate((e) => Math.round(e.getBoundingClientRect().bottom))).toBeLessThanOrEqual(844)
    const m = await feuille.evaluate((e) => ({ haut: e.getBoundingClientRect().top, trop: e.scrollHeight - e.clientHeight }))
    expect(m.haut).toBeGreaterThanOrEqual(0)
    expect(m.trop).toBeLessThanOrEqual(0)
    expect((await ciblesFautives(page, '.cs-retour')).fautes).toEqual([])
    await feuille.getByRole('button', { name: /^Pas de réponse/ }).click()
    await expect.poll(() => ecritures.filter((e) => e.includes(`/relance-etapes/${id}/`)).length).toBe(1)
  })
})


// ── Les deux thèmes, un seul doré, et les gestes joués jusqu'au serveur simulé. ─────────────────────────────
const premiere = (page) => lignes(page).first()
const duMenu = (nom) => async (page) => {
  await premiere(page).locator('.cs-plus__bouton').click()
  await page.getByRole('button', { name: nom, exact: true }).click()
}
// [nom, adresse, geste qui ouvre l'état, zone jugée]. Une fenêtre modale se juge seule : derrière elle, tout est inerte.
const ETATS = [
  ['file', '/crm/relances'],
  ['ligne ouverte', '/crm/relances', (page) => premiere(page).locator('.cs-ligne__phrase').click()],
  ['il a répondu', '/crm/relances', (page) => premiere(page).locator('.cs-geste[data-code="repondu"]').click()],
  ['reporter', '/crm/relances', (page) => premiere(page).locator('.cs-geste[data-code="reporter"]').click()],
  ['noter', '/crm/relances', duMenu('Noter (une note libre)')],
  ['confier', '/crm/relances', duMenu('Confier')],
  ['classer', '/crm/relances', duMenu('Classer')],
  ['dernier geste', '/crm/relances', async (page) => {
    await premiere(page).locator('.cs-geste[data-code="pasjoint"]').click()
    await expect(page.getByTestId('bandeau-geste')).toContainText('Annuler')
  }],
  ['message', '/crm/relances', async (page) => {
    await page.locator('.cs-file .cs-geste--wa').first().click()
    await expect(page.getByRole('group', { name: 'Langue du message' })).toBeVisible()
  }, '[role="dialog"]'],
  ['déléguer', '/crm/relances', (page) => page.getByRole('button', { name: /^Déléguer/ }).first().click(), '[role="dialog"]'],
  ['cockpit', '/crm/cockpit'],
  ['contrôle', '/crm/cockpit?vue=controle', (page) => expect(page.getByTestId('controle-page')).toBeVisible()],
  ['équipe', '/crm/cockpit-equipe', (page) => expect(page.getByTestId('equipe-jour-total')).toBeVisible()],
]
base.describe('suivi : les cibles au téléphone', () => {
  base.use(telephone)
  base.describe.configure({ timeout: 150_000 })
  base('L5S-177 dans chaque état : 44 px au moins, et 8 px entre deux cibles voisines', async ({ page }) => {
    const fautes = {}
    const ouvrir = (page) => premiere(page).locator('.cs-ligne__phrase').click()
    const deplier = (nom) => (page) => page.locator('.cs-etages').getByRole('button', { name: nom }).click()
    const AU_TELEPHONE = [
      ['menu « ⋯ »', '/crm/relances', (page) => premiere(page).locator('.cs-plus__bouton').click(), '.cs-plus__feuille'],
      // N6 — une ligne ouverte SANS phrase sous ses gestes : le numéro les suit à 8 px.
      ['troisième ligne ouverte', '/crm/relances', (page) => lignes(page).nth(2).locator('.cs-ligne__phrase').click()],
      ['pendant l’appel', '/crm/relances', async (page) => {
        await ouvrir(page)
        await premiere(page).getByRole('button', { name: /Script d/ }).click()
        await expect(page.getByTestId('issues-appel')).toBeVisible()
      }],
      ['« Fait », toutes les réponses', '/crm/relances', async (page) => {
        await premiere(page).locator('.cs-geste[data-code="repondu"]').click()
        await page.getByRole('button', { name: 'Autre réponse' }).click()
      }],
      ['pas ouvert', '/crm/relances', (page) => page.locator('.cs-file .cs-geste[data-code="sansreponse"]').first().click()],
      ['contrôle déplié', '/crm/cockpit', deplier(/Contrôle/)],
      ['équipe dépliée', '/crm/cockpit', deplier(/Équipe/)],
    ]
    for (const [etat, chemin, geste, zone = '.cs-coque'] of [...ETATS, ...AU_TELEPHONE]) {
      await simulerSuivi(page)
      await page.goto(chemin)
      await expect(page.locator('.cs-coque')).toBeVisible()
      await geste?.(page)
      await posee(page)
      const vu = await ciblesFautives(page, zone)
      expect(vu.nombre, `${etat} : cibles jugées`).toBeGreaterThan(2)
      if (vu.fautes.length) fautes[etat] = vu.fautes
      await page.unrouteAll({ behavior: 'ignoreErrors' })
    }
    expect(fautes).toEqual({})
  })
})
base.describe('suivi : la remarque au téléphone', () => {
  base.use(telephone)
  for (const chemin of ECRANS) {
    base(`L5S-188 @webkit ${chemin} : le formulaire de la remarque est entier à l’écran, cibles de 44 px`, async ({ page }) => {
      const api = await monter(page, chemin)
      await duMenu('Laisser une remarque')(page)
      const formulaire = page.getByTestId('panneau-remarque')
      await expect(formulaire).toBeInViewport({ ratio: 1 })
      await posee(page)
      const vu = await ciblesFautives(page, '[data-testid="panneau-remarque"]')
      expect(vu.nombre, 'cibles jugées').toBeGreaterThan(2)
      expect(vu.fautes).toEqual([])
      expect(await debord(page), 'défilement de côté').toBeLessThanOrEqual(0)
      await formulaire.getByRole('textbox').fill('Le client préfère le matin.')
      await formulaire.getByRole('button', { name: 'Enregistrer' }).click()
      await expect(formulaire).toBeHidden()
      await expect(page.getByTestId('signaux-ouverts')).toHaveText('Une remarque est ouverte.')
      expect(api.ecritures.filter((e) => e.includes('signaux'))).toEqual(['POST /api/django/crm/signaux-suivi/'])
    })
  }
})
// O3 — la fenêtre du message proposée après « Plus tard » : rien de coupé, « Ouvrir WhatsApp » entier.
for (const [largeur, theme] of [[1440, 'light'], [1279, 'dark']]) {
  base.describe(`suivi : le message après « Plus tard », ${largeur} px`, () => {
    base.use({ ...bureau, viewport: { width: largeur, height: 900 } })
    base(`O3 ${theme} : la fenêtre ne coupe rien`, async ({ page }) => {
      await choisirTheme(page, theme)
      await monter(page, '/crm/relances')
      await page.route(/\/relance-etapes\/\d+\/message\//, (route) => route.fulfill({ json: { message: 'Bonjour [prénom], je vous rappelle [jour] à [heure].', wa_url: 'https://wa.me/212500000001?text=x', langue: 'fr', crochets: ['[jour]', '[heure]'] } }))
      await premiere(page).locator('.cs-geste[data-code="repondu"]').click()
      await page.getByRole('button', { name: 'Autre réponse' }).click()
      await page.getByTestId('groupe-plus_tard').click()
      await page.getByRole('button', { name: 'Plus tard — pas maintenant' }).click()
      // Dans six jours, au calendrier de Casablanca : jamais une date écrite en dur.
      await page.getByLabel('Rappeler le').fill(new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(new Date(Date.now() + 6 * 86400000)))
      await page.getByRole('button', { name: 'Confirmer' }).click()
      const fenetre = page.getByRole('dialog').filter({ has: page.getByRole('group', { name: 'Langue du message' }) })
      await expect(fenetre.getByRole('button', { name: 'Ouvrir WhatsApp' })).toBeVisible()
      await posee(page)
      const vu = await fenetre.evaluate((d) => {
        const bord = d.getBoundingClientRect()
        return { large: d.clientWidth, contenu: d.scrollWidth, dehors: [...d.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(); return r.left < bord.left || r.right > bord.right }).map((b) => b.textContent) }
      })
      expect(vu.contenu).toBeLessThanOrEqual(vu.large)
      expect(vu.dehors).toEqual([])
    })
  })
}
const choisirTheme = (page, theme) => page.addInitScript((t) => localStorage.setItem('taqinor-theme', t), theme)
async function posee(page) {
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => Promise.allSettled(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished)))
}

for (const [nom, cadre] of [['1440', { ...bureau, viewport: { width: 1440, height: 900 } }], ['1279', { ...bureau, viewport: { width: 1279, height: 900 } }], ['390', telephone]]) {
  base.describe(`suivi : lisible dans les deux thèmes, ${nom} px`, () => {
    base.use(cadre)
    base.describe.configure({ timeout: 150_000 })

    for (const theme of ['light', 'dark']) {
      base(`L5S-181 L5S-182 L5S-213 L5S-288 ${theme} : texte à 4,5 pour 1, aucun bloc blanc en sombre, un doré au plus`, async ({ page }) => {
        await choisirTheme(page, theme)
        for (const [etat, chemin, geste, zone = '.cs-coque'] of ETATS) {
          await simulerSuivi(page)
          await page.goto(chemin)
          await expect(page.locator('.cs-coque')).toBeVisible()
          await page.waitForLoadState('networkidle')
          await geste?.(page)
          await posee(page)
          expect(await page.evaluate(() => document.documentElement.classList.contains('dark')), etat).toBe(theme === 'dark')
          const vu = await lisibilite(page, zone)
          expect(vu.textes, `${etat} : textes jugés`).toBeGreaterThan(3)
          expect(vu.faibles, `${etat} : textes trop pâles`).toEqual([])
          if (theme === 'dark') expect(vu.blancs, `${etat} : blocs blancs`).toEqual([])
          expect((await dores(page, zone)).length, `${etat} : boutons dorés`).toBeLessThanOrEqual(1)
          await page.unrouteAll({ behavior: 'ignoreErrors' })
        }
      })
    }
  })
}

base.describe('suivi : les gestes, joués jusqu’au serveur simulé', () => {
  base.use({ ...bureau, viewport: { width: 1440, height: 900 }, permissions: [] })

  for (const theme of ['light', 'dark']) {
    base(`L5S-182 L5S-288 ${theme} : un refus du serveur se lit, sur la ligne et sous « Classer »`, async ({ page }) => {
      await choisirTheme(page, theme)
      await monter(page, '/crm/relances', { refuser: 'Refusé pour cet essai.' })
      await premiere(page).locator('.cs-geste[data-code="pasjoint"]').click()
      await expect(page.getByTestId('refus-ligne')).toContainText('Refusé pour cet essai.')
      await posee(page)
      expect((await lisibilite(page)).faibles).toEqual([])
      await page.reload()
      await duMenu('Classer')(page)
      await page.getByTestId('panneau-classer').getByRole('button').first().click()
      await expect(page.getByTestId('panneau-classer').getByRole('alert')).toContainText('Refusé pour cet essai.')
      await posee(page)
      expect((await lisibilite(page)).faibles).toEqual([])
    })
  }

  base('L5S-140 la ligne ouverte : numéro groupé par deux, « Copier » met ce numéro', async ({ page, context, browserName }) => {
    base.skip(browserName !== 'chromium', 'lire le presse-papiers demande Chromium')
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await monter(page, '/crm/relances')
    await premiere(page).locator('.cs-ligne__phrase').click()
    const ouverte = page.getByTestId('ligne-depliee')
    await expect(ouverte).toContainText('05 00 00 00 01')
    await expect(ouverte).toContainText('Étape de la fiche : Contacté')
    await expect(ouverte).not.toContainText('Montant du devis')
    await ouverte.getByRole('button', { name: /Copier/ }).click()
    expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\D/g, '')).toMatch(/^(0|212)500000001$/)
  })

  base('L5S-142 « Pas joint », puis « Ouvrir le WhatsApp prêt » : deux gestes, rien ne part seul', async ({ page }) => {
    const { ecritures } = await monter(page, '/crm/relances')
    const id = await premiere(page).getAttribute('data-ligne')
    await premiere(page).locator('.cs-geste[data-code="pasjoint"]').click()
    await page.getByTestId('bandeau-geste').getByRole('button', { name: 'Ouvrir le WhatsApp prêt' }).click()
    await expect(page.getByRole('dialog').getByRole('group', { name: 'Langue du message' })).toBeVisible()
    expect(ecritures.filter((e) => e.includes('/relance-etapes/'))).toEqual([`POST /api/django/crm/relance-etapes/${id}/fait/`])
    expect(page.context().pages()).toHaveLength(1)
  })

  base('L5S-145 moins d’animations : la ligne part d’un coup, la suivante est marquée et montrée', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await monter(page, '/crm/relances')
    await page.evaluate(() => {
      window.__mouvements = 0
      const vrai = Element.prototype.animate
      Element.prototype.animate = function animer(...args) { window.__mouvements += 1; return vrai.apply(this, args) }
    })
    const suivante = await lignes(page).nth(1).getAttribute('data-ligne')
    const nom = (await lignes(page).nth(1).locator('.cs-ligne__nom').innerText()).trim()
    await premiere(page).locator('.cs-geste[data-code="pasjoint"]').click()
    await expect(page.locator(`[data-ligne="${suivante}"]`)).toHaveAttribute('aria-current', 'true')
    await expect(page.getByRole('region', { name: 'Prochaine action' })).toContainText(nom)
    expect(await page.evaluate(() => window.__mouvements)).toBe(0)
  })

  base('L5S-152 reporter avec une note : elle se relit sur la ligne, au jour choisi', async ({ page }) => {
    await monter(page, '/crm/relances')
    const id = await premiere(page).getAttribute('data-ligne')
    await premiere(page).locator('.cs-geste[data-code="reporter"]').click()
    await page.getByLabel('Note', { exact: true }).fill('Voir le toit avec lui')
    await page.getByRole('button', { name: /^Demain/ }).click()
    await expect(lignes(page)).toHaveCount(9)
    await page.getByRole('tab', { name: 'Demain' }).click()
    const reportee = page.locator(`[data-ligne="${id}"]`)
    await expect(reportee).toBeVisible()
    await reportee.locator('.cs-ligne__phrase').click()
    await expect(reportee).toContainText('Voir le toit avec lui')
  })

  base('L5S-164 les nombres d’une même colonne finissent au même endroit, à chasse fixe', async ({ page }) => {
    await simulerSuivi(page)
    for (const [chemin, repere] of [['/crm/cockpit-equipe', 'equipe-jour-total'], ['/crm/cockpit?vue=controle', 'controle-page']]) {
      await page.goto(chemin)
      await expect(page.getByTestId(repere)).toBeVisible()
      if (chemin.includes('controle')) await page.getByRole('button', { name: /^Détail par étape/ }).click()
      await posee(page)
      const ecarts = await page.locator('.cs-coque table').evaluateAll((tables) => tables.filter((t) => t.checkVisibility()).flatMap((t, rang) => {
        const colonnes = new Map()
        for (const cellule of t.querySelectorAll('tbody td, tfoot td')) {
          if (!/^\d[\d\s]*$/.test(cellule.textContent.trim())) continue
          const marche = document.createTreeWalker(cellule, NodeFilter.SHOW_TEXT)
          let noeud
          while (marche.nextNode()) if (marche.currentNode.textContent.trim()) noeud = marche.currentNode
          const texte = document.createRange()
          texte.selectNodeContents(noeud)
          const c = colonnes.get(cellule.cellIndex) ?? []
          colonnes.set(cellule.cellIndex, [...c, { droite: texte.getBoundingClientRect().right, fixe: /tabular-nums/.test(getComputedStyle(noeud.parentElement).fontVariantNumeric) }])
        }
        return [...colonnes].map(([i, c]) => ({ nom: `table ${rang}, colonne ${i}`, n: c.length, ecart: Math.max(...c.map((x) => x.droite)) - Math.min(...c.map((x) => x.droite)), fixe: c.every((x) => x.fixe) }))
      }))
      expect(ecarts.filter((c) => c.n > 1).length, `${chemin} : colonnes jugées`).toBeGreaterThan(0)
      expect(ecarts.filter((c) => c.ecart > 1 || !c.fixe), chemin).toEqual([])
    }
  })

  base('L5S-173 trois écrans vides : trois textes, trois gestes', async ({ page }) => {
    await monter(page, '/crm/relances')
    // Un filtre sans résultat.
    await page.locator('.cs-filtres button', { hasText: 'Tâches' }).click()
    const file = page.locator('.cs-file')
    await expect(file.getByRole('button', { name: 'Enlever le filtre' })).toBeVisible()
    await file.getByRole('button', { name: 'Enlever le filtre' }).click()
    await expect(lignes(page)).toHaveCount(10)
    // Tout est fait.
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    const { etapes } = await simulerSuivi(page)
    etapes.length = 0
    await page.goto('/crm/cockpit')
    await expect(page.getByTestId('file-vide')).toContainText('C’est fait pour aujourd’hui')
    await expect(page.getByTestId('file-vide').getByRole('button', { name: /^Voir demain/ })).toBeVisible()
    // Pas arrivée : ni félicitation, ni nombre.
    await page.route(/\/relance-etapes\/\?/, (route) => route.fulfill({ status: 503, json: {} }))
    await page.route(/\/relance-etapes\/$/, (route) => route.fulfill({ status: 503, json: {} }))
    await page.reload()
    await expect(file.getByRole('button', { name: 'Réessayer' }).first()).toBeVisible()
    await expect(file).not.toContainText('C’est fait')
    await expect(page.locator('.cs-filtres')).not.toContainText(/\d/)
  })

  base('L5S-208 L5S-209 « Prochaine action » : nom arabe et six gestes à 400 et 358 px ; en attente, même hauteur', async ({ page }) => {
    const { lacher } = await monter(page, '/crm/cockpit', { tenir: true })
    const bloc = page.locator('.cs-action')
    await expect(bloc).toHaveAttribute('aria-busy', 'true')
    await page.evaluate(() => document.fonts.ready)
    const attente = (await bloc.boundingBox()).height
    lacher()
    await expect(bloc.getByRole('button', { name: 'Appeler' }).or(bloc.getByRole('link', { name: 'Appeler' }))).toBeVisible()
    await posee(page)
    // La phrase de suite comprise : c'est elle qui faisait grandir le bloc à l'arrivée.
    await expect(bloc.locator('.cs-action__effets')).toHaveCount(1)
    const pleine = (await bloc.boundingBox()).height
    expect(Math.abs(pleine - attente), `attente ${attente}, plein ${pleine}`).toBeLessThanOrEqual(1)
    for (const largeur of [400, 358]) {
      const dehors = await bloc.evaluate((e, px) => {
        e.style.width = `${px}px`
        e.querySelector('.cs-action__titre').innerHTML = 'Rappeler <bdi>عبد الرحمن بن عبد العزيز الإدريسي العلوي</bdi>'
        const rangee = e.querySelector('.cs-action__suite')
        rangee.style.setProperty('--cs-colonnes', 3)
        while (rangee.children.length < 6) rangee.append(rangee.children[1].cloneNode(true))
        const cadre = e.getBoundingClientRect()
        const sortis = [...e.querySelectorAll('*')].filter((n) => {
          const r = n.getBoundingClientRect()
          return r.width > 0 && !n.closest('.sr-only') && (r.left < cadre.left - 0.5 || r.right > cadre.right + 0.5 || n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).display !== 'inline')
        }).map((n) => `${n.className} « ${n.textContent.slice(0, 30)} »`)
        return { sortis, rangs: new Set([...rangee.children].map((g) => Math.round(g.getBoundingClientRect().top))).size, gestes: rangee.children.length }
      }, largeur)
      expect(dehors, `à ${largeur}`).toEqual({ sortis: [], rangs: 2, gestes: 6 })
    }
  })
})

base.describe('suivi : « Numéro à corriger » au téléphone', () => {
  base.use(telephone)

  base('L5S-189 @webkit la ligne « Numéro à corriger » pliée tient en 140 px, son formulaire entier à l’écran', async ({ page }) => {
    const { etapes, ecritures } = await simulerSuivi(page)
    etapes[4].numero_a_corriger = true
    await page.goto('/crm/relances')
    await expect(lignes(page)).toHaveCount(10)
    await poser(page)
    const marquee = lignes(page).filter({ hasText: 'Client Essai 5' })
    await marquee.scrollIntoViewIfNeeded()
    await expect(marquee.getByText('Numéro à corriger')).toBeVisible()
    await expect(marquee.getByRole('button', { name: 'Appeler' }).or(marquee.getByRole('link', { name: 'Appeler' }))).toHaveCount(0)
    await expect(marquee.getByRole('link', { name: 'Corriger le numéro' })).toBeVisible()
    expect((await marquee.boundingBox()).height, 'hauteur de la ligne marquée').toBeLessThanOrEqual(140)
    expect((await ciblesFautives(page, `.cs-file li[data-ligne="${await marquee.getAttribute('data-ligne')}"]`)).fautes).toEqual([])

    // Le formulaire, depuis « ⋯ » d'une autre ligne d'appel.
    const ligne = lignes(page).filter({ hasText: 'Client Essai 8' })
    await ligne.scrollIntoViewIfNeeded()
    await ligne.getByRole('button', { name: /^Plus de gestes/ }).click()
    await page.getByRole('button', { name: 'Numéro à corriger', exact: true }).click()
    const formulaire = page.getByTestId('panneau-numero')
    await expect(formulaire).toBeInViewport({ ratio: 1 })
    expect((await ciblesFautives(page, '[data-testid="panneau-numero"]')).fautes).toEqual([])
    expect(await debord(page), 'défilement de côté').toBeLessThanOrEqual(0)
    await formulaire.getByRole('button', { name: 'Signaler ce numéro' }).click()
    await expect(formulaire).toHaveCount(0)
    await expect(ligne.getByRole('link', { name: 'Corriger le numéro' })).toBeVisible()
    expect(ecritures.filter((e) => /signaux|relance-etapes|leads/.test(e))).toEqual(['POST /api/django/crm/signaux-suivi/'])
  })
})
