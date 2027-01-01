// Nouveau fichier car : les écritures faites à côté de la saisie exigent la fiche entière, avec l'onglet Devis et
// l'interface simulés en partie.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderLeadWorkspace } from '../../../test/leadWorkspaceHarness'
import { installerHooksLeadWorkspace, ouvrirGroupe } from '../../../test/leadWorkspaceMocks'
import { screen, within, fireEvent, act, waitFor } from '@testing-library/react'
import crmApi from '../../../api/crmApi'
import { COLD_STAGE, CONTACTED_STAGE, NEW_STAGE } from '../stages'

/* L5F-214 — les écritures faites « à côté » de la saisie (segment, relance du
   rail, relance J+3 après un envoi, CIN du client, « Le client a répondu ») :
   une saisie en cours survit à l'écriture, puis la fiche montre la valeur du
   serveur. La fiche est montée en entier ; le serveur simulé garde son état.

   Chacune garde son appel propre, et la fiche est relue PAR LE MOTEUR :
   - segment : écrit tout de suite après confirmation, puis `refreshServer`.
     Par `setField`, il partirait avec toute la saisie en cours et un refus
     resterait dans le brouillon ;
   - relance du rail : déjà `setField` (autosauvegarde) ;
   - relance J+3 : seulement après un envoi réussi, puis `refreshServer` ;
     le crochet d'envoi sert aussi le panneau devis, hors de la saisie ;
   - CIN : il vit sur la fiche Client, que le moteur du lead n'écrit pas ;
   - « Le client a répondu » : geste serveur (étape + cadence), puis
     `refreshServer`. */
vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: () => null }))
vi.mock('../../../api/crmApi', async () => (await import('../../../test/leadWorkspaceMocks')).crmApiLeadWorkspace({
  recontacterLead: vi.fn(), synchroniserClient: vi.fn(), getClient: vi.fn(), patchClient: vi.fn(),
  getLeadPhotoToit: vi.fn(() => Promise.resolve({ data: { visite_id: null, url: null, texture_calage: null } })),
  villeStatut: vi.fn(() => Promise.resolve({ data: {} })),
}))
vi.mock('../../../api/ventesApi', () => ({
  default: {
    envoyerEmailDevis: vi.fn(() => Promise.resolve({ data: {} })),
    getDevis: vi.fn(() => Promise.resolve({ data: [] })),
  },
}))
vi.mock('../../../ui', async (importOriginal) => ({
  ...(await importOriginal()),
  DatePicker: ({ value, onChange }) => (
    <input
      data-testid="date" readOnly value={value ? value.toLocaleDateString('en-CA') : ''}
      onClick={() => onChange(new Date(2099, 0, 15))}
    />
  ),
}))
// L'onglet Devis réduit à l'envoi, câblé comme le vrai.
vi.mock('./DevisTab', async () => {
  const { useEnvoiDevis } = await import('./useEnvoiDevis')
  return {
    default: function EnvoiTemoin({ state, onAction }) {
      const envoi = useEnvoiDevis({
        leadId: state.leadId, relanceActuelle: state.server?.relance_date ?? null,
        leadEmail: 'a@exemple.ma', onRefresh: () => onAction('refresh'),
      })
      return (
        <div>
          <button type="button" onClick={() => envoi.relance.setCochee(true)}>cocher J+3</button>
          <button type="button" onClick={() => envoi.envoyerEmail({ id: 5 })}>envoyer le devis</button>
        </div>
      )
    },
  }
})

installerHooksLeadWorkspace()

let serveur
const FICHE = { id: 1, nom: 'Ali', prenom: 'Ben', stage: NEW_STAGE, is_archived: false, ville: '' }

function poserServeur(surcharge = {}) {
  serveur = { ...FICHE, ...surcharge }
  crmApi.getLead.mockImplementation(() => Promise.resolve({ data: { ...serveur } }))
  crmApi.updateLead.mockImplementation((id, corps) => {
    serveur = { ...serveur, ...corps }
    return Promise.resolve({ data: { ...serveur } })
  })
}

beforeEach(() => { localStorage.setItem('taqinor.lw.collapsed', JSON.stringify({ contact: false })) })
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

const ouvrir = async () => {
  localStorage.setItem('taqinor.lw.collapsed', JSON.stringify({ contact: false }))
  renderLeadWorkspace({ lead: { ...serveur } }, 42, { role: 'admin' })
  const rail = await screen.findByTestId('lw-identity-rail')
  await waitFor(() => expect(crmApi.getLead).toHaveBeenCalled())
  return rail
}
const avancer = (ms) => act(() => vi.advanceTimersByTimeAsync(ms))
const ville = () => document.querySelector('#lf-ville')
const villeEnvoyee = () => crmApi.updateLead.mock.calls.some(([, corps]) => 'ville' in corps)
/** Une saisie pas encore enregistrée (l'horloge est arrêtée à partir d'ici). */
const saisir = () => {
  vi.useFakeTimers()
  fireEvent.change(ville(), { target: { value: 'Rabat' } })
}
/** La saisie est toujours là, pas encore partie ; elle part ensuite. */
const saisieSurvit = async () => {
  expect(ville().value).toBe('Rabat')
  expect(villeEnvoyee()).toBe(false)
  await avancer(2000)
  expect(villeEnvoyee()).toBe(true)
  expect(ville().value).toBe('Rabat')
}

describe('L5F-214 — une saisie en cours survit aux écritures faites à côté', () => {
  it('segment depuis le rail', async () => {
    poserServeur({ segment_suggere: { valeur: 'commercial', raison: 'société' } })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await ouvrir()
    expect(document.querySelector('[data-nav-id="pro"]')).toBeNull()
    saisir()
    fireEvent.click(screen.getByRole('button', { name: 'Passer en Commercial' }))
    await avancer(50)
    expect(crmApi.updateLead).toHaveBeenCalledWith(1, { type_installation: 'commercial' })
    expect(document.querySelector('[data-nav-id="pro"]')).not.toBeNull() // relu du serveur
    await saisieSurvit()
  })

  it('E-7 — le segment du rail part avec la version lue de la fiche', async () => {
    poserServeur({ lock_version: 7, segment_suggere: { valeur: 'commercial', raison: 'société' } })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await ouvrir()
    fireEvent.click(screen.getByRole('button', { name: 'Passer en Commercial' }))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledWith(1, { type_installation: 'commercial', lock_version: 7 }))
  })

  it('date de relance depuis le haut de la fiche', async () => {
    poserServeur({ exemple: true }) // le champ de date du haut n'existe que là
    const rail = await ouvrir()
    saisir()
    fireEvent.click(within(rail).getByTestId('date'))
    await avancer(50)
    await saisieSurvit()
    expect(serveur.relance_date).toBe('2099-01-15')
    expect(within(rail).getByTestId('date').value).toBe('2099-01-15')
  })

  it('relance J+3 après un envoi de devis', async () => {
    poserServeur()
    await ouvrir()
    await ouvrirGroupe('origine')
    await ouvrirGroupe('devis')
    saisir()
    fireEvent.click(screen.getByRole('button', { name: 'cocher J+3' }))
    fireEvent.click(screen.getByRole('button', { name: 'envoyer le devis' }))
    await avancer(50)
    expect(serveur.relance_date).toBeTruthy()
    expect(document.querySelector('#lf-relance-date').value).toBe(serveur.relance_date)
    await saisieSurvit()
  })

  it('CIN du client', async () => {
    poserServeur({ client: 5, client_nom: 'Client Essai' })
    let cin = ''
    crmApi.getClient.mockImplementation(() => Promise.resolve({ data: { cin } }))
    crmApi.patchClient.mockImplementation((id, corps) => {
      cin = String(corps.cin).toUpperCase() // le serveur normalise
      return Promise.resolve({ data: { cin } })
    })
    await ouvrir()
    saisir()
    fireEvent.click(screen.getByTestId('lw-cin-ouvrir'))
    await avancer(50)
    fireEvent.change(screen.getByLabelText('CIN du client'), { target: { value: 'ab123456' } })
    fireEvent.click(screen.getByTestId('lw-cin-enregistrer'))
    await avancer(50)
    fireEvent.click(screen.getByTestId('lw-cin-ouvrir'))
    await avancer(50)
    expect(screen.getByLabelText('CIN du client').value).toBe('AB123456')
    await saisieSurvit()
  })

  it('« Le client a répondu » (lead au Froid)', async () => {
    poserServeur({ stage: COLD_STAGE })
    crmApi.recontacterLead.mockImplementation(() => {
      serveur = { ...serveur, stage: CONTACTED_STAGE }
      return Promise.resolve({ data: {} })
    })
    const rail = await ouvrir()
    saisir()
    fireEvent.click(within(rail).getByTestId('recontact-ouvrir'))
    fireEvent.click(screen.getByRole('radio', { name: 'Au téléphone' }))
    fireEvent.click(screen.getByTestId('recontact-envoyer'))
    await avancer(50)
    expect(screen.queryByTestId('recontact-ouvrir')).toBeNull() // l'étape relue n'est plus Froid
    await saisieSurvit()
  })
})
