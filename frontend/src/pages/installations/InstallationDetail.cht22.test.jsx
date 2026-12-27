import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest'
import { screen, cleanup, waitFor, within } from '@testing-library/react'
import { renderInstallationDetail } from '../../test/installationDetailHarness'
import { polyfillResizeObserver } from '../../test/selectNatif'
import userEvent from '@testing-library/user-event'
import { exempleContrat } from '../../test/fixtures/contractSamples'
import { demanderPasseOutre, effetDuPasseOutre, estRefusFranchissable, messageDuRefus } from '../../lib/passeOutre'

/* ============================================================================
   CHT22 — Un seul niveau de qualité pour changer le statut.
   ----------------------------------------------------------------------------
   Le Select legacy ±1 (onglet Aperçu, section « Chantier ») ignorait les
   gates CH2 : une transition bloquée finissait en message d'erreur brut au
   save, alors que le stepper CH6 (ChantierGateTimeline, onglet Jalons &
   gates) affiche la liste à puces des raisons (`data-testid=
   "ch6-blocked-reasons"`, déjà couvert par ChantierGateTimeline.test.jsx).
   Ce test verrouille le SECOND chemin : la même 400 `{statut: [...]}`
   (`views/installation.py` -> `TransitionRefusee`) rend désormais le MÊME
   format, jamais un message brut sérialisé.

   Patron établi (WIR243/PaieParametres.test.jsx) : Radix Select ne s'ouvre
   pas de façon fiable sous jsdom (portail + pointer events) — remplacer les
   primitives Select par un <select> natif, le reste de `../../ui` reste réel.
   Le `id` porté par `SelectTrigger` (association label <-> champ, ex.
   "ch-statut") est reporté sur le <select> natif rendu par le mock.
   ========================================================================== */

beforeAll(polyfillResizeObserver)

vi.mock('../../ui', async (importActual) => (await import('../../test/selectNatif'))
  .avecSelectNatifSimple(await importActual(), { role: 'combobox', idDuTrigger: true }))

const RAISON = "Le pack de remise client n'est pas complet."

vi.mock('../../api/installationsApi', async () => ({
  default: {
    ...(await import('../../test/selectNatif')).installationsLecturesVides,
    getReservesChantier: vi.fn(() => Promise.resolve({ data: [] })),
    updateInstallation: vi.fn(() => Promise.reject({
      response: { data: { statut: [RAISON] } },
    })),
  },
}))

vi.mock('../../api/savApi', async () => (await import('../../test/selectNatif')).savApiMock)

vi.mock('../../api/crmApi', async () => (await import('../../test/selectNatif')).crmApiMock)

vi.mock('../../api/ventesApi', async () => (await import('../../test/selectNatif')).ventesApiMock)

import InstallationDetail from './InstallationDetail'
import installationsApi from '../../api/installationsApi'

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('InstallationDetail — statut bloqué : raisons visibles (CHT22)', () => {
  it('affiche la liste à puces des raisons (format ch6-blocked-reasons) au lieu d\'un message brut', async () => {
    const user = userEvent.setup()
    renderInstallationDetail({
      id: 801, reference: 'CH-CHT22-801', statut: 'signe', annule: false,
    })

    const select = await screen.findByLabelText('Statut')
    await user.selectOptions(select, 'materiel_commande')
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))

    const bloc = await screen.findByTestId('ch6-blocked-reasons')
    expect(bloc).toHaveTextContent(RAISON)
    // Jamais le message brut générique EN PLUS du format à puces.
    expect(screen.queryByText('Enregistrement impossible.')).toBeNull()
  })
})

describe('InstallationDetail — T10-3 refus d’enregistrer, dit une fois et en clair', () => {
  const enregistrer = async (corps, onglet) => {
    const user = userEvent.setup()
    installationsApi.updateInstallation.mockRejectedValueOnce(corps)
    renderInstallationDetail({ id: 803, reference: 'CH-T103', statut: 'signe', annule: false })
    await user.type(await screen.findByLabelText('Horaires d\'accès'), 'long')
    if (onglet) await user.click(screen.getByRole('tab', { name: onglet }))
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
  }

  it.each([
    ['texte trop long', { response: { status: 400, data: { horaires_acces: ['Assurez-vous que ce champ comporte au plus 200 caractères.'] } } },
      'Horaires d’accès : 200 caractères au plus, raccourcissez le texte.'],
    ['deux champs', { response: { status: 400, data: { site_ville: ['Refus un.'], notes: ['Refus deux.'] } } }, 'Ville : Refus un. Notes : Refus deux.'],
    ['réponse jamais arrivée', { message: 'timeout of 20000ms exceeded' }, /l'action a peut-être abouti/],
  ])('%s', async (_cas, corps, phrase) => {
    await enregistrer(corps)
    expect(await screen.findAllByText(phrase)).toHaveLength(1)
    expect(installationsApi.updateInstallation.mock.lastCall[2]).toEqual({ suppressErrorToast: true })
  })

  it('étape refusée, vue depuis un autre onglet : le renvoi vers « Aperçu » est dit', async () => {
    await enregistrer({ response: { status: 400, data: { statut: ['Acompte non reçu.'] } } }, /Matériel/)
    expect(await screen.findByText(/les raisons sont dans l’onglet « Aperçu »/)).toBeInTheDocument()
  })
})

/* ACHT1500 — refus du serveur côté fiche ; exemples du contrat chantier_changer_statut.json. */
describe('InstallationDetail — ACHT1500 saut d’étapes', () => {
  const directeur = { role: 'normal', role_nom: 'Directeur', permissions: ['passe_outre_directeur', 'journal_activite_voir', 'installation_gerer'] }
  const responsable = { ...directeur, role_nom: 'Commercial responsable', permissions: ['installation_gerer'] }
  const etapes = () => [...screen.getByLabelText('Statut').options].map((o) => o.value).filter(Boolean)

  it('Directeur : les étapes suivantes sont offertes et le saut part au serveur', async () => {
    const user = userEvent.setup()
    installationsApi.updateInstallation.mockResolvedValueOnce({ data: { id: 811, statut: 'installe' } })
    renderInstallationDetail({ id: 811, reference: 'CH-811', statut: 'signe', annule: false }, directeur)
    await user.selectOptions(await screen.findByLabelText('Statut'), 'installe')
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await waitFor(() => expect(installationsApi.updateInstallation).toHaveBeenCalledWith(811, { statut: 'installe' }, { suppressErrorToast: true }))
  })

  it('autre profil : un pas à la fois ; Directeur : toutes les étapes, recul compris', async () => {
    const premier = renderInstallationDetail({ id: 812, reference: 'CH-812', statut: 'signe', annule: false }, responsable)
    await screen.findByLabelText('Statut')
    expect(etapes()).toEqual(['signe', 'materiel_commande'])
    premier.unmount()
    renderInstallationDetail({ id: 813, reference: 'CH-813', statut: 'en_cours', annule: false }, directeur)
    await screen.findByLabelText('Statut')
    expect(etapes()).toEqual(['signe', 'materiel_commande', 'planifie', 'en_cours', 'installe', 'receptionne', 'cloture'])
    expect(screen.getByText(/Vous pouvez en sauter ou reculer de plusieurs/)).toBeInTheDocument()
  })

  it('saut arrêté par une condition : la phrase du serveur est dite telle quelle', async () => {
    const user = userEvent.setup()
    const corps = exempleContrat('installations', 'chantier_changer_statut', 'exemple_409_saut_arrete_par_une_condition')
    installationsApi.updateInstallation.mockRejectedValueOnce({ response: { status: 409, data: corps } })
    renderInstallationDetail({ id: 814, reference: 'CH-814', statut: 'signe', annule: false }, directeur)
    await user.selectOptions(await screen.findByLabelText('Statut'), 'installe')
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    expect(await screen.findByTestId('ch6-blocked-reasons')).toHaveTextContent(corps.statut[0])
  })

  it('« Marquer réceptionné » refusé : la phrase du serveur, pas un message générique', async () => {
    const user = userEvent.setup()
    installationsApi.updateInstallation.mockRejectedValueOnce({ response: { status: 409, data: { statut: [RAISON] } } })
    renderInstallationDetail({ id: 815, reference: 'CH-815', statut: 'installe', annule: false })
    await user.click(await screen.findByRole('button', { name: 'Marquer réceptionné' }))
    expect(await screen.findByText(RAISON)).toBeInTheDocument()
    expect(screen.queryByText(/Passage à « Réceptionné » impossible/)).toBeNull()
  })

  it('« Marquer réceptionné » : le dialogue de l’ERP nomme les réserves ouvertes ; « Annuler » n’envoie rien', async () => {
    const user = userEvent.setup()
    const natif = vi.spyOn(window, 'confirm')
    const reserve = (id, description, plus) => ({ id, description, statut: 'ouverte', retrait: null, ...plus })
    installationsApi.getReservesChantier.mockResolvedValue({ data: [reserve(1, 'Goulotte à refixer'), reserve(2, 'Étiquette absente'), reserve(3, 'Doublon', { retrait: { motif: 'x' } })] })
    installationsApi.updateInstallation.mockClear()
    renderInstallationDetail({ id: 816, reference: 'CH-816', statut: 'installe', annule: false, checklist_completion: 40 })
    await user.click(await screen.findByRole('button', { name: 'Marquer réceptionné' }))
    const dialogue = await screen.findByRole('alertdialog')
    expect(dialogue).toHaveTextContent('2 réserves encore ouvertes : Goulotte à refixer ; Étiquette absente. La checklist est faite à 40 %.')
    await user.click(within(dialogue).getByRole('button', { name: 'Annuler' }))
    expect(installationsApi.updateInstallation).not.toHaveBeenCalled()
    expect(natif).not.toHaveBeenCalled()
    installationsApi.getReservesChantier.mockResolvedValue({ data: [] })
  })

  it('« Marquer réceptionné », réserves illisibles : c’est dit ; confirmer enregistre', async () => {
    const user = userEvent.setup()
    installationsApi.getReservesChantier.mockRejectedValue(new Error('panne'))
    installationsApi.updateInstallation.mockClear()
    installationsApi.updateInstallation.mockResolvedValueOnce({ data: { id: 817, statut: 'receptionne' } })
    renderInstallationDetail({ id: 817, reference: 'CH-817', statut: 'installe', annule: false })
    await user.click(await screen.findByRole('button', { name: 'Marquer réceptionné' }))
    expect(await screen.findByText(/Les réserves de ce chantier n’ont pas pu être lues/)).toBeInTheDocument()
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Marquer réceptionné' }))
    await vi.waitFor(() => expect(installationsApi.updateInstallation).toHaveBeenCalledWith(817, { statut: 'receptionne' }))
    installationsApi.getReservesChantier.mockResolvedValue({ data: [] })
  })
})

/* APOD12 — le Directeur répond « Annuler » au dialogue commun du passe-outre : le 409 marqué
   revient tel quel à l'écran, qui ne dit RIEN (ni bandeau ni toast) ; la saisie est gardée.
   Le faux d'API rejoue ce que fait l'intercepteur de `api/axios.js` avec les vraies fonctions de
   `lib/passeOutre.js` : le dialogue cliqué ici est le dialogue commun, branché par le harnais. */
describe('InstallationDetail — APOD12 Annuler du passe-outre', () => {
  const directeur = { role: 'normal', role_nom: 'Directeur', permissions: ['passe_outre_directeur', 'journal_activite_voir', 'installation_gerer'] }
  const MARQUE = { detail: 'Ce chantier est clôturé.', code: 'chantier_cloture', passe_outre: 'directeur' }
  const refus = (data) => ({ config: {}, response: { status: 409, data } })
  // Le serveur : 409 marqué sans l'en-tête, chantier servi après « Passer outre ».
  const serveurMarque = (corps, servi) => installationsApi.updateInstallation.mockImplementation(async () => {
    const erreur = refus(corps)
    if (estRefusFranchissable(erreur)
        && await demanderPasseOutre(messageDuRefus(erreur), effetDuPasseOutre(erreur))) return { data: servi }
    throw erreur
  })
  const repondre = async (user, corps, bouton) => {
    const boite = await screen.findByRole('alertdialog')
    expect(boite).toHaveTextContent(corps.detail)
    if (bouton === 'Passer outre') {
      // Le motif est offert, jamais exigé (décision du fondateur).
      expect(within(boite).getByRole('button', { name: bouton })).toBeEnabled()
      await user.type(within(boite).getByRole('textbox', { name: /Motif/ }), 'Pose faite en avance')
    }
    await user.click(within(boite).getByRole('button', { name: bouton }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Mettre à jour' })).toBeEnabled())
  }
  // `vi.clearAllMocks` garde une implémentation posée : on rend celle du fichier.
  afterEach(() => installationsApi.updateInstallation
    .mockImplementation(() => Promise.reject({ response: { data: { statut: [RAISON] } } })))
  const aucunRefus = (corps) => {
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByTestId('ch6-blocked-reasons')).toBeNull()
    expect(screen.queryByText(corps.statut[0])).toBeNull()
  }

  it('saut d’étapes (exemple du contrat) : Annuler ne laisse aucun refus, Passer outre enregistre', async () => {
    const user = userEvent.setup()
    const corps = exempleContrat('installations', 'chantier_changer_statut', 'exemple')
    expect(corps.statut).toHaveLength(1)
    expect(corps.passe_outre).toBe('directeur')
    serveurMarque(corps, { id: 821, statut: 'installe' })
    renderInstallationDetail({ id: 821, reference: 'CH-821', statut: 'signe', annule: false }, directeur)
    await user.selectOptions(await screen.findByLabelText('Statut'), 'installe')
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await repondre(user, corps, 'Annuler')
    aucunRefus(corps)
    // Refus annulé : le champ revient au statut du chantier, il se rechoisit pour passer outre.
    expect(screen.getByLabelText('Statut')).toHaveValue('signe')
    expect(installationsApi.updateInstallation).toHaveBeenCalledTimes(1)
    await user.selectOptions(screen.getByLabelText('Statut'), 'installe')
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await repondre(user, corps, 'Passer outre')
    aucunRefus(corps)
    expect(installationsApi.updateInstallation).toHaveBeenCalledTimes(2)
    expect(installationsApi.updateInstallation).toHaveBeenLastCalledWith(821, { statut: 'installe' }, { suppressErrorToast: true })
  })

  it('réouverture d’un chantier clôturé : Annuler ne dit pas au Directeur « seul un Directeur… », le motif reste en vue', async () => {
    const user = userEvent.setup()
    // Aucun exemple de contrat pour ce refus : corps de `serializers_gel_cloture.py::garder_reouverture`.
    const phrase = 'Ce chantier est CLÔTURÉ : seul un Directeur peut le rouvrir.'
    const corps = { detail: phrase, statut: [phrase], passe_outre: 'directeur',
      passe_outre_effet: 'Le chantier clôturé CH-823 sera rouvert.' }
    const sansMotif = { statut: ['Réouverture refusée : un motif de réouverture est obligatoire.'] }
    installationsApi.updateInstallation.mockRejectedValueOnce(refus(sansMotif))
    renderInstallationDetail({ id: 823, reference: 'CH-823', statut: 'cloture', annule: false }, directeur)
    await user.selectOptions(await screen.findByLabelText('Statut'), 'receptionne')
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await user.type(await screen.findByLabelText('Motif de la réouverture (Directeur)'), 'Erreur de clôture')
    serveurMarque(corps, { id: 823, statut: 'receptionne' })
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await repondre(user, corps, 'Annuler')
    aucunRefus(corps)
    expect(screen.queryByText(sansMotif.statut[0])).toBeNull()
    expect(screen.getByLabelText('Motif de la réouverture (Directeur)')).toHaveValue('Erreur de clôture')
    expect(screen.getByLabelText('Statut')).toHaveValue('cloture')
    await user.selectOptions(screen.getByLabelText('Statut'), 'receptionne')
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await repondre(user, corps, 'Passer outre')
    aucunRefus(corps)
    expect(installationsApi.updateInstallation).toHaveBeenCalledTimes(3)
    expect(installationsApi.updateInstallation).toHaveBeenLastCalledWith(
      823, { statut: 'receptionne', motif_reouverture: 'Erreur de clôture' }, { suppressErrorToast: true })
  })

  it('« Marquer réceptionné », 409 marqué : le refus précédent s’efface quand le Directeur annule', async () => {
    const user = userEvent.setup()
    installationsApi.updateInstallation.mockRejectedValueOnce(refus({ statut: [RAISON] })).mockRejectedValueOnce(refus({ ...MARQUE, statut: ['Étape sautée.'] }))
    renderInstallationDetail({ id: 825, reference: 'CH-825', statut: 'installe', annule: false }, directeur)
    await user.click(await screen.findByRole('button', { name: 'Marquer réceptionné' }))
    expect(await screen.findByText(RAISON)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Marquer réceptionné' }))
    await waitFor(() => expect(screen.queryByText(RAISON)).toBeNull())
    expect(screen.queryByText('Étape sautée.')).toBeNull()
  })

  it.each([
    ['43 400 DH dus', () => Promise.resolve({ data: exempleContrat('installations', 'chantier_argent', 'exemple') }), 'Il reste 43 400 DH à encaisser sur ce chantier.'],
    ['montants refusés (403)', () => Promise.reject({ response: { status: 403 } }), null],
    ['aucune vente liée', () => Promise.resolve({ data: exempleContrat('installations', 'chantier_argent', 'exemple_sans_devis') }), null],
    ['lecture en panne', () => Promise.reject(new Error('panne')), 'Le reste à encaisser sur ce chantier n’a pas pu être lu.'],
  ])('clôturer, %s : prévenir sans bloquer', async (_cas, argent, phrase) => {
    const user = userEvent.setup()
    installationsApi.getChantierArgent = vi.fn(argent)
    installationsApi.updateInstallation.mockResolvedValue({ data: { id: 826, statut: 'cloture' } })
    renderInstallationDetail({ id: 826, reference: 'CH-826', statut: 'receptionne', annule: false }, { ...directeur, permissions: [...directeur.permissions, 'ventes_voir'] })
    await user.selectOptions(await screen.findByLabelText('Statut'), 'cloture')
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    if (phrase) {
      const boite = await screen.findByRole('alertdialog')
      expect(boite.textContent.replaceAll('\u00a0', ' ')).toContain(phrase)
      expect(installationsApi.updateInstallation).not.toHaveBeenCalled()
      await user.click(within(boite).getByRole('button', { name: 'Clôturer' }))
    }
    await waitFor(() => expect(installationsApi.updateInstallation).toHaveBeenCalledWith(826, { statut: 'cloture' }, { suppressErrorToast: true }))
    delete installationsApi.getChantierArgent
  })

  it('409 marqué sans clé `statut` (champ gelé) : aucun message ; non marqué : message comme avant', async () => {
    const user = userEvent.setup()
    installationsApi.updateInstallation.mockRejectedValueOnce(refus(MARQUE))
    renderInstallationDetail({ id: 824, reference: 'CH-824', statut: 'signe', annule: false }, directeur)
    await user.type(await screen.findByLabelText('Notes'), 'RAS')
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await waitFor(() => expect(installationsApi.updateInstallation).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Mettre à jour' })).toBeEnabled())
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByLabelText('Notes')).toHaveValue('RAS')
    const { passe_outre: _marque, ...sansMarque } = MARQUE
    installationsApi.updateInstallation.mockRejectedValueOnce(refus(sansMarque))
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(MARQUE.detail)
  })

  it('« Annuler le chantier », 409 marqué, Annuler : aucun toast ; non marqué : toast comme avant', async () => {
    const { toast } = await import('../../ui/confirm')
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    installationsApi.annuler = vi.fn()
      .mockRejectedValueOnce(refus(MARQUE))
      .mockRejectedValueOnce(refus({ detail: 'Annulation refusée.', code: 'interdit' }))
    const user = userEvent.setup()
    renderInstallationDetail({ id: 822, reference: 'CH-822', statut: 'cloture', annule: false }, directeur)
    const annulerLeChantier = async () => {
      await user.click((await screen.findAllByRole('button', { name: /Annuler (le|ce) chantier/ }))[0])
      const boite = await screen.findByRole('alertdialog')
      await user.click(within(boite).getByRole('button', { name: 'Annuler le chantier' }))
    }
    await annulerLeChantier()
    await waitFor(() => expect(installationsApi.annuler).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(erreur).not.toHaveBeenCalled()
    await annulerLeChantier()
    await waitFor(() => expect(erreur).toHaveBeenCalledWith('Annulation refusée.'))
    erreur.mockRestore()
    delete installationsApi.annuler
  })
})

/* AGR604 — régime « Déclaration hors réseau (loi 82-21, art. 3) » et champ
   « Raccordement au réseau » de la section 82-21 (même mock Select natif). */
describe('InstallationDetail — AGR604 hors réseau', () => {
  const enregistrerSansToucher = async (user, chantier) => {
    installationsApi.updateInstallation.mockResolvedValueOnce({ data: { id: chantier.id } })
    const rendu = renderInstallationDetail(chantier)
    await screen.findByLabelText('Régime')
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await waitFor(() => expect(installationsApi.updateInstallation).toHaveBeenCalled())
    return rendu
  }

  it('offre le régime hors réseau et le raccordement, envoyés au PATCH', async () => {
    installationsApi.updateInstallation.mockResolvedValueOnce({ data: { id: 901 } })
    const user = userEvent.setup()
    renderInstallationDetail({ id: 901, reference: 'CH-901', statut: 'signe', annule: false })

    const regime = await screen.findByLabelText('Régime')
    expect(screen.getByRole('option', {
      name: 'Déclaration hors réseau (loi 82-21, art. 3)',
    })).toBeInTheDocument()
    await user.selectOptions(regime, 'declaration_hors_reseau')
    await user.selectOptions(screen.getByLabelText('Raccordement au réseau'), 'hors_reseau')
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))

    await waitFor(() => expect(installationsApi.updateInstallation).toHaveBeenCalledTimes(1))
    const [id, data] = installationsApi.updateInstallation.mock.calls[0]
    expect(id).toBe(901)
    expect(data.regime_8221).toBe('declaration_hors_reseau')
    expect(data.raccordement_reseau).toBe('hors_reseau')
  })

  it('enregistrer → rouvrir → enregistrer sans toucher = même PATCH', async () => {
    const user = userEvent.setup()
    const chantier = {
      id: 902, reference: 'CH-902', statut: 'signe', annule: false,
      regime_8221: 'declaration_hors_reseau', raccordement_reseau: 'hors_reseau',
    }
    const premier = await enregistrerSansToucher(user, chantier)
    premier.unmount()
    await enregistrerSansToucher(user, chantier)
    expect(installationsApi.updateInstallation).toHaveBeenCalledTimes(2)
    expect(installationsApi.updateInstallation.mock.calls[1])
      .toEqual(installationsApi.updateInstallation.mock.calls[0])
  })

  it('raccordement non renseigné et non touché n’est pas renvoyé (ACHT57)', async () => {
    const user = userEvent.setup()
    await enregistrerSansToucher(user, { id: 903, reference: 'CH-903', statut: 'signe', annule: false })
    expect(installationsApi.updateInstallation.mock.calls[0][1]).not.toHaveProperty('raccordement_reseau')
  })
})
