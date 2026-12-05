// Rejeu en direct ACNC24 (écran) — complément de acnc9.spec.js : la spec d'origine tape dans `input[type=search]` .first(),
// c'est-à-dire la recherche globale de l'en-tête ; le filtre de la liste est « Chercher partout… ». Même gestes, bon champ.
// Preuves en direct ACNC, lot 9 (vague d'acceptation 6, runner GitHub, METHODE §C.4 point 7) : ACNC21, ACNC22, ACNC23,
// ACNC24, ACNC28, ACNC29 (PLAN_AUDIT_STOCK.md) — concurrence et rejeu du module Achats / Stock.
//   ACNC21 : BCF ouvert dans deux onglets (jeton de version) ; PATCH / DELETE croisés avec « Envoyer ».
//   ACNC22 : mouvement manuel et transfert rejouables sous la même Idempotency-Key ; l'écran garde la clé entre deux clics.
//   ACNC23 : réception, règlement et acompte rejoués sous la même clé ; plafond Σ acomptes ; « Facture déjà saisie ».
//   ACNC24 : variation de prix en masse rejouable sans cumul, tout-ou-rien, confirmée avant envoi.
//   ACNC28 : second retour fournisseur au-delà du reçu restant ⇒ 409.
//   ACNC29 : second « Envoyer » d'un BCF neuf réutilise le brouillon créé (moitié BCF ; la moitié « import OCR » exige
//            une clé fournisseur OCR, injouable sur le runner).
// Écartées de ce fichier : ACNC7 (acnc3.spec.js), ACNC42 et ACNC44 (déjà PASS dans acnc2.spec.js, enregistrement f4c345110).
//
// Règle de preuve : les gestes sont joués sous le rôle LIVRÉ « Directeur » (compte d'essai du registre) ; l'API est appelée
// sous ce rôle, les écrans par un navigateur à froid du même compte ; la base est relue par le shell Django.
import { test, expect } from '@playwright/test'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { RACINE } from './_enregistrement.js'
import { groupe } from './_oracles.js'
import { py } from './_django.js'
import { lireJson } from '../helpers.js'
import { monter, API, T, marque, SOC, AUJ, note, acteur, navigateur, onglet } from './_acnc.js'

const etape = groupe('ACNC', ['ACNC24'])
monter()
const J = JSON.stringify
const apres = []
test.afterEach(async () => {
  for (const f of apres.splice(0)) await f().catch((e) => console.log(`[nettoyage] ${e.message}`))
})
const chemin = (u) => new URL(u).pathname
const STOCK = `${API}/stock`
const avecCle = (cle) => ({ 'Idempotency-Key': cle })

/** Fournisseur + produit + BCF (1 ligne) créés par le shell. */
const preparer = (m, { stock = 0, statut = 'envoye', qte = 10, pu = '1000', lignes2 = false } = {}) => py(`from decimal import Decimal as D
import datetime
from apps.stock.models import Fournisseur, Produit
from apps.achats.models import BonCommandeFournisseur, LigneBonCommandeFournisseur
f = Fournisseur.objects.create(company_id=${SOC}, nom='Fournisseur ACNC ${m}')
p = Produit.objects.create(company_id=${SOC}, nom='Panneau ACNC ${m}', sku='ACNC-${m}', prix_vente=D('2000'), prix_achat=D('${pu}'), quantite_stock=${stock})
b = BonCommandeFournisseur.objects.create(company_id=${SOC}, reference='BCF-ACNC-${m}', fournisseur=f, statut='${statut}', date_commande=datetime.date.today())
l = LigneBonCommandeFournisseur.objects.create(bon_commande=b, produit=p, quantite=${qte}, prix_achat_unitaire=D('${pu}'))
out = dict(f=f.pk, p=p.pk, b=b.pk, l=l.pk, ref=b.reference, nom=p.nom, fnom=f.nom, version=b.lock_version)
if ${lignes2 ? 'True' : 'False'}:
    p2 = Produit.objects.create(company_id=${SOC}, nom='Onduleur ACNC ${m}', sku='ACNC2-${m}', prix_vente=D('3000'), prix_achat=D('${pu}'), quantite_stock=0)
    l2 = LigneBonCommandeFournisseur.objects.create(bon_commande=b, produit=p2, quantite=3, prix_achat_unitaire=D('${pu}'))
    p3 = Produit.objects.create(company_id=${SOC}, nom='Batterie ACNC ${m}', sku='ACNC3-${m}', prix_vente=D('4000'), prix_achat=D('50'), quantite_stock=0)
    out.update(p2=p2.pk, l2=l2.pk, p3=p3.pk)
sortie(out)`)
/** Nettoyage tolérant : chaque suppression est essayée seule. */
const nettoyer = (m) => py(`from apps.stock.models import Fournisseur, Produit, MouvementStock, AcompteFournisseur
from apps.achats.models import (BonCommandeFournisseur, ReceptionFournisseur, FactureFournisseur, PaiementFournisseur, RetourFournisseur)
f = Fournisseur.objects.filter(nom__contains='ACNC ${m}')
qs = [PaiementFournisseur.objects.filter(facture__fournisseur__in=f), FactureFournisseur.objects.filter(fournisseur__in=f),
      AcompteFournisseur.objects.filter(bon_commande__fournisseur__in=f), RetourFournisseur.objects.filter(fournisseur__in=f),
      ReceptionFournisseur.objects.filter(bon_commande__fournisseur__in=f), BonCommandeFournisseur.objects.filter(fournisseur__in=f),
      MouvementStock.objects.filter(produit__nom__contains='ACNC ${m}'), Produit.objects.filter(nom__contains='ACNC ${m}'), f]
for q in qs:
    try: q.delete()
    except Exception as exc: print('nettoyage', exc)
sortie(True)`)
const stockDe = (id) => py(`from apps.stock.models import Produit
sortie(Produit.objects.get(pk=${id}).quantite_stock)`)
const lireBcf = async (ctx, id) => lireJson(await ctx.get(`${STOCK}/bons-commande-fournisseur/${id}/`, T), `BCF ${id}`)
const lignesPayload = (bcf) => bcf.lignes.map((l) => ({ id: l.id, produit: l.produit, quantite: l.quantite, prix_achat_unitaire: l.prix_achat_unitaire }))

// ════════════════════════════════════════════════════════════════════════════════════════════
// ACNC21 — jeton de version du BCF : le second enregistrement est refusé et ne supprime pas la ligne du premier
// ════════════════════════════════════════════════════════════════════════════════════════════
const deuxProduits = (m, a = '1000', b = '2000') => py(`from decimal import Decimal as D
from apps.stock.models import Produit
p1 = Produit.objects.create(company_id=${SOC}, nom='ACNC24 Alpha ${m}', sku='ACNC24A-${m}', prix_vente=D('${a}'), prix_achat=D('500'), quantite_stock=1)
p2 = Produit.objects.create(company_id=${SOC}, nom='ACNC24 Beta ${m}', sku='ACNC24B-${m}', prix_vente=D('${b}'), prix_achat=D('800'), quantite_stock=1)
sortie(dict(p1=p1.pk, p2=p2.pk, n1=p1.nom, n2=p2.nom))`)
const prixDe = (x) => py(`from apps.stock.models import Produit
sortie([str(Produit.objects.get(pk=${x.p1}).prix_vente), str(Produit.objects.get(pk=${x.p2}).prix_vente)])`)
const nettoyerProduits = (m) => py(`from apps.stock.models import Produit
try: Produit.objects.filter(nom__contains='ACNC24 ').filter(nom__endswith='${m}').delete()
except Exception as exc: print('nettoyage', exc)
sortie(True)`)


const coupePremier = async (p, rx) => {
  let coupe = true
  await p.route((u) => rx.test(u.pathname), async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    if (coupe) { coupe = false; await route.fetch(); return route.abort('failed') }
    return route.fallback()
  })
}

etape('PF9.4-ACNC24-ecran-filtre', ['ACNC24'], async ({ page, suivi, testInfo }) => {
  const { nom } = await acteur(testInfo, 'acnc24e', 'Directeur')
  const m = marque()
  const x = await deuxProduits(m)
  apres.push(() => nettoyerProduits(m))
  const rx = /\/api\/django\/stock\/produits\/bulk\/$/
  const ctx = await navigateur(page, testInfo, nom)
  const p = await onglet(page, suivi, ctx)
  const envois = []
  p.on('request', (q) => { if (q.method() === 'POST' && rx.test(chemin(q.url()))) envois.push({ cle: q.headers()['idempotency-key'] ?? null, corps: q.postDataJSON() }) })
  await p.goto('/stock')
  await p.getByPlaceholder('Chercher partout…').fill(m, { timeout: 60_000 })
  await p.getByRole('checkbox', { name: `Sélectionner ${x.n1}`, exact: true }).click({ timeout: 60_000 })
  await p.getByRole('checkbox', { name: `Sélectionner ${x.n2}`, exact: true }).click()
  const barre = p.getByRole('region', { name: 'Actions produits en masse' })
  await expect(barre, 'barre d\'actions en masse').toBeVisible({ timeout: 30_000 })
  await barre.getByText('Prix', { exact: true }).first().click()
  await barre.getByPlaceholder('ex. 10 ou -5').fill('10')
  await barre.getByRole('button', { name: 'Appliquer', exact: true }).click()
  // « Appliquer » ouvre une confirmation : nombre de produits + exemple avant → après ; RIEN n'est encore envoyé.
  const alerte = barre.getByRole('alert')
  await expect(alerte, 'confirmation affichée').toBeVisible({ timeout: 15_000 })
  const espace = '[\\s\\u202f\\u00a0]?'
  await expect(alerte).toHaveText(new RegExp(`^2 produits — ex\\. (1${espace}000,00 → 1${espace}100,00|2${espace}000,00 → 2${espace}200,00)`))
  note(testInfo, 'confirmation affichée', await alerte.innerText())
  expect(envois.length, 'avant « Confirmer » : aucun envoi').toBe(0)
  expect(await prixDe(x), 'avant « Confirmer » : prix inchangés').toEqual(['1000.00', '2000.00'])
  const [r] = await Promise.all([
    p.waitForResponse((q) => q.request().method() === 'POST' && rx.test(chemin(q.url())), T),
    alerte.getByRole('button', { name: 'Confirmer' }).click(),
  ])
  expect(r.status(), `confirmé : ${(await r.text()).slice(0, 200)}`).toBe(200)
  expect(envois.length, 'UN envoi').toBe(1)
  expect(envois[0].cle, 'clé d\'idempotence envoyée').toBeTruthy()
  expect(await prixDe(x), 'après « Confirmer » : 1 100 et 2 200').toEqual(['1100.00', '2200.00'])
  // La valeur est vidée au succès : rouvrir « Prix » montre un champ vide.
  await barre.getByText('Prix', { exact: true }).first().click()
  await expect(barre.getByPlaceholder('ex. 10 ou -5'), 'valeur vidée au succès').toHaveValue('')
})

etape('PF9.4-ACNC24-ecran-coupure-filtre', ['ACNC24'], async ({ page, suivi, testInfo }) => {
  const { nom } = await acteur(testInfo, 'acnc24c', 'Directeur')
  const m = marque()
  const x = await deuxProduits(m)
  apres.push(() => nettoyerProduits(m))
  const rx = /\/api\/django\/stock\/produits\/bulk\/$/
  suivi.attendre(rx, 'reseau')
  const ctx = await navigateur(page, testInfo, nom)
  const p = await onglet(page, suivi, ctx)
  const envois = []
  p.on('request', (q) => { if (q.method() === 'POST' && rx.test(chemin(q.url()))) envois.push({ cle: q.headers()['idempotency-key'] ?? null }) })
  await p.goto('/stock')
  await p.getByPlaceholder('Chercher partout…').fill(m, { timeout: 60_000 })
  await p.getByRole('checkbox', { name: `Sélectionner ${x.n1}`, exact: true }).click({ timeout: 60_000 })
  await p.getByRole('checkbox', { name: `Sélectionner ${x.n2}`, exact: true }).click()
  const barre = p.getByRole('region', { name: 'Actions produits en masse' })
  await expect(barre).toBeVisible({ timeout: 30_000 })
  await barre.getByText('Prix', { exact: true }).first().click()
  await barre.getByPlaceholder('ex. 10 ou -5').fill('10')
  await barre.getByRole('button', { name: 'Appliquer', exact: true }).click()
  await coupePremier(p, rx)
  const relue = p.waitForResponse((q) => q.request().method() === 'GET' && /\/api\/django\/stock\/produits\/(\?|$)/.test(q.url().replace(/^https?:\/\/[^/]+/, '')), T)
  await barre.getByRole('alert').getByRole('button', { name: 'Confirmer' }).click()
  await expect.poll(() => envois.length, { message: 'premier envoi parti', timeout: 30_000 }).toBe(1)
  await relue // la liste est relue après l'échec sans réponse
  expect(await prixDe(x), 'le serveur a appliqué le 1er envoi : 1 100 et 2 200').toEqual(['1100.00', '2200.00'])
  // « Prix + 10 % » rouvert : la valeur est GARDÉE (l'échec ne l'a pas vidée) ; nouvel essai, même clé.
  await barre.getByText('Prix', { exact: true }).first().click()
  await expect(barre.getByPlaceholder('ex. 10 ou -5'), 'valeur gardée après l\'échec').toHaveValue('10')
  await barre.getByRole('button', { name: 'Appliquer', exact: true }).click()
  const [r2] = await Promise.all([
    p.waitForResponse((q) => q.request().method() === 'POST' && rx.test(chemin(q.url())), T),
    barre.getByRole('alert').getByRole('button', { name: 'Confirmer' }).click(),
  ])
  expect(r2.status(), `nouvel essai : ${(await r2.text()).slice(0, 200)}`).toBe(200)
  expect(envois.length, 'deux envois').toBe(2)
  expect(envois[0].cle, 'une clé').toBeTruthy()
  expect(envois[1].cle, 'MÊME clé au nouvel essai').toBe(envois[0].cle)
  expect(await prixDe(x), 'UN SEUL +10 % : 1 100 et 2 200 (jamais 1 210 et 2 420)').toEqual(['1100.00', '2200.00'])
  await p.unrouteAll({ behavior: 'ignoreErrors' })
})
