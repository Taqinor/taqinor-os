import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '../../test/relancesSuiviHarness'
import { isAdminOrResponsableMock } from '../../test/relancesSuiviMocks'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ReactReduxContext } from 'react-redux'
import RelancesEquipePanel from './RelancesEquipePanel'
import RelancesSuiviPage from './RelancesSuiviPage'

/* CAD100 (moitié écran de CAD87) — les deux tableaux de `mesure_cadence`
   (taux de joint par touche × heure × jour × canal, signatures par nombre
   de touches consommées) rendus TELS QUELS sur « Suivi des relances »,
   en LECTURE SEULE. Charge utile = l'exemple COMMITTÉ
   (`apps/crm/contract_samples/mesure_cadence.json`, PACT10). */
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'

const MESURE = exempleContrat('crm', 'mesure_cadence')

vi.mock('../../api/crmApi', async () => (await import('../../test/relancesSuiviMocks')).crmApiSuivi({
  getRelanceEtapesSuivi: vi.fn(() => Promise.resolve({
      data: { results: [], resume: { a_faire: 0, en_retard: 0, fait: 0, sautee: 0, annulee: 0 } },
    })),
  getMesureCadence: vi.fn(),
}))

import crmApi from '../../api/crmApi'
import api from '../../api/axios'

// L5S-245 — la carte « prise en main » lit `api` en direct, hors du mock de `crmApi` :
// réponse neutre (non accordée, aucune fiche d'exemple), aucun réseau réel.
beforeEach(() => {
  isAdminOrResponsableMock.mockReturnValue(false)
  crmApi.getMesureCadence.mockResolvedValue(reponseContrat('crm', 'mesure_cadence'))
  vi.spyOn(api, 'get').mockImplementation((url) => Promise.resolve({
    data: url.includes('fiche-exemple')
      ? { fiche: null } : exempleContrat('onboarding', 'prise_en_main_moi', 'exemple_non_accorde'),
  }))
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('RelancesSuiviPage — CAD100 (KPI touche × heure × jour × canal)', () => {
  it('rend les deux tableaux à partir de la réponse serveur, telle quelle', async () => {
    mount()
    const panneau = await screen.findByTestId('mesure-cadence-panel')
    const premierCreneau = MESURE.taux_joint_par_creneau[0]
    expect(within(panneau).getByText(`${premierCreneau.taux_joint_pct} %`)).toBeInTheDocument()
    // Scopé à CE tableau (CAD178 ajoute un troisième tableau qui porte AUSSI
    // le libellé « WhatsApp », sur son geste plutôt que sur un canal — une
    // recherche non scopée sur tout le panneau serait ambiguë).
    const tableauCreneaux = within(panneau).getByTestId('mesure-taux-joint')
    expect(within(tableauCreneaux).getByText('WhatsApp')).toBeInTheDocument()
    // index 1 (touches=5, signatures=3) : « 3 » n'entre en collision avec
    // AUCUNE autre cellule exacte du panneau (contrairement à « 1 », qui est
    // aussi l'ordre de la première touche) — getByText exige l'unicité.
    const distribution = MESURE.signatures_par_touches_consommees[1]
    expect(within(panneau).getByText(String(distribution.signatures))).toBeInTheDocument()
  })

  it('rien n\'y est modifiable (lecture seule : aucun input/select dans le panneau)', async () => {
    mount()
    const panneau = await screen.findByTestId('mesure-cadence-panel')
    expect(panneau.querySelectorAll('input, select, button')).toHaveLength(0)
  })

  it('un dénominateur nul reste `null` côté écran : jamais un 0 % fabriqué', async () => {
    crmApi.getMesureCadence.mockResolvedValue({
      data: {
        ...MESURE,
        taux_joint_par_creneau: [{ ...MESURE.taux_joint_par_creneau[0], closes: 0, joints: 0, taux_joint_pct: null }],
      },
    })
    mount()
    const panneau = await screen.findByTestId('mesure-cadence-panel')
    expect(within(panneau).getByText('—')).toBeInTheDocument()
  })

  it('crmApi.getMesureCadence absente du mock (suites existantes) : repli silencieux, jamais un plantage', async () => {
    const original = crmApi.getMesureCadence
    delete crmApi.getMesureCadence
    expect(() => mount()).not.toThrow()
    await waitFor(() => expect(
      screen.getByText(/Mesure du suivi indisponible/),
    ).toBeInTheDocument())
    crmApi.getMesureCadence = original
  })
})

describe('RelancesSuiviPage — CAD178 (gestes clés par famille d\'appareil)', () => {
  it('rend le troisième tableau, tel quel, à partir de la réponse serveur', async () => {
    mount()
    const panneau = await screen.findByTestId('mesure-cadence-panel')
    const tableau = within(panneau).getByTestId('mesure-gestes-appareil')
    const premiereLigne = MESURE.gestes_par_appareil[0]
    expect(within(tableau).getByText(String(premiereLigne.total))).toBeInTheDocument()
    // « WhatsApp » y figure aussi (comme geste, pas comme canal) — la colonne
    // « Appareil » qui manquait sur les 4 écrans de cadence (constat CAD86).
    expect(within(tableau).getAllByText('Mobile').length).toBeGreaterThan(0)
    expect(within(tableau).getByText('Tablette')).toBeInTheDocument()
  })

  it('AGR541 — tableau « Par segment » : une ligne par segment, `null` → « — », jamais 0 %', async () => {
    mount()
    const tableau = await screen.findByTestId('mesure-par-segment')
    expect(MESURE.par_segment.map((l) => l.segment)).toEqual(
      ['residentiel', 'commercial', 'industriel', 'agricole', 'non_renseigne'])
    for (const ligne of MESURE.par_segment) {
      expect(within(tableau).getByTestId(`mesure-segment-${ligne.segment}`)).toBeInTheDocument()
    }
    const residentiel = within(tableau).getByTestId('mesure-segment-residentiel')
    const res = MESURE.par_segment[0]
    expect(residentiel).toHaveTextContent('Résidentiel')
    expect(residentiel).toHaveTextContent(`${res.taux_joint_pct} %`)
    expect(residentiel).toHaveTextContent(`${res.taux_froid_pct} %`)
    // Non renseigné : délai de signature `null` côté serveur → « — ».
    const nonRenseigne = MESURE.par_segment.find((l) => l.segment === 'non_renseigne')
    expect(nonRenseigne.delai_median_signature_jours).toBeNull()
    const cellules = within(within(tableau).getByTestId('mesure-segment-non_renseigne'))
      .getAllByRole('cell').map((c) => c.textContent)
    expect(cellules).toContain('—')
    expect(cellules.join(' ')).not.toMatch(/\b0 %/)
    expect(within(tableau).getByTestId('aide-incoherents'))
      .toHaveTextContent('leads non agricoles avec un devis agricole — corriger le type sur la fiche')
    expect(tableau.querySelectorAll('input, select, button')).toHaveLength(0)
  })

  it('AGR541 — contrat vide : chaque taux `null` s’affiche « — »', async () => {
    crmApi.getMesureCadence.mockResolvedValue(reponseContrat('crm', 'mesure_cadence', 'exemple_vide'))
    mount()
    const tableau = await screen.findByTestId('mesure-par-segment')
    const agricole = within(tableau).getByTestId('mesure-segment-agricole')
    expect(agricole.textContent).not.toMatch(/%/)
    expect(within(agricole).getAllByText('—').length).toBeGreaterThanOrEqual(4)
  })

  it('aucun geste compté rend « — », jamais une ligne à zéro fabriquée', async () => {
    crmApi.getMesureCadence.mockResolvedValue({
      data: { ...MESURE, gestes_par_appareil: [] },
    })
    mount()
    const panneau = await screen.findByTestId('mesure-cadence-panel')
    expect(screen.queryByTestId('mesure-gestes-appareil')).not.toBeInTheDocument()
    expect(within(panneau).getAllByText('—').length).toBeGreaterThan(0)
  })
})

describe('RelancesSuiviPage — CIQ519 (colonnes C&I du tableau « Par segment »)', () => {
  const ligne = (segment) => MESURE.par_segment.find((l) => l.segment === segment)

  it('rend les quatre colonnes servies par le contrat, telles quelles', async () => {
    mount()
    const tableau = await screen.findByTestId('mesure-par-segment')
    for (const titre of [
      'Attentes par raison', 'Étapes converties (e-mail / appel)',
      'Joints par créneau', 'Délais devis → signature (jours)',
    ]) {
      expect(within(tableau).getByText(titre)).toBeInTheDocument()
    }
    const commercial = within(tableau).getByTestId('mesure-segment-commercial')
    const servi = ligne('commercial')
    // Attentes par raison : libellés de la table du parcours, comptes du serveur.
    expect(within(commercial).getByTestId('mesure-attentes-par-raison'))
      .toHaveTextContent(`La direction / le comité : ${servi.attente_accord_par_raison.direction}`)
    expect(within(commercial).getByTestId('mesure-attentes-par-raison'))
      .toHaveTextContent(`La banque / l'organisme de financement : ${servi.attente_accord_par_raison.financement}`)
    expect(within(commercial).getByTestId('mesure-touches-converties')).toHaveTextContent(
      `e-mail : ${servi.touches_converties.email} · appel : ${servi.touches_converties.appel}`)
    expect(within(commercial).getByTestId('mesure-joints-par-creneau')).toHaveTextContent(
      `Matin : ${servi.joints_par_creneau.matin}`)
    // La liste des délais, telle quelle.
    expect(within(commercial).getByTestId('mesure-delais-signature'))
      .toHaveTextContent(servi.delais_signature_jours.join(' · '))
  })

  it('`null` s’affiche « — » : jamais un 0 ni un % fabriqué', async () => {
    mount()
    const tableau = await screen.findByTestId('mesure-par-segment')
    const industriel = within(tableau).getByTestId('mesure-segment-industriel')
    expect(ligne('industriel').joints_par_creneau).toBeNull()
    expect(within(industriel).getByTestId('mesure-joints-par-creneau')).toHaveTextContent('—')
    expect(within(industriel).getByTestId('mesure-delais-signature')).toHaveTextContent('—')
    expect(within(industriel).getByTestId('mesure-attentes-par-raison')).toHaveTextContent('—')
  })

  it('contrat vide : les nouvelles colonnes restent en lecture seule et sans pourcentage', async () => {
    crmApi.getMesureCadence.mockResolvedValue(reponseContrat('crm', 'mesure_cadence', 'exemple_vide'))
    mount()
    const tableau = await screen.findByTestId('mesure-par-segment')
    const commercial = within(tableau).getByTestId('mesure-segment-commercial')
    expect(within(commercial).getByTestId('mesure-joints-par-creneau')).toHaveTextContent('—')
    expect(within(commercial).getByTestId('mesure-delais-signature')).toHaveTextContent('—')
    expect(tableau.querySelectorAll('input, select, button')).toHaveLength(0)
  })
})

/* Gel : la vue d'équipe avec 0, 1 et 3 personnes, et le geste qui confie des
   dossiers (bouton « Déléguer… », boîte « À qui confier … ? »). */
const CONTROLE = exempleContrat('crm', 'controle_suivi')
const EQUIPE = [
  { id: 101, username: 'commerciale.a', first_name: 'Commerciale A' },
  { id: 102, username: 'commercial.b', first_name: 'Commercial B' },
  { id: 103, username: 'commerciale.c', first_name: 'Commerciale C' },
]
const MOI = { id: 42, username: 'le.responsable', first_name: 'Le responsable' }
const PASSATION = 'Poser une étape de passation sur chaque dossier déjà contacté (message à envoyer par vous)'

const serviEquipe = (n) => ({
  data: {
    ...CONTROLE,
    commerciaux: EQUIPE.slice(0, n).map((u) => ({ id: u.id, nom: u.first_name })),
    par_commercial: EQUIPE.slice(0, n).map((u, i) => ({
      ...CONTROLE.par_commercial[0], id: u.id, nom: u.first_name, du: 30 - i,
    })),
  },
})

function monterResponsable({ permissions = [] } = {}) {
  const etat = { auth: { user: { id: MOI.id }, role: 'responsable', permissions } }
  const store = { getState: () => etat, subscribe: () => () => {} }
  render(
    <ReactReduxContext.Provider value={{ store }}>
      <MemoryRouter><RelancesSuiviPage /></MemoryRouter>
    </ReactReduxContext.Provider>,
  )
}

const preparer = (n) => {
  isAdminOrResponsableMock.mockReturnValue(true)
  crmApi.getControleSuivi.mockResolvedValue(serviEquipe(n))
  crmApi.getAssignableUsers.mockResolvedValue({ data: [MOI, ...EQUIPE.slice(0, n)] })
}

const options = (boite) => within(boite).getAllByRole('option').map((o) => o.textContent)

describe('RelancesSuiviPage — vue d’équipe avec 0, 1 et 3 personnes', () => {
  it('0 personne : les tuiles et « — » à la place des barres', async () => {
    preparer(0)
    render(<RelancesEquipePanel />)
    const panneau = await screen.findByTestId('relances-equipe-panel')
    expect(await within(panneau).findByTestId('equipe-tuiles')).toBeInTheDocument()
    expect(within(panneau).queryByTestId('equipe-barres')).not.toBeInTheDocument()
    expect(within(within(panneau).getByRole('region', { name: 'Par commercial' })).getByText('—'))
      .toBeInTheDocument()
  })

  it('société sans données (exemple_vide) : une phrase, ni tuiles ni barres', async () => {
    isAdminOrResponsableMock.mockReturnValue(true)
    crmApi.getControleSuivi.mockResolvedValue(reponseContrat('crm', 'controle_suivi', 'exemple_vide'))
    render(<RelancesEquipePanel />)
    expect(await screen.findByTestId('equipe-vide'))
      .toHaveTextContent('Pas encore de données sur cette période.')
    expect(screen.queryByTestId('equipe-tuiles')).not.toBeInTheDocument()
  })

  it.each([1, 3])('%i personne(s) : une barre chacune dans l’ordre servi, chiffres du serveur', async (n) => {
    preparer(n)
    render(<RelancesEquipePanel />)
    const barres = await screen.findByTestId('equipe-barres')
    const lignes = within(barres).getAllByRole('listitem')
    expect(lignes).toHaveLength(n)
    const s = CONTROLE.par_commercial[0]
    lignes.forEach((li, i) => {
      expect(within(li).getByRole('button', { name: EQUIPE[i].first_name })).toBeInTheDocument()
      expect(within(li).getByRole('img')).toHaveAttribute('aria-label',
        `${EQUIPE[i].first_name} : ${30 - i} étape(s) jugée(s) — ${s.ouvert} toujours en retard, `
        + `${s.en_retard} traitées en retard, ${s.a_temps} à temps, ${s.sautees} sautées`)
      expect(li).toHaveTextContent(`${s.en_retard_actuel} en retard`)
    })
  })

  it.each([0, 1, 3])('%i collègue(s) : « Déléguer mes dossiers » ouvre la liste des collègues, sans moi', async (n) => {
    const user = userEvent.setup()
    preparer(n)
    monterResponsable()
    await user.click(await screen.findByRole('button', { name: 'Déléguer mes dossiers' }))
    const boite = await screen.findByTestId('delegation-dialog')
    expect(boite).toHaveTextContent('À qui confier vos dossiers ?')
    const attendu = ['Choisir…', ...EQUIPE.slice(0, n).map((u) => u.first_name)]
    await waitFor(() => expect(options(boite)).toEqual(attendu))
    expect(within(boite).getByRole('button', { name: 'Déléguer' })).toBeDisabled()
    expect(within(boite).queryByRole('button', { name: /confier/i })).not.toBeInTheDocument()
  })
})

describe('RelancesSuiviPage — confier des dossiers : le corps d’API exact', () => {
  beforeEach(() => {
    crmApi.apercuDelegation = vi.fn(() => Promise.resolve(reponseContrat('crm', 'lead_deleguer', 'exemple_apercu')))
    crmApi.deleguerDossiers = vi.fn(() => Promise.resolve(reponseContrat('crm', 'lead_deleguer', 'exemple')))
  })

  const ouvrirEtChoisir = async (user, bouton, vers) => {
    await user.click(await screen.findByRole('button', { name: bouton }))
    const boite = await screen.findByTestId('delegation-dialog')
    await within(boite).findByRole('option', { name: vers.first_name })
    await user.selectOptions(within(boite).getByLabelText('Collègue'), String(vers.id))
    await within(boite).findByTestId('delegation-apercu')
    return boite
  }

  it.each([1, 3])('%i collègue(s), mes dossiers : GET {vers} puis POST {vers, prevenir_clients:false}, et la file est relue', async (n) => {
    const user = userEvent.setup()
    preparer(n)
    monterResponsable()
    const vers = EQUIPE[n - 1]
    const boite = await ouvrirEtChoisir(user, 'Déléguer mes dossiers', vers)
    expect(crmApi.apercuDelegation.mock.calls).toEqual([[{ vers: String(vers.id) }]])
    const ap = exempleContrat('crm', 'lead_deleguer', 'exemple_apercu')
    expect(within(boite).getByTestId('delegation-apercu')).toHaveTextContent(
      `${ap.dossiers} dossiers, dont ${ap.etapes_ouvertes} étapes ouvertes (${ap.etapes_en_retard} en retard), passeront à ${ap.vers_nom}.`)
    const lectures = crmApi.getRelanceEtapesSuivi.mock.calls.length
    await user.click(within(boite).getByRole('button', { name: 'Déléguer' }))
    await waitFor(() => expect(screen.queryByTestId('delegation-dialog')).not.toBeInTheDocument())
    expect(crmApi.deleguerDossiers.mock.calls).toStrictEqual([[{ vers: vers.id, prevenir_clients: false }]])
    await waitFor(() => expect(crmApi.getRelanceEtapesSuivi.mock.calls.length).toBeGreaterThan(lectures))
  })

  it('constat : dossiers d’un collègue choisi au sélecteur « Responsable » — libellé à l’identifiant, moi proposé, POST {vers, prevenir_clients:true, de}', async () => {
    const user = userEvent.setup()
    preparer(3)
    monterResponsable()
    await screen.findByRole('button', { name: 'Déléguer mes dossiers' })
    await user.click(screen.getByRole('combobox', { name: 'Responsable' }))
    await user.click(await screen.findByRole('option', { name: 'commercial.b' }))
    const boite = await ouvrirEtChoisir(user, 'Déléguer les dossiers de commercial.b', EQUIPE[2])
    expect(boite).toHaveTextContent('À qui confier les dossiers de commercial.b ?')
    expect(options(boite)).toEqual(['Choisir…', 'Le responsable', 'Commerciale A', 'Commerciale C'])
    expect(crmApi.apercuDelegation.mock.calls).toEqual([[{ vers: '103', de: 102 }]])
    await user.click(within(boite).getByLabelText(PASSATION))
    await user.click(within(boite).getByRole('button', { name: 'Déléguer' }))
    await waitFor(() => expect(screen.queryByTestId('delegation-dialog')).not.toBeInTheDocument())
    expect(crmApi.deleguerDossiers.mock.calls).toStrictEqual([[{ vers: 103, prevenir_clients: true, de: 102 }]])
  })

  it('refus du serveur à l’envoi : dit sous « Collègue », la boîte reste ouverte', async () => {
    const user = userEvent.setup()
    preparer(1)
    const refus = exempleContrat('crm', 'lead_deleguer', 'exemple_refus')
    crmApi.deleguerDossiers.mockRejectedValue({ response: { status: 400, data: refus } })
    monterResponsable()
    const boite = await ouvrirEtChoisir(user, 'Déléguer mes dossiers', EQUIPE[0])
    await user.click(within(boite).getByRole('button', { name: 'Déléguer' }))
    expect(await within(boite).findByText(`« Collègue » : ${refus.vers[0]}`)).toBeInTheDocument()
    expect(screen.getByTestId('delegation-dialog')).toBeInTheDocument()
  })

  it('sans le droit « crm_reassign » (rôle fin) : aucun bouton pour confier', async () => {
    preparer(3)
    monterResponsable({ permissions: ['crm_view'] })
    expect(await screen.findByRole('button', { name: 'Équipe 3 personnes' })).toBeInTheDocument()
    expect(screen.queryByTestId('bouton-deleguer-dossiers')).not.toBeInTheDocument()
  })
})
