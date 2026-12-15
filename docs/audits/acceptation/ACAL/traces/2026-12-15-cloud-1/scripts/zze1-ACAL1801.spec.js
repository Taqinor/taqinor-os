import { test } from '@playwright/test'
import { API_DJANGO, lireJson } from './helpers'
import { amorcer, carteRefusee, creerCal, ouvrir, cap, ecrire, rect } from './_e1lib'
for (const theme of ['clair', 'sombre']) {
  test.describe(theme, () => {
    test.use({ viewport: { width: 1440, height: 900 }, colorScheme: theme === 'sombre' ? 'dark' : 'light' })
    test('ACAL1801 ' + theme, async ({ page, context, request }) => {
      test.setTimeout(500_000)
      if (theme === 'sombre') await context.addInitScript(() => { try { localStorage.setItem('taqinor-theme', 'dark') } catch {} })
      await carteRefusee(context); await amorcer(page)
      const bas = rect({ W: 12.4, H: 8.6, n: 11, roofType: 'flat', pitchDeg: 0, pitch: { mode: 'degres', degres: 0 } })
      const lu = await lireJson(await request.get(`${API_DJANGO}/calepinage/calepinages/18/entree-electrique/`), 'ee').catch(() => null)
      const mod = (lu?.candidats?.modules || []).find((x) => x.fiche_complete)
      const mk = (ex) => { const d = bas(ex); d.poseSurfaces = []; d.buildings = []; if (mod) { d.modules = [{ ...d.modules[0], id: `produit-${mod.id}`, produitId: mod.id, libelle: mod.libelle, source: 'catalogue' }]; d.zones[0].geometry.moduleId = d.modules[0].id; d.zones[0].geometry.moduleChoisi = true } return d }
      const c = await creerCal(request, 'E1x1801' + theme, mk)
      const err = await ouvrir(page, c.id)
      const S = { c, theme, etapes: {} }
      const box = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), rayon: cs.borderRadius, fond: cs.backgroundColor, ombre: cs.boxShadow.slice(0, 90), flou: cs.backdropFilter } }, sel)
      const SEL = { carte: '#rp9-map', bandeau: '[data-testid="cal-barre-projet"]', rail: '[data-testid="cal-rail-etapes"]', panneau: '[data-testid="cal-panneau-etape"]', outils: '[data-testid="cal-barre-outils-carte"]', zoom: '.maplibregl-ctrl-group', pilule: '[data-testid="cal-sur-carte-resume"], .cal-sur-carte-resume', bulle: '.cal-toit-bulle, [data-testid="cal-toit-bulle"]', host: '.rp9-host.cal-coque' }
      const etapes = [['toit', 'cal-etape-toit'], ['panneaux', 'cal-etape-panneaux'], ['electrique', 'cal-etape-electrique'], ['resultats', 'cal-etape-resultats'], ['documents', 'cal-etape-documents']]
      let n = 0
      for (const [k, id] of etapes) {
        await page.getByTestId(id).click().catch(() => {}); await page.waitForTimeout(2500)
        const m = {}; for (const [nom, sel] of Object.entries(SEL)) m[nom] = await box(sel)
        m.fondCoque = await page.evaluate(() => { const h = document.querySelector('.rp9-host.cal-coque') || document.body; return { fond: getComputedStyle(h).backgroundColor, cadre: h.getAttribute('data-cadre') } })
        S.etapes[k] = m; n++; await cap(page, `ACAL1801-${theme}-${n}-${k}`)
      }
      await page.goto(`/calepinage/${c.id}?onglet=schema`); await page.waitForTimeout(5000)
      S.schema = { texte: (await page.evaluate(() => document.body.innerText)).slice(0, 1500), svg: await page.evaluate(() => { const s = document.querySelector('svg[data-testid*="schema"], [data-testid*="schema"] svg, svg'); const all = [...document.querySelectorAll('svg')].map((e) => { const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y) } }).filter((r) => r.w > 300); return all }), pdfDxf: await page.evaluate(() => [...document.querySelectorAll('button,a')].map((b) => b.innerText.trim()).filter((t) => /PDF|DXF/.test(t))) }
      await cap(page, `ACAL1301-${theme}-schema`)
      ecrire('ACAL1801-' + theme, { ...S, err })
    })
  })
}
