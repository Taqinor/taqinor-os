// Tailles réelles des interrupteurs/cases au téléphone, défilement latéral des préférences, sous-titre des onglets.
import { session } from './lib.mjs'
const s = await session('rev_directeur', 'tel'); const p = s.page; const R = s.log.mesures
await s.aller('/parametres/notifications', 2500)
R.inter = await p.getByRole('switch').first().evaluate((e) => { const r = e.getBoundingClientRect(); let c = e.closest('table'); let sc = null; while (c && c !== document.body) { const st = getComputedStyle(c); if (/auto|scroll/.test(st.overflowX)) { sc = { tag: c.className.slice(0, 60), sw: c.scrollWidth, cw: c.clientWidth }; break } c = c.parentElement } return { w: r.width, h: r.height, defilement: sc, dpr: devicePixelRatio } })
await s.aller('/admin/users', 2500)
R.case = await p.locator('main input[type=checkbox], main [role=checkbox]').evaluateAll((l) => l.slice(0, 3).map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)] }))
await s.aller('/parametres', 1500)
await p.getByRole('button', { name: 'Sécurité du compte', exact: true }).first().click(); await p.waitForTimeout(1200)
R.apresTap = await p.evaluate(() => { const h = [...document.querySelectorAll('main h3, main h4')].find((e) => /authentification|Sessions|mot de passe/i.test(e.innerText)); return { y: h ? Math.round(h.getBoundingClientRect().top) : null, titre: h?.innerText, hauteurEcran: innerHeight } })
R.pwdY = await p.locator('input[autocomplete=current-password]').first().evaluate((e) => Math.round(e.getBoundingClientRect().top)).catch(() => null)
await s.fin('12-tel2'); console.log('ok')
