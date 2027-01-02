// Nouveau fichier car : la forme de la fiche (géométrie, zones qui défilent) ne se mesure que dans un vrai navigateur
// ; ces mesures sont tenues à part des parcours métier.
// L5 CRM fiche — la FORME de la fiche d'un lead, mesurée dans le navigateur : le fil (date,
// ronds, ligne de temps, puces, note gardée en haut, sens du texte), le haut en une seule
// pièce et les zones qui défilent. La vraie pile (`seed_demo`), aucun réseau simulé.
import { test, expect } from '@playwright/test'
import { AUTH_FILE, API_DJANGO, lireJson, uniq, telephoneMobileUnique } from './helpers'

const BUREAUX = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]
const TELEPHONE = { width: 390, height: 844 }
const TAILLES = [...BUREAUX, TELEPHONE]

const AR_LONGUE = 'اتصل بي غدا على الساعة 18:30 مساء من فضلك\nشكرا'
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
  // Au téléphone le fil est replié derrière sa ligne de la carte « La fiche ».
  if (page.viewportSize().width < 768) await page.locator(`${CORPS} .lw-fiche-ligne--fil`).click()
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

// Les caractères de `motif` tels que l’écran les montre, rangés de gauche à droite.
const luDeGaucheADroite = (locator, motif) => locator.evaluate((el, cherche) => {
  const lettres = []
  const marche = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  for (let noeud = marche.nextNode(); noeud; noeud = marche.nextNode()) {
    for (let i = 0; i < noeud.length; i += 1) lettres.push({ noeud, i, c: noeud.data[i] })
  }
  const debut = lettres.map((l) => l.c).join('').indexOf(cherche)
  if (debut < 0) return null
  const plage = document.createRange()
  return lettres.slice(debut, debut + cherche.length).map((l) => {
    plage.setStart(l.noeud, l.i)
    plage.setEnd(l.noeud, l.i + 1)
    return { c: l.c, x: plage.getBoundingClientRect().left }
  }).sort((a, b) => a.x - b.x).map((l) => l.c).join('')
}, motif)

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

    test('une heure dans une note en arabe se lit « 18:30 » à l’écran (L5F-224)', async ({ page }) => {
      await ouvrirFiche(page)
      const arabes = [page.locator('.lw-fil__epingle .lw-fil__texte'), page.locator('.lw-fil__dit', { hasText: 'شكرا' })]
      for (const arabe of arabes) expect(await luDeGaucheADroite(arabe, '18:30')).toBe('18:30')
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
      await expect(gestes).toHaveText(['Devis automatique', 'Calepinage'])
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

// Le relevé de ce qui se voit dans la fiche : les fonds presque blancs, et les textes sous 4,5:1
// sur le fond réellement peint (les transparences sont composées, du fond vers le dessus).
const releverSombre = (page) => page.evaluate(() => {
  const toile = document.createElement('canvas')
  toile.width = toile.height = 1
  const cx = toile.getContext('2d', { willReadFrequently: true })
  const rgba = (couleur) => {
    cx.clearRect(0, 0, 1, 1)
    cx.fillStyle = couleur
    cx.fillRect(0, 0, 1, 1)
    const d = cx.getImageData(0, 0, 1, 1).data
    return [d[0], d[1], d[2], d[3] / 255]
  }
  const lum = (c) => {
    const [r, g, b] = c.slice(0, 3).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const poser = (dessus, dessous) => [0, 1, 2].map((i) => dessus[i] * dessus[3] + dessous[i] * (1 - dessus[3])).concat(1)
  const fondDe = (el) => {
    const couches = []
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e)
      if (s.backgroundImage.includes('gradient')) return null
      const c = rgba(s.backgroundColor)
      if (c[3] > 0) couches.push(c)
      if (c[3] >= 1) break
    }
    return couches.reduceRight((dessous, c) => poser(c, dessous), rgba('black'))
  }
  const nom = (e) => `${e.tagName.toLowerCase()}.${String(e.className?.baseVal ?? e.className).trim().split(/\s+/).slice(0, 3).join('.')}`
  const clairs = []
  const faibles = []
  for (const e of document.querySelectorAll('.lw-root *')) {
    const r = e.getBoundingClientRect()
    const s = getComputedStyle(e)
    if (!r.width || !r.height || s.visibility === 'hidden' || Number(s.opacity) === 0) continue
    if (e.closest('[aria-hidden="true"]:not(svg)') || e.closest('[disabled]')) continue
    if (rgba(s.backgroundColor)[3] > 0.5 && r.width > 40 && r.height > 16 && lum(rgba(s.backgroundColor)) > 0.85) {
      clairs.push(nom(e))
    }
    const ecrit = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
      || ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.tagName)
    const fond = ecrit ? fondDe(e) : null
    if (!fond) continue
    const [haut, bas] = [lum(poser(rgba(s.color), fond)), lum(fond)].sort((a, b) => b - a)
    const contraste = (haut + 0.05) / (bas + 0.05)
    if (contraste < 4.5) faibles.push(`${nom(e)} ${contraste.toFixed(2)}`)
  }
  return { clairs, faibles }
})

test.describe('la fiche en sombre, groupes ouverts', () => {
  test.use({ viewport: BUREAUX[0] })

  test('aucun bloc blanc et aucun texte sous 4,5:1', async ({ page }) => {
    const deja = await lireJson(await page.request.get(`${API_DJANGO}/records/activity-types/`), 'types')
    const type = (deja.results ?? deja)[0]?.id
    expect(type, 'un type d’activité dans la base d’essai').toBeTruthy()
    for (const summary of ['Relance à faire', 'Relance faite']) {
      const a = await lireJson(await page.request.post(`${API_DJANGO}/records/activities/`, {
        data: { model: 'crm.lead', id: leadId, activity_type: type, summary, due_date: '2030-01-07' },
      }), 'activité')
      if (summary === 'Relance faite') {
        await lireJson(await page.request.post(`${API_DJANGO}/records/activities/${a.id}/done/`, { data: {} }), 'fait')
      }
    }
    await ouvrirFiche(page)
    await page.evaluate(() => document.documentElement.classList.add('dark'))
    await page.getByRole('button', { name: 'Tout ouvrir' }).click()
    await expect(page.locator(`${CORPS} .act-item`).first()).toBeVisible()
    await page.locator(`${CORPS} .act-head button`, { hasText: 'Planifier une activité' }).click()
    await expect(page.locator(`${CORPS} .act-form`)).toBeVisible()
    expect(await releverSombre(page)).toEqual({ clairs: [], faibles: [] })
  })
})

test.describe('la fiche en clair, groupes ouverts', () => {
  test.use({ viewport: BUREAUX[1] })

  test('aucun texte sous 4,5:1, la forme d’un numéro seulement à la saisie', async ({ page }) => {
    await ouvrirFiche(page)
    await page.getByRole('button', { name: 'Tout ouvrir' }).click()
    await expect(page.locator(`${CORPS} .act-head`)).toBeVisible()
    const telephone = page.locator(`${CORPS} #lf-telephone`)
    const forme = page.locator(`${CORPS} [data-testid="lf-tel-hint"]`)
    await expect(forme).toBeHidden()
    await expect(page.getByText('cliquez pour choisir').first()).toBeVisible()
    expect((await releverSombre(page)).faibles).toEqual([])
    await telephone.fill('0612345678')
    await expect(forme).toBeVisible()
    expect((await releverSombre(page)).faibles).toEqual([])
    await telephone.press('Escape')
  })
})

test.describe('L5F-228 — un champ date vide au téléphone', () => {
  test.use({ viewport: TELEPHONE, hasTouch: true, isMobile: true })

  test('se dit « + Ajouter » comme les autres champs vides, et rend la saisie du navigateur au focus', async ({ page }) => {
    await ouvrirFiche(page)
    await page.getByRole('button', { name: 'Tout ouvrir' }).click()
    const champ = page.locator(`${CORPS} #lf-date-cloture`)
    const texte = () => champ.evaluate((el) => getComputedStyle(el, '::before').content)
    await champ.scrollIntoViewIfNeeded()
    await expect.poll(texte).toBe('"+ Ajouter"')
    const couleurs = await champ.evaluate((el) => [
      getComputedStyle(el, '::before').color,
      getComputedStyle(el.closest('.lw-body--edit').querySelector('#lf-telephone'), '::placeholder').color,
    ])
    expect(couleurs[0]).toBe(couleurs[1])
    await champ.focus()
    expect(await texte()).toBe('none')
    await champ.fill('2030-01-07')
    await champ.blur()
    expect(await texte()).toBe('none')
    await champ.fill('')
    await champ.blur()
    await expect.poll(texte).toBe('"+ Ajouter"')
  })
})

// Maquette : le menu des étapes a un titre et l'étape courante s'y lit en gras, jamais grisée.
test.describe('le menu des étapes', () => {
  test.use({ viewport: BUREAUX[1] })

  test('titre, petites barres, courante en gras et pleine', async ({ page }) => {
    await ouvrirFiche(page)
    await page.locator(`${CORPS} .lw-etapes__changer`).click()
    const menu = page.getByRole('menu')
    await expect(menu).toContainText('Changer l\'étape')
    const courante = menu.getByRole('menuitem', { name: /, en cours$/ })
    const autre = menu.getByRole('menuitem').last()
    expect(await styles(courante, ['opacity', 'font-weight'])).toEqual({ opacity: '1', 'font-weight': '600' })
    expect((await styles(autre, ['font-weight']))['font-weight']).toBe('400')
    const barre = await boite(courante.locator('.lw-barres u').first())
    expect([barre.w, barre.h]).toEqual([4, 12])
  })
})

test.describe('la bulle « Passée de … à … »', () => {
  test.use({ viewport: BUREAUX[1] })

  test('le nom du lead s’écrit dans la couleur de la bulle, en clair comme en sombre (D8)', async ({ page }) => {
    const lead = await lireJson(await page.request.post(`${API_DJANGO}/crm/leads/`, {
      data: { nom: uniq('Bulle E2E'), telephone: telephoneMobileUnique() },
    }), 'création du lead')
    await page.goto(`/crm/leads/${lead.id}`)
    await page.locator(`${CORPS} .lw-etapes__changer`).click()
    await page.getByRole('menu').getByRole('menuitem').nth(1).click()
    const bulle = page.locator('[data-sonner-toast].sg-annule')
    const nom = bulle.locator('[data-description]')
    await expect(nom).toContainText('Bulle E2E')
    for (const sombre of [false, true]) {
      await page.evaluate((s) => document.documentElement.classList.toggle('dark', s), sombre)
      await expect.poll(async () => (await styles(nom, ['color'])).color).toBe((await styles(bulle, ['color'])).color)
    }
  })
})

// Le bas de la fiche à l'ordinateur : la carte « Énergie » et « Le reste de la fiche ».
for (const taille of BUREAUX) {
  test.describe(`le bas à droite à ${taille.width}×${taille.height}`, () => {
    test.use({ viewport: taille })

    test('chaque libellé d’énergie et sa valeur sur une ligne, sans chevauchement', async ({ page }) => {
      const lead = await lireJson(await page.request.post(`${API_DJANGO}/crm/leads/`, {
        data: { nom: uniq('Énergie E2E'), telephone: telephoneMobileUnique(), facture_hiver: '1975' },
      }), 'création du lead')
      await page.goto(`/crm/leads/${lead.id}`)
      await expect(page.locator(`${CORPS} .lw-energie__valeur`).first()).toBeVisible()
      const serres = await page.locator(`${CORPS} .lw-energie__ch`).evaluateAll((lignes) => lignes.flatMap((ligne) => {
        const nom = ligne.querySelector('label')
        const valeur = ligne.querySelector('.lw-energie__valeur, .lw-energie__vide')
        if (!nom || !valeur) return []
        const n = nom.getBoundingClientRect()
        const v = valeur.getBoundingClientRect()
        const memeLigne = v.top < n.bottom && n.top < v.bottom
        if (!memeLigne) return [`${nom.textContent} à la ligne`]
        return v.left - n.right < 6 ? [`${nom.textContent} ${Math.round(v.left - n.right)}`] : []
      }))
      expect(serres).toEqual([])
    })

    test('« Énergie » ne passe jamais sous « Le reste de la fiche »', async ({ page }) => {
      await ouvrirFiche(page)
      const ecart = () => page.locator(`${CORPS} .lw-bas-droite`).evaluate((colonne) => {
        const carte = colonne.querySelector('.lw-energie').getBoundingClientRect()
        const table = colonne.querySelector('.lw-table').getBoundingClientRect()
        return Math.round(table.top - carte.bottom - parseFloat(getComputedStyle(colonne).rowGap))
      })
      expect(await ecart()).toBe(0)
      // La saisie agrandit la ligne : la table descend avec elle.
      await page.locator(`${CORPS} .lw-energie__ch`).nth(1).locator('input, select').first().focus()
      expect(await ecart()).toBe(0)
    })

    test('« Tout ouvrir » : chaque titre de groupe reste au-dessus de SES champs', async ({ page }) => {
      await ouvrirFiche(page)
      await page.getByRole('button', { name: 'Tout ouvrir' }).click()
      const ecarts = await page.locator(`${CORPS} .lw-table-ligne[aria-expanded="true"]`).evaluateAll(
        (titres) => titres.map((titre) => {
          const t = titre.getBoundingClientRect()
          const c = titre.nextElementSibling.getBoundingClientRect()
          return [Math.round(c.top - t.bottom), Math.round(c.width - t.width)]
        }),
      )
      expect(ecarts.length).toBeGreaterThan(2)
      expect(ecarts).toEqual(ecarts.map(() => [0, 0]))
    })
  })
}

// Un doublon se lit après la fiche : le bandeau qu'il pose ne doit déplacer ni la note ni le fil.
for (const taille of BUREAUX) {
  test.describe(`bandeau tardif à ${taille.width}×${taille.height}`, () => {
    test.use({ viewport: taille })

    test('« doublon probable » arrive sans déplacer la note, le fil, Énergie ni la page', async ({ page }) => {
      const telephone = telephoneMobileUnique()
      const creer = async (nomLead) => lireJson(await page.request.post(`${API_DJANGO}/crm/leads/`, {
        data: { nom: uniq(nomLead), telephone, ville: 'Casablanca' },
      }), nomLead)
      await creer('Jumeau E2E')
      const lead = await creer('Doublé E2E')
      // La réponse est la vraie, seulement retenue : elle part quand la fiche est là et que la mesure a commencé.
      let liberer
      const fichePrete = new Promise((fin) => { liberer = fin })
      await page.route(/\/crm\/leads\/\d+\/duplicates\//, async (route) => {
        await fichePrete
        await route.continue()
      })
      await page.goto(`/crm/leads/${lead.id}`)
      await expect(page.locator(`${CORPS} .lw-fil__suite`)).toBeVisible()
      await expect(page.locator(`${CORPS} .lw-bas-gauche textarea`)).toBeVisible()
      // Un relevé à chaque image affichée, avant, pendant et après l'arrivée du bandeau.
      await page.evaluate((corps) => {
        const mesure = { vues: new Set(), images: 0 }
        window.__mesureFiche = mesure
        const relever = () => {
          const c = document.querySelector(corps)
          const haut = (s) => Math.round(c.querySelector(s).getBoundingClientRect().top)
          const zone = document.querySelector('.layout-content')
          mesure.vues.add(`note ${haut('.lw-bas-gauche textarea')} fil ${haut('.lw-fil__suite')} énergie ${haut('.lw-energie-place')} page ${zone.scrollHeight - zone.clientHeight}`)
          mesure.images += 1
          requestAnimationFrame(relever)
        }
        relever()
      }, CORPS)
      const images = () => page.evaluate(() => window.__mesureFiche.images)
      await expect(page.getByText(/doublon probable/)).toHaveCount(0)
      liberer()
      await expect(page.getByText(/doublon probable/).first()).toBeVisible()
      const aLArrivee = await images()
      await expect.poll(images).toBeGreaterThan(aLArrivee + 60)
      const releves = await page.evaluate(() => [...window.__mesureFiche.vues])
      expect(releves).toHaveLength(1)
      expect(releves[0]).toMatch(/page 0$/)
      // Le bandeau posé ne laisse pas de trou : le bloc suivant le suit de près.
      const trou = await page.evaluate((corps) => {
        const pose = document.querySelector(`${corps} .lw-bandeaux-tardifs`)
        const dernier = pose.lastElementChild.getBoundingClientRect()
        // Comparé à l'écart ordinaire entre deux pièces de la colonne.
        const ecart = parseFloat(getComputedStyle(pose.parentElement).rowGap) || 0
        return Math.round(pose.nextElementSibling.getBoundingClientRect().top - dernier.bottom - ecart)
      }, CORPS)
      expect(trou).toBeLessThanOrEqual(4)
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
        // Le champ de fichier est caché (1 px) : la cible touchée est le trombone qui l'ouvre.
        const cibles = racine.querySelectorAll('button, a[href], input:not([type="hidden"], [type="file"]), select, textarea, summary, [role="checkbox"]')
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

// Essai 2 — au téléphone : l'étape tient à l'en-tête, une seule barre en bas, rien d'orphelin.
test.describe('la fiche par son adresse au téléphone', () => {
  test.use({ viewport: TELEPHONE, hasTouch: true, isMobile: true })

  test('l’étape prolonge l’en-tête et la prochaine action la suit sans vide', async ({ page }) => {
    await ouvrirFiche(page)
    const gauche = await boite(page.locator(`${CORPS} .lw-haut-gauche`))
    const etapes = await boite(page.locator(`${CORPS} .lw-etapes`))
    const action = await boite(page.locator(`${CORPS} .lw-action`))
    expect(action.y - etapes.bas).toBeLessThanOrEqual(32)
    expect(gauche.x).toBeCloseTo(0, 0)
    expect(gauche.w).toBeCloseTo(TELEPHONE.width, 0)
  })

  test('aucune ligne du bandeau ne finit par un point ; l’étoile fait 44 px', async ({ page }) => {
    await ouvrirFiche(page)
    const fins = await page.locator('.lw-bandeau-ligne2').evaluate((p) => {
      const lignes = new Map()
      for (const e of p.children) {
        const r = e.getBoundingClientRect()
        lignes.set(Math.round((r.top + r.height / 2) / 12), e.textContent.trim())
      }
      return [...lignes.values()]
    })
    expect(fins).not.toContain('·')
    // Ni ne commence par un : le point d'un début de ligne tombe dans la bande rognée à gauche.
    await expect(page.locator('.lw-bandeau-ligne2')).toHaveCSS('clip-path', 'inset(-20px -20px -20px 14px)')
    const etoile = await boite(page.locator('.route-fade > div:not(.lw-page) button'))
    expect(etoile.w).toBeGreaterThanOrEqual(43.5)
    expect(etoile.h).toBeGreaterThanOrEqual(43.5)
  })

  test('la carte « La fiche » ne bouge plus après son premier affichage', async ({ page }) => {
    const images = (n) => page.evaluate((total) => new Promise((fin) => {
      let reste = total
      const suivante = () => { reste -= 1; if (reste > 0) requestAnimationFrame(suivante); else fin() }
      requestAnimationFrame(suivante)
    }), n)
    // Les étapes arrivent après la fiche : la réponse est la vraie, rendue une fois la carte montée.
    await page.route(/\/crm\/relance-etapes\/\?.*lead=/, async (route) => {
      await page.locator('.lw-body--edit .lw-bas').first().waitFor({ state: 'attached' })
      await images(10)
      await route.continue()
    })
    // Un relevé à chaque image où la carte se voit (jamais sous la couche d’attente).
    await page.addInitScript((corps) => {
      window.__carte = new Set()
      const relever = () => {
        const carte = document.querySelector(`${corps} .lw-bas`)
        if (carte && !carte.closest('[aria-hidden="true"]')) window.__carte.add(Math.round(carte.getBoundingClientRect().top))
        requestAnimationFrame(relever)
      }
      requestAnimationFrame(relever)
    }, CORPS)
    await page.goto(`/crm/leads/${leadId}`)
    await expect(page.locator(`${CORPS} .lw-action .cs-action__titre`)).toBeVisible()
    await expect(page.locator(`${CORPS} .lw-action [aria-busy="true"]`)).toHaveCount(0)
    await images(30)
    expect(await page.evaluate(() => [...window.__carte])).toHaveLength(1)
  })

  test('une seule barre en bas : celle du pouce', async ({ page }) => {
    await ouvrirFiche(page)
    await expect(page.locator('.bottom-tabbar')).toBeHidden()
    expect((await boite(page.locator('.lw-thumbbar'))).bas).toBeCloseTo(TELEPHONE.height, 0)
  })

  test('les quatre filtres du fil et les trois chiffres tiennent chacun sur une ligne', async ({ page }) => {
    await ouvrirFiche(page)
    const hauts = (l) => l.evaluateAll((els) => [...new Set(els.map((e) => Math.round(e.getBoundingClientRect().top)))])
    expect(await hauts(page.locator(`${CORPS} .lw-fil__puce`))).toHaveLength(1)
    await page.locator(`${CORPS} .lw-fiche-ligne, ${CORPS} .lw-table-ligne`).filter({ hasText: 'Devis et conception' }).first().click()
    const chiffres = page.locator(`${CORPS} .lw-chiffre`)
    await expect(chiffres).toHaveCount(3)
    // Un devis et une puissance longs : le pire des libellés courants.
    await chiffres.nth(1).locator('.lw-chiffre-n, .lw-chiffre-vide').evaluate((el) => { el.innerHTML = '12,78 <small>kWc, 18 panneaux</small>' })
    expect(await hauts(chiffres)).toHaveLength(1)
  })
})

for (const taille of BUREAUX) {
  test.describe(`la fiche par son adresse à ${taille.width}×${taille.height}`, () => {
    test.use({ viewport: taille })

    test('la fiche remplit l’écran, l’étoile dans son bandeau, l’invite de la note entière', async ({ page }) => {
      await ouvrirFiche(page)
      const zone = await boite(page.locator('.layout-content'))
      const fiche = await boite(page.locator('.lw-page'))
      expect(fiche.y).toBeCloseTo(zone.y, 0)
      expect(fiche.bas).toBeCloseTo(zone.bas, 0)
      const bandeau = await boite(page.locator('.lw-bandeau'))
      const etoile = await boite(page.locator('.route-fade > div:not(.lw-page) button'))
      expect(etoile.y).toBeGreaterThanOrEqual(bandeau.y)
      expect(etoile.bas).toBeLessThanOrEqual(bandeau.bas)
      // Elle ne recouvre ni le retour ni le rond.
      expect(etoile.x).toBeGreaterThanOrEqual((await boite(page.locator('.lw-retour-liste'))).droite)
      expect(etoile.droite).toBeLessThanOrEqual((await boite(page.locator('.lw-bandeau > .sg-rond'))).x)
      const champ = page.locator(`${CORPS} textarea.chatter-note-input`)
      await expect.poll(() => champ.evaluate((el) => {
        const s = getComputedStyle(el)
        const cx = document.createElement('canvas').getContext('2d')
        cx.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`
        return cx.measureText(el.placeholder).width - (el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight))
      })).toBeLessThanOrEqual(0)
    })
  })
}

// L5F-243 — la liste permise de la maquette approuvée : 12, 13, 14, 16, 18, 20 et 24 px ;
// 400 et 600, 700 dans les ronds à initiales seulement. Relevé sur tout texte dessiné (dont
// les saisies, les invites et les portails : menus, dialogues, journal d'appel).
const releverTypo = (page) => page.evaluate(() => {
  const TAILLES_PERMISES = ['12px', '13px', '14px', '16px', '18px', '20px', '24px']
  const nom = (e) => `${e.tagName.toLowerCase()}.${String(e.className?.baseVal ?? e.className).trim().split(/\s+/).slice(0, 3).join('.')}`
  const fautes = new Set()
  let vus = 0
  const juger = (e, s, suffixe = '') => {
    vus += 1
    const rond = e.closest('.sg-rond, .chatter-item > span[title]')
    const graisses = rond ? ['400', '600', '700'] : ['400', '600']
    if (TAILLES_PERMISES.includes(s.fontSize) && graisses.includes(s.fontWeight)) return
    const parent = e.parentElement ? ` < ${nom(e.parentElement)}` : ''
    fautes.add(`${nom(e)}${suffixe}${parent} ${s.fontSize}/${s.fontWeight}`)
  }
  const racines = '.lw-page, .lw-page *, [role="menu"], [role="menu"] *, [role="dialog"], [role="dialog"] *, .clp-popover *'
  for (const e of document.querySelectorAll(racines)) {
    if (e.closest('svg, [aria-hidden="true"]') || e.checkVisibility?.() === false) continue
    const r = e.getBoundingClientRect()
    if (r.width <= 1 || r.height <= 1) continue
    const saisie = e.matches('input:not([type="checkbox"], [type="radio"], [type="file"], [type="range"]), select, textarea')
    if (saisie || [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) juger(e, getComputedStyle(e))
    if (saisie && e.placeholder) juger(e, getComputedStyle(e, '::placeholder'), '::placeholder')
    for (const pseudo of ['::before', '::after']) {
      const s = getComputedStyle(e, pseudo)
      if (/^"[^"]*\S[^"]*"/.test(s.content) && s.display !== 'none') juger(e, s, pseudo)
    }
  }
  return { fautes: [...fautes].sort(), vus }
})

for (const taille of TAILLES) {
  test.describe(`tailles et graisses à ${taille.width}×${taille.height}`, () => {
    test.use({ viewport: taille })
    const telephone = taille.width < 768

    test('rien hors de la liste permise : fiche, groupes, menus, journal d’appel', async ({ page }) => {
      await ouvrirFiche(page)
      const fautes = new Set()
      const relever = async (etat, minimum = 20) => {
        const releve = await releverTypo(page)
        expect(releve.vus, etat).toBeGreaterThan(minimum)
        for (const f of releve.fautes) fautes.add(`${f}  [${etat}]`)
      }
      await relever('à l’arrivée')
      if (telephone) {
        // Chaque ligne de « La fiche » s'ouvre à son tour.
        await page.goto(`/crm/leads/${leadId}`)
        const lignes = page.locator(`${CORPS} .lw-fiche-ligne, ${CORPS} .lw-table-ligne`)
        await expect(lignes.first()).toBeVisible()
        await relever('téléphone')
        for (let i = 0; i < await lignes.count(); i += 1) {
          if (!await lignes.nth(i).isVisible()) continue
          await lignes.nth(i).click()
          await relever(`ligne ${i}`)
          await page.goto(`/crm/leads/${leadId}`)
          await expect(lignes.first()).toBeVisible()
        }
      } else {
        await page.locator('.lw-fil__puce', { hasText: 'Tout le détail' }).click()
        await page.getByRole('button', { name: 'Tout ouvrir' }).click()
        await expect(page.locator(`${CORPS} .act-head`)).toBeVisible()
        await relever('groupes ouverts')
        await page.locator(`${CORPS} .lw-etapes__changer`).click()
        await expect(page.getByRole('menu')).toBeVisible()
        await relever('menu des étapes', 5)
        await page.keyboard.press('Escape')
        await page.locator(`${CORPS} [data-call-log-trigger]`).first().click()
        await expect(page.locator('.clp-popover')).toBeVisible()
        await relever('journal d’appel', 5)
      }
      expect([...fautes]).toEqual([])
    })
  })
}

// L5F-244 — la couleur garde un sens, et la zone de note se voit.
// « Vive » : pixel à saturation ET valeur d'au moins 0,4 (modèle TSV), sur la fiche sans la barre de
// l'application. Seuils : ce qui a été relevé sur la maquette approuvée, 2,23 % à l'ordinateur et
// 2,47 % au téléphone (écran entier, bouton or « Appeler » compris).
async function partVive(page, style) {
  const haut = (await boite(page.locator('.lw-page'))).y
  const { width, height } = page.viewportSize()
  const clip = { x: 0, y: haut, width, height: height - haut }
  const image = (await page.screenshot({ clip, style })).toString('base64')
  return page.evaluate(async (donnees) => {
    const img = new Image()
    img.src = `data:image/png;base64,${donnees}`
    await img.decode()
    const toile = document.createElement('canvas')
    toile.width = img.width
    toile.height = img.height
    const cx = toile.getContext('2d', { willReadFrequently: true })
    cx.drawImage(img, 0, 0)
    const d = cx.getImageData(0, 0, img.width, img.height).data
    let vifs = 0
    for (let i = 0; i < d.length; i += 4) {
      const haut = Math.max(d[i], d[i + 1], d[i + 2])
      const bas = Math.min(d[i], d[i + 1], d[i + 2])
      if (haut >= 0.4 * 255 && haut - bas >= 0.4 * haut) vifs += 1
    }
    return (100 * vifs) / (d.length / 4)
  }, image)
}

// Le contour d'un champ (bordure, sinon anneau en ombre) contre le fond qui l'entoure.
const contrasteContour = (champ) => champ.evaluate((el) => {
  const toile = document.createElement('canvas')
  toile.width = toile.height = 1
  const cx = toile.getContext('2d', { willReadFrequently: true })
  const peindre = (...couleurs) => {
    cx.clearRect(0, 0, 1, 1)
    for (const c of couleurs) {
      cx.fillStyle = c
      cx.fillRect(0, 0, 1, 1)
    }
    return [...cx.getImageData(0, 0, 1, 1).data].slice(0, 3)
  }
  const lum = (c) => {
    const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const fonds = []
  for (let e = el.parentElement; e; e = e.parentElement) fonds.unshift(getComputedStyle(e).backgroundColor)
  const s = getComputedStyle(el)
  const anneau = /^((?:rgba?|color|oklch|oklab)\([^)]*\)) 0px 0px 0px [1-9]\S*/.exec(s.boxShadow)
  const trait = parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== 'none' ? s.borderTopColor : anneau?.[1]
  if (!trait) return 1
  const [haut, bas] = [lum(peindre(...fonds, trait)), lum(peindre(...fonds))].sort((a, b) => b - a)
  return Math.round((100 * (haut + 0.05)) / (bas + 0.05)) / 100
})

for (const taille of TAILLES) {
  test.describe(`couleur et note à ${taille.width}×${taille.height}`, () => {
    test.use({ viewport: taille })

    for (const theme of ['clair', 'sombre']) {
      test(`${theme} : pas plus de couleurs vives que la maquette, la zone de note à 3:1`, async ({ page }) => {
        const telephone = taille.width < 768
        // En sombre, le panneau « Prochaine action » est le composant partagé du suivi : sa teinte (l'accent du
        // thème, L5S-181) n'est pas décidée par la fiche et la maquette n'a pas de version sombre ; il est
        // masqué, et le bouton or du téléphone avec lui. En clair rien n'est masqué.
        const style = theme === 'sombre'
          ? `.lw-action${telephone ? ', .lw-pouce--appeler' : ''} { visibility: hidden !important; }`
          : undefined
        const seuil = telephone && theme === 'clair' ? 2.47 : 2.23
        const juger = async (etat) => {
          const part = await partVive(page, style)
          console.log(`[L5F-244] ${taille.width} ${theme} ${etat} : ${part.toFixed(2)} % de couleurs vives`)
          expect(part, etat).toBeLessThanOrEqual(seuil)
        }
        if (telephone) {
          // L'écran d'arrivée, celui que dessine la maquette : le fil replié.
          await page.goto(`/crm/leads/${leadId}`)
          await expect(page.locator(`${CORPS} .lw-fil__epingle`)).toBeVisible()
          await expect(page.locator(`${CORPS} .lw-action .cs-action__surtitre`)).toBeVisible()
          await expect(page.locator(`${CORPS} .lw-action [aria-busy="true"]`)).toHaveCount(0)
          await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' })
          if (theme === 'sombre') await page.evaluate(() => document.documentElement.classList.add('dark'))
          await juger('à l’arrivée')
        }
        await ouvrirFiche(page)
        if (theme === 'sombre') await page.evaluate(() => document.documentElement.classList.add('dark'))
        await juger('fil ouvert')
        const zone = page.locator(`${CORPS} .chatter-note-box`).locator('visible=true').first()
        const contour = await contrasteContour(zone)
        console.log(`[L5F-244] ${taille.width} ${theme} : contour de la note ${contour}:1`)
        expect(contour).toBeGreaterThanOrEqual(3)
        if (taille.width >= 768) return
        // Au téléphone, la même zone s'ouvre aussi en feuille depuis la barre du bas.
        await page.locator('.lw-thumbbar-btn', { hasText: 'Note' }).click()
        const feuille = page.locator('.lw-note-feuille textarea.chatter-note-input')
        await expect(feuille).toBeVisible()
        await feuille.blur()
        const saisie = await contrasteContour(feuille)
        console.log(`[L5F-244] feuille ${theme} : contour de la note ${saisie}:1`)
        expect(saisie).toBeGreaterThanOrEqual(3)
      })
    }
  })
}

// Essai 3, téléphone et tactile : un lead professionnel aux champs chiffrés remplis, tous groupes ouverts.
const toutOuvrir = async (page, id) => {
  await page.goto(`/crm/leads/${id}`)
  await expect(page.locator(`${CORPS} .lw-action [aria-busy="true"]`)).toHaveCount(0)
  await page.getByRole('button', { name: 'Tout ouvrir' }).click()
  await expect(page.locator(`${CORPS} .act-item`).first()).toBeVisible()
}

const ciblesBasses = (page) => page.locator('.lw-root').first().evaluate((racine) => [
  ...racine.querySelectorAll('button, a[href], input:not([type="hidden"], [type="file"]), select, textarea, summary'),
]
  .filter((el) => el.checkVisibility?.() !== false)
  .map((el) => ({ el, r: el.getBoundingClientRect() }))
  .filter(({ r }) => r.width > 0 && r.height > 0 && r.height < 43.5)
  .map(({ el, r }) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} « ${el.textContent.trim().slice(0, 30)} » ${Math.round(r.height)} px`))

test.describe('les groupes ouverts au toucher', () => {
  let proId

  test.beforeAll(async ({ playwright }, info) => {
    const api = await playwright.request.newContext({
      baseURL: info.project.use.baseURL, storageState: AUTH_FILE,
    })
    const telephone = telephoneMobileUnique()
    const lead = await lireJson(await api.post(`${API_DJANGO}/crm/leads/`, {
      data: { nom: uniq('Forme E2E Atelier'), telephone, ville: 'Casablanca', type_installation: 'commercial' },
    }), 'création du lead')
    proId = lead.id
    await lireJson(await api.patch(`${API_DJANGO}/crm/leads/${proId}/`, {
      data: { facture_hiver: '18500', montant_estime: '650000', compteur_puissance_kva: '80' },
    }), 'valeurs')
    await api.dispose()
  })

  test.describe('à 390', () => {
    test.use({ viewport: TELEPHONE, hasTouch: true, isMobile: true })

    // D7 : la carte de relance garde ses gestes dans elle-même.
    test('les gestes d’une activité restent dans leur carte', async ({ page }) => {
      await toutOuvrir(page, proId)
      const dehors = await page.locator(`${CORPS} .act-item`).evaluateAll((cartes) => cartes.flatMap((carte) => {
        const c = carte.getBoundingClientRect()
        return [...carte.querySelectorAll('button')]
          .map((b) => ({ b, r: b.getBoundingClientRect() }))
          .filter(({ r }) => r.left < c.left - 0.5 || r.right > c.right + 0.5)
          .map(({ b }) => b.textContent.trim() || b.className)
      }))
      expect(dehors).toEqual([])
    })

    // N° 8 : au repos, un champ chiffré se lit comme à l'ordinateur.
    test('les valeurs au repos se lisent en forme, pas en valeur brute', async ({ page }) => {
      await toutOuvrir(page, proId)
      for (const [champ, lu] of [['#lf-montant-estime', /^650\s000/], ['#lf-compteur-puissance-kva', /^80$/], ['#lf-telephone', /^\+212\s/]]) {
        const pose = page.locator(`${CORPS} ${champ}`)
        const texte = pose.locator('xpath=preceding-sibling::span[contains(@class, "lw-lu__texte")]')
        await expect(texte).toBeVisible()
        await expect(texte).toHaveText(lu)
        await expect(pose).toHaveCSS('color', 'rgba(0, 0, 0, 0)')
        // Les deux boîtes d'un même coup : entre deux lectures, la page défile encore.
        const ecart = await pose.evaluate((el) => {
          const i = el.getBoundingClientRect()
          const t = el.parentElement.querySelector(':scope > .lw-lu__texte').getBoundingClientRect()
          return { y: Math.abs(t.y - i.y), h: Math.abs(t.height - i.height) }
        })
        expect(ecart.y).toBeLessThanOrEqual(1)
        expect(ecart.h).toBeLessThanOrEqual(1)
        await pose.focus()
        await expect(pose).not.toHaveCSS('color', 'rgba(0, 0, 0, 0)')
        await expect(texte).toBeHidden()
        await pose.blur()
      }
      await expect(page.locator(`${CORPS} .form-hint`, { hasText: 'Forme normalisée' }).first()).toBeHidden()
    })

    // N° 17 : la feuille des étapes porte les cinq barres de la maquette.
    test('la feuille des étapes montre cinq barres par étape', async ({ page }) => {
      await page.goto(`/crm/leads/${proId}`)
      await page.locator(`${CORPS} .lw-etapes__ligne`).click()
      const choix = page.locator('.lw-etapes-feuille__choix')
      await expect(choix.first()).toBeVisible()
      const n = await choix.count()
      expect(n).toBeGreaterThan(3)
      for (let i = 0; i < n; i += 1) {
        // Froid est à part du parcours : un trait pointillé au lieu des cinq barres.
        const barres = choix.nth(i).locator('.lw-barres')
        await expect(barres).toHaveCount(1)
        if (!await barres.evaluate((el) => el.classList.contains('lw-barres--froid'))) {
          await expect(barres.locator('u')).toHaveCount(5)
        }
      }
      await expect(page.locator('.lw-etapes-feuille .ui-status-pill, .lw-etapes-feuille [data-status]')).toHaveCount(0)
    })

    // D12 : un groupe ouvert se voit à son chevron.
    test('le chevron d’un groupe ouvert pointe vers le bas', async ({ page }) => {
      await toutOuvrir(page, proId)
      const chevrons = page.locator(`${CORPS} .lw-table-ligne[aria-expanded="true"] .lw-table-chevron`)
      expect(await chevrons.count()).toBeGreaterThan(0)
      await expect(chevrons.first()).not.toHaveCSS('transform', 'none')
    })

    // N° 20 : aucun petit bouton seul sur sa ligne.
    test('« Appliquer un plan » suit son titre et « Nouveau devis » prend sa ligne', async ({ page }) => {
      await toutOuvrir(page, proId)
      const titre = await boite(page.locator(`${CORPS} .lw-context-activites-head h4`))
      const plan = await boite(page.locator(`${CORPS} .lw-context-activites-head button`))
      expect(plan.y).toBeLessThan(titre.bas)
      expect(plan.x).toBeGreaterThanOrEqual(titre.droite)
      const rangee = await boite(page.locator(`${CORPS} .lw-context-devis-nouveau`))
      const devis = await boite(page.getByTestId('lw-devis-edition'))
      expect(devis.w).toBeCloseTo(rangee.w, 0)
    })

    // N° 21 : le pied de la création a ses marges et son interrupteur sa forme.
    test('le pied du formulaire de création garde ses marges et son interrupteur', async ({ page }) => {
      await page.goto('/crm/leads?new=1')
      await page.getByText('Formulaire complet').click()
      const pied = page.locator('.lw-footer-create')
      await expect(pied).toBeVisible()
      for (const b of await pied.locator('button:not([role="switch"]), label').all()) {
        const r = await boite(b)
        expect(r.x).toBeGreaterThanOrEqual(12)
        expect(r.droite).toBeLessThanOrEqual(TELEPHONE.width - 12)
      }
      const inter = await boite(pied.getByRole('switch'))
      expect(inter.h).toBeCloseTo(20, 0)
      expect(inter.w).toBeCloseTo(36, 0)
      expect((await boite(pied.locator('label'))).h).toBeGreaterThanOrEqual(43.5)
    })
  })

  for (const taille of [TELEPHONE, { width: 1024, height: 768 }]) {
    test.describe(`à ${taille.width} de large`, () => {
      test.use({ viewport: taille, hasTouch: true, isMobile: true })

      // L5F-242 : champs et liens des groupes ouverts compris.
      test('tous groupes ouverts, aucune cible sous 44 px', async ({ page }) => {
        await toutOuvrir(page, proId)
        // Le renvoi de l'administrateur vers les réglages est dit une fois. Au téléphone il vit dans l'onglet
        // Devis, qui dit d'abord les champs manquants de ce lead : ses liens ne se mesurent ici qu'à 1024.
        if (taille.width >= 768) await expect(page.locator(`${CORPS} .lw-chiffres-refus a`).first()).toBeAttached()
        expect(await ciblesBasses(page)).toEqual([])
      })
    })
  }
})

// Les étapes de suivi se lisent après la fiche : le haut a déjà leur hauteur, signé ou non (L5F-245).
test.describe('le haut de la fiche à 1440×900', () => {
  test.use({ viewport: BUREAUX[0] })

  for (const signe of [true, false]) {
    test(`lead ${signe ? 'signé' : 'avec un devis en cours'} : rien ne descend après le premier affichage`, async ({ page }) => {
      const api = page.request
      const lead = await lireJson(await api.post(`${API_DJANGO}/crm/leads/`, {
        data: { nom: uniq('Haut E2E'), telephone: telephoneMobileUnique(), ville: 'Casablanca' },
      }), 'création du lead')
      const devis = await lireJson(await api.post(`${API_DJANGO}/ventes/devis/`, {
        data: { lead: lead.id, taux_tva: '20.00' },
      }), 'création du devis')
      if (signe) {
        await lireJson(await api.post(`${API_DJANGO}/ventes/devis/${devis.id}/accepter/`, {
          data: { nom: 'Client E2E' },
        }), 'acceptation du devis')
      }
      // La réponse est la vraie, seulement retenue : elle part quand la mesure a commencé.
      let liberer
      const mesureCommencee = new Promise((fin) => { liberer = fin })
      await page.route(/\/crm\/relance-etapes\/\?/, async (route) => {
        await mesureCommencee
        await route.continue()
      })
      await page.goto(`/crm/leads/${lead.id}`)
      await expect(page.locator(`${CORPS} .lw-haut .cs-action`)).toBeVisible()
      await page.evaluate((corps) => {
        const mesure = { vues: new Set(), images: 0 }
        window.__mesureHaut = mesure
        const relever = () => {
          const boite = (s) => document.querySelector(`${corps} ${s}`).getBoundingClientRect()
          const y = (s) => Math.round(boite(s).top)
          mesure.vues.add(`haut ${Math.round(boite('.lw-haut').height)} fil ${y('.lw-bas-gauche')} énergie ${y('.lw-energie-place')} reste ${y('.lw-table')}`)
          mesure.images += 1
          requestAnimationFrame(relever)
        }
        relever()
      }, CORPS)
      const images = () => page.evaluate(() => window.__mesureHaut.images)
      liberer()
      await expect(page.locator(`${CORPS} .lw-haut h2.cs-action__titre`)).toBeVisible()
      const aLArrivee = await images()
      await expect.poll(images).toBeGreaterThan(aLArrivee + 60)
      expect(await page.evaluate(() => [...window.__mesureHaut.vues])).toHaveLength(1)
    })
  }
})

// Essai 4, reste de D1 — lead signé puis brouillon plus grand : la carte « Conception » dit le devis signé, rien d'autre.
test.describe('la carte « Conception » d’un lead signé', () => {
  test.use({ viewport: BUREAUX[0] })

  test('dit le devis accepté et sa puissance, comme les chiffres du dossier', async ({ page }) => {
    const api = page.request
    const creer = async (chemin, data, quoi) => lireJson(await api.post(`${API_DJANGO}/${chemin}`, { data }), quoi)
    const lead = await creer('crm/leads/', {
      nom: uniq('Conçu signé E2E'), telephone: telephoneMobileUnique(), ville: 'Casablanca', facture_hiver: '900',
    }, 'création du lead')
    const signe = await creer('ventes/devis/auto/', { lead: lead.id }, 'devis à signer')
    await creer(`ventes/devis/${signe.devis_id}/accepter/`, { nom: 'Client E2E', option: 'sans_batterie' }, 'signature')
    await lireJson(await api.patch(`${API_DJANGO}/crm/leads/${lead.id}/`, { data: { facture_hiver: '3000' } }), 'facture')
    await creer('ventes/devis/auto/', { lead: lead.id }, 'brouillon plus récent')
    const { conception, devis } = await lireJson(await api.get(`${API_DJANGO}/crm/leads/${lead.id}/`), 'lecture du lead')
    expect(conception.devis).toMatchObject({ id: signe.devis_id, statut: 'accepte' })
    // Le montant de la carte : celui du devis signé, jamais celui du brouillon plus récent.
    const enChiffres = (texte) => texte.replace(/\D/g, '')
    const montantSigne = String(Math.round(Number(devis.find((d) => d.id === signe.devis_id).total_ttc)))
    const puissance = String(Number(conception.devis.kwc.toFixed(2))).replace('.', ',')

    await page.goto(`/crm/leads/${lead.id}`)
    await page.locator(`${CORPS} .lw-table-ligne`).filter({ hasText: 'Devis et conception' }).first().click()
    const carte = page.locator(`${CORPS} [data-testid="carte-conception-signee"]`)
    await expect(carte).toContainText(signe.reference)
    await expect(carte).toContainText(new RegExp(`${puissance}0?\\s*kWc`))
    await expect(carte).not.toContainText(/retenue|batterie/)
    const montantDit = enChiffres((await carte.textContent()).split('Montant')[1] ?? '')
    expect(montantDit).toBe(montantSigne)
    await expect(page.locator(`${CORPS} [data-testid="carte-conception"]`)).toHaveCount(0)
    await expect(page.locator(`${CORPS} [data-testid="chiffre-puissance"]`)).toContainText(new RegExp(`${puissance}0?\\s*kWc`))
  })
})

// L5F-244 — le refus de conception d'un lead professionnel est un texte ambre : il se lit dans les deux thèmes.
test.describe('le refus de conception d’un lead professionnel', () => {
  test.use({ viewport: BUREAUX[0] })

  test('se lit à 4,5:1 au moins, en clair comme en sombre', async ({ page }) => {
    const lead = await lireJson(await page.request.post(`${API_DJANGO}/crm/leads/`, {
      data: { nom: uniq('Refus E2E'), telephone: telephoneMobileUnique(), ville: 'Casablanca', type_installation: 'commercial', facture_hiver: '18500' },
    }), 'création du lead')
    // Le moteur refuse (jours d'ouverture inconnus) : la tentative fait calculer la conception, refus compris.
    expect((await page.request.post(`${API_DJANGO}/ventes/devis/auto/`, { data: { lead: lead.id } })).status()).toBe(409)
    await page.goto(`/crm/leads/${lead.id}`)
    await page.locator(`${CORPS} .lw-table-ligne`).filter({ hasText: 'Devis et conception' }).first().click()
    const refus = page.locator(`${CORPS} [data-testid="carte-conception-refus"]`)
    await expect(refus).toBeVisible({ timeout: 20000 })
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' })
    const faibles = async () => (await releverSombre(page)).faibles
    expect(await faibles()).toEqual([])
    await page.evaluate(() => document.documentElement.classList.add('dark'))
    expect(await faibles()).toEqual([])
  })
})

// L5F-241 — la barre du pouce a quatre boutons : elle tient dans l'écran, sans texte coupé, à 390 comme à 358.
for (const largeur of [390, 358]) {
  test.describe(`la barre du pouce à ${largeur} de large`, () => {
    test.use({ viewport: { width: largeur, height: 844 } })

    test('quatre boutons de 52 px dans l’écran, aucun texte coupé', async ({ page }) => {
      await ouvrirFiche(page)
      const boutons = page.locator('.lw-thumbbar-btn')
      await expect(boutons).toHaveCount(4)
      const mesures = await boutons.evaluateAll((els) => els.map((el) => {
        const r = el.getBoundingClientRect()
        return { gauche: r.left, droite: r.right, haut: r.height, coupe: el.scrollWidth > el.clientWidth + 1 }
      }))
      for (const m of mesures) {
        expect(m.gauche).toBeGreaterThanOrEqual(8)
        expect(m.droite).toBeLessThanOrEqual(largeur - 8)
        expect(m.haut).toBeGreaterThanOrEqual(52)
        expect(m.coupe).toBe(false)
      }
    })
  })
}

test.describe('ouverture par l’adresse : rien de ce qui attend un geste ne retarde l’étape (L5F-246)', () => {
  test.use({ viewport: BUREAUX[0] })

  test('ni le générateur de devis, ni la carte, ni le message d’étape ne sont chargés avant l’étape', async ({ page }) => {
    // Les fichiers déjà demandés À L'INSTANT où l'étape s'affiche (un préchargement peut suivre).
    await page.addInitScript((corps) => {
      // Le tampon par défaut (250 ressources) laisserait passer des morceaux.
      performance.setResourceTimingBufferSize(2000)
      const guetter = () => {
        if (document.querySelector(`${corps} .lw-etapes`)) {
          window.__avantEtape = performance.getEntriesByType('resource').map((r) => r.name.split('/').pop())
        } else requestAnimationFrame(guetter)
      }
      requestAnimationFrame(guetter)
    }, CORPS)
    await page.goto(`/crm/leads/${leadId}`)
    await page.waitForFunction(() => window.__avantEtape)
    const noms = await page.evaluate(() => window.__avantEtape)
    expect(noms.some((n) => /^LeadWorkspace-.*\.js$/.test(n)), 'la mesure voit les morceaux').toBe(true)
    expect(noms.filter((n) => /^(DevisGenerator|generateCategoricalChart|leaflet|MapView|ToucheMessageDialog)-.*\.js$/.test(n))).toEqual([])
  })
})

// La fiche ouverte depuis le suivi tient dans le panneau de droite : elle se met en page selon SA
// largeur (celle du panneau), jamais selon celle de la fenêtre.
for (const taille of [...BUREAUX, { width: 1920, height: 1080 }]) {
  test.describe(`la fiche à côté du suivi à ${taille.width}×${taille.height}`, () => {
    test.use({ viewport: taille })

    test('étape, fil et champ de note entiers dans le panneau, aucun bloc sur un autre', async ({ page }) => {
      await page.goto(`/crm/relances?lead=${leadId}&file=suivi`)
      const panneau = page.getByTestId('fiche-a-cote')
      await expect(panneau.locator(`${CORPS} .lw-fil__suite .lw-fil__ev`).first()).toBeVisible()
      await expect(panneau.locator(`${CORPS} .cs-action__titre`)).toBeVisible()
      await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' })
      const { w: large } = await boite(panneau)
      const blocs = {}
      for (const nom of ['haut-gauche', 'haut-droite', 'bas-gauche', 'bas-droite']) {
        blocs[nom] = await boite(panneau.locator(`${CORPS} .lw-${nom}`))
        expect(blocs[nom].w, nom).toBeGreaterThanOrEqual(large - 60)
      }
      expect(blocs['haut-gauche'].h).toBeGreaterThanOrEqual(150)
      expect(blocs['bas-gauche'].h).toBeGreaterThanOrEqual(240)
      const noms = Object.keys(blocs)
      for (const [i, a] of noms.entries()) {
        for (const b of noms.slice(i + 1)) {
          const dx = Math.min(blocs[a].droite, blocs[b].droite) - Math.max(blocs[a].x, blocs[b].x)
          const dy = Math.min(blocs[a].bas, blocs[b].bas) - Math.max(blocs[a].y, blocs[b].y)
          expect(Math.min(dx, dy), `${a} recouvre ${b}`).toBeLessThanOrEqual(1)
        }
      }
      const prenom = panneau.locator('.lw-bandeau-nom')
      expect(await prenom.evaluate((el) => el.scrollWidth - el.clientWidth), 'nom coupé').toBeLessThanOrEqual(1)
      expect((await boite(panneau.locator(`${CORPS} .lw-fil__suite`))).h).toBeGreaterThanOrEqual(120)
      const corps = panneau.locator(CORPS)
      expect(await corps.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
      const note = panneau.locator(`${CORPS} textarea.chatter-note-input`)
      await note.scrollIntoViewIfNeeded()
      const champ = await boite(note)
      expect(champ.w).toBeGreaterThanOrEqual(200)
      expect(champ.h).toBeGreaterThanOrEqual(32)
      expect(await note.evaluate((el) => {
        const r = el.getBoundingClientRect()
        return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el
      }), 'le champ de note est recouvert').toBe(true)
      await note.click()
      await expect(note).toBeFocused()
    })
  })
}

test.describe('la fiche ouverte depuis le suivi au téléphone', () => {
  test.use({ viewport: TELEPHONE, hasTouch: true, isMobile: true })

  test('un appui sur le nom déplie la ligne, « Ouvrir la fiche » l’ouvre, la fermer revient au suivi', async ({ page }) => {
    await page.goto('/crm/relances')
    await page.getByRole('tab', { name: '7 prochains jours' }).click()
    const ligne = page.locator('[data-ligne]').first()
    // Tout le bloc de texte déplie la ligne : on appuie sur le nom, pas sur la phrase.
    const nom = await ligne.locator('.cs-ligne__nom').boundingBox()
    await page.touchscreen.tap(nom.x + nom.width / 2, nom.y + nom.height / 2)
    await expect(ligne.locator('.cs-ligne__phrase')).toHaveAttribute('aria-expanded', 'true')
    await ligne.getByRole('link', { name: 'Ouvrir la fiche' }).tap()
    await expect(page).toHaveURL(/\/crm\/relances\?.*file=suivi/)
    await expect(page.locator(`${CORPS} .cs-action__titre`)).toBeVisible()
    expect((await boite(page.locator(`${CORPS} .lw-haut-gauche`))).w).toBeCloseTo(TELEPHONE.width, 0)
    await expect(page.locator('.lw-thumbbar')).toBeVisible()
    await page.getByRole('button', { name: 'Leads, fermer la fiche' }).tap()
    await expect(page).toHaveURL(/\/crm\/relances$/)
    await expect(ligne).toBeVisible()
  })
})

test.describe('l’adresse du suivi recollée sur la page Leads', () => {
  test.use({ viewport: BUREAUX[0] })

  test('fermer la fiche revient au suivi, pas à la liste des leads', async ({ page }) => {
    await page.goto(`/crm/leads?lead=${leadId}&file=suivi`)
    await expect(page.locator(`${CORPS} .cs-action__titre`)).toBeVisible()
    await page.getByRole('button', { name: 'Fermer', exact: true }).click()
    await expect(page).toHaveURL(/\/crm\/relances$/)
  })
})
