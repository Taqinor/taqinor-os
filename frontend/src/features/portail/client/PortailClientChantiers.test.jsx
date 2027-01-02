import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../../design/ThemeProvider.jsx'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

/* ============================================================================
   NTPRT14 — « Mes chantiers » (portail client authentifié).
   ----------------------------------------------------------------------------
   PACT10 — aucune charge utile n'est écrite ici : la liste vient de
   `apps/portail/contract_samples/mes_chantiers_liste.json` et le détail
   (page de suivi, recettes) de `mes_chantiers_detail.json` — les MÊMES
   fichiers que `apps/portail/tests/test_ntprt14_mes_chantiers.py` affirme
   contre la réponse RÉELLE du serveur.
   ========================================================================== */

vi.mock('../../../api/portailApi', () => ({
  default: { chantiers: { liste: vi.fn(), detail: vi.fn(), repondreDatePose: vi.fn(), releves: vi.fn(), ajouterReleve: vi.fn() } },
}))

import portailApi from '../../../api/portailApi'
import PortailClientChantiers from './PortailClientChantiers.jsx'
import SuiviClient from '../../installations/client/SuiviClient'

const LISTE = exempleContrat('portail', 'mes_chantiers_liste')
const DETAIL = exempleContrat('portail', 'mes_chantiers_detail')
const RELEVES = exempleContrat('portail', 'mes_releves_pompage')
const RELEVES_VIDE = exempleContrat('portail', 'mes_releves_pompage', 'exemple_vide')
const RELEVE_201 = exempleContrat('portail', 'mes_releves_pompage', 'exemple_201')
const CORPS_POST = exempleContrat('portail', 'mes_releves_pompage', 'corps_post')
const RECUL = exempleContrat('portail', 'mes_releves_pompage', 'exemple_400_recul')
const CHANTIER = LISTE.results[0]

function renderPage() {
  return render(
    <MemoryRouter>
      <ThemeProvider><PortailClientChantiers /></ThemeProvider>
    </MemoryRouter>,
  )
}

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('PortailClientChantiers — NTPRT14', () => {
  it('affiche tous les chantiers du contrat committé', async () => {
    portailApi.chantiers.liste.mockResolvedValue({ data: LISTE })
    renderPage()

    for (const c of LISTE.results) {
      expect(await screen.findByText(c.reference)).toBeInTheDocument()
      expect(screen.getByText(c.statut_display)).toBeInTheDocument()
    }
  })

  it('affiche un état vide explicite quand le client n’a aucun chantier', async () => {
    portailApi.chantiers.liste.mockResolvedValue({ data: { results: [] } })
    renderPage()

    expect(await screen.findByText('Aucun chantier')).toBeInTheDocument()
  })

  it('signale l’indisponibilité sans planter si la liste échoue', async () => {
    portailApi.chantiers.liste.mockRejectedValue(new Error('500'))
    renderPage()

    expect(await screen.findByText('Chantiers indisponibles')).toBeInTheDocument()
  })

  it('PT-11 — « Voir le suivi » ouvre la page de suivi du lien : mêmes étapes, même date', async () => {
    portailApi.chantiers.liste.mockResolvedValue({ data: LISTE })
    portailApi.chantiers.detail.mockResolvedValue({ data: DETAIL })
    const user = userEvent.setup()
    const { container } = renderPage()

    await screen.findByText(CHANTIER.reference)
    await user.click(screen.getAllByRole('button', { name: /Voir le suivi/i })[0])

    const espace = await waitFor(() => {
      const page = container.querySelector('.ch-suivi')
      expect(page).not.toBeNull()
      return page.textContent
    })
    const lien = render(<SuiviClient suivi={DETAIL.suivi_client} niveauTitre={2} onRepondre={() => {}} />)
    expect(espace).toBe(lien.container.querySelector('.ch-suivi').textContent)
    for (const e of DETAIL.suivi_client.etapes) expect(espace).toContain(e.libelle)
    // l'ancien écran est parti : ni ses jalons, ni sa galerie
    expect(screen.queryByText(/Aucune photo pour ce chantier/i)).toBeNull()
    expect(screen.queryByText(DETAIL.jalons[0].libelle)).toBeNull()
  })

  it('PT-11 — la réponse à la date de pose part sur CE chantier', async () => {
    const date = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10)
    const suivi = { ...DETAIL.suivi_client,
      pose: { ...DETAIL.suivi_client.pose, date_debut: date, date_fin: date,
        confirmation_client: { ...DETAIL.suivi_client.pose.confirmation_client, date } } }
    portailApi.chantiers.liste.mockResolvedValue({ data: LISTE })
    portailApi.chantiers.detail.mockResolvedValue({ data: { ...DETAIL, suivi_client: suivi } })
    portailApi.chantiers.repondreDatePose.mockResolvedValue({
      data: { confirmation_client: { ...suivi.pose.confirmation_client, etat: 'confirmee', canal: 'lien_client' } } })
    const user = userEvent.setup()
    renderPage()
    await screen.findByText(CHANTIER.reference)
    await user.click(screen.getAllByRole('button', { name: /Voir le suivi/i })[0])
    await user.click(await screen.findByRole('button', { name: /Confirmer la pose/ }))
    expect(portailApi.chantiers.repondreDatePose).toHaveBeenCalledWith(CHANTIER.id, { reponse: 'confirmer', date })
    expect(await screen.findByText(/Vous avez confirmé la pose/)).toBeInTheDocument()
  })
})

describe('PortailClientChantiers — AGR614 essai de mise en service', () => {
  async function ouvrirSuivi(detail) {
    portailApi.chantiers.liste.mockResolvedValue({ data: LISTE })
    portailApi.chantiers.detail.mockResolvedValue({ data: detail })
    const user = userEvent.setup()
    renderPage()
    await screen.findByText(CHANTIER.reference)
    await user.click(screen.getAllByRole('button', { name: /Voir le suivi/i })[0])
    await screen.findByText('Les étapes')
  }

  it('rend le bloc avec les valeurs de l’exemple du contrat', async () => {
    await ouvrirSuivi(DETAIL)
    const essai = screen.getByTestId('essai-mise-en-service')
    const r = DETAIL.recette_pompage
    expect(essai).toHaveTextContent('Essai de mise en service')
    expect(essai).toHaveTextContent(`${r.hmt_mesuree_m} m`)
    expect(essai).toHaveTextContent(`${r.debit_mesure_m3h} m³/h`)
    expect(essai).toHaveTextContent(`${r.debit_promis_m3h} m³/h`)
    expect(essai).toHaveTextContent(`${r.ecart_debit_pct} %`)
    expect(essai).toHaveTextContent('Conforme')
  })

  it('absent quand recette_pompage est null', async () => {
    await ouvrirSuivi({ ...DETAIL, recette_pompage: null })
    expect(screen.queryByTestId('essai-mise-en-service')).toBeNull()
    expect(screen.queryByText('Essai de mise en service')).toBeNull()
  })

  it('aucun prix rendu dans le bloc', async () => {
    await ouvrirSuivi(DETAIL)
    expect(screen.getByTestId('essai-mise-en-service').textContent)
      .not.toMatch(/MAD|DH|prix|€|\$/i)
  })
})

describe('PortailClientChantiers — AGR618 relevés de ma pompe', () => {
  async function ouvrirSuivi(releves) {
    portailApi.chantiers.liste.mockResolvedValue({ data: LISTE })
    portailApi.chantiers.detail.mockResolvedValue({ data: DETAIL })
    portailApi.chantiers.releves.mockResolvedValue({ data: releves })
    const user = userEvent.setup()
    const rendu = renderPage()
    await screen.findByText(CHANTIER.reference)
    await user.click(screen.getAllByRole('button', { name: /Voir le suivi/i })[0])
    await screen.findByTestId('releves-pompe')
    return { user, rendu }
  }

  it('liste les relevés du contrat et la moyenne par jour (rien au premier relevé)', async () => {
    await ouvrirSuivi(RELEVES)
    const items = within(screen.getByTestId('releves-liste')).getAllByRole('listitem')
    expect(items).toHaveLength(RELEVES.releves.length)
    expect(items[0]).toHaveTextContent('1838.00 m³')
    expect(items[0]).toHaveTextContent('≈ 19.6 m³/jour')
    // Premier relevé du type : moyenne null → aucune estimation affichée.
    expect(items[2]).not.toHaveTextContent('≈')
  })

  it('compare à l’estimation du devis seulement quand elle est fournie', async () => {
    const { rendu } = await ouvrirSuivi(RELEVES)
    expect(screen.getByTestId('releves-comparaison'))
      .toHaveTextContent(`m³/jour estimé au devis : ${RELEVES.m3_jour_estime_devis}`)
    rendu.unmount()
    cleanup()
    await ouvrirSuivi({ ...RELEVES, m3_jour_estime_devis: null })
    expect(screen.queryByTestId('releves-comparaison')).toBeNull()
    expect(within(screen.getByTestId('releves-pompe')).queryByText(/estimé au devis/)).toBeNull()
  })

  it('aucun relevé : note explicite, formulaire disponible', async () => {
    await ouvrirSuivi(RELEVES_VIDE)
    expect(screen.getByText('Aucun relevé pour le moment.')).toBeInTheDocument()
    expect(screen.queryByTestId('releves-comparaison')).toBeNull()
  })

  it('formulaire noValidate, index en step="any"', async () => {
    await ouvrirSuivi(RELEVES)
    const form = screen.getByTestId('releves-pompe').querySelector('form')
    expect(form).toHaveAttribute('novalidate')
    expect(screen.getByLabelText('Index du compteur')).toHaveAttribute('step', 'any')
  })

  it('envoie le POST avec les valeurs tapées puis recharge la même liste', async () => {
    const { user } = await ouvrirSuivi(RELEVES)
    portailApi.chantiers.ajouterReleve.mockResolvedValue({ data: RELEVE_201 })
    portailApi.chantiers.releves.mockResolvedValue({
      data: { ...RELEVES, releves: [RELEVE_201, ...RELEVES.releves] },
    })

    fireEvent.change(screen.getByLabelText('Index du compteur'),
      { target: { value: CORPS_POST.valeur } })
    fireEvent.change(screen.getByLabelText('Date du relevé'),
      { target: { value: CORPS_POST.date } })
    await user.click(screen.getByRole('button', { name: 'Enregistrer le relevé' }))

    await waitFor(() => expect(portailApi.chantiers.ajouterReleve)
      .toHaveBeenCalledWith(CHANTIER.id, CORPS_POST))
    await waitFor(() => expect(
      within(screen.getByTestId('releves-liste')).getAllByRole('listitem'),
    ).toHaveLength(RELEVES.releves.length + 1))
    expect(screen.getByTestId('releves-liste')).toHaveTextContent('2391.00 m³')
    expect(screen.getByTestId('releves-liste')).toHaveTextContent('≈ 18.4 m³/jour')
    // Rouvrir : la même liste est resservie.
    cleanup()
    await ouvrirSuivi({ ...RELEVES, releves: [RELEVE_201, ...RELEVES.releves] })
    expect(within(screen.getByTestId('releves-liste')).getAllByRole('listitem'))
      .toHaveLength(RELEVES.releves.length + 1)
  })

  it('le 400 « le compteur ne peut pas reculer » s’affiche sous le champ index', async () => {
    const { user } = await ouvrirSuivi(RELEVES)
    portailApi.chantiers.ajouterReleve.mockRejectedValue({
      response: { status: 400, data: RECUL },
    })
    fireEvent.change(screen.getByLabelText('Index du compteur'), { target: { value: '12' } })
    await user.click(screen.getByRole('button', { name: 'Enregistrer le relevé' }))
    const erreur = await screen.findByTestId('releve-erreur-valeur')
    expect(erreur).toHaveTextContent('le compteur ne peut pas reculer')
  })
})

describe('PortailClientChantiers — CIQ649 mise en service d’un chantier pro', () => {
  async function ouvrirSuivi(detail) {
    portailApi.chantiers.liste.mockResolvedValue({ data: LISTE })
    portailApi.chantiers.detail.mockResolvedValue({ data: detail })
    const user = userEvent.setup()
    renderPage()
    await screen.findByText(CHANTIER.reference)
    await user.click(screen.getAllByRole('button', { name: /Voir le suivi/i })[0])
    await screen.findByText('Les étapes')
  }

  it('rend le bloc avec les valeurs de l’exemple du contrat', async () => {
    await ouvrirSuivi(DETAIL)
    const bloc = screen.getByTestId('mise-en-service-ci')
    const r = DETAIL.recette_ci
    expect(bloc).toHaveTextContent('Mise en service')
    expect(bloc).toHaveTextContent('Conforme avec réserves')
    expect(bloc).toHaveTextContent(`${r.pr}`)
    expect(bloc).toHaveTextContent(r.pr_libelle)
    expect(bloc).toHaveTextContent(r.reserves_ouvertes[0].description)
    expect(bloc).toHaveTextContent('Réception provisoire')
    expect(bloc).toHaveTextContent('Réception définitive')
  })

  it('recette_ci: null → rien', async () => {
    await ouvrirSuivi({ ...DETAIL, recette_ci: null })
    expect(screen.queryByTestId('mise-en-service-ci')).toBeNull()
  })

  it('sans réserve ouverte, la liste n’est pas rendue', async () => {
    await ouvrirSuivi({
      ...DETAIL, recette_ci: { ...DETAIL.recette_ci, reserves_ouvertes: [] },
    })
    expect(screen.getByTestId('mise-en-service-ci'))
      .not.toHaveTextContent('Réserves ouvertes')
  })

  it('aucun prix, instrument ni technicien rendu dans le bloc', async () => {
    await ouvrirSuivi(DETAIL)
    expect(screen.getByTestId('mise-en-service-ci').textContent)
      .not.toMatch(/MAD|DH|prix|€|\$|instrument|technicien/i)
  })
})
