// Acceptation en direct — groupe ASTK, sixième lot : les écrans du Stock L5 rejoués contre un VRAI serveur
// (ASTK300, 310-313, 315-324, 326, 327). Chaque étape crée ses propres données (marque unique) par le shell Django,
// ouvre l'écran (bureau 1440 × 900, téléphone 390 × 844, avec le compte du métier), compare ce qui est affiché à ce
// que le serveur ou la base dit, fait le geste principal quand l'écran écrit, puis relit en base qu'il a compté UNE
// fois. La recette ne rejuge pas le dessin : les verdicts de planche sont cités par étape
// (docs/audits/l5-stock/banc/verdicts/). Aucune écriture hors société de démo ; jamais la prod.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, expect } from '@playwright/test'
import { groupe } from './_oracles.js'
import { py, fermerDjangoApresTout } from './_django.js'
import { assurerSessionPage, connexionApi, API_DJANGO as API, TITRE_ECRAN_ERREUR } from '../helpers.js'

const etape = groupe('ASTK', ['ASTK300', 'ASTK310', 'ASTK311', 'ASTK312', 'ASTK313', 'ASTK315', 'ASTK316', 'ASTK317',
  'ASTK318', 'ASTK319', 'ASTK320', 'ASTK321', 'ASTK322', 'ASTK323', 'ASTK324', 'ASTK326', 'ASTK327'])
fermerDjangoApresTout()
test.describe.configure({ timeout: 600_000 })
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try { localStorage.setItem('taqinor-pwa-install-dismissed', '1') } catch { /* mode privé */ }
    try { localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch { /* mode privé */ }
  })
  await assurerSessionPage(page)
})

const T = { timeout: 60_000 }
const marque = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`.toUpperCase()
const echapper = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const plat = (s) => String(s).replace(/\s+/g, ' ')
const PRIX = 7331 // prix d'achat reconnaissable : on le cherche (ou son absence) à l'écran et dans les réponses
const PRIX_VU = /7\s?331/

/* Fabriques du shell Django, préfixées à chaque appel (société de démo = 1). */
const PRE = `from apps.stock.models import (Produit, Fournisseur, PrixFournisseur, EmplacementStock, StockEmplacement, ProfilLieu,
    MouvementStock, GesteStock, BonCommandeFournisseur as Bon, LigneBonCommandeFournisseur as LBon)
from apps.crm.models import Client
from apps.installations.models import Installation, Intervention, SerieEntrepot, Equipe, SessionComptage, ComptageLigne
from apps.installations.services import seed_reservations
from core.dates import aujourd_hui_local
def qui(n): return U.objects.get(username=n)
def jour(d=0): return aujourd_hui_local() + datetime.timedelta(days=d)
def depot(): return EmplacementStock.objects.get(company_id=1, is_principal=True)
def four(m, nom):
    return Fournisseur.objects.create(company_id=1, nom=f'{nom} {m}', email=f'{nom}.{m}@accept.test'.lower(), telephone='+212600000000')
def art(m, nom, stock=0, seuil=0, achat=0, chez=None, serie=False, tarif=False, garantie=None):
    n = Produit.objects.filter(company_id=1, sku__startswith=m).count()
    p = Produit.objects.create(company_id=1, nom=f'{nom} {m}', sku=f'{m}-{n+1}', prix_vente=999, prix_achat=achat,
        quantite_stock=stock, seuil_alerte=seuil, fournisseur=chez, suivi_serie=serie, garantie_mois=garantie)
    if tarif:
        PrixFournisseur.objects.create(company_id=1, produit=p, fournisseur=chez, prix_achat=achat, delai_livraison_jours=2)
    return p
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
    Intervention.objects.create(company_id=1, installation=i, type_intervention='pose', date_prevue=jour(dans),
        technicien=qui(tech), equipe_ref=equipe, camionnette=lieu)
    seed_reservations(i)
    return i
def commande(m, chez, lignes, prevue, statut='envoye'):
    n = Bon.objects.filter(company_id=1, reference__startswith=f'BCF-{m}').count()
    b = Bon.objects.create(company_id=1, reference=f'BCF-{m}-{n+1}', fournisseur=chez, statut=statut, date_livraison_prevue=jour(prevue))
    for p, q in lignes:
        LBon.objects.create(bon_commande=b, produit=p, quantite=q, prix_achat_unitaire=p.prix_achat or 0)
    return b
def serie(p, numero, statut='en_stock', inst=None, lieu=None):
    return SerieEntrepot.objects.create(company_id=1, produit=p, numero_serie=numero, statut=statut, installation=inst, emplacement=lieu or depot())
def compter_tout():
    s = SessionComptage.objects.create(company_id=1, reference=f'CPT-{Produit.objects.count()}-{SessionComptage.objects.count()}',
        statut='termine', emplacement=depot(), created_by=qui('demo_admin'))
    for p in Produit.objects.filter(company_id=1, is_archived=False):
        ComptageLigne.objects.create(session=s, produit=p, quantite_theorique=p.quantite_stock, quantite_comptee=p.quantite_stock, compte=True)
def stock_de(pk): return float(Produit.objects.get(pk=pk).quantite_stock)
def au_lieu(pk, lieu):
    return float(sum(x.quantite for x in StockEmplacement.objects.filter(produit_id=pk, emplacement_id=lieu)))
`
const base = (code) => py(PRE + code)

/* Connexion d'un compte de démo (cookies gardés : le serveur limite les connexions à 5 par minute). */
async function comme(page, context, username) {
  const fichier = join(tmpdir(), `astk6-session-${username}.json`)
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
  expect(r.status(), `POST ${chemin} : ${(await r.text()).slice(0, 300)}`).toBeLessThan(300)
  return r.json()
}
const ecran = (page) => page.locator('.st-coque__ecran')
async function ouvrir(page, adresse) {
  await page.goto(adresse)
  await expect(ecran(page), `écran ${adresse}`).toBeVisible(T)
}
const texte = async (lieu) => plat(await lieu.innerText())
/** Aucun prix d'achat : ni le montant témoin, ni un « DH », ni le libellé, à l'écran entier. */
async function sansPrix(page, quoi) {
  const t = await texte(page.locator('body'))
  expect(t, `${quoi} : le prix d'achat ne doit pas paraître`).not.toMatch(PRIX_VU)
  expect(t, `${quoi} : aucun montant en DH`).not.toMatch(/\bDH\b|prix d.achat/i)
}
const chargement = (i, lieu, lignes, remis = null) => ({ destination: lieu, source: null, installation: i, intervention: null,
  ...(remis ? { remis_a: remis } : {}), note: '', accepter_depassement: false, lignes: lignes.map(([produit, quantite]) => ({ produit, quantite, numeros_serie: [] })) })

// ── ASTK300 · verdict de planche : banc/verdicts/Main.md, Plus.md ───────────────────────────────────────────────────
etape('R01-ASTK300-menu-et-anciennes-adresses', ['ASTK300'], async ({ page }) => {
  await bureau(page)
  await ouvrir(page, '/stock')
  const rail = page.locator('.st-rail__vue')
  await expect(rail, 'six entrées de menu').toHaveCount(6)
  const libelles = (await rail.allInnerTexts()).map((s) => plat(s).trim())
  expect(libelles).toEqual(["Aujourd'hui", 'Produits', 'Achats', 'Mouvements', 'Inventaire', 'Plus'])
  for (let i = 0; i < 6; i += 1) {
    const href = await rail.nth(i).getAttribute('href')
    await rail.nth(i).click()
    await expect(page).toHaveURL(new RegExp(`${echapper(href)}$`))
    await expect(ecran(page), href).toBeVisible(T)
    await expect(page.getByText(TITRE_ECRAN_ERREUR), href).toHaveCount(0)
  }
  const anciennes = ['/stock/catalogue', '/stock/mouvements/detail', '/stock/categories', '/stock/fournisseurs',
    '/stock/fournisseurs/conformite', '/stock/bons-commande-fournisseur', '/stock/modeles-bcf', '/stock/receptions-fournisseur',
    '/stock/factures-fournisseur', '/stock/retours-fournisseur', '/stock/paiements-fournisseur', '/stock/ocr-import',
    '/stock/lots-entrepot', '/stock/inventaires-annuels', '/stock/revalorisations', '/stock/conditionnements', '/stock/kits',
    '/stock/entrepot', '/stock/entrepot/casiers', '/stock/entrepot/scanner', '/stock/entrepot/picking', '/stock/entrepot/quais',
    '/stock/entrepot/expeditions', '/stock/entrepot/qualite', '/stock/negoce/consignations', '/stock/negoce/rfa',
    '/stock/negoce/portails-tiers']
  for (const adresse of anciennes) {
    await page.goto(adresse)
    await expect(ecran(page), adresse).toBeVisible(T)
    await expect(ecran(page).locator('h1, h2, table, button, input').first(), `${adresse} : contenu`).toBeVisible(T)
    await page.waitForLoadState('networkidle')
    await expect(page.getByText(TITRE_ECRAN_ERREUR), adresse).toHaveCount(0)
    expect(new URL(page.url()).pathname, `${adresse} répond à son adresse`).toBe(adresse)
  }
  await ouvrir(page, '/stock/plus')
  await expect(ecran(page).getByRole('link').first()).toBeVisible(T)
  const hrefs = await ecran(page).locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href').split('?')[0]))
  const absentes = anciennes.filter((a) => !hrefs.includes(a))
  // Trois écrans d'avant sont rangés sous une vue (Achats, Mouvements) et non sous « Plus » (features/stock/vues.js).
  const sousUneVue = ['/stock/bons-commande-fournisseur', '/stock/receptions-fournisseur', '/stock/mouvements/detail']
  expect(absentes.filter((a) => !sousUneVue.includes(a)), 'anciennes adresses absentes de « Plus »').toEqual([])
  await ouvrir(page, '/stock/achats')
  await expect(ecran(page).locator('a[href="/stock/bons-commande-fournisseur"]').first(), 'les commandes, depuis Achats').toBeVisible(T)
})

// ── ASTK310 · verdict : banc/verdicts/Main.md ───────────────────────────────────────────────────────────────────────
etape('R02-ASTK310-aujourdhui', ['ASTK310'], async ({ page, context }) => {
  await bureau(page)
  const m = marque()
  const d = await base(`m='${m}'
a, b = four(m,'Alpha'), four(m,'Beta')
pan = art(m,'Panneau', stock=10, seuil=2, achat=${PRIX}, chez=a, tarif=True)
rail = art(m,'Rail', stock=0, seuil=5, achat=100, chez=a, tarif=True)
# Sous le seuil, fournisseur habituel connu mais aucune ligne de tarif.
art(m,'Cheville', stock=0, seuil=3, achat=5, chez=four(m,'Gamma'))
ond = art(m,'Onduleur', stock=1, seuil=4, achat=200, chez=b, tarif=True)
retard = commande(m, a, [(pan,12)], -3)
dujour = commande(m, b, [(pan,5)], 0)
lieu, eq = camion(m,'demo_tech')
i = chantier(m, [(pan,3)], 1, lieu=lieu, equipe=eq)
compter_tout()
sortie(dict(retard=retard.reference, dujour=dujour.reference, inst=i.pk, pan=pan.pk, lieu=lieu.pk, nom=i.client.nom, jour=str(jour())))`)
  // « À vérifier » : un technicien rend du matériel, le retour est à contrôler.
  await poster(page, '/stock/gestes/charger/', chargement(d.inst, d.lieu, [[d.pan, 1]]))
  await comme(page, context, 'demo_tech')
  await poster(page, '/stock/gestes/rendre/', { source: d.lieu, destination: null, installation: d.inst, note: '',
    accepter_depassement: false, lignes: [{ produit: d.pan, quantite: 1, etat: 'abime', note: '' }] })
  await comme(page, context, 'demo_admin')
  await ouvrir(page, '/stock/aujourdhui')
  const s = await api(page, '/stock/aujourdhui/')
  expect(s.sections_en_erreur ?? [], 'aucune section en erreur').toEqual([])
  for (const titre of ['En retard', 'À commander', 'À vérifier']) {
    await expect(ecran(page).getByText(titre, { exact: false }).first(), titre).toBeVisible(T)
  }
  const voirPlus = ecran(page).getByRole('button', { name: /^Voir les \d+ autres?$/ })
  while (await voirPlus.count()) await voirPlus.first().click()
  const t = await texte(ecran(page))
  expect(t, 'commande en retard (fournisseur)').toContain(`Alpha ${m}`)
  expect(t, 'retard chiffré : 3 jours').toMatch(/3 jours de retard/)
  expect(t, 'livraison du jour').toContain(`Beta ${m}`)
  expect(t, 'chargement de demain').toContain(d.nom)
  const n = s.a_verifier.total
  expect(n, 'au moins le retour à contrôler').toBeGreaterThan(0)
  const groupes = s.a_commander.fournisseurs.length
  const or = ecran(page).locator('.st-bouton--or:visible')
  await expect(or, 'un seul bouton doré').toHaveCount(1)
  await expect(or).toHaveText(new RegExp(`Relire les ${groupes} commandes`))
  await or.click()
  await expect(page).toHaveURL(/\/stock\/achats/)
  // Le nombre annoncé doit être celui des commandes que l'écran d'arrivée donne à préparer.
  const bandeau = page.getByRole('banner')
  await expect(bandeau.getByText(/\d+ commandes? à préparer/).first()).toBeVisible(T)
  const prepares = Number((await texte(bandeau)).match(/(\d+) commandes? à préparer/)[1])
  expect(prepares, `Aujourd'hui annonce « Relire les ${groupes} commandes », Achats en prépare ${prepares}`).toBe(groupes)
})

// ── ASTK311 · verdict : banc/verdicts/Produits.md ───────────────────────────────────────────────────────────────────
etape('R03-ASTK311-liste-produits', ['ASTK311'], async ({ page }) => {
  await bureau(page)
  const m = marque()
  const d = await base(`m='${m}'
a = four(m,'Alpha')
bas = art(m,'Cable', stock=1, seuil=5, achat=${PRIX}, chez=a, tarif=True)
art(m,'Disjoncteur', stock=40, seuil=2, achat=10, chez=a, tarif=True)
sortie(dict(pk=bas.pk, nom=bas.nom, autre=f'Disjoncteur {m}'))`)
  await ouvrir(page, '/stock')
  const c = await api(page, '/stock/produits/compteurs/')
  await expect(ecran(page).getByRole('button', { name: new RegExp(`^Tous\\s*${c.total}$`) }), 'compteur Tous').toBeVisible(T)
  await expect(ecran(page).getByRole('button', { name: new RegExp(`^À commander\\s*${c.a_commander}$`) }), 'compteur À commander').toBeVisible()
  await expect(ecran(page).getByRole('button', { name: new RegExp(`^Bas mais en route\\s*${c.bas_en_route}$`) }), 'compteur En route').toBeVisible()
  await ecran(page).getByRole('button', { name: /^À commander\s*\d+$/ }).click()
  const caseBas = ecran(page).getByRole('checkbox', { name: `Cocher ${d.nom}` })
  await expect(caseBas, "le filtre garde l'article sous le seuil").toBeVisible(T)
  await expect(ecran(page).getByRole('checkbox', { name: `Cocher ${d.autre}` }), "et écarte l'article bon").toHaveCount(0)
  await expect(ecran(page).getByRole('checkbox', { name: /^Cocher (?!tous)/ }), 'autant de lignes que le compteur').toHaveCount(c.a_commander)
  for (const colonne of ['Article', 'En stock', 'Disponible']) {
    await ecran(page).getByRole('button', { name: new RegExp(`^${colonne}`) }).first().click()
    await expect(caseBas, `tri « ${colonne} »`).toBeVisible()
  }
  await ecran(page).getByText(d.nom, { exact: true }).first().click()
  await expect(ecran(page).getByText(/1 en stock [−-] 0 promis = 1 disponible/), "panneau de l'article choisi").toBeVisible(T)
  await ecran(page).getByRole('textbox', { name: 'Quantité à commander' }).fill('5')
  const commander = ecran(page).getByRole('link', { name: /^Commander \d+/ })
  await expect(commander).toHaveText(/^Commander 5/)
  const lignes = () => base(`sortie([float(l.quantite) for l in LBon.objects.filter(produit_id=${d.pk})])`)
  expect(await lignes(), 'aucune commande avant le geste').toEqual([])
  await commander.click()
  await expect(page).toHaveURL(/\/stock\/achats\?article=/)
  const champ = ecran(page).getByRole('textbox', { name: `Quantité à commander : ${d.nom}` })
  await expect(champ, 'la quantité choisie est reprise par Achats').toHaveValue('5', T)
  const carte = ecran(page).locator('article')
    .filter({ has: page.getByRole('textbox', { name: `Quantité à commander : ${d.nom}` }) })
  await carte.getByRole('button', { name: 'Garder en brouillon' }).click()
  await expect.poll(lignes, { timeout: 60_000, message: 'une ligne de commande de 5' }).toEqual([5])
  await page.reload()
  await expect(ecran(page)).toBeVisible(T)
  await page.waitForLoadState('networkidle')
  expect(await lignes(), 'toujours une seule ligne après rechargement').toEqual([5])
})

// ── ASTK312 · verdict : banc/verdicts/Fiche-2.md ────────────────────────────────────────────────────────────────────
etape('R04-ASTK312-fiche-article', ['ASTK312'], async ({ page, context }) => {
  await bureau(page)
  const m = marque()
  const d = await base(`m='${m}'
a = four(m,'Alpha')
p = art(m,'Onduleur', stock=2, seuil=4, achat=${PRIX}, chez=a, serie=True, tarif=True)
lieu, eq = camion(m,'demo_tech')
serie(p, f'SN-{m}-0001'); serie(p, f'SN-{m}-0002')
i = chantier(m, [(p,1)], 1, lieu=lieu, equipe=eq)
sortie(dict(pk=p.pk, nom=p.nom, inst=i.pk, chez=i.client.nom, lieu=lieu.pk))`)
  await poster(page, '/stock/gestes/sortir/', { source: null, installation: null, note: `recette ${m}`,
    accepter_depassement: false, lignes: [{ produit: d.pk, quantite: 1 }] })
  const stockAvant = await base(`sortie(stock_de(${d.pk}))`)
  await ouvrir(page, `/stock/produits/${d.pk}`)
  await expect(page.getByRole('heading', { name: d.nom, level: 1 })).toBeVisible(T)
  const t = await texte(page.locator('body'))
  expect(t, 'chiffres du serveur').toMatch(new RegExp(`${stockAvant} en stock [−-] 1 promis = ${stockAvant - 1} disponible`))
  expect(t, 'quantités par lieu').toMatch(new RegExp(`${stockAvant} au dépôt`))
  expect(t, 'Promis à').toContain(d.chez)
  expect(t, 'numéro de série').toContain(`SN-${m}-0001`)
  expect(t, 'Historique').toContain('Historique')
  expect(t, "prix d'achat visible du Directeur").toMatch(PRIX_VU)
  // Geste : annuler le dernier mouvement depuis l'historique ; il compte une fois.
  const annuler = ecran(page).locator('li[data-genre]').getByRole('button', { name: /^Annuler/ })
  await expect(annuler.first(), "historique avec « Annuler »").toBeVisible(T)
  const nbAvant = await base(`sortie(MouvementStock.objects.filter(produit_id=${d.pk}).count())`)
  await annuler.first().click()
  await expect(page.getByText('Annulation enregistrée.')).toBeVisible(T)
  await page.reload()
  await expect(page.getByRole('heading', { name: d.nom, level: 1 })).toBeVisible(T)
  const apres = await base(`sortie(dict(n=MouvementStock.objects.filter(produit_id=${d.pk}).count(), stock=stock_de(${d.pk})))`)
  expect(apres, 'un seul mouvement inverse').toEqual({ n: nbAvant + 1, stock: stockAvant + 1 })
  await expect(ecran(page).getByText(new RegExp(`${stockAvant + 1} en stock [−-] 1 promis`))).toBeVisible(T)
  // Sans le droit des prix : rien sur la fiche, ni à l'écran ni dans la réponse du serveur.
  for (const compte of ['demo_omar', 'demo_resp']) {
    await comme(page, context, compte)
    await ouvrir(page, `/stock/produits/${d.pk}`)
    await expect(page.getByRole('heading', { name: d.nom, level: 1 })).toBeVisible(T)
    await page.waitForLoadState('networkidle')
    const vu = await texte(page.locator('body'))
    expect(vu, `${compte} : fiche sans prix d'achat`).not.toMatch(PRIX_VU)
    expect(vu).not.toMatch(/prix d.achat/i)
    const brut = await (await page.request.get(`${API}/stock/produits/${d.pk}/`)).text()
    expect(brut, `${compte} : réponse sans prix_achat`).not.toMatch(/prix_achat|cout_moyen|7331/)
  }
  // Ancien formulaire (pages/stock/ProduitForm.jsx) sous demo_resp : il modifie le catalogue sans voir les prix d'achat.
  await ouvrir(page, `/stock/catalogue?q=${encodeURIComponent(d.nom)}`)
  await page.getByPlaceholder('Chercher partout…').fill(d.nom)
  const ligne = page.getByRole('row').filter({ hasText: d.nom }).first()
  await expect(ligne).toBeVisible(T)
  const plus = ligne.getByRole('button', { name: "Plus d'actions sur la ligne" })
  // La page défile en douceur : on attend le bouton dans l'écran avant d'ouvrir son menu (le menu gèle le défilement).
  await plus.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await expect(plus).toBeInViewport({ ratio: 1 })
  await plus.click()
  // Validé au clavier : ouvert en plein défilement, le menu peut se poser hors de l'écran.
  await page.getByRole('menuitem', { name: 'Éditer' }).press('Enter')
  const form = page.getByRole('dialog')
  await expect(form).toBeVisible(T)
  await expect(form.getByText(/prix de vente/i).first()).toBeVisible()
  await expect(form.getByLabel(/^Prix d.achat/i), 'formulaire : aucun champ « prix d’achat » sans le droit').toHaveCount(0)
  expect(await form.locator('input').evaluateAll((es) => es.map((e) => e.value).join('|'))).not.toContain(String(PRIX))
})

// ── ASTK313 · verdict : banc/verdicts/Achats-3.md ───────────────────────────────────────────────────────────────────
etape('R05-ASTK313-achats', ['ASTK313'], async ({ page }) => {
  await bureau(page)
  const m = marque()
  const d = await base(`m='${m}'
from apps.stock.models import FactureFournisseur, RetourFournisseur
a = four(m,'Alpha')
p = art(m,'Connecteur', stock=1, seuil=6, achat=${PRIX}, chez=a, tarif=True)
r = art(m,'Rail', stock=20, seuil=1, achat=50, chez=a, tarif=True)
commande(m, a, [(r,8)], -3)
RetourFournisseur.objects.create(company_id=1, reference=f'RET-{m}', fournisseur=a, statut='brouillon', motif=f'Casse {m}')
FactureFournisseur.objects.create(company_id=1, reference=f'FAC-{m}', fournisseur=a, statut='a_payer', montant_ttc=1200, date_echeance=jour(2))
sortie(dict(pk=p.pk, nom=p.nom, four=f'Alpha {m}', idf=a.pk, motif=f'Casse {m}'))`)
  await ouvrir(page, '/stock/achats')
  const carte = ecran(page).locator('article, section').filter({ hasText: d.four })
    .filter({ has: page.getByRole('button', { name: 'Garder en brouillon' }) }).last()
  await expect(carte, 'proposition chez le fournisseur').toBeVisible(T)
  const champ = carte.getByRole('textbox', { name: `Quantité à commander : ${d.nom}` })
  const q = Number(await champ.inputValue())
  expect(q, 'quantité proposée').toBeGreaterThan(0)
  const attendu = plat(new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(q * PRIX))
  await expect.poll(async () => (await texte(carte)).replace(/ /g, ''), { timeout: 30_000, message: 'calcul affiché : quantité × prix = total' })
    .toContain(attendu.replace(/ /g, ''))
  const page_ = await texte(ecran(page))
  expect(page_, 'en route').toMatch(/En retard de 3 jours/)
  expect(page_, 'réclamations / retours en attente').toContain(d.motif)
  expect(page_, 'factures à payer').toContain('Factures à payer')
  const du = await api(page, '/stock/factures-fournisseur/')
  const total = (du.results ?? du).filter((f) => f.statut !== 'payee').reduce((s, f) => s + Number(f.solde_du || 0), 0)
  await expect.poll(async () => (await texte(ecran(page).locator('.st-achats__factures'))).replace(/[ ,.]/g, ''),
    { message: `total dû servi : ${total}` }).toContain(String(Math.round(total)))
  await carte.getByRole('button', { name: /^Relire et envoyer/ }).click()
  const envoi = page.getByRole('region', { name: `Commande pour ${d.four}` })
  await expect(envoi, 'relecture avant envoi').toBeVisible(T)
  // Le bon écrit les lignes en français courant (« 11 connecteurs X ») : la casse et le pluriel ne comptent pas.
  await expect(envoi).toContainText(new RegExp(d.nom.replace(' ', 's? '), 'i'))
  await expect(envoi.getByRole('radio').first()).toBeVisible()
  await envoi.getByRole('button', { name: 'Fermer' }).click()
  const bons = () => base(`sortie([[b.statut, [float(l.quantite) for l in b.lignes.all() if l.produit_id == ${d.pk}]]
    for b in Bon.objects.filter(fournisseur_id=${d.idf}).exclude(reference__startswith='BCF-${m}') ])`)
  const garder = carte.getByRole('button', { name: 'Garder en brouillon' })
  if (await garder.isVisible()) await garder.click()
  await expect.poll(bons, { timeout: 60_000, message: 'un brouillon et un seul' }).toEqual([['brouillon', [q]]])
  await page.reload()
  await expect(ecran(page).getByText(d.four).first()).toBeVisible(T)
  await page.waitForLoadState('networkidle')
  expect(await bons(), 'rien de plus après rechargement').toEqual([['brouillon', [q]]])
})

// ── ASTK315 · verdict : banc/verdicts/Mouvements-2.md ───────────────────────────────────────────────────────────────
etape('R06-ASTK315-mouvements-et-chargement-bureau', ['ASTK315'], async ({ page }) => {
  await bureau(page)
  const m = marque()
  const d = await base(`m='${m}'
lieu, eq = camion(m,'demo_tech')
ps = [art(m, n, stock=10, achat=${PRIX}) for n in ('Panneau','Rail','Cable','Coffret','Bride')]
i = chantier(m, [(p,2) for p in ps], 1, lieu=lieu, equipe=eq)
sortie(dict(ids=[p.pk for p in ps], noms=[p.nom for p in ps], inst=i.pk, chez=i.client.nom, lieu=lieu.pk, cam=lieu.nom))`)
  await ouvrir(page, '/stock/mouvements')
  await page.getByRole('button', { name: 'Nouveau mouvement' }).click()
  await page.getByRole('button', { name: /^Charger/ }).first().click()
  const panneau = page.locator('section[aria-label]').filter({ hasText: 'Le total ne change pas' }).last()
  const choix = page.getByLabel('Changer de chantier')
  await expect(choix).toBeVisible(T)
  await choix.selectOption(String(d.inst))
  await expect(panneau.getByText(d.noms[0]).first()).toBeVisible(T)
  const charger = panneau.getByRole('button', { name: 'Charger 5 articles' })
  await expect(charger, '« Charger 5 articles »').toBeVisible(T)
  await charger.click()
  const etat = () => base(`sortie(dict(total=[stock_de(p) for p in ${JSON.stringify(d.ids)}],
    camion=[au_lieu(p, ${d.lieu}) for p in ${JSON.stringify(d.ids)}],
    gestes=GesteStock.objects.filter(installation_id=${d.inst}, type=GesteStock.Type.CHARGEMENT).count()))`)
  const voulu = { total: [10, 10, 10, 10, 10], camion: [2, 2, 2, 2, 2], gestes: 1 }
  await expect.poll(etat, { timeout: 60_000, message: 'chargé une fois, total inchangé' }).toEqual(voulu)
  await page.goto('/stock/mouvements')
  await expect(ecran(page).getByText(`${d.chez} · 5 articles`).first(), 'le journal du jour dit le geste').toBeVisible(T)
  expect(await etat(), 'rien de plus après rechargement').toEqual(voulu)
  const t = await texte(page.locator('body'))
  // La planche ne dessine pas de colonne de soldes par lieu : le trajet « d'où vers où » et « En tout après ».
  const ligne = ecran(page).getByRole('row').filter({ hasText: `${d.chez} · 5 articles` }).first()
  await expect(ligne, 'trajet du chargement').toContainText(new RegExp(`Dépôt → .*${echapper(d.cam)}`, 'i'))
  await expect(ligne, 'En tout après : le total des cinq articles').toContainText(/(10\D*){5}/)
  const j = await api(page, '/stock/journal/')
  const total = j.count ?? j.total ?? (j.results ?? j.lignes ?? []).length
  expect(t, `nombre de lignes du jour servi (${total})`).toContain(`${total} lignes depuis ce matin`)
})

// ── ASTK316 · verdict : banc/verdicts/Inventaire.md ─────────────────────────────────────────────────────────────────
etape('R07-ASTK316-inventaire-deux-ecarts', ['ASTK316'], async ({ page }) => {
  await bureau(page)
  const m = marque()
  const d = await base(`m='${m}'
lieu, eq = camion(m)
a = art(m,'Fusible', stock=9, achat=${PRIX}); b = art(m,'Gaine', stock=6, achat=10)
for p, q in ((a,9),(b,6)):
    StockEmplacement.objects.create(company_id=1, produit=p, emplacement=lieu, quantite=q)
sortie(dict(a=a.pk, b=b.pk, na=a.nom, nb=b.nom, lieu=lieu.pk, cam=lieu.nom))`)
  await poster(page, '/stock/gestes/sortir/', { source: d.lieu, installation: null, note: `recette ${m}`,
    accepter_depassement: false, lignes: [{ produit: d.a, quantite: 1 }, { produit: d.b, quantite: 1 }] })
  const mouvements = () => base(`sortie(MouvementStock.objects.filter(produit_id__in=[${d.a},${d.b}]).count())`)
  const avant = await mouvements()
  await ouvrir(page, '/stock/inventaire')
  const carte = ecran(page).getByRole('button', { name: new RegExp(`^${echapper(d.cam)}`) }).first()
  await expect(carte, 'le lieu et son dernier comptage').toContainText('Jamais compté', T)
  await carte.click()
  const lancer = ecran(page).getByRole('button', { name: 'Compter ce lieu' })
  if (await lancer.isVisible()) await lancer.click()
  const feuille = page.getByRole('region', { name: /^Comptage : / })
  await expect(feuille).toBeVisible(T)
  await expect(feuille).toContainText('0 sur 2 comptés')
  await feuille.getByRole('button', { name: 'Compter les 2 restants ici' }).click()
  for (const [nom, q] of [[d.na, '6'], [d.nb, '7']]) {
    const champ = feuille.getByRole('textbox', { name: `Quantité comptée : ${nom}` })
      .or(feuille.getByRole('spinbutton', { name: `Quantité comptée : ${nom}` }))
    await champ.fill(q)
    await champ.press('Enter')
    await expect(page.getByRole('radiogroup', { name: `Raison de l'écart : ${nom}` }), `écart de ${nom}`).toBeVisible(T)
  }
  await expect(feuille).toContainText('2 sur 2 comptés')
  await expect(page.getByText(/^(Son|Ses) derniers? mouvements?/), 'derniers mouvements sous chaque écart').toHaveCount(2, T)
  await expect(page.getByRole('cell', { name: `Sortie, recette ${m}` }), 'le geste qui précède chaque écart').toHaveCount(2)
  await expect(page.getByRole('button', { name: /^Il manque 2 raisons?/ }), 'pas d’application sans raison').toBeDisabled()
  await page.getByRole('radiogroup', { name: `Raison de l'écart : ${d.na}` }).getByRole('radio', { name: 'Cassé' }).click()
  await page.getByRole('radiogroup', { name: `Raison de l'écart : ${d.nb}` }).getByRole('radio', { name: 'Retour pas noté' }).click()
  // Les deux raisons doivent être au serveur avant d'appliquer : « Appliquer » n'attend pas l'envoi en cours
  // (comptage/useComptage.js, `appliquer`), et un appui immédiat se fait refuser « Donnez la raison ».
  await expect.poll(() => base(`sortie(sorted(l.raison or '' for l in ComptageLigne.objects.filter(session__emplacement_id=${d.lieu})))`),
    { timeout: 60_000, message: 'raisons reçues' }).toEqual(['casse', 'retour_oublie'])
  await page.getByRole('button', { name: 'Appliquer les 2 écarts' }).click()
  await expect(page.getByText(/2 articles corrigés/)).toBeVisible(T)
  const etat = () => base(`sortie(dict(total=[stock_de(${d.a}), stock_de(${d.b})], lieu=[au_lieu(${d.a},${d.lieu}), au_lieu(${d.b},${d.lieu})],
    mvts=MouvementStock.objects.filter(produit_id__in=[${d.a},${d.b}]).count(),
    raisons=sorted(l.raison for l in ComptageLigne.objects.filter(session__emplacement_id=${d.lieu}))))`)
  const voulu = { total: [6, 7], lieu: [6, 7], mvts: avant + 2, raisons: ['casse', 'retour_oublie'] }
  await expect.poll(etat, { timeout: 60_000 }).toEqual(voulu)
  await page.reload()
  await expect(ecran(page)).toBeVisible(T)
  await page.waitForLoadState('networkidle')
  expect(await etat(), 'appliqué une seule fois').toEqual(voulu)
})

// ── ASTK317 · verdict : banc/verdicts/Numero.md ─────────────────────────────────────────────────────────────────────
// La frise est composée par l'écran à partir des routes existantes (aucune route « frise » serveur) : on la confronte
// ici à la réception et à la pose écrites en base.
etape('R08-ASTK317-vie-d-un-numero', ['ASTK317'], async ({ page }) => {
  await bureau(page)
  const m = marque()
  const d = await base(`m='${m}'
from apps.sav.models import Equipement
from apps.stock.models import ReceptionFournisseur, LigneReceptionFournisseur
a = four(m,'Alpha')
p = art(m,'Onduleur', stock=0, achat=${PRIX}, chez=a, serie=True, tarif=True, garantie=24)
sn = f'SN-{m}-7001'
libre = f'SN-{m}-7002'
b = commande(m, a, [(p,2)], -40, statut='recu')
r = ReceptionFournisseur.objects.create(company_id=1, reference=f'REC-{m}', bon_commande=b, statut='confirmee', date_reception=jour(-40),
    recu_par=qui('demo_omar'), created_by=qui('demo_omar'))
LigneReceptionFournisseur.objects.create(reception=r, ligne_commande=b.lignes.first(), produit=p, quantite=2, quantite_appliquee=2, numeros_serie=[sn, libre])
i = chantier(m, [(p,1)], -30)
serie(p, sn, statut='sorti', inst=i)
e = Equipement.objects.create(company_id=1, produit=p, numero_serie=sn, installation=i, date_pose=jour(-30))
e.recompute_garanties(); e.save()
serie(p, libre)
def long(d): return f"{d.day} {['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'][d.month-1]}"
sortie(dict(sn=sn, e=e.pk, four=a.nom, chez=i.client.nom, recu=long(jour(-40)), pose=long(jour(-30)), libre=libre, fin=f'{long(e.date_fin_garantie_effective)} {e.date_fin_garantie_effective.year}'))`)
  await ouvrir(page, `/stock/numero?n=${encodeURIComponent(d.sn)}`)
  await expect(ecran(page).getByRole('heading', { name: d.sn }).first()).toBeVisible(T)
  const recu = ecran(page).locator('li[data-etape="recu"]')
  await expect(recu, 'réception datée').toContainText(new RegExp(`Reçu d(e |['’])${echapper(d.four)}`), T)
  await expect(recu).toContainText(d.recu)
  const pose = ecran(page).locator('li[data-etape="pose"]')
  await expect(pose, 'pose datée').toContainText(d.chez)
  await expect(pose).toContainText(d.pose)
  await expect(ecran(page).locator('li[data-etape="auj"]')).toContainText('30 jours après la pose')
  const t = await texte(ecran(page))
  expect(t, 'fin de garantie servie par l’appareil').toContain(d.fin)
  expect(t).toContain('Réclamation : aucune')
  const reclamations = () => base(`from django.apps import apps as reg
sortie(reg.get_model('sav','WarrantyClaim').objects.filter(equipement_id=${d.e}).count())`)
  await ecran(page).getByRole('button', { name: 'Signaler une panne au fabricant' }).click()
  await expect.poll(reclamations, { timeout: 60_000, message: 'une réclamation' }).toBe(1)
  await page.reload()
  await expect(ecran(page).getByText(/1 Réclamation/i).first(), 'relue après rechargement').toBeVisible(T)
  expect(await reclamations()).toBe(1)
  // Pas encore posé : aucune date à annoncer, la garantie est la durée saisie sur l'article.
  await ouvrir(page, `/stock/numero?n=${encodeURIComponent(d.libre)}`)
  await expect(ecran(page).locator('.st-num__garantie'), 'garantie dite comme une durée saisie')
    .toContainText(/2 ans\s*durée saisie sur l.article/, T)
})

// ── ASTK318 · verdict : banc/verdicts/Demarrage-3.md ────────────────────────────────────────────────────────────────
etape('R09-ASTK318-demarrage-import', ['ASTK318'], async ({ page }) => {
  await bureau(page)
  const m = marque()
  const lignes = ['nom;référence;marque;quantité']
  for (let i = 1; i <= 61; i += 1) lignes.push(`Article ${m} ${i};${m}-I${i};Essai;${i}`)
  lignes.push(`;${m}-I62;Essai;3`, `Article ${m} 63;${m}-I63;Essai;beaucoup`, `Article ${m} 64;${m}-I1;Essai;2`)
  await ouvrir(page, '/stock/demarrage')
  const etapes = page.getByRole('complementary', { name: 'Les quatre étapes' })
  await expect(etapes.getByRole('listitem'), 'quatre étapes').toHaveCount(4)
  await expect(etapes.locator('[aria-current="step"]')).toHaveCount(1)
  await page.getByTestId('dm-fichier').setInputFiles({ name: `${m}.csv`, mimeType: 'text/csv', buffer: Buffer.from(lignes.join('\n'), 'utf-8') })
  await expect(page.getByRole('region', { name: 'Articles prêts' }), '61 prêts').toContainText('61 prêts', T)
  const corriger = page.getByRole('region', { name: 'Lignes à corriger' })
  await expect(corriger).toContainText('3 à corriger')
  await expect(corriger.locator('li[data-testid^="dm-ligne-"]')).toHaveCount(3)
  const combien = () => base(`qs = Produit.objects.filter(company_id=1, sku__startswith='${m}-I')
sortie(dict(n=qs.count(), total=float(sum(p.quantite_stock for p in qs))))`)
  expect(await combien(), 'rien d’écrit avant le geste').toEqual({ n: 0, total: 0 })
  await page.getByRole('button', { name: 'Écrire les 61 articles prêts' }).click()
  const voulu = { n: 61, total: (61 * 62) / 2 }
  await expect.poll(combien, { timeout: 120_000, message: '61 articles et leurs quantités' }).toEqual(voulu)
  await page.reload()
  await expect(ecran(page)).toBeVisible(T)
  await page.waitForLoadState('networkidle')
  expect(await combien(), 'écrits une seule fois').toEqual(voulu)
})

// ── ASTK319 · verdict : banc/verdicts/Plus.md ───────────────────────────────────────────────────────────────────────
etape('R10-ASTK319-plus', ['ASTK319'], async ({ page }) => {
  await bureau(page)
  await ouvrir(page, '/stock/plus')
  await expect(page.locator('body')).toContainText(/Rien n.a été supprimé/, T)
  for (const titre of ['Démarrer et importer', 'Articles', 'Fournisseurs et factures', 'Dépôt organisé', 'Qualité et pertes',
    'Prévoir', 'Stock chez les autres', 'Valeur du stock', 'Réglages']) {
    await expect(ecran(page).getByRole('heading', { name: titre }), titre).toBeVisible()
  }
  await expect(ecran(page).locator('.st-bouton--or'), 'aucun bouton doré').toHaveCount(0)
  // Aucune rubrique retirée : chaque ligne écrite dans features/stock/vues.js est à l'écran pour le Directeur.
  for (const nom of ['Démarrage guidé', 'Importer un tableur', 'Lire un document fournisseur', 'Exporter la liste',
    'Catégories et marques', 'Kits', "Unités d'achat", 'Étiquettes', 'Fiches à compléter', 'Fiches techniques',
    'Remplacer un article', 'Articles archivés', 'Fournisseurs', 'Papiers des fournisseurs', 'Modèles de commande',
    'Factures', 'Paiements', 'Retours et avoirs', "Remises de fin d'année", 'Vue du dépôt', 'Casiers', 'Poste de scan',
    'Préparation groupée', 'Quais et rendez-vous', 'Colis et expéditions', 'Lots et dates', 'Rappels et mises de côté',
    'Pertes de la période', 'Prévisions et articles qui dorment', 'Saisons', 'Déposé chez un client',
    'Accès pour un dépôt extérieur', "Valeur aujourd'hui ou à une date", "Valeur de fin d'année", 'Corriger un coût moyen',
    'Réglages des achats', 'Codes-barres', 'Qui a le droit de quoi']) {
    await expect(ecran(page).getByRole('link', { name: new RegExp(`^${echapper(nom)}`) }).first(), nom).toBeVisible()
  }
})

// ── ASTK320 · verdict : banc/verdicts/TelAccueil.md ─────────────────────────────────────────────────────────────────
etape('R11-ASTK320-accueil-magasinier', ['ASTK320'], async ({ page, context }) => {
  const m = marque()
  const d = await base(`m='${m}'
a = four(m,'Alpha')
p = art(m,'Panneau', stock=10, achat=${PRIX}, chez=a, tarif=True)
commande(m, a, [(p,4)], -3)
lieu, eq = camion(m,'demo_tech')
i = chantier(m, [(p,2)], 1, lieu=lieu, equipe=eq)
sortie(dict(four=p.nom, chez=i.client.nom))`)
  await telephone(page)
  await comme(page, context, 'demo_omar')
  await ouvrir(page, '/stock/aujourdhui')
  const gestes = page.getByRole('navigation', { name: 'Gestes' })
  for (const tuile of ['Recevoir', 'Charger', 'Rendre', 'Compter']) {
    await expect(gestes.getByRole('link', { name: new RegExp(`^${tuile}`) }), `tuile ${tuile}`).toBeVisible(T)
  }
  const voirPlus = ecran(page).getByRole('button', { name: /^Voir les \d+ autres?$/ })
  while (await voirPlus.count()) await voirPlus.first().click()
  const t = await texte(ecran(page))
  expect(t, 'liste du jour : la livraison en retard').toContain(d.four)
  expect(t, 'liste du jour : le chargement de demain').toContain(d.chez)
  expect(t.indexOf(d.four), 'par urgence : le retard avant le chargement de demain').toBeLessThan(t.indexOf(d.chez))
  expect(t, 'état réel d’envoi').toMatch(/Tout est envoyé · chiffres de \d{2}:\d{2}/)
  await expect(ecran(page).locator('.st-bouton--or:visible'), 'un seul geste doré').toHaveCount(1)
  await sansPrix(page, 'accueil magasinier')
  const brut = await (await page.request.get(`${API}/stock/aujourdhui/`)).text()
  expect(brut).not.toMatch(/prix_achat|cout_moyen|7331/)
})

// ── ASTK321 · verdict : banc/verdicts/TelAccueilTech.md ─────────────────────────────────────────────────────────────
etape('R12-ASTK321-accueil-technicien', ['ASTK321'], async ({ page, context }) => {
  const m = marque()
  const d = await base(`m='${m}'
p = art(m,'Panneau', stock=20, achat=${PRIX}); q = art(m,'Rail', stock=20, achat=${PRIX})
moi = f'tech.{m.lower()}'
u = U.objects.get(username='demo_tech')
u.pk = None; u.id = None; u._state.adding = True; u.username = moi; u.email = f'{moi}@accept.test'; u.save()
lieu, eq = camion(m, moi)
i = chantier(m, [(p,2),(q,4)], 1, lieu=lieu, equipe=eq, tech=moi, nom='Atelier')
l2, e2 = camion(m + '-B','demo_tech2')
autre = chantier(m + '-B', [(p,1)], 1, tech='demo_tech2', lieu=l2, equipe=e2, nom='Ferme')
sortie(dict(tech=moi, inst=i.pk, p=p.pk, chez=i.client.nom, autre=autre.client.nom))`)
  await telephone(page)
  await comme(page, context, d.tech)
  await poster(page, '/stock/gestes/preparer/', { installation: d.inst, lignes: [{ produit: d.p, pret: true, quantite: 2 }] })
    .catch(async () => poster(page, '/stock/gestes/preparer/', { installation: d.inst, produit: d.p, pret: true }))
  await ouvrir(page, '/stock/aujourdhui')
  await expect(ecran(page).getByText(d.chez).first(), 'mon chantier de demain').toBeVisible(T)
  await page.waitForLoadState('networkidle')
  const t = await texte(ecran(page))
  expect(t, "le chantier d'un autre technicien n'y est pas").not.toContain(d.autre)
  await expect(ecran(page).getByRole('link', { name: /Reprendre le chargement/ }), '« Reprendre le chargement »').toBeVisible()
  await expect(ecran(page).getByRole('link', { name: /^Rendre/ }).first()).toBeVisible()
  await expect(ecran(page).getByRole('button', { name: /Demander au bureau/ }).first()).toBeVisible()
  await sansPrix(page, 'accueil technicien')
  await ecran(page).getByRole('link', { name: /Reprendre le chargement/ }).click()
  await expect(page).toHaveURL(/\/stock\/charger/)
  await expect(ecran(page)).toContainText('Charger la camionnette', T)
  await sansPrix(page, 'chargement technicien')
})

// ── ASTK322 · verdict : banc/verdicts/TelProduit.md ─────────────────────────────────────────────────────────────────
etape('R13-ASTK322-chercher-est-ce-qu-on-l-a', ['ASTK322'], async ({ page, context }) => {
  const m = marque()
  const d = await base(`m='${m}'
p = art(m,'Optimiseur', stock=7, achat=${PRIX})
lieu, eq = camion(m,'demo_tech')
i = chantier(m, [(p,2)], 1, lieu=lieu, equipe=eq)
sortie(dict(pk=p.pk, nom=p.nom, chez=i.client.nom))`)
  await telephone(page)
  await comme(page, context, 'demo_tech')
  await ouvrir(page, '/stock/chercher')
  await ecran(page).getByRole('textbox', { name: 'Article cherché' }).fill(d.nom)
  const resultat = ecran(page).getByText(d.nom, { exact: true }).first()
  await expect(resultat).toBeVisible(T)
  if (!(await ecran(page).getByText('Promis à').count())) await resultat.click()
  await expect(ecran(page).getByText('Promis à').first(), 'promis à qui').toBeVisible(T)
  const t = await texte(ecran(page))
  expect(t, 'disponible = 7 − 2').toMatch(/5 disponibles?/)
  expect(t).toMatch(/En stock\s*7/)
  expect(t, 'où').toMatch(/Où .*Dépôt/)
  expect(t, 'promis à').toContain(d.chez)
  await sansPrix(page, 'recherche technicien')
})

// ── ASTK323 · verdict : banc/verdicts/TelCharger-2.md ───────────────────────────────────────────────────────────────
etape('R14-ASTK323-charger-au-telephone', ['ASTK323'], async ({ page, context }) => {
  const m = marque()
  const d = await base(`m='${m}'
lieu, eq = camion(m,'demo_tech')
ps = [art(m,'Panneau', stock=10, achat=${PRIX}), art(m,'Rail', stock=10, achat=10), art(m,'Cable', stock=10, achat=10),
      art(m,'Coffret', stock=10, achat=10), art(m,'Onduleur', stock=1, achat=10, serie=True)]
i = chantier(m, [(ps[0],6),(ps[1],4),(ps[2],2),(ps[3],1),(ps[4],1)], 1, lieu=lieu, equipe=eq)
serie(ps[4], f'SN-{m}-0412', statut='reserve', inst=i)
sortie(dict(ids=[p.pk for p in ps], inst=i.pk, lieu=lieu.pk, chez=i.client.nom))`)
  await telephone(page)
  await comme(page, context, 'demo_omar')
  // 3 des 5 articles déjà préparés ? Les marques « Prêt » sont posées par l'écran lui-même.
  await ouvrir(page, `/stock/charger?chantier=${d.inst}`)
  await expect(ecran(page)).toContainText('0 prêt sur 5', T)
  const boutons = ecran(page).getByRole('button', { name: /: Pas encore$/ })
  for (let k = 0; k < 3; k += 1) {
    await boutons.first().click()
    await expect(ecran(page).getByRole('button', { name: /: Prêt$/ })).toHaveCount(k + 1)
  }
  await expect(ecran(page)).toContainText('3 prêts sur 5')
  await expect.poll(() => base(`from apps.stock.models_gestes import PreparationChargement
sortie(PreparationChargement.objects.filter(installation_id=${d.inst}).count())`), { timeout: 60_000, message: 'trois marques reçues' }).toBe(3)
  await expect(ecran(page)).toContainText('Tout est envoyé', T)
  await page.reload()
  await expect(ecran(page), 'les marques sont gardées par le serveur').toContainText('3 prêts sur 5', T)
  await expect(ecran(page), 'numéro de série attendu').toContainText(/Prévu\s*0412/)
  await sansPrix(page, 'chargement magasinier')
  await ecran(page).getByRole('button', { name: 'Charger 3 articles' }).click()
  await expect(ecran(page)).toContainText(/Camionnette chargée · 3 articles/, T)
  await expect(ecran(page)).toContainText('2 restent à charger')
  const etat = () => base(`sortie(dict(camion=[au_lieu(p, ${d.lieu}) for p in ${JSON.stringify(d.ids)}], total=[stock_de(p) for p in ${JSON.stringify(d.ids)}],
    gestes=GesteStock.objects.filter(installation_id=${d.inst}, type=GesteStock.Type.CHARGEMENT).count()))`)
  const apres = await etat()
  expect(apres.gestes, 'un seul geste').toBe(1)
  expect(apres.camion.filter((q) => q > 0), 'trois articles dans la camionnette').toHaveLength(3)
  expect(apres.total).toEqual([10, 10, 10, 10, 1])
  await page.reload()
  await expect(ecran(page)).toContainText('Charger la camionnette', T)
  await page.waitForLoadState('networkidle')
  expect(await etat()).toEqual(apres)
})

// ── ASTK324 · verdict : banc/verdicts/TelRendre-2.md ────────────────────────────────────────────────────────────────
etape('R15-ASTK324-rendre-au-telephone', ['ASTK324'], async ({ page, context }) => {
  const m = marque()
  const d = await base(`m='${m}'
lieu, eq = camion(m,'demo_tech')
a = art(m,'Panneau', stock=10, achat=${PRIX}); b = art(m,'Rail', stock=10, achat=10)
i = chantier(m, [(a,3),(b,2)], 0, lieu=lieu, equipe=eq)
sortie(dict(a=a.pk, b=b.pk, inst=i.pk, lieu=lieu.pk))`)
  await telephone(page)
  await comme(page, context, 'demo_omar')
  await poster(page, '/stock/gestes/charger/', chargement(d.inst, d.lieu, [[d.a, 3], [d.b, 2]]))
  const bilan = await api(page, `/stock/gestes/bilan/?installation=${d.inst}`)
  await ouvrir(page, `/stock/rendre?chantier=${d.inst}`)
  await expect(ecran(page)).toContainText('Rendre du matériel', T)
  await expect(ecran(page).getByRole('table')).toContainText(/Chargé.*Posé.*À rendre/s)
  const rangs = ecran(page).getByRole('table').getByRole('row')
  await expect(rangs.filter({ hasText: `Panneau ${m}` })).toContainText(/3\D*pas encore dit\D*3/)
  expect(JSON.stringify(bilan)).toContain(`Panneau ${m}`)
  const etats = ecran(page).getByRole('group', { name: /^État : / })
  await expect(etats).toHaveCount(2)
  await expect(ecran(page).getByRole('button', { name: 'Dites l’état de chaque article' }), 'état exigé').toBeDisabled()
  // On ne rend qu'un panneau (abîmé) et un rail (bon).
  await ecran(page).getByRole('button', { name: /^Un de moins : .*Panneau/ }).click()
  await ecran(page).getByRole('button', { name: /^Un de moins : .*Panneau/ }).click()
  await ecran(page).getByRole('button', { name: /^Un de moins : .*Rail/ }).click()
  await ecran(page).getByRole('group', { name: /^État : .*Panneau/ }).getByRole('button', { name: 'Abîmé' }).click()
  await ecran(page).getByRole('group', { name: /^État : .*Rail/ }).getByRole('button', { name: 'Bon' }).click()
  await sansPrix(page, 'retour magasinier')
  await ecran(page).getByRole('button', { name: 'Rendre 2 articles' }).click()
  await expect(ecran(page)).toContainText('2 articles rendus', T)
  const etat = () => base(`sortie(dict(camion=[au_lieu(${d.a},${d.lieu}), au_lieu(${d.b},${d.lieu})], total=[stock_de(${d.a}), stock_de(${d.b})],
    retours=GesteStock.objects.filter(installation_id=${d.inst}, type=GesteStock.Type.RETOUR).count()))`)
  const voulu = { camion: [2, 1], total: [10, 10], retours: 1 }
  expect(await etat()).toEqual(voulu)
  await page.reload()
  await expect(ecran(page).getByRole('table')).toBeVisible(T)
  await page.waitForLoadState('networkidle')
  await expect(rangs.filter({ hasText: `Panneau ${m}` }), 'il reste 2 à rendre').toContainText(/2$/)
  expect(await etat()).toEqual(voulu)
})

// ── ASTK326 · verdict : banc/verdicts/TelComptage.md ────────────────────────────────────────────────────────────────
// La raison de l'écart ne se choisit pas au téléphone (planche approuvée) : elle se choisit au bureau, selon le sens.
etape('R16-ASTK326-comptage-au-telephone', ['ASTK326'], async ({ page, context }) => {
  const m = marque()
  const d = await base(`m='${m}'
lieu, eq = camion(m)
a = art(m,'Fusible', stock=11, achat=${PRIX}); b = art(m,'Gaine', stock=3, achat=10)
for p, q in ((a,11),(b,3)):
    StockEmplacement.objects.create(company_id=1, produit=p, emplacement=lieu, quantite=q)
sortie(dict(a=a.pk, b=b.pk, na=a.nom, nb=b.nom, lieu=lieu.pk, cam=lieu.nom))`)
  await telephone(page)
  await comme(page, context, 'demo_omar')
  await ouvrir(page, '/stock/inventaire')
  await ecran(page).getByRole('button', { name: new RegExp(echapper(d.cam)) }).first().click()
  const carte = ecran(page).getByRole('region', { name: /^Article en cours : / })
  await expect(carte).toBeVisible(T)
  const premier = (await carte.getAttribute('aria-label')).includes(d.na) ? { q: 8, att: 11, nom: d.na } : { q: 8, att: 3, nom: d.nb }
  await expect(carte, 'la quantité attendue est cachée').not.toContainText(/attendait/)
  expect(await texte(ecran(page))).not.toMatch(new RegExp(`\\b${premier.att}\\b`))
  await carte.getByRole('textbox', { name: 'Quantité comptée' }).fill(String(premier.q))
  await ecran(page).getByRole('button', { name: 'Garder 8 et continuer' }).click()
  await expect(ecran(page)).toContainText(`Le système en attendait ${premier.att}.`, T)
  const ecart = premier.q - premier.att
  await expect(ecran(page)).toContainText(ecart < 0 ? `Il en manque ${-ecart}` : `${ecart} de plus`)
  await sansPrix(page, 'comptage magasinier')
  const comptees = () => base(`sortie([float(l.quantite_comptee) for l in ComptageLigne.objects.filter(session__emplacement_id=${d.lieu}, compte=True)])`)
  await expect.poll(comptees).toEqual([8])
  await page.reload()
  await expect(ecran(page), 'le comptage est relu').toContainText('1 sur 2 comptés', T)
  expect(await comptees()).toEqual([8])
  expect(await base(`sortie([stock_de(${d.a}), stock_de(${d.b})])`), 'rien ne bouge avant validation au bureau').toEqual([11, 3])
  // Au bureau, la raison proposée dépend du sens de l'écart.
  await bureau(page)
  await comme(page, context, 'demo_admin')
  await ouvrir(page, '/stock/inventaire')
  await ecran(page).getByRole('button', { name: new RegExp(`^${echapper(d.cam)}`) }).first().click()
  const groupe_ = page.getByRole('radiogroup', { name: `Raison de l'écart : ${premier.nom}` })
  await expect(groupe_).toBeVisible(T)
  await expect(groupe_.getByRole('radio', { name: ecart < 0 ? 'Cassé' : 'Retour pas noté' })).toBeVisible()
  await expect(groupe_.getByRole('radio', { name: ecart < 0 ? 'Retour pas noté' : 'Cassé' })).toHaveCount(0)
})

// ── ASTK327 · verdict : banc/verdicts/TelNumero.md ──────────────────────────────────────────────────────────────────
etape('R17-ASTK327-numero-au-telephone', ['ASTK327'], async ({ page, context }) => {
  const m = marque()
  const d = await base(`m='${m}'
p = art(m,'Onduleur', stock=2, achat=${PRIX}, serie=True, garantie=24)
lieu, eq = camion(m,'demo_tech')
i = chantier(m, [(p,1)], 1, lieu=lieu, equipe=eq, nom='Villa Idrissi')
promis, libre = f'SN-{m}-0001', f'SN-{m}-0002'
serie(p, promis, statut='reserve', inst=i); serie(p, libre)
sortie(dict(libre=libre, promis=promis, chez=i.client.nom, inst=i.pk))`)
  await telephone(page)
  await comme(page, context, 'demo_omar')
  await ouvrir(page, `/stock/numero?n=${encodeURIComponent(d.libre)}`)
  await expect(ecran(page).getByRole('link', { name: 'Scanner' }), 'scanner').toBeVisible(T)
  await expect(ecran(page)).toContainText(d.libre, T)
  const t = await texte(ecran(page))
  expect(t, 'état du numéro').toMatch(/En stock, libre|Libre/)
  expect(t, 'le chantier attend un autre numéro').toContain(`${d.chez} attend un autre numéro`)
  expect(t).toContain(d.promis)
  expect(t).toMatch(/Garantie : 2 ans/)
  expect(t, 'aucune réclamation inventée').not.toMatch(/[1-9] Réclamation/)
  await sansPrix(page, 'numéro magasinier')
  // Clause « Then » : le geste doré échange le numéro promis contre celui scanné.
  const prendre = ecran(page).getByRole('button', { name: `Prendre celui-ci pour ${d.chez}` })
  await expect(prendre, '« Prendre celui-ci pour <chantier> » absent de l’écran').toBeVisible({ timeout: 10_000 })
  await prendre.click()
  await expect.poll(() => base(`sortie(sorted([s.numero_serie, s.statut] for s in SerieEntrepot.objects.filter(installation_id=${d.inst})))`))
    .toEqual([[d.libre, 'reserve']])
})
