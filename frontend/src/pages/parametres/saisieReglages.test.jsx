import { describe, it, expect, afterEach, vi } from 'vitest'
import { screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

/* Les quatre règles de saisie, une fois par écran : le bouton n'existe qu'après
   un changement, le refus se lit sous son champ, et un réglage changé
   entre-temps par quelqu'un d'autre demande quoi garder. */

const { api, crm, axios } = vi.hoisted(() => ({
  api: {
    getDocumentTemplates: vi.fn(), updateDocumentTemplates: vi.fn(),
    getStatutsEffective: vi.fn(), saveStatuts: vi.fn(),
    getTariffSettings: vi.fn(), updateTariffSettings: vi.fn(),
    getEmailTemplates: vi.fn(), saveEmailTemplates: vi.fn(),
    getTranslationOverrides: vi.fn(), saveTranslationOverrides: vi.fn(),
  },
  crm: { getMessageTemplates: vi.fn(), saveMessageTemplate: vi.fn() },
  axios: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))
vi.mock('../../api/parametresApi', () => ({ default: api }))
vi.mock('../../api/crmApi', () => ({ default: crm }))
vi.mock('../../api/axios', () => ({ default: axios }))
vi.mock('../../api/ventesApi', () => ({
  default: { getEmailConfig: () => Promise.resolve({ data: { configured: true } }) },
}))

import { ConfirmProvider } from '../../providers/ConfirmProvider'
import { I18nProvider } from '../../i18n'
import { ThemeProvider } from '../../design/ThemeProvider'
import { renderAvecAuth } from '../../test/renderAvecAuth'
import DocumentsSection from './DocumentsSection'
import StatutsSection from './StatutsSection'
import TarificationSection from './TarificationSection'
import EmailSection from './EmailSection'
import TraductionsSection from './TraductionsSection'
import MessageTemplatesCrmSection from './MessageTemplatesCrmSection'
import ModelesBrandesSection from './ModelesBrandesSection'

const afficher = (ui) => renderAvecAuth(
  <ConfirmProvider><I18nProvider><ThemeProvider>{ui}</ThemeProvider></I18nProvider></ConfirmProvider>,
  { role: 'admin', role_nom: null, permissions: [] }, { routeur: false })
const taper = (champ, value) => fireEvent.change(champ, { target: { value } })
const bouton = () => screen.queryByRole('button', { name: /^Enregistrer$/ })
const refus400 = (data) => Promise.reject({ response: { status: 400, data } })
const cliquer = async (nom) => fireEvent.click(await screen.findByRole('button', { name: nom }))

afterEach(() => { cleanup(); vi.resetAllMocks() })

/* `lire(texte)` fait servir `texte` comme valeur enregistrée ; `ecrit()` est
   l'espion d'écriture ; `envoi` est ce qui doit partir. */
async function quatreRegles({ lire, ecrit, champ, erreur, refus, envoi, args = (a) => a }) {
  const saisie = await champ()
  expect(bouton()).toBeNull()
  taper(saisie, 'Mon texte')
  expect(bouton()).not.toBeNull()
  taper(saisie, 'Lu')
  expect(bouton()).toBeNull()

  taper(saisie, 'Mon texte')
  ecrit.mockImplementationOnce(() => refus400(refus))
  fireEvent.click(bouton())
  expect(await screen.findByTestId(erreur)).toHaveTextContent('Refusé.')
  expect(saisie).toHaveValue('Mon texte')

  // Quelqu'un d'autre a changé le même réglage.
  lire('Autre texte')
  ecrit.mockClear()
  fireEvent.click(bouton())
  await cliquer('Ne pas enregistrer')
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Ne pas enregistrer' })).toBeNull())
  expect(ecrit).not.toHaveBeenCalled()
  expect(saisie).toHaveValue('Mon texte')

  ecrit.mockResolvedValue({ data: {} })
  fireEvent.click(bouton())
  await cliquer('Garder ma version')
  await waitFor(() => expect(ecrit).toHaveBeenCalledTimes(1))
  expect(args(ecrit.mock.calls[0])).toEqual(envoi)
}

const PREMIER = (appel) => appel[0]

describe('saisie des réglages : bouton, refus sous le champ, conflit', () => {
  it('Documents', async () => {
    const lire = (titre) => api.getDocumentTemplates.mockResolvedValue({ data: {
      cgv_titre: '', cgv_bullets: ['Puce'], cgv_par_mode: {}, bpa_titre: titre, version: 1 } })
    lire('Lu')
    afficher(<DocumentsSection />)
    await quatreRegles({
      lire, ecrit: api.updateDocumentTemplates, champ: () => screen.findByDisplayValue('Lu'),
      erreur: 'erreur-bpa_titre', refus: { bpa_titre: ['Refusé.'] },
      envoi: { bpa_titre: 'Mon texte' }, args: PREMIER,
    })
  })

  it('Statuts', async () => {
    const lire = (libelle) => api.getStatutsEffective.mockImplementation((domaine) => Promise.resolve({
      data: { results: domaine === 'sav'
        ? [{ cle: 'a', libelle, libelle_defaut: 'Ouvert', actif: true }] : [] } }))
    lire('Lu')
    afficher(<StatutsSection />)
    await quatreRegles({
      lire, ecrit: api.saveStatuts, champ: () => screen.findByLabelText('Libellé du statut a'),
      erreur: 'erreur-statuts', refus: { statuts: ['Refusé.'] },
      envoi: expect.anything(), args: (a) => a,
    })
    expect(JSON.stringify(api.saveStatuts.mock.calls[0])).toContain('Mon texte')
  })

  it('Tarification', async () => {
    const lire = (source) => api.getTariffSettings.mockResolvedValue({ data: {
      fiscalite_source: source, structure_tarif: 'tranches', amortissement_mode: 'aucun' } })
    lire('Lu')
    afficher(<TarificationSection />)
    await quatreRegles({
      lire, ecrit: api.updateTariffSettings, champ: () => screen.findByDisplayValue('Lu'),
      erreur: 'erreur-fiscalite_source', refus: { fiscalite_source: ['Refusé.'] },
      envoi: { fiscalite_source: 'Mon texte' }, args: PREMIER,
    })
  })

  it('E-mails', async () => {
    const lire = (sujet) => api.getEmailTemplates.mockResolvedValue({ data: { results: [{
      cle: 'envoi_devis', label: 'Envoi de devis', sujet, corps: 'Bonjour', sujet_defaut: sujet,
      corps_defaut: 'Bonjour', placeholders: [] }] } })
    lire('Lu')
    afficher(<EmailSection />)
    await quatreRegles({
      lire, ecrit: api.saveEmailTemplates, champ: () => screen.findByDisplayValue('Lu'),
      erreur: 'erreur-sujet', refus: { sujet: ['Refusé.'] },
      envoi: [{ cle: 'envoi_devis', sujet: 'Mon texte' }], args: PREMIER,
    })
  })

  it('Traductions', async () => {
    const lire = (v) => api.getTranslationOverrides.mockResolvedValue({
      data: { overrides: { fr: { 'common.save': v } } } })
    lire('Lu')
    afficher(<TraductionsSection />)
    await quatreRegles({
      lire, ecrit: api.saveTranslationOverrides,
      champ: () => screen.findByLabelText('Traduction Français de common.save'),
      erreur: 'erreur-fr:common.save', refus: { items: [{ value: ['Refusé.'] }] },
      envoi: [{ locale: 'fr', key: 'common.save', value: 'Mon texte' }], args: PREMIER,
    })
  })

  it('Modèles brandés', async () => {
    const lire = (nom) => axios.get.mockResolvedValue({ data: [
      { id: 7, kind: 'email', code: 'c', nom, sujet: '', corps: '', actif: true }] })
    lire('Lu')
    afficher(<ModelesBrandesSection />)
    fireEvent.click(await screen.findByRole('button', { name: 'Lu' }))
    await quatreRegles({
      lire, ecrit: axios.patch, champ: () => screen.getByPlaceholderText('Nom'),
      erreur: 'erreur-nom', refus: { nom: ['Refusé.'] },
      envoi: ['/core/branded-templates/7/', { nom: 'Mon texte' }],
    })
  })

  it('Modèles brandés : le refus de la création se lit sous son champ', async () => {
    axios.get.mockResolvedValue({ data: [] })
    axios.post.mockImplementation(() => refus400({ code: ['Refusé.'] }))
    afficher(<ModelesBrandesSection />)
    taper(await screen.findByPlaceholderText(/^Code d'usage/), 'c')
    taper(screen.getByPlaceholderText(/^Nom \(ex/), 'N')
    await cliquer(/Créer le modèle/)
    expect(await screen.findByTestId('erreur-code')).toHaveTextContent('Refusé.')
    expect(screen.getByPlaceholderText(/^Code d'usage/)).toHaveValue('c')
  })

  // Ici l'écran enregistre à la sortie du champ : pas de bouton.
  it('Messages CRM : refus sous le champ et conflit à la sortie du champ', async () => {
    const lire = (corps) => crm.getMessageTemplates.mockResolvedValue({ data: [
      { id: 3, nom: 'Relance', langue: 'fr', corps, archived: false }] })
    lire('Lu')
    afficher(<MessageTemplatesCrmSection />)
    const saisie = await screen.findByLabelText('Corps du message')
    crm.saveMessageTemplate.mockImplementationOnce(() => refus400({ corps: ['Refusé.'] }))
    taper(saisie, 'Mon texte')
    fireEvent.blur(saisie)
    expect(await screen.findByTestId('erreur-corps')).toHaveTextContent('Refusé.')
    expect(saisie).toHaveValue('Mon texte')

    lire('Autre texte')
    crm.saveMessageTemplate.mockClear()
    fireEvent.blur(saisie)
    await cliquer('Garder ma version')
    await waitFor(() => expect(crm.saveMessageTemplate).toHaveBeenCalledWith(3, { corps: 'Mon texte' }))

    // Renoncer : rien n'est écrit et le champ reprend la valeur enregistrée.
    const relue = await screen.findByDisplayValue('Autre texte')
    lire('Encore autre')
    crm.saveMessageTemplate.mockClear()
    taper(relue, 'Mon texte')
    fireEvent.blur(relue)
    await cliquer('Ne pas enregistrer')
    expect(await screen.findByDisplayValue('Encore autre')).toBeInTheDocument()
    expect(crm.saveMessageTemplate).not.toHaveBeenCalled()
  })
})
