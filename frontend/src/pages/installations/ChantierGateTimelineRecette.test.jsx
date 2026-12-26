import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { bilanConstats, constatNettoye, constatsClient } from '../../features/installations/reception/pointsRecette'
import ListePieces from '../../features/installations/reception/ListePieces'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/* WIR202/CH3 — la fiche de recette IEC 62446-1 se créait VIDE et rien ne
   pouvait la remplir : le gate « Mise en service » restait bloqué à jamais.
   Ce fichier couvre le formulaire de saisie :
   (1) le bouton OUVRE le formulaire, il ne crée plus d'enregistrement ;
   (2) saisir les 4 sections + `resultat = conforme` envoie un PATCH ;
   (3) un relevé I-V part bien par `ajouter-iv` ;
   (4) une fiche déjà passée s'affiche « Conforme » (les deux formes de
       réponse du GET sont acceptées). */

const api = vi.hoisted(() => ({
  getEtapesChantier: vi.fn(),
  avancerEtape: vi.fn(),
  getRecette: vi.fn(),
  ouvrirRecette: vi.fn(),
  getRecetteRecord: vi.fn(),
  updateRecette: vi.fn(),
  ajouterReleveIv: vi.fn(),
  getRecettePompage: vi.fn(),
  getPackRemise: vi.fn(),
  genererPackRemise: vi.fn(),
  getReservesChantier: vi.fn(),
  ajouterReserveChantier: vi.fn(),
  leverReserveChantier: vi.fn(),
  valeursAttendues: vi.fn(),
}))

vi.mock('../../api/installationsApi', () => ({ default: api }))

import { exempleContrat } from '../../test/fixtures/contractSamples'
import ChantierGateTimeline from './ChantierGateTimeline'

const ETAPES = {
  installation: 1,
  reference: 'CH-001',
  etape_courante: 'montage_mecanique',
  etapes: [
    {
      cle: 'montage_mecanique', libelle: 'Montage mécanique', ordre: 1,
      bloquant: true, satisfait: true, raisons: [], id: 2,
      statut_legacy: 'installe', courante: true,
    },
    {
      cle: 'mise_en_service', libelle: 'Mise en service', ordre: 2,
      bloquant: true, satisfait: false,
      raisons: ['Fiche de recette IEC 62446-1 non passée.'],
      id: 3, statut_legacy: 'mise_en_service', courante: false,
    },
  ],
}

const FICHE_CONFORME = {
  id: 9, installation: 1, resultat: 'conforme',
  resultat_display: 'Conforme', passe: true, iv_readings: [],
}

beforeEach(() => {
  api.getEtapesChantier.mockResolvedValue({ data: ETAPES })
  api.getRecette.mockResolvedValue({ data: { installation: 1, record: null } })
  api.getPackRemise.mockResolvedValue({
    data: { installation: 1, pieces: [], complet: false, persiste: false },
  })
  api.ouvrirRecette.mockResolvedValue({ data: { id: 9, installation: 1, resultat: 'en_cours' } })
  api.updateRecette.mockResolvedValue({ data: FICHE_CONFORME })
  api.ajouterReleveIv.mockResolvedValue({
    data: {
      id: 3, string_label: 'S1', voc_mesure_v: '412.5', isc_mesure_a: '9.8',
      pmax_mesure_w: '3400', ecart_pmax_pct: '-2.90', defaut_detecte: false,
    },
  })
  api.genererPackRemise.mockResolvedValue({ data: { complet: true, pieces: [] } })
  api.valeursAttendues.mockResolvedValue({
    data: exempleContrat('installations', 'recette_valeurs_attendues', 'exemple_sans_calepinage'),
  })
})

afterEach(() => { cleanup(); vi.clearAllMocks() })

async function ouvrirFormulaire(user) {
  render(<ChantierGateTimeline installationId={1} />)
  await waitFor(() => expect(api.getRecette).toHaveBeenCalledWith(1))
  await user.click(screen.getByRole('button', { name: /Ouvrir la fiche de recette/ }))
  return screen.findByRole('dialog')
}

describe('ChantierGateTimeline — WIR202 fiche de recette IEC 62446-1', () => {
  it("le bouton OUVRE le formulaire sans créer d'enregistrement vide", async () => {
    const user = userEvent.setup()
    await ouvrirFormulaire(user)

    expect(api.ouvrirRecette).not.toHaveBeenCalled()
    expect(screen.getByText('Fiche de recette (IEC 62446-1)')).toBeInTheDocument()
    // Les 4 sections du sérialiseur sont là.
    expect(screen.getByText('Documents')).toBeInTheDocument()
    expect(screen.getByText('Inspection visuelle')).toBeInTheDocument()
    expect(screen.getByText('Essais électriques')).toBeInTheDocument()
    expect(screen.getByText('Performance et sécurité')).toBeInTheDocument()
  })

  // G2 — sans fiche, `recette/` sert `{record: null}` sans réserves : elles sont relues sur le chantier.
  it('sans fiche enregistrée : les réserves ouvertes du chantier sont lues, jamais « Aucune réserve. »', async () => {
    const [reserve] = exempleContrat('installations', 'recette_ci').reserves
    api.getReservesChantier.mockResolvedValue({ data: [
      { ...reserve, id: 1, description: 'Câble à fixer', statut: 'ouverte', retrait: null },
      { ...reserve, id: 2, description: 'Étiquette manquante', statut: 'ouverte', retrait: null },
    ] })
    const dialog = await ouvrirFormulaire(userEvent.setup())
    expect(await within(dialog).findByText('Câble à fixer')).toBeInTheDocument()
    expect(within(dialog).getByText('Étiquette manquante')).toBeInTheDocument()
    expect(within(dialog).queryByText('Aucune réserve.')).toBeNull()
  })

  it('réserves illisibles : l’écran le dit, sans affirmer qu’il n’y en a aucune', async () => {
    api.getReservesChantier.mockRejectedValue(new Error('réseau'))
    const dialog = await ouvrirFormulaire(userEvent.setup())
    expect(await within(dialog).findByText(/Réserves illisibles/)).toBeInTheDocument()
    expect(within(dialog).queryByText('Aucune réserve.')).toBeNull()
  })

  it('tous les champs numériques acceptent une valeur tapée (step="any", jamais de snap)', async () => {
    const user = userEvent.setup()
    const dialog = await ouvrirFormulaire(user)
    const nombres = dialog.querySelectorAll('input[type="number"]')
    expect(nombres.length).toBeGreaterThan(0)
    for (const input of nombres) expect(input.getAttribute('step')).toBe('any')
    // Le formulaire ne valide pas côté navigateur (aucun rejet du navigateur).
    expect(dialog.querySelector('form')).toHaveAttribute('novalidate')
  })

  it('saisie des essais → PATCH de la fiche, badge « Conforme » (calculé)', async () => {
    const user = userEvent.setup()
    await ouvrirFormulaire(user)

    await user.selectOptions(screen.getByLabelText('Dossier de l’installation réalisée présent'), 'true')
    await user.selectOptions(screen.getByLabelText('Structure'), 'true')
    await user.selectOptions(screen.getByLabelText('Continuité de terre'), 'true')
    const isolement = screen.getByLabelText('Résistance d’isolement (MΩ)')
    await user.clear(isolement)
    await user.type(isolement, '12.75')

    // Après l'écriture, le serveur sert la fiche À PLAT (forme réelle du GET).
    api.getRecette.mockResolvedValue({ data: FICHE_CONFORME })
    await user.click(screen.getByRole('button', { name: /Enregistrer la fiche/ }))

    // La fiche est créée À LA SAUVEGARDE, puis remplie par un PATCH.
    await waitFor(() => expect(api.ouvrirRecette).toHaveBeenCalledWith(1))
    await waitFor(() => expect(api.updateRecette).toHaveBeenCalledTimes(1))
    const [id, payload] = api.updateRecette.mock.calls[0]
    expect(id).toBe(9)
    // CIQ636 — résultat calculé côté serveur : jamais envoyé, sauf « reserves ».
    expect(payload).not.toHaveProperty('resultat')
    expect(payload.doc_dossier_ok).toBe(true)
    expect(payload.visuel_structure_ok).toBe(true)
    expect(payload.continuite_terre_ok).toBe(true)
    // La valeur tapée part TELLE QUELLE (ni arrondie, ni rognée).
    expect(payload.isolement_mohm).toBe('12.75')
    // Un essai non renseigné n'est jamais présumé conforme.
    expect(payload.doc_schema_ok).toBeNull()

    // Le gate est relu pour que le déblocage soit visible tout de suite.
    await waitFor(() => expect(api.getEtapesChantier).toHaveBeenCalledTimes(2))
    // Le badge du gate CH3 — requête portée sur SA carte (le <select> du
    // formulaire porte les mêmes libellés).
    expect(
      await within(screen.getByTestId('ch6-recette')).findByText('Conforme'),
    ).toBeInTheDocument()
  })

  it('les deux constats faits avec le client se saisissent ; vide reste vide', async () => {
    const user = userEvent.setup()
    await ouvrirFormulaire(user)
    await user.selectOptions(screen.getByLabelText('Étanchéité des passages de toit : vue sous le toit, rien qui goutte'), 'true')
    await user.click(screen.getByRole('button', { name: /Enregistrer la fiche/ }))
    await waitFor(() => expect(api.updateRecette).toHaveBeenCalledTimes(1))
    const [, payload] = api.updateRecette.mock.calls[0]
    expect(payload).toMatchObject({ etancheite_toit_ok: true, production_vue_client_ok: null })
  })

  it('ajoute un relevé I-V via ajouter-iv une fois la fiche enregistrée', async () => {
    const user = userEvent.setup()
    await ouvrirFormulaire(user)
    await user.click(screen.getByRole('button', { name: /Enregistrer la fiche/ }))
    await waitFor(() => expect(api.updateRecette).toHaveBeenCalled())

    await user.type(await screen.findByLabelText('Chaîne'), 'S1')
    await user.type(screen.getByLabelText('Voc mesuré (V)'), '412.5')
    await user.type(screen.getByLabelText('Isc mesuré (A)'), '9.8')
    await user.type(screen.getByLabelText('Pmax mesuré (W)'), '3400')
    await user.click(screen.getByRole('button', { name: 'Ajouter le relevé' }))

    await waitFor(() => expect(api.ajouterReleveIv).toHaveBeenCalledWith(9, {
      string_label: 'S1',
      voc_mesure_v: '412.5',
      isc_mesure_a: '9.8',
      pmax_mesure_w: '3400',
    }))
    expect(await screen.findByTestId('recette-releves')).toHaveTextContent('S1')
  })

  /* ACAL668 — contrat COMMITTÉ `recette_valeurs_attendues.json` ; la chaîne 2
     est dérivée à la main de la MÊME fiche (12 × 49,5 V = 594 V, 12 × 550 W). */
  const VA = exempleContrat('installations', 'recette_valeurs_attendues')
  const CH1 = VA.chaines[0]
  const CH2 = { ...CH1, chaine: 'CH2', modules: 12, voc_attendu_v: 594, pmax_attendu_w: 6600 }

  async function ficheEnregistree(user) {
    await ouvrirFormulaire(user)
    await user.click(screen.getByRole('button', { name: /Enregistrer la fiche/ }))
    await waitFor(() => expect(api.updateRecette).toHaveBeenCalled())
  }

  it('reprise des valeurs : trois champs remplis, mesures vides', async () => {
    api.valeursAttendues.mockResolvedValue({ data: { ...VA, chaines: [CH1, CH2] } })
    const user = userEvent.setup()
    await ficheEnregistree(user)
    await user.selectOptions(await screen.findByLabelText('Chaîne du calepinage'), 'CH2')
    await user.click(screen.getByRole('button', { name: 'Reprendre les valeurs du calepinage' }))

    expect(api.valeursAttendues).toHaveBeenCalledWith(9)
    expect(screen.getByLabelText('Voc attendu (V)')).toHaveValue(594)
    expect(screen.getByLabelText('Isc attendu (A)')).toHaveValue(CH1.isc_attendu_a)
    expect(screen.getByLabelText('Pmax attendu (W)')).toHaveValue(6600)
    for (const mesure of ['Voc mesuré (V)', 'Isc mesuré (A)', 'Pmax mesuré (W)']) {
      expect(screen.getByLabelText(mesure)).toHaveValue(null)
    }
    expect(screen.getByTestId('recette-reprise-note'))
      .toHaveTextContent(/d.après le calepinage, à confirmer/)
    // Rien n'est écrit avant « Ajouter le relevé I-V ».
    expect(api.ajouterReleveIv).not.toHaveBeenCalled()
  })

  it('chantier sans calepinage retenu : le bouton est masqué', async () => {
    const user = userEvent.setup()
    await ficheEnregistree(user)
    await waitFor(() => expect(api.valeursAttendues).toHaveBeenCalledWith(9))
    expect(screen.queryByRole('button', { name: 'Reprendre les valeurs du calepinage' })).toBeNull()
  })

  it('échec serveur : message sous le bouton', async () => {
    api.valeursAttendues.mockRejectedValue({ response: { status: 500 } })
    const user = userEvent.setup()
    await ficheEnregistree(user)
    const zone = await screen.findByTestId('recette-reprise-calepinage')
    expect(within(zone).getByRole('alert')).toHaveTextContent('n’ont pas pu être lues')
    expect(within(zone).getByRole('button', { name: 'Reprendre les valeurs du calepinage' }))
      .toBeInTheDocument()
  })

  it('une fiche existante servie À PLAT par le GET est bien reconnue', async () => {
    api.getRecette.mockResolvedValue({ data: FICHE_CONFORME })
    render(<ChantierGateTimeline installationId={1} />)
    await waitFor(() => expect(api.getRecette).toHaveBeenCalledWith(1))
    expect(
      await within(screen.getByTestId('ch6-recette')).findByText('Conforme'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Modifier la fiche de recette/ })).toBeInTheDocument()
  })
})

/* CIQ636 — recette C&I : résultat AFFICHÉ (calculé par le serveur), sections
   irradiance / énergie / thermographie / terre (+ limitation d'injection et
   découplage en MT), comparaison au devis et panneau Réserves. Les charges
   utiles viennent du contrat COMMITTÉ `installations/recette_ci.json`. */
const CI = exempleContrat('installations', 'recette_ci')
const CI_MT = exempleContrat('installations', 'recette_ci', 'exemple_mt')
const ESSAIS_VRAIS = {
  doc_dossier_ok: true, doc_schema_ok: true, doc_datasheets_ok: true,
  visuel_structure_ok: true, visuel_cablage_ok: true, visuel_terre_ok: true,
  continuite_terre_ok: true, polarite_ok: true, isolement_ok: true,
  performance_ok: true, securite_coupure_ok: true,
  securite_signalisation_ok: true,
}
const CHANTIER_BT = { type_installation: 'industriel', niveau_tension: 'bt' }
const CHANTIER_MT = { type_installation: 'industriel', niveau_tension: 'mt' }

async function ouvrirModifier(user, installation, contrat, extraRecord = {}) {
  const enveloppe = {
    ...contrat,
    record: { ...contrat.record, ...extraRecord },
  }
  api.getRecette.mockResolvedValue({ data: enveloppe })
  render(<ChantierGateTimeline installationId={1} installation={installation} />)
  await waitFor(() => expect(api.getRecette).toHaveBeenCalledWith(1))
  await user.click(await screen.findByRole('button', { name: /Modifier la fiche de recette/ }))
  return screen.findByRole('dialog')
}

describe('ChantierGateTimeline — CIQ636 recette C&I', () => {
  it('le résultat est affiché, jamais modifiable', async () => {
    const user = userEvent.setup()
    const dialog = await ouvrirModifier(user, CHANTIER_BT, CI, ESSAIS_VRAIS)
    expect(within(dialog).queryByLabelText('Résultat')).toBeNull()
    expect(within(dialog).getByTestId('recette-resultat')).toHaveTextContent(
      'Conforme avec réserves')
  })

  it('ACHT1528 · réserve retirée : lisible « Retirée » sans geste, et « conforme avec réserves » reste refusé', async () => {
    const user = userEvent.setup()
    const { retrait } = exempleContrat('installations', 'chantier_reserve_retirer')
    const retiree = { ...CI.reserves[0], statut: 'ouverte', origine: 'recette', bloquante: true, retrait }
    const dialog = await ouvrirModifier(
      user, CHANTIER_BT, { ...CI, reserves: [retiree] },
      { ...ESSAIS_VRAIS, resultat: 'conforme' })
    expect(within(dialog).getByLabelText('Conforme avec réserves')).toBeDisabled()
    const panneau = within(within(dialog).getByTestId('recette-reserves'))
    expect(panneau.getByText('Aucune réserve.')).toBeInTheDocument()
    expect(panneau.getByText(retiree.description)).toBeInTheDocument()
    expect(panneau.getByText('Retirée le 23/12/2026 par Nadia Berrada · motif : Saisie en double')).toBeInTheDocument()
    expect(panneau.queryByText('Ouverte')).toBeNull()
    expect(panneau.getByText(retiree.description).closest('li')).not.toHaveTextContent('Bloquante')
    expect(panneau.queryByRole('button', { name: /^Lever/ })).toBeNull()
  })

  // P410-04 — l'Admin Ventes lisait « Lever », puis le serveur lui répondait 403.
  it.each([[false, 0], [true, 1], [undefined, 1]])('« Lever » et « Ajouter » suivent le droit servi par la fiche (%s)', async (droit, boutons) => {
    const ouverte = { ...CI.reserves[0], statut: 'ouverte', retrait: null }
    const dialog = await ouvrirModifier(userEvent.setup(), { ...CHANTIER_BT, peut_lever_reserve: droit, peut_ajouter_reserve: droit }, { ...CI, reserves: [ouverte] })
    const panneau = within(within(dialog).getByTestId('recette-reserves'))
    expect(panneau.getByText(ouverte.description)).toBeInTheDocument()
    expect(panneau.queryAllByRole('button', { name: `Lever la réserve ${ouverte.description}` })).toHaveLength(boutons)
    expect(panneau.queryAllByRole('button', { name: 'Ajouter la réserve' })).toHaveLength(boutons)
    expect(panneau.queryAllByText('Votre compte ne peut pas ajouter de réserve.')).toHaveLength(1 - boutons)
  })

  it('« conforme avec réserves » exige tous les essais vrais ET une réserve ouverte', async () => {
    const user = userEvent.setup()
    // Aucune réserve ouverte : le choix est refusé.
    let dialog = await ouvrirModifier(
      user, CHANTIER_BT, { ...CI, reserves: [] },
      { ...ESSAIS_VRAIS, resultat: 'conforme' })
    const casse = within(dialog).getByLabelText('Conforme avec réserves')
    expect(casse).toBeDisabled()
    cleanup()

    // Réserve de recette ouverte (celle du contrat) : le choix est offert.
    dialog = await ouvrirModifier(
      user, CHANTIER_BT, CI, { ...ESSAIS_VRAIS, resultat: 'conforme' })
    expect(within(dialog).getByLabelText('Conforme avec réserves')).toBeEnabled()
  })

  it('enregistrer → rouvrir → enregistrer sans toucher = même PATCH', async () => {
    const user = userEvent.setup()
    let dialog = await ouvrirModifier(user, CHANTIER_BT, CI, ESSAIS_VRAIS)
    api.updateRecette.mockImplementation((id, payload) => Promise.resolve({
      data: { ...CI.record, ...ESSAIS_VRAIS, ...payload, id },
    }))
    await user.click(within(dialog).getByRole('button', { name: /Enregistrer la fiche/ }))
    await waitFor(() => expect(api.updateRecette).toHaveBeenCalledTimes(1))
    const premier = api.updateRecette.mock.calls[0][1]
    // La saisie du contrat part telle quelle (rien d'arrondi ni d'inventé).
    expect(premier.irradiance_poa_wm2).toBe(CI.record.irradiance.irradiance_poa_wm2)
    expect(premier.energie_mesuree_kwh).toBe(CI.record.energie.energie_mesuree_kwh)
    expect(premier.energie_fenetre_debut).toBe(CI.record.energie.fenetre_debut)
    expect(premier.resultat).toBe('reserves')

    // Réouverture depuis la fiche renvoyée par le serveur, sans retouche.
    api.getRecette.mockResolvedValue({
      data: { ...CI.record, ...ESSAIS_VRAIS, ...premier, id: CI.record.id },
    })
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await user.click(await screen.findByRole('button', { name: /Modifier la fiche de recette/ }))
    dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /Enregistrer la fiche/ }))
    await waitFor(() => expect(api.updateRecette).toHaveBeenCalledTimes(2))
    expect(api.updateRecette.mock.calls[1][1]).toEqual(premier)
  })

  it('tous les champs numériques C&I restent en step="any" (formulaire noValidate)', async () => {
    const user = userEvent.setup()
    const dialog = await ouvrirModifier(user, CHANTIER_MT, CI_MT, ESSAIS_VRAIS)
    const nombres = dialog.querySelectorAll('input[type="number"]')
    expect(nombres.length).toBeGreaterThan(6)
    for (const input of nombres) expect(input.getAttribute('step')).toBe('any')
    expect(dialog.querySelector('form')).toHaveAttribute('novalidate')
  })

  it('limitation d’injection et découplage ne sont proposés qu’en MT', async () => {
    const user = userEvent.setup()
    let dialog = await ouvrirModifier(user, CHANTIER_BT, CI, ESSAIS_VRAIS)
    expect(within(dialog).queryByTestId('recette-mt')).toBeNull()
    cleanup()
    dialog = await ouvrirModifier(user, CHANTIER_MT, CI_MT, ESSAIS_VRAIS)
    expect(within(dialog).getByTestId('recette-mt')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Découplage')).toBeInTheDocument()
  })

  it('compare à la promesse figée : PR « à titre d’information », seuil non saisi', async () => {
    const user = userEvent.setup()
    const dialog = await ouvrirModifier(user, CHANTIER_BT, CI, ESSAIS_VRAIS)
    const bloc = within(dialog).getByTestId('recette-comparaison')
    expect(bloc).toHaveTextContent(
      String(CI.comparaison.promesse_figee.production_annuelle_kwh))
    expect(bloc).toHaveTextContent(CI.record.energie.libelle)
    expect(bloc).toHaveTextContent('seuil non saisi en Paramètres')
  })

  it('une fiche résidentielle garde ses champs, sans section C&I', async () => {
    const user = userEvent.setup()
    api.getRecette.mockResolvedValue({ data: FICHE_CONFORME })
    render(<ChantierGateTimeline installationId={1}
                                 installation={{ type_installation: 'residentiel' }} />)
    await user.click(await screen.findByRole('button', { name: /Modifier la fiche de recette/ }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).queryByTestId('recette-ci')).toBeNull()
    expect(within(dialog).getByTestId('recette-resultat')).toHaveTextContent('Conforme')
  })

  it('panneau Réserves : ajouter puis lever relisent la liste du serveur', async () => {
    const user = userEvent.setup()
    const dialog = await ouvrirModifier(user, CHANTIER_BT, CI, ESSAIS_VRAIS)
    const reserve = CI.reserves[0]
    expect(within(dialog).getByText(reserve.description)).toBeInTheDocument()
    expect(within(dialog).getByText(`échéance ${reserve.date_echeance}`)).toBeInTheDocument()

    api.ajouterReserveChantier.mockResolvedValue({ data: { id: 99 } })
    api.getReservesChantier.mockResolvedValue({ data: [
      reserve,
      { ...reserve, id: 99, description: 'Peinture à reprendre', bloquante: true },
    ] })
    await user.type(within(dialog).getByLabelText('Réserve à ajouter'), 'Peinture à reprendre')
    await user.click(within(dialog).getByLabelText('Bloquante'))
    await user.click(within(dialog).getByRole('button', { name: 'Ajouter la réserve' }))
    await waitFor(() => expect(api.ajouterReserveChantier).toHaveBeenCalledWith(1, {
      description: 'Peinture à reprendre', origine: 'recette', bloquante: true,
      date_echeance: null, responsable: '',
    }))
    expect(await within(dialog).findByText('Peinture à reprendre')).toBeInTheDocument()

    api.leverReserveChantier.mockResolvedValue({ data: {} })
    api.getReservesChantier.mockResolvedValue({ data: [
      { ...reserve, statut: 'resolue' },
    ] })
    await user.click(within(dialog).getByRole('button', {
      name: `Lever la réserve ${reserve.description}` }))
    await waitFor(() => expect(api.leverReserveChantier).toHaveBeenCalledWith(1, reserve.id))
    await waitFor(() => expect(within(dialog).queryByRole('button', {
      name: `Lever la réserve ${reserve.description}` })).toBeNull())
  })

  it('une erreur 400 du serveur s’affiche sous le champ fautif', async () => {
    const user = userEvent.setup()
    const dialog = await ouvrirModifier(user, CHANTIER_BT, CI, ESSAIS_VRAIS)
    api.updateRecette.mockRejectedValue({
      response: { data: { resultat: ['Aucune réserve de recette ouverte.'] } },
    })
    await user.click(within(dialog).getByRole('button', { name: /Enregistrer la fiche/ }))
    expect(await within(dialog).findByText('Aucune réserve de recette ouverte.'))
      .toBeInTheDocument()
  })
})

describe('ChantierGateTimeline — demandeRecette', () => {
  const rendre = (demandeRecette) => <ChantierGateTimeline installationId={1} demandeRecette={demandeRecette} />

  it('0 : rien ; 1 : ouverte ; fermée puis 2 : rouverte', async () => {
    const user = userEvent.setup()
    const { rerender } = render(rendre(0))
    await screen.findByRole('button', { name: /Ouvrir la fiche de recette/ })
    expect(screen.queryByRole('dialog')).toBeNull()
    rerender(rendre(1))
    expect(await screen.findByRole('dialog')).toHaveTextContent('Fiche de recette (IEC 62446-1)')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    rerender(rendre(2))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('remontée avec un compteur déjà traité (retour sur l’onglet) : ne se rouvre pas', async () => {
    render(rendre(1))
    await screen.findByRole('button', { name: /Ouvrir la fiche de recette/ })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('demandée pendant la lecture de la recette : ouverte après, sur la fiche lue', async () => {
    let servir
    api.getRecette.mockReturnValue(new Promise((resolve) => { servir = resolve }))
    const { rerender } = render(rendre(0))
    rerender(rendre(1))
    await screen.findByTestId('ch6-recette')
    expect(screen.queryByRole('dialog')).toBeNull()
    servir({ data: FICHE_CONFORME })
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('recette verrouillée pour ce compte : jamais ouverte', async () => {
    api.getRecette.mockResolvedValue({ data: { ...FICHE_CONFORME, verrouillee: true } })
    render(rendre(1))
    expect(await screen.findByText('Recette verrouillée (PV signé)')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('ChantierGateTimeline — droits de recette et de réserves servis par le serveur', () => {
  const BOUTON = { name: /(Ouvrir|Modifier) la fiche de recette/ }
  const RESERVE = { ...exempleContrat('installations', 'recette_ci').reserves[0], description: 'Câble à fixer', statut: 'ouverte', retrait: null }
  const chantier = (ecritures, type_installation = 'residentiel') => ({ id: 1, type_installation, ecritures })
  const rendre = (installation, demandeRecette = 0) => (
    <ChantierGateTimeline installationId={1} installation={installation} demandeRecette={demandeRecette} />)

  beforeEach(() => {
    api.getRecette.mockResolvedValue({ data: FICHE_CONFORME })
    api.getRecettePompage.mockResolvedValue({ data: { installation: 1, record: null } })
    api.getReservesChantier.mockResolvedValue({ data: [RESERVE] })
  })

  it.each([
    ['fiche IEC 62446-1', 'residentiel', { recette: false, recette_pompage: true }],
    ['fiche de pompage', 'agricole', { recette: true, recette_pompage: false }],
  ])('%s refusée : ni bouton, ni ouverture sur demande', async (_nom, type, ecritures) => {
    const { rerender } = render(rendre(chantier(ecritures, type)))
    const bloc = await screen.findByTestId('ch6-recette')
    await waitFor(() => expect(bloc).toHaveTextContent(type === 'agricole' ? 'Aucune fiche' : 'Conforme'))
    expect(screen.queryByRole('button', BOUTON)).toBeNull()
    rerender(rendre(chantier(ecritures, type), 1))
    await waitFor(() => expect(screen.getByTestId('ch6-recette')).toBeInTheDocument())
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it.each([
    ['fiche IEC 62446-1 permise', 'residentiel', { recette: true, recette_pompage: false }],
    ['fiche IEC 62446-1, clé non servie', 'residentiel', undefined],
    ['fiche de pompage permise', 'agricole', { recette: false, recette_pompage: true }],
    ['fiche de pompage, clé non servie', 'agricole', undefined],
  ])('%s : bouton présent', async (_nom, type, ecritures) => {
    render(rendre(chantier(ecritures, type)))
    expect(await screen.findByRole('button', BOUTON)).toBeInTheDocument()
  })

  const panneau = async (ecritures) => {
    render(rendre(chantier(ecritures)))
    await userEvent.setup().click(await screen.findByRole('button', BOUTON))
    const p = within(await screen.findByTestId('recette-reserves'))
    await p.findByText('Câble à fixer')
    return {
      ajouter: p.queryByRole('button', { name: 'Ajouter la réserve' }),
      champ: p.queryByLabelText('Réserve à ajouter'),
      lever: p.queryByRole('button', { name: 'Lever la réserve Câble à fixer' }),
    }
  }

  it('réserves : ajout refusé, levée permise', async () => {
    const { ajouter, champ, lever } = await panneau({ reserves: false, lever_reserve: true })
    expect([ajouter, champ]).toEqual([null, null])
    expect(lever).toBeInTheDocument()
  })

  it('réserves : levée refusée, ajout permis', async () => {
    const { ajouter, champ, lever } = await panneau({ reserves: true, lever_reserve: false })
    expect(ajouter).toBeInTheDocument()
    expect(champ).toBeInTheDocument()
    expect(lever).toBeNull()
  })

  it('réserves : droits non servis, les deux gestes sont là', async () => {
    const { ajouter, lever } = await panneau(undefined)
    expect(ajouter).toBeInTheDocument()
    expect(lever).toBeInTheDocument()
  })
})

/* « Ce que nous avons vérifié ensemble » : les deux constats faits avec le client, lus du contrat de la fiche. */
describe('étanchéité et production visible par le client', () => {
  const { record } = exempleContrat('installations', 'recette_ci')
  const fiche = { ...record, visuel_structure_ok: true, continuite_terre_ok: true, performance_ok: true }
  const nettoye = constatNettoye({ chantier_nettoye: exempleContrat('installations', 'chantier_reception').chantier_nettoye })
  const constats = (plus) => [...constatsClient({ ...fiche, ...plus }), nettoye]
  const lire = (plus) => constats(plus).filter((p) => ['etancheite', 'production_client'].includes(p.cle)).map((p) => [p.etat, p.mot])

  it('chacun suit sa donnée : vérifié, refusé, ou à renseigner', () => {
    expect(lire({})).toEqual([['oui', 'vue sous le toit, rien qui goutte'], ['oui', "sur l'application de son téléphone"]])
    expect(bilanConstats(constats({}))).toMatchObject({ compte: '6 constats sur 6', complet: true })
    expect(lire({ etancheite_toit_ok: false, production_vue_client_ok: null })).toEqual([['non', 'Non conforme'], ['vide', 'À renseigner']])
  })

  it('non remplis : à renseigner avant la signature, jamais un manque sur une réception déjà signée', () => {
    const vides = { etancheite_toit_ok: null, production_vue_client_ok: null }
    expect(bilanConstats(constats(vides))).toMatchObject({ compte: '4 constats sur 6, 2 à renseigner', complet: false })
    expect(bilanConstats(constats(vides), true)).toMatchObject({ compte: '4 constats sur 4', aRenseigner: 0, complet: true })
    // Un refus, ou un autre constat vide, reste compté après la signature.
    expect(bilanConstats(constats({ ...vides, etancheite_toit_ok: false }), true).complet).toBe(false)
    expect(bilanConstats(constats({ ...vides, visuel_structure_ok: null }), true).aRenseigner).toBe(1)
  })

  // Fidélité, passe 3 : la seconde ligne porte ce que le serveur sait (nombre de panneaux, heure d'ajout de la photo).
  it('les panneaux disent leur nombre quand il est servi, la photo son heure ; sinon, aucun chiffre', () => {
    const panneaux = (materiel, plus) => constatsClient({ ...fiche, ...plus }, materiel).find((p) => p.cle === 'panneaux')
    expect(panneaux('14 panneaux · 8,1 kWc · 1 onduleur')).toMatchObject({ titre: 'Panneaux fixés et alignés', mot: '14 panneaux, structure contrôlée' })
    for (const sans of [undefined, null, '8,1 kWc · 1 onduleur']) expect(panneaux(sans).mot).toBe('Structure contrôlée')
    expect(panneaux('14 panneaux · 8,1 kWc', { visuel_structure_ok: null }).mot).toBe('À renseigner')
    expect(nettoye.mot).toBe('photo ajoutée le 23 déc. à 11:50')
  })

  it('la pièce cochée tient sur sa ligne : jour court à l’écran, date entière dans l’infobulle', () => {
    const geste = { le: '2026-12-23T12:01:00+01:00', par: 'Youssef Alami' }
    render(<ListePieces lignes={[{ cle: 'g', libelle: 'Garantie des panneaux', coche: true, cochable: true, remis: true, geste, droite: 'à saisir dans Stock' }]} />)
    expect(screen.getByText('cochée le 23 déc. par Youssef Alami')).toHaveAttribute('title', 'cochée le 23/12/2026 par Youssef Alami')
  })

  it('la seconde ligne d’un constat est grise et normale, un refus garde son rouge', () => {
    const feuille = readFileSync('src/styles/chantiers/71-reception.css', 'utf8')
    const mots = feuille.split('\n').filter((l) => /\.ch-reception__mot[ {]/.test(l))
    expect(mots).toHaveLength(1)
    expect(mots[0]).toContain("[data-etat='non']")
    expect(feuille).toMatch(/\.ch-reception__grille small \{ display: block; font-size: 14px; line-height: 20px; color: var\(--ch-texte-2\)/)
  })
})
