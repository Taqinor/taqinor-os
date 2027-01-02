// QJR540 — les blocs livrés du modal DevisForm (supprimé) vivent dans
// l'Édition complète : le calepinage qui pilote le devis (CAL40), les pièces
// jointes du devis (ventes.devis), les compteurs de relations et le bandeau
// « En attente de signature client ». L'écran RÉEL est rendu ; identité/droits
// et clé `calepinage` viennent des exemples COMMITTÉS des contrats.
//
// Run : npx vitest run src/pages/ventes/DevisGeneratorEditBlocs.test.jsx
import { describe, it, expect, vi } from 'vitest'
import { screen, waitFor, renderHook, act } from '@testing-library/react'

import { exempleContrat } from '../../test/fixtures/contractSamples'

vi.mock('../../api/crmApi', async () => (await import('../../test/mocksApiDevis.js')).crmApiAvecLead())
vi.mock('../../api/stockApi', () => ({
  default: { getProduits: vi.fn(() => Promise.resolve({ data: [] })) },
}))
vi.mock('../../api/parametresApi', () => ({
  default: { getProfile: vi.fn(() => Promise.resolve({ data: {} })) },
}))
vi.mock('../../api/recordsApi', () => ({
  default: {
    getAttachments: vi.fn(() => Promise.resolve({ data: [] })),
    deleteAttachment: vi.fn(),
  },
}))
vi.mock('../../api/ventesApi', async () => (await import('../../test/mocksApiDevis.js')).ventesApiEdition())

import crmApi from '../../api/crmApi'
import stockApi from '../../api/stockApi'
import ventesApi from '../../api/ventesApi'
import recordsApi from '../../api/recordsApi'
import DevisGenerator from './DevisGenerator'
import { bancEdition, devisResidentielRouvert, renderGeneratorPage, makeStoreDirecteur, LEAD, PANNEAU, ONDULEUR } from './devisGenerator.testHelpers.jsx'


function devisRouvert(variante, calepinage = 'exemple', extra = {}) {
  return devisResidentielRouvert(variante, {
    id: 12,
    ...exempleContrat('calepinage', 'calepinage_du_devis', calepinage),
    factures_liees: [{ id: 3 }], bon_commande_etat: null, chantier: null,
    layout_stale: null, layout_nb_panneaux: null,
    ...extra,
  })
}

const { renderEdition } = bancEdition({ DevisGenerator, stockApi, crmApi, ventesApi })

describe('QJR540 — blocs repris de DevisForm dans l’Édition complète', () => {
  it('?edit=12 avec calepinage : bloc calepinage, pièces jointes ventes.devis 12, compteurs', async () => {
    ventesApi.getDevisById.mockResolvedValue(devisRouvert('exemple_envoye'))
    renderEdition(12)
    expect(await screen.findByTestId('cal-bloc-calepinage-devis')).toBeTruthy()
    await waitFor(() => expect(recordsApi.getAttachments).toHaveBeenCalledWith('ventes.devis', 12))
    expect(screen.getAllByText('Pièces jointes').length).toBeGreaterThan(0)
    expect(screen.getByText(/factures liées/)).toBeTruthy()
    expect(screen.getByTestId('devis-attente-signature').textContent)
      .toMatch(/En attente de signature client/)
  })

  // T4-X4-006 — le serveur renvoie TOUJOURS un objet (`{exists: false, …}`) :
  // le compteur lisait sa seule présence et affichait « 1 bon de commande » sur
  // chaque brouillon. Il compte `exists`.
  it('T4-X4-006 — « 1 bon de commande » seulement si un bon de commande existe', async () => {
    ventesApi.getDevisById.mockResolvedValue(devisRouvert('exemple_envoye', 'exemple', {
      bon_commande_etat: { exists: false, id: null, reference: null, mismatch: false } }))
    renderEdition(12)
    expect(await screen.findByText(/factures liées/)).toBeTruthy()
    expect(screen.queryByText(/bon de commande/)).toBeNull()
  })

  it('T4-X4-006 — un bon de commande existant se compte', async () => {
    ventesApi.getDevisById.mockResolvedValue(devisRouvert('exemple_envoye', 'exemple', {
      bon_commande_etat: { exists: true, id: 5, reference: 'BC-5', mismatch: false } }))
    renderEdition(12)
    expect(await screen.findByText('1 bon de commande')).toBeTruthy()
  })

  it('brouillon sans calepinage : aucun bloc calepinage vide, pas de bandeau de signature', async () => {
    ventesApi.getDevisById.mockResolvedValue(devisRouvert('exemple_brouillon', 'exemple_vide'))
    renderEdition(12)
    await waitFor(() => expect(recordsApi.getAttachments).toHaveBeenCalledWith('ventes.devis', 12))
    expect(screen.queryByTestId('cal-bloc-calepinage-devis')).toBeNull()
    expect(screen.queryByTestId('devis-attente-signature')).toBeNull()
  })
})

// ACAL1205/1206/1212 — « Auto-remplir » : le hook RÉEL (`useCompositionEcran`), son `setErrors` observé.
async function bancAutoFill() {
  const { useCompositionEcran } = await import('./generator/hooks/useCompositionEcran')
  const { SCENARIO_LES_DEUX } = await import('../../features/ventes/quote/scenarios.js')
  const etat = { erreurs: {} }
  const setErrors = (f) => { etat.erreurs = typeof f === 'function' ? f(etat.erreurs) : f }
  const composerDevis = vi.fn(() => Promise.resolve({ data: { lignes: [] } }))
  const etudeCiPreview = vi.fn(() => Promise.resolve({ data: {} }))
  ventesApi.composerDevis = composerDevis
  ventesApi.etudeCiPreview = etudeCiPreview
  const ctx = (surcharge = {}) => {
    const etudeHoraireDonnees = surcharge.etudeHoraireDonnees ?? null
    return {
      produits: [PANNEAU, ONDULEUR], setErrors, dispatchSizing: vi.fn(), panelW: '710', scenario: SCENARIO_LES_DEUX,
      modeInstallation: 'residentiel', recalcDimTick: 0, etudeHoraireDonnees, etudeHoraireChargement: false,
      marcheCi: false, apercuCi: {}, avecQuantitesFigees: (f) => f(), sizing: { nbPanneaux: '6', touche: {} },
      lines: [], kwp: 4.26, horsReseau: false, structureType: 'acier', selectedLead: null,
      setOnduleursIncomplets: vi.fn(), setAutoFillLoading: vi.fn(), setCompositionErreur: vi.fn(),
      recomposerLignes: vi.fn(), profilCi: null, ctxProfilCi: {},
      resolveKwcAvec: () => etudeHoraireDonnees?.dimensionnement?.recommandation_avec?.kwc ?? 4.26,
      ...surcharge,
    }
  }
  const monte = (initial) => renderHook((props) => useCompositionEcran(props), { initialProps: initial })
  return { etat, composerDevis, etudeCiPreview, ctx, monte }
}

describe('ACAL1206 — le refus faute de taille nomme les deux gestes possibles', () => {
  it('sans taille ⇒ rien composé ; message nommant la facture hiver/été (lien vers la fiche du lead) ET le nombre de panneaux', async () => {
    const { render } = await import('@testing-library/react')
    const { MemoryRouter } = await import('react-router-dom')
    const { createElement } = await import('react')
    const { etat, composerDevis, ctx, monte } = await bancAutoFill()
    const { result } = monte(ctx({ kwp: 0, selectedLead: { id: 7 } }))
    await act(async () => { await result.current.handleAutoFill() })
    expect(composerDevis).not.toHaveBeenCalled()
    const { container } = render(createElement(MemoryRouter, null, etat.erreurs.autofill))
    expect(container.textContent).toMatch(/Aucune taille : saisissez la facture hiver\/été du lead \(fiche du lead\) ou un nombre de panneaux/)
    expect(container.querySelector('a[href="/crm/leads/7"]')).not.toBeNull()
  })
})

describe('ACAL1212 — ?lead= : aucun Auto-remplir résidentiel avant l\'application du lead', () => {
  it('lead attendu mais pas encore appliqué ⇒ aucune composition, aucun message résidentiel ; lead appliqué ⇒ la branche normale reprend', async () => {
    const { etat, composerDevis, etudeCiPreview, ctx, monte } = await bancAutoFill()
    const { result, rerender } = monte(ctx({ kwp: 0, leadAttendu: '119' }))
    await act(async () => { await result.current.handleAutoFill() })
    expect(composerDevis).not.toHaveBeenCalled()
    expect(etudeCiPreview).not.toHaveBeenCalled()
    expect(String(etat.erreurs.autofill)).toMatch(/lead.*en cours de chargement/i)
    expect(String(etat.erreurs.autofill)).not.toMatch(/nombre de panneaux/)
    await act(async () => { rerender(ctx({ kwp: 0, leadAttendu: '119', selectedLead: { id: 119 } })) })
    await act(async () => { await result.current.handleAutoFill() })
    expect(String(etat.erreurs.autofill)).not.toMatch(/en cours de chargement/)
  })

  // ACAL1212 — fini quand, le lead industriel appliqué, Auto-remplir compose les lignes de l'aperçu C&I.
  it('ACAL1212 — lead industriel appliqué ⇒ Auto-remplir compose par etude-ci/preview (jamais le chemin résidentiel)', async () => {
    const { poserProfilCi, profilCiVide } = await import('../../features/ventes/quote/profilCi')
    const profilCi = poserProfilCi(poserProfilCi(profilCiVide(), 'saisieConso', 'annuel'), 'kwhAnnuel', '120000')
    const { etat, composerDevis, etudeCiPreview, ctx, monte } = await bancAutoFill()
    etudeCiPreview.mockResolvedValue({ data: { taille: { nb_panneaux: 40 },
      composition: { lignes: [{ designation: 'Panneau PV', quantite: 40, produit: 1, prix_connu: true }] } } })
    const recomposerLignes = vi.fn()
    const base = { kwp: 0, leadAttendu: '119', modeInstallation: 'industriel', marcheCi: true, profilCi,
      ctxProfilCi: { mode: 'industriel' }, recomposerLignes }
    const { result, rerender } = monte(ctx(base))
    await act(async () => { await result.current.handleAutoFill() })
    expect(etudeCiPreview).not.toHaveBeenCalled()
    expect(composerDevis).not.toHaveBeenCalled()
    await act(async () => { rerender(ctx({ ...base, selectedLead: { id: 119 } })) })
    await act(async () => { await result.current.handleAutoFill() })
    expect(etudeCiPreview).toHaveBeenCalledTimes(1)
    expect(composerDevis).not.toHaveBeenCalled()
    expect(recomposerLignes).toHaveBeenCalledTimes(1)
    expect(String(etat.erreurs.autofill ?? '')).not.toMatch(/nombre de panneaux/)
  })

  // Revue 4 — un lead `?lead=` introuvable (absent de la liste, relu en 404) ne bloque plus Auto-remplir derrière un faux
  // « Lead en cours de chargement » : la recherche terminée sans lead lève l'attente, l'écran dit « Lead introuvable ».
  it('lead introuvable ⇒ l\'attente cesse : Auto-remplir suit sa branche normale (refus faute de taille, nommé)', async () => {
    const { fireEvent } = await import('@testing-library/react')
    crmApi.getLead.mockRejectedValue({ response: { status: 404 } })
    renderGeneratorPage(DevisGenerator, {
      crmApi, stockApi, produits: [PANNEAU, ONDULEUR], store: makeStoreDirecteur(), leads: [LEAD],
      route: '/ventes/devis/nouveau?lead=999',
    })
    expect((await screen.findAllByText(/Lead introuvable \(n° 999\)/)).length).toBeGreaterThan(0)
    fireEvent.click(screen.getAllByTestId('btn-auto-remplir')[0])
    const erreur = await screen.findByTestId('autofill-erreur')
    expect(erreur.textContent).not.toMatch(/en cours de chargement/)
    expect(erreur.textContent).toMatch(/Aucune taille/)
  })
  // ACAL1212 — « tant que le lead n'est pas appliqué, le bouton est inactif » et il dit pourquoi.
  it('ACAL1212 — lead en cours de chargement ⇒ Auto-remplir inactif, avec le motif lisible', async () => {
    crmApi.getLead.mockReturnValue(new Promise(() => {}))
    renderGeneratorPage(DevisGenerator, {
      crmApi, stockApi, produits: [PANNEAU, ONDULEUR], store: makeStoreDirecteur(), leads: [LEAD],
      route: '/ventes/devis/nouveau?lead=999',
    })
    const bouton = (await screen.findAllByTestId('btn-auto-remplir'))[0]
    expect(bouton.disabled).toBe(true)
    expect(bouton.getAttribute('title') || bouton.textContent).toMatch(/lead.*en cours de chargement/i)
  })
  // ACAL1212 — le cas du constat : lead industriel (3x8) attendu, clic AVANT son application ⇒ aucune composition résidentielle.
  it('ACAL1212 — ?lead= industriel, clic avant l\'application du lead ⇒ aucune composition résidentielle', async () => {
    const { fireEvent } = await import('@testing-library/react')
    const leadIndustriel = { ...LEAD, id: 119, type_installation: 'industriel', regime_equipes: '3x8', conso_mensuelle_kwh: 10000 }
    let livrer
    crmApi.getLead.mockReturnValue(new Promise((r) => { livrer = () => r({ data: leadIndustriel }) }))
    ventesApi.composerDevis = vi.fn(() => Promise.resolve({ data: { lignes: [] } }))
    ventesApi.etudeCiPreview = vi.fn(() => Promise.resolve({ data: { taille: { nb_panneaux: 40 },
      composition: { lignes: [{ designation: 'Panneau PV', quantite: 40, produit: PANNEAU.id, prix_connu: true }] } } }))
    renderGeneratorPage(DevisGenerator, {
      crmApi, stockApi, produits: [PANNEAU, ONDULEUR], store: makeStoreDirecteur(), leads: [LEAD],
      route: '/ventes/devis/nouveau?lead=119',
    })
    const bouton = () => screen.getAllByTestId('btn-auto-remplir')[0]
    await waitFor(() => expect(bouton().disabled).toBe(true))
    fireEvent.click(bouton())
    await act(async () => {})
    expect(ventesApi.composerDevis).not.toHaveBeenCalled()
    expect(ventesApi.etudeCiPreview).not.toHaveBeenCalled()
    expect(screen.queryByText(/Entrez le nombre de panneaux/)).toBeNull()
    await act(async () => { livrer() })
    await waitFor(() => expect(screen.getByRole('radio', { name: /Industriel/ }).getAttribute('aria-checked')).toBe('true'))
    await waitFor(() => expect(bouton().disabled).toBe(false))
    // L'aperçu C&I de l'écran se rafraîchit seul (appel avec un signal d'annulation) ; la composition du clic n'en passe pas.
    const parClic = () => ventesApi.etudeCiPreview.mock.calls.filter((a) => a.length === 1)
    expect(parClic()).toHaveLength(0)
    await act(async () => { fireEvent.click(bouton()) })
    await waitFor(() => expect(parClic()).toHaveLength(1))
    expect(ventesApi.composerDevis).not.toHaveBeenCalled()
    expect(screen.queryByText(/Entrez le nombre de panneaux|Aucune taille|en cours de chargement/)).toBeNull()
  })
  it('clic pendant l\'attente puis recherche terminée sans lead ⇒ « en cours » est remplacé par « aucun lead appliqué »', async () => {
    const { etat, ctx, monte } = await bancAutoFill()
    const { result, rerender } = monte(ctx({ kwp: 0, leadAttendu: '999' }))
    await act(async () => { await result.current.handleAutoFill() })
    expect(String(etat.erreurs.autofill)).toMatch(/en cours de chargement/)
    await act(async () => { rerender(ctx({ kwp: 0, leadAttendu: null })) })
    await waitFor(() => expect(String(etat.erreurs.autofill)).toMatch(/Aucun lead appliqué/))
  })
})

describe('ACAL1211 — le refus « données insuffisantes » nomme le champ exact de la fiche et y mène', () => {
  it('409 {detail, field: facture_hiver} du dry-run ⇒ message du serveur + libellé exact du champ + lien vers la fiche du lead', async () => {
    const { render } = await import('@testing-library/react')
    const { MemoryRouter } = await import('react-router-dom')
    const { createElement } = await import('react')
    const { default: fieldLabels } = await import('../../features/crm/workspace/fieldLabels')
    const { composerDevis, ctx, monte } = await bancAutoFill()
    const detail = "Données insuffisantes pour dimensionner le devis : renseignez la facture d'électricité d'hiver (ou la taille souhaitée en kWc) du lead."
    composerDevis.mockRejectedValueOnce({ response: { status: 409, data: { detail, field: 'facture_hiver' } } })
    const setCompositionErreur = vi.fn()
    const { result } = monte(ctx({ setCompositionErreur, selectedLead: { id: 7 } }))
    await act(async () => { await result.current.handleAutoFill() })
    const dernier = setCompositionErreur.mock.calls.at(-1)[0]
    const { container } = render(createElement(MemoryRouter, null, dernier))
    expect(container.textContent).toContain(detail)
    expect(container.textContent).toContain(`« ${fieldLabels.facture_hiver.label} »`)
    expect(container.querySelector('a[href="/crm/leads/7"]')).not.toBeNull()
  })
  it('refus sans champ connu de la fiche ⇒ texte du serveur seul, inchangé', async () => {
    const { composerDevis, ctx, monte } = await bancAutoFill()
    composerDevis.mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Refus X.', field: 'dimensionnement' } } })
    const setCompositionErreur = vi.fn()
    const { result } = monte(ctx({ setCompositionErreur }))
    await act(async () => { await result.current.handleAutoFill() })
    expect(setCompositionErreur.mock.calls.at(-1)[0]).toBe('Refus X.')
  })
})

describe('ACAL1205 —Auto-remplir attend l\'étude horaire (taille « avec batterie »)', () => {
  it('clic pendant le chargement de l\'étude ⇒ rien composé + « en cours » ; après l\'étude ⇒ la composition porte la taille avec batterie', async () => {
    const { etat, composerDevis, ctx, monte } = await bancAutoFill()
    const { result, rerender } = monte(ctx({ etudeHoraireChargement: true }))
    await act(async () => { await result.current.handleAutoFill() })
    expect(composerDevis).not.toHaveBeenCalled()
    expect(etat.erreurs.autofill).toMatch(/Dimensionnement en cours/)
    await act(async () => {
      rerender(ctx({ etudeHoraireDonnees: { dimensionnement: {
        recommandation: { panneaux: 6, kwc: 4.26 }, recommandation_avec: { panneaux: 8, kwc: 5.68 } } } }))
    })
    await waitFor(() => expect(composerDevis).toHaveBeenCalledTimes(1))
    expect(composerDevis.mock.calls[0][0].dimensionnement_avec).toMatchObject({ nb_panneaux: 8, kwc: 5.68 })
  })

  // Trace T6 — lead AVEC factures : `LEAD_APPLIQUE` pose `attenteMoteur` (le moteur serveur n'a pas encore
  // rendu la taille), `nbPanneaux` est vide donc `kwp` vaut 0 : le premier clic ne doit JAMAIS dire « Aucune taille ».
  it('lead à factures, moteur encore attendu (kwp 0) ⇒ « en cours », jamais « Aucune taille » ; la taille arrivée, le même clic compose', async () => {
    const { etat, composerDevis, ctx, monte } = await bancAutoFill()
    const attente = { nbPanneaux: '', attenteMoteur: true, touche: {} }
    const { result, rerender } = monte(ctx({ kwp: 0, selectedLead: { id: 7, facture_hiver: '1200' }, sizing: attente }))
    await act(async () => { await result.current.handleAutoFill() })
    expect(composerDevis).not.toHaveBeenCalled()
    expect(etat.erreurs.autofill).toMatch(/Dimensionnement en cours/)
    expect(JSON.stringify(etat.erreurs.autofill)).not.toMatch(/Aucune taille/)
    await act(async () => {
      rerender(ctx({ kwp: 4.26, selectedLead: { id: 7, facture_hiver: '1200' }, sizing: { nbPanneaux: '6', attenteMoteur: false, touche: {} } }))
    })
    await waitFor(() => expect(composerDevis).toHaveBeenCalledTimes(1))
  })

  // Rejeu 22 — facture retapée : `PROFIL_SITE_APPLIQUE` relance le moteur mais l'ancienne taille (4 panneaux) reste à
  // l'écran ; le clic composait 4 puis le moteur en visait 5 (« recomposer ? »). Il attend la réponse et compose 5.
  it('facture retapée, ancienne taille encore à l\'écran ⇒ le clic attend le moteur et compose SA taille', async () => {
    const { composerDevis, ctx, monte } = await bancAutoFill()
    const lead = { id: 7, facture_hiver: '1000' }
    const { result, rerender } = monte(ctx({ kwp: 2.84, selectedLead: lead, sizing: { nbPanneaux: '4', attenteMoteur: true, touche: {} } }))
    await act(async () => { await result.current.handleAutoFill() })
    expect(composerDevis).not.toHaveBeenCalled()
    await act(async () => { rerender(ctx({ kwp: 3.55, selectedLead: lead, sizing: { nbPanneaux: '5', attenteMoteur: false, touche: {} } })) })
    await waitFor(() => expect(composerDevis).toHaveBeenCalledTimes(1))
    expect(composerDevis.mock.calls[0][0].kwc).toBe(3.55)
  })

  // Rejeu 23 — serveur lent puis en échec : le clic retenu finit par une phrase claire et « Réessayer », qui relance le
  // moteur, rouvre l'attente et rejoue le geste (avant : « en cours » s'effaçait, rien rempli, rien dit).
  it('moteur lent puis en échec ⇒ phrase claire + « Réessayer » qui rejoue vraiment le clic', async () => {
    const { render, fireEvent } = await import('@testing-library/react')
    const { APERCU_INDISPONIBLE } = await import('./generator/hooks/useConceptionEcran')
    const { etat, composerDevis, ctx, monte } = await bancAutoFill()
    const lead = { id: 7, facture_hiver: '1000' }
    const dispatchSizing = vi.fn()
    const reessayer = vi.fn()
    const base = { kwp: 0, selectedLead: lead, dispatchSizing }
    const { result, rerender } = monte(ctx({ ...base, sizing: { nbPanneaux: '', attenteMoteur: true, touche: {} } }))
    await act(async () => { await result.current.handleAutoFill() })
    expect(etat.erreurs.autofill).toMatch(/Dimensionnement en cours/)
    await act(async () => { rerender(ctx({ ...base, roi: { message: APERCU_INDISPONIBLE, reessayer },
      sizing: { nbPanneaux: '', attenteMoteur: false, motifMoteur: APERCU_INDISPONIBLE, touche: {} } })) })
    await waitFor(() => expect(JSON.stringify(etat.erreurs.autofill)).toMatch(/rien n’a été rempli/))
    const { getByRole } = render(etat.erreurs.autofill)
    fireEvent.click(getByRole('button', { name: 'Réessayer' }))
    expect(reessayer).toHaveBeenCalledTimes(1)
    expect(dispatchSizing).toHaveBeenCalledWith({ type: 'MOTEUR_RELANCE' })
    expect(etat.erreurs.autofill).toMatch(/Dimensionnement en cours/)
    await act(async () => { rerender(ctx({ ...base, sizing: { nbPanneaux: '', attenteMoteur: true, touche: {} } })) })
    await act(async () => { rerender(ctx({ ...base, kwp: 3.55, sizing: { nbPanneaux: '5', attenteMoteur: false, touche: {} } })) })
    await waitFor(() => expect(composerDevis).toHaveBeenCalledTimes(1))
    expect(composerDevis.mock.calls[0][0].kwc).toBe(3.55)
  })

  // Revue 4 — `chargement` repasse à vrai à CHAQUE changement des lignes (clé de l'aperçu = leur TTC) alors que
  // l'étude est déjà là : Auto-remplir, « Appliquer cette taille » et « Recalculer » (compteur de composition) composent.
  const etude = { dimensionnement: {
    recommandation: { panneaux: 6, kwc: 4.26 }, recommandation_avec: { panneaux: 8, kwc: 5.68 } } }
  it('étude présente + rechargement en cours ⇒ les trois gestes composent avec la taille avec batterie', async () => {
    const { composerDevis, ctx, monte } = await bancAutoFill()
    const { result, rerender } = monte(ctx({ etudeHoraireDonnees: etude, etudeHoraireChargement: true }))
    await act(async () => { await result.current.handleAutoFill() })
    expect(composerDevis).toHaveBeenCalledTimes(1)
    for (const tick of [1, 2]) {
      await act(async () => { rerender(ctx({ etudeHoraireDonnees: etude, etudeHoraireChargement: true, recalcDimTick: tick })) })
      await waitFor(() => expect(composerDevis).toHaveBeenCalledTimes(1 + tick))
    }
    for (const appel of composerDevis.mock.calls) {
      expect(appel[0].dimensionnement_avec).toMatchObject({ nb_panneaux: 8, kwc: 5.68 })
    }
  })
  // Rejeu 20 — UN clic suffit : le clic arrivé pendant le calcul attend, puis remplit (une requête), sans « réessayez ».
  it('un seul clic pendant le calcul ⇒ « en cours », puis les lignes se remplissent seules (une requête), jamais « réessayez »', async () => {
    const { etat, composerDevis, ctx, monte } = await bancAutoFill()
    const { result, rerender } = monte(ctx({ etudeHoraireChargement: true }))
    await act(async () => { await result.current.handleAutoFill() })
    expect(composerDevis).not.toHaveBeenCalled()
    expect(etat.erreurs.autofill).toMatch(/Dimensionnement en cours/)
    await act(async () => { rerender(ctx({ etudeHoraireDonnees: etude, etudeHoraireChargement: false })) })
    await waitFor(() => expect(composerDevis).toHaveBeenCalledTimes(1))
    expect(composerDevis.mock.calls[0][0].dimensionnement_avec).toMatchObject({ nb_panneaux: 8, kwc: 5.68 })
    expect(JSON.stringify(etat.erreurs.autofill)).not.toMatch(/réessayez/)
    await act(async () => { rerender(ctx({ etudeHoraireDonnees: etude, etudeHoraireChargement: false })) })
    expect(composerDevis).toHaveBeenCalledTimes(1)
  })
})


describe('ACAL1208 — le numéro du devis ouvert en édition est sa référence', () => {
  it('édition ⇒ « DEV-202611-0072 » ; création ⇒ « Généré automatiquement »', async () => {
    ventesApi.getDevisById.mockResolvedValue(devisRouvert('exemple_brouillon', 'exemple_vide', { reference: 'DEV-202611-0072' }))
    const { unmount } = renderEdition(12)
    await waitFor(() => expect(document.getElementById('gen-num').value).toBe('DEV-202611-0072'))
    unmount()
    renderGeneratorPage(DevisGenerator, { crmApi, stockApi, produits: [PANNEAU, ONDULEUR], store: makeStoreDirecteur() })
    await waitFor(() => expect(document.getElementById('gen-num')).not.toBeNull())
    expect(document.getElementById('gen-num').value).toBe('Généré automatiquement')
  })
})

describe('ACAL1209 — le distributeur du lead est repris tant que le commercial n\'a pas choisi', () => {
  const ouvrirDepuisLead = async (distributeur) => {
    crmApi.getLead.mockResolvedValue({ data: { ...LEAD, distributeur } })
    renderGeneratorPage(DevisGenerator, {
      crmApi, stockApi, produits: [PANNEAU, ONDULEUR], store: makeStoreDirecteur(), leads: [{ ...LEAD, distributeur }],
      route: `/ventes/devis/nouveau?lead=${LEAD.id}`,
    })
    await waitFor(() => expect(document.getElementById('gen-hiver')?.value).toBe('3000'))
  }
  const libelle = () => document.getElementById('gen-distributeur')?.textContent
  it('lead « lydec » ⇒ le choix Distributeur montre Lydec', async () => {
    await ouvrirDepuisLead('lydec')
    await waitFor(() => expect(libelle()).toMatch(/Lydec/))
  })
  it('valeur SRM inconnue du sélecteur ⇒ ONEE inchangé', async () => {
    await ouvrirDepuisLead('srm_beni_mellal')
    expect(libelle()).toMatch(/ONEE/)
  })
  it('ACAL1209 — lead « lydec » : le devis enregistré porte distributeur « lydec »', async () => {
    const { fireEvent } = await import('@testing-library/react')
    const { exempleContrat: exemple } = await import('../../test/fixtures/contractSamples')
    ventesApi.composerDevis = vi.fn(() => Promise.resolve({ data: exemple('ventes', 'devis_composition', 'exemple') }))
    ventesApi.patchEtudeParams = vi.fn(() => Promise.resolve({ data: {} }))
    ventesApi.postEtudeHorairePreview = vi.fn(() => Promise.resolve({ data: {} }))
    ventesApi.createDevisAtomic.mockResolvedValue({ data: { id: 900, reference: 'DEV-202610-0900', statut: 'brouillon' } })
    await ouvrirDepuisLead('lydec')
    await waitFor(() => expect(libelle()).toMatch(/Lydec/))
    await act(async () => {
      fireEvent.change(screen.getByLabelText(/Nombre de panneaux/), { target: { value: '8' } })
    })
    // Tant que l'étude « avec batterie » charge, le geste répond « en cours » : on reclique jusqu'à la composition.
    await waitFor(async () => {
      await act(async () => { fireEvent.click(screen.getByTestId('btn-auto-remplir')) })
      expect(ventesApi.composerDevis).toHaveBeenCalled()
    }, { timeout: 5000 })
    await act(async () => {
      fireEvent.click((await screen.findAllByRole('button', { name: /Créer le devis/ })).at(-1))
    })
    await waitFor(() => expect(ventesApi.createDevisAtomic).toHaveBeenCalled(), { timeout: 5000 })
    await waitFor(() => expect(ventesApi.patchEtudeParams).toHaveBeenCalled(), { timeout: 5000 })
    // Les entrées réelles de l'écran partent par l'écriture d'étude qui suit la création (`entreesDeEtat`).
    const [idDevis, etude] = ventesApi.patchEtudeParams.mock.calls.at(-1)
    expect(idDevis).toBe(900)
    expect(etude.distributeur).toBe('lydec')
  })
  // Revue 4 — le lead RÉ-appliqué (sélecteur) n'écrase jamais un distributeur choisi à la main ; avant ce choix, il le pose.
  it('choix manuel ⇒ un lead ré-appliqué ne change pas le distributeur', async () => {
    const { useLeadClientEcran } = await import('./generator/hooks/useLeadClientEcran')
    const setDistributeur = vi.fn()
    const leads = [{ ...LEAD, id: 1, distributeur: 'lydec' }, { ...LEAD, id: 2, distributeur: 'redal' }]
    const ctx = (distributeurChoisi) => ({
      leads, structuresCatalogue: [], setSaving: vi.fn(), setErrors: vi.fn(), dispatchSizing: vi.fn(), finish: vi.fn(),
      leadId: '', setLeadId: vi.fn(), clientId: '', setClientId: vi.fn(), setFHiver: vi.fn(), setFEte: vi.fn(),
      setMonthly: vi.fn(), setConsoMensuelle: vi.fn(), setHorsReseau: vi.fn(), horsReseauTouched: false,
      setPompeCv: vi.fn(), setPompeHmt: vi.fn(), setPompeDebit: vi.fn(), appliquerEntreesPompage: vi.fn(),
      facturesProtegeesRef: { current: false }, reinitialiserFactures: vi.fn(), setAvisFactures: vi.fn(),
      consoMensuelle: '', baremeSociete: null, distributeurChoisi, setDistributeur,
    })
    // Le crochet lit l'adresse (`useSearchParams`) : il lui faut un routeur.
    const { MemoryRouter } = await import('react-router-dom')
    const { result, rerender } = renderHook((p) => useLeadClientEcran(p), { initialProps: ctx(false), wrapper: MemoryRouter })
    act(() => { result.current.applyLead('1') })
    expect(setDistributeur).toHaveBeenLastCalledWith('lydec')
    setDistributeur.mockClear()
    rerender(ctx(true))
    act(() => { result.current.applyLead('2') })
    expect(setDistributeur).not.toHaveBeenCalled()
  })
})

// Lot 53 — option « avec batterie » seule : Auto-remplir compose LE NOMBRE de panneaux du moteur à SON watt, jamais un kWc
// redivisé par le watt de l'écran (8,25 kWc ÷ 710 W = 12 panneaux contre 15 sur la carte du lead).
describe('Lot 53 — Auto-remplir, scénario avec batterie : le compte du moteur, un seul chiffre', () => {
  it('reco avec 15 × 550 W, écran à 710 W ⇒ nb_panneaux 15 et panel_watt 550 envoyés, aucun kWc ; aucun faux « au lieu de »', async () => {
    const { SCENARIO_AVEC } = await import('../../features/ventes/quote/scenarios.js')
    const { etat, composerDevis, ctx, monte } = await bancAutoFill()
    composerDevis.mockResolvedValueOnce({ data: { panel_watt: 550, kwc_reel: 8.25,
      lignes: [{ produit: '', designation: 'Panneau 550W', quantite: 15, prix_unitaire_ht: '1.00' }] } })
    const etudeHoraireDonnees = { dimensionnement: {
      recommandation: { panneaux: 11, kwc: 6.05, panel_watt: 550 },
      recommandation_avec: { panneaux: 15, kwc: 8.25, panel_watt: 550, batterie_kwh: 10 } } }
    const { result } = monte(ctx({ scenario: SCENARIO_AVEC, kwp: 6.05, etudeHoraireDonnees }))
    await act(async () => { await result.current.handleAutoFill() })
    expect(composerDevis).toHaveBeenCalledTimes(1)
    const corps = composerDevis.mock.calls[0][0]
    expect(corps.nb_panneaux).toBe(15)
    expect(corps.panel_watt).toBe(550)
    expect(corps.kwc).toBeUndefined()
    expect(String(etat.erreurs.autofillKwc ?? '')).not.toMatch(/au lieu de/)
  })
})

// Même pose, même longueur, même total : le serveur lit la longueur de câble du calepinage lié sur le devis modifié.
describe('Auto-remplir — le devis modifié part avec la demande de composition', () => {
  it('brouillon ouvert (id de l’adresse, un texte) ⇒ devis envoyé en nombre ; devis neuf ⇒ aucune clé devis', async () => {
    const { composerDevis, ctx, monte } = await bancAutoFill()
    const { result, rerender } = monte(ctx({ editId: '12', selectedLead: { id: 7 } }))
    await act(async () => { await result.current.handleAutoFill() })
    expect(composerDevis.mock.calls[0][0]).toMatchObject({ lead: 7, devis: 12 })
    await act(async () => { rerender(ctx({ editId: null, selectedLead: { id: 7 } })) })
    await act(async () => { await result.current.handleAutoFill() })
    expect(composerDevis.mock.calls[1][0]).not.toHaveProperty('devis')
  })
})
