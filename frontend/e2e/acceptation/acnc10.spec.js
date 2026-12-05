// Rejeu en direct ACNC5 (écran) — complément de acnc.spec.js › PF9.5-ecran : le front demande d'abord une confirmation nommée
// « Émettre la facture… ? » (AERR137) que la spec d'origine ne confirmait pas ; ici on confirme (double clic sur « Confirmer »).
import { expect } from '@playwright/test'
import { groupe } from './_oracles.js'
import { lireJson, telephoneMobileUnique } from '../helpers.js'
import {
  monter,
  API,
  T,
  marque,
  AUJ,
  f2,
  cents,
  plat,
  statuts,
  note,
  ECART_TOURNEE,
  bd,
  acteur,
  navigateur,
  onglet,
  tenir,
  couper,
  reponse,
  venteAcceptee,
  lireF,
  factureEmise,
  payer,
  brouillonAcompte,
  etatFacture,
  LEGALE,
  ligneFacture,
  enCours,
} from './_acnc.js'

const etape = groupe('ACNC', ['ACNC5'])

etape('PF9.5-ecran-confirme', ['ACNC5'], async ({ page, suivi, testInfo }) => {
  const r = page.request
  const { nom } = await acteur(testInfo, 'acnc5e', 'Directeur')
  const m = marque()
  const ctx = await navigateur(page, testInfo, nom)
  // (a) Panneau de vente (fiche lead) : pendant « Émettre » en vol, les autres gestes de la facture sont grisés.
  const v = await venteAcceptee(r, r, `${m}a`)
  const b = await brouillonAcompte(r, v)
  const p = await onglet(page, suivi, ctx)
  await p.goto(`/crm/leads/${v.leadId}`)
  await p.getByTestId('lw-context-rail').getByRole('tab', { name: /devis/i }).click()
  const li = p.getByRole('region', { name: `Vente du devis ${v.reference}` }).getByTestId(`facture-vente-${b.id}`)
  await expect(li).toBeVisible({ timeout: 60_000 })
  const rxE = new RegExp(`/ventes/factures/${b.id}/emettre/$`)
  const t = await tenir(p, rxE)
  const emettre = li.getByRole('button', { name: 'Émettre' })
  await emettre.click()
  await p.getByRole('alertdialog').getByRole('button', { name: 'Confirmer' }).dblclick()
  await expect.poll(() => t.envois.length, { timeout: 30_000 }).toBeGreaterThan(0)
  await expect(emettre, '« Émettre » en vol').toHaveAttribute('aria-busy', 'true')
  await expect(li.getByRole('button', { name: 'Supprimer' }), '« Supprimer » grisé pendant le geste').toBeDisabled()
  await expect(li.getByRole('button', { name: 'Modifier le montant' }), '« Modifier le montant » grisé').toBeDisabled()
  t.liberer()
  await expect(li.getByRole('button', { name: 'Supprimer' }), 'émise : plus de « Supprimer »').toHaveCount(0, { timeout: 60_000 })
  await t.fin()
  expect(t.envois.length, 'double clic ⇒ une émission envoyée').toBe(1)
  let e = await etatFacture(b.id)
  expect([e.statut, LEGALE.test(e.reference)]).toEqual(['emise', true])
})
