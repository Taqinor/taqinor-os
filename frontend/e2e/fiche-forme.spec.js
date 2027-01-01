// L5 CRM fiche — la FORME de la fiche d'un lead, mesurée dans le navigateur : le fil (date,
// ronds, ligne de temps, puces, note gardée en haut, sens du texte), le haut en une seule
// pièce et les zones qui défilent. La vraie pile (`seed_demo`), aucun réseau simulé.
import { test, expect } from '@playwright/test'
import { AUTH_FILE, API_DJANGO, lireJson, uniq, telephoneMobileUnique } from './helpers'

const BUREAUX = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]
const TELEPHONE = { width: 390, height: 844 }
const TAILLES = [...BUREAUX, TELEPHONE]

const AR_LONGUE = 'اتصل بي غدا بعد الساعة السادسة مساء من فضلك\nشكرا'
const FR_LONGUE = 'Rappeler demain après dix-huit heures, le client sera rentré\nMerci'

let leadId

// Un lead dont le fil porte tout ce que la forme doit montrer : notes (dont une épinglée en
// arabe), appels répondu et sans réponse, WhatsApp, événements automatiques.
test.beforeAll(async ({ playwright }, info) => {
  const api = await playwright.request.newContext({
    baseURL: info.project.use.baseURL, storageState: AUTH_FILE,
  })
  const lead = await lireJson(await api.post(`${API_DJANGO}/crm/leads/`, {
    data: { nom: uniq('Forme E2E'), telephone: telephoneMobileUnique(), ville: 'Casablanca', facture_hiver: '800' },
  }), 'création du lead')
  leadId = lead.id
  const base = `${API_DJANGO}/crm/leads/${leadId}`
  await lireJson(await api.patch(`${base}/`, { data: { facture_hiver: '900' } }), 'modification')
  const noter = async (body) => lireJson(await api.post(`${base}/noter/`, { data: { body } }), 'note')
  await noter(FR_LONGUE)
  const arabe = await noter(AR_LONGUE)
  for (const data of [
    { kind: 'appel', outcome: 'joint', body: 'intéressée' },
    { kind: 'appel', outcome: 'non_joint', body: 'messagerie' },
    { kind: 'whatsapp', body: 'Demande de facture' },
  ]) await lireJson(await api.post(`${base}/log-interaction/`, { data }), data.kind)
  await lireJson(await api.post(`${base}/activites/${arabe.id}/epingler/`, { data: {} }), 'épingle')
  await api.dispose()
})

// La fiche affichée, jamais la couche d’attente (même plan, cachée sous elle).
const CORPS = '.lw-body--edit:not([aria-hidden])'

async function ouvrirFiche(page) {
  await page.goto(`/crm/leads/${leadId}`)
  await expect(page.locator('.lw-fil__suite .lw-fil__ev').first()).toBeVisible()
  await expect(page.locator('.lw-fil__epingle')).toBeVisible()
  // Les mesures se lisent au repos.
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' })
}

// La valeur CALCULÉE d'un jeton, posée à côté de l'élément qui doit la porter.
const jeton = (locator, propriete, valeur) => locator.evaluate((el, [p, v]) => {
  const sonde = document.createElement('div')
  sonde.style.setProperty(p, v)
  el.parentElement.appendChild(sonde)
  const lu = getComputedStyle(sonde).getPropertyValue(p)
  sonde.remove()
  return lu
}, [propriete, valeur])

const styles = (locator, noms, pseudo = null) => locator.evaluate(
  (el, [n, ps]) => Object.fromEntries(n.map((nom) => [nom, getComputedStyle(el, ps).getPropertyValue(nom)])),
  [noms, pseudo],
)

const boite = (locator) => locator.evaluate((el) => {
  const r = el.getBoundingClientRect()
  return { x: r.x, y: r.y, w: r.width, h: r.height, droite: r.right, bas: r.bottom }
})

// Les bords de chaque ligne de texte réellement dessinée.
const lignesDeTexte = (locator) => locator.evaluate((el) => {
  const plage = document.createRange()
  plage.selectNodeContents(el)
  const lignes = new Map()
  for (const r of plage.getClientRects()) {
    if (r.width < 1) continue
    const cle = Math.round(r.top / 4)
    const l = lignes.get(cle) ?? { gauche: r.left, droite: r.right }
    lignes.set(cle, { gauche: Math.min(l.gauche, r.left), droite: Math.max(l.droite, r.right) })
  }
  return [...lignes.values()]
})

for (const taille of TAILLES) {
  const nom = `${taille.width}×${taille.height}`
  const telephone = taille.width < 768

  test.describe(`le fil à ${nom}`, () => {
    test.use({ viewport: taille })

    test('colonnes de 44 et 28 px, ligne de temps de 2 px sous les ronds', async ({ page }) => {
      await ouvrirFiche(page)
      const entrees = page.locator('.lw-fil__suite .lw-fil__ev')
      const n = await entrees.count()
      expect(n).toBeGreaterThan(3)
      for (let i = 0; i < n; i += 1) {
        const ev = entrees.nth(i)
        const e = await boite(ev)
        const date = await boite(ev.locator('.lw-fil__date'))
        const rond = await boite(ev.locator('.lw-rond'))
        const corps = await boite(ev.locator('.lw-fil__corps'))
        expect(date.w).toBeCloseTo(44, 0)
        expect(rond.w).toBeCloseTo(28, 0)
        expect(rond.h).toBeCloseTo(28, 0)
        expect(date.x - e.x).toBeCloseTo(0, 0)
        expect(rond.x - date.droite).toBeCloseTo(12, 0)
        expect(corps.x - rond.droite).toBeCloseTo(12, 0)
        expect((await styles(ev, ['grid-template-columns']))['grid-template-columns']).toMatch(/^44px 28px [\d.]+px$/)
        const trait = await styles(ev, ['width', 'left', 'display', 'position', 'background-color'], '::before')
        const dernier = await ev.evaluate((el) => el === el.parentElement.lastElementChild)
        if (dernier) {
          expect(trait.display).toBe('none')
        } else {
          expect(trait.display).not.toBe('none')
          expect(trait.position).toBe('absolute')
          expect(trait.width).toBe('2px')
          // Le trait passe par le milieu des ronds.
          expect(e.x + parseFloat(trait.left) + 1).toBeCloseTo(rond.x + rond.w / 2, 0)
          expect(trait['background-color']).toBe(await jeton(ev, 'background-color', 'var(--filet)'))
        }
      }
    })

    test(`les puces tiennent ${telephone ? '44' : '32'} px`, async ({ page }) => {
      await ouvrirFiche(page)
      const puces = page.locator('.lw-fil__puce')
      await expect(puces).toHaveCount(4)
      const cible = telephone ? 44 : 32
      for (let i = 0; i < 4; i += 1) expect((await boite(puces.nth(i))).h).toBeCloseTo(cible, 0)
    })

    test('la note gardée en haut est sur le fond « à surveiller »', async ({ page }) => {
      await ouvrirFiche(page)
      const bloc = page.locator('.lw-fil__epingle')
      const fond = (await styles(bloc, ['background-color']))['background-color']
      expect(fond).not.toBe('rgba(0, 0, 0, 0)')
      expect(fond).toBe(await jeton(bloc, 'background-color', 'var(--surveiller-fond)'))
    })

    test('le texte suit son sens (arabe à droite) et garde ses retours à la ligne', async ({ page }) => {
      await ouvrirFiche(page)
      const textes = page.locator('.lw-fil__texte')
      const n = await textes.count()
      expect(n).toBeGreaterThanOrEqual(3)
      for (let i = 0; i < n; i += 1) {
        expect(await styles(textes.nth(i), ['text-align', 'unicode-bidi', 'white-space']))
          .toEqual({ 'text-align': 'start', 'unicode-bidi': 'plaintext', 'white-space': 'pre-wrap' })
      }
      const arabes = [page.locator('.lw-fil__epingle .lw-fil__texte'), page.locator('.lw-fil__dit', { hasText: 'شكرا' })]
      for (const arabe of arabes) {
        const lignes = await lignesDeTexte(arabe)
        expect(lignes.length).toBeGreaterThanOrEqual(2)
        const derniere = lignes.at(-1)
        // Alignées à droite : même bord droit, la courte ne commence pas à gauche.
        expect(Math.abs(derniere.droite - lignes[0].droite)).toBeLessThan(2)
        expect(derniere.gauche - lignes[0].gauche).toBeGreaterThan(20)
      }
      const francais = await lignesDeTexte(page.locator('.lw-fil__dit', { hasText: 'Merci' }))
      expect(francais.length).toBeGreaterThanOrEqual(2)
      expect(Math.abs(francais.at(-1).gauche - francais[0].gauche)).toBeLessThan(2)
      expect(francais[0].droite - francais.at(-1).droite).toBeGreaterThan(20)
    })

    test('aucune couleur en dur : tout le fil suit les jetons', async ({ page }) => {
      await ouvrirFiche(page)
      await page.locator('.lw-fil__auto').first().click()
      // Chaque jeton de couleur devient la même couleur témoin ; une couleur écrite en dur resterait.
      const jetons = await page.evaluate(() => {
        const racine = document.querySelector('.lw-fil')
        const lus = getComputedStyle(racine)
        const regles = []
        let couleurs = 0
        for (const nom of Array.from(lus)) {
          if (!nom.startsWith('--')) continue
          const valeur = lus.getPropertyValue(nom).trim()
          if (CSS.supports('color', valeur)) { regles.push(`${nom}: rgb(1, 2, 3) !important`); couleurs += 1 }
          // Les ombres portent leur couleur dans la valeur : retirées.
          else if (/rgb|hsl|oklch|#[0-9a-f]{3}/i.test(valeur)) regles.push(`${nom}: none !important`)
        }
        const style = document.createElement('style')
        style.textContent = `:root, :root * { ${regles.join('; ')} }`
        document.head.appendChild(style)
        return couleurs
      })
      expect(jetons).toBeGreaterThan(15)
      await page.mouse.move(0, 0)
      const fautes = await page.evaluate(() => {
        const admis = /^(rgb\(1, 2, 3\)|rgba\(0, 0, 0, 0\)|color\(srgb [\d. ]+ \/ 0\))$/
        const fautes = []
        const elements = document.querySelectorAll('.lw-fil [class*="lw-fil__"], .lw-fil .lw-rond, .lw-fil__puce b, .lw-fil__tete h3')
        for (const el of elements) {
          for (const pseudo of [null, '::before']) {
            const s = getComputedStyle(el, pseudo)
            if (pseudo && (s.content === 'none' || s.display === 'none')) continue
            const lus = [['color', s.color], ['background-color', s.backgroundColor]]
            if (s.borderTopStyle !== 'none' && parseFloat(s.borderTopWidth) > 0) lus.push(['border-color', s.borderTopColor])
            const ombres = s.boxShadow === 'none' ? [] : s.boxShadow.match(/(rgba?|color|oklch|oklab)\([^)]*\)/g) ?? []
            for (const o of ombres) lus.push(['box-shadow', o])
            for (const [p, v] of lus) if (!admis.test(v)) fautes.push(`${el.className} ${pseudo ?? ''} ${p}: ${v}`)
          }
        }
        return { fautes: [...new Set(fautes)], vus: elements.length }
      })
      expect(fautes.vus).toBeGreaterThan(20)
      expect(fautes.fautes).toEqual([])
    })
  })

  test.describe(`le plan de la fiche à ${nom}`, () => {
    test.use({ viewport: taille })

    test('la page ne glisse pas : la fiche tient sous la barre de l’écran', async ({ page }) => {
      await ouvrirFiche(page)
      const zones = [CORPS, `${CORPS} .lw-bas-gauche .lw-fil__suite`, `${CORPS} .lw-zone.lw-bas-droite`]
      for (const zone of zones) {
        expect((await styles(page.locator(zone), ['position'])).position, zone).toBe('relative')
      }
      const enveloppe = page.locator('.layout-content > .route-fade')
      expect(await styles(enveloppe, ['display', 'flex-direction'])).toEqual({ display: 'flex', 'flex-direction': 'column' })
      expect(await styles(page.locator('.lw-page'), ['flex-grow', 'flex-shrink', 'flex-basis']))
        .toEqual({ 'flex-grow': '1', 'flex-shrink': '1', 'flex-basis': '0px' })
      const pagePosee = () => page.evaluate(() => {
        const c = document.querySelector('.layout-content')
        const f = document.querySelector('.lw-page').getBoundingClientRect()
        const s = getComputedStyle(c)
        const bas = c.getBoundingClientRect().bottom - parseFloat(s.paddingBottom) - parseFloat(s.borderBottomWidth)
        return {
          debord: c.scrollHeight - c.clientHeight,
          glisse: c.scrollTop + window.scrollY + document.documentElement.scrollTop,
          sousLaFiche: f.bottom - bas,
        }
      })
      // Aller au dernier champ puis au bas du fil : seules les zones bougent.
      await page.locator(`${CORPS} .lw-zone.lw-bas-droite`).evaluate((z) => {
        const cibles = z.querySelectorAll('input, select, textarea, button')
        cibles[cibles.length - 1].scrollIntoView({ block: 'end' })
      })
      await page.locator('.lw-fil__suite').evaluate((z) => z.lastElementChild.scrollIntoView({ block: 'end' }))
      const apres = await pagePosee()
      expect(apres.debord).toBeLessThanOrEqual(1)
      if (!telephone) expect(apres.glisse).toBe(0)
      expect(apres.sousLaFiche).toBeLessThanOrEqual(1)
    })

    test('la zone de note tient sur une ligne, à place fixe', async ({ page }) => {
      test.skip(telephone, 'au téléphone la note s’écrit dans une feuille')
      await ouvrirFiche(page)
      const zone = page.locator('.lw-context-timeline .chatter-note-box')
      const avant = await boite(zone)
      const champ = await boite(zone.locator('textarea.chatter-note-input'))
      const gestes = await boite(zone.locator('.chatter-note-actions'))
      expect(Math.abs((champ.y + champ.h / 2) - (gestes.y + gestes.h / 2))).toBeLessThan(6)
      expect(avant.h).toBeLessThanOrEqual(56)
      await page.locator('.lw-fil__puce', { hasText: 'Tout le détail' }).click()
      expect((await boite(zone)).y).toBeCloseTo(avant.y, 0)
    })
  })
}

for (const taille of BUREAUX) {
  test.describe(`le haut et le bas de la fiche à ${taille.width}×${taille.height}`, () => {
    test.use({ viewport: taille })

    test('le haut est une seule pièce : un fond, une ombre, aucune fente', async ({ page }) => {
      await ouvrirFiche(page)
      const haut = page.locator(`${CORPS} .lw-haut`)
      const gauche = page.locator(`${CORPS} .lw-haut > .lw-haut-gauche`)
      const action = page.locator(`${CORPS} .lw-haut-droite > .lw-action`)
      const h = await styles(haut, ['column-gap', 'row-gap', 'background-color', 'border-top-left-radius', 'box-shadow'])
      expect(h['column-gap']).toBe('0px')
      expect(h['row-gap']).toBe('0px')
      expect(h['background-color']).toBe(await jeton(haut, 'background-color', 'var(--surface)'))
      expect(h['background-color']).not.toBe('rgba(0, 0, 0, 0)')
      const rayon = await jeton(haut, 'border-top-left-radius', 'var(--r-carte)')
      expect(parseFloat(rayon)).toBeGreaterThan(0)
      expect(h['border-top-left-radius']).toBe(rayon)
      expect(h['box-shadow']).not.toBe('none')
      expect(await styles(gauche, ['box-shadow', 'background-color', 'border-top-left-radius']))
        .toEqual({ 'box-shadow': 'none', 'background-color': 'rgba(0, 0, 0, 0)', 'border-top-left-radius': '0px' })
      expect(await styles(action, [
        'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
      ])).toEqual({
        'border-top-left-radius': '0px', 'border-top-right-radius': rayon,
        'border-bottom-right-radius': rayon, 'border-bottom-left-radius': '0px',
      })
      const g = await boite(gauche)
      const d = await boite(page.locator(`${CORPS} .lw-haut > .lw-haut-droite`))
      expect(d.x - g.droite).toBeCloseTo(0, 0)
    })

    test('les noms d’étape tiennent sur une ligne ; les deux boutons sont sans icône', async ({ page }) => {
      await ouvrirFiche(page)
      const pas = page.locator('.lw-etapes__pas')
      await expect(pas).toHaveCount(6)
      for (let i = 0; i < 6; i += 1) {
        expect((await styles(pas.nth(i), ['white-space']))['white-space']).toBe('nowrap')
        // Une ligne par morceau de texte (le nom, et sa mention quand il y en a une).
        const hauteurs = await pas.nth(i).evaluate((el) => {
          const marche = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
          const rendu = []
          for (let t = marche.nextNode(); t; t = marche.nextNode()) {
            if (!t.textContent.trim()) continue
            const plage = document.createRange()
            plage.selectNodeContents(t)
            rendu.push(new Set(Array.from(plage.getClientRects(), (r) => Math.round(r.top))).size)
          }
          return rendu
        })
        expect(hauteurs.length).toBeGreaterThan(0)
        expect(hauteurs.every((n) => n === 1), `étape ${i} : ${hauteurs}`).toBe(true)
      }
      const gestes = page.locator('.lw-chiffres-geste')
      await expect(gestes).toHaveText(['Devis auto', 'Calepinage'])
      await expect(gestes.locator('svg, img, i')).toHaveCount(0)
      for (let i = 0; i < 2; i += 1) {
        for (const pseudo of ['::before', '::after']) {
          expect((await styles(gestes.nth(i), ['content'], pseudo)).content).toBe('none')
        }
      }
    })

    test('le bas garde au moins 300 px, même sous deux bandeaux', async ({ page }) => {
      await ouvrirFiche(page)
      const bas = page.locator(`${CORPS} .lw-bas`)
      expect(await styles(bas, ['flex-grow', 'flex-shrink', 'flex-basis']))
        .toEqual({ 'flex-grow': '1', 'flex-shrink': '0', 'flex-basis': '300px' })
      expect((await boite(bas)).h).toBeGreaterThanOrEqual(299.5)
      // Deux bandeaux de la taille des vrais, au-dessus du plan.
      await page.locator(CORPS).evaluate((corps) => {
        for (let i = 0; i < 2; i += 1) {
          const b = document.createElement('div')
          b.className = 'lw-banner lw-banner--warning'
          b.style.flex = 'none'
          b.style.height = '120px'
          corps.prepend(b)
        }
      })
      // Le bas ne s'écrase pas : c'est le corps qui défile, pas la page.
      expect((await boite(bas)).h).toBeGreaterThanOrEqual(299.5)
      const debord = await page.locator('.layout-content').evaluate((c) => c.scrollHeight - c.clientHeight)
      expect(debord).toBeLessThanOrEqual(1)
    })
  })
}

// L5F-242 — sur un écran tactile, aucune cible de la fiche sous 44 px de haut.
for (const taille of [TELEPHONE, { width: 1024, height: 768 }]) {
  test.describe(`les cibles tactiles à ${taille.width}×${taille.height}`, () => {
    test.use({ viewport: taille, hasTouch: true, isMobile: true })

    test('aucune cible visible de la fiche ne fait moins de 44 px de haut', async ({ page }) => {
      await ouvrirFiche(page)
      const petites = await page.locator('.lw-root').first().evaluate((racine) => {
        const cibles = racine.querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="checkbox"]')
        return [...cibles]
          .filter((el) => el.checkVisibility?.() !== false)
          .map((el) => ({ el, r: el.getBoundingClientRect() }))
          .filter(({ r }) => r.width > 0 && r.height > 0 && r.height < 43.5)
          .map(({ el, r }) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} ${Math.round(r.height)} px`)
      })
      expect(petites).toEqual([])
    })
  })
}
