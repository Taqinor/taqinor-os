// Nouveau fichier car : PanneauAction est un composant neuf qui branche les gestes du suivi ; il a ses propres
// doublures d'API.
// L5F-258/259 — le panneau « Prochaine action » de la fiche : il pose le
// composant du suivi et branche les gestes de la fiche.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, render, screen, waitFor, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/crmApi', async () => (await import('../../../test/cadenceFriseMocks')).crmApiFrise({
  getMessageTemplates: vi.fn(),
  renderMessageTemplate: vi.fn(),
  logInteraction: vi.fn(() => Promise.resolve({ data: {} })),
  journaliserDiscussionOuverte: vi.fn(() => Promise.resolve({ data: {} })),
  getMotifsPerte: vi.fn(() => Promise.resolve({ data: [] })),
}))
vi.mock('../../../lib/toast', async (orig) => ({ ...(await orig()), toastError: vi.fn() }))

import crmApi from '../../../api/crmApi'
import PanneauAction from './PanneauAction'
import { CONTACTED_STAGE } from '../stages'

const MODELE = exempleContrat('crm', 'relance_etape_v2').results[0]
const etape = (plus = {}) => ({
  ...MODELE, id: 11, lead: 7, lead_nom: 'Yasmine El Exemple', lead_telephone: '0600000001',
  lead_whatsapp: '0600000001', statut: 'a_faire', canal: 'appel', overdue: true, jours_ouvres_retard: 2,
  due_date: '2026-12-28', due_at: '2026-12-28T18:30:00Z', rappel_convenu_le: null, ...plus,
})
const servir = (...etapes) => crmApi.getRelanceEtapesLead.mockResolvedValue({ data: { results: etapes } })
const rendre = (props = {}) => render(
  <PanneauAction leadId={7} prenom="Yasmine" nom="El Exemple" telephone="0600000001" {...props} />,
)
const titre = () => screen.findByRole('heading', { level: 2, name: /Rappeler Yasmine/ })

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-30T10:00:00Z')); servir(etape()) })
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers() })

describe('L5F-258 le panneau', () => {
  it('« Rappeler <prénom> » (dans un bdi), puis le retard servi et la date en clair', async () => {
    const { container } = rendre()
    const h = await titre()
    expect(h.querySelector('bdi')).toHaveTextContent('Yasmine')
    expect(container.querySelector('.cs-action__retard')).toHaveTextContent(
      'En retard de 2 jours ouvrés · prévu lundi 28 décembre à 18:30')
    expect(crmApi.getRelanceEtapesLead).toHaveBeenCalledWith(7)
  })

  it('lead signé : le titre est le libellé du plan servi, pas « Rappeler <prénom> »', async () => {
    servir(etape({ libelle: 'Confirmer la signature et la suite' }))
    rendre({ signe: true })
    await screen.findByRole('heading', { level: 2, name: 'Confirmer la signature et la suite' })
    expect(screen.queryByText(/Rappeler/)).toBeNull()
  })

  it('un seul élément or plein : « Appeler », qui ouvre la fenêtre d’appel de la fiche', async () => {
    const ecoute = vi.fn()
    window.addEventListener('lw:open-appel', ecoute)
    const { container } = rendre()
    await titre()
    const dores = container.querySelectorAll('.cs-action__principal--dore')
    expect(dores).toHaveLength(1)
    expect(dores[0]).toHaveTextContent('Appeler')
    fireEvent.click(dores[0])
    expect(ecoute.mock.calls[0][0].detail).toEqual({ leadId: 7 })
    window.removeEventListener('lw:open-appel', ecoute)
  })

  it('rien de prévu : son dessin, « Appeler » reste offert', async () => {
    servir()
    const { container } = rendre()
    expect(await screen.findByRole('heading', { name: 'Rien de prévu' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Appeler/ })).toBeInTheDocument()
    expect(container.querySelector('.cs-action__retard')).toBeNull()
  })

  it('« ne plus contacter » : son dessin, « Appeler » reste (L5F-217)', async () => {
    servir()
    rendre({ nePlusContacter: true })
    expect(await screen.findByText('Ne plus contacter')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Appeler/ })).toBeEnabled()
    expect(screen.queryByRole('button', { name: /WhatsApp/ })).toBeNull()
  })

  it('sans numéro : aucun bouton mort, la raison est écrite', async () => {
    rendre({ telephone: '' })
    await titre()
    expect(screen.queryByRole('button', { name: /^Appeler/ })).toBeNull()
    expect(screen.getByText('Aucun numéro sur cette fiche')).toBeInTheDocument()
  })

  it('lecture en échec : le panneau le dit et propose de réessayer', async () => {
    crmApi.getRelanceEtapesLead.mockRejectedValueOnce(new Error('boom'))
    rendre()
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    await titre()
  })

  it('relit quand reloadToken change ; rien sans lead', async () => {
    const { rerender } = rendre({ reloadToken: 0 })
    await titre()
    rerender(<PanneauAction leadId={7} prenom="Yasmine" telephone="0600000001" reloadToken={1} />)
    await waitFor(() => expect(crmApi.getRelanceEtapesLead).toHaveBeenCalledTimes(2))
    cleanup()
    const { container } = render(<PanneauAction leadId={null} />)
    expect(container).toBeEmptyDOMElement()
  })
})

const geste = (nom) => screen.getByRole('button', { name: nom })
const NOMS = [/^Appeler/, /^WhatsApp/, /^Message préparé/, /^Fait/, /^Reporter/, /^Sauter/, /^Script d’appel/]

describe('L5F-259 les sept gestes', () => {
  const ouvrir = async (nom, props) => {
    rendre(props)
    await titre()
    fireEvent.click(geste(nom))
    return screen.findByRole('dialog')
  }

  it('sept boutons, un seul or plein, WhatsApp sans vert plein', async () => {
    const { container } = rendre()
    await titre()
    for (const nom of NOMS) expect(geste(nom)).toBeEnabled()
    expect(container.querySelectorAll('.cs-action__principal--dore')).toHaveLength(1)
    expect(geste(/^WhatsApp/).className).not.toMatch(/principal|dore/)
  })

  it('WhatsApp : le même événement que le rail', async () => {
    const ecoute = vi.fn()
    window.addEventListener('lw:open-whatsapp', ecoute)
    rendre()
    await titre()
    fireEvent.click(geste(/^WhatsApp/))
    expect(ecoute).toHaveBeenCalledTimes(1)
    window.removeEventListener('lw:open-whatsapp', ecoute)
  })

  it('étape WhatsApp : WhatsApp ouvre le message de l’étape, comme la ligne de suivi', async () => {
    servir(etape({ canal: 'whatsapp', libelle: 'Message J+2' }))
    crmApi.getRelanceEtapeMessage.mockResolvedValue({ data: { message: 'Bonjour', wa_url: 'https://wa.me/1' } })
    rendre()
    fireEvent.click(await screen.findByRole('button', { name: /^WhatsApp/ }))
    await waitFor(() => expect(crmApi.getRelanceEtapeMessage).toHaveBeenCalled())
  })

  it('Fait : le panneau de réponses de la ligne, en 1 clic', async () => {
    const d = await ouvrir(/^Fait/)
    await waitFor(() => expect(within(d).getByRole('button', { name: 'Confirmer' })).toBeInTheDocument())
  })

  it('Reporter : le panneau de report, puis l’appel d’API existant et onChanged', async () => {
    const onChanged = vi.fn()
    const d = await ouvrir(/^Reporter/, { onChanged })
    const date = await within(d).findByLabelText('Reporter au')
    fireEvent.change(date, { target: { value: '2027-01-08' } })
    fireEvent.click(within(d).getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(crmApi.reporterRelanceEtape).toHaveBeenCalled())
    expect(crmApi.reporterRelanceEtape.mock.calls[0][0]).toBe(11)
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith('reporter'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(crmApi.getRelanceEtapesLead).toHaveBeenCalledTimes(2))
  })

  it('Sauter : confirmation de la ligne, puis l’appel d’API existant', async () => {
    const onChanged = vi.fn()
    const d = await ouvrir(/^Sauter/, { onChanged })
    await within(d).findByTestId('suite-sauter')
    fireEvent.click(within(d).getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(crmApi.marquerRelanceEtapeSautee).toHaveBeenCalled())
    expect(crmApi.marquerRelanceEtapeSautee.mock.calls[0][0]).toBe(11)
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith('sauter'))
  })

  it('Script d’appel : le panneau d’appel guidé de l’étape', async () => {
    const d = await ouvrir(/^Script d’appel/)
    expect(await within(d).findByRole('button', { name: /Composer le numéro/ })).toBeInTheDocument()
  })

  it('Message préparé : la liste des modèles existants', async () => {
    crmApi.getMessageTemplates.mockResolvedValue({ data: [{ id: 3, nom: 'Relance devis', corps: 'Bonjour', langue: 'fr' }] })
    const d = await ouvrir(/^Message préparé/)
    expect(await within(d).findByRole('button', { name: 'Relance devis' })).toBeInTheDocument()
  })

  it('étape à venir : Fait et Sauter grisés, comme sur la ligne', async () => {
    servir(etape({ due_date: '2027-01-05', due_at: '2027-01-05T10:00:00Z', overdue: false }))
    rendre()
    await titre()
    expect(geste(/^Fait/)).toBeDisabled()
    expect(geste(/^Sauter/)).toBeDisabled()
    expect(geste(/^Reporter/)).toBeEnabled()
  })

  it('« ne plus contacter » : ni WhatsApp, ni Message préparé, ni script', async () => {
    servir(etape({ lead_ne_plus_contacter: true }))
    rendre({ nePlusContacter: true })
    await titre()
    for (const nom of [/^WhatsApp/, /^Message préparé/, /^Script/]) {
      expect(screen.queryByRole('button', { name: nom })).toBeNull()
    }
    expect(geste(/^Reporter/)).toBeEnabled()
  })

  // Essai 5 — sans étape ouverte, la fiche dit la même prochaine action que la liste (étape, activité, date de relance).
  it('sans étape ouverte : la règle de la liste, un rappel dépassé se dit « Rappeler · en retard »', async () => {
    servir()
    const { container } = rendre({ lead: { id: 7, stage: CONTACTED_STAGE, relance_date: '2026-12-28', jours_ouvres_retard: 2 } })
    expect(await screen.findByRole('heading', { level: 2, name: 'Rappeler' })).toBeInTheDocument()
    expect(container.querySelector('.cs-action__retard')).toHaveTextContent('En retard de 2 jours ouvrés · 28 déc.')
    expect(container.querySelector('.cs-action__retard .lw-action__tard')).not.toBeNull()
    expect(screen.queryByText('Rien de prévu')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Fait/ })).toBeNull()
  })

  it('sans étape ouverte : l’activité planifiée à venir donne son résumé et sa date ; sans rien, « Rien de prévu »', async () => {
    servir()
    const { container, unmount } = rendre({ lead: {
      id: 7, stage: CONTACTED_STAGE, next_activity: { summary: 'Envoyer la facture', due_date: '2027-01-04', state: 'planned' },
    } })
    expect(await screen.findByRole('heading', { level: 2, name: 'Envoyer la facture' })).toBeInTheDocument()
    expect(container.querySelector('.cs-action__retard')).toHaveTextContent('Lun. 4 janv.')
    expect(container.querySelector('.lw-action__tard')).toBeNull()
    unmount()
    rendre({ lead: { id: 7, stage: CONTACTED_STAGE } })
    expect(await screen.findByRole('heading', { name: 'Rien de prévu' })).toBeInTheDocument()
  })

  it('rien de prévu : Appeler, WhatsApp, Message préparé et le script', async () => {
    servir()
    const ecoute = vi.fn()
    window.addEventListener('lw:open-appel', ecoute)
    rendre()
    await screen.findByRole('heading', { name: 'Rien de prévu' })
    expect(screen.queryByRole('button', { name: /^Fait/ })).toBeNull()
    fireEvent.click(geste(/^Script d’appel/))
    expect(ecoute).toHaveBeenCalledTimes(1)
    window.removeEventListener('lw:open-appel', ecoute)
  })

  it('compact : Appeler et WhatsApp sont à la barre du pouce', async () => {
    const { container } = rendre({ compact: true })
    await titre()
    expect(screen.queryByRole('button', { name: /^Appeler/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^WhatsApp/ })).toBeNull()
    for (const nom of NOMS.slice(2)) expect(geste(nom)).toBeEnabled()
    expect(container.querySelector('.lw-action--compact')).not.toBeNull()
  })
})

describe('L5F-258 la feuille de la fiche', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/styles/lead/103-fiche-action.css'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')

  it('aucune couleur ni ombre écrite sur place ; bouton or de 52 px', () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|\b(white|black)\b/)
    for (const [, ombre] of css.matchAll(/box-shadow:([^;}]+)/g)) expect(ombre).toMatch(/var\(--/)
    expect(css).toMatch(/\.cs-action__principal[^{]*\{[^}]*min-height:\s*52px/)
  })
})

describe('« Fait » et « Sauter » grisés disent pourquoi', () => {
  const raisons = () => ['Fait', 'Sauter'].map((nom) => {
    const bouton = screen.getByRole('button', { name: nom })
    return [bouton.disabled, document.getElementById(bouton.getAttribute('aria-describedby'))?.textContent ?? null]
  })

  it('étape à venir : la phrase visible nomme le jour et ce qui reste possible', async () => {
    servir(etape({ overdue: false, due_date: '2027-01-12', due_at: '2027-01-12T10:00:00Z' }))
    rendre()
    await titre()
    const phrase = '« Fait » et « Sauter » attendent le jour prévu (mardi 12 janvier 2027). « Reporter » change la date.'
    await waitFor(() => expect(raisons()).toEqual([[true, phrase], [true, phrase]]))
    expect(screen.getByText(phrase)).toBeVisible()
  })

  it('étape du jour : aucune phrase', async () => {
    servir(etape())
    rendre()
    await titre()
    expect(raisons()).toEqual([[false, null], [false, null]])
  })
})

describe('L5F-268 — l’étape nommée par l’adresse du suivi', () => {
  const principale = etape({ libelle: 'Appel en retard' })
  const nommee = etape({
    id: 12, canal: 'whatsapp', libelle: 'Envoyer les photos du chantier', overdue: false, jours_ouvres_retard: 0,
    due_date: '2026-12-30', due_at: '2026-12-30T18:00:00Z',
  })
  const ouvrir = (adresse) => render(
    <MemoryRouter initialEntries={[adresse]}>
      <PanneauAction leadId={7} prenom="Yasmine" telephone="0600000001" />
    </MemoryRouter>,
  )
  const montre = (nom) => screen.findByRole('heading', { level: 2, name: nom })
  const NOTE = /déjà traitée/

  it('adresse complète : le panneau montre cette étape, pas la plus en retard', async () => {
    servir(principale, nommee)
    ouvrir('/crm/relances?lead=7&file=suivi&etape=12')
    await montre('Envoyer les photos du chantier')
    expect(screen.queryByText(NOTE)).toBeNull()
  })

  it('étape déjà traitée : l’étape courante est montrée, et la fiche le dit', async () => {
    servir(principale, { ...nommee, statut: 'fait' })
    ouvrir('/crm/relances?lead=7&file=suivi&etape=12')
    await montre(/Rappeler Yasmine/)
    expect(screen.getByText(NOTE)).toBeInTheDocument()
  })

  it.each([
    ['étape d’un autre lead', '?lead=7&file=suivi&etape=99'],
    ['adresse d’un autre lead', '?lead=8&file=suivi&etape=12'],
    ['sans `file=suivi`', '?lead=7&etape=12'],
    ['sans paramètres', ''],
  ])('%s : ignorée, rien ne change', async (_cas, requete) => {
    servir(principale, nommee)
    ouvrir(`/crm/relances${requete}`)
    await montre(/Rappeler Yasmine/)
    expect(screen.queryByText(NOTE)).toBeNull()
  })
})
