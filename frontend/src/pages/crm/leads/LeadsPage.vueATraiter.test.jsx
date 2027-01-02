/* Nouveau fichier car : aucun test ne montait la page sur sa vue d'ouverture
   « À traiter » pour y demander des leads qu'elle masque (les parcours existants
   passent par `?view=liste`, sans vue d'urgence). */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createElement } from 'react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

vi.mock('../../../api/crmApi', async () => (await import('../../../test/crmApiVide')).crmApiVide())
vi.mock('../../../lib/toast', async (original) => ({ ...(await original()), toastError: vi.fn() }))

import { toastError } from '../../../lib/toast'
import crmApi from '../../../api/crmApi'
import {
  COLD_STAGE, PIPELINE_STAGES, SIGNED_STAGE, STAGE_LABELS,
} from '../../../features/crm/stages'
import { lead, monter, installerCadreLeadsPage, params, LISTE } from '../../../test/leadsPageHarness'
import { installerShimsJsdom } from '../../../test/shimsEcran'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import crmReducer, { createLead, creerLeadPuisRelire } from '../../../features/crm/store/crmSlice'

// Chaque vue d'analyse est remplacée par la liste des noms qu'elle reçoit.
// Le bouton témoin porte le geste « effacer » que la page passe à la vue.
const { temoin } = vi.hoisted(() => ({
  temoin: (vue) => ({
    default: ({ leads, onClearFilters }) => (
      <>
        <p data-testid={vue}>{leads.map((l) => l.nom).sort().join(' ')}</p>
        {onClearFilters && <button type="button" onClick={onClearFilters}>Effacer les filtres</button>}
      </>
    ),
  }),
}))
vi.mock('./views/ChartsView', () => temoin('recu'))
vi.mock('./views/CalendarView', () => temoin('recu'))
vi.mock('./views/CarteView', () => temoin('recu'))
vi.mock('./views/ForecastView', () => temoin('recu'))

installerCadreLeadsPage()

const [PREMIERE] = PIPELINE_STAGES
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

  it('L5F-163 : sous « Archivés », « À traiter » garde son nombre', async () => {
    await ouvrir()
    const puce = () => screen.getByRole('button', { name: /^À traiter/ })
    await waitFor(() => expect(puce()).toHaveAccessibleName(/^À traiter \d+$/))
    const nom = puce().textContent
    await userEvent.click(screen.getByRole('button', { name: 'Voir les leads archivés' }))
    await montre('Archibald')
    expect(puce().textContent).toBe(nom)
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
    expect(screen.getByText('La recherche ne se limite pas à « À traiter ».')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('La recherche porte sur tous les leads')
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

describe('une recherche ne tait rien de ce que la personne a le droit de voir', () => {
  const chercher = (texte) => userEvent.type(screen.getByRole('searchbox', { name: 'Chercher' }), texte)
  const ARCHIVES = 'Chercher aussi dans les leads archivés'
  const jeu = (leads, plus = {}) => crmApi.getLeads.mockImplementation(({ archived } = {}) => {
    const results = leads.filter((l) => archived === 'all' || l.is_archived === (archived === 'only'))
    return Promise.resolve({ data: { ...LISTE, count: results.length, results, next: null, ...plus } })
  })

  it('un lead actif ET un archivé répondent : les archivés sont proposés', async () => {
    jeu([lead(1, 'Alpha'), lead(2, 'Rabat Un'), lead(3, 'Rabat Deux', { is_archived: true })])
    await ouvrir()
    await chercher('Rabat')
    await montre('Rabat Un')
    await userEvent.click(await screen.findByRole('button', { name: ARCHIVES }))
    await montre('Rabat Deux')
  })

  it('depuis « Mes leads », le lead d’un collègue est trouvé et dit', async () => {
    jeu([lead(1, 'Alpha', { owner_nom: 'moi' }), lead(2, 'Collegue', { owner_nom: 'sara' })])
    installerShimsJsdom({ pointerCapture: true })
    monter({ role: 'normal' })
    await montre('Alpha')
    await chercher('Collegue')
    await montre('Collegue')
    expect(screen.queryByText(/Aucun lead/)).toBeNull()
    expect(screen.getByText('La recherche ne se limite pas à « À traiter » ni à « Mes leads ».'))
      .toBeInTheDocument()
    expect(screen.getByText(/Trouvés hors de la vue/)).toHaveTextContent(
      `Collegue (${STAGE_LABELS[PREMIERE]}, responsable : sara)`)
  })

  it('un résultat hors de la vue est dit avec son étape et son responsable', async () => {
    await ouvrir()
    await chercher('Signor')
    await montre('Signor')
    expect(await screen.findByText(/Trouvés hors de la vue/)).toHaveTextContent(
      `Signor (${STAGE_LABELS[SIGNED_STAGE]}, sans responsable)`)
  })

  it('un filtre choisi qui écarte le lead cherché est dit, jamais « Aucun lead »', async () => {
    installerShimsJsdom({ pointerCapture: true })
    monter({ url: `/crm/leads?stage=${PREMIERE}` })
    await montre('Alpha')
    await chercher('Signor')
    expect(await screen.findByText(/1 lead correspond aussi, écarté par vos filtres/)).toBeInTheDocument()
    expect(screen.queryByText(/Aucun lead actif/)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Chercher sans les filtres' }))
    await montre('Signor')
  })

  it('liste lue en partie : jamais « Aucun lead »', async () => {
    crmApi.getLeads.mockImplementation(({ page } = {}) => (page > 1
      ? Promise.reject(Object.assign(new Error('panne'), { response: { status: 500 } }))
      : Promise.resolve({ data: { ...LISTE, count: 4, next: 'page=2', results: [lead(1, 'Alpha')] } })))
    await ouvrir()
    await chercher('Zoulou')
    expect(await screen.findByText(/Rien trouvé pour « Zoulou » parmi les leads déjà lus/)).toBeInTheDocument()
    expect(screen.queryByText(/Aucun lead actif/)).toBeNull()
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

  it('page 2 en panne : « Charger plus » de la liste ne dit pas combien restent', async () => {
    const cent = Array.from({ length: 201 }, (_, i) => lead(i + 1, `Fiche ${i + 1}`))
    crmApi.getLeads.mockImplementation(({ page } = {}) => (page > 1 ? panne() : Promise.resolve({
      data: { ...LISTE, count: 402, next: 'page=2', results: cent },
    })))
    installerShimsJsdom({ pointerCapture: true })
    monter({ url: '/crm/leads?view=liste' })
    expect(await screen.findByRole('button', { name: 'Charger plus' }, { timeout: 30000 }))
      .toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/restant/)
  }, 60000)

  it('page 2 en panne : la fiche ouverte dit son rang, pas de total', async () => {
    page2(panne)
    installerShimsJsdom({ pointerCapture: true })
    monter({ url: '/crm/leads?view=liste' })
    await montre('Alpha')
    await waitFor(() => expect(crmApi.getLeads.mock.calls.length).toBeGreaterThan(1))
    await userEvent.click(screen.getAllByText('Alpha')[0])
    await waitFor(() => expect(document.querySelector('.lw-nav-pos')).not.toBeNull(), { timeout: 10000 })
    expect(document.querySelector('.lw-nav-pos').textContent).not.toMatch(/\//)
  }, 30000)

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

describe('L5F-299 — le nombre de fiches masquées est SERVI, dès la première page', () => {
  const CONTRAT = exempleContrat('crm', 'lead_compteurs')
  const compte = (champs = {}) => ({
    // Sans `perdus_ou_opposes` par défaut : le serveur d'avant le lot 2.
    ...CONTRAT, total: 0, archives: 0, perdus: 0, opposes: 0, perdus_ou_opposes: undefined, ...champs,
    par_etape: { ...exempleContrat('crm', 'lead_compteurs', 'exemple_vide').par_etape, ...champs.par_etape },
  })
  // Page 2 en route tout le cas : l'écran ne peut rien compter lui-même. Elle
  // est rendue à la fin, sinon la lecture partagée retient le cas suivant.
  const enRoute = []
  afterEach(() => enRoute.splice(0).forEach((refuser) => refuser(new Error('fin du cas'))))
  const premierePage = (results = [JEU[0]]) => crmApi.getLeads.mockImplementation(({ page } = {}) => (
    page > 1 ? new Promise((_, non) => { enRoute.push(non) }) : Promise.resolve({
      data: { ...LISTE, count: 100, next: 'page=2', results },
    })))
  const repondre = (reponses) => crmApi.leadCompteurs.mockImplementation(
    (p = {}) => Promise.resolve({ data: reponses(p) }),
  )
  const servir = async (url) => {
    installerShimsJsdom({ pointerCapture: true })
    monter(url ? { url } : undefined)
    await screen.findAllByText('Alpha', {}, { timeout: 15000 })
  }
  const dit = (phrase) => screen.findByText((_, n) => n.tagName === 'SPAN'
    && n.textContent.replace(/\s/g, ' ') === phrase, {}, { timeout: 5000 })

  beforeEach(() => { crmApi.leadCompteurs.mockReset().mockResolvedValue({ data: [] }) })

  it.each(['retard', 'jour', 'rien', 'plus'])('vue « %s » : la même mention que « À traiter »', async (vue) => {
    premierePage([JEU[0], lead(41, 'Alpha')])
    repondre(() => compte({ archives: 1, fiches_masquees: 3, par_etape: { COLD: 1, SIGNED: 1 } }))
    installerShimsJsdom({ pointerCapture: true })
    monter({ url: `/crm/leads?vue=${vue}` })
    await dit('3 fiches masquées : Froid, Archivées, Signé')
  })

  it('Froid, Archivées et Signé : un nombre avant la fin du chargement', async () => {
    premierePage()
    repondre(() => compte({ archives: 80, fiches_masquees: 1579, par_etape: { COLD: 1400, SIGNED: 99 } }))
    await servir()
    await dit('1 579 fiches masquées : Froid, Archivées, Signé')
    expect(crmApi.leadCompteurs).toHaveBeenCalledTimes(1)
  })

  it('des perdus ET des opposés : le nombre DISTINCT du serveur, en une seule lecture', async () => {
    premierePage()
    repondre(() => compte({
      archives: 1, perdus: 5, opposes: 2, fiches_masquees: 15, par_etape: { COLD: 10, SIGNED: 2 },
    }))
    await servir()
    await dit('15 fiches masquées : Froid, Archivées, Signé, Perdues, Ne plus contacter')
    expect(crmApi.leadCompteurs).toHaveBeenCalledTimes(1)
  })

  // `fiches_masquees` ne vaut que pour la vue d'ouverture telle quelle.
  it('vue « À traiter » élargie (perdus ou archivés montrés) : la route n’est pas lue', async () => {
    const { paramsCompteurs } = await import('./useCompteursLeads')
    const base = { vue: 'a_traiter', perdus: 'sans', archived: 'actifs' }
    expect(paramsCompteurs(base)).toEqual({})
    expect(paramsCompteurs({ ...base, perdus: 'avec' })).toBeNull()
    expect(paramsCompteurs({ ...base, archived: 'tous' })).toBeNull()
  })

  it.each([
    ['un filtre que la route ignore', '/crm/leads?vue=a_traiter&priorite=normale', () => compte({ archives: 80 }), 0],
    ['une panne de la route', undefined, () => { throw new Error('panne') }, 1],
    ['un serveur sans `fiches_masquees`', undefined, () => compte({ par_etape: { COLD: 3 } }), 1],
  ])('%s : « Fiches masquées », sans nombre', async (_cas, url, reponse, appels) => {
    premierePage([JEU[0], JEU[2]])
    repondre(reponse)
    await servir(url)
    await dit('Fiches masquées : Froid')
    expect(crmApi.leadCompteurs.mock.calls.length).toBeGreaterThanOrEqual(appels)
    if (!appels) expect(crmApi.leadCompteurs).not.toHaveBeenCalled()
  })

  // Lot 2 — par toutes les entrées, le nombre est servi sans attendre la fin de la liste (la page 2 ne répond jamais).
  it.each([
    ['l’ouverture normale', undefined, '9'],
    ['?view=liste', '/crm/leads?view=liste', '7'],
    ['?view=kanban', '/crm/leads?view=kanban', '7'],
    ['un lien avec un filtre connu', '/crm/leads?canal=site_web', '7'],
  ])('%s : le nombre distinct dès la première page, perdus et opposés ensemble', async (_cas, url, nombre) => {
    premierePage([lead(1, 'Alpha', { canal: 'site_web' })])
    repondre(() => compte({ archives: 4, perdus: 2, opposes: 2, perdus_ou_opposes: 3, fiches_masquees: 9 }))
    await servir(url)
    await dit(`${nombre} fiches masquées : Archivées, Perdues, Ne plus contacter`)
  })

  /* L5F-126 — 1 530 leads, 1 lu : la barre et les colonnes disent le nombre du serveur. */
  const compteurs1530 = (en = {}) => compte({
    total: 1510, archives: 20, fiches_masquees: 30, perdus_ou_opposes: 0, par_etape: { [PREMIERE]: 1500, SIGNED: 10 }, ...en,
  })
  it('la liste arrive encore : « À traiter » et la colonne disent le nombre du serveur', async () => {
    premierePage([lead(1, 'Alpha')])
    repondre(() => compteurs1530())
    await servir('/crm/leads?vue=a_traiter&view=kanban')
    await waitFor(() => expect(rangee().getByRole('button', { name: /^À traiter/ })).toHaveTextContent('À traiter 1500'))
    expect(screen.getByRole('region', { name: `Étape ${STAGE_LABELS[PREMIERE]} — 1500 leads` })).toBeInTheDocument()
  })

  it.each([
    ['les compteurs en panne', () => { throw new Error('panne') }, false],
    ['des perdus dans les étapes : les colonnes se taisent', () => compteurs1530({ perdus: 3, perdus_ou_opposes: 3 }), true],
  ])('%s : aucun nombre faux', async (_cas, reponse, barre) => {
    premierePage([lead(1, 'Alpha')])
    repondre(reponse)
    await servir('/crm/leads?vue=a_traiter&view=kanban')
    if (barre) await waitFor(() => expect(rangee().getByRole('button', { name: /^À traiter/ })).toHaveTextContent(/1500/))
    else await waitFor(() => expect(crmApi.leadCompteurs).toHaveBeenCalled())
    if (!barre) expect(rangee().getByRole('button', { name: /^À traiter/ }).textContent).not.toMatch(/\d/)
    expect(document.querySelectorAll('.kb-col-count')).toHaveLength(0)
  })

  /* L5F-247 — un lead d'une page pas encore arrivée se trouve tout de suite. */
  it('chercher pendant la lecture : le serveur répond, « Recherche… » en attendant', async () => {
    const loin = lead(900, 'Zoulou', { stage: PREMIERE })
    let livrer
    crmApi.getLeads.mockImplementation(({ page = 1, search } = {}) => {
      // Plus d'une page de réponses : toutes sont lues.
      if (search && page === 1) return Promise.resolve({ data: { ...LISTE, count: 2, results: [lead(901, 'Zoulette')], next: 'page=2' } })
      if (search) return new Promise((oui) => { livrer = () => oui({ data: { ...LISTE, count: 2, results: [loin], next: null } }) })
      return page > 1 ? new Promise(() => {}) : Promise.resolve({
        data: { ...LISTE, count: 100, next: 'page=2', results: [lead(1, 'Alpha')] },
      })
    })
    await servir('/crm/leads?view=liste')
    await userEvent.type(screen.getByRole('searchbox', { name: 'Chercher' }), 'Zoul')
    expect((await screen.findAllByText('Recherche…', {}, { timeout: 5000 })).length).toBeGreaterThan(0)
    expect(document.body.textContent).not.toMatch(/Aucun lead|Rien trouvé/)
    await waitFor(() => expect(livrer).toBeTypeOf('function'), { timeout: 5000 })
    const cherches = crmApi.getLeads.mock.calls.filter(([p]) => p?.search)
    expect(cherches.map(([p]) => [p.search, p.page])).toEqual([['Zoul', 1], ['Zoul', 2]])
    await act(async () => { livrer() })
    expect((await screen.findAllByText('Zoulou', {}, { timeout: 5000 })).length).toBeGreaterThan(0)
  })

  it('toute la liste est lue : la recherche ne demande rien au serveur', async () => {
    crmApi.getLeads.mockImplementation(async () => ({ data: { ...LISTE, count: 1, next: null, results: [lead(1, 'Alpha')] } }))
    await servir('/crm/leads?view=liste')
    await userEvent.type(screen.getByRole('searchbox', { name: 'Chercher' }), 'Zoul')
    await act(() => new Promise((f) => { setTimeout(f, 700) }))
    expect(crmApi.getLeads.mock.calls.some(([p]) => p?.search)).toBe(false)
  })

  // `?view=` seul n'allume pas « À traiter » : des perdus ET des opposés laissaient
  // la mention sans nombre, même lecture finie. Un lead est ici les deux à la fois.
  it.each([
    ['l’ouverture normale', undefined, '9 fiches masquées : Archivées, Perdues, Ne plus contacter'],
    ['?view=kanban', '/crm/leads?view=kanban', '7 fiches masquées : Archivées, Perdues, Ne plus contacter'],
    ['?view=liste', '/crm/leads?view=liste', '7 fiches masquées : Archivées, Perdues, Ne plus contacter'],
  ])('%s : le nombre est là une fois la liste lue', async (_cas, url, phrase) => {
    const results = [
      lead(1, 'Alpha'), lead(2, 'Perdu Seul', { perdu: true }),
      lead(3, 'Oppose Seul', { ne_plus_contacter: true }),
      lead(4, 'Les Deux', { perdu: true, ne_plus_contacter: true }),
    ]
    crmApi.getLeads.mockResolvedValue({ data: { ...LISTE, count: 4, next: null, results } })
    repondre(() => compte({ archives: 4, perdus: 2, opposes: 2, fiches_masquees: 9 }))
    await servir(url)
    await dit(phrase)
  })

  it('le responsable choisi part en identifiant ; la frappe ne redemande rien', async () => {
    premierePage([lead(1, 'Alpha', { owner: 7, owner_nom: 'moi' })])
    repondre(() => compte({ archives: 4, fiches_masquees: 4 }))
    await servir('/crm/leads?vue=a_traiter&owner_nom=moi')
    await userEvent.click(rangee().getByRole('button', { name: /^Mes leads/ }))
    await dit('4 fiches masquées : Archivées')
    expect(crmApi.leadCompteurs.mock.calls.at(-1)[0]).toEqual({ owner: '7' })
    const avant = crmApi.leadCompteurs.mock.calls.length
    await userEvent.type(screen.getByRole('searchbox', { name: 'Chercher' }), 'Alp')
    expect(crmApi.leadCompteurs.mock.calls.length).toBe(avant)
  })

  it('une écriture sur un lead fait relire les compteurs', async () => {
    const { default: useCompteursLeads } = await import('./useCompteursLeads')
    repondre(() => compte({ archives: 4, fiches_masquees: 4 }))
    const store = configureStore({ reducer: { crm: crmReducer } })
    const filtres = { vue: 'a_traiter', perdus: 'sans', archived: 'actifs' }
    const { result, rerender } = renderHook(() => useCompteursLeads({ view: 'kanban', filters: { ...filtres } }), {
      wrapper: ({ children }) => createElement(Provider, { store }, children),
    })
    await waitFor(() => expect(result.current?.nombre).toBe(4))
    rerender()
    expect(crmApi.leadCompteurs).toHaveBeenCalledTimes(1)
    repondre(() => compte({ archives: 5, fiches_masquees: 5 }))
    act(() => { store.dispatch({ type: 'crm/updateLead/pending', meta: { arg: { id: 1 }, requestId: 'r' } }) })
    await waitFor(() => expect(result.current?.nombre).toBe(5))
  })
})

describe('l’adresse dit l’état affiché : la recharger rouvre le même écran', () => {
  const recharger = async (url) => {
    cleanup()
    monter({ url })
  }
  const memeEcran = async (cles) => {
    await montre('Alpha')
    for (const [cle, valeur] of Object.entries(cles)) expect(params().get(cle)).toBe(valeur)
    expect(screen.queryByText('Signor')).toBeNull()
    expect(screen.queryByText('Frigo')).toBeNull()
    expect(rangee().getByRole('button', { name: /^À traiter/ })).toHaveAttribute('aria-pressed', 'true')
  }

  it('après « Chercher aussi », la recherche vidée puis « À traiter »', async () => {
    await ouvrir()
    await userEvent.type(screen.getByRole('searchbox', { name: 'Chercher' }), 'Archibald')
    await userEvent.click(await screen.findByRole(
      'button', { name: 'Chercher aussi dans les leads archivés' },
    ))
    await montre('Archibald')
    await userEvent.clear(screen.getByRole('searchbox', { name: 'Chercher' }))
    await userEvent.click(rangee().getByRole('button', { name: /^À traiter/ }))
    // L'adresse s'écrit avec un léger retard : on l'attend à jour.
    await waitFor(() => expect(params().get('archived')).toBe('tous'))
    await waitFor(() => expect(params().get('vue')).toBe('a_traiter'))
    await waitFor(() => expect(params().get('q')).toBeNull())
    expect(screen.queryByText('Signor')).toBeNull()
    await recharger(`/crm/leads${screen.getByTestId('adresse').textContent}`)
    await memeEcran({ vue: 'a_traiter', archived: 'tous' })
  })

  it.each(['archived=tous', 'perdus=avec'])('un lien partagé avec %s garde la vue', async (filtre) => {
    installerShimsJsdom({ pointerCapture: true })
    monter({ url: `/crm/leads?${filtre}&vue=a_traiter&tri=urgence` })
    const [cle, valeur] = filtre.split('=')
    await memeEcran({ vue: 'a_traiter', [cle]: valeur })
  })

  it('une vue enregistrée rouvre son écran, et le recharger aussi', async () => {
    crmApi.listSavedViews.mockResolvedValue({ data: [{
      id: 1, name: 'Mienne',
      payload: { view: 'kanban', filters: { vue: 'a_traiter', tri: 'urgence', perdus: 'avec' } },
    }] })
    installerShimsJsdom({ pointerCapture: true })
    monter()
    await waitFor(() => expect(params().get('perdus')).toBe('avec'))
    await memeEcran({ vue: 'a_traiter', perdus: 'avec' })
    await recharger(`/crm/leads${screen.getByTestId('adresse').textContent}`)
    await memeEcran({ vue: 'a_traiter', perdus: 'avec' })
  })

  it('le lien d’une vue enregistrée sans vue ni filtre n’ouvre pas « À traiter »', async () => {
    crmApi.listSavedViews.mockResolvedValue({ data: [{
      id: 1, name: 'Tout', payload: { view: 'kanban', filters: {} },
    }] })
    installerShimsJsdom({ pointerCapture: true })
    const personne = userEvent.setup()
    monter()
    await montre('Signor')
    await personne.click(screen.getByRole('button', { name: /^Autres listes/ }))
    await personne.click(await screen.findByRole('button', { name: 'Copier le lien de la vue Tout' }))
    const lien = new URL(await navigator.clipboard.readText())
    // L5F-307 — la vue enregistrée est un choix : le lien la porte, même « Par étape ».
    expect(lien.searchParams.get('view')).toBe('kanban')
    // La personne qui reçoit le lien n'a ni session ni vue enregistrée.
    sessionStorage.clear()
    crmApi.listSavedViews.mockResolvedValue({ data: [] })
    await recharger(`/crm/leads${lien.search}`)
    await montre('Signor')
    expect(rangee().getByRole('button', { name: /^À traiter/ })).toHaveAttribute('aria-pressed', 'false')
  })
})

describe('« Exporter » envoie les leads que l’écran courant annonce', () => {
  it.each([
    ['Pipeline', null, [1]],
    ['Graphiques', 'Graphiques', [1, 3, 4]],
    ['Calendrier', 'Calendrier', [1, 3, 4]],
    ['Carte', 'Carte', [1, 3, 4]],
    ['Prévision (sans les signés)', 'Prévision', [1, 4]],
  ])('%s', async (_cas, vue, ids) => {
    crmApi.exportLeadsXlsx.mockRejectedValue(new Error('peu importe'))
    await ouvrir()
    if (vue) {
      await userEvent.click(screen.getByRole('button', { name: /^Autres vues/ }))
      await userEvent.click(await screen.findByRole('menuitem', { name: vue }))
      await screen.findByTestId('recu')
    }
    await userEvent.click(screen.getByRole('button', { name: /^Autres actions de la liste/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: /^Exporter/ }))
    await waitFor(() => expect(crmApi.exportLeadsXlsx).toHaveBeenCalledTimes(1))
    expect([...crmApi.exportLeadsXlsx.mock.calls[0][0]].sort()).toEqual(ids)
  })
})

describe('la date du bandeau est celle du Maroc', () => {
  afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllEnvs() })

  it('poste à l’heure de Kiribati, déjà le lendemain : le bandeau reste au 28 décembre', async () => {
    vi.stubEnv('TZ', 'Pacific/Kiritimati')
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-28T13:00:00Z'))
    expect(new Date().getDate()).toBe(29)
    installerShimsJsdom({ pointerCapture: true })
    monter({ url: '/crm/leads?view=liste' })
    await montre('Alpha')
    expect(document.querySelector('.lp-bandeau-date')).toHaveTextContent('Lundi 28 décembre')
  })
})

describe('« Effacer les filtres » : un seul effet, et l’on reste dans la vue', () => {
  const boutons = () => screen.queryAllByRole('button', { name: 'Effacer les filtres' })
  const DECLENCHEURS = {
    'le panneau des filtres': ['liste', async () => {
      await ouvrirFiltres()
      return boutons().find((b) => b.closest('[role="dialog"]'))
    }],
    'la rangée des facettes': ['liste', () => boutons().find((b) => b.closest('.lp-facet-row'))],
    'le kanban vide': ['kanban', () => boutons().find((b) => !b.classList.contains('fb-clear'))],
    'le graphique': ['graphique', async () => {
      await screen.findByTestId('recu')
      return boutons().find((bouton) => !bouton.classList.contains('fb-clear'))
    }],
  }
  const VUES = {
    '« À traiter »': { vue: 'a_traiter' },
    'la liste « Archivés »': { archived: 'seuls' },
    'la liste « Froid »': { stage: COLD_STAGE },
  }
  const CAS = Object.keys(DECLENCHEURS).flatMap((d) => Object.keys(VUES).map((v) => [d, v]))

  it.each(CAS)('%s, dans %s : filtres et recherche partent, la vue reste', async (quoi, ou) => {
    const [view, trouver] = DECLENCHEURS[quoi]
    const reste = VUES[ou]
    installerShimsJsdom({ pointerCapture: true })
    monter({ url: `/crm/leads?${new URLSearchParams({ view, ...reste, priorite: 'haute', q: 'zzz' })}` })
    let bouton
    await waitFor(async () => {
      bouton = await trouver()
      expect(bouton).toBeTruthy()
    }, { timeout: 15000 })
    await userEvent.click(bouton)
    await waitFor(() => expect(params().get('priorite')).toBeNull())
    expect(params().get('q')).toBeNull()
    for (const cle of ['vue', 'archived', 'stage']) {
      expect([cle, params().get(cle)]).toEqual([cle, reste[cle] ?? null])
    }
    // Plus rien à effacer : le bouton, qui ne ferait rien, disparaît.
    await waitFor(() => expect(boutons()).toHaveLength(0))
  })
})

// Lot 2 — les vues ne montent que les premiers leads ; un lead neuf, sans échéance, se range après eux.
describe('plus de 300 leads : celui qu’on vient de créer est à l’écran tout de suite', () => {
  const defiles = []
  beforeEach(() => {
    defiles.length = 0
    Element.prototype.scrollIntoView = vi.fn(function () { defiles.push(this.textContent) })
    const results = Array.from({ length: 320 }, (_, i) => lead(i + 1, `Ancien ${i + 1}`, { relance_date: '2026-01-05' }))
    crmApi.getLeads.mockResolvedValue({ data: { ...LISTE, count: 320, results, next: null } })
    crmApi.createLead.mockResolvedValue({ data: lead(900, 'Toute Neuve') })
    // Aucune lecture ne revient après la création : l'écran ne peut pas en dépendre.
    crmApi.getLead.mockReset().mockReturnValue(new Promise(() => {}))
  })
  afterEach(() => { delete Element.prototype.scrollIntoView; crmApi.getLead.mockReset(); crmApi.createLead.mockReset() })

  it.each([
    ['la liste', 'liste', createLead], ['la liste, saisie express', 'liste', creerLeadPuisRelire],
    ['« Par étape »', 'kanban', createLead], ['« Par étape », saisie express', 'kanban', creerLeadPuisRelire],
  ])('dans %s', async (_cas, vue, creer) => {
    installerShimsJsdom({ pointerCapture: true })
    const { store } = monter({ url: `/crm/leads?vue=a_traiter&tri=urgence&view=${vue}` })
    await screen.findAllByText('Ancien 1', {}, { timeout: 15000 })
    expect(screen.queryByText('Ancien 320')).toBeNull()
    await act(async () => { store.dispatch(creer({ nom: 'Toute Neuve' })) })
    expect(screen.getAllByText('Toute Neuve').length).toBeGreaterThan(0)
    expect(screen.queryByText('Ancien 320')).toBeNull()  // le plafond tient : une ligne de plus, pas toutes
    // Le tableau repère la ligne (jsdom n'a pas de hauteurs : elle y est toujours « visible ») ; le board défile.
    if (vue === 'liste') expect(screen.getByRole('link', { name: 'Toute Neuve' }).closest('tr')).toHaveClass('lv-row-repere')
    else expect(defiles.some((t) => t.includes('Toute Neuve'))).toBe(true)
  }, 60000)
})

// L5F-163 — `?owner=` : un nom, « Sans responsable », ou l'identifiant d'un lien du cockpit.
describe('le filtre Responsable, une fois écrit dans l’adresse', () => {
  const LEADS = [
    lead(1, 'Alpha', { owner: 7, owner_nom: 'sara' }),
    lead(2, 'Orphelin', { owner: null, owner_nom: null }),
  ]
  const servis = () => crmApi.getLeads.mockResolvedValue(
    { data: { ...LISTE, count: 2, results: LEADS, next: null } })
  const puce = () => rangee().getByRole('button', { name: /^À traiter/ }).textContent
  const ecrite = (valeur) => waitFor(() => expect(params().get('owner')).toBe(valeur))

  it('« Autres listes » > « Sans responsable » : ses leads, et « À traiter » garde son nombre', async () => {
    servis()
    await ouvrir()
    await waitFor(() => expect(puce()).toMatch(/2$/))
    await userEvent.click(screen.getByRole('button', { name: /^Autres listes/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: /^Sans responsable/ }))
    await ecrite('__sans__')
    await montre('Orphelin')
    expect(screen.queryByText('Alpha')).toBeNull()
    expect(puce()).toMatch(/2$/)
    expect(crmApi.leadCompteurs.mock.calls.some(([p]) => p?.owner === '__sans__')).toBe(false)
  })

  it.each([['nom', 'sara'], ['identifiant', '7']])('un lien par %s montre les leads de la personne', async (_cas, valeur) => {
    servis()
    installerShimsJsdom({ pointerCapture: true })
    monter({ url: `/crm/leads?view=liste&owner=${valeur}` })
    await montre('Alpha')
    await ecrite('sara')
    await montre('Alpha')
    expect(screen.queryByText('Orphelin')).toBeNull()
  })

  it('un filtre refusé par le serveur est retiré, dit en clair et oublié', async () => {
    servis()
    crmApi.leadCompteurs.mockReset().mockImplementation(async (p) => {
      if (!p.owner) return { data: [] }
      throw Object.assign(new Error('400'), { response: { status: 400, data: { owner: ['Un nombre entier est attendu.'] } } })
    })
    installerShimsJsdom({ pointerCapture: true })
    monter({ url: '/crm/leads?view=liste&owner=99999999999999999999' })
    await montre('Orphelin')
    await montre('Alpha')
    await ecrite(null)
    expect(toastError).toHaveBeenCalledWith('Filtre « Responsable » non reconnu : il a été retiré.')
    expect(JSON.parse(sessionStorage.getItem('taqinor.leads.filters')).owner).toBe('')
  })
})
