import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { documentContrat } from '../../test/fixtures/contractSamples'
import { polyfillResizeObserver } from '../../test/selectNatif'

// D16 — écran « Envois programmés ». Les charges utiles viennent des contrats
// PACT10 `rapports_programmes.json` et `envois_rapports.json`.
vi.mock('../../api/reportingApi', () => ({
  default: {
    listSavedReports: vi.fn(),
    createSavedReport: vi.fn(),
    updateSavedReport: vi.fn(),
    deleteSavedReport: vi.fn(),
    couperPartageSavedReport: vi.fn(),
    envoyerMaintenant: vi.fn(),
    apercuEnvoi: vi.fn(),
    listDestinataires: vi.fn(),
    listAnciensEnvois: vi.fn(),
    listCiblesTableaux: vi.fn(),
    listCiblesRequetes: vi.fn(),
    listRapportDefinitions: vi.fn(),
    listEnvoisRapports: vi.fn(),
  },
}))

import reportingApi from '../../api/reportingApi'
import EnvoisProgrammesPage from './EnvoisProgrammesPage'
import {
  CANAUX, SCHEDULES, STATUTS, TARGET_KINDS,
} from './envoisProgrammesChoix'

beforeAll(polyfillResizeObserver)

const CONTRAT_RAPPORTS = documentContrat('reporting', 'rapports_programmes')
const CONTRAT_ENVOIS = documentContrat('reporting', 'envois_rapports')
const RAPPORT = CONTRAT_RAPPORTS.exemple
const ENVOI = CONTRAT_ENVOIS.exemple
const ECHEC = { ...ENVOI, statut: 'echec', statut_label: 'Échec' }

const page = (results) => ({ data: { count: results.length, next: null, previous: null, results } })
const COLLEGUES = [
  { id: 1, nom: 'Direction Test', email: 'direction@exemple.ma', telephone: '' },
  { id: 2, nom: 'Nadia Test', email: 'nadia@exemple.ma', telephone: '0612345678' },
]

const preparerMocks = () => {
  Object.values(reportingApi).forEach((fn) => fn.mockReset())
  reportingApi.listSavedReports.mockResolvedValue(page([RAPPORT]))
  reportingApi.listEnvoisRapports.mockResolvedValue(page([ENVOI]))
  reportingApi.createSavedReport.mockResolvedValue({ data: RAPPORT })
  reportingApi.updateSavedReport.mockResolvedValue({ data: RAPPORT })
  reportingApi.deleteSavedReport.mockResolvedValue({})
  reportingApi.envoyerMaintenant.mockResolvedValue({ data: { envois: [{ ...ENVOI, statut: 'envoye' }] } })
  reportingApi.apercuEnvoi.mockResolvedValue({
    data: {
      prochain_envoi: '2026-11-02T08:00:00+01:00',
      periode_du: '2026-10-26',
      periode_au: '2026-11-01',
      email_configure: true,
      whatsapp_configure: true,
    },
  })
  reportingApi.listDestinataires.mockResolvedValue({ data: COLLEGUES })
  reportingApi.listAnciensEnvois.mockResolvedValue({ data: [] })
  reportingApi.listCiblesTableaux.mockResolvedValue({ data: [{ id: 31, titre: 'Direction hebdo' }] })
  reportingApi.listCiblesRequetes.mockResolvedValue({ data: [] })
  reportingApi.listRapportDefinitions.mockResolvedValue(page([{ id: 5, titre: 'Devis par ville' }]))
}

const ouvrirPanneau = async () => {
  render(<EnvoisProgrammesPage />)
  await screen.findByTestId(`envoi-programme-${RAPPORT.id}`)
  await userEvent.click(screen.getByRole('button', { name: /Programmer un envoi/ }))
  await screen.findByTestId('envoi-form-carte')
}

const programmer = () => userEvent.click(screen.getByRole('button', { name: 'Programmer' }))

describe('EnvoisProgrammesPage (D16)', () => {
  beforeEach(preparerMocks)
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('égale ses choix à la section « choix » du contrat', () => {
    expect(TARGET_KINDS).toEqual(CONTRAT_RAPPORTS.choix.target_kind)
    expect(SCHEDULES).toEqual(CONTRAT_RAPPORTS.choix.schedule)
    expect(CANAUX).toEqual(CONTRAT_RAPPORTS.choix.canal)
    expect(STATUTS).toEqual(CONTRAT_ENVOIS.choix.statut)
  })

  it('liste : période à venir, rythme en mots, collègue par son nom', async () => {
    render(<EnvoisProgrammesPage />)

    const ligne = await screen.findByTestId(`envoi-programme-${RAPPORT.id}`)
    expect(within(ligne).getByText('Ventes du lundi')).toBeInTheDocument()
    expect(ligne).toHaveTextContent('chaque lundi à 8 h')
    expect(ligne).toHaveTextContent('Direction Test')
    expect(ligne).toHaveTextContent('Prochain : du 26')
    expect(ligne).toHaveTextContent('Jamais envoyé')
    expect(ligne.textContent).not.toContain('—')
    expect(screen.getByText('1 envoi programmé')).toBeInTheDocument()
  })

  it('un échec montre son motif, prévient et se renvoie', async () => {
    reportingApi.listSavedReports.mockResolvedValue(page([{
      ...RAPPORT, dernier_envoi: { ...ECHEC, periode_du: '2026-10-19', periode_au: '2026-10-25' },
    }]))
    render(<EnvoisProgrammesPage />)

    const ligne = await screen.findByTestId(`envoi-programme-${RAPPORT.id}`)
    expect(within(ligne).getByText('Échec')).toBeInTheDocument()
    expect(ligne).toHaveTextContent('Backend email injoignable.')
    expect(ligne).toHaveTextContent('Période : du 19')
    await userEvent.click(within(ligne).getByRole('button', { name: 'Renvoyer' }))
    await waitFor(() => expect(reportingApi.envoyerMaintenant).toHaveBeenCalledWith(RAPPORT.id))
    await waitFor(() => expect(reportingApi.listSavedReports).toHaveBeenCalledTimes(2))
  })

  it('R1 : sans droit sur cet envoi, ni envoyer, ni renvoyer, ni modifier, ni supprimer', async () => {
    reportingApi.listSavedReports.mockResolvedValue(page([{
      ...RAPPORT, peut_modifier: false, peut_envoyer: false, dernier_envoi: null,
    }]))
    render(<EnvoisProgrammesPage />)
    const ligne = await screen.findByTestId(`envoi-programme-${RAPPORT.id}`)
    // Le serveur ne lui sert pas l'historique : ni bouton, ni « Jamais envoyé » inventé.
    expect(ligne).toHaveTextContent('Visible par qui a créé l’envoi')
    expect(ligne).not.toHaveTextContent('Jamais envoyé')
    for (const nom of [/^Historique/, /Envoyer maintenant/, 'Renvoyer', /^Modifier/, /^Supprimer/]) {
      expect(within(ligne).queryByRole('button', { name: nom })).toBeNull()
    }
  })

  it('R8 : seul un envoi parti dit « Parti le »', async () => {
    reportingApi.listEnvoisRapports.mockResolvedValue(page([
      { ...ENVOI, id: 1, statut: 'envoye', statut_label: 'Envoyé', erreur: '' },
      { ...ENVOI, id: 2, statut: 'non_configure', statut_label: 'Canal non configuré', erreur: 'aucun message envoyé.' },
    ]))
    render(<EnvoisProgrammesPage />)
    await screen.findByTestId(`envoi-programme-${RAPPORT.id}`)
    await userEvent.click(screen.getByRole('button', { name: 'Historique de Ventes du lundi' }))
    expect(await screen.findByTestId('envoi-1')).toHaveTextContent('Parti le 26')
    expect(screen.getByTestId('envoi-2')).toHaveTextContent('Essai du 26')
    expect(screen.getByTestId('envoi-2')).not.toHaveTextContent('Parti le')
  })

  it('R7 : l’avertissement parle du canal choisi', async () => {
    const apercu = (email, whatsapp) => reportingApi.apercuEnvoi.mockResolvedValue({
      data: {
        prochain_envoi: '2026-11-02T08:00:00+01:00', periode_du: '2026-10-26', periode_au: '2026-11-01',
        email_configure: email, whatsapp_configure: whatsapp,
      },
    })
    apercu(false, true)
    await ouvrirPanneau()
    await userEvent.selectOptions(screen.getByLabelText(/Rapport à envoyer/), 'sales')
    expect(await screen.findByText(/envoi par e-mail n'est pas configuré/)).toBeInTheDocument()
    expect(screen.getByText(/L'e-mail écrit la période/)).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Canal'), 'whatsapp')
    expect(screen.queryByText(/n'est pas configuré/)).toBeNull()
    expect(screen.queryByText(/L'e-mail écrit/)).toBeNull()
    expect(screen.getByText(/Le message WhatsApp porte un lien/)).toBeInTheDocument()
    cleanup()
    apercu(true, false)
    await ouvrirPanneau()
    await userEvent.selectOptions(screen.getByLabelText(/Rapport à envoyer/), 'sales')
    await userEvent.selectOptions(screen.getByLabelText('Canal'), 'whatsapp')
    expect(await screen.findByText(/envoi par WhatsApp n'est pas configuré/)).toBeInTheDocument()
  })

  it('« Envoyer maintenant » lance l’envoi puis recharge la liste', async () => {
    render(<EnvoisProgrammesPage />)
    await screen.findByTestId(`envoi-programme-${RAPPORT.id}`)

    await userEvent.click(screen.getByRole('button', { name: /Envoyer maintenant/ }))
    await waitFor(() => expect(reportingApi.envoyerMaintenant).toHaveBeenCalledWith(RAPPORT.id))
    await waitFor(() => expect(reportingApi.listSavedReports).toHaveBeenCalledTimes(2))
  })

  it('l’historique d’une ligne : ses envois, et dit quand il y en a plus', async () => {
    reportingApi.listEnvoisRapports.mockResolvedValue({
      data: { count: 130, next: 'http://x/?page=2', previous: null, results: [ENVOI] },
    })
    render(<EnvoisProgrammesPage />)
    await screen.findByTestId(`envoi-programme-${RAPPORT.id}`)
    expect(reportingApi.listEnvoisRapports).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Historique de Ventes du lundi' }))
    expect(await screen.findByTestId('envois-suite')).toHaveTextContent('sur 130')
    expect(screen.getByTestId(`envoi-${ENVOI.id}`)).toHaveTextContent('Backend email injoignable.')
    expect(reportingApi.listEnvoisRapports)
      .toHaveBeenCalledWith({ saved_report: RAPPORT.id, page_size: 5 })
  })

  it('anciens envois : montrés en lecture seule', async () => {
    reportingApi.listAnciensEnvois.mockResolvedValue({
      data: [{
        id: 4, titre: 'Ancien suivi', rythme: 'Hebdomadaire',
        destinataires: ['Direction Test'], dernier_statut: '', derniere_execution_le: null,
      }],
    })
    render(<EnvoisProgrammesPage />)

    const bloc = await screen.findByTestId('anciens-envois')
    expect(bloc).toHaveTextContent('Ancien suivi')
    expect(within(bloc).getByText('ancien envoi')).toBeInTheDocument()
    expect(within(bloc).queryByRole('button')).not.toBeInTheDocument()
  })

  it('état vide expliqué, sans tableau', async () => {
    reportingApi.listSavedReports.mockResolvedValue(page([]))
    render(<EnvoisProgrammesPage />)

    expect(await screen.findByText('Aucun envoi programmé')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Programmer un envoi' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('état d’erreur de chargement avec Réessayer', async () => {
    reportingApi.listSavedReports.mockRejectedValueOnce(new Error('boom'))
    render(<EnvoisProgrammesPage />)

    expect(await screen.findByText('Chargement impossible')).toBeInTheDocument()
    expect(screen.queryByText('Aucun envoi programmé')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId(`envoi-programme-${RAPPORT.id}`)).toBeInTheDocument()
  })

  it('crée un envoi : rapport par son nom, collègue coché, aperçu du premier envoi', async () => {
    await ouvrirPanneau()
    await screen.findByRole('option', { name: 'Devis par ville' })

    await userEvent.selectOptions(screen.getByLabelText(/Rapport à envoyer/), 'rapport:5')
    await userEvent.type(screen.getByLabelText(/Nom de l'envoi/), 'Villes')
    await userEvent.selectOptions(screen.getByLabelText('Rythme'), 'monthly')
    await userEvent.selectOptions(screen.getByLabelText(/Heure/), '7')
    await userEvent.selectOptions(screen.getByLabelText('Jour du mois'), '15')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Nadia Test' }))
    expect(await screen.findByTestId('envoi-apercu'))
      .toHaveTextContent(/Le premier envoi partira le .* et couvrira du 26.* au /)
    await programmer()

    await waitFor(() => expect(reportingApi.createSavedReport).toHaveBeenCalledWith({
      name: 'Villes',
      target_kind: 'rapport',
      cible_id: 5,
      schedule: 'monthly',
      heure_envoi: 7,
      jour_du_mois: 15,
      canal: 'email',
      recipients: 'nadia@exemple.ma',
      destinataires_whatsapp: '',
    }))
    await waitFor(() => expect(reportingApi.listSavedReports).toHaveBeenCalledTimes(2))
    expect(screen.queryByTestId('envoi-form-carte')).not.toBeInTheDocument()
  })

  it('sans rapport choisi, rien n’est envoyé au serveur', async () => {
    await ouvrirPanneau()
    await programmer()

    expect(screen.getByText('Choisissez le rapport à envoyer.')).toBeInTheDocument()
    expect(reportingApi.createSavedReport).not.toHaveBeenCalled()
  })

  it('ADRG158 — sans stock_export, l’option Stock est grisée et motivée ; avec, elle est choisissable', async () => {
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    for (const [permissions, nom, grise] of [
      [['reporting_voir'], "Stock (droit d'export du stock requis)", true],
      [['reporting_voir', 'stock_export'], 'Stock', false],
    ]) {
      const store = configureStore({ reducer: { auth: (s = { role: 'responsable', permissions }) => s } })
      render(<Provider store={store}><EnvoisProgrammesPage /></Provider>)
      await screen.findByTestId(`envoi-programme-${RAPPORT.id}`)
      await userEvent.click(screen.getByRole('button', { name: /Programmer un envoi/ }))
      expect((await screen.findByRole('option', { name: nom })).disabled).toBe(grise)
      cleanup()
    }
  })

  it('affiche l’erreur du serveur SOUS le champ fautif et garde le panneau', async () => {
    reportingApi.createSavedReport.mockRejectedValue({
      response: { status: 400, data: { name: ['Ce champ ne peut être vide.'] }, headers: {} },
    })
    await ouvrirPanneau()
    await userEvent.selectOptions(screen.getByLabelText(/Rapport à envoyer/), 'sales')
    await programmer()

    const champ = screen.getByLabelText(/Nom de l'envoi/)
    await waitFor(() => expect(champ).toHaveAttribute('aria-invalid', 'true'))
    expect(champ.closest('div')).toHaveTextContent('Ce champ ne peut être vide.')
    expect(screen.getByTestId('envoi-form-carte')).toBeInTheDocument()
  })

  it('canal WhatsApp : seuls les collègues qui ont un numéro, et un numéro inconnu est retiré', async () => {
    reportingApi.listSavedReports.mockResolvedValue(page([{
      ...RAPPORT, canal: 'whatsapp', recipients: '', destinataires_whatsapp: '+212 6 12 34 56 78, +33612345678',
    }]))
    render(<EnvoisProgrammesPage />)
    expect(await screen.findByTestId(`envoi-programme-${RAPPORT.id}`)).toHaveTextContent('Nadia Test, +33612345678')
    await userEvent.click(screen.getByRole('button', { name: 'Modifier Ventes du lundi' }))
    expect(screen.getByRole('checkbox', { name: 'Nadia Test' })).toBeChecked()
    expect(screen.queryByRole('checkbox', { name: 'Direction Test' })).not.toBeInTheDocument()
    expect(screen.getByText(/sera retiré à l'enregistrement : \+33612345678/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(reportingApi.updateSavedReport).toHaveBeenCalledTimes(1))
    expect(reportingApi.updateSavedReport.mock.calls[0][1].destinataires_whatsapp).toBe('+212 6 12 34 56 78')
  })

  it('canal WhatsApp : coche un collègue, son numéro part', async () => {
    await ouvrirPanneau()
    await userEvent.selectOptions(screen.getByLabelText(/Rapport à envoyer/), 'dashboard:31')
    await userEvent.selectOptions(screen.getByLabelText('Canal'), 'whatsapp')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Nadia Test' }))
    await programmer()

    await waitFor(() => expect(reportingApi.createSavedReport).toHaveBeenCalled())
    expect(reportingApi.createSavedReport.mock.calls[0][0]).toMatchObject({
      canal: 'whatsapp', cible_id: 31, recipients: '', destinataires_whatsapp: '0612345678',
    })
  })

  it('une adresse sans compte actif est nommée, puis retirée à l’enregistrement', async () => {
    reportingApi.listSavedReports.mockResolvedValueOnce({
      data: [{ ...RAPPORT, recipients: 'direction@exemple.ma, compta@cabinet.ma' }],
    })
    render(<EnvoisProgrammesPage />)
    await screen.findByTestId(`envoi-programme-${RAPPORT.id}`)
    await userEvent.click(screen.getByRole('button', { name: 'Modifier Ventes du lundi' }))
    expect(screen.getByText(/sera retiré à l'enregistrement : compta@cabinet.ma/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(reportingApi.updateSavedReport).toHaveBeenCalledTimes(1))
    expect(reportingApi.updateSavedReport.mock.calls[0][1].recipients).toBe('direction@exemple.ma')
  })

  it('modifie un envoi existant par PATCH (jamais un second POST)', async () => {
    render(<EnvoisProgrammesPage />)
    await screen.findByTestId(`envoi-programme-${RAPPORT.id}`)

    await userEvent.click(screen.getByRole('button', { name: 'Modifier Ventes du lundi' }))
    expect(screen.getByLabelText(/Nom de l'envoi/)).toHaveValue('Ventes du lundi')
    expect(screen.getByLabelText(/Heure/)).toHaveValue('8')
    expect(screen.getByRole('checkbox', { name: 'Direction Test' })).toBeChecked()
    await userEvent.selectOptions(screen.getByLabelText('Rythme'), 'daily')
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() => expect(reportingApi.updateSavedReport).toHaveBeenCalledTimes(1))
    const [id, payload] = reportingApi.updateSavedReport.mock.calls[0]
    expect(id).toBe(RAPPORT.id)
    expect(payload).toMatchObject({
      name: 'Ventes du lundi', schedule: 'daily', heure_envoi: 8,
      recipients: 'direction@exemple.ma', cible_id: null,
    })
    expect(reportingApi.createSavedReport).not.toHaveBeenCalled()
  })

  it('ne supprime rien si la confirmation est refusée', async () => {
    const confirmation = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<EnvoisProgrammesPage />)
    await screen.findByTestId(`envoi-programme-${RAPPORT.id}`)

    await userEvent.click(screen.getByRole('button', { name: 'Supprimer Ventes du lundi' }))
    await waitFor(() => expect(confirmation).toHaveBeenCalledTimes(1))
    expect(reportingApi.deleteSavedReport).not.toHaveBeenCalled()
  })

  it('supprime après confirmation puis recharge', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<EnvoisProgrammesPage />)
    await screen.findByTestId(`envoi-programme-${RAPPORT.id}`)

    await userEvent.click(screen.getByRole('button', { name: 'Supprimer Ventes du lundi' }))
    await waitFor(() => expect(reportingApi.deleteSavedReport).toHaveBeenCalledWith(RAPPORT.id))
    await waitFor(() => expect(reportingApi.listSavedReports).toHaveBeenCalledTimes(2))
  })
})
