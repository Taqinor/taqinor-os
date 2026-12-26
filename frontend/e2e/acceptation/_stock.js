// Aides partagées des recettes du module Stock (astk6, astk7, astk8) : connexion, ouverture d'écran, appel du serveur,
// fabriques du shell Django (société de démo = 1) et « téléphone » coupé du réseau.
import { existsSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, expect } from '@playwright/test'
import { assurerSessionPage, connexionApi, API_DJANGO as API } from '../helpers.js'

export const T = { timeout: 60_000 }
export const marque = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`.toUpperCase()
export const echapper = (t) => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export const plat = (s) => String(s).replace(/\s+/g, ' ')
export const PRIX = 7331 // prix d'achat reconnaissable : on le cherche (ou son absence) à l'écran et dans les réponses
export const PRIX_VU = /7\s?331/

export const sansAccueil = () => {
  try { localStorage.setItem('taqinor-pwa-install-dismissed', '1') } catch { /* mode privé */ }
  try { localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch { /* mode privé */ }
}

/** Avant chaque étape : aucun accueil flottant (sur toutes les pages du contexte) et la session de l'administrateur. */
export function preparerSession() {
  test.beforeEach(async ({ page, context }) => {
    await context.addInitScript(sansAccueil)
    await assurerSessionPage(page)
  })
}

/* Connexion d'un compte de démo (cookies gardés : le serveur limite les connexions à 5 par minute). */
export async function comme(page, context, username) {
  const fichier = join(tmpdir(), `astk-session-${username}.json`)
  await context.clearCookies()
  /* L'accès dure 30 minutes et le rafraîchissement tourne : un fichier de plus de 20 minutes est refait, sinon le
     jeton expire au milieu d'un parcours. */
  if (existsSync(fichier) && Date.now() - statSync(fichier).mtimeMs < 20 * 60_000) {
    await context.addCookies(JSON.parse(readFileSync(fichier, 'utf-8')))
    const r = await page.request.get(`${API}/auth/me/`)
    if (r.status() === 200) return
    await context.clearCookies()
  }
  await connexionApi(page.request, { username, password: 'Demo@2026!' })
  writeFileSync(fichier, JSON.stringify(await context.cookies()))
}
export const bureau = (page) => page.setViewportSize({ width: 1440, height: 900 })
export const telephone = (page) => page.setViewportSize({ width: 390, height: 844 })

export async function api(page, chemin) {
  const r = await page.request.get(`${API}${chemin}`)
  expect(r.status(), `GET ${chemin}`).toBe(200)
  return r.json()
}
export async function poster(page, chemin, data) {
  const r = await page.request.post(`${API}${chemin}`, { data, headers: { 'Idempotency-Key': `rec-${marque()}` } })
  expect(r.status(), `POST ${chemin} : ${(await r.text()).slice(0, 300)}`).toBeLessThan(300)
  return r.json().catch(() => ({}))
}
export const ecran = (page) => page.locator('.st-coque__ecran')
export async function ouvrir(page, adresse) {
  await page.goto(adresse)
  await expect(ecran(page), `écran ${adresse}`).toBeVisible(T)
}

/* Fabriques Python communes ; une recette peut redéfinir les siennes à la suite. */
export const PRE_COMMUN = `from apps.stock.lieux import quantite_du_lieu
from apps.stock.models import (Produit, Fournisseur, PrixFournisseur, EmplacementStock, StockEmplacement, ProfilLieu,
    MouvementStock, GesteStock, ReceptionFournisseur as Rec, BonCommandeFournisseur as Bon, LigneBonCommandeFournisseur as LBon)
from apps.crm.models import Client
from apps.installations.models import Installation, Intervention, SerieEntrepot, Equipe, SessionComptage, ComptageLigne, ComponentSerial
from apps.installations.services import seed_reservations
from core.dates import aujourd_hui_local
def qui(n): return U.objects.get(username=n)
def jour(d=0): return aujourd_hui_local() + datetime.timedelta(days=d)
def depot(): return EmplacementStock.objects.get(company_id=1, is_principal=True)
def four(m, nom='Atlas'):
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
    i.iv_pk = Intervention.objects.filter(installation=i).values_list('pk', flat=True).first()
    seed_reservations(i)
    return i
def commande(m, chez, lignes, prevue, statut='envoye'):
    n = Bon.objects.filter(company_id=1, reference__startswith=f'BCF-{m}').count()
    b = Bon.objects.create(company_id=1, reference=f'BCF-{m}-{n+1}', fournisseur=chez, statut=statut, date_livraison_prevue=jour(prevue))
    for p, q in lignes:
        LBon.objects.create(bon_commande=b, produit=p, quantite=q, prix_achat_unitaire=p.prix_achat or 0)
    return b
def compter_tout():
    s = SessionComptage.objects.create(company_id=1, reference=f'CPT-{Produit.objects.count()}-{SessionComptage.objects.count()}',
        statut='termine', emplacement=depot(), created_by=qui('demo_admin'))
    for p in Produit.objects.filter(company_id=1, is_archived=False):
        ComptageLigne.objects.create(session=s, produit=p, quantite_theorique=p.quantite_stock, quantite_comptee=p.quantite_stock, compte=True)
def stock_de(pk): return float(Produit.objects.get(pk=pk).quantite_stock)
def au_lieu(pk, lieu):
    return float(sum(x.quantite for x in StockEmplacement.objects.filter(produit_id=pk, emplacement_id=lieu)))
`

// ── « Téléphone » coupé du réseau ──────────────────────────────────────────────────────────────────────────────────
/** Un « téléphone » avec son service worker (le projet les bloque) : on peut fermer puis rouvrir l'appli sans réseau. */
export async function appareil({ context, suivi, testInfo }, taille = { width: 390, height: 844 }) {
  const { baseURL, locale, timezoneId } = testInfo.project.use
  const ctx = await context.browser().newContext({
    baseURL, locale, timezoneId, serviceWorkers: 'allow', viewport: taille,
    storageState: await context.storageState(),
  })
  await ctx.addInitScript(sansAccueil)
  // Hors réseau, seuls les échecs SANS code HTTP sont attendus (statut 0 : aucun 4xx ni 5xx n'est excusé).
  suivi.attendre(/\/api\/django\/|\/ws\//, 0)
  const nouvelle = async () => suivi.surveiller(await ctx.newPage())
  return { ctx, nouvelle }
}

/** Charge l'écran avec le réseau, service worker en place. */
export async function installer(page, adresse) {
  await ouvrir(page, adresse)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.reload()
  await expect(ecran(page)).toBeVisible(T)
  await page.waitForLoadState('networkidle')
}

/** Ferme l'appli sans réseau, la rouvre : le geste doit toujours attendre ; puis le réseau revient. */
export async function fermerRouvrirPuisReseau({ ctx, nouvelle }, page, adresse, serveur, attendu,
  horsReseau = 'Sans réseau : gardé sur le téléphone', rouvert = horsReseau) {
  // Hors réseau, l'écran le dit (A2-DECISIONS, règle 5) ; le compte « à envoyer » se lit dès que le réseau revient.
  // Un écran du bureau dit la même chose autrement : l'appelant passe alors SES mots.
  await expect(ecran(page)).toContainText(horsReseau, T)
  expect(await serveur(), 'rien au serveur sans réseau').toEqual(attendu.avant)
  await page.close()
  const rouverte = await nouvelle()
  await rouverte.goto(adresse)
  // `soft` : l'écran manquant rougit l'étape, et la suite (rien de perdu, un seul envoi) est tout de même vérifiée.
  await expect.soft(rouverte.getByText(rouvert).first(), 'appli rouverte sans réseau : l’état d’envoi est dit').toBeVisible(T)
  if (process.env.VUE_HORS_RESEAU) await rouverte.screenshot({ path: process.env.VUE_HORS_RESEAU })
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
