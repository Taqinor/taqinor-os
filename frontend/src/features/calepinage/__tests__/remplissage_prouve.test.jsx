import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

/* ============================================================================
   CAL79 — « PROUVÉ » N'EST JAMAIS ÉCRIT SUR UNE HEURISTIQUE.
   ----------------------------------------------------------------------------
   La charge utile vient du contrat COMMITTÉ `moteur_calculer.json` (PACT10) —
   le même fichier que la porte moteur CAL22 affirme, avec son bloc `preuve` et
   son `exemple_vide` qui est le 202 `{job_id}` du dépassement de budget.

   CE QUE CE TEST TIENT :
     * les DEUX phrases apparaissent selon le régime, jamais l'une pour l'autre ;
     * l'attente affiche l'AVANCEMENT PUBLIÉ par la tâche de fond ;
     * l'édition manuelle reste prioritaire : rien n'est appliqué sans geste.
   ========================================================================== */

const RESULTAT = exempleContrat('calepinage', 'moteur_calculer')
const JOB = exempleContrat('calepinage', 'moteur_calculer', 'exemple_vide')

const calculer = vi.fn()
const resultatJob = vi.fn()
vi.mock('../../../api/calepinageApi', () => ({
  default: {
    moteur: {
      calculer: (...a) => calculer(...a),
      resultat: (...a) => resultatJob(...a),
    },
  },
}))

const { default: RemplissageProuve } = await import('../RemplissageProuve')
const { regimeDePreuve } = await import('../RemplissageProuve.helpers')

const ENTREE = { surfaces: [{ id: 'PAN-A' }] }

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup() })

const rendre = (props = {}) => render(
  <RemplissageProuve entree={ENTREE} intervalleMs={1} {...props} />,
)

/* ── 1. LE RÉGIME, PUR ─────────────────────────────────────────────────── */

describe('CAL79 — le régime de preuve, lu sur le bloc du moteur', () => {
  it('le contrat committé porte bien un optimum DÉMONTRÉ', () => {
    expect(RESULTAT.preuve.optimal).toBe(true)
    expect(RESULTAT.preuve.methode_exacte).toBe(true)
    const regime = regimeDePreuve(RESULTAT)
    expect(regime.prouve).toBe(true)
    expect(regime.phrase).toBe(`Optimum prouvé (${RESULTAT.preuve.total_retenu})`)
  })

  it('méthode NON exacte : « meilleur plan trouvé » + la borne PUBLIÉE', () => {
    const heuristique = {
      ...RESULTAT,
      preuve: {
        ...RESULTAT.preuve,
        optimal: false, methode_exacte: false, methode: 'glouton',
        total_retenu: 11, borne_superieure: 13,
      },
    }
    const regime = regimeDePreuve(heuristique)
    expect(regime.prouve).toBe(false)
    expect(regime.phrase).toBe('Meilleur plan trouvé (11) — borne supérieure 13')
    expect(regime.phrase).not.toMatch(/prouvé/)
  })

  it('« optimal » sans méthode exacte ne suffit PAS à écrire « prouvé »', () => {
    const regime = regimeDePreuve({
      preuve: { optimal: true, methode_exacte: false, total_retenu: 12, borne_superieure: 12 },
    })
    expect(regime.prouve).toBe(false)
    expect(regime.phrase).not.toMatch(/prouvé/)
  })

  it('sans borne publiée, aucune borne n’est inventée', () => {
    const regime = regimeDePreuve({
      preuve: { optimal: false, methode_exacte: false, total_retenu: 9 },
    })
    expect(regime.phrase).toBe('Meilleur plan trouvé (9) — aucune borne supérieure publiée')
  })

  it('sans bloc `preuve`, aucun régime n’est affirmé', () => {
    expect(regimeDePreuve({ total_modules: 12 })).toBeNull()
    expect(regimeDePreuve(null)).toBeNull()
  })
})

/* ── 2. L'ÉCRAN ────────────────────────────────────────────────────────── */

describe('CAL79 — l’écran, branché sur la porte moteur CAL22', () => {
  it('appelle `moteur/calculer` et affiche « Optimum prouvé »', async () => {
    calculer.mockResolvedValue({ data: RESULTAT })
    rendre()
    fireEvent.click(screen.getByTestId('cal-remplissage-lancer'))

    expect(calculer).toHaveBeenCalledWith(ENTREE)
    const regime = await screen.findByTestId('cal-remplissage-regime')
    expect(regime).toHaveTextContent('Optimum prouvé')
    expect(regime).toHaveAttribute('data-regime', 'prouve')
    expect(screen.getByTestId('cal-remplissage-methode'))
      .toHaveTextContent(RESULTAT.preuve.methode)
  })

  it('un plan heuristique n’est JAMAIS annoncé comme prouvé', async () => {
    calculer.mockResolvedValue({
      data: {
        ...RESULTAT,
        preuve: {
          ...RESULTAT.preuve, optimal: false, methode_exacte: false,
          total_retenu: 11, borne_superieure: 13,
        },
      },
    })
    rendre()
    fireEvent.click(screen.getByTestId('cal-remplissage-lancer'))

    const regime = await screen.findByTestId('cal-remplissage-regime')
    expect(regime).toHaveTextContent('Meilleur plan trouvé (11) — borne supérieure 13')
    expect(regime).not.toHaveTextContent('prouvé')
    expect(regime).toHaveAttribute('data-regime', 'heuristique')
  })

  it('202 : l’attente affiche l’avancement PUBLIÉ par la tâche de fond', async () => {
    calculer.mockResolvedValue({ data: JOB })
    // Le travail RESTE en cours : c'est l'état d'attente qu'on observe, sans
    // aucune temporisation arbitraire (on attend une CONDITION de l'écran).
    resultatJob.mockResolvedValue({ data: { ...JOB, statut: 'running', progress_pct: 40 } })
    rendre({ intervalleMs: 10_000 })
    fireEvent.click(screen.getByTestId('cal-remplissage-lancer'))

    const avancement = await screen.findByTestId('cal-remplissage-avancement')
    expect(avancement).toHaveTextContent(String(JOB.job_id))
    await waitFor(() => expect(screen.getByTestId('cal-remplissage-avancement'))
      .toHaveTextContent('40 %'))
    // L'avancement AFFICHÉ est celui que le serveur publie, pas une barre qui
    // avance toute seule : aucun régime n'est encore annoncé.
    expect(screen.queryByTestId('cal-remplissage-regime')).toBeNull()
    expect(resultatJob).toHaveBeenCalledWith(JOB.job_id)
  })

  it('202 : le plan arrive à la fin du travail de fond, avec son régime', async () => {
    calculer.mockResolvedValue({ data: JOB })
    resultatJob.mockResolvedValue({
      data: { ...JOB, statut: 'done', progress_pct: 100, resultat: RESULTAT },
    })
    rendre()
    fireEvent.click(screen.getByTestId('cal-remplissage-lancer'))

    expect(await screen.findByTestId('cal-remplissage-regime'))
      .toHaveTextContent('Optimum prouvé')
    expect(screen.queryByTestId('cal-remplissage-avancement')).toBeNull()
  })

  it('ACAL125 — queued puis running puis done : aucun refus au premier sondage', async () => {
    calculer.mockResolvedValue({ data: JOB })
    resultatJob
      .mockResolvedValueOnce({ data: { ...JOB, statut: 'queued', progress_pct: 0 } })
      .mockResolvedValueOnce({ data: { ...JOB, statut: 'running', progress_pct: 50 } })
      .mockResolvedValue({ data: { ...JOB, statut: 'done', progress_pct: 100, resultat: RESULTAT } })
    rendre({ intervalleMs: 5 })
    fireEvent.click(screen.getByTestId('cal-remplissage-lancer'))

    expect(await screen.findByTestId('cal-remplissage-regime')).toHaveTextContent('Optimum prouvé')
    expect(resultatJob).toHaveBeenCalledTimes(3)
    expect(screen.queryByTestId('cal-remplissage-refus')).toBeNull()
  })

  it('ACAL125 — failed : le motif nommé du serveur est affiché', async () => {
    calculer.mockResolvedValue({ data: JOB })
    resultatJob.mockResolvedValue({
      data: { ...JOB, statut: 'failed', progress_pct: 100, resultat: null,
        elements: [{ statut: 'failed', champ: 'toit', motif: 'Toit introuvable.' }] },
    })
    rendre()
    fireEvent.click(screen.getByTestId('cal-remplissage-lancer'))

    expect(await screen.findByTestId('cal-remplissage-refus')).toHaveTextContent('Toit introuvable.')
  })

  it('l’édition manuelle reste PRIORITAIRE : rien n’est appliqué sans geste', async () => {
    calculer.mockResolvedValue({ data: RESULTAT })
    const onAppliquer = vi.fn()
    rendre({ onAppliquer })
    fireEvent.click(screen.getByTestId('cal-remplissage-lancer'))

    await screen.findByTestId('cal-remplissage-regime')
    expect(onAppliquer).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('cal-remplissage-appliquer'))
    expect(onAppliquer).toHaveBeenCalledWith(RESULTAT)
  })

  it('en lecture seule, ni lancement ni application', () => {
    rendre({ lectureSeule: true })
    expect(screen.queryByTestId('cal-remplissage-lancer')).toBeNull()
    expect(screen.queryByTestId('cal-remplissage-appliquer')).toBeNull()
  })

  it('sans surface à remplir, un refus qui NOMME ce qui manque', () => {
    render(<RemplissageProuve entree={null} />)
    fireEvent.click(screen.getByTestId('cal-remplissage-lancer'))
    expect(screen.getByTestId('cal-remplissage-refus'))
      .toHaveTextContent('dessinez d’abord un pan de toit')
    expect(calculer).not.toHaveBeenCalled()
  })

  it('refus du moteur : son message, jamais un régime inventé', async () => {
    calculer.mockRejectedValue({ response: { data: { detail: 'Surface illisible.' } } })
    rendre()
    fireEvent.click(screen.getByTestId('cal-remplissage-lancer'))
    expect(await screen.findByTestId('cal-remplissage-refus'))
      .toHaveTextContent('Surface illisible.')
    expect(screen.queryByTestId('cal-remplissage-regime')).toBeNull()
  })

  it('un plan SANS bloc de preuve n’affirme rien', async () => {
    calculer.mockResolvedValue({ data: { total_modules: 12 } })
    rendre()
    fireEvent.click(screen.getByTestId('cal-remplissage-lancer'))
    expect(await screen.findByTestId('cal-remplissage-sans-preuve'))
      .toHaveTextContent('ni « prouvé », ni borne supérieure')
  })
})

describe('ACAL450 — les conseils du moteur se lisent en phrases', () => {
  const CONSEILS = [
    ...RESULTAT.suggestions,
    {
      code: 'RIVE_RELACHEE', titre: 'Rive latérale relâchée à 0,3 m',
      gain_modules: 3, gain_kwc: 2.16, confiance: 'MOYENNE',
      question_a_poser: 'Le maître d’ouvrage accepte-t-il une rive de 0,3 m ?',
      action: { type: 'parametres', patch: { rive_laterale_m: 0.3 } },
    },
    {
      code: 'KITS_MIXTES', titre: 'Deux types de tables sur la toiture',
      gain_modules: 1, gain_kwc: 0.72, confiance: 'HAUTE',
      question_a_poser: 'Acceptez-vous deux types de tables sur la toiture ?',
      action: { type: 'parametres', patch: { kits: 'A+B' } },
    },
  ]

  it('chaque suggestion servie se lit : titre, gain, confiance, question', async () => {
    calculer.mockResolvedValue({ data: { ...RESULTAT, suggestions: CONSEILS } })
    rendre()
    fireEvent.click(screen.getByTestId('cal-remplissage-lancer'))

    const carte = await screen.findByTestId('acal450-conseils')
    const lignes = screen.getAllByTestId('acal450-conseil')
    expect(lignes).toHaveLength(3)
    expect(carte).toHaveTextContent('Conseils du moteur')
    expect(lignes[1]).toHaveTextContent('Rive latérale relâchée à 0,3 m')
    expect(lignes[1]).toHaveTextContent('+3 modules (+2,16 kWc)')
    expect(lignes[1]).toHaveTextContent('MOYENNE')
    expect(lignes[1]).toHaveTextContent('Le maître d’ouvrage accepte-t-il une rive de 0,3 m ?')
    expect(lignes[2]).toHaveTextContent('+1 module (+0,72 kWc)')
    // L'allée gratuite renvoie à l'existant ; les autres codes n'ont pas de bouton.
    expect(lignes[0]).toHaveTextContent('Reprendre')
    expect(lignes[1]).not.toHaveTextContent('Reprendre')
  })

  it('ACAL450 — les deux autres codes (ARBITRER_<repère>, ORIENTATION_ALTERNATIVE) se lisent aussi', async () => {
    calculer.mockResolvedValue({ data: { ...RESULTAT, suggestions: [
      {
        code: 'ARBITRER_B2', titre: 'Arbitrer le repère B2',
        gain_modules: 2, gain_kwc: 1.44, confiance: 'BASSE',
        question_a_poser: 'Le repère B2 peut-il être libéré ?',
        action: { type: 'aucune' },
      },
      {
        code: 'ORIENTATION_ALTERNATIVE', titre: 'Poser en paysage',
        gain_modules: 4, gain_kwc: 2.88, confiance: 'HAUTE',
        question_a_poser: 'Le paysage est-il acceptable ?',
        action: { type: 'aucune' },
      },
    ] } })
    rendre()
    fireEvent.click(screen.getByTestId('cal-remplissage-lancer'))
    await screen.findByTestId('acal450-conseils')
    const lignes = screen.getAllByTestId('acal450-conseil')
    expect(lignes).toHaveLength(2)
    expect(lignes[0]).toHaveTextContent('Arbitrer le repère B2')
    expect(lignes[0]).toHaveTextContent('+2 modules (+1,44 kWc)')
    expect(lignes[0]).toHaveTextContent('BASSE')
    expect(lignes[0]).toHaveTextContent('Le repère B2 peut-il être libéré ?')
    expect(lignes[1]).toHaveTextContent('Poser en paysage')
    expect(lignes[1]).toHaveTextContent('+4 modules (+2,88 kWc)')
    expect(lignes[1]).toHaveTextContent('HAUTE')
    expect(lignes[1]).toHaveTextContent('Le paysage est-il acceptable ?')
    expect(lignes[0]).not.toHaveTextContent('Reprendre')
  })

  it('aucune suggestion, aucune carte', async () => {
    calculer.mockResolvedValue({ data: { ...RESULTAT, suggestions: [] } })
    rendre()
    fireEvent.click(screen.getByTestId('cal-remplissage-lancer'))
    await screen.findByTestId('cal-remplissage-regime')
    expect(screen.queryByTestId('acal450-conseils')).toBeNull()
  })
})

describe('CAL79 — le panneau est monté dans l’atelier', () => {
  /* Un composant écrit pour PERSONNE est l'oubli du 03/08/2026. On le vérifie
     ici sur la SOURCE de l'atelier plutôt qu'en le remontant : le rendu réel
     d'`AtelierPanneaux` est déjà exercé par `raccourcis_atelier.test.jsx`, et
     un second `vi.resetModules()` + réimport dans le même dossier de tests
     faisait dépasser le délai d'import du registre de modules (constaté : la
     garde d'`order` de `module.config.test.jsx` tombait en timeout de 20 s dès
     que ce dossier gagnait un quatorzième fichier). */
  it('AtelierPanneaux l’importe ET le rend', () => {
    /* `import.meta.url` est virtuel sous vitest : on résout depuis la racine
       du projet, que la configuration vitest fixe à `frontend/`. */
    const source = readFileSync(
      join(process.cwd(), 'src/features/calepinage/AtelierPanneaux.jsx'), 'utf8')
    expect(source).toMatch(/import RemplissageProuve from '\.\/RemplissageProuve'/)
    expect(source).toMatch(/<RemplissageProuve/)
    // Et il reçoit bien de quoi travailler, sinon il serait monté pour rien.
    expect(source).toMatch(/entree=\{builderApi\?\.entreeMoteur/)
  })
})
