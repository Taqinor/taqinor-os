// Capture et mesure des maquettes Ventes (L5), d'après l'outil de la page d'accueil. Usage : node capturer.cjs [Nom.html ...]
// Sans argument : tous les .html du dossier. La première ligne de chaque fichier
// donne la taille : <!-- titre | largeur | hauteur -->.
// Sortie : captures/<Nom>.png (x2) et une ligne de mesures par fichier.
const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')
const { pathToFileURL } = require('url')

function chargerPlaywright() {
  try {
    return require('playwright')
  } catch {
    const racine = execSync('npm root -g').toString().trim()
    return require(path.join(racine, 'playwright'))
  }
}

const dossier = __dirname
const sortie = path.join(dossier, 'captures')

function fichiersDemandes() {
  const args = process.argv.slice(2)
  if (args.length === 0) {
    return fs.readdirSync(dossier).filter((f) => f.endsWith('.html')).sort()
  }
  return args.map((a) => {
    const nom = path.basename(a)
    return nom.endsWith('.html') ? nom : `${nom}.html`
  })
}

// Exécutée DANS la page.
function mesurer({ largeur, hauteur }) {
  const cibleMin = largeur < 600 ? 48 : 40
  const texteMin = largeur < 600 ? 13 : 12
  const LAITON = ['rgb(243, 204, 102)', 'rgb(232, 181, 74)', 'rgb(211, 154, 44)']

  const nom = (el) => {
    const cls = typeof el.className === 'string' && el.className.trim()
      ? `.${el.className.trim().split(/\s+/).join('.')}` : ''
    const txt = (el.getAttribute('aria-label') || el.textContent || '').trim()
      .replace(/\s+/g, ' ').slice(0, 30)
    return `${el.tagName.toLowerCase()}${cls}${txt ? ` « ${txt} »` : ''}`
  }
  // Rendu et visible (le patron « lecteur d'écran seulement » de 1 px est ignoré).
  const visible = (el) => {
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility !== 'visible') return false
    if (cs.display === 'contents') return true
    const r = el.getBoundingClientRect()
    return el.getClientRects().length > 0 && r.width > 1 && r.height > 1
  }
  const tous = [document.documentElement, document.body, ...document.body.querySelectorAll('*')]
    .filter((el) => !el.ownerSVGElement && !['STYLE', 'SCRIPT', 'BR'].includes(el.tagName))
    .filter(visible)

  // Tailles de texte réellement rendues.
  const tailles = new Map()
  const noter = (taille, el) => {
    const t = Math.round(parseFloat(taille) * 100) / 100
    if (!tailles.has(t)) tailles.set(t, nom(el))
  }
  const marcheur = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (marcheur.nextNode()) {
    const n = marcheur.currentNode
    const el = n.parentElement
    if (!n.textContent.trim() || !el || ['STYLE', 'SCRIPT'].includes(el.tagName)) continue
    if (!visible(el)) continue
    const plage = document.createRange()
    plage.selectNodeContents(n)
    if (plage.getClientRects().length === 0) continue
    noter(getComputedStyle(el).fontSize, el)
  }
  for (const el of tous) {
    if ((el.tagName === 'INPUT' && !['checkbox', 'radio', 'hidden'].includes(el.type)
      && (el.value || el.placeholder))
      || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') {
      noter(getComputedStyle(el).fontSize, el)
    }
    for (const pseudo of ['::before', '::after']) {
      const cs = getComputedStyle(el, pseudo)
      if (cs.content && !['none', 'normal', '""'].includes(cs.content)) noter(cs.fontSize, el)
    }
  }

  // Espacements hors de la grille de 4 px.
  const PROPS = ['marginTop', 'marginRight', 'marginBottom', 'marginLeft',
    'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'rowGap', 'columnGap']
  const horsGrille = []
  const verifier = (cs, el, suffixe) => {
    for (const p of PROPS) {
      // Une marge « auto » pousse un élément au bout de la ligne : ce n'est pas un espacement choisi.
      if (!suffixe && p.startsWith('margin')) {
        const css = p.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
        if (String(el.computedStyleMap().get(css)) === 'auto') continue
      }
      const v = parseFloat(cs[p])
      if (Number.isNaN(v)) continue
      if (Math.abs(v / 4 - Math.round(v / 4)) > 0.005) {
        horsGrille.push(`${nom(el)}${suffixe} ${p}=${cs[p]}`)
      }
    }
  }
  for (const el of tous) {
    verifier(getComputedStyle(el), el, '')
    for (const pseudo of ['::before', '::after']) {
      const cs = getComputedStyle(el, pseudo)
      if (cs.content && !['none', 'normal'].includes(cs.content)) verifier(cs, el, pseudo)
    }
  }

  // Cibles trop petites (case à cocher : on mesure son <label>).
  const petites = []
  for (const el of document.querySelectorAll('button, a, input, select, textarea')) {
    if (el.type === 'hidden') continue
    const caseACocher = el.tagName === 'INPUT' && ['checkbox', 'radio'].includes(el.type)
    const cible = caseACocher && el.closest('label') ? el.closest('label') : el
    if (!visible(cible)) continue
    const r = cible.getBoundingClientRect()
    if (r.width < cibleMin - 0.5 || r.height < cibleMin - 0.5) {
      petites.push(`${nom(el)} ${Math.round(r.width)}x${Math.round(r.height)}`)
    }
  }

  // Débordement en largeur, et texte qui dépasse sa propre boîte.
  const debords = []
  const deborde = []
  for (const el of tous) {
    const r = el.getBoundingClientRect()
    // Les onglets glissent au doigt sur téléphone : leur cadre est marqué data-glisse.
    if ((r.right > largeur + 0.5 || r.left < -0.5) && !el.parentElement?.closest('[data-glisse]')) {
      debords.push(`${nom(el)} ${Math.round(r.left)}..${Math.round(r.right)}`)
    }
    const aDuTexte = [...el.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())
    if (aDuTexte && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) {
      deborde.push(`${nom(el)} ${el.scrollWidth}>${el.clientWidth}`)
    }
  }
  if (document.documentElement.scrollWidth > largeur) {
    debords.push(`page scrollWidth=${document.documentElement.scrollWidth}`)
  }

  const laiton = tous.filter((el) => LAITON.includes(getComputedStyle(el).backgroundColor))
  const cadre = document.body.getBoundingClientRect()

  // Contraste du texte sur le premier fond plein derrière lui (4,5 au moins).
  const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number)
  const lum = (c) => {
    const [r, g, b] = c.slice(0, 3).map((v) => v / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const fond = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const c = rgb(getComputedStyle(e).backgroundColor)
      if (c.length === 3 || c[3] === 1) return c
    }
    return [255, 255, 255]
  }
  const palots = []
  for (const el of tous) {
    if (![...el.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) continue
    const [a, b] = [lum(rgb(getComputedStyle(el).color)), lum(fond(el))].sort((x, y) => y - x)
    const k = (a + 0.05) / (b + 0.05)
    if (k < 4.5) palots.push(`${nom(el)} ${k.toFixed(2)}`)
  }

  return {
    cibleMin,
    texteMin,
    tailles: [...tailles.keys()].sort((a, b) => a - b),
    exemples: [...tailles.entries()].map(([t, e]) => `${t}px : ${e}`),
    horsGrille,
    petites,
    debords,
    deborde,
    laiton: laiton.map(nom),
    palots,
    cadre: Math.round(cadre.width) === largeur && Math.round(cadre.height) === hauteur
      ? '' : `body ${Math.round(cadre.width)}x${Math.round(cadre.height)}`,
  }
}

;(async () => {
  const { chromium } = chargerPlaywright()
  fs.mkdirSync(sortie, { recursive: true })
  const navigateur = await chromium.launch()
  let echecs = 0
  for (const fichier of fichiersDemandes()) {
    const chemin = path.join(dossier, fichier)
    if (!fs.existsSync(chemin)) {
      console.log(`${fichier} : INTROUVABLE`)
      echecs += 1
      continue
    }
    const premiere = fs.readFileSync(chemin, 'utf8').split('\n')[0]
    const m = premiere.match(/<!--\s*(.+?)\s*\|\s*(\d+)\s*\|\s*(\d+)\s*-->/)
    if (!m) {
      console.log(`${fichier} : première ligne illisible (attendu <!-- titre | largeur | hauteur -->)`)
      echecs += 1
      continue
    }
    const largeur = Number(m[2])
    const hauteur = Number(m[3])
    const page = await navigateur.newPage({
      viewport: { width: largeur, height: hauteur }, deviceScaleFactor: 2,
    })
    const distantes = []
    page.on('request', (r) => {
      if (!/^(file|data):/.test(r.url())) distantes.push(r.url())
    })
    await page.goto(pathToFileURL(chemin).href)
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: path.join(sortie, fichier.replace(/\.html$/, '.png')) })
    const r = await page.evaluate(mesurer, { largeur, hauteur })
    await page.close()

    const sousMin = r.tailles.filter((t) => t < r.texteMin)
    const ok = r.tailles.length <= 3 && sousMin.length === 0 && r.horsGrille.length === 0
      && r.petites.length === 0 && r.debords.length === 0 && r.laiton.length <= 1 && r.palots.length === 0
      && distantes.length === 0 && !r.cadre
    if (!ok) echecs += 1
    console.log(`${fichier} (${largeur}x${hauteur}) : tailles=${r.tailles.length} [${r.tailles.join(', ')}]`
      + ` | hors grille=${r.horsGrille.length} | cibles<${r.cibleMin}=${r.petites.length}`
      + ` | débordement=${r.debords.length} | laiton plein=${r.laiton.length} | ${ok ? 'OK' : 'À CORRIGER'}`)
    const detail = (titre, liste) => {
      if (liste.length === 0) return
      console.log(`  ${titre} :`)
      liste.slice(0, 12).forEach((l) => console.log(`    - ${l}`))
      if (liste.length > 12) console.log(`    ... et ${liste.length - 12} autres`)
    }
    if (r.tailles.length > 3 || sousMin.length) detail('tailles de texte', r.exemples)
    detail('espacements hors grille', r.horsGrille)
    detail('cibles trop petites', r.petites)
    detail('débordements en largeur', r.debords)
    detail('texte qui dépasse sa boîte (à regarder)', r.deborde)
    if (r.laiton.length > 1) detail('laitons pleins', r.laiton)
    detail('contraste sous 4,5', r.palots)
    detail('ressources distantes', distantes)
    if (r.cadre) detail('cadre', [r.cadre])
  }
  await navigateur.close()
  process.exitCode = echecs ? 1 : 0
})()
