// Module Stock, second lot : la « recette en direct » de la réception (bureau et téléphone), des gestes faits sans
// réseau et de la frise d'un numéro de série, rejouée sur un VRAI serveur. Chaque étape crée SES données (Django) et
// relit la base après le geste. Lancement comme astk6.spec.js (E2E_ACCEPTATION, E2E_BASE_URL, E2E_DJANGO_EXEC).
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, expect } from '@playwright/test'
import { groupe } from './_oracles.js'
import { py, fermerDjangoApresTout } from './_django.js'
import { assurerSessionPage, connexionApi, API_DJANGO as API } from '../helpers.js'

const etape = groupe('ASTK', ['ASTK302', 'ASTK314', 'ASTK317', 'ASTK325', 'ASTK327',
  'ASTK330', 'ASTK331', 'ASTK332', 'ASTK333', 'ASTK334'])

fermerDjangoApresTout()
test.describe.configure({ timeout: 600_000 })

const sansAccueil = () => {
  try { localStorage.setItem('taqinor-pwa-install-dismissed', '1') } catch { /* mode privé */ }
  try { localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch { /* mode privé */ }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(sansAccueil)
  await assurerSessionPage(page)
})

const T = { timeout: 60_000 }
const marque = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`.toUpperCase()
const echapper = (t) => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const PRIX = 7331
const PRIX_VU = /7\s?331/

const PRE = `from apps.stock.lieux import quantite_du_lieu
from apps.stock.models import (Produit, Fournisseur, EmplacementStock, StockEmplacement, ProfilLieu, GesteStock,
    ReceptionFournisseur as Rec, BonCommandeFournisseur as Bon, LigneBonCommandeFournisseur as LBon)
from apps.crm.models import Client
from apps.installations.models import Installation, Intervention, SerieEntrepot, Equipe, SessionComptage, ComptageLigne, ComponentSerial
from apps.installations.services import seed_reservations
from core.dates import aujourd_hui_local
def qui(n): return U.objects.get(username=n)
def jour(d=0): return aujourd_hui_local() + datetime.timedelta(days=d)
def depot(): return EmplacementStock.objects.get(company_id=1, is_principal=True)
def four(m, nom='Atlas'): return Fournisseur.objects.create(company_id=1, nom=f'{nom} {m}', email=f'{nom}.{m}@accept.test'.lower(), telephone='+212600000000')
def art(m, nom, stock=0, serie=False, garantie=None):
    n = Produit.objects.filter(company_id=1, sku__startswith=m).count()
    return Produit.objects.create(company_id=1, nom=f'{nom} {m}', sku=f'{m}-{n+1}', prix_vente=999, prix_achat=${PRIX},
        quantite_stock=stock, suivi_serie=serie, garantie_mois=garantie)
def camion(m, equipe_de=None):
    eq = Equipe.objects.create(company_id=1, nom=f'Nord {m}', chef=qui(equipe_de) if equipe_de else None)
    if equipe_de: eq.membres.add(qui(equipe_de))
    lieu = EmplacementStock.objects.create(company_id=1, nom=f'Camionnette {m}', ordre=50)
    ProfilLieu.objects.create(company_id=1, emplacement=lieu, est_camionnette=True, equipe=eq)
    return lieu, eq
def chantier(m, lignes, dans=1, tech='demo_tech', lieu=None, equipe=None, nom='Villa'):
    c = Client.objects.create(company_id=1, nom=f'{nom} {m}')
    n = Installation.objects.filter(company_id=1, reference__startswith=f'CHT-{m}').count()
    i = Installation.objects.create(company_id=1, reference=f'CHT-{m}-{n+1}', client=c, site_ville='Bouskoura', statut='planifie',
        date_pose_prevue=jour(dans), technicien_responsable=qui(tech),
        bom=[{'produit_id': p.pk, 'designation': p.nom, 'quantite': q} for p, q in lignes])
    iv = Intervention.objects.create(company_id=1, installation=i, type_intervention='pose', date_prevue=jour(dans),
        technicien=qui(tech), equipe_ref=equipe, camionnette=lieu)
    seed_reservations(i)
    i.iv_pk = iv.pk
    return i
def commande(m, chez, lignes):
    b = Bon.objects.create(company_id=1, reference=f'BCF-{m}', fournisseur=chez, statut='envoye', date_livraison_prevue=jour(0))
    for p, q in lignes: LBon.objects.create(bon_commande=b, produit=p, quantite=q, prix_achat_unitaire=p.prix_achat or 0)
    return b
def serie(p, numero, statut='en_stock', inst=None):
    return SerieEntrepot.objects.create(company_id=1, produit=p, numero_serie=numero, statut=statut, installation=inst, emplacement=depot())
def stock_de(pk): return float(Produit.objects.get(pk=pk).quantite_stock)
def au_lieu(pk, lieu): return float(sum(x.quantite for x in StockEmplacement.objects.filter(produit_id=pk, emplacement_id=lieu)))
def au_depot(pk): return float(quantite_du_lieu(Produit.objects.get(pk=pk), depot().pk))
def recu(bon, ids):
    ls = {l.produit_id: l for l in LBon.objects.filter(bon_commande_id=bon)}
    return dict(stock=[stock_de(p) for p in ids], depot=[au_depot(p) for p in ids],
        recu=[ls[p].quantite_recue for p in ids], reste=[ls[p].quantite_restante for p in ids],
        confirmees=Rec.objects.filter(bon_commande_id=bon, statut='confirme').count(),
        brouillons=Rec.objects.filter(bon_commande_id=bon, statut='brouillon').count())
def numeros(pk): return sorted([s.numero_serie, s.statut] for s in SerieEntrepot.objects.filter(company_id=1, produit_id=pk))
`
const base = (code) => py(PRE + code)

/** Une commande envoyée de \`articles\` = [[nom, quantité commandée, {serie}]] chez un fournisseur neuf. */
async function livraison(articles) {
  const m = marque()
  const decl = articles.map(([nom, , o = {}]) => `art(m,'${nom}', serie=${o.serie ? 'True' : 'False'}, garantie=${o.garantie ?? 'None'})`)
  const d = await base(`m='${m}'
f = four(m)
ps = [${decl.join(', ')}]
b = commande(m, f, list(zip(ps, ${JSON.stringify(articles.map(([, q]) => q))})))
sortie(dict(bon=b.pk, ref=b.reference, chez=f.nom, ids=[p.pk for p in ps], noms=[p.nom for p in ps]))`)
  return { m, ...d, etat: () => base(`sortie(recu(${d.bon}, ${JSON.stringify(d.ids)}))`) }
}

// Une session par compte (la connexion est limitée en fréquence).
async function comme(page, context, username) {
  const fichier = join(tmpdir(), `astk7-session-${username}.json`)
  await context.clearCookies()
  if (existsSync(fichier)) {
    await context.addCookies(JSON.parse(readFileSync(fichier, 'utf-8')))
    const r = await page.request.get(`${API}/auth/me/`)
    if (r.status() === 200) return
    await context.clearCookies()
  }
  await connexionApi(page.request, { username, password: 'Demo@2026!' })
  writeFileSync(fichier, JSON.stringify(await context.cookies()))
}
const bureau = (page) => page.setViewportSize({ width: 1440, height: 900 })
const telephone = (page) => page.setViewportSize({ width: 390, height: 844 })

async function api(page, chemin) {
  const r = await page.request.get(`${API}${chemin}`)
  expect(r.status(), `GET ${chemin}`).toBe(200)
  return r.json()
}
async function poster(page, chemin, data) {
  const r = await page.request.post(`${API}${chemin}`, { data, headers: { 'Idempotency-Key': `rec-${marque()}` } })
  expect(r.status(), `POST ${chemin} → ${(await r.text()).slice(0, 300)}`).toBeLessThan(300)
  return r.json().catch(() => ({}))
}
const ecran = (page) => page.locator('.st-coque__ecran')
async function ouvrir(page, adresse) {
  await page.goto(adresse)
  await expect(ecran(page)).toBeVisible(T)
}
const bouton = (page, name) => ecran(page).getByRole('button', { name, exact: typeof name === 'string' })
const champ = (page, name) => ecran(page).getByRole('textbox', { name, exact: true })
const valider = (page) => ecran(page).getByRole('button', { name: /^Valider : / })

/** Aucun prix : ni à l'écran, ni dans ce que le serveur répond à ce compte. */
function guetterPrix(page) {
  const fuites = []
  const lus = []
  page.on('response', (r) => {
    if (!r.url().includes('/api/django/')) return
    lus.push(r.text().then((t) => {
      if (/"7331\.\d+"|:\s*7331(\.\d+)?[,}\]]|"prix_achat[a-z_]*":\s*"?[1-9]/.test(t)) fuites.push(r.url())
    }).catch(() => undefined))
  })
  return async (quoi) => {
    const t = await page.locator('body').innerText()
    expect(t, `${quoi} : prix d'achat à l'écran`).not.toMatch(PRIX_VU)
    expect(t, `${quoi} : montant à l'écran`).not.toMatch(/\bDH\b|prix d.achat/i)
    await Promise.all(lus)
    expect(fuites, `${quoi} : réponses du serveur qui portent un prix d'achat`).toEqual([])
  }
}

// ═════════════════════════════════════════ ASTK314 · réception au bureau ════════════════════════════════════════════
etape('R01-ASTK314-livraison-complete', ['ASTK314'], async ({ page }) => {
  await bureau(page)
  const d = await livraison([['Panneau', 12], ['Rail', 8]])
  await ouvrir(page, '/stock/recevoir')
  const attendue = ecran(page).getByRole('article').filter({ hasText: d.ref })
  await expect(attendue).toContainText(d.chez, T)
  await attendue.getByRole('link', { name: 'Recevoir' }).click() // geste 1
  for (const nom of d.noms) {
    await expect(champ(page, `En bon état, ${nom}`), 'rien de prérempli').toHaveValue('', T)
  }
  await expect(bouton(page, 'Écrivez ce qui est arrivé')).toBeDisabled()
  await expect(ecran(page).locator('.rec-rang').first(), 'l’attendu est écrit').toContainText('12')
  await bouton(page, 'Tout est arrivé comme commandé').click() // geste 2
  await expect(champ(page, `En bon état, ${d.noms[0]}`)).toHaveValue('12')
  await expect(champ(page, `En bon état, ${d.noms[1]}`)).toHaveValue('8')
  await expect(ecran(page)).toContainText('Plus rien ne sera attendu sur cette commande.')
  await valider(page).click() // geste 3
  await expect(ecran(page).getByRole('heading', { name: /^Reçu : / })).toBeVisible(T)
  const voulu = { stock: [12, 8], depot: [12, 8], recu: [12, 8], reste: [0, 0], confirmees: 1, brouillons: 0 }
  expect(await d.etat()).toEqual(voulu)
  await ouvrir(page, `/stock/recevoir?commande=${d.bon}`)
  await expect(ecran(page)).toContainText('Tout est déjà reçu sur cette commande.', T)
  expect(await d.etat()).toEqual(voulu)
})

etape('R02-ASTK314-partielle-et-trop-recu', ['ASTK314'], async ({ page }) => {
  await bureau(page)
  const d = await livraison([['Panneau', 10], ['Rail', 4]])
  await ouvrir(page, `/stock/recevoir?commande=${d.bon}`)
  await champ(page, `En bon état, ${d.noms[0]}`).fill('6')
  await champ(page, `En bon état, ${d.noms[1]}`).fill('6')
  await expect(ecran(page), 'le trop-reçu est dit avant').toContainText('2 en trop : ils n\'entreront pas en stock.')
  await expect(ecran(page), 'le reste est dit avant').toContainText(/La commande restera reçue en partie : 4 .*encore attendus\./)
  await valider(page).click()
  await expect(ecran(page).getByRole('heading', { name: /^Reçu : / })).toBeVisible(T)
  await expect(ecran(page)).toContainText(`${d.noms[1]} : 2 en trop, non ajouté au stock.`)
  const voulu = { stock: [6, 4], depot: [6, 4], recu: [6, 4], reste: [4, 0], confirmees: 1, brouillons: 0 }
  expect(await d.etat()).toEqual(voulu)
  await ouvrir(page, `/stock/recevoir?commande=${d.bon}`)
  await expect(champ(page, `En bon état, ${d.noms[0]}`), 'la suite attend le reste, vide').toHaveValue('', T)
  const rang = ecran(page).locator('.rec-rang').filter({ hasText: d.noms[0] })
  await expect(rang.locator('.rec-nb'), 'commandé, déjà reçu, reste').toHaveText(['10', '6', '4'])
  expect(await d.etat()).toEqual(voulu)
})

etape('R03-ASTK314-abimes-repartis-remplacement', ['ASTK314'], async ({ page }) => {
  await bureau(page)
  const d = await livraison([['Panneau', 72]])
  await ouvrir(page, `/stock/recevoir?commande=${d.bon}`)
  await champ(page, `En bon état, ${d.noms[0]}`).fill('72')
  await champ(page, `Abîmés, ${d.noms[0]}`).fill('2')
  await expect(champ(page, `En bon état, ${d.noms[0]}`), 'les abîmés sont repris sur le bon état').toHaveValue('70')
  await expect(ecran(page)).toContainText('Que fait-on des 2 abîmés ?')
  await ecran(page).getByRole('group', { name: 'Où sont-ils ?' }).getByRole('button', { name: 'Repartis avec le camion' }).click()
  await ecran(page).getByRole('group', { name: 'On attend' }).getByRole('button', { name: 'Un remplacement' }).click()
  await expect(ecran(page)).toContainText('70 en bon état + 2 à remplacer = 72 commandé')
  await expect(ecran(page)).toContainText(/restera reçue en partie : 2 .*encore attendus\./)
  await valider(page).click()
  await expect(ecran(page).getByRole('heading', { name: /^Reçu : / })).toBeVisible(T)
  expect(await d.etat()).toEqual({ stock: [70], depot: [70], recu: [70], reste: [2], confirmees: 1, brouillons: 0 })
  const suite = await api(page, '/stock/abimes-reception/?ouvert=true')
  const miens = (suite.results ?? suite).filter((a) => JSON.stringify(a).includes(d.noms[0]))
  expect(miens, 'une réclamation ouverte').toHaveLength(1)
  expect(miens[0]).toMatchObject({ suite: 'refuse', attente: 'remplacement' })
  expect(Number(miens[0].quantite)).toBe(2)
})

etape('R04-ASTK314-abimes-gardes-avoir-avec-numeros', ['ASTK314'], async ({ page }) => {
  await bureau(page)
  const d = await livraison([['Onduleur', 2, { serie: true }]])
  await ouvrir(page, `/stock/recevoir?commande=${d.bon}`)
  await champ(page, `En bon état, ${d.noms[0]}`).fill('2')
  await champ(page, `Abîmés, ${d.noms[0]}`).fill('1')
  await ecran(page).getByRole('group', { name: 'Où sont-ils ?' }).getByRole('button', { name: 'Gardés à part au dépôt' }).click()
  await ecran(page).getByRole('group', { name: 'On attend' }).getByRole('button', { name: 'Un avoir' }).click()
  await champ(page, 'Numéro du premier onduleur abîmé').fill(`ABI-${d.m}`)
  const bloc = ecran(page).locator('.rec-serie').filter({ hasText: 'onduleur reçu' })
  await bloc.getByRole('button', { name: 'Écrire' }).click()
  await champ(page, `Numéros de série, ${d.noms[0]}`).fill(`BON-${d.m}`)
  await expect(ecran(page)).toContainText('Plus rien ne sera attendu sur cette commande.')
  await valider(page).click()
  await expect(ecran(page).getByRole('heading', { name: /^Reçu : / })).toBeVisible(T)
  expect(await d.etat(), 'l’abîmé gardé n’entre pas, l’avoir clôt le reste').toEqual(
    { stock: [1], depot: [1], recu: [1], reste: [0], confirmees: 1, brouillons: 0 })
  expect(await base(`sortie(numeros(${d.ids[0]}))`), 'seul le bon numéro est libre').toEqual([[`BON-${d.m}`, 'en_stock']])
  const suite = await api(page, '/stock/abimes-reception/?ouvert=true')
  const miens = (suite.results ?? suite).filter((a) => JSON.stringify(a).includes(d.noms[0]))
  expect(miens).toHaveLength(1)
  expect(miens[0]).toMatchObject({ suite: 'garde', attente: 'avoir' })
  expect(JSON.stringify(miens[0]), 'le numéro de l’abîmé est gardé').toContain(`ABI-${d.m}`)
})

etape('R05-ASTK314-numeros-refus-puis-reception', ['ASTK314'], async ({ page, suivi }) => {
  await bureau(page)
  const d = await livraison([['Onduleur', 2, { serie: true }]])
  await base(`serie(Produit.objects.get(pk=${d.ids[0]}), 'DEJA-${d.m}'); sortie(1)`)
  await ouvrir(page, `/stock/recevoir?commande=${d.bon}`)
  await champ(page, `En bon état, ${d.noms[0]}`).fill('2')
  await ecran(page).locator('.rec-serie').getByRole('button', { name: 'Écrire' }).click()
  const saisie = champ(page, `Numéros de série, ${d.noms[0]}`)
  const rien = { stock: [0], depot: [0], recu: [0], reste: [2], confirmees: 0, brouillons: 0 }
  suivi.attendre(/\/recevoir\/$/, 409) // le refus que l'étape provoque : numéro déjà en stock
  await saisie.fill(`DEJA-${d.m}, NEUF-${d.m}`)
  await valider(page).click()
  await expect(ecran(page).getByRole('alert').filter({ hasText: 'N° de série' }), 'le refus nomme le numéro').toContainText(`DEJA-${d.m}`, T)
  expect(await d.etat(), 'rien n’est reçu').toEqual(rien)
  await expect(saisie, 'la saisie reste').toHaveValue(`DEJA-${d.m}, NEUF-${d.m}`)
  // Le même numéro écrit deux fois ne compte qu'une fois (dit à l'écran) ; un numéro de trop bloque la validation.
  await saisie.fill(`NEUF-${d.m}, NEUF-${d.m}`)
  await expect(ecran(page)).toContainText('1 numéro manquant, à compléter plus tard')
  await saisie.fill(`NEUF-${d.m}, AUTRE-${d.m}, TROP-${d.m}`)
  await expect(ecran(page).getByRole('alert')).toContainText('3 n° de série saisis pour 2 reçu(s)')
  await expect(valider(page).or(bouton(page, /^Écrivez ce qui/))).toBeDisabled()
  expect(await d.etat()).toEqual(rien)
  await saisie.fill(`NEUF-${d.m}, AUTRE-${d.m}`)
  await valider(page).click()
  await expect(ecran(page).getByRole('heading', { name: /^Reçu : / })).toBeVisible(T)
  expect(await d.etat()).toEqual({ stock: [2], depot: [2], recu: [2], reste: [0], confirmees: 1, brouillons: 0 })
  expect((await base(`sortie(numeros(${d.ids[0]}))`)).map((n) => n[0])).toEqual([`AUTRE-${d.m}`, `DEJA-${d.m}`, `NEUF-${d.m}`])
})

etape('R06-ASTK314-autre-chose-arrivee', ['ASTK314'], async ({ page }) => {
  await bureau(page)
  const d = await livraison([['Rail', 5]])
  const autre = await base(`p = art('${d.m}', 'Coffret'); sortie(dict(pk=p.pk, nom=p.nom))`)
  await ouvrir(page, `/stock/recevoir?commande=${d.bon}`)
  await champ(page, `En bon état, ${d.noms[0]}`).fill('5')
  await bouton(page, 'Autre chose est arrivé').click()
  await ecran(page).getByRole('searchbox', { name: 'Chercher l\'article arrivé' }).fill(autre.nom)
  await ecran(page).getByRole('button', { name: new RegExp(echapper(autre.nom)) }).first().click()
  await champ(page, `Quantité arrivée, ${autre.nom}`).fill('3')
  await expect(ecran(page)).toContainText('Pas sur la commande : n\'entre pas en stock.')
  await valider(page).click()
  const enPlus = `${autre.nom} : 3, pas sur la commande, non ajouté au stock.`
  await expect(ecran(page)).toContainText(enPlus, T)
  const stockAutre = () => base(`sortie([stock_de(${autre.pk}), au_depot(${autre.pk})])`)
  expect(await stockAutre(), 'avant la décision, rien n’entre').toEqual([0, 0])
  expect(await d.etat()).toEqual({ stock: [5], depot: [5], recu: [5], reste: [0], confirmees: 1, brouillons: 0 })
  const fiche = await base(`sortie(Rec.objects.get(bon_commande_id=${d.bon}, statut='confirme').pk)`)
  const lue = await api(page, `/stock/receptions-fournisseur/${fiche}/`)
  expect(lue.autres, 'la réception garde ce qui est arrivé en plus').toHaveLength(1)
  expect(Number(lue.autres[0].quantite)).toBe(3)
  await ecran(page).getByRole('group', { name: `Que fait-on de ${autre.nom} ?` }).getByRole('button', { name: 'Garder' }).click()
  await expect(ecran(page)).toContainText('Noté : à garder.', T)
  // « Garder » fait entrer le surplus (contrat serveur du trop-reçu) : l'écran ne doit plus dire le contraire.
  expect(await stockAutre(), 'gardé : les 3 entrent au dépôt').toEqual([3, 3])
  await expect(ecran(page), 'les 3 sont en stock : la phrase serait fausse').not.toContainText(enPlus)
})

etape('R07-ASTK314-brouillon-repris-puis-valide', ['ASTK314'], async ({ page, context, suivi }) => {
  await bureau(page)
  const d = await livraison([['Panneau', 10]])
  await ouvrir(page, `/stock/recevoir?commande=${d.bon}`)
  await ecran(page).getByLabel('Numéro du bon de livraison').fill(`BL-${d.m}`)
  await champ(page, `En bon état, ${d.noms[0]}`).fill('3')
  await bouton(page, 'Garder en brouillon').click()
  await expect(ecran(page)).toContainText(/Brouillon gardé à \d/, T)
  expect(await d.etat(), 'un brouillon ne bouge pas le stock').toEqual(
    { stock: [0], depot: [0], recu: [0], reste: [10], confirmees: 0, brouillons: 1 })
  await page.close()
  const reprise = suivi.surveiller(await context.newPage())
  await reprise.addInitScript(sansAccueil)
  await bureau(reprise)
  await ouvrir(reprise, `/stock/recevoir?commande=${d.bon}`)
  await expect(champ(reprise, `En bon état, ${d.noms[0]}`), 'saisie reprise').toHaveValue('3', T)
  await expect(ecran(reprise).getByLabel('Numéro du bon de livraison')).toHaveValue(`BL-${d.m}`)
  await champ(reprise, `En bon état, ${d.noms[0]}`).fill('10')
  await valider(reprise).click()
  await expect(ecran(reprise).getByRole('heading', { name: /^Reçu : / })).toBeVisible(T)
  expect(await d.etat()).toEqual({ stock: [10], depot: [10], recu: [10], reste: [0], confirmees: 1, brouillons: 0 })
  const fiche = await base(`sortie(Rec.objects.get(bon_commande_id=${d.bon}, statut='confirme').pk)`)
  expect((await api(reprise, `/stock/receptions-fournisseur/${fiche}/`)).numero_bon).toBe(`BL-${d.m}`)
})

etape('R08-ASTK314-double-appui', ['ASTK314'], async ({ page }) => {
  await bureau(page)
  const d = await livraison([['Panneau', 10]])
  await ouvrir(page, `/stock/recevoir?commande=${d.bon}`)
  await champ(page, `En bon état, ${d.noms[0]}`).fill('4')
  await valider(page).dblclick()
  await expect(ecran(page).getByRole('heading', { name: /^Reçu : / })).toBeVisible(T)
  await page.waitForLoadState('networkidle')
  expect(await d.etat()).toEqual({ stock: [4], depot: [4], recu: [4], reste: [6], confirmees: 1, brouillons: 0 })
})

etape('R09-ASTK314-reponse-coupee-une-seule-entree', ['ASTK314', 'ASTK302'], async ({ page, context, suivi }) => {
  await bureau(page)
  const d = await livraison([['Panneau', 10]])
  const cles = []
  // Le premier envoi arrive au serveur, sa réponse est coupée.
  await context.route(/\/recevoir\/$/, async (route) => {
    cles.push(route.request().headers()['idempotency-key'])
    if (cles.length > 1) { await route.continue(); return }
    await route.fetch()
    await route.abort('connectionreset')
  })
  suivi.attendre(/\/recevoir\/$/, 0) // la coupure injectée (aucun code HTTP excusé)
  await ouvrir(page, `/stock/recevoir?commande=${d.bon}`)
  await champ(page, `En bon état, ${d.noms[0]}`).fill('4')
  await valider(page).click()
  await expect(ecran(page).getByRole('heading', { name: 'Réception gardée sur cet appareil.' })).toBeVisible(T)
  await expect(ecran(page)).toContainText('Ne la ressaisissez pas')
  // Elle repart seule (nouvel essai après quelques secondes) avec la même clé.
  await expect(ecran(page)).toContainText(/La réception gardée est partie : /, T)
  expect(cles.length).toBeGreaterThanOrEqual(2)
  expect(new Set(cles).size, 'la même clé à chaque essai').toBe(1)
  expect(await d.etat()).toEqual({ stock: [4], depot: [4], recu: [4], reste: [6], confirmees: 1, brouillons: 0 })
})

// ═════════════════════════════════════════ ASTK325 · réception au téléphone ═════════════════════════════════════════
etape('R10-ASTK325-telephone-brouillon-numero-ecrit', ['ASTK325'], async ({ page, context, suivi }) => {
  await telephone(page)
  await comme(page, context, 'demo_omar')
  const prix = guetterPrix(page)
  const d = await livraison([['Onduleur', 2, { serie: true }], ['Panneau', 6]])
  await ouvrir(page, `/stock/recevoir?commande=${d.bon}`)
  await expect(page.getByRole('heading', { name: `Livraison ${d.chez}` }).first()).toBeVisible(T)
  await expect(champ(page, `En bon état, ${d.noms[0]}`), 'rien de prérempli').toHaveValue('')
  await bouton(page, /Tout est arrivé\s+comme commandé/).click()
  await expect(champ(page, `En bon état, ${d.noms[0]}`)).toHaveValue('2')
  await ecran(page).locator('.rec-serie').getByRole('button', { name: 'Écrire' }).click()
  await champ(page, `Numéros de série, ${d.noms[0]}`).fill(`T1-${d.m}, T2-${d.m}`)
  await prix('réception en cours')
  await bouton(page, 'Garder en brouillon').click()
  await expect.poll(async () => (await d.etat()).brouillons, T).toBe(1)
  expect((await d.etat()).stock).toEqual([0, 0])
  await page.close()
  const p = suivi.surveiller(await context.newPage())
  await p.addInitScript(sansAccueil)
  await telephone(p)
  const prix2 = guetterPrix(p)
  await ouvrir(p, `/stock/recevoir?commande=${d.bon}`)
  await expect(champ(p, `En bon état, ${d.noms[0]}`), 'brouillon repris').toHaveValue('2', T)
  await expect(ecran(p).locator('.rec-serie'), 'numéros repris').toContainText(`T2-${d.m}`)
  await valider(p).click()
  await expect(ecran(p).getByRole('heading', { name: /^Reçu : / })).toBeVisible(T)
  expect(await d.etat()).toEqual({ stock: [2, 6], depot: [2, 6], recu: [2, 6], reste: [0, 0], confirmees: 1, brouillons: 0 })
  expect(await base(`sortie(numeros(${d.ids[0]}))`)).toEqual([[`T1-${d.m}`, 'en_stock'], [`T2-${d.m}`, 'en_stock']])
  await prix2('résultat de la réception')
})

etape('R11-ASTK325-telephone-abime-et-partielle', ['ASTK325'], async ({ page, context }) => {
  await telephone(page)
  await comme(page, context, 'demo_omar')
  const prix = guetterPrix(page)
  const d = await livraison([['Panneau', 10]])
  await ouvrir(page, `/stock/recevoir?commande=${d.bon}`)
  await champ(page, `En bon état, ${d.noms[0]}`).fill('7')
  await bouton(page, 'Signaler un abîmé').click()
  await expect(ecran(page)).toContainText('Que fait-on de l\'abîmé ?')
  await ecran(page).getByRole('group', { name: 'Où sont-ils ?' }).getByRole('button', { name: /Repartis avec\s+le camion/ }).click()
  await bouton(page, 'Choisir').click()
  await ecran(page).getByRole('group', { name: 'On attend' }).getByRole('button', { name: 'Un remplacement' }).click()
  await valider(page).click()
  await expect(ecran(page).getByRole('heading', { name: /^Reçu : / })).toBeVisible(T)
  expect(await d.etat()).toEqual({ stock: [7], depot: [7], recu: [7], reste: [3], confirmees: 1, brouillons: 0 })
  await ouvrir(page, `/stock/recevoir?commande=${d.bon}`)
  await expect(champ(page, `En bon état, ${d.noms[0]}`), 'la suite attend le reste, vide').toHaveValue('', T)
  await prix('après réception partielle')
})

etape('R12-ASTK325-telephone-numero-scanne', ['ASTK325'], async ({ page, context }) => {
  await telephone(page)
  await comme(page, context, 'demo_omar')
  const d = await livraison([['Onduleur', 1, { serie: true }]])
  await ouvrir(page, `/stock/recevoir?commande=${d.bon}`)
  await champ(page, `En bon état, ${d.noms[0]}`).fill('1')
  const bloc = ecran(page).locator('.rec-serie')
  await expect(bloc.getByRole('button', { name: 'Écrire' })).toBeVisible()
  await expect(bloc.getByRole('button', { name: /Scanner/ }), '« numéro scanné ou écrit » : un bouton Scanner').toBeVisible({ timeout: 5_000 })
})

// ═══════════════════════════════ ASTK302 · geste fait sans réseau, gardé, parti une seule fois ═══════════════════════
/** Un « téléphone » avec son service worker (le projet les bloque) : on peut fermer puis rouvrir l'appli sans réseau. */
async function appareil({ context, suivi, testInfo }) {
  const { baseURL, locale, timezoneId } = testInfo.project.use
  const ctx = await context.browser().newContext({
    baseURL, locale, timezoneId, serviceWorkers: 'allow', viewport: { width: 390, height: 844 },
    storageState: await context.storageState(),
  })
  await ctx.addInitScript(sansAccueil)
  // Hors réseau, seuls les échecs SANS code HTTP sont attendus (statut 0 : aucun 4xx ni 5xx n'est excusé).
  suivi.attendre(/\/api\/django\/|\/ws\//, 0)
  const nouvelle = async () => suivi.surveiller(await ctx.newPage())
  return { ctx, nouvelle }
}

/** Charge l'écran avec le réseau, service worker en place. */
async function installer(page, adresse) {
  await ouvrir(page, adresse)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.reload()
  await expect(ecran(page)).toBeVisible(T)
  await page.waitForLoadState('networkidle')
}

/** Ferme l'appli sans réseau, la rouvre : le geste doit toujours attendre ; puis le réseau revient. */
async function fermerRouvrirPuisReseau({ ctx, nouvelle }, page, adresse, serveur, attendu) {
  // Hors réseau, l'écran le dit (A2-DECISIONS, règle 5) ; le compte « à envoyer » se lit dès que le réseau revient.
  const horsReseau = 'Sans réseau : gardé sur le téléphone'
  await expect(ecran(page)).toContainText(horsReseau, T)
  expect(await serveur(), 'rien au serveur sans réseau').toEqual(attendu.avant)
  await page.close()
  const rouverte = await nouvelle()
  await rouverte.goto(adresse)
  // `soft` : l'écran manquant rougit l'étape, et la suite (rien de perdu, un seul envoi) est tout de même vérifiée.
  await expect.soft(rouverte.getByText(horsReseau).first(), 'appli rouverte sans réseau : l’état d’envoi est dit').toBeVisible(T)
  expect(await serveur(), 'toujours rien au serveur').toEqual(attendu.avant)
  // Le réseau revient, le serveur tarde à répondre : le geste gardé se compte à l'écran. La réponse est retenue
  // moins longtemps que le délai d'abandon de l'appli (20 s), pour ne pas fabriquer une coupure de plus.
  let lacher
  const porte = new Promise((resoudre) => { lacher = resoudre })
  const retenu = async (route) => {
    if (route.request().method() !== 'GET') await porte
    await route.continue()
  }
  await ctx.route(/\/api\/django\/(stock|installations)\//, retenu)
  await ctx.setOffline(false)
  await expect.soft(rouverte.locator('.st-envoi').first(), 'après fermeture : toujours « 1 à envoyer »').toContainText('1 à envoyer', { timeout: 10_000 })
  expect(await serveur()).toEqual(attendu.avant)
  lacher()
  await expect.poll(serveur, { timeout: 90_000, message: 'parti au retour du réseau' }).toEqual(attendu.apres)
  await expect(rouverte.getByText('1 à envoyer')).toHaveCount(0, T)
  await rouverte.reload()
  await expect(ecran(rouverte)).toBeVisible(T)
  await rouverte.waitForLoadState('networkidle')
  expect(await serveur(), 'une seule fois, même après rechargement').toEqual(attendu.apres)
}

etape('R13-ASTK302-chargement-sans-reseau', ['ASTK302'], async ({ page, context, suivi, testInfo }) => {
  await comme(page, context, 'demo_omar')
  const m = marque()
  const d = await base(`m='${m}'
lieu, eq = camion(m,'demo_tech')
ps = [art(m, n, stock=10) for n in ('Panneau','Rail','Coffret')]
i = chantier(m, [(p,2) for p in ps], 0, lieu=lieu, equipe=eq)
sortie(dict(ids=[p.pk for p in ps], inst=i.pk, lieu=lieu.pk))`)
  const tel = await appareil({ context, suivi, testInfo })
  try {
    const p = await tel.nouvelle()
    const adresse = `/stock/charger?chantier=${d.inst}`
    await installer(p, adresse)
    await bouton(p, 'Tout est prêt').click()
    await expect(bouton(p, 'Charger 3 articles')).toBeEnabled(T)
    // Les préparations du « Tout est prêt » sont arrivées au serveur avant de couper le réseau.
    await expect.poll(() => base(`from apps.stock.models import PreparationChargement
sortie(PreparationChargement.objects.filter(installation_id=${d.inst}).count())`), T).toBe(3)
    await expect(p.locator('.st-envoi').first()).toContainText('Tout est envoyé', T)
    const serveur = () => base(`sortie(dict(camion=[au_lieu(x, ${d.lieu}) for x in ${JSON.stringify(d.ids)}],
      gestes=GesteStock.objects.filter(installation_id=${d.inst}, type=GesteStock.Type.CHARGEMENT).count()))`)
    await tel.ctx.setOffline(true)
    await bouton(p, 'Charger 3 articles').click()
    await expect(ecran(p)).toContainText('Chargement gardé · 3 articles', T)
    await fermerRouvrirPuisReseau(tel, p, adresse, serveur,
      { avant: { camion: [0, 0, 0], gestes: 0 }, apres: { camion: [2, 2, 2], gestes: 1 } })
  } finally { await tel.ctx.close() }
})

etape('R14-ASTK302-retour-sans-reseau', ['ASTK302'], async ({ page, context, suivi, testInfo }) => {
  await comme(page, context, 'demo_omar')
  const m = marque()
  const d = await base(`m='${m}'
lieu, eq = camion(m,'demo_tech')
a = art(m,'Panneau', stock=10)
i = chantier(m, [(a,3)], 0, lieu=lieu, equipe=eq)
sortie(dict(a=a.pk, inst=i.pk, lieu=lieu.pk))`)
  await poster(page, '/stock/gestes/charger/', { destination: d.lieu, source: null, installation: d.inst, intervention: null,
    note: '', accepter_depassement: false, lignes: [{ produit: d.a, quantite: 3, numeros_serie: [] }] })
  const tel = await appareil({ context, suivi, testInfo })
  try {
    const p = await tel.nouvelle()
    const adresse = `/stock/rendre?chantier=${d.inst}`
    await installer(p, adresse)
    await ecran(p).getByRole('group', { name: /^État : / }).getByRole('button', { name: 'Bon' }).click()
    const serveur = () => base(`sortie(dict(camion=au_lieu(${d.a}, ${d.lieu}),
      gestes=GesteStock.objects.filter(installation_id=${d.inst}, type=GesteStock.Type.RETOUR).count()))`)
    await tel.ctx.setOffline(true)
    await ecran(p).getByRole('button', { name: /^Rendre 1 article$/ }).click()
    await expect(ecran(p)).toContainText('Retour gardé · 1 article', T)
    await fermerRouvrirPuisReseau(tel, p, adresse, serveur, { avant: { camion: 3, gestes: 0 }, apres: { camion: 0, gestes: 1 } })
  } finally { await tel.ctx.close() }
})

etape('R15-ASTK302-reception-sans-reseau', ['ASTK302', 'ASTK325'], async ({ page, context, suivi, testInfo }) => {
  await comme(page, context, 'demo_omar')
  const d = await livraison([['Panneau', 9]])
  const tel = await appareil({ context, suivi, testInfo })
  try {
    const p = await tel.nouvelle()
    const adresse = `/stock/recevoir?commande=${d.bon}`
    await installer(p, adresse)
    await champ(p, `En bon état, ${d.noms[0]}`).fill('9')
    await tel.ctx.setOffline(true)
    await valider(p).click()
    await expect(ecran(p).getByRole('heading', { name: 'Réception gardée sur le téléphone.' })).toBeVisible(T)
    const rien = { stock: [0], depot: [0], recu: [0], reste: [9], confirmees: 0, brouillons: 0 }
    await fermerRouvrirPuisReseau(tel, p, adresse, d.etat,
      { avant: rien, apres: { stock: [9], depot: [9], recu: [9], reste: [0], confirmees: 1, brouillons: 0 } })
  } finally { await tel.ctx.close() }
})

etape('R16-ASTK302-comptage-sans-reseau', ['ASTK302'], async ({ page, context, suivi, testInfo }) => {
  await comme(page, context, 'demo_omar')
  const m = marque()
  const d = await base(`m='${m}'
lieu, eq = camion(m)
a = art(m,'Fusible', stock=11); b = art(m,'Gaine', stock=3)
for p, q in ((a,11),(b,3)):
    StockEmplacement.objects.create(company_id=1, produit=p, emplacement=lieu, quantite=q)
sortie(dict(a=a.pk, b=b.pk, lieu=lieu.pk, cam=lieu.nom))`)
  const tel = await appareil({ context, suivi, testInfo })
  try {
    const p = await tel.nouvelle()
    const adresse = '/stock/inventaire'
    await installer(p, adresse)
    await ecran(p).getByRole('button', { name: new RegExp(echapper(d.cam)) }).first().click()
    const carte = ecran(p).getByRole('region', { name: /^Article en cours : / })
    await expect(carte).toBeVisible(T)
    await p.waitForLoadState('networkidle')
    const ouvert = p.url().replace(testInfo.project.use.baseURL, '')
    const serveur = () => base(`sortie([float(l.quantite_comptee) for l in ComptageLigne.objects.filter(session__emplacement_id=${d.lieu}, compte=True)])`)
    await tel.ctx.setOffline(true)
    await carte.getByRole('textbox', { name: 'Quantité comptée' }).fill('8')
    await ecran(p).getByRole('button', { name: 'Garder 8 et continuer' }).click()
    // L'article suivant s'affiche quand le nombre est écrit sur l'appareil : fermer avant n'est pas un geste gardé.
    await expect(carte.getByRole('textbox', { name: 'Quantité comptée' })).toHaveValue('', T)
    await fermerRouvrirPuisReseau(tel, p, ouvert, serveur, { avant: [], apres: [8] })
    expect(await base(`sortie([stock_de(${d.a}), stock_de(${d.b})])`), 'rien ne bouge avant validation').toEqual([11, 3])
  } finally { await tel.ctx.close() }
})

// ═════════════════════════════════════════ ASTK317 / ASTK327 · un numéro de série ═══════════════════════════════════
etape('R17-ASTK317-frise-datee-recu-promis-charge-pose', ['ASTK317'], async ({ page }) => {
  await bureau(page)
  const d = await livraison([['Onduleur', 1, { serie: true, garantie: 24 }]])
  const numero = `FR-${d.m}`
  const [ligne] = await base(`sortie([l.pk for l in LBon.objects.filter(bon_commande_id=${d.bon})])`)
  await poster(page, `/stock/bons-commande-fournisseur/${d.bon}/recevoir/`,
    { receptions: [{ ligne, quantite: 1, numeros_serie: [numero] }] })
  const c = await base(`m='${d.m}'
lieu, eq = camion(m,'demo_tech')
p = Produit.objects.get(pk=${d.ids[0]})
i = chantier(m, [(p,1)], 0, lieu=lieu, equipe=eq, nom='Villa Idrissi')
sortie(dict(inst=i.pk, iv=i.iv_pk, lieu=lieu.pk, cam=lieu.nom, chez=i.client.nom,
  serie=SerieEntrepot.objects.get(company_id=1, produit=p, numero_serie='${numero}').pk))`)
  const etapes = ecran(page).locator('li[data-etape]')
  const lire = async (voulues) => {
    await ouvrir(page, `/stock/numero?n=${numero}`)
    await expect(ecran(page).getByRole('heading', { name: numero })).toBeVisible(T)
    for (const [cle, titre] of voulues) {
      const li = ecran(page).locator(`li[data-etape="${cle}"]`)
      await expect(li, `étape ${cle}`).toContainText(titre, T)
      await expect(li, `étape ${cle} datée`).toContainText(/\d|aujourd|hier/i)
    }
  }
  await lire([['recu', `Reçu d'${d.chez}`]])
  await poster(page, `/installations/series-entrepot/${c.serie}/reserver/`, { installation: c.inst })
  await lire([['recu', `Reçu d'${d.chez}`], ['promis', `Promis à ${c.chez}`]])
  await poster(page, '/stock/gestes/charger/', { destination: c.lieu, source: null, installation: c.inst, intervention: null,
    note: '', accepter_depassement: false, lignes: [{ produit: d.ids[0], quantite: 1, numeros_serie: [numero] }] })
  await lire([['recu', `Reçu d'${d.chez}`], ['charge', 'Chargé']])
  await expect(ecran(page).locator('li[data-etape="charge"]')).toContainText(`pour ${c.chez}`)
  await base(`ComponentSerial.objects.create(company_id=1, intervention_id=${c.iv}, produit_id=${d.ids[0]}, numero_serie='${numero}'); sortie(1)`)
  await lire([['recu', `Reçu d'${d.chez}`], ['charge', 'Chargé'], ['pose', `Posé à ${c.chez}`]])
  const ordre = await etapes.evaluateAll((l) => l.map((x) => x.getAttribute('data-etape')).filter(Boolean))
  expect(ordre.filter((e) => !['promis', 'auj'].includes(e)), 'dans l’ordre des dates').toEqual(['recu', 'charge', 'pose'])
  await expect(ecran(page), 'garantie en durée saisie').toContainText(/2 ans|24 mois/)
  await expect(ecran(page)).toContainText('durée saisie sur l\'article')
  await expect(ecran(page)).toContainText('Départ à confirmer sur le certificat')
})

etape('R18-ASTK317-signaler-une-panne', ['ASTK317'], async ({ page }) => {
  await bureau(page)
  const m = marque()
  const numero = `PA-${m}`
  const p = await base(`m='${m}'
p = art(m,'Onduleur', serie=True, garantie=24)
i = chantier(m, [(p,1)], 0)
from apps.sav.models import Equipement
serie(p, '${numero}', 'sorti', i)
e = Equipement.objects.create(company_id=1, produit=p, numero_serie='${numero}', installation=i, date_pose=jour(0))
e.recompute_garanties(); e.save()
sortie(p.pk)`)
  await ouvrir(page, `/stock/numero?n=${numero}`)
  await expect(ecran(page)).toContainText('Rien ne part tout seul.', T)
  await bouton(page, 'Signaler une panne au fabricant').click()
  await expect(bouton(page, 'Signaler une panne au fabricant')).toHaveCount(0, T)
  const demandes = () => base(`from apps.sav.models import WarrantyClaim
sortie([[w.statut] for w in WarrantyClaim.objects.filter(company_id=1, equipement__produit_id=${p})])`)
  const apres = await demandes()
  expect(apres, 'une demande de garantie, ouverte, non envoyée').toEqual([['ouvert']])
  await page.reload()
  await expect(ecran(page).getByRole('heading', { name: numero })).toBeVisible(T)
  expect(await demandes(), 'relire ⇒ identique').toEqual(apres)
})

etape('R19-ASTK327-numero-au-telephone', ['ASTK327'], async ({ page, context }) => {
  await telephone(page)
  await comme(page, context, 'demo_omar')
  const prix = guetterPrix(page)
  const m = marque()
  const libre = `LI-${m}`
  const d = await base(`m='${m}'
p = art(m,'Onduleur', stock=2, serie=True, garantie=120)
i = chantier(m, [(p,1)], 1, nom='Villa Idrissi')
serie(p, '${libre}'); serie(p, 'PR-${m}', 'reserve', i)
sortie(dict(chez=i.client.nom, p=p.pk))`)
  await ouvrir(page, `/stock/numero?n=${libre}`)
  await expect(ecran(page)).toContainText('En stock, libre', T)
  await expect(ecran(page).getByRole('link', { name: 'Scanner' })).toBeVisible()
  await expect(ecran(page)).toContainText(`${d.chez} attend un autre numéro`)
  await expect(ecran(page)).toContainText(/10 ans/)
  await prix('numéro au téléphone')
  await expect(ecran(page).getByRole('button', { name: `Prendre celui-ci pour ${d.chez}` }),
    '« Prendre celui-ci pour Villa Idrissi »').toBeVisible({ timeout: 5_000 })
  await ecran(page).getByRole('button', { name: `Prendre celui-ci pour ${d.chez}` }).click()
  await expect.poll(() => base(`sortie(numeros(${d.p}))`), T).toEqual([[libre, 'reserve'], [`PR-${m}`, 'en_stock']])
})

// ═════════════════════════════════════════ ASTK330-334 · les états particuliers ═════════════════════════════════════
/** Une panne injectée et déclarée : `statut` 0 = la connexion est coupée. Rend la fonction qui la lève. */
async function panne(context, suivi, adresse, statut = 500) {
  suivi.attendre(adresse, statut)
  const jouer = (r) => (statut ? r.fulfill({ status: statut, contentType: 'application/json', body: '{}' }) : r.abort('connectionreset'))
  await context.route(adresse, jouer)
  return () => context.unroute(adresse, jouer)
}
const reessayer = (page) => ecran(page).getByRole('button', { name: 'Réessayer' }).first()
/* Un zéro ou un « rien » à la place d'une lecture qui a échoué. */
const FAUX_VIDE = /(^|[^\d,.:h])0\s+(article|commande|livraison|réclamation|chargement|retour|comptage|lieu)|Rien (à|de|trouvé|n.a été)|Aucune? (?!fichier)/
async function panneDite(page, quoi) {
  await expect(ecran(page).getByRole('alert').first(), `${quoi} : la panne se dit`).toBeVisible(T)
  await expect(reessayer(page), `${quoi} : une issue`).toBeVisible()
  await expect(ecran(page), `${quoi} : ni zéro ni vide à la place`).not.toContainText(FAUX_VIDE)
  await unSeulDore(page, quoi)
}
async function unSeulDore(page, quoi) {
  const n = await page.locator('.st-bouton--or:visible, .st-num__or:visible, .st-numtel__or:visible, .st-at-or:visible').count()
  expect(n, `${quoi} : un seul bouton doré`).toBeLessThanOrEqual(1)
}
const RESERVE_PRODUITS = /\/api\/django\/stock\/produits\/(\?.*)?$/
const JOUR = /\/api\/django\/stock\/aujourdhui\//

etape('R20-ASTK330-accueils-et-plus', ['ASTK330'], async ({ page, context, suivi }) => {
  // Panne au bureau, puis « Réessayer ».
  await bureau(page)
  let lever = await panne(context, suivi, JOUR)
  await ouvrir(page, '/stock/aujourdhui')
  await panneDite(page, 'Aujourd’hui, réponse 500')
  await lever()
  await reessayer(page).click()
  await expect(ecran(page).getByRole('alert')).toHaveCount(0, T)
  await expect(ecran(page).getByRole('region', { name: /À commander|À faire, par urgence/ }).first()).toBeVisible(T)
  await unSeulDore(page, 'Aujourd’hui rétabli')
  // Réseau coupé au téléphone, magasinier.
  await telephone(page)
  await comme(page, context, 'demo_omar')
  lever = await panne(context, suivi, JOUR, 0)
  await ouvrir(page, '/stock/aujourdhui')
  await panneDite(page, 'accueil du magasinier sans réponse')
  await lever()
  await reessayer(page).click()
  await expect(ecran(page).getByRole('navigation', { name: 'Gestes' })).toBeVisible(T)
  await expect(ecran(page).getByRole('alert')).toHaveCount(0)
  // Droits : le magasinier ne commande pas, et « Plus » le dit.
  await expect(ecran(page).getByRole('link', { name: /Commander/ })).toHaveCount(0)
  await ouvrir(page, '/stock/plus')
  await expect(ecran(page)).toContainText('Le gérant voit d\'autres rubriques.', T)
  await expect(ecran(page).getByRole('link', { name: /Valeur/ })).toHaveCount(0)
  // Un ancien lien vers une rubrique fermée le dit et offre une issue.
  await ouvrir(page, '/stock/catalogue?ouvrir=valeur')
  await expect(ecran(page)).toContainText('Réservé au gérant.', T)
  await expect(ecran(page).getByRole('link', { name: 'Aller à Aujourd\'hui' })).toBeVisible()
  // Un compte sans geste de stock n'a aucune tuile de geste.
  await comme(page, context, 'demo_commercial')
  await ouvrir(page, '/stock/aujourdhui')
  await expect(ecran(page).getByRole('status').filter({ hasText: 'Chargement' })).toHaveCount(0, T)
  await page.waitForLoadState('networkidle')
  await expect(ecran(page).getByRole('link', { name: /^(Charger|Recevoir|Rendre|Compter)/ })).toHaveCount(0)
  expect((await ecran(page).innerText()).trim().length, 'jamais un écran vide').toBeGreaterThan(20)
  await unSeulDore(page, 'accueil du commercial')
})

etape('R21-ASTK331-produits-fiche-chercher-numeros', ['ASTK331'], async ({ page, context, suivi }) => {
  const m = marque()
  const numero = `ET-${m}`
  const d = await base(`m='${m}'
p = art(m,'Onduleur', stock=2, serie=True)
serie(p, '${numero}')
i = chantier(m, [(p,2)], 1)
sortie(dict(p=p.pk, nom=p.nom))`)
  await bureau(page)
  let lever = await panne(context, suivi, RESERVE_PRODUITS)
  await ouvrir(page, '/stock')
  await panneDite(page, 'liste des produits')
  await lever()
  await reessayer(page).click()
  await expect(ecran(page).getByRole('table', { name: 'Articles en stock' }).getByRole('checkbox', { name: /^Cocher / }).nth(1)).toBeVisible(T)
  await telephone(page)
  // La fiche : panne, « Réessayer », puis tout est promis (au-delà du libre).
  lever = await panne(context, suivi, new RegExp(`/api/django/stock/produits/${d.p}/(\\?.*)?$`), 0)
  await ouvrir(page, `/stock/produits/${d.p}`)
  await panneDite(page, 'fiche article')
  await lever()
  await reessayer(page).click()
  await expect(ecran(page)).toContainText(d.nom, T)
  await expect(ecran(page)).toContainText('Tout est promis', T)
  await unSeulDore(page, 'fiche tout promis')
  // Chercher : vide, avec le droit de créer puis sans.
  await ouvrir(page, `/stock/chercher?q=zz-${m}`)
  await expect(ecran(page)).toContainText(`Rien trouvé pour « zz-${m} »`, T)
  await expect(ecran(page).getByRole('button', { name: 'Créer cet article' })
    .or(ecran(page).getByRole('link', { name: 'Créer cet article' }))).toBeVisible()
  await comme(page, context, 'demo_tech')
  await ouvrir(page, `/stock/chercher?q=zz-${m}`)
  await expect(ecran(page)).toContainText(`Rien trouvé pour « zz-${m} »`, T)
  await expect(ecran(page)).not.toContainText('Créer cet article')
  // Numéro au téléphone : inconnu, puis les registres qui ne répondent pas, puis la reprise.
  await ouvrir(page, `/stock/numero?n=INCONNU-${m}`)
  await expect(ecran(page)).toContainText('Ce numéro n\'est pas chez nous.', T)
  await unSeulDore(page, 'numéro inconnu')
  lever = await panne(context, suivi, /\/api\/django\/(installations\/series-entrepot|sav\/equipements|stock\/series\/frise)\//)
  await ouvrir(page, `/stock/numero?n=${numero}`)
  await panneDite(page, 'numéro au téléphone')
  await expect(ecran(page)).not.toContainText('pas chez nous')
  await lever()
  await reessayer(page).click()
  await expect(ecran(page)).toContainText('En stock, libre', T)
  await expect(ecran(page).getByRole('alert')).toHaveCount(0)
})

etape('R22-ASTK332-achats-reception-demarrage', ['ASTK332'], async ({ page, context, suivi }) => {
  const d = await livraison([['Panneau', 5]])
  await bureau(page)
  let lever = await panne(context, suivi, JOUR)
  await ouvrir(page, '/stock/achats')
  await panneDite(page, 'liste à commander')
  await lever()
  await reessayer(page).click()
  await expect(ecran(page)).toContainText(d.ref, T)
  await unSeulDore(page, 'Achats rétabli')
  // Droit manquant : le technicien.
  await comme(page, context, 'demo_tech')
  await ouvrir(page, '/stock/achats')
  await expect(ecran(page)).toContainText('La liste à commander n\'est pas ouverte à votre compte.', T)
  await expect(ecran(page).getByRole('button', { name: /^Commander/ })).toHaveCount(0)
  await ouvrir(page, '/stock/demarrage')
  await expect(ecran(page)).toContainText('Votre compte ne peut pas ajouter d\'articles. Demandez au directeur.', T)
  await expect(ecran(page).getByRole('link', { name: 'Retour à Aujourd\'hui' })
    .or(ecran(page).getByRole('button', { name: 'Retour à Aujourd\'hui' }))).toBeVisible()
  // Démarrage : panne puis reprise.
  await comme(page, context, 'demo_admin')
  lever = await panne(context, suivi, /\/api\/django\/stock\/demarrage\//, 0)
  await ouvrir(page, '/stock/demarrage')
  await panneDite(page, 'démarrage')
  await lever()
  await reessayer(page).click()
  await expect(ecran(page).getByTestId('dm-panne')).toHaveCount(0, T)
  await expect(ecran(page).getByRole('alert')).toHaveCount(0)
  // Déjà fait par un collègue : le magasinier a la livraison ouverte, le gérant la reçoit entière avant lui, à l'écran.
  await comme(page, context, 'demo_omar')
  await ouvrir(page, `/stock/recevoir?commande=${d.bon}`)
  await champ(page, `En bon état, ${d.noms[0]}`).fill('5')
  await comme(page, context, 'demo_admin')
  const autre = suivi.surveiller(await context.newPage())
  await bureau(autre)
  await ouvrir(autre, `/stock/recevoir?commande=${d.bon}`)
  await champ(autre, `En bon état, ${d.noms[0]}`).fill('5')
  await valider(autre).click()
  await expect(ecran(autre).getByRole('heading', { name: /^Reçu : / })).toBeVisible(T)
  await autre.close()
  await comme(page, context, 'demo_omar')
  suivi.attendre(/\/api\/django\/stock\/.*(recevoir|confirmer|receptions-fournisseur)/, 400)
  suivi.attendre(/\/api\/django\/stock\/.*(recevoir|confirmer|receptions-fournisseur)/, 409)
  await valider(page).click()
  await page.waitForLoadState('networkidle')
  expect((await d.etat()).stock, 'rien n’entre deux fois').toEqual([5])
  await expect(ecran(page), 'la phrase du plan : un collègue l’a déjà validée').toContainText(/déjà validée à \d{2}:\d{2}|validée depuis/, T)
  await unSeulDore(page, 'réception déjà faite')
})

etape('R23-ASTK333-mouvements-charger-rendre', ['ASTK333'], async ({ page, context, suivi }) => {
  const m = marque()
  const d = await base(`m='${m}'
p = art(m,'Rail', stock=4)
lieu, eq = camion(m,'demo_tech')
i = chantier(m, [(p,6)], 0, lieu=lieu, equipe=eq)
q = art(m,'Coffret', stock=3)
j = chantier(f'{m}-B', [(q,3)], 0, lieu=lieu, equipe=eq)
sortie(dict(p=p.pk, q=q.pk, i=i.pk, j=j.pk, lieu=lieu.pk, chez=j.client.nom))`)
  await bureau(page)
  let lever = await panne(context, suivi, /\/api\/django\/stock\/journal\//)
  await ouvrir(page, '/stock/mouvements')
  await panneDite(page, 'journal des mouvements')
  await lever()
  await reessayer(page).click()
  await expect(ecran(page).getByRole('alert')).toHaveCount(0, T)
  // Au-delà du disponible : 6 voulus, 4 au dépôt.
  await ouvrir(page, `/stock/mouvements?geste=charger&chantier=${d.i}`)
  await expect(ecran(page)).toContainText('4 au dépôt', T)
  await expect(ecran(page).getByRole('link', { name: 'Recevoir une commande' })).toBeVisible()
  await unSeulDore(page, 'charger au-delà du dépôt')
  await telephone(page)
  // Panne de la liste à charger, puis le chargement déjà fait par un collègue.
  await comme(page, context, 'demo_tech')
  lever = await panne(context, suivi, /\/api\/django\/stock\/gestes\/a-charger\//, 0)
  await ouvrir(page, `/stock/charger?chantier=${d.j}`)
  await panneDite(page, 'liste à charger')
  await expect(ecran(page)).not.toContainText('déjà chargé')
  await comme(page, context, 'demo_admin')
  await poster(page, '/stock/gestes/charger/', { destination: d.lieu, source: null, installation: d.j, intervention: null,
    note: '', accepter_depassement: false, lignes: [{ produit: d.q, quantite: 3, numeros_serie: [] }] })
  await comme(page, context, 'demo_tech')
  await lever()
  await reessayer(page).click()
  await expect(ecran(page)).toContainText('Tout est déjà chargé pour ce chantier.', T)
  await expect(ecran(page)).toContainText(/a chargé cette liste à \d{2}:\d{2}/)
  await expect(ecran(page).getByRole('link', { name: 'Voir' })).toBeVisible()
  expect(await base(`sortie([au_depot(${d.q}), au_lieu(${d.q}, ${d.lieu})])`)).toEqual([0, 3])
  // Sans réseau au téléphone : le retour est gardé, puis part au retour du réseau.
  await ouvrir(page, `/stock/rendre?chantier=${d.j}`)
  await ecran(page).getByRole('group', { name: /^État : / }).first().getByRole('button', { name: 'Bon' }).click()
  const rendre = bouton(page, /^Rendre \d+ articles?$/)
  await expect(rendre).toBeVisible(T)
  await unSeulDore(page, 'rendre')
  await page.waitForLoadState('networkidle')
  suivi.attendre(/\/api\/django\//, 0)
  await context.setOffline(true)
  await rendre.click()
  await expect(page.locator('body')).toContainText('Sans réseau : gardé sur le téléphone', T)
  expect(await base(`sortie(au_lieu(${d.q}, ${d.lieu}))`), 'rien n’est parti').toBe(3)
  await context.setOffline(false)
  await expect.poll(() => base(`sortie([au_depot(${d.q}), au_lieu(${d.q}, ${d.lieu})])`), T).not.toEqual([0, 3])
  // Droit manquant (le refus 403 du serveur est celui que ce compte provoque).
  await comme(page, context, 'demo_commercial')
  suivi.attendre(/\/api\/django\/stock\/gestes\/a-(charger|rendre)\//, 403)
  await ouvrir(page, `/stock/rendre?chantier=${d.j}`)
  await expect(ecran(page)).toContainText('Votre compte ne permet pas de rendre du matériel. Demandez au magasinier.', T)
  await ouvrir(page, `/stock/charger?chantier=${d.j}`)
  await expect(ecran(page)).toContainText('Votre compte ne permet pas de charger une camionnette. Demandez au magasinier.', T)
})

etape('R24-ASTK334-inventaire-comptage', ['ASTK334'], async ({ page, context, suivi }) => {
  const m = marque()
  const d = await base(`m='${m}'
p = art(m,'Vis')
lieu, eq = camion(m,'demo_omar')
StockEmplacement.objects.create(company_id=1, emplacement=lieu, produit=p, quantite=5)
Produit.objects.filter(pk=p.pk).update(quantite_stock=5)
vide, _ = camion(f'{m}-V','demo_omar')
sortie(dict(p=p.pk, lieu=lieu.pk, cam=lieu.nom, vide=vide.pk, videnom=vide.nom))`)
  await bureau(page)
  let lever = await panne(context, suivi, /\/api\/django\/stock\/lieux\//)
  await ouvrir(page, '/stock/inventaire')
  await panneDite(page, 'liste des lieux')
  await lever()
  await reessayer(page).click()
  await expect(ecran(page).getByRole('alert')).toHaveCount(0, T)
  await unSeulDore(page, 'inventaire rétabli')
  const feuille = await poster(page, '/installations/sessions-comptage/', { emplacement: d.lieu, avec_les_articles: true })
  const vide = await poster(page, '/installations/sessions-comptage/', { emplacement: d.vide, avec_les_articles: true })
  await ouvrir(page, `/stock/inventaire?comptage=${vide.id}`)
  await expect(ecran(page)).toContainText('Aucun article sur cette feuille.', T)
  await unSeulDore(page, 'feuille vide')
  // Déjà compté par un collègue pendant que le magasinier compte, au téléphone.
  await telephone(page)
  await comme(page, context, 'demo_omar')
  await ouvrir(page, `/stock/inventaire?comptage=${feuille.id}`)
  const carte = ecran(page).getByRole('region', { name: /^Article en cours : / })
  await expect(carte).toBeVisible(T)
  await comme(page, context, 'demo_admin')
  const [l] = await base(`sortie([l.pk for l in ComptageLigne.objects.filter(session_id=${feuille.id})])`)
  const r = await page.request.patch(`${API}/installations/comptage-lignes/${l}/`, { data: { quantite_comptee: 4, compte: true } })
  expect(r.status(), await r.text()).toBe(200)
  await comme(page, context, 'demo_omar')
  suivi.attendre(/\/comptage-lignes\/\d+\/$/, 409)
  await carte.getByRole('textbox', { name: 'Quantité comptée' }).fill('3')
  await ecran(page).getByRole('button', { name: 'Garder 3 et continuer' }).click()
  await expect(ecran(page).getByRole('alert')).toContainText(/a compté 4 à \d{2}:\d{2}, vous avez saisi 3\./, T)
  await unSeulDore(page, 'deux comptes à trancher')
  await ecran(page).getByRole('button', { name: 'Garder 4' }).click()
  await expect.poll(() => base(`sortie([float(x.quantite_comptee) for x in ComptageLigne.objects.filter(pk=${l})])`), T).toEqual([4])
  // Le choix du lieu : panne, puis sans réseau.
  lever = await panne(context, suivi, /\/api\/django\/stock\/lieux\//, 0)
  await ouvrir(page, '/stock/inventaire')
  await panneDite(page, 'choix du lieu au téléphone')
  await lever()
  await reessayer(page).click()
  await expect(ecran(page).getByRole('button', { name: new RegExp(echapper(d.cam)) }).first()).toBeVisible(T)
  suivi.attendre(/\/api\/django\//, 0)
  await context.setOffline(true)
  await expect(ecran(page)).toContainText('Sans réseau : seuls les comptages déjà ouverts se reprennent.', T)
  await context.setOffline(false)
  // Droit manquant : le commercial ne compte pas.
  await comme(page, context, 'demo_commercial')
  suivi.attendre(new RegExp(`/api/django/installations/sessions-comptage/${feuille.id}/$`), 403)
  await ouvrir(page, `/stock/inventaire?comptage=${feuille.id}`)
  await expect(ecran(page)).toContainText('Accès réservé aux rôles du module.', T)
  await expect(ecran(page).getByRole('textbox', { name: 'Quantité comptée' })).toHaveCount(0)
})
