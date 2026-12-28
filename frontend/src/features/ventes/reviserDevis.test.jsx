// QJR533 — « Réviser » dit ce qui se passe et ouvre la V2 en Édition complète.
// Run : npx vitest run src/features/ventes/reviserDevis.test.jsx
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('../../api/ventesApi', () => ({
  default: { reviserDevis: vi.fn(), getDevisById: vi.fn() },
}))

import ventesApi from '../../api/ventesApi'
import { toast } from '../../ui'
import { reviserEtOuvrir, conflitDevis } from './reviserDevis'
import { documentContrat } from '../../test/fixtures/contractSamples'
import { brancherConfirmation } from '../../lib/demandeConfirmation'

const DEVIS = { id: 12, reference: 'DEV-202609-0012', chantier: null }

beforeEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

afterEach(() => { vi.useRealTimers() })

describe('QJR533 — reviserEtOuvrir', () => {
  it('409 {detail} → toast.error du message serveur, pas de navigation', async () => {
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    const navigate = vi.fn()
    ventesApi.reviserDevis.mockRejectedValue({
      response: { status: 409, data: { detail: 'Déjà remplacé par DEV-202609-0013.' } },
    })
    const r = await reviserEtOuvrir({ devis: DEVIS, navigate })
    expect(r).toBeNull()
    expect(erreur).toHaveBeenCalledWith('Déjà remplacé par DEV-202609-0013.')
    expect(navigate).not.toHaveBeenCalled()
  })

  it('R5A-N1 — un refus qui nomme la version déjà créée : le toast offre « Ouvrir <réf> » (ouvre cette version)', async () => {
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    const navigate = vi.fn()
    ventesApi.reviserDevis.mockRejectedValue({
      response: { status: 409, data: { code: 'version_remplacee', detail: 'Déjà remplacé par DEV-202609-0013.', successeur: { id: 13, reference: 'DEV-202609-0013' } } },
    })
    await reviserEtOuvrir({ devis: DEVIS, navigate })
    expect(erreur).toHaveBeenCalledWith('Déjà remplacé par DEV-202609-0013.', expect.objectContaining({ action: expect.objectContaining({ label: 'Ouvrir DEV-202609-0013' }) }))
    erreur.mock.calls[0][1].action.onClick()
    expect(navigate).toHaveBeenCalledWith('/ventes/devis/nouveau?edit=13')
  })

  it('R5A-N1 — requête sans réponse, aucune version relue en 3 minutes : le message dit qu’elle a peut-être été créée', async () => {
    vi.useFakeTimers()
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    ventesApi.reviserDevis.mockRejectedValue(Object.assign(new Error('timeout'), { code: 'ECONNABORTED' }))
    ventesApi.getDevisById.mockResolvedValue({ data: { id: 12, superseded_by: null } })
    const fini = reviserEtOuvrir({ devis: DEVIS, navigate: vi.fn() })
    await vi.advanceTimersByTimeAsync(60000)
    expect(erreur).not.toHaveBeenCalled() // rien n'est dit échoué tant que l'écran relit
    await vi.advanceTimersByTimeAsync(130000)
    expect(await fini).toBeNull()
    expect(erreur).toHaveBeenCalledWith(expect.stringContaining('peut-être été créée'))
  })

  it.each([['délai dépassé', { code: 'ECONNABORTED' }], ['passerelle', { response: { status: 504, data: '<html>' } }]])(
    'lot 90 — %s mais la version existe : elle est dite et ouverte, jamais « a échoué »', async (_cas, panne) => {
      vi.useFakeTimers()
      const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
      const ok = vi.spyOn(toast, 'success').mockImplementation(() => {})
      const navigate = vi.fn()
      ventesApi.reviserDevis.mockRejectedValue(Object.assign(new Error('sans réponse'), panne))
      ventesApi.getDevisById.mockResolvedValueOnce({ data: { id: 12, superseded_by: null } })
        .mockResolvedValueOnce({ data: { id: 12, superseded_by: 13 } })
        .mockResolvedValueOnce({ data: { id: 13, reference: 'DEV-202609-0013', version: 2 } })
      const fini = reviserEtOuvrir({ devis: DEVIS, navigate })
      await vi.advanceTimersByTimeAsync(11000)
      expect((await fini).id).toBe(13)
      expect(ok).toHaveBeenCalledWith('La version 2 du devis est créée : DEV-202609-0013.', expect.anything())
      expect(navigate).toHaveBeenCalledWith('/ventes/devis/nouveau?edit=13')
      expect(erreur).not.toHaveBeenCalled()
      // Lot 93 (P5) : la réponse perdue est redemandée une fois, sous la MÊME clé.
      expect(ventesApi.reviserDevis).toHaveBeenCalledTimes(2)
      const cles = ventesApi.reviserDevis.mock.calls.map((appel) => appel[2].idempotencyKey)
      expect(cles[0]).toBeTruthy()
      expect(cles[1]).toBe(cles[0])
    })

  it('lot 93 (P5) — révision lente : la réponse perdue est relue et la fenêtre « ce qui change » s’ouvre', async () => {
    vi.useFakeTimers()
    vi.spyOn(toast, 'success').mockImplementation(() => {})
    const navigate = vi.fn()
    ventesApi.reviserDevis.mockRejectedValueOnce({ response: { status: 504, data: '<html>' } })
      .mockResolvedValueOnce({ data: { id: 13, reference: 'DEV-202609-0013', version: 2, revision: {
        lignes_changees: [{ designation: 'Batterie', avant: '2', apres: '1', prix_avant: '1.00', prix_apres: '1.00', variante: '' }],
        total_ttc_avant: '43800.00', total_ttc_apres: '53400.00', non_appliquees: [], message_simulation: '' } } })
    ventesApi.getDevisById.mockResolvedValueOnce({ data: { id: 12, superseded_by: 13 } })
      .mockResolvedValueOnce({ data: { id: 13, reference: 'DEV-202609-0013', version: 2 } })
    const confirmer = vi.fn().mockResolvedValue(false)
    const debrancher = brancherConfirmation(confirmer)
    try {
      const fini = reviserEtOuvrir({ devis: DEVIS, navigate })
      await vi.advanceTimersByTimeAsync(11000)
      await fini
      expect(confirmer).toHaveBeenCalledTimes(1)
      expect(navigate).not.toHaveBeenCalled()
    } finally { debrancher() }
  })

  it('lot 93 (P2) — la ligne en double retirée est annoncée avec son prix et le total AVANT d’ouvrir la version', async () => {
    vi.spyOn(toast, 'success').mockImplementation(() => {})
    const navigate = vi.fn()
    ventesApi.reviserDevis.mockResolvedValue({ data: { id: 13, reference: 'DEV-202609-0013', version: 2, revision: {
      lignes_changees: [{ designation: 'Rails de montage', avant: '1', apres: null, prix_avant: '700.00', prix_apres: null,
        variante: '', motif: 'retirée : faisait double avec « Kit fixation toiture »' }],
      total_ttc_avant: '53400.00', total_ttc_apres: '52600.00', non_appliquees: [], message_simulation: '' } } })
    let repondre
    const confirmer = vi.fn(() => new Promise((r) => { repondre = r }))
    const debrancher = brancherConfirmation(confirmer)
    try {
      const fini = reviserEtOuvrir({ devis: DEVIS, navigate })
      await vi.waitFor(() => expect(confirmer).toHaveBeenCalledTimes(1))
      render(confirmer.mock.calls[0][0].description)
      expect(screen.getByRole('listitem')).toHaveTextContent(
        'Retirée : Rails de montageFaisait double avec « Kit fixation toiture »Quantité : 1Prix unitaire HT : 700,00 MAD')
      expect(document.body).toHaveTextContent('Total TTC : 53 400,00 MAD → 52 600,00 MAD')
      expect(navigate).not.toHaveBeenCalled() // rien n'est ouvert tant que la personne n'a pas répondu
      repondre(true)
      await fini
      expect(navigate).toHaveBeenCalledWith('/ventes/devis/nouveau?edit=13')
    } finally { debrancher() }
  })

  it('lot 90 — les lignes changées sont montrées avant d’ouvrir la version ; « Rester ici » n’ouvre rien', async () => {
    vi.spyOn(toast, 'success').mockImplementation(() => {})
    const navigate = vi.fn()
    // Copie du serveur : `test_err_qjr570_ligne_composee.py`, `test_lot90_lignes_changees_par_option` (trois lignes) et
    // `test_lot90_reviser_garde_les_lignes_a_la_main…` (Smart Meter retiré, clés du bilan) ; servi sous `revision` (devis_cycle.py).
    ventesApi.reviserDevis.mockResolvedValue({ data: { id: 13, reference: 'DEV-202609-0013', version: 2, revision: {
      lignes_changees: [
        { designation: 'Batterie', avant: '2', apres: '1', prix_avant: '1.00', prix_apres: '1.00', variante: 'avec' },
        { designation: 'Socles', avant: '4', apres: '6', prix_avant: '1.00', prix_apres: '1.00', variante: 'avec' },
        // C11 : même quantité, autre prix.
        { designation: 'Pose', avant: '1', apres: '1', prix_avant: '1.00', prix_apres: '3.00', variante: 'avec' },
        { designation: 'Transport', avant: '1', apres: '1', prix_avant: '1.00', prix_apres: '1.00', variante: '' }, // B65 : rien de visible
        { designation: 'Câble', avant: null, apres: '60', prix_avant: null, prix_apres: '1.00', variante: '' },
        { designation: 'Smart Meter', avant: '1.5', apres: null, prix_avant: '10.00 / 12.00', prix_apres: null, variante: '', motif: '' },
        // M1 : `test_d_acal_387_l_ancienne_ligne_qui_fait_double_part_et_c_est_dit` (désignation, prix et motif servis).
        { designation: 'Coffret de protection AC/DC', avant: '1', apres: null, prix_avant: '700.00', prix_apres: null, variante: '',
          motif: 'retirée : faisait double avec « Tableau De Protection AC/DC »' }],
      total_ttc_avant: '43800.00', total_ttc_apres: '53400.00', non_appliquees: [], simulation_a_relancer: false, message_simulation: '' } } })
    const confirmer = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    const debrancher = brancherConfirmation(confirmer)
    try {
      await reviserEtOuvrir({ devis: DEVIS, navigate })
      expect(navigate).not.toHaveBeenCalled()
      render(confirmer.mock.calls[0][0].description)
      const lignes = screen.getAllByRole('listitem').map((l) => l.textContent)
      expect(lignes).toEqual([
        'Changée : Batterie (option avec batterie)Quantité : 2 → 1Prix unitaire HT : 1,00 MAD',
        'Changée : Socles (option avec batterie)Quantité : 4 → 6Prix unitaire HT : 1,00 MAD',
        'Changée : Pose (option avec batterie)Quantité : 1Prix unitaire HT : 1,00 MAD → 3,00 MAD',
        'Ajoutée : CâbleQuantité : 60Prix unitaire HT : 1,00 MAD',
        'Retirée : Smart MeterQuantité : 1,5Prix unitaire HT : 10,00 MAD / 12,00 MAD',
        'Retirée : Coffret de protection AC/DCFaisait double avec « Tableau De Protection AC/DC »Quantité : 1Prix unitaire HT : 700,00 MAD'])
      expect(document.body).toHaveTextContent('Total TTC : 43 800,00 MAD → 53 400,00 MAD')
      await reviserEtOuvrir({ devis: DEVIS, navigate })
      expect(navigate).toHaveBeenCalledWith('/ventes/devis/nouveau?edit=13')
      // B79 : l'avis « La version… est créée » passe APRÈS la fenêtre (il couvrait son total et ses boutons), même si on reste ici.
      const ordre = (f) => f.mock.invocationCallOrder
      expect(ordre(toast.success)).toHaveLength(2)
      expect(ordre(toast.success)[0]).toBeGreaterThan(ordre(confirmer)[0])
      expect(ordre(toast.success)[1]).toBeGreaterThan(ordre(confirmer)[1])
    } finally { debrancher() }
  })

  it('lot 90 (B37) — les avis de la révision sont dits en phrases, même sans ligne changée, jamais le nom de code', async () => {
    vi.spyOn(toast, 'success').mockImplementation(() => {})
    const navigate = vi.fn()
    // Phrases du serveur (`ventes/conception/brouillons.py` : LIGNE_GARDEE, quantité saisie à la main, MESSAGE_SIMULATION_A_RELANCER).
    const revision = {
      lignes_changees: [],
      non_appliquees: [
        { champ: 'composition', raison: 'Coffret parafoudre maison : ligne hors conception, gardée' },
        { champ: 'quantite', raison: 'Câble : quantité saisie à la main, gardée' },
        { champ: 'composition', raison: "Main d'oeuvre et pose : gardée, à vérifier : peut faire double avec « Installation »" }],
      simulation_a_relancer: true,
      message_simulation: 'La source météo ne répond pas : la nouvelle version est créée avec les valeurs de référence. '
        + 'Simulation à relancer quand la source répondra.' }
    ventesApi.reviserDevis.mockResolvedValue({ data: { id: 13, reference: 'DEV-202609-0013', version: 2, revision } })
    const confirmer = vi.fn().mockResolvedValue(true)
    const debrancher = brancherConfirmation(confirmer)
    try {
      await reviserEtOuvrir({ devis: DEVIS, navigate })
      expect(confirmer).toHaveBeenCalledTimes(1)
      const { title, description } = confirmer.mock.calls[0][0]
      expect(title).toBe('DEV-202609-0013 : à vérifier')
      const { container } = render(description)
      expect(screen.getAllByRole('listitem').map((l) => l.textContent))
        .toEqual([...revision.non_appliquees.slice(0, 2).map((n) => n.raison),
          "Main d'oeuvre et pose : ligne gardéePeut faire double avec « Installation »", revision.message_simulation])
      expect(screen.getByText("Main d'oeuvre et pose").tagName).toBe('STRONG') // lot 92 (P8) : la ligne nommée d'abord
      expect(container).not.toHaveTextContent(/composition|quantite/)
      expect(container).not.toHaveTextContent(/lignes? du devis/)
      expect(navigate).toHaveBeenCalledWith('/ventes/devis/nouveau?edit=13')
    } finally { debrancher() }
  })

  it('échec sans message → texte de repli, pas de navigation', async () => {
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    const navigate = vi.fn()
    ventesApi.reviserDevis.mockRejectedValue(new Error('réseau'))
    await reviserEtOuvrir({ devis: DEVIS, navigate })
    expect(erreur).toHaveBeenCalledWith(expect.stringContaining('révision'))
    expect(navigate).not.toHaveBeenCalled()
  })

  it("succès {id: 99} → toast.success puis navigate('/ventes/devis/nouveau?edit=99')", async () => {
    const ok = vi.spyOn(toast, 'success').mockImplementation(() => {})
    const navigate = vi.fn()
    const onApres = vi.fn()
    ventesApi.reviserDevis.mockResolvedValue({ data: { id: 99, reference: 'DEV-202609-0099' } })
    await reviserEtOuvrir({ devis: DEVIS, navigate, onApres })
    expect(ok).toHaveBeenCalledWith(expect.stringContaining('DEV-202609-0099'), expect.anything())
    expect(navigate).toHaveBeenCalledWith('/ventes/devis/nouveau?edit=99')
    expect(onApres).toHaveBeenCalledTimes(1)
  })

  it('succès : le message dit « version 2 créée », reste assez pour être lu et offre le LIEN vers elle', async () => {
    const ok = vi.spyOn(toast, 'success').mockImplementation(() => {})
    const navigate = vi.fn()
    ventesApi.reviserDevis.mockResolvedValue({ data: { id: 99, reference: 'DEV-202609-0099', version: 2 } })
    await reviserEtOuvrir({ devis: DEVIS, navigate })
    const [texte, options] = ok.mock.calls[0]
    expect(texte).toBe('La version 2 du devis est créée : DEV-202609-0099.')
    expect(options.duration).toBeGreaterThanOrEqual(8000)
    expect(options.action.label).toBe('Ouvrir DEV-202609-0099')
    navigate.mockClear()
    options.action.onClick()
    expect(navigate).toHaveBeenCalledWith('/ventes/devis/nouveau?edit=99')
  })

  it('succès sans numéro de version lisible : aucun numéro inventé', async () => {
    const ok = vi.spyOn(toast, 'success').mockImplementation(() => {})
    ventesApi.reviserDevis.mockResolvedValue({ data: { id: 5, reference: 'DEV-5' } })
    await reviserEtOuvrir({ devis: DEVIS, navigate: vi.fn() })
    expect(ok.mock.calls[0][0]).toBe('La nouvelle version du devis est créée : DEV-5.')
  })

  it("chantier 'en_cours' → toast.warning AVANT l'appel serveur", async () => {
    const ordre = []
    vi.spyOn(toast, 'warning').mockImplementation(() => { ordre.push('warning') })
    vi.spyOn(toast, 'success').mockImplementation(() => {})
    ventesApi.reviserDevis.mockImplementation(() => {
      ordre.push('appel')
      return Promise.resolve({ data: { id: 99, reference: 'X' } })
    })
    await reviserEtOuvrir({
      devis: { ...DEVIS, chantier: { id: 7, reference: 'CH-7', statut: 'en_cours' } },
      navigate: vi.fn(),
    })
    expect(ordre).toEqual(['warning', 'appel'])
  })
})

// P95-04 — un devis accepté et signé ne se remplace plus en un clic.
describe('P95-04 — réviser un devis ACCEPTÉ demande confirmation', () => {
  const ACCEPTE = { ...DEVIS, statut: 'accepte', version: 1 }

  it('dit ce qui arrive au devis signé ; un renoncement ne crée rien', async () => {
    const confirm = vi.fn().mockResolvedValue(false)
    const debrancher = brancherConfirmation(confirm)
    const navigate = vi.fn()
    expect(await reviserEtOuvrir({ devis: ACCEPTE, navigate })).toEqual({ annule: true })
    expect(confirm.mock.calls[0][0].description).toContain(
      'Le devis accepté DEV-202609-0012 reste signé et consultable ; une version 2 en brouillon est créée.')
    expect(ventesApi.reviserDevis).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
    debrancher()
  })

  it('confirmé : la révision part ; aucun numéro de version inventé quand il est inconnu', async () => {
    vi.spyOn(toast, 'success').mockImplementation(() => {})
    const confirm = vi.fn().mockResolvedValue(true)
    const debrancher = brancherConfirmation(confirm)
    ventesApi.reviserDevis.mockResolvedValue({ data: { id: 99 } })
    await reviserEtOuvrir({ devis: { ...ACCEPTE, version: undefined }, navigate: vi.fn() })
    expect(confirm.mock.calls[0][0].description).toContain('une nouvelle version en brouillon est créée')
    expect(ventesApi.reviserDevis).toHaveBeenCalledWith(12, undefined, expect.objectContaining({ idempotencyKey: expect.any(String) }))
    debrancher()
  })

  it('un devis envoyé, refusé ou expiré se révise sans question', async () => {
    vi.spyOn(toast, 'success').mockImplementation(() => {})
    const confirm = vi.fn()
    const debrancher = brancherConfirmation(confirm)
    ventesApi.reviserDevis.mockResolvedValue({ data: { id: 99 } })
    await reviserEtOuvrir({ devis: { ...DEVIS, statut: 'envoye' }, navigate: vi.fn() })
    expect(confirm).not.toHaveBeenCalled()
    expect(ventesApi.reviserDevis).toHaveBeenCalledTimes(1)
    debrancher()
  })
})

// VNT80 — un 409 qui NOMME un autre devis (forme unique `successeur` VNT24, ou
// `vente_active` VNT54 ; exemples committés de devis_prix_negocie.json) rend
// `{conflit, successeur}` à l'appelant, qui l'affiche sous la carte.
describe('VNT80 — conflit nommant un autre devis', () => {
  const ERREURS = documentContrat('ventes', 'devis_prix_negocie').erreurs_409
  const refus = (data) => ({ response: { status: 409, data } })

  it('conflitDevis lit le CODE du corps : successeur ou vente_active, sinon null', () => {
    expect(conflitDevis(ERREURS.version_remplacee)).toEqual({
      code: 'version_remplacee', conflit: ERREURS.version_remplacee.detail,
      successeur: ERREURS.version_remplacee.successeur,
    })
    expect(conflitDevis(ERREURS.vente_active_existante).successeur).toEqual(ERREURS.vente_active_existante.vente_active)
    expect(conflitDevis(ERREURS.pas_une_vente_active)).toBeNull()
    expect(conflitDevis(null)).toBeNull()
  })

  it('version remplacée + onConflit : {conflit, successeur} rendu, aucun toast, aucune navigation', async () => {
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    const navigate = vi.fn()
    const onConflit = vi.fn()
    ventesApi.reviserDevis.mockRejectedValue(refus(ERREURS.version_remplacee))
    const r = await reviserEtOuvrir({ devis: DEVIS, navigate, onConflit })
    const attendu = { conflit: ERREURS.version_remplacee.detail, successeur: ERREURS.version_remplacee.successeur }
    expect(r).toEqual(attendu)
    expect(onConflit).toHaveBeenCalledWith(attendu)
    expect(erreur).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('vente active existante sans onConflit : toast du message serveur, conflit rendu', async () => {
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    ventesApi.reviserDevis.mockRejectedValue(refus(ERREURS.vente_active_existante))
    const r = await reviserEtOuvrir({ devis: DEVIS, navigate: vi.fn() })
    expect(r.successeur).toEqual(ERREURS.vente_active_existante.vente_active)
    // R5A-N1 — le message serveur reste mot pour mot ; le toast offre en plus d'ouvrir la vente active.
    expect(erreur).toHaveBeenCalledWith(ERREURS.vente_active_existante.detail, expect.objectContaining({ action: expect.any(Object) }))
  })
})
