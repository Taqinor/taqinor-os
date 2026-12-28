/* Nouveau fichier car : aucun test ne montait la page sur sa vue d'ouverture
   « À traiter » pour y demander des leads qu'elle masque (les parcours existants
   passent par `?view=liste`, sans vue d'urgence). */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('../../../api/crmApi', async () => (await import('../../../test/crmApiVide')).crmApiVide())

import crmApi from '../../../api/crmApi'
import {
  COLD_STAGE, SIGNED_STAGE, STAGE_LABELS,
} from '../../../features/crm/stages'
import { lead, monter, installerCadreLeadsPage, params, LISTE } from '../../../test/leadsPageHarness'
import { installerShimsJsdom } from '../../../test/shimsEcran'

// Chaque vue d'analyse est remplacée par la liste des noms qu'elle reçoit.
const { temoin } = vi.hoisted(() => ({
  temoin: (vue) => ({
    default: ({ leads }) => (
      <p data-testid={vue}>{leads.map((l) => l.nom).sort().join(' ')}</p>
    ),
  }),
}))
vi.mock('./views/ChartsView', () => temoin('recu'))
vi.mock('./views/CalendarView', () => temoin('recu'))
vi.mock('./views/CarteView', () => temoin('recu'))
vi.mock('./views/ForecastView', () => temoin('recu'))

installerCadreLeadsPage()

const JEU = [
  lead(1, 'Alpha'),
  lead(3, 'Signor', { stage: SIGNED_STAGE, telephone: '0661000003' }),
  lead(4, 'Frigo', { stage: COLD_STAGE }),
  lead(5, 'Perdita', { perdu: true }),
  lead(6, 'Archibald', { is_archived: true }),
]

// Le serveur ne rend les archivés que quand on les demande.
const serveur = () => crmApi.getLeads.mockImplementation(({ archived } = {}) => {
  const results = JEU.filter((l) => archived === 'all' || l.is_archived === (archived === 'only'))
  return Promise.resolve({ data: { ...LISTE, count: results.length, results, next: null } })
})

const ouvrir = async () => {
  installerShimsJsdom({ pointerCapture: true })
  monter()
  await screen.findAllByText('Alpha', {}, { timeout: 15000 })
  await waitFor(() => expect(params().get('vue')).toBe('a_traiter'))
}
const montre = async (nom) => expect((await screen.findAllByText(nom)).length).toBeGreaterThan(0)
const rangee = () => within(screen.getByRole('group', { name: 'Vues de la liste' }))
const aucuneVuePressee = () => {
  expect(params().get('vue')).toBeNull()
  expect(rangee().getByRole('button', { name: /^À traiter/ })).toHaveAttribute('aria-pressed', 'false')
}
const ouvrirFiltres = () => userEvent.click(screen.getByRole('button', { name: /^Filtres/ }))

beforeEach(() => {
  sessionStorage.clear()
  serveur()
})

describe('« À traiter » est un point de départ, jamais une cage (filtres)', () => {
  it('« Archivés » montre les leads archivés et la rangée de vues le dit', async () => {
    await ouvrir()
    await userEvent.click(screen.getByRole('button', { name: 'Voir les leads archivés' }))
    await montre('Archibald')
    await waitFor(aucuneVuePressee)
    expect(screen.getAllByRole('button', { name: /Archivés/ }).length).toBeGreaterThan(1)
  })

  it('« Perdus seuls » montre les leads perdus', async () => {
    await ouvrir()
    await ouvrirFiltres()
    await userEvent.click(screen.getByRole('button', { name: 'Plus de filtres' }))
    await userEvent.click(await screen.findByRole('radio', { name: 'Perdus seuls' }))
    await montre('Perdita')
    await waitFor(aucuneVuePressee)
  })

  it.each([[SIGNED_STAGE, 'Signor'], [COLD_STAGE, 'Frigo']])(
    'le filtre d’étape %s montre ses leads', async (etape, nom) => {
      await ouvrir()
      await ouvrirFiltres()
      await userEvent.click(screen.getByRole('combobox', { name: 'Filtrer par étape' }))
      await userEvent.click(await screen.findByRole('option', { name: STAGE_LABELS[etape] }))
      await montre(nom)
      await waitFor(aucuneVuePressee)
    },
  )

  it('une adresse qui porte la vue et un filtre contraire suit le filtre', async () => {
    installerShimsJsdom({ pointerCapture: true })
    monter({ url: '/crm/leads?vue=a_traiter&archived=seuls' })
    await montre('Archibald')
    await waitFor(aucuneVuePressee)
  })

  it('choisir « À traiter » retire « Perdus seuls », qui n’a rien à traiter', async () => {
    installerShimsJsdom({ pointerCapture: true })
    monter({ url: '/crm/leads?perdus=seuls' })
    await montre('Perdita')
    await userEvent.click(rangee().getByRole('button', { name: /^À traiter/ }))
    await montre('Alpha')
    expect(screen.queryByText('Perdita')).toBeNull()
  })
})

describe('une recherche sous « À traiter » porte sur tous les leads chargés', () => {
  const chercher = (texte) => userEvent.type(screen.getByRole('searchbox', { name: 'Chercher' }), texte)

  it.each([
    ['signé', 'Signor', 'Signor'],
    ['signé, par son téléphone', '0661000003', 'Signor'],
    ['froid', 'Frigo', 'Frigo'],
    ['perdu', 'Perdita', 'Perdita'],
  ])('retrouve un lead %s et le dit hors de la vue', async (_cas, saisie, nom) => {
    await ouvrir()
    await chercher(saisie)
    await waitFor(() => expect(screen.queryByText('Alpha')).toBeNull())
    await montre(nom)
    expect(screen.getByText('La recherche porte sur tous les leads, pas seulement « À traiter ».'))
      .toBeInTheDocument()
    // Un nombre d'urgence ne dirait plus ce qui est à l'écran : il est retiré.
    expect(rangee().getByRole('button', { name: /^À traiter/ })).toHaveTextContent(/^À traiter$/)
  })

  it('propose les archivés, et « Chercher aussi » les trouve', async () => {
    await ouvrir()
    await chercher('Archibald')
    await userEvent.click(await screen.findByRole(
      'button', { name: 'Chercher aussi dans les leads archivés' },
    ))
    await montre('Archibald')
  })

  it('effacer la recherche rend « À traiter »', async () => {
    await ouvrir()
    await chercher('Signor')
    await waitFor(() => expect(screen.queryByText('Alpha')).toBeNull())
    await userEvent.clear(screen.getByRole('searchbox', { name: 'Chercher' }))
    await montre('Alpha')
    await waitFor(() => expect(params().get('vue')).toBe('a_traiter'))
  })
})

describe('une liste pas entièrement lue n’affiche aucun nombre', () => {
  // Page 1 lue (deux leads sur quatre annoncés), page 2 en panne ou sans réponse.
  const page2 = (reponse) => crmApi.getLeads.mockImplementation(({ page } = {}) => (
    page > 1 ? reponse() : Promise.resolve({ data: {
      ...LISTE, count: 4, next: 'page=2', results: [lead(1, 'Alpha'), lead(2, 'Bravo')],
    } })
  ))
  const panne = () => Promise.reject(Object.assign(new Error('panne'), { response: { status: 500 } }))
  const jamais = () => new Promise(() => {})
  const sansNombre = async () => {
    await montre('Alpha')
    await waitFor(() => expect(crmApi.getLeads.mock.calls.length).toBeGreaterThan(1))
    expect(document.querySelectorAll(
      '.lp-puce-n, .kb-col-count, .kb-col-retard, .kb-col-money, .lp-pipeline-total, .lv-titre-n',
    )).toHaveLength(0)
    expect(screen.queryByLabelText(/^Étape .* — \d+ lead/)).toBeNull()
  }

  it.each([['en panne', panne], ['encore en route', jamais]])(
    'page 2 %s : ni vues, ni colonnes, ni bandes', async (_cas, reponse) => {
      page2(reponse)
      installerShimsJsdom({ pointerCapture: true })
      monter()
      await sansNombre()
    },
  )

  it('page 2 en panne : les titres de la liste se lisent sans nombre', async () => {
    page2(panne)
    installerShimsJsdom({ pointerCapture: true })
    monter({ url: '/crm/leads?view=liste&tri=urgence' })
    await montre('Alpha')
    await screen.findAllByText('Rien de prévu', { selector: '.lv-etat' })
    await sansNombre()
  })

  it('liste entièrement lue : les nombres sont là', async () => {
    await ouvrir()
    expect(rangee().getByRole('button', { name: /^À traiter/ })).toHaveTextContent('À traiter 1')
    expect(document.querySelectorAll('.kb-col-count').length).toBeGreaterThan(0)
  })
})

describe('les vues d’analyse ne sont pas réduites à « À traiter »', () => {
  const ouvrirAutre = async (nom) => {
    await userEvent.click(screen.getByRole('button', { name: /^Autres vues/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: nom }))
    return screen.findByTestId('recu')
  }

  it.each(['Graphiques', 'Calendrier', 'Carte', 'Prévision'])(
    '« %s » reçoit les signés et les froids, pas les perdus', async (nom) => {
      await ouvrir()
      expect(await ouvrirAutre(nom)).toHaveTextContent(/^Alpha Frigo Signor$/)
    },
  )

  it('la recherche de la personne s’y applique toujours', async () => {
    await ouvrir()
    await ouvrirAutre('Graphiques')
    await userEvent.type(screen.getByRole('searchbox', { name: 'Chercher' }), 'Frigo')
    await waitFor(() => expect(screen.getByTestId('recu')).toHaveTextContent(/^Frigo$/))
  })

  it('« Prévision » n’annonce comme masquées que les fiches qu’elle n’a pas', async () => {
    await ouvrir()
    await ouvrirAutre('Prévision')
    expect(screen.getByText('Fiches masquées : Perdues')).toBeInTheDocument()
  })
})

describe('la mention des fiches masquées ne cite que ce qui l’est, avec le bon mot', () => {
  const oppose = lead(7, 'Opposant', { ne_plus_contacter: true })
  const servir = (results) => crmApi.getLeads.mockImplementation(
    () => Promise.resolve({ data: { ...LISTE, count: results.length, results, next: null } }),
  )

  it.each([
    ['un opposé non perdu', [oppose], 'Fiches masquées : Ne plus contacter'],
    ['un opposé et un perdu', [oppose, JEU[3]], 'Fiches masquées : Perdues, Ne plus contacter'],
  ])('%s', async (_cas, masques, phrase) => {
    servir([JEU[0], ...masques])
    await ouvrir()
    expect(await screen.findByText(phrase)).toBeInTheDocument()
  })
})
