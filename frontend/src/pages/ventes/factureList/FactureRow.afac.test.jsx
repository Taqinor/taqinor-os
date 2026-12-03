import { describe, it, expect, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import FactureRow from './FactureRow'

/* AFAC10 — la ligne facture LIT `encaissable` / `motif_non_encaissable`
   (contrat facture_encaissable.json) : plus de règle JS locale. */

const ICI = dirname(fileURLToPath(import.meta.url))
const CONTRAT = JSON.parse(readFileSync(join(
  ICI, '..', '..', '..', '..', '..', 'backend', 'django_core', 'apps', 'facturation',
  'contract_samples', 'facture_encaissable.json'), 'utf8'))

const ctx = {
  selectedIds: [], toggleSelect: () => {},
  pdfGenerating: {}, pdfDownloading: {}, waBusy: {}, payLinkBusy: {}, dgiBusy: {},
  actionId: null, histoCache: {}, canManage: true, isAdmin: true, peutEncaisser: true,
  peutModifier: true, peutPdf: true, peutExporter: true,
}

function rendre(facture, droits = {}) {
  return render(
    <MemoryRouter>
      <table><tbody><FactureRow f={{ client: 1, client_nom: 'X', ...facture }} ctx={{ ...ctx, ...droits }} /></tbody></table>
    </MemoryRouter>,
  )
}

describe('FactureRow — AFAC10 : actions d’encaissement pilotées par le serveur', () => {
  it('une facture émise encaissable montre Encaisser et Payer en ligne', () => {
    rendre(CONTRAT.exemple)
    expect(screen.getByRole('button', { name: /Encaisser/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Payer en ligne/ })).toBeInTheDocument()
  })

  it('AARG10 — aucune entrée « Demander un paiement carte » : une seule pile de paiement en ligne', async () => {
    rendre(CONTRAT.exemple)
    await userEvent.setup().click(screen.getByRole('button', { name: /Actions/ }))
    expect(await screen.findByRole('menuitem', { name: /Note de débit/ })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: /Demander un paiement carte/ })).toBeNull()
    expect(screen.getByRole('button', { name: /Payer en ligne/, hidden: true })).toBeInTheDocument()
  })

  it('Note de débit ferme le menu', async () => {
    // AERR175 — le menu Radix ne reste pas ouvert derrière la boîte (page inerte).
    const openNoteDebit = vi.fn()
    rendre(CONTRAT.exemple, { openNoteDebit })
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Actions/ }))
    await user.click(await screen.findByRole('menuitem', { name: /Note de débit/ }))
    expect(openNoteDebit).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('ASEC64 — sans `encaisser` : aucun geste d’argent (Encaisser, Payer en ligne, Avoir)', () => {
    rendre(CONTRAT.exemple, { peutEncaisser: false })
    expect(screen.queryByRole('button', { name: /Encaisser/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Payer en ligne/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Avoir$/ })).toBeNull()
  })

  it('ADRG1 — sans `encaisser` : aucune entrée « Remettre en brouillon » (comme la route)', async () => {
    rendre(CONTRAT.exemple, { peutEncaisser: false })
    await userEvent.setup().click(screen.getByRole('button', { name: /Actions/ }))
    expect(await screen.findByRole('menuitem', { name: /Note de débit/ })).toBeInTheDocument()
    expect(document.querySelector('[data-testid="remettre-brouillon"]')).toBeNull()
  })

  it('ADRG1 — avec `encaisser` : « Remettre en brouillon » offert sur une émise', async () => {
    rendre(CONTRAT.exemple)
    await userEvent.setup().click(screen.getByRole('button', { name: /Actions/ }))
    expect(await screen.findByRole('menuitem', { name: /Remettre en brouillon/ })).toBeInTheDocument()
  })

  // Passe-outre du directeur (règle fondateur du 03/12/2026) : les gestes gelés
  // par le statut restent offerts au Directeur ; l'équipe ne voit rien changer.
  it('passe-outre — équipe : facture payée, ni « Remettre en brouillon » ni « Supprimer la facture »', async () => {
    rendre({ ...CONTRAT.exemple, statut: 'payee' })
    await userEvent.setup().click(screen.getByRole('button', { name: /Actions/ }))
    expect(await screen.findByRole('menuitem', { name: /Note de débit/ })).toBeInTheDocument()
    expect(document.querySelector('[data-testid="remettre-brouillon"]')).toBeNull()
    expect(document.querySelector('[data-testid="supprimer-facture-directeur"]')).toBeNull()
  })

  it('passe-outre — Directeur : facture payée, « Remettre en brouillon » et « Supprimer la facture » offerts', async () => {
    rendre({ ...CONTRAT.exemple, statut: 'payee' }, { estDirecteur: true })
    await userEvent.setup().click(screen.getByRole('button', { name: /Actions/ }))
    expect(await screen.findByRole('menuitem', { name: /Remettre en brouillon/ })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Supprimer la facture/ })).toBeInTheDocument()
  })

  it('passe-outre — Directeur : une facture annulée garde un menu avec « Supprimer la facture »', async () => {
    rendre({ ...CONTRAT.exemple, statut: 'annulee' }, { estDirecteur: true })
    await userEvent.setup().click(screen.getByRole('button', { name: /Actions/ }))
    expect(await screen.findByRole('menuitem', { name: /Supprimer la facture/ })).toBeInTheDocument()
  })

  it('passe-outre — équipe : une facture annulée n’a toujours pas de menu', () => {
    rendre({ ...CONTRAT.exemple, statut: 'annulee' })
    expect(screen.queryByRole('button', { name: /Actions/ })).toBeNull()
  })

  it('passe-outre — Directeur : un BROUILLON-<id> garde son seul « Supprimer le brouillon »', async () => {
    rendre({ ...CONTRAT.exemple, statut: 'brouillon', reference: 'BROUILLON-12' }, { estDirecteur: true })
    await userEvent.setup().click(screen.getByRole('button', { name: /Actions/ }))
    expect(await screen.findByRole('menuitem', { name: /Supprimer le brouillon/ })).toBeInTheDocument()
    expect(document.querySelector('[data-testid="supprimer-facture-directeur"]')).toBeNull()
  })

  it('R5A-N7 — les mentions manquantes sont ÉPELÉES sous le badge, pas seulement comptées', () => {
    rendre({ ...CONTRAT.exemple, mentions_manquantes: ['ICE du client', 'Date de livraison'] })
    expect(screen.getByText('2 mention(s) manquante(s)')).toBeInTheDocument()
    expect(screen.getByTestId('mentions-manquantes-liste')).toHaveTextContent('ICE du client · Date de livraison')
  })

  it('ADRG3 — l’échéance d’une émise n’est un bouton qu’avec `encaisser`', () => {
    const { unmount } = rendre(CONTRAT.exemple)
    expect(screen.getByRole('button', { name: /Modifier l’échéance/ })).toBeInTheDocument()
    unmount()
    rendre(CONTRAT.exemple, { peutEncaisser: false })
    expect(screen.queryByRole('button', { name: /Modifier l’échéance/ })).toBeNull()
  })

  it('ADRG18 — sans `encaisser` : ni Émettre ni Annuler la facture sur une référence légale', async () => {
    rendre(CONTRAT.exemple_brouillon, { peutEncaisser: false })
    expect(screen.queryByRole('button', { name: /Émettre/ })).toBeNull()
    cleanup()
    rendre({ ...CONTRAT.exemple, reference: 'FAC-2026-11-0001' }, { peutEncaisser: false })
    await userEvent.setup().click(screen.getByRole('button', { name: /Actions/ }))
    expect(await screen.findByRole('menuitem', { name: /Note de débit/ })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: /Annuler la facture/ })).toBeNull()
  })

  it('ADRG18 — hors palier admin : ni Marquer payée ni Note de débit', async () => {
    rendre(CONTRAT.exemple, { isAdmin: false })
    await userEvent.setup().click(screen.getByRole('button', { name: /Actions/ }))
    expect(await screen.findByRole('menuitem', { name: /Annuler la facture/ })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: /Marquer payée/ })).toBeNull()
    expect(screen.queryByRole('menuitem', { name: /Note de débit/ })).toBeNull()
  })

  it('ADRG18 — lecteur seul : ni PDF, ni WhatsApp, ni UBL, ni Éditer', async () => {
    rendre(CONTRAT.exemple_brouillon, { peutEncaisser: false, peutModifier: false, peutPdf: false, peutExporter: false, canManage: false, isAdmin: false })
    expect(screen.queryByRole('button', { name: /Éditer/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /PDF/ })).toBeNull()
    cleanup()
    rendre(CONTRAT.exemple, { peutEncaisser: false, peutModifier: false, peutPdf: false, peutExporter: false, canManage: false, isAdmin: false })
    await userEvent.setup().click(screen.getByRole('button', { name: /Actions/ }))
    await screen.findByRole('menu')
    expect(screen.queryByRole('menuitem', { name: /WhatsApp/ })).toBeNull()
    expect(screen.queryByRole('menuitem', { name: /UBL/ })).toBeNull()
    expect(screen.queryByRole('menuitem', { name: /Note de débit/ })).toBeNull()
  })

  it("sans ventes_pdf : pas d'aperçu du PDF", async () => {
    // ADRG128 (C-ADRG-VER2-205) — mutant : retirer `peutPdf` ⇒ échec.
    const avecPdf = { ...CONTRAT.exemple, fichier_pdf: '/media/factures/FAC-1.pdf' }
    rendre(avecPdf, { peutPdf: false })
    await userEvent.setup().click(screen.getByRole('button', { name: /Actions/ }))
    await screen.findByRole('menu')
    expect(screen.queryByRole('menuitem', { name: /Aperçu du PDF/ })).toBeNull()
    cleanup()
    rendre(avecPdf)
    await userEvent.setup().click(screen.getByRole('button', { name: /Actions/ }))
    expect(await screen.findByRole('menuitem', { name: /Aperçu du PDF/ })).toBeInTheDocument()
  })

  it('AMSG27 — relance WhatsApp désactivée sur une contestée', async () => {
    const enRetard = { ...CONTRAT.exemple, statut: 'en_retard', client_telephone: '+212600000000' }
    rendre({ ...enRetard, contestee_le: '2026-11-02' })
    await userEvent.setup().click(screen.getByRole('button', { name: /Actions/ }))
    const entree = await screen.findByRole('menuitem', { name: /Relance suspendue/ })
    expect(entree).toHaveAttribute('aria-disabled', 'true')
    expect(entree).toHaveAttribute('title', 'Facture contestée : la relance est suspendue.')
    expect(screen.queryByRole('menuitem', { name: /Relancer par WhatsApp/ })).toBeNull()
    cleanup()
    rendre(enRetard)
    await userEvent.setup().click(screen.getByRole('button', { name: /Actions/ }))
    expect(await screen.findByRole('menuitem', { name: /Relancer par WhatsApp/ })).toBeInTheDocument()
  })

  it('ASEC64 — avec `encaisser` sans palier admin : Avoir visible', () => {
    rendre(CONTRAT.exemple, { isAdmin: false, canManage: false })
    expect(screen.getByRole('button', { name: /^Avoir$/ })).toBeInTheDocument()
  })

  it('brouillon sans Encaisser ni Payer en ligne, motif en infobulle d’Émettre', () => {
    rendre(CONTRAT.exemple_brouillon)
    expect(screen.queryByRole('button', { name: /Encaisser/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Payer en ligne/ })).toBeNull()
    const emettre = screen.getByRole('button', { name: /Émettre/ })
    expect(emettre).toHaveAttribute('title', CONTRAT.exemple_brouillon.motif_non_encaissable)
  })

  it('facture soldée : aucune action d’encaissement', () => {
    rendre(CONTRAT.exemple_soldee)
    expect(screen.queryByRole('button', { name: /Encaisser/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Payer en ligne/ })).toBeNull()
  })

  it('la règle JS locale a disparu des sites d’encaissement', () => {
    const src = readFileSync(join(ICI, 'FactureRow.jsx'), 'utf8')
    expect(src).not.toMatch(/montant_du \?\? 0\) > 0 && f\.statut !== 'annulee'/)
    expect(src).toMatch(/peutEncaisser && f\.encaissable !== false/)
  })
})
