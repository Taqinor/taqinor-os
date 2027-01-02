// CIQ324 — le dialogue « Signé » d'un lead : trois champs FACULTATIFS
// d'identité d'entreprise pour un devis commercial / industriel, corps du
// contrat partagé `acceptation_entreprise.json` ; résidentiel inchangé.
//
// Run : npx vitest run src/pages/crm/leads/SigneDialogEntreprise.test.jsx
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import process from 'node:process'

vi.mock('../../../api/ventesApi', async (importOriginal) =>
  (await import('../../../test/etendreApi')).etendreApi(importOriginal, {
    getDevis: vi.fn(),
    accepterDevis: vi.fn(() => Promise.resolve({ data: {} })),
    getProposalPdf: vi.fn(),
  }))
// Le canvas PDF.js n'existe pas en jsdom : on observe le blob qui lui est remis.
vi.mock('../../../features/ventes/PdfCanvas', () => ({
  default: ({ blob }) => <div data-testid="pdf-canvas">{blob.type}</div>,
}))
// La fête est rendue par un hôte global : seul l'ANNONCE au bus est sous test.
vi.mock('../../../ui/dealSignedBus', async (importOriginal) => ({
  ...(await importOriginal()),
  annoncerAffaireSignee: vi.fn(),
  effacerAffaireSignee: vi.fn(),
}))

import SigneDialog from './SigneDialog'
import ventesApi from '../../../api/ventesApi'
import { annoncerAffaireSignee } from '../../../ui/dealSignedBus'
import { proposalParams } from '../../../features/ventes/previewPdf'
import { formatMAD } from '../../../lib/format'
import { optionsDetail } from './signeOptions.js'
import { exempleContrat, documentContrat } from '../../../test/fixtures/contractSamples'

const ERP = exempleContrat('ventes', 'acceptation_entreprise', 'exemple_erp').corps

const devis = (mode) => ({
  id: 77, reference: 'DEV-SIGNE-77', statut: 'envoye', total_ttc: 90000, nb_options: 1,
  date_creation: '2026-09-01', mode_installation: mode,
})

async function ouvrir(mode) {
  ventesApi.getDevis.mockResolvedValue({ data: { results: [devis(mode)] } })
  ventesApi.accepterDevis.mockClear()
  render(<SigneDialog lead={{ id: 5, nom: 'Exemple', prenom: 'Karim' }}
                      onClose={() => {}} onConfirmed={() => {}} />)
  await screen.findByLabelText('Devis accepté')
}

const confirmer = () => fireEvent.click(screen.getByRole('button', { name: /Confirmer|Marquer|Passer/ }))

describe('SigneDialog — ACVI68 refus serveur', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('rend la saisie au parent, puis se rouvre pré-rempli avec l\'erreur sous le champ', async () => {
    ventesApi.getDevis.mockResolvedValue({ data: { results: [devis('residentiel')] } })
    ventesApi.accepterDevis.mockRejectedValueOnce({
      response: { status: 400, data: { nom: ['Obligatoire.'] } },
    })
    const onFailed = vi.fn()
    const lead = { id: 5, nom: 'Exemple', prenom: 'Karim' }
    const { unmount } = render(
      <SigneDialog lead={lead} onClose={() => {}} onConfirmed={() => {}} onFailed={onFailed} />)
    await screen.findByLabelText('Devis accepté')
    fireEvent.change(screen.getByLabelText(/Nom de la personne/), { target: { value: 'M. Bennani' } })
    confirmer()
    await waitFor(() => expect(onFailed).toHaveBeenCalledTimes(1))
    const { saisie, erreurs } = onFailed.mock.calls[0][0]
    expect(saisie.nom).toBe('M. Bennani')
    expect(erreurs.nom).toBe('Obligatoire.')
    unmount()
    render(<SigneDialog lead={lead} onClose={() => {}} onConfirmed={() => {}}
                        saisieInitiale={{ ...saisie, erreurs }} />)
    await screen.findByLabelText('Devis accepté')
    expect(screen.getByLabelText(/Nom de la personne/)).toHaveValue('M. Bennani')
    expect(screen.getByText('Obligatoire.')).toBeInTheDocument()
  })

  it('400 date : message sous la date', async () => {
    ventesApi.getDevis.mockResolvedValue({ data: { results: [devis('residentiel')] } })
    ventesApi.accepterDevis.mockRejectedValueOnce({
      response: { status: 400, data: { date: ['Date invalide.'] } },
    })
    const onFailed = vi.fn()
    const lead = { id: 5, nom: 'Exemple', prenom: 'Karim' }
    const { unmount } = render(
      <SigneDialog lead={lead} onClose={() => {}} onConfirmed={() => {}} onFailed={onFailed} />)
    await screen.findByLabelText('Devis accepté')
    confirmer()
    await waitFor(() => expect(onFailed).toHaveBeenCalledTimes(1))
    const { saisie, erreurs } = onFailed.mock.calls[0][0]
    expect(erreurs.date).toBe('Date invalide.')
    // Sous son champ, jamais deux fois à l'écran.
    expect(saisie.message).toBeNull()
    unmount()
    render(<SigneDialog lead={lead} onClose={() => {}} onConfirmed={() => {}}
                        saisieInitiale={{ ...saisie, erreurs }} />)
    await screen.findByLabelText('Devis accepté')
    const sousDate = screen.getByText('Date invalide.')
    expect(screen.getByLabelText("Date d'acceptation").nextElementSibling).toBe(sousDate)
  })
})

describe('SigneDialog — CIQ324 identité d\'entreprise', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('industriel : trois champs, corps avec le bloc `entreprise`', async () => {
    await ouvrir('industriel')
    fireEvent.change(screen.getByLabelText('Raison sociale'),
      { target: { value: ERP.entreprise.raison_sociale } })
    fireEvent.change(screen.getByLabelText('Qualité du signataire'),
      { target: { value: 'Directeur général' } })
    fireEvent.change(screen.getByLabelText('ICE'), { target: { value: '000000000000000' } })
    confirmer()
    await waitFor(() => expect(ventesApi.accepterDevis).toHaveBeenCalledTimes(1))
    const [id, corps] = ventesApi.accepterDevis.mock.calls[0]
    expect(id).toBe(77)
    expect(corps.entreprise).toEqual({
      raison_sociale: ERP.entreprise.raison_sociale,
      signataire_qualite: 'Directeur général',
      ice: '000000000000000',
    })
    expect(Object.keys(corps.entreprise).sort()).toEqual(Object.keys(ERP.entreprise).sort())
  })

  it('résidentiel : aucun champ d\'entreprise, corps {nom, date, option}', async () => {
    await ouvrir('residentiel')
    expect(screen.queryByTestId('identite-entreprise')).toBeNull()
    confirmer()
    await waitFor(() => expect(ventesApi.accepterDevis).toHaveBeenCalledTimes(1))
    expect(Object.keys(ventesApi.accepterDevis.mock.calls[0][1]).sort())
      .toEqual(['date', 'nom', 'option'])
  })
})

// VNT80 — un refus qui NOMME un autre devis (exemple committé
// devis_prix_negocie.json, `vente_active`) : message nommé sous le bouton + lien.
describe('SigneDialog — VNT80 : vente active existante', () => {
  it('message serveur sous le bouton et lien « Ouvrir <réf> » vers ?devis=<id>', async () => {
    const refus = documentContrat('ventes', 'devis_prix_negocie').erreurs_409.vente_active_existante
    await ouvrir('residentiel')
    ventesApi.accepterDevis.mockRejectedValueOnce({ response: { status: 409, data: refus } })
    confirmer()
    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent(refus.detail)
    expect(screen.getByRole('link', { name: `Ouvrir ${refus.vente_active.reference}` }))
      .toHaveAttribute('href', `/ventes/devis?devis=${refus.vente_active.id}`)
  })
})

// Devis à deux options : panneaux à 10 %, onduleur et batterie à 20 %.
const LIGNES_DEUX_OPTIONS = [
  { designation: 'Panneau 710W', quantite: '10', prix_unitaire: '1000', remise: '0', taux_tva: '10' },
  { designation: 'Onduleur hybride', quantite: '1', prix_unitaire: '5000', remise: '0', taux_tva: '20' },
  { designation: 'Batterie LiFePO4', quantite: '1', prix_unitaire: '8000', remise: '0', taux_tva: '20' },
]
const DEUX_OPTIONS = {
  ...devis('residentiel'), nb_options: 2, taux_tva: '20', remise_globale: '0',
  lignes: LIGNES_DEUX_OPTIONS,
}

async function ouvrirAvec(record, props = {}) {
  ventesApi.getDevis.mockResolvedValue({ data: { results: [record] } })
  const rendu = render(<SigneDialog lead={{ id: 5, nom: 'Exemple', prenom: 'Karim' }}
                                    onClose={() => {}} onConfirmed={() => {}} {...props} />)
  await screen.findByLabelText('Devis accepté')
  return rendu
}

describe('SigneDialog — aperçu PDF du devis choisi', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('« Aperçu » demande la proposition canonique et la dessine ; recliquer la masque', async () => {
    ventesApi.getProposalPdf.mockResolvedValue({ data: new Uint8Array([37, 80, 68, 70]) })
    await ouvrirAvec(devis('residentiel'))
    expect(ventesApi.getProposalPdf).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /Aperçu/ }))
    expect(await screen.findByTestId('pdf-canvas')).toHaveTextContent('application/pdf')
    expect(ventesApi.getProposalPdf).toHaveBeenCalledWith(77, proposalParams('full', false))
    fireEvent.click(screen.getByRole('button', { name: /Masquer l'aperçu/ }))
    expect(screen.queryByTestId('pdf-canvas')).toBeNull()
  })
})

describe('SigneDialog — détail par option', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('chaque radio porte le kWc et le total TTC de SON option', async () => {
    await ouvrirAvec(DEUX_OPTIONS)
    const texte = (nom) => screen.getByRole('radio', { name: nom }).closest('label')
      .textContent.replace(/\s/g, ' ')
    const mad = (n) => formatMAD(n, { decimals: 0 }).replace(/\s/g, ' ')
    expect(texte(/Sans batterie/)).toContain(`7,1 kWc · ${mad(17000)}`)
    expect(texte(/Avec batterie/)).toContain(`7,1 kWc · ${mad(26600)}`)
  })

  // Vu à l'essai : 8 + 15 = 23 panneaux comptés sur LES DEUX options.
  it('deux tailles : la puissance et le total de chaque option, et la victoire dit celle choisie', async () => {
    const panneaux = (quantite, variante) => ({
      designation: 'Panneau 710W', quantite, prix_unitaire: '1000', remise: '0', taux_tva: '10', variante })
    await ouvrirAvec({ ...DEUX_OPTIONS, lignes: [
      panneaux('8', 'sans'), panneaux('15', 'avec'),
      { ...LIGNES_DEUX_OPTIONS[1], variante: '' }, { ...LIGNES_DEUX_OPTIONS[2], variante: 'avec' },
    ] })
    const texte = (nom) => screen.getByRole('radio', { name: nom }).closest('label')
      .textContent.replace(/\s/g, ' ')
    expect(texte(/Sans batterie/)).toContain('5,68 kWc')
    expect(texte(/Avec batterie/)).toContain('10,65 kWc')
    fireEvent.click(screen.getByRole('radio', { name: /Avec batterie/ }))
    confirmer()
    await waitFor(() => expect(annoncerAffaireSignee).toHaveBeenCalledWith(
      expect.objectContaining({ kwc: 10.65, montantTtc: 32100 })))
  })
})

describe('SigneDialog — « affaire signée » dès le clic', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('annonce la victoire (chiffres réels) au bus avant la réponse serveur, sans la rendre dans le dialogue', async () => {
    let repondre
    ventesApi.accepterDevis.mockReturnValueOnce(new Promise((ok) => { repondre = ok }))
    const onConfirmed = vi.fn()
    const onAccepted = vi.fn()
    await ouvrirAvec(DEUX_OPTIONS, { onConfirmed, onAccepted })
    fireEvent.click(screen.getByRole('radio', { name: /Sans batterie/ }))
    confirmer()
    await waitFor(() => expect(ventesApi.accepterDevis).toHaveBeenCalledTimes(1))
    expect(annoncerAffaireSignee).toHaveBeenCalledWith(
      { reference: 'DEV-SIGNE-77', montantTtc: 17000, kwc: 7.1 })
    expect(ventesApi.accepterDevis.mock.calls[0])
      .toEqual([77, expect.objectContaining({ option: 'sans_batterie' })])
    const [annonce] = annoncerAffaireSignee.mock.invocationCallOrder
    const [ferme] = onConfirmed.mock.invocationCallOrder
    expect(annonce).toBeLessThan(ferme)
    expect(ferme).toBeLessThan(ventesApi.accepterDevis.mock.invocationCallOrder[0])
    expect(onAccepted).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /Continuer/ })).toBeNull()
    repondre({ data: {} })
    await waitFor(() => expect(onAccepted).toHaveBeenCalledTimes(1))
  })
})

// L5F-154 — « aujourd'hui » est le jour du Maroc, même sur un poste réglé ailleurs.
describe('SigneDialog — date d\'acceptation au jour du Maroc', () => {
  const fuseau = process.env.TZ
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.TZ = 'Pacific/Kiritimati' // UTC+14 : déjà le lendemain
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-28T20:00:00.000Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    if (fuseau === undefined) delete process.env.TZ
    else process.env.TZ = fuseau
  })

  it('le champ date vaut le jour du Maroc et ce jour n\'est pas « dans le futur »', async () => {
    const demande = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await ouvrirAvec(devis('residentiel'))
    expect(screen.getByLabelText("Date d'acceptation")).toHaveValue('2026-12-28')
    confirmer()
    await waitFor(() => expect(ventesApi.accepterDevis).toHaveBeenCalledTimes(1))
    expect(ventesApi.accepterDevis.mock.calls[0][1].date).toBe('2026-12-28')
    expect(demande).not.toHaveBeenCalled()
  })

  it('le lendemain au Maroc demande confirmation ; « non » n\'enregistre rien', async () => {
    const demande = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await ouvrirAvec(devis('residentiel'))
    fireEvent.change(screen.getByLabelText("Date d'acceptation"), { target: { value: '2026-12-29' } })
    confirmer()
    await waitFor(() => expect(demande).toHaveBeenCalledTimes(1))
    expect(ventesApi.accepterDevis).not.toHaveBeenCalled()
  })
})

describe('optionsDetail — totaux et kWc par option (module pur)', () => {
  const base = { taux_tva: '20', remise_globale: '0', lignes: LIGNES_DEUX_OPTIONS }

  it('sans batterie exclut la ligne batterie ; kWc au watt lu de chaque panneau', () => {
    const d = optionsDetail(base)
    expect(Math.round(d.avec_batterie.ttc)).toBe(26600)
    expect(Math.round(d.sans_batterie.ttc)).toBe(17000)
    expect(d.avec_batterie.kwc).toBe(7.1)
  })

  it('remise globale sur les deux options, au palier inférieur de 100', () => {
    expect(optionsDetail({ ...base, remise_globale: '10' }).avec_batterie.ttc).toBe(23900)
  })

  it('ADVS3 (D-ADVS-4) : un TTC à moins d\'1 MAD sous la centaine remonte, au niveau 11 seulement', () => {
    const lignes = [
      { designation: 'Panneau', quantite: '3', prix_unitaire: '833.33', remise: '0' },
      { designation: 'Batterie', quantite: '1', prix_unitaire: '833.33', remise: '0' },
    ]
    const det = (regles_calcul) => optionsDetail({ taux_tva: '20', regles_calcul, lignes })
    expect(det(11).sans_batterie.ttc).toBe(3000)
    expect(det(11).avec_batterie.ttc).toBe(4000)
    expect(det(10).sans_batterie.ttc).toBe(2900)
    expect(det(10).avec_batterie.ttc).toBe(3900)
  })

  it('null sans lignes ; pas de kWc sans panneaux', () => {
    expect(optionsDetail({ lignes: [] })).toBeNull()
    const d = optionsDetail({
      taux_tva: '20', remise_globale: '0',
      lignes: [{ designation: 'Pompe', quantite: '1', prix_unitaire: '5000', remise: '0', taux_tva: '20' }],
    })
    expect(d.avec_batterie.kwc).toBeNull()
  })
})
