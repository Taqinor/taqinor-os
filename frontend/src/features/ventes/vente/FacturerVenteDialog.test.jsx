// VNT45 (Groupe VNT, D-VNT-3) — « Facturer la vente » : acompte (MAD ou %),
// totalité, solde, « déjà payé », aperçu lu du serveur. PACT11 : toutes les
// charges utiles viennent du contrat committé `ventes/devis_facturer.json`
// (jamais un mock écrit à la main) ; l'état « vente neuve » en est dérivé.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { documentContrat } from '../../../test/fixtures/contractSamples.js'
import { apercuNeuf } from '../../../test/fixtures/apercuVenteNeuve.js'

const CONTRAT = documentContrat('ventes', 'devis_facturer')

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  }
  if (typeof Element.prototype.hasPointerCapture !== 'function') {
    Element.prototype.hasPointerCapture = () => false
    Element.prototype.releasePointerCapture = () => {}
    Element.prototype.scrollIntoView = () => {}
  }
})

vi.mock('../../../api/ventesApi', () => ({
  default: {
    apercuFacturerVente: vi.fn(),
    facturerVente: vi.fn(),
    emettreFacture: vi.fn(),
    genererPdfFacture: vi.fn(),
    telechargerPdfFacture: vi.fn(),
    confirmerAvoirRevision: vi.fn(),
  },
}))
vi.mock('../../../ui/Toaster', async (importOriginal) => ({
  ...(await importOriginal()),
  toast: { success: vi.fn(), error: vi.fn() },
}))

import ventesApi from '../../../api/ventesApi'
import { toast } from '../../../ui/Toaster'
import FacturerVenteDialog from './FacturerVenteDialog'

const DEVIS = { id: 7, reference: 'DEV-2026-10-0003', client_nom: 'Mme Alaoui', total_ttc: '49000.00' }
const clone = (o) => JSON.parse(JSON.stringify(o))

function monter(props = {}) {
  return render(<FacturerVenteDialog devis={DEVIS} onOpenChange={() => {}} {...props} />)
}

// ACAL345 : pas de copie du helper matchMedia des tests crm — stub global minimal.
const mockMatchMedia = (mobile) => vi.stubGlobal('matchMedia', (media) => ({
  matches: mobile, media, onchange: null, dispatchEvent: () => false,
  addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
}))

beforeEach(() => {
  mockMatchMedia(false)
  ventesApi.apercuFacturerVente.mockResolvedValue({ data: apercuNeuf() })
  ventesApi.facturerVente.mockResolvedValue({ data: CONTRAT.exemple })
  ventesApi.emettreFacture.mockResolvedValue({ data: {} })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

const attendreApercu = async () => { await screen.findByTestId('facturer-resume') }
const typer = async (user, label, v) => {
  const champ = screen.getByLabelText(label)
  await user.clear(champ)
  await user.type(champ, v)
}
const erreurPost = (data, status = 409) =>
  ventesApi.facturerVente.mockRejectedValue({ response: { status, data } })

describe('FacturerVenteDialog (VNT45)', () => {
  it("lit l'aperçu du GET : prix convenu, reste à facturer, acompte proposé", async () => {
    monter()
    await attendreApercu()
    expect(ventesApi.apercuFacturerVente).toHaveBeenCalledWith(7)
    const resume = screen.getByTestId('facturer-resume').textContent.replace(/\s/g, '')
    expect(resume).toMatch(/49.?000/)
    const propose = screen.getByTestId('facturer-acompte-propose').textContent.replace(/\s/g, '')
    expect(propose).toMatch(/14.?700/)
  })

  it('acompte 15000 + déjà payé ⇒ corps exact du contrat', async () => {
    const user = userEvent.setup()
    const onDone = vi.fn()
    monter({ onDone })
    await attendreApercu()
    await typer(user, 'Montant (MAD)', '15000')
    await user.click(screen.getByRole('switch', { name: 'Déjà payé' }))
    await user.click(screen.getByRole('button', { name: 'Créer la facture' }))
    await waitFor(() => expect(ventesApi.facturerVente).toHaveBeenCalled())
    const [id, body] = ventesApi.facturerVente.mock.calls[0]
    expect(id).toBe(7)
    const aujourdhui = body.paiements[0].date_paiement
    expect(aujourdhui).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(body).toEqual({
      nature: 'acompte',
      montant_ttc: '15000',
      cle_attendue: 'acompte',
      emettre: true,
      paiements: [{ montant: '15000', date_paiement: aujourdhui, mode_paiement: 'virement', reference: '' }],
    })
    // Les clés du corps sont toutes connues du contrat.
    for (const k of Object.keys(body)) expect(Object.keys(CONTRAT.requete)).toContain(k)
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(CONTRAT.exemple))
  })

  it('un pourcentage remplace le montant (XOR)', async () => {
    const user = userEvent.setup()
    monter()
    await attendreApercu()
    await typer(user, 'Montant (MAD)', '15000')
    await typer(user, 'Pourcentage (%)', '30')
    expect(screen.getByLabelText('Montant (MAD)').value).toBe('')
    await user.click(screen.getByRole('button', { name: 'Créer la facture' }))
    await waitFor(() => expect(ventesApi.facturerVente).toHaveBeenCalled())
    const body = ventesApi.facturerVente.mock.calls[0][1]
    expect(body.pourcentage).toBe('30')
    expect('montant_ttc' in body).toBe(false)
    expect(body.paiements).toBeUndefined()
  })

  it('33 % de 1 234,50 ⇒ 407,39', async () => {
    // AERR19 (C-AERR-017) — arrondi au centime moitié vers le haut, comme le
    // serveur (_montant_demande). Mutant : remettre `.toFixed(2)` seul ⇒ 407.38.
    const a = apercuNeuf()
    a.vente = { ...a.vente, prix_convenu_ttc: '1234.50', reste_a_facturer_ttc: '1234.50' }
    ventesApi.apercuFacturerVente.mockResolvedValue({ data: a })
    const user = userEvent.setup()
    monter()
    await attendreApercu()
    await typer(user, 'Pourcentage (%)', '33')
    await user.click(screen.getByRole('switch', { name: 'Déjà payé' }))
    expect(screen.getByPlaceholderText('407.39')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Créer la facture' }))
    await waitFor(() => expect(ventesApi.facturerVente).toHaveBeenCalled())
    expect(ventesApi.facturerVente.mock.calls[0][1].paiements[0].montant).toBe('407.39')
  })

  it('onglet Totalité ⇒ nature complete, sans montant', async () => {
    const user = userEvent.setup()
    monter()
    await attendreApercu()
    await user.click(screen.getByRole('tab', { name: 'Totalité' }))
    await user.click(screen.getByRole('button', { name: 'Créer la facture' }))
    await waitFor(() => expect(ventesApi.facturerVente).toHaveBeenCalled())
    expect(ventesApi.facturerVente.mock.calls[0][1]).toEqual({ nature: 'complete', emettre: true })
  })

  it('onglet Solde ouvert seulement quand le solde est la prochaine tranche', async () => {
    const a = apercuNeuf()
    a.plan = a.plan.map((t) => (t.cle === 'solde' ? t : { ...t, statut: 'emise' }))
    a.prochaine = { cle: 'solde', libelle: 'Solde', montant_ttc: '14400.00', nature: 'solde' }
    ventesApi.apercuFacturerVente.mockResolvedValue({ data: a })
    const user = userEvent.setup()
    monter()
    await attendreApercu()
    expect(screen.getByRole('tab', { name: 'Solde' }).disabled).toBe(false)
    expect(screen.getByRole('tab', { name: 'Acompte' }).disabled).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Créer la facture' }))
    await waitFor(() => expect(ventesApi.facturerVente).toHaveBeenCalled())
    expect(ventesApi.facturerVente.mock.calls[0][1]).toEqual({
      nature: 'solde', cle_attendue: 'solde', emettre: true,
    })
  })

  it('acompte automatique encore en brouillon ⇒ onglet Acompte actif, « Créer » poste nature acompte', async () => {
    const a = apercuNeuf()
    a.plan = [
      { cle: 'acompte', libelle: 'Acompte', statut: 'brouillon', montant_ttc: '14700.00', nature: 'acompte' },
      { cle: 'materiel', libelle: 'Livraison du matériel', statut: 'a_faire', montant_ttc: '29400.00', nature: 'intermediaire' },
      { cle: 'solde', libelle: 'Solde', statut: 'a_faire', montant_ttc: '4900.00', nature: 'solde' },
    ]
    a.prochaine = { cle: 'materiel', libelle: 'Livraison du matériel', montant_ttc: '29400.00', nature: 'intermediaire' }
    ventesApi.apercuFacturerVente.mockResolvedValue({ data: a })
    const user = userEvent.setup()
    monter()
    await attendreApercu()
    expect(screen.getByRole('tab', { name: 'Acompte' }).getAttribute('aria-selected')).toBe('true')
    await user.click(screen.getByRole('button', { name: 'Créer la facture' }))
    await waitFor(() => expect(ventesApi.facturerVente).toHaveBeenCalled())
    expect(ventesApi.facturerVente.mock.calls[0][1].nature).toBe('acompte')
  })

  // Client 9, D3 — « Prochaine tranche : Livraison » était proposée malgré l'acompte en brouillon, puis 409.
  it("acompte en brouillon : la livraison n'est pas proposée, la raison est dite, puis le brouillon émis l'ouvre", async () => {
    const a = apercuNeuf()
    a.plan[0].statut = 'brouillon'
    a.prochaine = { cle: 'materiel', libelle: 'Livraison du matériel', montant_ttc: '19600.00', nature: 'intermediaire' }
    a.brouillon_a_emettre = { cle: 'acompte', libelle: 'Acompte', nature: 'acompte', facture: { id: 121, reference: 'BROUILLON-121' } }
    const emis = clone(a)
    emis.plan[0].statut = 'emise'
    emis.brouillon_a_emettre = null
    ventesApi.apercuFacturerVente.mockReset()
    ventesApi.apercuFacturerVente.mockResolvedValueOnce({ data: a }).mockResolvedValue({ data: emis })
    const user = userEvent.setup()
    monter()
    await attendreApercu()
    expect(screen.queryByTestId('facturer-prochaine')).toBeNull()
    expect(screen.getByTestId('facturer-attente').textContent)
      .toContain('« Livraison du matériel » attend : la tranche « Acompte » est encore en brouillon (BROUILLON-121).')
    expect(screen.getByRole('tab', { name: 'Livraison du matériel' }).disabled).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Émettre le brouillon' }))
    await waitFor(() => expect(ventesApi.emettreFacture).toHaveBeenCalledWith(121))
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Livraison du matériel' }).disabled).toBe(false))
    expect(screen.queryByTestId('facturer-attente')).toBeNull()
    expect(screen.getByTestId('facturer-prochaine').textContent).toContain('Livraison du matériel')
    expect(ventesApi.facturerVente).not.toHaveBeenCalled()
  })

  it('livraison en brouillon : le solde attend, « Créer » est éteint et rien ne part (contrat)', async () => {
    ventesApi.apercuFacturerVente.mockResolvedValue({ data: clone(CONTRAT.apercu_get.reponse_200) })
    const user = userEvent.setup()
    monter()
    await attendreApercu()
    expect(screen.getByTestId('facturer-attente').textContent)
      .toContain('« Solde » attend : la tranche « Livraison du matériel » est encore en brouillon (BROUILLON-117).')
    expect(screen.getByRole('tab', { name: 'Solde' }).disabled).toBe(true)
    const creer = screen.getByRole('button', { name: 'Créer la facture' })
    expect(creer.disabled).toBe(true)
    await user.click(creer)
    expect(ventesApi.facturerVente).not.toHaveBeenCalled()
  })

  it('acompte émis : la tranche annoncée se facture ici, « Totalité » se ferme', async () => {
    const a = clone(CONTRAT.apercu_get.reponse_200)
    a.plan[1].statut = 'a_faire'
    a.prochaine = { cle: 'materiel', libelle: 'Livraison du matériel', montant_ttc: '19600.00', nature: 'intermediaire' }
    a.brouillon_a_emettre = null
    a.vente.brouillons_ttc = '0.00'
    ventesApi.apercuFacturerVente.mockResolvedValue({ data: a })
    const user = userEvent.setup()
    monter()
    await attendreApercu()
    expect(screen.getByRole('tab', { name: 'Livraison du matériel' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Totalité' }).disabled).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Créer la facture' }))
    await waitFor(() => expect(ventesApi.facturerVente).toHaveBeenCalled())
    expect(ventesApi.facturerVente.mock.calls[0][1]).toEqual({
      nature: 'intermediaire', cle_attendue: 'materiel', emettre: true,
    })
  })

  it("Solde fermé tant que la prochaine tranche n'est pas le solde", async () => {
    monter()
    await attendreApercu()
    expect(screen.getByRole('tab', { name: 'Solde' }).disabled).toBe(true)
  })

  it('montant_depasse_reste : sous le champ Montant + bandeau qui le nomme', async () => {
    erreurPost(CONTRAT.erreurs_409.montant_depasse_reste, 409)
    const user = userEvent.setup()
    monter()
    await attendreApercu()
    await typer(user, 'Montant (MAD)', '99000')
    await user.click(screen.getByRole('button', { name: 'Créer la facture' }))
    const champ = screen.getByLabelText('Montant (MAD)')
    const sous = await screen.findByText(CONTRAT.erreurs_409.montant_depasse_reste.detail)
    expect(sous.closest('p').id).toBe(champ.getAttribute('aria-describedby'))
    expect(screen.getByTestId('facturer-bandeau').textContent).toBe('Corrigez : Montant')
  })

  it('erreur DRF dans une ligne de paiement : sous la date du paiement', async () => {
    ventesApi.facturerVente.mockRejectedValue({
      response: { status: 400, data: { paiements: [{ date_paiement: ['La date ne peut pas être dans le futur.'] }] } },
    })
    const user = userEvent.setup()
    monter()
    await attendreApercu()
    await typer(user, 'Montant (MAD)', '15000')
    await user.click(screen.getByRole('switch', { name: 'Déjà payé' }))
    await user.click(screen.getByRole('button', { name: 'Créer la facture' }))
    const msg = await screen.findByText('La date ne peut pas être dans le futur.')
    expect(msg.closest('p').id).toBe(screen.getByLabelText('Date du paiement').getAttribute('aria-describedby'))
    expect(screen.getByTestId('facturer-bandeau').textContent).toBe('Corrigez : Paiement 1 — date')
  })

  it('tranche_en_brouillon : bandeau + « Émettre le brouillon » puis rechargement', async () => {
    erreurPost(CONTRAT.erreurs_409.tranche_en_brouillon)
    const user = userEvent.setup()
    monter()
    await attendreApercu()
    await user.click(screen.getByRole('button', { name: 'Créer la facture' }))
    const bandeau = await screen.findByTestId('facturer-bandeau')
    expect(bandeau.getAttribute('role')).toBe('alert')
    expect(bandeau.textContent).toContain(CONTRAT.erreurs_409.tranche_en_brouillon.detail)
    await user.click(screen.getByRole('button', { name: 'Émettre le brouillon' }))
    await waitFor(() => expect(ventesApi.emettreFacture).toHaveBeenCalledWith(117))
    await waitFor(() => expect(ventesApi.apercuFacturerVente).toHaveBeenCalledTimes(2))
  })

  // Sortie de lot 5, D5 — Admin Ventes : « Émettre tout de suite » était coché d'office, « Créer » répondait 403.
  const monterAvec = (permissions) => {
    const auth = { user: { portee: 'interne' }, role: 'responsable', role_nom: 'Admin Ventes', permissions }
    return render(
      <Provider store={configureStore({ reducer: { auth: (s = auth) => s } })}>
        <FacturerVenteDialog devis={DEVIS} onOpenChange={() => {}} />
      </Provider>)
  }

  it("sans le droit d'encaissement : options éteintes, raison dite, le brouillon se crée", async () => {
    const user = userEvent.setup()
    monterAvec(['ventes_voir', 'ventes_creer'])
    await attendreApercu()
    for (const name of ['Émettre tout de suite', 'Déjà payé']) {
      const option = screen.getByRole('switch', { name })
      expect(option.getAttribute('aria-checked')).toBe('false')
      expect(option.disabled).toBe(true)
      expect(document.getElementById(option.getAttribute('aria-describedby')).textContent)
        .toContain("droit d'encaissement")
    }
    await user.click(screen.getByRole('button', { name: 'Créer la facture' }))
    await waitFor(() => expect(ventesApi.facturerVente).toHaveBeenCalled())
    const corps = ventesApi.facturerVente.mock.calls[0][1]
    expect(corps.emettre).toBe(false)
    expect(corps).not.toHaveProperty('paiements')
  })

  it("avec le droit d'encaissement : émission cochée d'office, aucune raison affichée", async () => {
    monterAvec(['ventes_voir', 'encaisser'])
    await attendreApercu()
    const option = screen.getByRole('switch', { name: 'Émettre tout de suite' })
    expect(option.getAttribute('aria-checked')).toBe('true')
    expect(option.disabled).toBe(false)
    expect(screen.queryByText(/droit d'encaissement/)).toBeNull()
  })

  it('brouillons_a_remplacer : confirmation listant les brouillons puis remplacer_brouillons', async () => {
    erreurPost(CONTRAT.erreurs_409.brouillons_a_remplacer)
    const user = userEvent.setup()
    monter()
    await attendreApercu()
    await user.click(screen.getByRole('tab', { name: 'Totalité' }))
    await user.click(screen.getByRole('button', { name: 'Créer la facture' }))
    const zone = await screen.findByTestId('facturer-remplacer')
    expect(within(zone).getByText(/BROUILLON-117/)).toBeTruthy()
    ventesApi.facturerVente.mockResolvedValue({ data: CONTRAT.exemple })
    await user.click(within(zone).getByRole('button', { name: 'Remplacer les brouillons et facturer' }))
    await waitFor(() => expect(ventesApi.facturerVente).toHaveBeenCalledTimes(2))
    expect(ventesApi.facturerVente.mock.calls[1][1]).toMatchObject({
      nature: 'complete', remplacer_brouillons: true,
    })
  })

  it('« Totalité » annonce ce qui sera créé, brouillon remplacé compris, jamais le reste hors brouillon', async () => {
    const apercu = apercuNeuf()
    Object.assign(apercu.vente, { brouillons_ttc: '14700.00', reste_a_facturer_ttc: '34300.00' })
    ventesApi.apercuFacturerVente.mockResolvedValue({ data: apercu })
    const user = userEvent.setup()
    monter()
    await attendreApercu()
    await user.click(screen.getByRole('tab', { name: 'Totalité' }))
    const phrase = screen.getByTestId('facturer-totalite').textContent.replace(/\s/g, '')
    expect(phrase).toMatch(/Facturedetoutelavente:49.?000/)
    expect(phrase).toMatch(/Lebrouillonencours\(14.?700,00MAD\)seraremplacé/)
    expect(phrase).not.toMatch(/34.?300/)
    await user.click(screen.getByRole('switch', { name: 'Déjà payé' }))
    await user.click(screen.getByRole('button', { name: 'Créer la facture' }))
    expect(ventesApi.facturerVente.mock.calls[0][1].paiements[0].montant).toBe('49000.00')
  })

  it('au téléphone, les onglets passent à la ligne au lieu de sortir de la boîte', async () => {
    mockMatchMedia(true)
    monter()
    await attendreApercu()
    expect(screen.getByRole('tablist').className).toContain('flex-wrap')
    expect(screen.getByTestId('facturer-vente-form').className).toContain('grid-cols-[minmax(0,1fr)]')
  })

  it.each([
    ['ligne_sans_produit', 409, 'erreurs_409'],
    ['deja_facture', 409, 'erreurs_409'],
    ['credit_hold', 403, 'erreurs_403'],
    ['sale_warning', 403, 'erreurs_403'],
  ])('%s : bandeau role=alert avec le message du serveur', async (code, status, groupe) => {
    erreurPost(CONTRAT[groupe][code], status)
    const user = userEvent.setup()
    monter()
    await attendreApercu()
    await user.click(screen.getByRole('button', { name: 'Créer la facture' }))
    const bandeau = await screen.findByTestId('facturer-bandeau')
    expect(bandeau.getAttribute('role')).toBe('alert')
    expect(bandeau.textContent).toContain(CONTRAT[groupe][code].detail)
  })

  it('facture émise : toast avec « Ouvrir le PDF » ; brouillon : aucune action PDF', async () => {
    const user = userEvent.setup()
    monter()
    await attendreApercu()
    await user.click(screen.getByRole('button', { name: 'Créer la facture' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1))
    expect(toast.success.mock.calls[0][1].action.label).toBe('Ouvrir le PDF')
    cleanup()
    vi.clearAllMocks()
    ventesApi.apercuFacturerVente.mockResolvedValue({ data: apercuNeuf() })
    ventesApi.facturerVente.mockResolvedValue({
      data: { ...CONTRAT.exemple, facture: { ...CONTRAT.exemple.facture, statut: 'brouillon' } },
    })
    monter()
    await attendreApercu()
    await user.click(screen.getByRole('switch', { name: 'Émettre tout de suite' }))
    await user.click(screen.getByRole('button', { name: 'Créer la facture' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1))
    expect(toast.success.mock.calls[0][1]?.action).toBeUndefined()
    expect(ventesApi.facturerVente.mock.calls[0][1].emettre).toBe(false)
  })

  it('sur mobile (375 px) le dialogue est un tiroir bas', async () => {
    mockMatchMedia(true)
    monter()
    await attendreApercu()
    const contenu = document.querySelector('[role="dialog"]')
    expect(contenu.className).toContain('bottom-0')
    expect(contenu.className).not.toContain('-translate-y-1/2')
  })
})

// VNT81 — le panneau de vente au téléphone : « Facturer l'acompte » ouvre ce
// dialogue en tiroir bas ; une facture n'expose que 2 boutons (≥ 44 px), le
// reste sous « Autres actions ». Vente lue de l'exemple committé vente_etat.json.
describe('VNT81 — panneau de vente au téléphone (matchMedia)', () => {
  const panneau = async (variante, retouche = (v) => v) => {
    const { exempleContrat } = await import('../../../test/fixtures/contractSamples.js')
    const { default: PanneauVente } = await import('./PanneauVente')
    const vente = retouche(exempleContrat('ventes', 'vente_etat', variante).vente)
    return render(<PanneauVente devis={{ ...DEVIS, vente }} onRafraichir={() => {}} />)
  }

  it('« Facturer l’acompte » ouvre le dialogue en tiroir bas ; cible tactile ≥ 44 px', async () => {
    mockMatchMedia(true)
    const user = userEvent.setup()
    await panneau('exemple')
    const bouton = screen.getByRole('button', { name: /Facturer l.acompte/ })
    expect(bouton.className).toContain('max-md:min-h-11')
    await user.click(bouton)
    await attendreApercu()
    expect(document.querySelector('[role="dialog"]').className).toContain('bottom-0')
  })

  it('une facture aux 5 gestes : 2 boutons visibles, le reste sous « Autres actions »', async () => {
    mockMatchMedia(true)
    const tousOuverts = (v) => ({
      ...v,
      factures: v.factures.map((f) => ({
        ...f, peut: { ...f.peut, emettre: true, encaisser: true, envoyer: true, annuler: true },
      })),
    })
    await panneau('exemple_acompte_paye_solde_a_faire', tousOuverts)
    const ligne = screen.getByTestId('facture-vente-118')
    const boutons = within(ligne).getAllByRole('button')
      .filter((b) => !/Reçu|Autres actions/.test(b.getAttribute('aria-label') || ''))
    expect(boutons).toHaveLength(2)
    expect(within(ligne).getByRole('button', { name: /Autres actions — FAC-202610-0007/ })).toBeInTheDocument()
  })

  it('au bureau, tous les gestes restent visibles (aucun menu)', async () => {
    await panneau('exemple_acompte_paye_solde_a_faire')
    const ligne = screen.getByTestId('facture-vente-118')
    expect(within(ligne).queryByRole('button', { name: /Autres actions/ })).toBeNull()
    expect(within(ligne).getByRole('button', { name: 'PDF' })).toBeInTheDocument()
    expect(within(ligne).getByRole('button', { name: 'WhatsApp' })).toBeInTheDocument()
  })
})

// ATOT60 — « Confirmer l'avoir » : ouvert par `vente.peut.confirmer_avoir_revision`
// SEUL (variante committée `exemple_avoir_a_confirmer`, ATOT59) ; le clic poste
// `confirmer-avoir-revision` (ATOT62) puis relit ; un 409 affiche son `detail`.
describe('ATOT60 — avoir de révision à confirmer', () => {
  const monterPanneau = async (variante, onRafraichir = vi.fn()) => {
    const { exempleContrat } = await import('../../../test/fixtures/contractSamples.js')
    const { default: PanneauVente } = await import('./PanneauVente')
    const { ConfirmProvider } = await import('../../../providers/ConfirmProvider.jsx')
    const vente = exempleContrat('ventes', 'vente_etat', variante).vente
    // AERR17 — le clic ouvre d'abord la confirmation maison (provider requis).
    render(<ConfirmProvider><PanneauVente devis={{ ...DEVIS, vente }} onRafraichir={onRafraichir} /></ConfirmProvider>)
    return { vente, onRafraichir }
  }

  it('le bouton poste puis relit', async () => {
    const user = userEvent.setup()
    const reponse = documentContrat('ventes', 'devis_confirmer_avoir_revision').reponse_200
    ventesApi.confirmerAvoirRevision.mockResolvedValue({ data: reponse })
    const { vente, onRafraichir } = await monterPanneau('exemple_avoir_a_confirmer')
    // Le serveur écrit le montant avec des espaces insécables (U+202F, U+00A0) : on compare la phrase telle
    // que servie, sans la réduction d'espaces de Testing Library (elle ne réduit que le texte du DOM).
    expect(screen.getByText(vente.raison_bloquee, { normalizer: (t) => t })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Confirmer l.avoir/ }))
    // La boîte dit le montant et la facture ; la réussite nomme l'avoir émis.
    const boite = await screen.findByRole('alertdialog')
    expect(boite).toHaveTextContent('4 900 DH TTC')
    expect(boite).toHaveTextContent('sur la facture FAC-202610-0007')
    await user.click(within(boite).getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(
      expect.stringMatching(/AV-202611-0004.*FAC-202610-0012/)))
    await waitFor(() => expect(onRafraichir).toHaveBeenCalledTimes(1))
    expect(ventesApi.confirmerAvoirRevision).toHaveBeenCalledTimes(1)
    expect(ventesApi.confirmerAvoirRevision).toHaveBeenCalledWith(DEVIS.id)
  })

  it('un 409 affiche son detail sous le bouton, sans relire', async () => {
    const user = userEvent.setup()
    const refus = documentContrat('ventes', 'devis_confirmer_avoir_revision')
      .erreurs_409.aucun_avoir_a_confirmer
    ventesApi.confirmerAvoirRevision.mockRejectedValue({ response: { status: 409, data: refus } })
    const { onRafraichir } = await monterPanneau('exemple_avoir_a_confirmer')
    await user.click(screen.getByRole('button', { name: /Confirmer l.avoir/ }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Confirmer' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(refus.detail)
    expect(onRafraichir).not.toHaveBeenCalled()
  })

  it('drapeau faux ou version remplacée : aucun bouton', async () => {
    await monterPanneau('exemple_tout_facture')
    expect(screen.queryByRole('button', { name: /Confirmer l.avoir/ })).toBeNull()
    cleanup()
    await monterPanneau('exemple_version_remplacee')
    expect(screen.queryByRole('button', { name: /Confirmer l.avoir/ })).toBeNull()
  })
})
