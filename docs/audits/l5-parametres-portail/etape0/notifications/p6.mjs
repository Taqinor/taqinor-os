// Préférences de chaque rôle : accès, nombre de lignes, recherche, canaux
import { session, shot, dump, get, champs, BELL, panneau } from './lib.mjs'
const B = 'http://127.0.0.1:5261'
const out = {}
for (const [nom, role, phone] of [['bur-dir','rev_directeur',false],['bur-resp','rev_responsable',false],['bur-com','rev_commercial',false],['bur-tech','rev_technicien',false],['tel-com','rev_commercial',true],['tel-tech','rev_technicien',true]]) {
  const s = await session(role, phone, 2500)
  const { page } = s
  const o = {}
  await page.locator(BELL).first().click(); await page.waitForTimeout(900)
  await page.locator('button[aria-label="Préférences de notifications"]').first().click(); await page.waitForTimeout(3500)
  o.url = page.url()
  await shot(page, nom + '-prefs-1')
  await shot(page, nom + '-prefs-2-page', true)
  o.m = await page.evaluate(() => {
    const sw = [...document.querySelectorAll('[role=switch],input[type=checkbox]')].filter((e) => e.offsetParent !== null)
    const main = document.querySelector('main') || document.body
    const heads = [...main.querySelectorAll('h1,h2,h3,h4,th')].filter((e) => e.offsetParent).map((e) => e.tagName + ':' + e.innerText.trim())
    const rows = [...main.querySelectorAll('tbody tr')].filter((e) => e.offsetParent)
    const scroller = [...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY)).map((e) => [e.scrollHeight, e.clientHeight])
    const xscroll = [...document.querySelectorAll('*')].filter((e) => e.scrollWidth > e.clientWidth + 8 && /auto|scroll|hidden/.test(getComputedStyle(e).overflowX) && e.querySelector('[role=switch],input[type=checkbox]')).map((e) => [String(e.className).slice(0,40), e.scrollWidth, e.clientWidth])
    const t = sw.slice(0, 6).map((e) => { const b = e.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height), Math.round(b.x), e.getAttribute('aria-label')] })
    return { heads, nbSwitches: sw.length, nbRows: rows.length, rows: rows.map((r) => r.innerText.replace(/\s+/g, ' ').trim()), docH: document.documentElement.scrollHeight, winW: window.innerWidth, scroller, xscroll, switchSample: t,
      inputs: [...main.querySelectorAll('input:not([type=checkbox]),select')].filter((e) => e.offsetParent).map((e) => e.placeholder || e.name || e.type),
      buttons: [...main.querySelectorAll('button:not([role=switch])')].filter((e) => e.offsetParent).map((e) => (e.getAttribute('aria-label') || e.innerText || '').trim().slice(0, 50)),
      text: main.innerText.slice(0, 7000) }
  })
  o.log = s.log
  out[nom] = o
  await s.close()
}
dump('p6', out)
for (const [k, v] of Object.entries(out)) console.log(k, v.url, 'switches', v.m.nbSwitches, 'rows', v.m.nbRows, 'docH', v.m.docH, 'scroll', JSON.stringify(v.m.scroller), 'x', JSON.stringify(v.m.xscroll), 'inputs', JSON.stringify(v.m.inputs), 'err', v.log.net.join(';'), '\n   heads', v.m.heads.join(' | '), '\n   sw', JSON.stringify(v.m.switchSample), '\n   btn', JSON.stringify(v.m.buttons))
