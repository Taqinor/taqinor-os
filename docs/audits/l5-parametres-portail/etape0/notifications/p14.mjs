// Atterrissages : lignes réelles de la cloche (directeur), puis lignes injectées (liens de l'inventaire)
import { session, shot, dump, get, liste, BELL, panneau } from './lib.mjs'
const B = 'http://127.0.0.1:5261'
const out = { reels: [], injectes: [] }
const s = await session('rev_directeur')
const { page } = s
const voir = async () => page.evaluate(() => {
  const m = document.querySelector('main') || document.body
  const dlg = [...document.querySelectorAll('[role=dialog]')].filter((e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed')
  return { url: location.pathname + location.search, titres: [...document.querySelectorAll('h1,h2')].filter((e) => e.offsetParent).map((e) => e.innerText.trim()).slice(0, 6), dialogue: dlg.map((d) => d.innerText.slice(0, 250).replace(/\n+/g, ' | ')), debut: m.innerText.slice(0, 300).replace(/\n+/g, ' | ') }
})
const ouvrirCloche = async () => { await page.goto(B + '/apps'); await page.waitForTimeout(2500); await page.locator(BELL).first().click(); await page.waitForTimeout(1000); await panneau(page) }
const marquees = []
const avant = await liste(page)
out.listeDirecteur = avant.map((x) => [x.id, x.event_type, x.title, x.link, x.read])
let n = 0
for (const [nom, onglet, texte] of [['chantier', null, 'Nouveau chantier assigné'], ['devis', null, 'Devis accepté'], ['portail', null, 'nouvelle demande SAV'], ['securite', null, 'appareil inconnu'], ['facture', 'Financier', 'FAC-DEMO-0001']]) {
  try {
    await ouvrirCloche()
    if (onglet) { await page.locator('[data-probe=panel] [role=tab]', { hasText: onglet }).click(); await page.waitForTimeout(700); await panneau(page) }
    await page.locator('[data-probe=panel]').getByText(texte).first().click({ timeout: 5000 }); await page.waitForTimeout(5000)
    const v = await voir(); await shot(page, `bur-dir-att-${nom}`)
    out.reels.push({ nom, ...v })
  } catch (e) { out.reels.push({ nom, err: e.message.slice(0, 200) }) }
}
// injectées : la ligne est fausse, seul l'atterrissage est éprouvé
const modele = avant.find((x) => x.event_type === 'chantier_assigne') || avant[0]
const liens = [
  ['sav-chemin', 'sla_breach', '/sav/tickets/5'], ['sav-id', 'ticket_ouvert', '/sav?id=5'],
  ['appro-auto', 'approval_requested', '/approbations/automation/1'], ['appro-wf', 'approval_reminder', '/approbations/workflow/1'], ['appro', 'approval_requested', '/approbations'],
  ['chantiers-consult', 'digest', '/chantiers/consultations'], ['crm-clients', 'digest', '/crm/clients'], ['param-api', 'webhook_disabled', '/parametres/api'], ['crm-client-q', 'digest', '/crm?client=1'],
  ['lead-disparu', 'lead_assigned', '/crm/leads?lead=999999'], ['devis-disparu', 'devis_accepted', '/ventes/devis?devis=999999'], ['chantier-disparu', 'chantier_assigne', '/chantiers?id=999999'],
  ['stock', 'stock_low', '/stock'], ['annonces', 'annonce_published', '/annonces'], ['messagerie', 'chat_message', '/messagerie'],
]
for (const [nom, type, lien] of liens) {
  const faux = { ...modele, id: 990000 + (n++), event_type: type, title: 'INJECTEE ' + nom, body: 'ligne injectée', link: lien, read: false, is_action: true }
  await page.route(/notifications\/notifications\/\?unread=0/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([faux]) }))
  await page.route(/notifications\/notifications\/99\d+\//, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...faux, read: true }) }))
  try {
    await ouvrirCloche()
    await page.locator('[data-probe=panel]').getByText('INJECTEE ' + nom).first().click({ timeout: 5000 }); await page.waitForTimeout(5000)
    const v = await voir(); await shot(page, `bur-dir-inj-${nom}`)
    out.injectes.push({ nom, lien, ...v })
  } catch (e) { out.injectes.push({ nom, lien, err: e.message.slice(0, 200) }) }
  await page.unrouteAll({ behavior: 'ignoreErrors' })
}
out.log = s.log; dump('p14', out)
console.log(JSON.stringify(out.listeDirecteur))
for (const x of [...out.reels, ...out.injectes]) console.log(x.nom, x.lien || '', '->', x.url, '| h:', JSON.stringify(x.titres), '| dlg:', JSON.stringify(x.dialogue)?.slice(0, 200), '| main:', x.debut?.slice(0, 160), x.err || '')
console.log(out.log.net.join('\n'))
await s.close()
