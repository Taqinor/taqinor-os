import { test } from '@playwright/test'
import fs from 'node:fs'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect, OUT } from './_t1lib'
import { textePdf } from '../helpers'
test('ACAL1716', async ({ page, context, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page)
  const { id } = await creerCal(request, 'T4-1716', (ex) => { const d = rect({ W: 22, H: 30, n: 13 })(ex); delete d.poseSurfaces; return d })
  await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id, reseau: [] }
  page.on('response', async (rp) => { if (rp.status() >= 400 && /127\.0\.0\.1:8001|\/api\//.test(rp.url())) { let c = ''; try { c = (await rp.text()).slice(0, 600) } catch {} ; r.reseau.push({ s: rp.status(), m: rp.request().method(), u: rp.url().replace(/^https?:\/\/[^/]+/, ''), c }) } })
  r.err = await ouvrir(page, id); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(2500)
  await cap(page, 'ACAL1716_1_documents')
  const dl = page.getByRole('button', { name: 'Télécharger : Rapport d’étude' })
  await dl.scrollIntoViewIfNeeded(); await page.waitForTimeout(600); await cap(page, 'ACAL1716_1b_carte_rapport'); r.dlEtat = await dl.evaluate(e => ({ dis: e.disabled, aria: e.getAttribute('aria-disabled'), txt: e.innerText }))
  await page.mouse.move(1230, 600); await page.mouse.wheel(0, 600); await page.waitForTimeout(600)
  await page.getByRole('button', { name: /^Rapport d’étude$/ }).click().catch(() => {}); await page.waitForTimeout(1500)
  await cap(page, 'ACAL1716_1c_carte_rapport_choisie')
  r.dlEtat = await dl.evaluate(e => ({ dis: e.disabled, aria: e.getAttribute('aria-disabled'), txt: e.innerText, titre: e.title }))
  r.carteRapport = await page.evaluate(() => { const b=[...document.querySelectorAll('button')].find(x=>/Télécharger : Rapport/.test(x.getAttribute('aria-label')||x.innerText)); return b?.closest('li,article,section,div')?.parentElement?.innerText.replace(/\n+/g,' | ').slice(0,600) })
  const download = await Promise.all([page.waitForEvent('download', { timeout: 60000 }).catch(e => ({ erreur: String(e).slice(0, 200) })), dl.click({ timeout: 8000 }).catch(e => { r.clicErr = String(e).slice(0, 300) })]).then(x => x[0])
  await page.waitForTimeout(3000)
  if (download.erreur) r.telechargement = download
  else {
    r.nomFichier = download.suggestedFilename()
    const chemin = `${OUT}/captures/ACAL1716_rapport_etude.pdf`
    await download.saveAs(chemin)
    const octets = fs.readFileSync(chemin); r.taille = octets.length
    const t = await textePdf(octets); r.texte = t
    r.interdits = Object.fromEntries(['production.total.p50_kwh', 'production.base', 'production.mensuel[]', 'salissure', 'lid', 'ohmique_dc'].map(k => [k, t.includes(k)]))
    r.attendus = Object.fromEntries(['Production annuelle attendue', 'Production mensuelle'].map(k => [k, t.includes(k)]))
    r.pages = t.split('\n').length - 1
    fs.writeFileSync(`${OUT}/captures/ACAL1716_rapport_etude.txt`, t)
  }
  if (download.erreur) {
    const rep = await request.get(`/api/django/calepinage/calepinages/${id}/rapport-etude.pdf/`)
    r.apiRapport = { status: rep.status(), ct: rep.headers()['content-type'] }
    if (rep.ok()) {
      const octets = await rep.body(); fs.writeFileSync(`${OUT}/captures/ACAL1716_rapport_etude_api.pdf`, octets)
      const t = await textePdf(octets); r.texte = t; r.taille = octets.length
      r.interdits = Object.fromEntries(['production.total.p50_kwh', 'production.base', 'production.mensuel[]', 'salissure', 'lid', 'ohmique_dc', 'kwh'].map(k => [k, t.includes(k)]))
      r.attendus = Object.fromEntries(['Production annuelle attendue', 'Production mensuelle'].map(k => [k, t.includes(k)]))
      r.pages = t.split('\n').length - 1
      fs.writeFileSync(`${OUT}/captures/ACAL1716_rapport_etude_api.txt`, t)
    } else r.apiCorps = (await rep.text()).slice(0, 600)
  }
  await cap(page, 'ACAL1716_2_apres_telechargement')
  r.alertes = await page.evaluate(() => [...document.querySelectorAll('[role=alert],[role=status]')].map(e => e.innerText.replace(/\n+/g, ' | ').slice(0, 400)).filter(Boolean))
  ecrire('ACAL1716', r)
})
