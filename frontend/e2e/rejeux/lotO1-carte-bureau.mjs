// Lot O1 — la carte du Toit et ses commandes, mesurées à 1440 x 900, thème clair puis sombre. Lecture seule.
// Compte : celui que nomment les lignes du plan (parcours PA2.3), donné par l'environnement.
// Dossiers : 1974, 1997, 2043 (copie de revue, cités par le plan) ; calepinage neuf et calepinage sans toit par variable (pas de défaut).
// Preuves : ACAL1907 (par dossier et par thème), ACAL1942 (un seul aplat doré par écran).
import { rejeu, dossier, dossierFabrique } from './_commun.mjs'
import { fixerTheme, mesureTexte, ouvrirCal, texteBrut } from './lotO1-aide.mjs'

const DOSSIERS = [['1974', dossier('CAL_CARTE_A', 1974)], ['1997', dossier('CAL_CARTE_B', 1997)], ['2043', dossier('CAL_CARTE_C', 2043)]]
const NEUF = dossierFabrique('lead_neuf', { variable: 'CAL_NEUF' }) // ACAL1907 : calepinage neuf (sans GPS)
if (NEUF) DOSSIERS.push(['calepinage neuf', NEUF])
const SANS_CONTOUR = dossierFabrique('calepinage_sans_toit', { variable: 'CAL_SANS_CONTOUR' }) // ACAL1942 : calepinage sans toit tracé (clé à fabriquer, voir la carte)

/**
 * Pièces sombres (fond opaque et sombre) dans l'atelier, hors carte/images, mesurées en clair.
 * La définition d'ACAL1907 (d) vise UNE « barre sombre résiduelle » (~425 x 12 px au-dessus du bandeau) : `barres` = les
 * pièces basses (<= 16 px) et larges (>= 200 px) du haut de l'écran ; les autres pièces sombres (boussole, légende,
 * boutons sombres voulus) sont DITES dans le texte lu sans faire échouer la mesure (le relecteur les juge sur la capture).
 */
const piecesSombres = (page) => page.evaluate(() => {
  const lum = (c) => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(c); if (!m) return null
    return { v: (0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3]) / 255, a: m[4] === undefined ? 1 : Number(m[4]) } }
  const trouves = []
  for (const el of document.querySelectorAll('[data-testid="cal-coque"] *')) {
    if (el.closest('#rp9-map') && !el.closest('.maplibregl-ctrl')) continue
    if (['CANVAS', 'IMG', 'SVG', 'PATH', 'VIDEO'].includes(el.tagName.toUpperCase())) continue
    const r = el.getBoundingClientRect()
    if (r.width < 40 || r.height < 20 || r.bottom < 0 || r.top > innerHeight) continue
    const l = lum(getComputedStyle(el).backgroundColor)
    if (l && l.a >= 0.9 && l.v < 0.25) trouves.push({ nom: `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.dataset.testid ? `[${el.dataset.testid}]` : ''} ${Math.round(r.width)}x${Math.round(r.height)}`, barre: r.height <= 16 && r.width >= 200 && r.top < 140 })
  }
  return trouves
})

/** Aplats dorés visibles (boutons) : couleur or de la charte, libellé et fond. */
const aplatsDores = (page) => page.evaluate(() => {
  const doree = ([r, g, b]) => r >= 180 && g >= 130 && g <= 215 && b <= 120 && r - b >= 90
  const res = []
  for (const el of document.querySelectorAll('button, a[role="button"], [type="submit"]')) {
    const r = el.getBoundingClientRect()
    if (r.width < 20 || r.height < 16 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(getComputedStyle(el).backgroundColor)
    if (m && (m[4] === undefined || Number(m[4]) >= 0.9) && doree([Number(m[1]), Number(m[2]), Number(m[3])])) {
      res.push((el.innerText || el.getAttribute('aria-label') || el.id || '?').replace(/\s+/g, ' ').trim().slice(0, 40))
    }
  }
  return res
})

await rejeu('lotO1-carte-bureau', { taille: 'bureau' }, async ({ page, preuve, ouvrir }) => {
  for (const theme of ['light', 'dark']) {
    for (const [nom, id] of DOSSIERS) {
      await preuve('ACAL1907', `${nom}, thème ${theme === 'light' ? 'clair' : 'sombre'} : pile de zoom sous le bandeau, panneau plein couvre la carte, « Localiser » à 44 px, aucune pièce sombre`, async () => {
        await ouvrirCal(ouvrir, page, id, { etape: 'toit', onglet: 'plan' })
        await fixerTheme(page, theme)
        const mesures = []
        let faux = 0
        let lus = 0
        // 1. La pile de zoom suit le bandeau (« Site non localisé » ou bandeau C&I) : elle commence sous lui.
        const zoom = page.locator('.maplibregl-ctrl-zoom-in').first()
        const bandeau = page.getByTestId('pv-sans-gps')
        const bz = await zoom.boundingBox().catch(() => null)
        const bb = (await bandeau.count()) ? await bandeau.first().boundingBox().catch(() => null) : null
        if (bz && bb) { lus += 1; const ok = bz.y >= bb.y + bb.height - 1; if (!ok) faux += 1; mesures.push(`zoom y ${Math.round(bz.y)} px ${ok ? '>=' : '<'} bas du bandeau ${Math.round(bb.y + bb.height)} px`) }
        else mesures.push(bz ? 'aucun bandeau sur ce dossier (rien à comparer)' : 'pile de zoom introuvable')
        // 2. « Localiser » : cible tactile de 44 px.
        const loc = await mesureTexte(page.getByRole('button', { name: 'Localiser' }), 4_000)
        const bl = await page.getByRole('button', { name: 'Localiser' }).first().boundingBox().catch(() => null)
        if (bl) { lus += 1; const ok = bl.height >= 43.5; if (!ok) faux += 1; mesures.push(`Localiser : ${loc}`) } else mesures.push('Localiser introuvable')
        // 3. Aucune pièce sombre en thème clair.
        if (theme === 'light') {
          const sombres = await piecesSombres(page)
          const barres = sombres.filter((x) => x.barre)
          lus += 1; if (barres.length) faux += 1
          mesures.push(`barres sombres résiduelles : ${barres.length}${barres.length ? ` (${barres.slice(0, 4).map((x) => x.nom).join(' ; ')})` : ''} ; autres pièces sombres : ${sombres.length - barres.length}${sombres.length > barres.length ? ` (${sombres.filter((x) => !x.barre).slice(0, 4).map((x) => x.nom).join(' ; ')})` : ''}`)
        }
        // 4. Panneau plein d'Expert > Résultats : aucun point de la carte n'est plus visible que le panneau.
        await ouvrirCal(ouvrir, page, id, { mode: 'expert', onglet: 'production' })
        await fixerTheme(page, theme) // la navigation a rechargé la page : on remet le thème mesuré
        const couvre = await page.evaluate(() => {
          const carte = document.getElementById('rp9-map'); if (!carte) return null
          const r = carte.getBoundingClientRect(); if (r.width < 10) return 'carte non affichée (cachée par le panneau)'
          const pts = [[0.02, 0.02], [0.98, 0.02], [0.5, 0.5], [0.02, 0.98], [0.98, 0.98]].map(([a, b]) => [r.left + a * r.width, r.top + b * r.height])
          const decouverts = pts.filter(([x, y]) => { const e = document.elementFromPoint(x, y); return e && carte.contains(e) }).length
          return `${decouverts} point(s) de carte visibles sur 5`
        })
        if (couvre) { lus += 1; if (!/^0 /.test(couvre) && !/non affichée/.test(couvre)) faux += 1; mesures.push(`panneau plein : ${couvre}`) } else mesures.push('panneau plein : carte introuvable')
        if (lus === 0) return { verdict: 'NON_PROUVE', texte_lu: mesures.join(' ; ') }
        return { verdict: faux === 0 ? 'PASS' : 'FAIL', texte_lu: mesures.join(' ; '), note: 'aspect (pièces sombres, pile de zoom) : confirmer sur la capture' }
      })
    }
    await fixerTheme(page, 'light').catch(() => {})
  }

  // ACAL1942 — un seul aplat doré par écran : Toit sans contour, puis Expert > Pertes ; « Localiser » et « Recalculer » ne sont pas dorés.
  const unSeulDore = async (libelle) => {
    const dores = await aplatsDores(page)
    const nommes = dores.filter((t) => t && (t.includes(libelle) || libelle.includes(t)))
    const lu = `aplats dorés visibles : ${dores.length} (${dores.join(' ; ') || 'aucun'}) ; « ${libelle} » doré : ${nommes.length ? 'oui' : 'non'}`
    return { verdict: dores.length === 1 && nommes.length === 0 ? 'PASS' : 'FAIL', texte_lu: lu }
  }
  await preuve('ACAL1942', 'Toit sans contour : un seul aplat doré, « Localiser » n\'est pas doré', async () => {
    if (!SANS_CONTOUR) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'variable CAL_SANS_CONTOUR absente : donner un calepinage sans toit tracé' }
    await ouvrirCal(ouvrir, page, SANS_CONTOUR, { etape: 'toit', onglet: 'plan' })
    return unSeulDore('Localiser')
  })
  await preuve('ACAL1942', 'Expert > Pertes : un seul aplat doré, « Recalculer » n\'est pas doré', async () => {
    if (!SANS_CONTOUR) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'variable CAL_SANS_CONTOUR absente' }
    await ouvrirCal(ouvrir, page, SANS_CONTOUR, { mode: 'expert', onglet: 'pertes' })
    // Le bouton unique du calcul (suiviSimulation.js) porte le repère calx48-lancer-bouton ; son libellé suit l'état
    // (« Lancer la simulation » / « Relancer la simulation » / « Recalculer ») : on le repère par le testid, pas par le mot.
    const recalculer = await texteBrut(page, page.getByTestId('calx48-lancer-bouton'), 8_000)
    if (recalculer === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bouton du calcul (calx48-lancer-bouton) absent de Expert > Pertes sur ce dossier' }
    const verdict = await unSeulDore(recalculer)
    return { ...verdict, texte_lu: `${verdict.texte_lu} ; bouton lu : « ${recalculer} »`, note: 'un seul aplat par écran : confirmer sur la capture' }
  })
})
