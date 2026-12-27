import { describe, it, expect, vi } from 'vitest'

vi.mock('./axios', () => ({ default: { post: vi.fn(() => Promise.resolve({ data: {} })), get: vi.fn(() => Promise.resolve({ data: {} })) } }))

vi.mock('./calepinage/simulation', () => ({ LECTURE_LENTE: { timeout: 123456 } }))

import api from './axios'
import ventesApi, { acceptationDejaFaite } from './ventesApi'

// 08/10/2026 — la réponse d'acceptation perdue (timeout) puis re-clic → 409
// « déjà accepté » : c'est un succès (le devis EST accepté), on fête.
describe('acceptationDejaFaite', () => {
  it('409 « déjà accepté » = succès', () => {
    expect(acceptationDejaFaite({ response: { status: 409, data: { detail: 'Ce devis est déjà accepté.' } } })).toBe(true)
  })
  it('autre 409 (devis remplacé) reste une erreur', () => {
    expect(acceptationDejaFaite({ response: { status: 409, data: { detail: 'Cette proposition a été remplacée par DEV-1.' } } })).toBe(false)
  })
  it('timeout / 400 restent des erreurs', () => {
    expect(acceptationDejaFaite({ code: 'ECONNABORTED' })).toBe(false)
    expect(acceptationDejaFaite({ response: { status: 400, data: { detail: 'déjà accepté' } } })).toBe(false)
  })
})

// Revue de la liste : un délai dépassé affichait « La connexion a expiré » deux
// fois (la page ET la synthèse). La synthèse dit déjà son échec dans l'en-tête
// (« Réessayer ») : son appel ne lève AUCUN toast.
describe('getDevisSynthese', () => {
  it('ne lève aucun toast, a sa propre limite de 60 s et garde le signal', async () => {
    const signal = {}
    await ventesApi.getDevisSynthese({ signal })
    expect(api.get).toHaveBeenLastCalledWith(
      '/ventes/devis/synthese/', { suppressErrorToast: true, timeout: 60000, signal })
  })
})

// AMSG34 (C-AMSG-015) — l'adresse saisie part sous la clé que le serveur lit
// (`to_email`, facture_documents.py::envoyer_email) ; sans adresse, corps vide.
describe('envoyerEmailFacture', () => {
  it('envoyerEmailFacture poste to_email', async () => {
    await ventesApi.envoyerEmailFacture(7, 'x@example.invalid')
    expect(api.post).toHaveBeenLastCalledWith('/ventes/factures/7/envoyer-email/', { to_email: 'x@example.invalid' })
    await ventesApi.envoyerEmailFacture(7)
    expect(api.post).toHaveBeenLastCalledWith('/ventes/factures/7/envoyer-email/', {})
  })
})

// R5A-N1 / T4-X4-009 / R5A-N7 — la configuration réellement passée à axios (le code est EXÉCUTÉ, axios simulé).
describe('budgets et toasts des appels de révision, d’aperçu WhatsApp et d’émission', () => {
  it('ACAL1229 — R5A-N1 : reviserDevis attend jusqu’à 120 s (≥ 60 s : la révision recompose les lignes, le défaut de 20 s la coupait)', async () => {
    await ventesApi.reviserDevis(12, { motif: 'x' })
    const [url, corps, config] = api.post.mock.lastCall
    expect(url).toBe('/ventes/devis/12/reviser/')
    expect(corps).toEqual({ motif: 'x' })
    expect(config.timeout).toBe(120000)
  })
  it('T4-X4-009 : whatsappPreviewDevis ne lève pas le toast générique (son appelant dit lui-même le refus)', async () => {
    await ventesApi.whatsappPreviewDevis(12, { canal: 'wa' })
    expect(api.post).toHaveBeenLastCalledWith('/ventes/devis/12/whatsapp-preview/', { canal: 'wa' }, { suppressErrorToast: true })
  })
  it('R5A-N7 : emettreFacture transmet la configuration de son appelant à axios', async () => {
    await ventesApi.emettreFacture(5, { suppressErrorToast: true })
    expect(api.post).toHaveBeenLastCalledWith('/ventes/factures/5/emettre/', undefined, { suppressErrorToast: true })
  })
})

describe('ACAL1229 — le délai de la révision est celui du texte', () => {
  it('reviserDevis attend jusqu’à 120 s (au moins 120 000 ms, la révision recompose les lignes)', async () => {
    await ventesApi.reviserDevis(12, { motif: 'x' })
    const config = api.post.mock.lastCall[2]
    expect(config.timeout).toBeGreaterThanOrEqual(120000)
  })

  it('L92K-4 — dupliquerVariante attend autant que le serveur (120 s ; 37 à 98 s mesurés)', async () => {
    await ventesApi.dupliquerVariante(968, { variante_pct: 20, idempotency_key: 'k' })
    expect(api.post).toHaveBeenLastCalledWith('/ventes/devis/968/dupliquer-variante/',
      { variante_pct: 20, idempotency_key: 'k' }, { timeout: 120000 })
  })

  it('ACAL1439 — un refus de révision n’ouvre pas le toast global : `reviserEtOuvrir` le dit lui-même', async () => {
    for (const corps of [undefined, { sur_la_conception: true }]) {
      await ventesApi.reviserDevis(12, corps)
      expect(api.post.mock.lastCall[2].suppressErrorToast).toBe(true)
    }
  })
})

// R44-7 / ACAL1236 — un 502 passager pendant le sondage du PDF levait « Erreur serveur » (intercepteur global) en plus
// du sondage, qui réessaie seul et ne parle qu'au 5e échec : la lecture d'état est silencieuse.
describe('R44-7 — etatPdfDevis', () => {
  it('ne lève aucun toast global et garde sa limite de 15 s', async () => {
    await ventesApi.etatPdfDevis(47, 'abc')
    expect(api.get).toHaveBeenLastCalledWith(
      '/ventes/devis/47/etat-pdf/',
      expect.objectContaining({ suppressErrorToast: true, timeout: 15000, params: { demande: 'abc' } }),
    )
  })
})

// La lecture de l'aperçu de conception porte la constante `LECTURE_LENTE`, jamais un nombre en dur.
describe('ventesApi.apercuConception', () => {
  it('prend son délai de LECTURE_LENTE', () => {
    ventesApi.apercuConception({ lead: 1 })
    expect(api.post.mock.lastCall[2].timeout).toBe(123456)
  })
})
