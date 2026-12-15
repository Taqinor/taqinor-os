import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, OUT } from './_e1lib'
const ID = 53
for (const theme of ['clair', 'sombre']) {
  test('1442b ' + theme, async ({ page, context }) => {
    test.setTimeout(300_000)
    await page.setViewportSize({ width: 1440, height: 900 })
    if (theme === 'sombre') { await page.emulateMedia({ colorScheme: 'dark' }); await context.addInitScript(() => { try { localStorage.setItem('taqinor-theme', 'dark') } catch {} }) }
    await carteRefusee(context); await amorcer(page)
    await ouvrir(page, ID, '?mode=expert'); await page.waitForTimeout(3000)
    await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click().catch(() => {}); await page.waitForTimeout(4000)
    const R = { theme }
    // acrotère
    const ac = page.getByText(/Retrait d.acrotère/).first()
    await ac.scrollIntoViewIfNeeded(); await page.waitForTimeout(600)
    R.acro = await ac.evaluate((l) => { const lab = l.closest('label') || l.parentElement; const inp = lab.querySelector('input'); const a = l.getBoundingClientRect(), b = inp && inp.getBoundingClientRect(); return { label: l.innerText, labRect: [a.x, a.y, a.width, a.height].map(Math.round), inp: b && [b.x, b.y, b.width, b.height].map(Math.round), val: inp && inp.value, html: lab.outerHTML.slice(0, 400) } })
    await cap(page, `ACAL1442-${theme}-3-acrotere`)
    // liste des pans
    const v = page.getByRole('button', { name: /^Verrouill/ }).first()
    await v.scrollIntoViewIfNeeded(); await page.waitForTimeout(600)
    R.liste = await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find((x) => /^Verrouill/.test(x.innerText.trim()))
      let root = b; for (let i = 0; i < 6 && root.parentElement; i++) { root = root.parentElement; if (/kWh/.test(root.innerText) && /Pan/.test(root.innerText)) break }
      const L = [...root.querySelectorAll('*')].filter((e) => (e.children.length === 0 || e.tagName === 'BUTTON') && e.innerText && e.innerText.trim() && e.getBoundingClientRect().width > 0).map((e) => ({ t: e.innerText.trim().slice(0, 30), r: e.getBoundingClientRect() }))
      const o = []; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i].r, c = L[j].r; const w = Math.min(a.right, c.right) - Math.max(a.left, c.left), h = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top); if (w > 2 && h > 2) o.push([L[i].t, L[j].t, Math.round(w), Math.round(h)]) }
      return { texte: root.innerText.slice(0, 700), chev: o, boutons: [...root.querySelectorAll('button')].map((x) => { const r = x.getBoundingClientRect(); return [x.innerText.trim(), Math.round(r.width), Math.round(r.height)] }), cls: root.className }
    })
    await cap(page, `ACAL1442-${theme}-4-liste-pans`)
    await page.mouse.move(1230, 500); await page.mouse.wheel(0, -230); await page.waitForTimeout(700); await cap(page, `ACAL1442-${theme}-5-totaux`)
    R.totaux = await page.evaluate(() => { const L = [...document.querySelectorAll('*')].filter((e) => e.children.length === 0 && /PRODUCTION ESTIM|ÉCONOMIES ESTIM|PANNEAUX$|PUISSANCE/i.test(e.innerText || '') && e.getBoundingClientRect().width > 0); return L.map((e) => [e.innerText.trim(), ...(([x,y,w,h]) => [x,y,w,h])(Object.values(e.getBoundingClientRect().toJSON()).slice(0,4).map(Math.round))]) })
    writeFileSync(`${OUT}/ACAL1442b-${theme}.json`, JSON.stringify(R, null, 2))
  })
}
