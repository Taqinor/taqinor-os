// TAILLES (fondateur 26/08/2026) — garde comportementale de l'écran vendeur
// Éco/Recommandé/Max. Complète DevisOffresTailles.test.mjs (source-pattern,
// même patron que DevisGeneratorRecalculerDimensionnement{,Guard}) : lui seul
// aurait intercepté un couplage réel entre cartes (un test purement
// source-pattern passe même si deux cartes partagent un état par erreur, tant
// que le texte attendu apparaît quelque part dans le fichier).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('../../api/ventesApi', () => ({
  default: {
    getOffresTaillesDevis: vi.fn(),
    patchOffreTailleConfig: vi.fn(),
    regenererOffreTaille: vi.fn(),
    appliquerOffreTailleAuDevis: vi.fn(),
  },
}))

import { exempleContrat } from '../../test/fixtures/contractSamples'
import { sansRecommande } from '../../test/fixtures/offresTailles'
import CONTRAT from '../../../../backend/django_core/apps/ventes/contract_samples/offres_tailles.json'
import ventesApi from '../../api/ventesApi'
import DevisOffresTailles from './DevisOffresTailles'

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  // Hors ConfirmProvider (rendu isolé, pas toute la page), useConfirm() replie
  // sur window.confirm — stub systématique en « oui » pour ne pas bloquer les
  // tests de régénération sur une boîte native jsdom.
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})

// Fixture MIROIR du contrat (apps/ventes/contract_samples/offres_tailles.json,
// exemple principal) — deux tailles (Éco/Recommandé) suffisent pour prouver
// l'indépendance des cartes ; Max ajouté dans le test de régénération.
function offre(overrides) {
  return {
    cle: 'eco', titre: 'Éco', recommande: false, est_le_devis: false, ajuste: false,
    config: { nb_panneaux: 14, batterie_nb_modules: 0, batterie_module_kwh: 5.0 },
    sans: {
      nb_panneaux: 14, puissance_kwc: 7.7, prix_ttc: 71400.0,
      economie_annuelle_mad: 9840.0, payback_annees: 7.26, couverture_pct: 48.2,
      production_annuelle_kwh: 12180.0,
      materiel: [{ role: 'panneau', famille: 'panneau', marque: 'Longi', modele: 'Panneau 550 W' }],
      toit_ok: true,
    },
    avec: {
      nb_panneaux: 16, puissance_kwc: 8.8, prix_ttc: 96200.0,
      economie_annuelle_mad: 12360.0, payback_annees: 7.78, couverture_pct: 63.5,
      production_annuelle_kwh: 13920.0,
      batterie: { nb_modules: 2, module_kwh: 5.0, capacite_utile_kwh: 9.0, remplissage_ok: true },
      materiel: [
        { role: 'panneau', famille: 'panneau', marque: 'Longi', modele: 'Panneau 550 W' },
        { role: 'batterie', famille: 'batterie', marque: 'Deye', modele: 'Batterie 5 kWh LFP' },
      ],
      toit_ok: true,
    },
    ...overrides,
  }
}

const OFFRE_RECOMMANDE = offre({
  cle: 'recommande', titre: 'Recommandé', recommande: true, est_le_devis: true,
  config: { nb_panneaux: 22, batterie_nb_modules: 3, batterie_module_kwh: 5.0 },
  sans: sansRecommande(),
  avec: {
    nb_panneaux: 22, puissance_kwc: 12.1, prix_ttc: 142700.0,
    economie_annuelle_mad: 17880.0, payback_annees: 7.98, couverture_pct: 79.4,
    production_annuelle_kwh: 19140.0,
    batterie: { nb_modules: 3, module_kwh: 5.0, capacite_utile_kwh: 13.5, remplissage_ok: true },
    materiel: [
      { role: 'panneau', famille: 'panneau', marque: 'Longi', modele: 'Panneau 550 W' },
      { role: 'batterie', famille: 'batterie', marque: 'Deye', modele: 'Batterie 5 kWh LFP' },
    ],
    toit_ok: true,
  },
})

const BLOC_DEUX_TAILLES = {
  editable: true,
  offres_tailles: {
    avec_servable: true,
    module_batterie_kwh: 5.0,
    offres: [offre(), OFFRE_RECOMMANDE],
  },
}

const PRODUITS = [
  { id: 41, nom: 'Panneau Longi 610W', marque: 'Longi', prix_vente: 1400, prix_achat: 1000 },
  { id: 205, nom: 'Batterie 10 kWh LFP', marque: 'Deye', prix_vente: 25000, prix_achat: 18000 },
]

function renderSection(props = {}) {
  return render(
    <DevisOffresTailles devisId={42} modeInstallation="residentiel" produits={PRODUITS} {...props} />,
  )
}

describe('DevisOffresTailles — garde-fous de montage', () => {
  it('ne rend rien sans devis enregistré (editId absent) — aucun appel réseau', () => {
    const { container } = render(
      <DevisOffresTailles devisId={null} modeInstallation="residentiel" produits={PRODUITS} />,
    )
    expect(container).toBeEmptyDOMElement()
    expect(ventesApi.getOffresTaillesDevis).not.toHaveBeenCalled()
  })

  it('ne rend rien hors marché résidentiel (agricole/industriel)', () => {
    const { container } = render(
      <DevisOffresTailles devisId={42} modeInstallation="agricole" produits={PRODUITS} />,
    )
    expect(container).toBeEmptyDOMElement()
    expect(ventesApi.getOffresTaillesDevis).not.toHaveBeenCalled()
  })

  it('T4-X4-004 — un enregistrement du devis (updated_at qui change) relit les cartes', async () => {
    ventesApi.getOffresTaillesDevis.mockResolvedValue({
      data: { editable: false, raison_non_editable: 'Ce devis ne permet pas encore de dériver des tailles.' },
    })
    const { rerender } = renderSection({ versionDevis: '2026-11-25T01:00:00Z' })
    await waitFor(() => expect(ventesApi.getOffresTaillesDevis).toHaveBeenCalledTimes(1))
    rerender(<DevisOffresTailles devisId={42} modeInstallation="residentiel" produits={PRODUITS}
                                 versionDevis="2026-11-25T01:32:41Z" />)
    await waitFor(() => expect(ventesApi.getOffresTaillesDevis).toHaveBeenCalledTimes(2))
  })

  it('affiche la raison en clair quand le devis n\'est pas dérivable (editable: false)', async () => {
    ventesApi.getOffresTaillesDevis.mockResolvedValue({
      data: { editable: false, raison_non_editable: 'Ce devis ne permet pas encore de dériver des tailles.' },
    })
    renderSection()
    await waitFor(() => screen.getByTestId('offres-tailles-non-editable'))
    expect(screen.getByTestId('offres-tailles-non-editable').textContent)
      .toMatch(/ne permet pas encore de dériver/)
    expect(screen.queryByTestId('offres-tailles-cartes')).toBeNull()
  })
})

describe('DevisOffresTailles — indépendance des cartes', () => {
  it('éditer la taille Éco laisse les chiffres de la taille Recommandé bit-à-bit inchangés à l\'écran', async () => {
    const user = userEvent.setup()
    ventesApi.getOffresTaillesDevis.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    renderSection()
    await waitFor(() => screen.getByTestId('offres-tailles-cartes'))

    const carteRecommandeAvant = screen.getByTestId('offre-taille-recommande').textContent

    // Réponse serveur réaliste : SEULE la taille 'eco' change (nb_panneaux
    // 14→15, prix recalculé), 'recommande' revient BIT-À-BIT identique —
    // exactement la garantie documentée par le contrat
    // (`_offres_tailles_reponse` : « les deux autres tailles ne sont pas
    // touchées »).
    const blocApresPatch = {
      editable: true,
      offres_tailles: {
        ...BLOC_DEUX_TAILLES.offres_tailles,
        offres: [
          offre({ config: { nb_panneaux: 15, batterie_nb_modules: 0, batterie_module_kwh: 5.0 },
            sans: { ...offre().sans, nb_panneaux: 15, prix_ttc: 76500.0 } }),
          OFFRE_RECOMMANDE,
        ],
      },
    }
    ventesApi.patchOffreTailleConfig.mockResolvedValue({ data: blocApresPatch })

    const carteEco = screen.getByTestId('offre-taille-eco')
    await user.click(within(within(carteEco).getByTestId('offre-taille-eco-stepper-panneaux'))
      .getByRole('button', { name: 'Panneaux : plus' }))
    await user.click(within(carteEco).getByTestId('offre-taille-eco-appliquer'))

    await waitFor(() => expect(ventesApi.patchOffreTailleConfig).toHaveBeenCalledTimes(1))
    expect(ventesApi.patchOffreTailleConfig).toHaveBeenCalledWith(42, 'eco', { nb_panneaux: 15 })

    await waitFor(() => {
      expect(within(screen.getByTestId('offre-taille-eco')).getByText(/76 500/)).toBeTruthy()
    })
    // La carte Recommandé n'a JAMAIS bougé : ni avant, ni après le PATCH sur Éco.
    expect(screen.getByTestId('offre-taille-recommande').textContent).toBe(carteRecommandeAvant)
  })

  it('régénérer une taille ne touche que sa propre carte', async () => {
    const user = userEvent.setup()
    const offreMax = offre({
      cle: 'max', titre: 'Max', ajuste: true,
      config: { nb_panneaux: 34, batterie_nb_modules: 6, batterie_module_kwh: 5.0 },
    })
    const blocInitial = {
      editable: true,
      offres_tailles: {
        avec_servable: true, module_batterie_kwh: 5.0,
        offres: [offre(), OFFRE_RECOMMANDE, offreMax],
      },
    }
    ventesApi.getOffresTaillesDevis.mockResolvedValue({ data: blocInitial })
    renderSection()
    await waitFor(() => screen.getByTestId('offres-tailles-cartes'))

    const carteEcoAvant = screen.getByTestId('offre-taille-eco').textContent
    const carteRecommandeAvant = screen.getByTestId('offre-taille-recommande').textContent
    expect(screen.getByTestId('offre-taille-max-ajuste')).toBeTruthy()

    const offreMaxRegeneree = offre({ cle: 'max', titre: 'Max', ajuste: false,
      config: { nb_panneaux: 30, batterie_nb_modules: 0, batterie_module_kwh: 5.0 } })
    ventesApi.regenererOffreTaille.mockResolvedValue({
      data: {
        editable: true,
        offres_tailles: { avec_servable: true, module_batterie_kwh: 5.0,
          offres: [offre(), OFFRE_RECOMMANDE, offreMaxRegeneree] },
      },
    })

    await user.click(within(screen.getByTestId('offre-taille-max')).getByTestId('offre-taille-max-regenerer'))
    await waitFor(() => expect(ventesApi.regenererOffreTaille).toHaveBeenCalledWith(42, 'max'))

    await waitFor(() => {
      expect(screen.queryByTestId('offre-taille-max-ajuste')).toBeNull()
    })
    expect(screen.getByTestId('offre-taille-eco').textContent).toBe(carteEcoAvant)
    expect(screen.getByTestId('offre-taille-recommande').textContent).toBe(carteRecommandeAvant)
  })
})

describe('DevisOffresTailles — C3 : un second Applique ne perd pas l\'override du premier', () => {
  it('« 4 modules batterie » posé sur Max, puis « 36 panneaux » plus tard : les DEUX overrides tiennent dans le second PATCH', async () => {
    const user = userEvent.setup()
    const offreMax = offre({
      cle: 'max', titre: 'Max', ajuste: false,
      config: { nb_panneaux: 30, batterie_nb_modules: 0, batterie_module_kwh: 5.0 },
    })
    const blocInitial = {
      editable: true,
      offres_tailles: {
        avec_servable: true, module_batterie_kwh: 5.0,
        offres: [offre(), OFFRE_RECOMMANDE, offreMax],
      },
    }
    ventesApi.getOffresTaillesDevis.mockResolvedValue({ data: blocInitial })
    renderSection()
    await waitFor(() => screen.getByTestId('offres-tailles-cartes'))

    const carteMax = screen.getByTestId('offre-taille-max')

    // 1) Premier Applique — SEULE la batterie est touchée (2 → 4 modules,
    // départ = offre.avec.batterie.nb_modules puisque config.batterie_nb_modules
    // vaut le sentinel 0 « aucun override »).
    const stepperBatterie = within(carteMax).getByTestId('offre-taille-max-stepper-batterie')
    await user.click(within(stepperBatterie).getByRole('button', { name: 'Modules batterie : plus' }))
    await user.click(within(stepperBatterie).getByRole('button', { name: 'Modules batterie : plus' }))

    const offreMaxApresBatterie = offre({
      cle: 'max', titre: 'Max', ajuste: true,
      config: { nb_panneaux: 30, batterie_nb_modules: 4, batterie_module_kwh: 5.0 },
    })
    ventesApi.patchOffreTailleConfig.mockResolvedValueOnce({
      data: {
        editable: true,
        offres_tailles: { avec_servable: true, module_batterie_kwh: 5.0,
          offres: [offre(), OFFRE_RECOMMANDE, offreMaxApresBatterie] },
      },
    })
    await user.click(within(carteMax).getByTestId('offre-taille-max-appliquer'))

    await waitFor(() => expect(ventesApi.patchOffreTailleConfig).toHaveBeenCalledTimes(1))
    // Premier Applique : la config du serveur ne connaît pas encore de
    // panneaux ajustés (30 = déjà la valeur serveur), la batterie est le
    // SEUL override réel — envoyé fusionné avec le champ panneaux connu.
    expect(ventesApi.patchOffreTailleConfig).toHaveBeenNthCalledWith(
      1, 42, 'max', { nb_panneaux: 30, batterie_nb_modules: 4 },
    )

    // 2) Second Applique, PLUS TARD — seuls les panneaux sont touchés cette
    // fois (30 → 36). L'override batterie posé au geste précédent ne doit
    // PAS retomber au défaut moteur : `enregistrer_config` REMPLACE toute la
    // config stockée, donc le composant doit renvoyer la batterie aussi.
    const stepperPanneaux = within(carteMax).getByTestId('offre-taille-max-stepper-panneaux')
    for (let i = 0; i < 6; i += 1) {
      await user.click(within(stepperPanneaux).getByRole('button', { name: 'Panneaux : plus' }))
    }

    ventesApi.patchOffreTailleConfig.mockResolvedValueOnce({
      data: {
        editable: true,
        offres_tailles: { avec_servable: true, module_batterie_kwh: 5.0,
          offres: [offre(), OFFRE_RECOMMANDE, offre({
            cle: 'max', titre: 'Max', ajuste: true,
            config: { nb_panneaux: 36, batterie_nb_modules: 4, batterie_module_kwh: 5.0 },
          })] },
      },
    })
    await user.click(within(carteMax).getByTestId('offre-taille-max-appliquer'))

    await waitFor(() => expect(ventesApi.patchOffreTailleConfig).toHaveBeenCalledTimes(2))
    // LE POINT DU TEST : le second PATCH porte ENCORE `batterie_nb_modules: 4`
    // — l'override du premier Applique, jamais retombé au défaut moteur.
    expect(ventesApi.patchOffreTailleConfig).toHaveBeenNthCalledWith(
      2, 42, 'max', { nb_panneaux: 36, batterie_nb_modules: 4 },
    )
  })
})

describe('DevisOffresTailles — refus serveur (zéro chiffre inventé)', () => {
  it('un PATCH refusé par le serveur affiche SON message, en français, sur la carte concernée', async () => {
    const user = userEvent.setup()
    ventesApi.getOffresTaillesDevis.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    renderSection()
    await waitFor(() => screen.getByTestId('offres-tailles-cartes'))

    // Forme RÉELLE d'un refus DRF sur ce endpoint (OffreTailleConfigSerializer) :
    // {config: {nb_panneaux: ['message FR']}} — le composant ne doit ni la
    // masquer, ni la reformuler, ni afficher du JSON brut.
    ventesApi.patchOffreTailleConfig.mockRejectedValue({
      response: {
        status: 400,
        data: { config: { nb_panneaux: ['Le nombre de panneaux dépasse la limite acceptée.'] } },
      },
    })

    const carteRecommande = screen.getByTestId('offre-taille-recommande')
    await user.click(within(within(carteRecommande).getByTestId('offre-taille-recommande-stepper-panneaux'))
      .getByRole('button', { name: 'Panneaux : plus' }))
    await user.click(within(carteRecommande).getByTestId('offre-taille-recommande-appliquer'))

    await waitFor(() => {
      expect(within(carteRecommande).getByText('Le nombre de panneaux dépasse la limite acceptée.')).toBeTruthy()
    })
    // Jamais de JSON brut affiché.
    expect(carteRecommande.textContent).not.toMatch(/[{[]"/)
  })
})

describe('DevisOffresTailles — mono-option (pas de batterie servable)', () => {
  it('sans avec_servable : aucune bascule, aucun stepper batterie, uniquement la colonne "sans"', async () => {
    ventesApi.getOffresTaillesDevis.mockResolvedValue({
      data: {
        editable: true,
        offres_tailles: {
          avec_servable: false,
          offres: [
            { cle: 'eco', titre: 'Éco', recommande: false, est_le_devis: false, ajuste: false,
              config: { nb_panneaux: 10 },
              sans: { nb_panneaux: 10, puissance_kwc: 5.5, prix_ttc: 52800.0,
                economie_annuelle_mad: 7080.0, payback_annees: 7.46,
                materiel: [{ role: 'panneau', famille: 'panneau' }] } },
            { cle: 'recommande', titre: 'Recommandé', recommande: true, est_le_devis: true, ajuste: false,
              config: { nb_panneaux: 14 },
              sans: { nb_panneaux: 14, puissance_kwc: 7.7, prix_ttc: 71400.0,
                economie_annuelle_mad: 9840.0, payback_annees: 7.26,
                materiel: [{ role: 'panneau', famille: 'panneau' }] } },
          ],
        },
      },
    })
    renderSection()
    await waitFor(() => screen.getByTestId('offres-tailles-cartes'))

    expect(screen.queryByTestId('offres-tailles-variante-switch')).toBeNull()
    expect(screen.queryByTestId('offre-taille-eco-stepper-batterie')).toBeNull()
    expect(screen.queryByTestId('offre-taille-recommande-stepper-batterie')).toBeNull()
    // Les prix affichés sont ceux de la variante 'sans' — jamais 'avec' (absente ici).
    expect(within(screen.getByTestId('offre-taille-eco')).getByText(/52 800/)).toBeTruthy()
    expect(within(screen.getByTestId('offre-taille-recommande')).getByText(/71 400/)).toBeTruthy()
  })
})

describe('PRIX-CARTE — une taille que le devis refuserait n\'affiche pas de prix', () => {
  it('la carte dit pourquoi, et une carte chiffrée ne dit rien', async () => {
    const sansPrix = CONTRAT.api_vendeur.lecture.carte_sans_prix.exemple
    ventesApi.getOffresTaillesDevis.mockResolvedValue({ data: {
      editable: true,
      offres_tailles: { avec_servable: false, offres: [offre(), { ...OFFRE_RECOMMANDE, sans: sansPrix }] },
    } })
    renderSection()
    await waitFor(() => screen.getByTestId('offres-tailles-cartes'))
    const carte = screen.getByTestId('offre-taille-recommande')
    expect(within(carte).getByTestId('offre-taille-recommande-prix-indisponible').textContent)
      .toBe(sansPrix.prix_indisponible)
    expect(carte.textContent).not.toMatch(/MAD/)
    expect(screen.queryByTestId('offre-taille-eco-prix-indisponible')).toBeNull()
  })
})

describe('PRIX-CARTE — une taille d\'avant se recalcule avant de s\'appliquer', () => {
  const D_AVANT = CONTRAT.api_vendeur.lecture.taille_d_avant.exemple
  const bloc = (recommande) => ({
    editable: true,
    offres_tailles: { avec_servable: false, offres: [offre(), { ...OFFRE_RECOMMANDE, est_le_devis: false, ajuste: true, ...recommande }] },
  })

  it('la carte dit pourquoi, « Recalculer » garde le matériel choisi, puis « Appliquer » s\'ouvre', async () => {
    const user = userEvent.setup()
    ventesApi.getOffresTaillesDevis.mockResolvedValue({ data: bloc({ a_recalculer: D_AVANT }) })
    ventesApi.patchOffreTailleConfig.mockResolvedValue({ data: bloc({}) })
    ventesApi.appliquerOffreTailleAuDevis.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    renderSection()
    await waitFor(() => screen.getByTestId('offres-tailles-cartes'))
    expect(screen.getByTestId('offre-taille-recommande-a-recalculer').textContent).toBe(D_AVANT.raison)
    expect(screen.queryByTestId('offre-taille-recommande-appliquer')).toBeNull()
    expect(screen.queryByTestId('offre-taille-eco-a-recalculer')).toBeNull()

    await user.click(screen.getByTestId('offre-taille-recommande-recalculer'))
    const appliquer = await screen.findByTestId('offre-taille-recommande-appliquer')
    expect(ventesApi.patchOffreTailleConfig).toHaveBeenCalledExactlyOnceWith(42, 'recommande', D_AVANT.config)
    expect(ventesApi.appliquerOffreTailleAuDevis).not.toHaveBeenCalled()
    expect(screen.queryByTestId('offre-taille-recommande-a-recalculer')).toBeNull()

    await waitFor(() => expect(appliquer.disabled).toBe(false))
    await user.click(appliquer)
    await waitFor(() => expect(ventesApi.appliquerOffreTailleAuDevis).toHaveBeenCalledWith(42, 'recommande'))
    // La configuration recalculée n'est pas réécrite : le matériel choisi reste.
    expect(ventesApi.patchOffreTailleConfig).toHaveBeenCalledTimes(1)
  })

  it('un recalcul refusé dit la raison du serveur et laisse la carte telle quelle', async () => {
    const user = userEvent.setup()
    ventesApi.getOffresTaillesDevis.mockResolvedValue({ data: bloc({ a_recalculer: D_AVANT }) })
    ventesApi.patchOffreTailleConfig.mockRejectedValue({ response: { status: 409,
      data: { detail: 'Ce devis est accepté.', revision_possible: true } } })
    renderSection()
    await user.click(await screen.findByTestId('offre-taille-recommande-recalculer'))
    expect((await screen.findByTestId('offre-taille-recommande-erreur')).textContent).toBe('Ce devis est accepté.')
    expect(screen.getByTestId('offre-taille-recommande-a-recalculer')).toBeTruthy()
  })
})

// « APPLIQUER » N'EST PAS LE MÊME GESTE SELON LA CARTE (fondateur 29/08/2026).
// Sur « Recommandé » — qui EST le devis — il RECOMPOSE le devis officiel ; sur
// Éco et Max il ne configure que la carte d'exploration montrée au client. Un
// libellé unique laissait croire aux deux à la fois, et c'est exactement le
// malentendu signalé (« les modifications ne changent rien au devis »).
describe('DevisOffresTailles — « Appliquer » dit ce qu\'il fait', () => {
  it('« Recommandé » applique AU DEVIS (libellé + second appel de recomposition)', async () => {
    const user = userEvent.setup()
    ventesApi.getOffresTaillesDevis.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    ventesApi.patchOffreTailleConfig.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    ventesApi.appliquerOffreTailleAuDevis.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    renderSection()
    await waitFor(() => screen.getByTestId('offres-tailles-cartes'))

    const carte = screen.getByTestId('offre-taille-recommande')
    expect(within(carte).getByTestId('offre-taille-recommande-appliquer').textContent)
      .toMatch(/Appliquer au devis/)
    expect(within(carte).getByTestId('offre-taille-recommande-portee').textContent)
      .toMatch(/recompose le devis officiel/)

    await user.click(within(within(carte).getByTestId('offre-taille-recommande-stepper-panneaux'))
      .getByRole('button', { name: 'Panneaux : plus' }))
    await user.click(within(carte).getByTestId('offre-taille-recommande-appliquer'))

    await waitFor(() => {
      expect(ventesApi.appliquerOffreTailleAuDevis).toHaveBeenCalledWith(42, 'recommande')
    })
  })

  it('PRIX-CARTE — ce que l\'application a changé ou gardé se lit sous la carte, jusqu\'au geste suivant', async () => {
    const user = userEvent.setup()
    const applique = CONTRAT.api_vendeur.application.exemple_applique
    ventesApi.getOffresTaillesDevis.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    ventesApi.patchOffreTailleConfig.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    ventesApi.appliquerOffreTailleAuDevis
      .mockResolvedValueOnce({ data: { ...BLOC_DEUX_TAILLES, applique } })
      .mockResolvedValueOnce({ data: { ...BLOC_DEUX_TAILLES, applique: { ...applique, avertissements: [] } } })
    const { rerender } = renderSection()
    await waitFor(() => screen.getByTestId('offres-tailles-cartes'))
    const appliquer = async () => {
      const carte = screen.getByTestId('offre-taille-recommande')
      await user.click(within(carte).getByRole('button', { name: 'Panneaux : plus' }))
      await user.click(within(carte).getByTestId('offre-taille-recommande-appliquer'))
    }
    await appliquer()
    const avis = await screen.findByTestId('offre-taille-recommande-avertissements')
    expect(avis.textContent).toBe(applique.avertissements[0])
    expect(screen.queryByTestId('offre-taille-eco-avertissements')).toBeNull()

    // L'écran relit le devis recomposé (sa version change) : la phrase reste lisible.
    rerender(<DevisOffresTailles devisId={42} modeInstallation="residentiel" produits={PRODUITS}
                                 versionDevis="v2" />)
    await waitFor(() => expect(ventesApi.getOffresTaillesDevis).toHaveBeenCalledTimes(2))
    await screen.findByTestId('offre-taille-recommande-avertissements')

    await appliquer()
    await waitFor(() => expect(ventesApi.appliquerOffreTailleAuDevis).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByTestId('offre-taille-recommande-avertissements')).toBeNull())
  })

  it('« Éco » ne configure QUE la carte client — aucune recomposition du devis', async () => {
    const user = userEvent.setup()
    ventesApi.getOffresTaillesDevis.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    ventesApi.patchOffreTailleConfig.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    renderSection()
    await waitFor(() => screen.getByTestId('offres-tailles-cartes'))

    const carte = screen.getByTestId('offre-taille-eco')
    expect(within(carte).getByTestId('offre-taille-eco-appliquer').textContent)
      .toMatch(/Appliquer à la carte client/)
    expect(within(carte).getByTestId('offre-taille-eco-portee').textContent)
      .toMatch(/exploration/)

    await user.click(within(within(carte).getByTestId('offre-taille-eco-stepper-panneaux'))
      .getByRole('button', { name: 'Panneaux : plus' }))
    await user.click(within(carte).getByTestId('offre-taille-eco-appliquer'))

    await waitFor(() => expect(ventesApi.patchOffreTailleConfig).toHaveBeenCalled())
    expect(ventesApi.appliquerOffreTailleAuDevis).not.toHaveBeenCalled()
  })

  it('nouveau total non confirmé : le devis reste tel quel et la carte aussi ; confirmé, il est recomposé', async () => {
    const user = userEvent.setup()
    const refus = exempleContrat('ventes', 'devis_reappliquer_lead', 'exemple_409_total')
    const dialogue = vi.spyOn(window, 'confirm')
      .mockReturnValueOnce(true).mockReturnValueOnce(false).mockReturnValue(true)
    ventesApi.getOffresTaillesDevis.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    ventesApi.patchOffreTailleConfig.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    ventesApi.regenererOffreTaille.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    ventesApi.appliquerOffreTailleAuDevis.mockImplementation((id, cle, corps) => (corps
      ? Promise.resolve({ data: BLOC_DEUX_TAILLES })
      : Promise.reject({ response: { status: 409, data: refus } })))
    renderSection()
    await waitFor(() => screen.getByTestId('offres-tailles-cartes'))
    const appliquer = async () => {
      const carte = screen.getByTestId('offre-taille-recommande')
      await user.click(within(within(carte).getByTestId('offre-taille-recommande-stepper-panneaux'))
        .getByRole('button', { name: 'Panneaux : plus' }))
      await user.click(within(carte).getByTestId('offre-taille-recommande-appliquer'))
    }
    await appliquer()
    await waitFor(() => expect(ventesApi.regenererOffreTaille).toHaveBeenCalledWith(42, 'recommande'))
    expect(String(dialogue.mock.calls[1][0])).toContain('Nouveau total')
    expect(ventesApi.appliquerOffreTailleAuDevis).toHaveBeenCalledTimes(1)
    await waitFor(() => screen.getByTestId('offre-taille-recommande-stepper-panneaux'))
    await appliquer()
    await waitFor(() => expect(ventesApi.appliquerOffreTailleAuDevis)
      .toHaveBeenLastCalledWith(42, 'recommande', { total_confirme: refus.nouveau_total_ttc }))
    expect(ventesApi.regenererOffreTaille).toHaveBeenCalledTimes(1)
  })

  it('un refus de recomposition affiche SON motif et retire la config qui mentirait', async () => {
    const user = userEvent.setup()
    ventesApi.getOffresTaillesDevis.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    ventesApi.patchOffreTailleConfig.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    ventesApi.regenererOffreTaille.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    // Forme RÉELLE du refus serveur (ApplicationImpossible → 409, refus d'état).
    ventesApi.appliquerOffreTailleAuDevis.mockRejectedValue({
      response: {
        status: 409,
        data: {
          detail: ['Devis « Envoyé » : le client a déjà cette version sous les yeux.'],
          revision_possible: true,
        },
      },
    })
    renderSection()
    await waitFor(() => screen.getByTestId('offres-tailles-cartes'))

    const carte = screen.getByTestId('offre-taille-recommande')
    await user.click(within(within(carte).getByTestId('offre-taille-recommande-stepper-panneaux'))
      .getByRole('button', { name: 'Panneaux : plus' }))
    await user.click(within(carte).getByTestId('offre-taille-recommande-appliquer'))

    await waitFor(() => {
      expect(within(carte).getByText(/le client a déjà cette version sous les yeux/)).toBeTruthy()
    })
    // Le drapeau `revision_possible` est traduit en CONSEIL, jamais affiché
    // comme un message « false »/« true » brut.
    expect(within(carte).getByText(/Créez une révision/)).toBeTruthy()
    expect(carte.textContent).not.toMatch(/\btrue\b|\bfalse\b/)
    // La configuration enregistrée juste avant est RETIRÉE : sans cela, la
    // carte porterait un badge « Ajusté » que le devis ne porte pas.
    await waitFor(() => {
      expect(ventesApi.regenererOffreTaille).toHaveBeenCalledWith(42, 'recommande')
    })
  })
})

// QJR548 — appliquer « Recommandé » RECOMPOSE le devis côté serveur : l'écran
// doit le relire (onDevisRecompose), après une confirmation qui dit que ses
// modifications non enregistrées seront remplacées ; et le bouton dit AVANT le
// clic si le geste est permis (verdict servi par le serveur, QJR516).
describe('QJR548 — « Appliquer au devis » recharge l\'écran, et dit avant le clic s\'il est permis', () => {
  async function plusUnPanneau(user) {
    const carte = screen.getByTestId('offre-taille-recommande')
    await user.click(within(within(carte).getByTestId('offre-taille-recommande-stepper-panneaux'))
      .getByRole('button', { name: 'Panneaux : plus' }))
    return carte
  }

  it('confirmation puis Appliquer → onDevisRecompose appelé une fois', async () => {
    const user = userEvent.setup()
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    ventesApi.getOffresTaillesDevis.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    ventesApi.patchOffreTailleConfig.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    ventesApi.appliquerOffreTailleAuDevis.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    const onDevisRecompose = vi.fn()
    renderSection({ onDevisRecompose, modifiable: true })
    await waitFor(() => screen.getByTestId('offres-tailles-cartes'))
    const carte = await plusUnPanneau(user)
    await user.click(within(carte).getByTestId('offre-taille-recommande-appliquer'))
    await waitFor(() => expect(onDevisRecompose).toHaveBeenCalledTimes(1))
    expect(confirmSpy).toHaveBeenCalled()
    expect(String(confirmSpy.mock.calls[0][0])).toMatch(/modifications non enregistrées/)
  })

  it('confirmation refusée → aucun appel, aucun rechargement', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    ventesApi.getOffresTaillesDevis.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    const onDevisRecompose = vi.fn()
    renderSection({ onDevisRecompose })
    await waitFor(() => screen.getByTestId('offres-tailles-cartes'))
    const carte = await plusUnPanneau(user)
    await user.click(within(carte).getByTestId('offre-taille-recommande-appliquer'))
    expect(ventesApi.patchOffreTailleConfig).not.toHaveBeenCalled()
    expect(ventesApi.appliquerOffreTailleAuDevis).not.toHaveBeenCalled()
    expect(onDevisRecompose).not.toHaveBeenCalled()
  })

  it('400 à la recomposition → onDevisRecompose jamais appelé', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    ventesApi.getOffresTaillesDevis.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    ventesApi.patchOffreTailleConfig.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    ventesApi.regenererOffreTaille.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    ventesApi.appliquerOffreTailleAuDevis.mockRejectedValue({
      response: { status: 400, data: { detail: ['Recomposition impossible.'] } },
    })
    const onDevisRecompose = vi.fn()
    renderSection({ onDevisRecompose })
    await waitFor(() => screen.getByTestId('offres-tailles-cartes'))
    const carte = await plusUnPanneau(user)
    await user.click(within(carte).getByTestId('offre-taille-recommande-appliquer'))
    await waitFor(() => expect(within(carte).getByText(/Recomposition impossible/)).toBeTruthy())
    expect(onDevisRecompose).not.toHaveBeenCalled()
  })

  it('verdict serveur non modifiable → bouton désactivé + message serveur, même après une retouche', async () => {
    const user = userEvent.setup()
    ventesApi.getOffresTaillesDevis.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    renderSection({ modifiable: false, raisonNonModifiable: 'Devis accepté : révisez-le' })
    await waitFor(() => screen.getByTestId('offres-tailles-cartes'))
    const carte = await plusUnPanneau(user)
    const bouton = within(carte).getByTestId('offre-taille-recommande-appliquer')
    expect(bouton.disabled).toBe(true)
    expect(within(carte).getByTestId('offre-taille-recommande-refus').textContent)
      .toMatch(/Devis accepté : révisez-le/)
  })

  // Passe-outre du directeur (vague 2) — un gel par SEUL statut n'éteint pas
  // « Appliquer » pour le Directeur ; « Annuler » au dialogue commun : rien.
  it('Directeur sur un accepté actif : Appliquer reste offert ; Annuler au dialogue → aucun message', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    ventesApi.getOffresTaillesDevis.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    ventesApi.patchOffreTailleConfig.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    ventesApi.appliquerOffreTailleAuDevis.mockRejectedValue({
      response: { status: 409, data: {
        detail: 'Devis accepté : révisez-le.', revision_possible: true,
        passe_outre: 'directeur', passe_outre_effet: 'Il reste accepté.' } },
    })
    const onDevisRecompose = vi.fn()
    renderSection({
      modifiable: false, raisonNonModifiable: 'Devis accepté : révisez-le',
      devis: { statut: 'accepte', is_active: true }, estDirecteur: true, onDevisRecompose,
    })
    await waitFor(() => screen.getByTestId('offres-tailles-cartes'))
    const carte = await plusUnPanneau(user)
    const bouton = within(carte).getByTestId('offre-taille-recommande-appliquer')
    expect(bouton.disabled).toBe(false)
    expect(within(carte).queryByTestId('offre-taille-recommande-refus')).toBeNull()
    await user.click(bouton)
    await waitFor(() => expect(ventesApi.appliquerOffreTailleAuDevis).toHaveBeenCalled())
    expect(within(carte).queryByText(/Devis accepté : révisez-le/)).toBeNull()
    expect(onDevisRecompose).not.toHaveBeenCalled()
  })

  it('même accepté, un autre rôle (ou un devis inactif) garde le bouton éteint', async () => {
    const user = userEvent.setup()
    ventesApi.getOffresTaillesDevis.mockResolvedValue({ data: BLOC_DEUX_TAILLES })
    renderSection({
      modifiable: false, raisonNonModifiable: 'Devis accepté : révisez-le',
      devis: { statut: 'accepte', is_active: false }, estDirecteur: true,
    })
    await waitFor(() => screen.getByTestId('offres-tailles-cartes'))
    const carte = await plusUnPanneau(user)
    expect(within(carte).getByTestId('offre-taille-recommande-appliquer').disabled).toBe(true)
  })
})
