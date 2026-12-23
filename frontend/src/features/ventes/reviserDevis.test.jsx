// QJR533 — « Réviser » dit ce qui se passe et ouvre la V2 en Édition complète.
// Run : npx vitest run src/features/ventes/reviserDevis.test.jsx
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../api/ventesApi', () => ({
  default: { reviserDevis: vi.fn() },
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

  it('R5A-N1 — requête sans réponse (coupée) : le message dit que la version a peut-être été créée', async () => {
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    ventesApi.reviserDevis.mockRejectedValue(Object.assign(new Error('timeout'), { code: 'ECONNABORTED' }))
    await reviserEtOuvrir({ devis: DEVIS, navigate: vi.fn() })
    expect(erreur).toHaveBeenCalledWith(expect.stringContaining('peut-être été créée'))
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

// Lot 69 — la création se voit pendant qu'elle dure, et un double clic ne crée qu'une version.
describe('Lot 69 — réviser : attente dite, un seul envoi par devis', () => {
  const differe = () => {
    let repondre
    let refuser
    const promesse = new Promise((ok, ko) => { repondre = ok; refuser = ko })
    return { promesse, repondre, refuser }
  }

  it('double clic : un seul appel, une seule ouverture ; l’attente est dite puis retirée', async () => {
    const ok = vi.spyOn(toast, 'success').mockImplementation(() => {})
    const attente = vi.spyOn(toast, 'loading').mockReturnValue('attente-1')
    const fini = vi.spyOn(toast, 'dismiss').mockImplementation(() => {})
    const navigate = vi.fn()
    const d = differe()
    ventesApi.reviserDevis.mockReturnValue(d.promesse)
    const premier = reviserEtOuvrir({ devis: DEVIS, navigate })
    const second = reviserEtOuvrir({ devis: { ...DEVIS }, navigate })
    expect(attente).toHaveBeenCalledWith('Création de la nouvelle version…')
    expect(fini).not.toHaveBeenCalled()
    d.repondre({ data: { id: 99, reference: 'DEV-202609-0099' } })
    expect(await second).toEqual(await premier)
    expect(ventesApi.reviserDevis).toHaveBeenCalledTimes(1)
    expect(navigate).toHaveBeenCalledTimes(1)
    expect(ok).toHaveBeenCalledTimes(1)
    expect(fini).toHaveBeenCalledWith('attente-1')
  })

  it('après un refus, l’attente est retirée et le geste peut repartir', async () => {
    vi.spyOn(toast, 'error').mockImplementation(() => {})
    vi.spyOn(toast, 'success').mockImplementation(() => {})
    vi.spyOn(toast, 'loading').mockReturnValue('attente-2')
    const fini = vi.spyOn(toast, 'dismiss').mockImplementation(() => {})
    ventesApi.reviserDevis.mockRejectedValueOnce(new Error('réseau')).mockResolvedValueOnce({ data: { id: 99 } })
    expect(await reviserEtOuvrir({ devis: DEVIS, navigate: vi.fn() })).toBeNull()
    expect(fini).toHaveBeenCalledWith('attente-2')
    expect(await reviserEtOuvrir({ devis: DEVIS, navigate: vi.fn() })).toEqual({ id: 99 })
  })

  it('le recalcul de l’étude n’est annoncé que si le serveur le dit', async () => {
    const ok = vi.spyOn(toast, 'success').mockImplementation(() => {})
    ventesApi.reviserDevis.mockResolvedValueOnce({ data: { id: 99, recalcul_en_cours: true } })
      .mockResolvedValueOnce({ data: { id: 99, recalcul_en_cours: false } })
    await reviserEtOuvrir({ devis: DEVIS, navigate: vi.fn() })
    await reviserEtOuvrir({ devis: DEVIS, navigate: vi.fn() })
    expect(ok.mock.calls[0][1].description).toContain('Recalcul de l’étude en cours')
    expect(ok.mock.calls[1][1].description).toBeUndefined()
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
    expect(ventesApi.reviserDevis).toHaveBeenCalledWith(12)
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
