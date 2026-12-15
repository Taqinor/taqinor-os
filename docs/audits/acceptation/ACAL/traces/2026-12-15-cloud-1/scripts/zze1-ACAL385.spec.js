import { test } from '@playwright/test'
import { amorcer, carteRefusee, creerCal, ouvrir, cap, ecrire, controles } from './_e1lib'
test('385 premier écran', async ({ page, context, request }) => {
  test.setTimeout(300_000)
  await carteRefusee(context); await amorcer(page)
  const c = await creerCal(request, 'E1c385', null)
  const err = await ouvrir(page, c.id)
  await cap(page, 'ACAL385-1-premier-ecran')
  const m = await page.evaluate(() => { const SEL='button, a[href], input, select, textarea, [role=tab]'; const vw=innerWidth, vh=innerHeight
    const vis=(el)=>{const r=el.getBoundingClientRect();const cs=getComputedStyle(el);return r.width>0&&r.height>0&&cs.visibility!=='hidden'&&cs.display!=='none'&&r.bottom>0&&r.right>0&&r.top<vh&&r.left<vw}
    const p=[...document.querySelectorAll(SEL)].filter(vis).filter(el=>{const r=el.getBoundingClientRect();return Math.min(r.width,r.height)<44})
    return { vw, vh, petits: p.map(el=>{const r=el.getBoundingClientRect();return (el.getAttribute('data-testid')||el.getAttribute('aria-label')||el.textContent.trim().slice(0,25))+' '+Math.round(r.width)+'x'+Math.round(r.height)}) } })
  ecrire('ACAL385-mesures', { c, err, n: await controles(page), ...m })
})
