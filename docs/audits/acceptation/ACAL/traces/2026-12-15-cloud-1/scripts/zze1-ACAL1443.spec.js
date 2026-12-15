import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, OUT } from './_e1lib'
const ID = 53
for (const theme of ['clair', 'sombre']) {
  test('1443 ' + theme, async ({ page, context }) => {
    test.setTimeout(300_000)
    await page.setViewportSize({ width: 1440, height: 900 })
    if (theme === 'sombre') { await page.emulateMedia({ colorScheme: 'dark' }); await context.addInitScript(() => { try { localStorage.setItem('taqinor-theme', 'dark') } catch {} }) }
    await carteRefusee(context); await amorcer(page)
    await ouvrir(page, ID, '?mode=expert'); await page.waitForTimeout(3000)
    await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click().catch(() => {}); await page.waitForTimeout(4000)
    const R = { theme }
    const mes = (el) => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bord: cs.borderTopWidth + ' ' + cs.borderTopStyle + ' ' + cs.borderTopColor, fond: cs.backgroundColor, color: cs.color } }
    R.photo = await page.evaluate(() => { const o = []; for (const t of ['Date de la photo', 'Source de cette date', 'Adresse']) { const l = [...document.querySelectorAll('label,span,div')].find((e) => e.children.length < 3 && (e.innerText || '').trim().startsWith(t) && e.getBoundingClientRect().width > 0); const inp = l && (l.querySelector('input,select') || l.parentElement.querySelector('input,select') || document.getElementById(l.getAttribute('for'))); if (inp) { const r = inp.getBoundingClientRect(), cs = getComputedStyle(inp); o.push({ t, tag: inp.tagName, id: inp.id, cls: inp.className, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bord: cs.borderTopWidth + ' ' + cs.borderTopStyle + ' ' + cs.borderTopColor, fond: cs.backgroundColor, ph: inp.placeholder }) } else o.push({ t, introuvable: true }) } return o })
    await cap(page, `ACAL1443-${theme}-1-date-photo`)
    // plan importé
    const bloc = page.getByTestId('cal-calage-import')
    await bloc.scrollIntoViewIfNeeded(); await page.waitForTimeout(500)
    R.fichiers = await page.evaluate(() => [...document.querySelectorAll('[data-testid=cal-calage-import] input[type=file], input[type=file]')].map((i) => { const r = i.getBoundingClientRect(); return { id: i.id, w: Math.round(r.width), h: Math.round(r.height), visible: r.width > 0, lang: i.lang || document.documentElement.lang, texteVoisin: (i.closest('label,div') || {}).innerText && (i.closest('label,div').innerText).slice(0, 80) } }))
    R.boutonsFichier = await page.evaluate(() => [...document.querySelectorAll('button,label')].filter((b) => /Choisir un fichier|Choose/i.test(b.innerText)).map((b) => { const r = b.getBoundingClientRect(); return [b.tagName, b.innerText.trim(), Math.round(r.width), Math.round(r.height)] }))
    R.importTexte = await bloc.innerText()
    R.titres = await page.evaluate(() => [...document.querySelectorAll('[data-testid=cal-calage-import] *')].filter((e) => e.children.length === 0 && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0).map((e) => e.innerText.slice(0, 50)))
    await cap(page, `ACAL1443-${theme}-2-plan-importe-vide`)
    // déposer un DXF puis analyser
    const f = bloc.locator('input[type=file]').first()
    await f.setInputFiles('/tmp/claude-0/s/209372078617/scratchpad/plan-demo.dxf')
    await page.getByTestId('cal-calage-analyser').click(); await page.waitForTimeout(3500)
    R.champsApres = await page.evaluate(() => [...document.querySelectorAll('[data-testid=cal-calage-import] input, [data-testid=cal-calage-import] select, [data-testid=cal-calage-import] textarea')].map((e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return { tag: e.tagName, type: e.type, testid: e.dataset.testid, cls: e.className.slice(0, 80), h: Math.round(r.height), w: Math.round(r.width), bord: cs.borderTopWidth + ' ' + cs.borderTopColor, fond: cs.backgroundColor, color: cs.color } }))
    R.importTexteApres = await bloc.innerText()
    await bloc.scrollIntoViewIfNeeded(); await page.waitForTimeout(400)
    await cap(page, `ACAL1443-${theme}-3-plan-analyse`)
    writeFileSync(`${OUT}/ACAL1443-${theme}.json`, JSON.stringify(R, null, 2))
  })
}
