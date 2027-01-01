// Couper « In-app » d'un événement, vérifier que rien n'arrive, remettre. Puis carte push.
import { session, shot, dump, get, liste, guetter, preparer, BELL } from './lib.mjs'
const B = 'http://127.0.0.1:5261'
const out = {}
const rec = await preparer('rev_commercial', false)
const sw = () => rec.page.getByRole('switch', { name: 'Nouveau lead assigné — In-app' }).or(rec.page.locator('input[aria-label="Nouveau lead assigné — In-app"]')).first()
const etat = async () => await sw().evaluate((e) => e.getAttribute('aria-checked') ?? String(e.checked))
const net = []
rec.page.on('request', (r) => { if (r.method() !== 'GET' && r.url().includes('/notifications/')) net.push(`${r.method()} ${r.url().replace(B, '')} ${r.postData()?.slice(0, 160)}`) })
await rec.page.goto(B + '/parametres/notifications'); await rec.page.waitForTimeout(3500)
out.avant = await etat()
const t0 = Date.now()
await sw().click(); await rec.page.waitForTimeout(700)
await shot(rec.page, 'bur-com-p7-inapp-coupe')
out.toastCoupe = await rec.page.evaluate(() => [...document.querySelectorAll('[role=status],[role=alert],[data-sonner-toast],.toast,[class*=toast i]')].map((e) => e.innerText).filter(Boolean))
await rec.page.reload(); await rec.page.waitForTimeout(3500)
out.apresRechargement = await etat()
try {
  const s = await session('rev_directeur', false, 500)
  const { page } = s
  await page.goto(B + '/crm/leads'); await page.waitForTimeout(2500)
  await page.getByRole('button', { name: '+ Nouveau lead' }).click(); await page.waitForTimeout(1200)
  await page.locator('#lf-nom').fill('essai-notif-lead-coupe')
  await page.locator('#lf-telephone').fill('0600112244')
  await page.getByRole('button', { name: /rev_directeur$/ }).last().click(); await page.waitForTimeout(800)
  await page.getByText('rev_commercial', { exact: true }).last().click(); await page.waitForTimeout(600)
  const avant = new Set((await liste(rec.page)).map((x) => x.id))
  await page.getByRole('button', { name: 'Créer le lead' }).click(); await page.waitForTimeout(20000)
  out.nouvellesQuandCoupe = (await liste(rec.page)).filter((x) => !avant.has(x.id)).map((x) => [x.event_type, x.body])
  await s.close()
} catch (e) { out.err = e.message.slice(0, 500) }
finally {
  if ((await etat()) !== out.avant) { await sw().click(); await rec.page.waitForTimeout(1500) }
  await rec.page.reload(); await rec.page.waitForTimeout(3500)
  out.restaure = await etat()
}
// carte « push »
await rec.page.getByText('Activer les notifications push sur cet appareil').scrollIntoViewIfNeeded()
await shot(rec.page, 'bur-com-p7-push-avant')
const btn = rec.page.locator('button:visible', { hasText: /Activer/ }).last()
out.pushBouton = await btn.count() ? await btn.innerText() : null
if (await btn.count()) { await btn.click(); await rec.page.waitForTimeout(3000) }
await shot(rec.page, 'bur-com-p7-push-apres')
out.pushTexte = (await rec.page.locator('main').innerText()).slice(-500)
out.permission = await rec.page.evaluate(() => (window.Notification ? Notification.permission : 'absent'))
out.net = net; out.log = rec.log
dump('p7', out)
await rec.close()
console.log(JSON.stringify(out, null, 1))
