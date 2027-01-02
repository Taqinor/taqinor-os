// Nouveau fichier car : l'assemblage bandeau, file, menu et groupes se juge fiche montée ; LeadWorkspace.test.jsx
// simule autrement l'API.
// L5F-215, 217, 218, 219, 225, 261 — la fiche assemblée : le bandeau, l'opposition au
// contact, la file de leads, le menu « ⋯ », les groupes de « Le reste de la fiche ».
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  assigneeReel, installerHooksLeadWorkspace, mockMatchMedia, ouvrirGroupe,
} from '../../../test/leadWorkspaceMocks'
import { renderLeadWorkspace } from '../../../test/leadWorkspaceHarness'
import RondPersonne from '../signes/RondPersonne'
import crmApi from '../../../api/crmApi'

vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: () => null }))
vi.mock('../../../api/recordsApi', async () => {
  const { default: vide } = (await import('../../../test/recordsApiVide')).recordsApiVide()
  return { default: { ...vide, getActivityTypes: vi.fn(() => Promise.resolve({ data: [] })) } }
})
vi.mock('../../../api/crmApi', async () => (await import('../../../test/leadWorkspaceMocks')).crmApiLeadWorkspace({
  villeStatut: vi.fn(() => Promise.resolve({ data: { statut: 'connue' } })),
  getLeadSalleVenteAnalytics: vi.fn(() => Promise.resolve({ data: null })),
}))

installerHooksLeadWorkspace()

const FICHE = {
  id: 1, nom: 'El Exemple', prenom: 'Yasmine', ville: 'Kénitra', stage: 'CONTACTED', is_archived: false,
  telephone: '0612345678', whatsapp: '', type_installation: 'residentiel', owner: 42, owner_nom: 'commercial1',
  devis: [{ id: 5, reference: 'DEV-2026-001', statut: 'envoye', total_ttc: '15000', date_creation: '2026-01-05' }],
}
const ADMIN = { role: 'admin', user: { id: 42, username: 'commercial1' } }
const ouvrir = async (surcharge = {}, props = {}) => {
  const lead = { ...FICHE, ...surcharge }
  crmApi.getLead.mockImplementation((id) => Promise.resolve({ data: { ...lead, id } }))
  const rendu = renderLeadWorkspace({ lead, ...props }, 42, ADMIN)
  await waitFor(() => expect(crmApi.getLead).toHaveBeenCalled())
  await screen.findByTestId('lw-identity-rail')
  return rendu
}
const bandeau = () => screen.getByTestId('lw-bandeau')
const GROUPES = () => [...document.querySelectorAll('button[data-groupe]')].map((b) => b.dataset.groupe)
const toutOuvrir = async () => { for (const cle of GROUPES()) await ouvrirGroupe(cle) }
const boutonsWhatsApp = () => [
  ...screen.queryAllByRole('button', { name: /whatsapp/i, hidden: true }),
  ...screen.queryAllByRole('menuitem', { name: /whatsapp/i, hidden: true }),
  ...document.querySelectorAll('a[href*="wa.me"], a[href*="whatsapp"]'),
]

describe('L5F-215 — le bandeau dit qui c’est et comment le joindre', () => {
  it('nom, ville, numéro écrit en clair, WhatsApp au même numéro, responsable', async () => {
    await ouvrir()
    const b = bandeau()
    expect(b).toHaveTextContent('El Exemple Yasmine')
    expect(b).toHaveTextContent('· Kénitra')
    expect(b.textContent.replace(/\u00a0|\u202f/g, ' ')).toContain('+212 6 12 34 56 78')
    expect(b).toHaveTextContent('WhatsApp au même numéro')
    expect(b).toHaveTextContent('suivie par')
  })

  it('un numéro WhatsApp différent est écrit', async () => {
    await ouvrir({ whatsapp: '0798765432' })
    expect(bandeau().textContent.replace(/\u00a0|\u202f/g, ' ')).toContain('WhatsApp +212 7 98 76 54 32')
    expect(bandeau()).not.toHaveTextContent('au même numéro')
  })

  it('le même numéro écrit autrement reste « au même numéro »', async () => {
    await ouvrir({ whatsapp: '+212612345678' })
    expect(bandeau()).toHaveTextContent('WhatsApp au même numéro')
  })

  it('« Appeler » s’atteint en un geste ; il n’y en a qu’un dans la page', async () => {
    await ouvrir()
    expect(await screen.findAllByRole('button', { name: 'Appeler' })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: 'WhatsApp' })).toHaveLength(1)
  })
})

describe('L5F-217 — « Ne plus contacter » se lit et se respecte', () => {
  it.each([['ordinateur', false], ['téléphone', true]])('%s : bandeau en haut, aucun bouton WhatsApp dans la page', async (_, mobile) => {
    mockMatchMedia(mobile)
    await ouvrir({ ne_plus_contacter: true })
    const alerte = await screen.findByTestId('lw-ne-plus-contacter')
    expect(alerte).toHaveTextContent('Ne plus contacter')
    // Avant les étapes, le panneau, le fil et la table.
    const haut = screen.getByTestId('lw-identity-rail').querySelector('.lw-haut')
    expect(alerte.compareDocumentPosition(haut) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await toutOuvrir()
    await screen.findAllByText('DEV-2026-001')
    await userEvent.click(within(bandeau()).getByRole('button', { name: "Plus d'actions", hidden: true }))
    await screen.findByRole('menu')
    expect(boutonsWhatsApp().map((b) => b.textContent)).toEqual([])
    expect(screen.getAllByRole('button', { name: /Appeler/, hidden: true }).length).toBeGreaterThan(0)
  })

  it('sans opposition : pas de bandeau, WhatsApp est là', async () => {
    await ouvrir()
    await screen.findByRole('button', { name: 'WhatsApp' })
    expect(screen.queryByTestId('lw-ne-plus-contacter')).toBeNull()
  })
})

describe('L5F-218 — la file de leads', () => {
  const FILE = [{ ...FICHE, id: 3 }, FICHE, { ...FICHE, id: 9 }]

  it('depuis une liste : rang juste et deux flèches actives', async () => {
    const onNavigateLead = vi.fn()
    await ouvrir({}, { leadsQueue: FILE, onNavigateLead })
    expect(document.querySelector('.lw-nav-pos')).toHaveTextContent('2 sur 3')
    fireEvent.click(screen.getByRole('button', { name: /Lead suivant/ }))
    await waitFor(() => expect(onNavigateLead).toHaveBeenCalledWith(FILE[2]))
  })

  it('sans liste (lien collé) : ni flèche ni rang', async () => {
    await ouvrir()
    expect(document.querySelector('.lw-nav')).toBeNull()
    expect(screen.queryByRole('button', { name: /Lead (suivant|précédent)/ })).toBeNull()
  })

  // L5F-269 — la même règle par la file du suivi (`fileSuivi`), pas seulement par celle de la liste.
  it.each([['de la liste', {}], ['du suivi', { fileSuivi: true }]])('une saisie en cours est enregistrée AVANT de changer de lead (file %s)', async (_file, props) => {
    const onNavigateLead = vi.fn()
    await ouvrir({}, { leadsQueue: FILE, onNavigateLead, ...props })
    await ouvrirGroupe('contact')
    fireEvent.change(document.querySelector('#lf-ville'), { target: { value: 'Rabat' } })
    fireEvent.click(screen.getByRole('button', { name: /Lead suivant/ }))
    await waitFor(() => expect(onNavigateLead).toHaveBeenCalled())
    expect(crmApi.updateLead).toHaveBeenCalledWith(1, { ville: 'Rabat' })
    expect(crmApi.updateLead.mock.invocationCallOrder[0]).toBeLessThan(onNavigateLead.mock.invocationCallOrder[0])
  })
})

describe('L5F-219 — les gestes rares sont dans « ⋯ »', () => {
  it('le menu porte tous les anciens choix et le réglage des raccourcis', async () => {
    await ouvrir()
    await userEvent.click(within(bandeau()).getByRole('button', { name: "Plus d'actions" }))
    const menu = await screen.findByRole('menu')
    for (const nom of ['Appeler', /Demander à l.assistant/, 'Envoyer un questionnaire', 'Convertir en client',
      'Relancer le suivi', 'Arrêter le suivi', 'Ne plus contacter', 'Archiver']) {
      expect(within(menu).getByRole('menuitem', { name: nom })).toBeInTheDocument()
    }
    expect(menu).toHaveTextContent(/raccourcis/i)
  })
})

describe('L5F-225 — « Le reste de la fiche » : un groupe déplie sa section', () => {
  it('tout ouvert, aucun `id` n’est écrit deux fois', async () => {
    await ouvrir({ type_installation: 'commercial' })
    await toutOuvrir()
    await screen.findAllByText('DEV-2026-001')
    const ids = [...document.querySelectorAll('[id]')].map((e) => e.id)
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
  })

  it('les groupes sont fermés à l’ouverture et écrivent leur compte', async () => {
    await ouvrir()
    for (const b of document.querySelectorAll('button[data-groupe]')) expect(b).toHaveAttribute('aria-expanded', 'false')
    expect(document.querySelector('[data-groupe="contact"]')).toHaveTextContent(/\d+ \/ \d+/)
  })

  it('un refus du serveur sur un champ ouvre son groupe', async () => {
    await ouvrir()
    await ouvrirGroupe('contact')
    crmApi.updateLead.mockRejectedValue({ response: { status: 400, data: { email: ['Adresse invalide.'] } } })
    fireEvent.change(document.querySelector('#lf-email'), { target: { value: 'x@' } })
    fireEvent.click(document.querySelector('[data-groupe="contact"]'))
    await waitFor(() => expect(document.querySelector('[data-groupe="contact"]')).toHaveAttribute('aria-expanded', 'true'), { timeout: 5000 })
    expect(document.querySelector('[data-groupe="contact"]')).toHaveTextContent('à corriger')
  })
})

describe('L5F-261 — le rond et « Annuler »', () => {
  it('le rond du bandeau est celui de la liste, en grand ; « moi » est marqué', async () => {
    assigneeReel.current = true
    try {
      await ouvrir()
      const rond = bandeau().querySelector('.sg-rond')
      const { container } = render(<RondPersonne nom="El Exemple Yasmine" />) // celui de la liste
      expect(rond.style.background).toBe(container.firstChild.style.background)
      expect(rond.style.width).toBe('40px')
      expect(bandeau().querySelector('.sg-rond-moi')).not.toBeNull()
    } finally { assigneeReel.current = false }
  })

  it('après un changement d’étape, « Annuler » n’est pas dans le bandeau', async () => {
    const onAction = crmApi.updateLead
    onAction.mockImplementation((id, corps) => Promise.resolve({ data: { ...FICHE, ...corps } }))
    await ouvrir()
    await userEvent.click(document.querySelector('.lw-etapes__changer'))
    await userEvent.click((await screen.findAllByRole('menuitem')).find((m) => /Devis envoyé/.test(m.textContent)))
    await waitFor(() => expect(onAction).toHaveBeenCalled())
    expect(within(bandeau()).queryByRole('button', { name: /Annuler/ })).toBeNull()
  })
})
