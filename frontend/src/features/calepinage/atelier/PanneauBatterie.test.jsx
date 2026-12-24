/* CALX14 — le panneau « Batterie / hors réseau » de l'atelier.

   Ce qui est prouvé ici : les grandeurs viennent EXACTEMENT des contrats
   `apps/calepinage/contract_samples/calepinage_resultat.json` (forme SERVIE
   par `GET resultat/`, CALX70) et `calepinage_simulation.json` (forme
   DÉTAILLÉE des blocs `batterie`/`hors_reseau`, CALX4 — Done : « le test
   frontend l'importe au lieu d'écrire un payload à la main »), jamais un
   objet tapé à la main. Un bloc OMIS (`motif_absence`) n'affiche AUCUN
   chiffre — seulement le motif du serveur — et la simulation périmée
   (CALX70) affiche le même bandeau de péremption que les autres panneaux. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within, fireEvent, waitFor } from '@testing-library/react'
import { champsOuverts } from '../../../test/fixtures/lectureSeule'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat, fichierContrat, reponseContrat } from '../../../test/fixtures/contractSamples'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import userEvent from '@testing-library/user-event'
import { formatNumber } from '../../../lib/format'
import { serveurEntree } from '../../../test/fixtures/serveurEntreeElectrique'
import { chiffresSansGrandeur } from '../commun/useExplications'

vi.mock('../../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      resultat: vi.fn(), simuler: vi.fn(),
      entreeElectrique: vi.fn(() => Promise.resolve({ data: { entree: {} } })),
      enregistrerEntreeElectrique: vi.fn(),
      exportCsv: vi.fn(),
      explications: vi.fn(),
    },
    moteur: { resultat: vi.fn() },
  },
}))

/* ACAL125 — le bouton de calcul est sous `calepinage_gerer` (doublure : pas de Provider Redux). */
vi.mock('../../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))

import calepinageApi from '../../../api/calepinageApi'
import PanneauBatterie from './PanneauBatterie'
import { libelleDuChemin, refusEnMots } from './PanneauBatterie.helpers'

const rendre = () => render(
  <MemoryRouter><PanneauBatterie calepinageId={1} /></MemoryRouter>,
)

const servir = (variante) => {
  calepinageApi.calepinages.resultat
    .mockResolvedValue(reponseContrat('calepinage', 'calepinage_resultat', variante))
}

// Base servie (`calepinage_resultat.json`) enrichie des blocs DÉTAILLÉS de
// `calepinage_simulation.json` (CALX4, contrat partagé) — jamais une charge
// écrite à la main.
const donneesSimulees = () => ({
  ...exempleContrat('calepinage', 'calepinage_resultat', 'exemple'),
  batterie: exempleContrat('calepinage', 'calepinage_simulation').batterie,
  hors_reseau: exempleContrat('calepinage', 'calepinage_simulation').hors_reseau,
})

// Les DEUX motifs ci-dessous sont repris TELS QUELS des constantes serveur
// (`services/etapes/batterie.py::MOTIF_SANS_STRATEGIE`,
// `services/etapes/hors_reseau.py::MOTIF_RACCORDE`) — la FORME d'un bloc omis
// (`{groupes: [], total: null, motif_absence}` / son jumeau hors_reseau)
// n'est déclarée dans AUCUN contrat committé (seuls les états simulé/vide/
// périmé le sont) ; elle est donc vérifiée directement contre le code source
// du producteur plutôt qu'inventée.
const MOTIF_SANS_STRATEGIE = "Aucune stratégie de batterie n'a été choisie : "
  + 'le bloc « batterie » est OMIS. Une batterie ne se pilote pas toute '
  + 'seule — tant que personne n’a choisi entre autoconsommation, '
  + 'effacement de pointe, secours et décalage, aucun kWh stocké ne peut '
  + 'être publié.'

const MOTIF_RACCORDE = "Ce calepinage n'est pas déclaré hors réseau : il n'y "
  + "a donc aucun défaut d'alimentation à chiffrer. Le bloc « hors_reseau » "
  + 'est OMIS — c’est le bloc « autoconsommation » (CALX190) qui décrit un '
  + 'site raccordé.'

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('PanneauBatterie (CALX14)', () => {
  it('simulé : stratégie, groupes, énergie stockée/restituée et hors-réseau EXACTEMENT tels que servis', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donneesSimulees() })
    rendre()

    const panneau = await screen.findByTestId('calx14-panneau')
    const batterie = within(panneau).getByTestId('calx14-batterie')

    const total = within(batterie).getByTestId('calx14-batterie-total')
    // La stratégie RETENUE vient du serveur, jamais traduite si le code n'est
    // pas reconnu (zéro affordance inventée) : affichée telle quelle.
    expect(within(total).getByText('autoconsommation')).toBeInTheDocument()
    // `formatNumber` insère une espace fine insécable dans les milliers : le
    // `.` du regex l'attrape quel que soit le caractère exact (piège banqué).
    expect(within(total).getByText(/2.400 kWh/)).toBeInTheDocument()

    const groupe = within(batterie).getByTestId('calx14-groupe')
    expect(within(groupe).getByText('BAT-ESSAI-1')).toBeInTheDocument()
    expect(within(groupe).getByText('autoconsommation')).toBeInTheDocument()
    expect(within(groupe).getByText(/2.400 kWh/)).toBeInTheDocument()

    const horsReseau = within(panneau).getByTestId('calx14-hors-reseau')
    const horsReseauTotal = within(horsReseau).getByTestId('calx14-hors-reseau-total')
    expect(within(horsReseauTotal).getByText(/250 kWh/)).toBeInTheDocument() // défaillance
    expect(within(horsReseauTotal).getByText('Décembre')).toBeInTheDocument() // pire mois = 12
    const banque = within(horsReseau).getByTestId('calx14-hors-reseau-banque')
    expect(within(banque).getByText('2 j')).toBeInTheDocument() // jours_autonomie
  })

  it('ACAL1604 — la tuile « Heures sans import réseau » dit les heures servies (une année), pas un compte doublé', async () => {
    const donnees = donneesSimulees()
    donnees.batterie.total.heures_sans_import = 3650
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donnees })
    rendre()

    const total = await screen.findByTestId('calx14-batterie-total')
    expect(within(total).getByText(/3.650 h/)).toBeInTheDocument()
    expect(within(total).queryByText(/7.300 h/)).not.toBeInTheDocument()
  })

  it('ACAL970 — chaque cellule du tableau des groupes a son espacement ; la capacité utile garde la précision de la bulle', async () => {
    const donnees = donneesSimulees()
    donnees.batterie.total.capacite_utile_kwh = 9.22
    donnees.batterie.groupes[0].capacite_utile_kwh = 9.22
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donnees })
    rendre()

    const tableau = await screen.findByTestId('calx14-groupes')
    const cellules = tableau.querySelectorAll('th, td')
    expect(cellules.length).toBeGreaterThan(0)
    for (const cellule of cellules) expect(cellule).toHaveClass('px-3')
    // Une seule règle d'arrondi : la tuile, le tableau et la bulle disent « 9,22 kWh ».
    expect(within(screen.getByTestId('calx14-batterie-total')).getByText('9,22 kWh')).toBeInTheDocument()
    expect(within(tableau).getByText('9,22 kWh')).toBeInTheDocument()
  })

  it('sans fiche batterie (bloc OMIS) : le motif du serveur, AUCUN chiffre', async () => {
    const donnees = donneesSimulees()
    donnees.batterie = {
      groupes: [], total: null, avertissements: [], motif_absence: MOTIF_SANS_STRATEGIE,
    }
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donnees })
    rendre()

    const panneau = await screen.findByTestId('calx14-panneau')
    expect(within(panneau).getByTestId('calx14-batterie-motif'))
      .toHaveTextContent(MOTIF_SANS_STRATEGIE)
    // Aucun chiffre : ni le bloc total, ni le tableau de groupes.
    expect(within(panneau).queryByTestId('calx14-batterie-total')).toBeNull()
    expect(within(panneau).queryByTestId('calx14-groupes')).toBeNull()
  })

  it('bloc hors_reseau absent (calepinage raccordé au réseau) : section masquée, motif affiché', async () => {
    const donnees = donneesSimulees()
    donnees.hors_reseau = {
      heures: null, consommation_kwh: null, production_kwh: null, servi_kwh: null,
      defaillance_kwh: null, heures_defaillantes: null, taux_defaillance: null,
      surplus_perdu_kwh: null, soc_minimal_pct: null, mois_le_plus_defavorable: null,
      par_mois: [], banque: null, quantiles_publiables: null, motif_quantiles: '',
      mentions: [], motif_absence: MOTIF_RACCORDE,
    }
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donnees })
    rendre()

    const panneau = await screen.findByTestId('calx14-panneau')
    expect(within(panneau).getByTestId('calx14-hors-reseau-motif'))
      .toHaveTextContent(MOTIF_RACCORDE)
    expect(within(panneau).queryByTestId('calx14-hors-reseau-total')).toBeNull()
    expect(within(panneau).queryByTestId('calx14-hors-reseau-par-mois')).toBeNull()
  })

  it('simulation périmée (CALX70) : le bandeau de péremption est affiché, aucun bloc chiffré', async () => {
    servir('exemple_perime')
    rendre()

    await screen.findByTestId('calx14-panneau')
    expect(screen.getByTestId('calx14-perime')).toHaveTextContent(
      'simulation périmée : le document ou un réglage de la société a changé depuis le calcul du 19/09/2026',
    )
    expect(screen.queryByTestId('calx14-batterie')).toBeNull()
    expect(screen.queryByTestId('calx14-hors-reseau')).toBeNull()
  })

  it('non simulé : le motif du serveur et un bouton pour lancer/relancer la simulation', async () => {
    servir('exemple_vide')
    rendre()

    await screen.findByTestId('calx14-panneau')
    expect(screen.getByTestId('calx14-non-simule')).toBeInTheDocument()
    expect(screen.getByTestId('calx48-lancer-bouton')).toBeInTheDocument()
    expect(screen.queryByTestId('calx14-batterie')).toBeNull()
  })

  /* CALX271 — « Comparer des capacités du stock » : la liste ORDONNÉE et son
     critère écrit en toutes lettres, lus EXACTEMENT dans
     `calepinage_simulation.json` (`batterie.capacites_candidates`), jamais
     un classement refait ici, jamais un prix. */
  it('CALX271 : le bouton déplie la liste ordonnée et son critère, motivation déclarée présélectionnée', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donneesSimulees() })
    rendre()

    const bouton = await screen.findByTestId('calx271-comparer')
    expect(bouton).toBeEnabled()
    expect(screen.queryByTestId('calx271-liste')).toBeNull()
    fireEvent.click(bouton)

    const contrat = exempleContrat('calepinage', 'calepinage_simulation')
      .batterie.capacites_candidates
    const autoconso = contrat.par_motivation.autoconso
    const liste = screen.getByTestId('calx271-liste')
    expect(within(liste).getByTestId('calx271-motivation-declaree'))
      .toHaveTextContent('Autoconsommation')
    expect(within(liste).getByTestId('calx271-critere')).toHaveTextContent(autoconso.critere)
    const lignes = within(liste).getAllByTestId('calx271-candidate')
    expect(lignes).toHaveLength(autoconso.candidates.length)
    // L'ORDRE est celui du serveur : la première ligne est son rang 1.
    expect(lignes[0]).toHaveTextContent(autoconso.candidates[0].libelle)
    expect(lignes[1]).toHaveTextContent(autoconso.candidates[1].libelle)
    // Aucun montant n'est affiché : ni « MAD », ni « prix ».
    expect(liste.textContent).not.toMatch(/\bMAD\b|prix/i)
  })

  it('CALX271 : changer de motivation change le critère ; une motivation incalculable affiche SON motif', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donneesSimulees() })
    rendre()

    fireEvent.click(await screen.findByTestId('calx271-comparer'))
    const contrat = exempleContrat('calepinage', 'calepinage_simulation')
      .batterie.capacites_candidates

    fireEvent.click(screen.getByTestId('calx271-motivation-couverture'))
    expect(screen.getByTestId('calx271-critere'))
      .toHaveTextContent(contrat.par_motivation.couverture.critere)

    fireEvent.click(screen.getByTestId('calx271-motivation-pointe'))
    expect(screen.getByTestId('calx271-motivation-motif'))
      .toHaveTextContent(contrat.par_motivation.pointe.motif_absence)
    expect(screen.queryByTestId('calx271-candidates')).toBeNull()
  })

  it('CALX271 : sans capacités au stock, le bouton est inactif et le motif est lisible', async () => {
    const donnees = donneesSimulees()
    const vide = exempleContrat('calepinage', 'calepinage_simulation', 'exemple_vide')
      .batterie.capacites_candidates
    donnees.batterie = { ...donnees.batterie, capacites_candidates: vide }
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donnees })
    rendre()

    const bouton = await screen.findByTestId('calx271-comparer')
    expect(bouton).toBeDisabled()
    expect(screen.getByTestId('calx271-motif')).toHaveTextContent(vide.motif_absence)
    fireEvent.click(bouton)
    expect(screen.queryByTestId('calx271-liste')).toBeNull()
  })

  it('erreur réseau : message français, aucune valeur inventée', async () => {
    calepinageApi.calepinages.resultat.mockRejectedValue(new Error('boom'))
    rendre()

    expect(await screen.findByTestId('calx14-erreur')).toHaveTextContent(
      'Batterie indisponible.',
    )
  })
})

/* ACAL167 — la déclaration de la batterie et du mode hors réseau. Les réponses viennent de
   l'exemple COMMITTÉ `calepinage_entree_electrique.json` (jamais d'un objet tapé à la main). */
describe('PanneauBatterie — déclarer la batterie (ACAL167)', () => {
  const VIDE = exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple_vide')
  const poste = () => calepinageApi.calepinages.enregistrerEntreeElectrique.mock.calls[0][1]
  const champ = (cle) => document.getElementById(`acal167-${cle}`)

  beforeEach(() => {
    calepinageApi.calepinages.entreeElectrique
      .mockResolvedValue({ data: { entree: VIDE.entree } })
    servir('exemple')
  })

  it('saisir une stratégie poste {batterie:{strategie, packs}} et relit la valeur serveur', async () => {
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.entreeElectrique
      .mockResolvedValueOnce({ data: { entree: VIDE.entree } })
      .mockResolvedValueOnce({ data: { entree: { ...VIDE.entree, batterie: { strategie: 'autoconso', packs: 2 } } } })
    rendre()

    await screen.findByTestId('acal167-declaration')
    fireEvent.change(champ('strategie'), { target: { value: 'autoconso' } })
    fireEvent.change(champ('packs'), { target: { value: '2' } })
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))

    await screen.findByTestId('acal167-message')
    expect(poste()).toEqual({ batterie: { strategie: 'autoconso', packs: 2 } })
    // La valeur relue du serveur est celle affichée.
    expect(champ('strategie')).toHaveValue('autoconso')
    expect(champ('packs')).toHaveValue(2)
    expect(calepinageApi.calepinages.entreeElectrique).toHaveBeenCalledTimes(2)
  })

  it('lot 69 — la batterie changée dans un autre onglet n’est pas remplacée en silence', async () => {
    const { etat, ecrireAilleurs } = serveurEntree(calepinageApi.calepinages, VIDE, VIDE.entree)
    rendre()
    await screen.findByTestId('acal167-declaration')
    ecrireAilleurs({ batterie: { strategie: 'secours', packs: 4 } })
    fireEvent.change(champ('strategie'), { target: { value: 'autoconso' } })
    fireEvent.change(champ('packs'), { target: { value: '2' } })
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))
    expect(await screen.findByTestId('acal153-conflit')).toBeInTheDocument()
    expect(etat.entree.batterie).toEqual({ strategie: 'secours', packs: 4 })
  })

  it('paramètre de stratégie manquant refusé sous son champ', async () => {
    const message = '« seuil_effacement_kw » : saisissez un nombre positif ou nul.'
    const enMots = 'Seuil d’effacement : saisissez un nombre positif ou nul.' // D-ACAL-228 : jamais la clé technique
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue({
      response: { status: 400, data: { 'batterie.seuil_effacement_kw': message } },
    })
    rendre()

    await screen.findByTestId('acal167-declaration')
    fireEvent.change(champ('strategie'), { target: { value: 'peak_shaving' } })
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))

    expect(await screen.findByTestId('acal167-erreur-seuil_effacement_kw')).toHaveTextContent(enMots)
  })

  it('hors réseau poste jours_autonomie', async () => {
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    rendre()

    await screen.findByTestId('acal167-declaration')
    fireEvent.click(champ('actif'))
    fireEvent.change(champ('jours'), { target: { value: '2' } })
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))

    await screen.findByTestId('acal167-message')
    expect(poste()).toEqual({ hors_reseau: { actif: true, jours_autonomie: 2 } })
  })

  it('une déclaration jamais touchée et absente du stock n’envoie rien d’inventé', async () => {
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    rendre()

    await screen.findByTestId('acal167-declaration')
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))

    await screen.findByTestId('acal167-message')
    expect(poste()).toEqual({})
  })

  it('ACAL125 — suit queued → running → done (statuts réels) puis relit le résultat, sans refus', async () => {
    const accuse = exempleContrat('calepinage', 'calepinage_simulation', 'exemple_accepte')
    servir('exemple')
    calepinageApi.calepinages.simuler.mockResolvedValue({ data: accuse })
    calepinageApi.moteur.resultat
      .mockResolvedValueOnce({ data: { ...accuse, statut: 'queued' } })
      .mockResolvedValueOnce({ data: { ...accuse, statut: 'running' } })
      .mockResolvedValue({ data: { ...accuse, statut: 'done', progress_pct: 100 } })
    render(<MemoryRouter><PanneauBatterie calepinageId={1} intervalleMs={5} /></MemoryRouter>)

    await screen.findByTestId('calx14-panneau')
    fireEvent.click(screen.getByTestId('calx48-lancer-bouton'))

    await waitFor(() => expect(calepinageApi.moteur.resultat).toHaveBeenCalledTimes(3))
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(2))
    expect(screen.queryByTestId('calx48-refus')).toBeNull()
    // Résultat frais : « Recalculer » demande sans forcer (R27-4 : le serveur juge s'il y a à refaire).
    expect(calepinageApi.calepinages.simuler).toHaveBeenCalledWith(1)
  })

  it('« Enregistrer et relancer » enchaîne la relance de la simulation (forcer: true)', async () => {
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.simuler.mockResolvedValue({ data: {} })
    rendre()

    await screen.findByTestId('acal167-declaration')
    fireEvent.change(champ('strategie'), { target: { value: 'autoconso' } })
    fireEvent.click(screen.getByTestId('acal167-enregistrer-relancer'))

    await vi.waitFor(() => expect(calepinageApi.calepinages.simuler).toHaveBeenCalledWith(1, { forcer: true }))
    expect(poste()).toEqual({ batterie: { strategie: 'autoconso' } })
  })

  describe('ACAL788 — appareils à tenir pendant une coupure', () => {
    const SECOURS = exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple_secours').batterie
    const saisir = (rang, cle, valeur) => fireEvent.change(
      document.getElementById(`acal788-${rang}-${cle}`), { target: { value: String(valeur) } })

    it('deux appareils et 4 h postent le corps attendu puis affichent la réserve servie', async () => {
      calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
      const energie = SECOURS.appareils.reduce(
        (somme, a) => somme + a.puissance_continue_kw * a.quantite, 0) * SECOURS.duree_secours_h
      const donnees = donneesSimulees()
      donnees.batterie.total.reserve_secours = {
        energie_kwh: energie, duree_h: SECOURS.duree_secours_h, detail: SECOURS.appareils,
      }
      calepinageApi.calepinages.resultat.mockResolvedValue({ data: donnees })
      // La relecture après l'enregistrement rend l'entrée telle que le serveur la garde.
      calepinageApi.calepinages.entreeElectrique
        .mockResolvedValueOnce({ data: { entree: VIDE.entree } })
        .mockResolvedValueOnce({ data: { entree: { ...VIDE.entree, batterie: SECOURS } } })
      rendre()

      await screen.findByTestId('acal167-declaration')
      expect(screen.queryByTestId('acal788-secours')).toBeNull()
      fireEvent.change(champ('strategie'), { target: { value: 'backup' } })
      fireEvent.click(screen.getByTestId('acal788-ajouter'))
      fireEvent.click(screen.getByTestId('acal788-ajouter'))
      SECOURS.appareils.forEach((a, rang) => {
        saisir(rang, 'nom', a.nom)
        saisir(rang, 'puissance_continue_kw', a.puissance_continue_kw)
        saisir(rang, 'puissance_pointe_kw', a.puissance_pointe_kw)
        saisir(rang, 'quantite', a.quantite)
      })
      fireEvent.change(document.getElementById('acal788-duree'), { target: { value: String(SECOURS.duree_secours_h) } })
      fireEvent.click(screen.getByTestId('acal167-enregistrer'))

      await screen.findByTestId('acal167-message')
      expect(poste()).toEqual({
        batterie: {
          strategie: 'backup',
          appareils: SECOURS.appareils,
          duree_secours_h: SECOURS.duree_secours_h,
          reserve_backup_kwh: null,
        },
      })
      expect(typeof poste().batterie.duree_secours_h).toBe('number')
      expect(champ('reserve_backup_kwh')).toBeDisabled()
      expect(screen.getByTestId('acal788-reserve')).toHaveTextContent(
        `Réserve déduite : ${formatNumber(energie)} kWh pour 2 appareils pendant ${SECOURS.duree_secours_h} h`)
    })

    it('la réserve affichée est celle SERVIE par le serveur, jamais recalculée à l’écran', async () => {
      const calcule = SECOURS.appareils.reduce(
        (somme, a) => somme + a.puissance_continue_kw * a.quantite, 0) * SECOURS.duree_secours_h
      const servie = calcule + 1.42
      const donnees = donneesSimulees()
      donnees.batterie.total.reserve_secours = {
        energie_kwh: servie, duree_h: SECOURS.duree_secours_h, detail: SECOURS.appareils,
      }
      calepinageApi.calepinages.resultat.mockResolvedValue({ data: donnees })
      calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: { entree: { ...VIDE.entree, batterie: SECOURS } } })
      rendre()
      const reserve = await screen.findByTestId('acal788-reserve')
      expect(reserve).toHaveTextContent(`Réserve déduite : ${formatNumber(servie)} kWh`)
      expect(formatNumber(servie)).not.toBe(formatNumber(calcule))
      expect(reserve).not.toHaveTextContent(`${formatNumber(calcule)} kWh`)
    })

    it('un seul appareil : « 1 appareil » au singulier', async () => {
      const un = { ...SECOURS, appareils: SECOURS.appareils.slice(0, 1) }
      const donnees = donneesSimulees()
      donnees.batterie.total.reserve_secours = {
        energie_kwh: 3, duree_h: un.duree_secours_h, detail: un.appareils,
      }
      calepinageApi.calepinages.resultat.mockResolvedValue({ data: donnees })
      calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: { entree: { ...VIDE.entree, batterie: un } } })
      rendre()
      const reserve = await screen.findByTestId('acal788-reserve')
      expect(reserve).toHaveTextContent(/pour 1 appareil pendant/)
      expect(reserve).not.toHaveTextContent('1 appareils')
    })

    it('un refus du serveur se lit sous la durée', async () => {
      const motif = 'La durée de coupure à tenir est à saisir, en heures.'
      calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue({
        response: { status: 400, data: { 'batterie.duree_secours_h': motif } },
      })
      rendre()

      await screen.findByTestId('acal167-declaration')
      fireEvent.change(champ('strategie'), { target: { value: 'backup' } })
      fireEvent.click(screen.getByTestId('acal167-enregistrer'))

      expect(await screen.findByTestId('acal788-duree-erreur')).toHaveTextContent(motif)
    })

    it('rien n’est prérempli : durée vide, appareil ajouté vide, aucune valeur postée', async () => {
      calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
      rendre()

      await screen.findByTestId('acal167-declaration')
      fireEvent.change(champ('strategie'), { target: { value: 'backup' } })
      expect(document.getElementById('acal788-duree')).toHaveValue(null)
      fireEvent.click(screen.getByTestId('acal788-ajouter'))
      for (const cle of ['nom', 'puissance_continue_kw', 'puissance_pointe_kw', 'quantite']) {
        const zone = document.getElementById(`acal788-0-${cle}`)
        expect(zone.value).toBe('')
      }
      fireEvent.click(screen.getByTestId('acal167-enregistrer'))

      await screen.findByTestId('acal167-message')
      // Aucune valeur inventée : l'appareil ajouté part avec quatre null, pas de durée.
      expect(poste()).toEqual({
        batterie: {
          strategie: 'backup',
          appareils: [{ nom: null, puissance_continue_kw: null, puissance_pointe_kw: null, quantite: null }],
          reserve_backup_kwh: null,
        },
      })
    })
  })

  describe('ACAL799 — les coupures : trois questions, énergie non fournie et heures tenues', () => {
    const COUPURES = exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple_secours').batterie.coupures
    const SERVI = exempleContrat('calepinage', 'calepinage_simulation', 'exemple_borne_haute').batterie.total.secours
    const rendreExpert = (expert = true) => render(
      <MemoryRouter initialEntries={[expert ? '/?mode=expert' : '/']}><PanneauBatterie calepinageId={1} /></MemoryRouter>,
    )
    const declaration = () => screen.findByTestId('acal167-declaration', {}, { timeout: 10_000 })
    const servirSecours = (secours) => {
      const donnees = donneesSimulees()
      donnees.batterie.total.secours = secours
      calepinageApi.calepinages.resultat.mockResolvedValue({ data: donnees })
    }

    it('trois réponses postent `batterie.coupures` ; énergie non fournie et heures tenues de l’exemple s’affichent', async () => {
      calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
      calepinageApi.calepinages.entreeElectrique
        .mockResolvedValueOnce({ data: { entree: VIDE.entree } })
        .mockResolvedValueOnce({ data: { entree: { ...VIDE.entree, batterie: { strategie: 'backup', coupures: COUPURES } } } })
      servirSecours(SERVI)
      rendreExpert()
      await declaration()
      fireEvent.change(champ('strategie'), { target: { value: 'backup' } })
      for (const cle of ['nombre_par_an', 'duree_h', 'heure_debut']) {
        const saisie = document.getElementById(`acal799-${cle}`)
        expect(saisie.value, `${cle} jamais prérempli`).toBe('')
        fireEvent.change(saisie, { target: { value: String(COUPURES[cle]) } })
      }
      fireEvent.click(screen.getByTestId('acal167-enregistrer'))
      await screen.findByTestId('acal167-message')
      expect(poste().batterie.coupures).toEqual(COUPURES)

      expect(screen.getByTestId('acal799-energie')).toHaveTextContent(
        `Énergie non fournie attendue : ${formatNumber(SERVI.coupures.energie_non_fournie_kwh)} kWh par an `
        + `(la pire coupure : ${formatNumber(SERVI.coupures.energie_non_fournie_par_coupure_pire_kwh)} kWh)`)
      const lignes = screen.getAllByTestId('acal799-appareil')
      expect(lignes).toHaveLength(SERVI.appareils.length)
      SERVI.appareils.forEach((a, i) => expect(lignes[i])
        .toHaveTextContent(`${a.nom} : tient ${formatNumber(a.heures_tenues)} h`))
    })

    it('`secours` nul : « non calculé » et le motif servi, jamais 0', async () => {
      const vide = exempleContrat('calepinage', 'calepinage_simulation').batterie.total.secours
      servirSecours(vide)
      rendreExpert()
      await declaration()
      fireEvent.change(champ('strategie'), { target: { value: 'backup' } })
      expect(screen.getByTestId('acal799-energie')).toHaveTextContent(`non calculé : ${vide.motif_coupures}`)
      expect(screen.getByTestId('acal799-appareils-motif')).toHaveTextContent(`non calculé : ${vide.motif_appareils}`)
      expect(screen.getByTestId('acal799-energie')).not.toHaveTextContent(/\b0 kWh/)
    })

    it('hors mode expert : la section Coupures n’existe pas', async () => {
      servirSecours(SERVI)
      rendreExpert(false)
      await declaration()
      fireEvent.change(champ('strategie'), { target: { value: 'backup' } })
      expect(screen.getByTestId('acal788-secours')).toBeTruthy()
      expect(screen.queryByTestId('acal799-coupures')).toBeNull()
    })
  })
})

/* ACAL447 — la semaine 8 à 14 de mars, lue dans le CSV horaire. Les états de
   charge viennent du contrat `calepinage_serie_horaire.json` (jamais tapés). */
describe('PanneauBatterie — le « ? » de chaque tuile (ACAL875)', () => {
  // Le registre RÉEL (`data/explications.json`, servi tel quel par ACAL871).
  const registre = JSON.parse(readFileSync(
    join(fichierContrat('calepinage', 'x'), '..', '..', 'data', 'explications.json'), 'utf8'))

  it('chaque tuile a son « ? » ; la capacité utile cite la profondeur servie', async () => {
    calepinageApi.calepinages.explications.mockResolvedValue({ data: registre })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donneesSimulees() })
    rendre()
    const panneau = await screen.findByTestId('calx14-panneau')
    const tuiles = ['calx14-batterie-total', 'calx14-batterie-energie',
      'calx14-hors-reseau-total', 'calx14-hors-reseau-banque'].map((t) => within(panneau).getByTestId(t))
    tuiles.forEach((bloc) => expect(chiffresSansGrandeur(bloc)).toEqual([]))
    const boutons = tuiles.flatMap((bloc) => within(bloc).getAllByRole('button', { name: 'Pourquoi ce chiffre ?' }))
    expect(boutons).toHaveLength(22)
    const connues = new Set(registre.entrees.map((e) => e.cle))
    boutons.forEach((b) => expect(connues.has(b.dataset.grandeur)).toBe(true))

    const banque = within(panneau).getByTestId('calx14-hors-reseau-banque')
    await userEvent.click(within(banque).getAllByRole('button', { name: 'Pourquoi ce chiffre ?' })[0])
    const dod = donneesSimulees().hors_reseau.banque.dod_pct
    expect(await screen.findByText(new RegExp(`profondeur de décharge publiée, ${formatNumber(dod)} %`)))
      .toBeInTheDocument()
  })

  it('ACAL875 C3 — le « ? » des jours d’autonomie dit la phrase avec la valeur servie', async () => {
    calepinageApi.calepinages.explications.mockResolvedValue({ data: registre })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donneesSimulees() })
    rendre()
    const panneau = await screen.findByTestId('calx14-panneau')
    const banque = within(panneau).getByTestId('calx14-hors-reseau-banque')
    const bouton = within(banque).getAllByRole('button', { name: 'Pourquoi ce chiffre ?' })
      .find((b) => b.dataset.grandeur === 'hors_reseau.jours_autonomie')
    expect(bouton).toBeTruthy()
    await userEvent.click(bouton)
    const jours = donneesSimulees().hors_reseau.banque.jours_autonomie
    expect(await screen.findByText(
      `Batterie pleine et sans aucun soleil, la banque tiendrait ${formatNumber(jours)} jours de consommation moyenne.`,
    )).toBeInTheDocument()
  })

  it('ACAL875 C5 — aucun « ? » de la Batterie ne calcule ni n’affiche un montant', async () => {
    calepinageApi.calepinages.explications.mockResolvedValue({ data: registre })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donneesSimulees() })
    rendre()
    const panneau = await screen.findByTestId('calx14-panneau')
    const boutons = within(panneau).getAllByRole('button', { name: 'Pourquoi ce chiffre ?' })
    expect(boutons.length).toBeGreaterThan(0)
    for (const b of boutons) {
      await userEvent.click(b)
      const bulle = await screen.findByRole('dialog')
      expect(bulle.textContent).not.toMatch(/MAD|DH\b|dirham|€|\$/i)
      await userEvent.keyboard('{Escape}')
    }
    // Le panneau lui-même n'affiche aucun montant (l'argent vient d'`apps/ventes`).
    expect(panneau.textContent).not.toMatch(/MAD|DH\b|dirham|€/i)
  })
})

describe('PanneauBatterie — semaine d’état de charge (ACAL447)', () => {
  const socs = () => exempleContrat('calepinage', 'calepinage_serie_horaire', 'exemple_tronquee').serie_horaire.points
    .map((p) => p.batterie_soc_pct).filter((v) => v !== null)
  const csv = (lignes) => ['annee;mois;jour;heure;batterie_soc_pct', ...lignes].join('\r\n')
  const fr = (v) => String(v).replace('.', ',')

  it('la semaine de mars se trace depuis batterie_soc_pct ; sans batterie, aucune requête de série', async () => {
    const [a, b] = socs()
    calepinageApi.calepinages.exportCsv.mockResolvedValue({
      data: csv([`2020;3;8;10;${fr(a)}`, '2020;3;8;11;', `2020;3;9;10;${fr(b)}`]),
    })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donneesSimulees() })
    rendre()

    const bloc = await screen.findByTestId('acal447-semaine')
    const titre = await within(bloc).findByTestId('acal447-titre')
    expect(calepinageApi.calepinages.exportCsv)
      .toHaveBeenCalledWith(1, 'horaire', 'annee,mois,jour,heure,batterie_soc_pct')
    expect(titre).toHaveTextContent('du 8 au 14 mars 2020 (année météo de la série, pas une moyenne)')
    // une heure sans valeur est un trou, jamais 0 (table équivalente du graphique)
    expect(bloc.textContent).not.toMatch(/\b0 %/)
    cleanup()

    // sans batterie dispatchée : le motif du panneau reste seul, aucune requête de série
    calepinageApi.calepinages.exportCsv.mockClear()
    const sansBatterie = donneesSimulees()
    sansBatterie.batterie = {
      groupes: [], total: null, avertissements: [], motif_absence: MOTIF_SANS_STRATEGIE,
    }
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: sansBatterie })
    rendre()
    await screen.findByTestId('calx14-batterie-motif')
    expect(screen.queryByTestId('acal447-semaine')).toBeNull()
    expect(calepinageApi.calepinages.exportCsv).not.toHaveBeenCalled()
  })

  it('ACAL447 — valeurs servies telles quelles, heure vide = trou (jamais 0), première année, mois au choix', async () => {
    const [a, b] = socs()
    calepinageApi.calepinages.exportCsv.mockResolvedValue({
      data: csv([
        `2021;3;8;10;${fr(b)}`, `2020;3;8;10;${fr(a)}`, '2020;3;8;11;', `2020;4;9;10;${fr(b)}`,
      ]),
    })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donneesSimulees() })
    rendre()

    const bloc = await screen.findByTestId('acal447-semaine')
    const titre = await within(bloc).findByTestId('acal447-titre')
    // première année de la série, pas la plus récente
    expect(titre).toHaveTextContent('du 8 au 14 mars 2020 (')
    const ligne = (rang) => Array.from(bloc.querySelectorAll('tr'))
      .find((tr) => tr.textContent.includes(rang))?.textContent
    // valeur servie, sans lissage ; heure sans valeur : « non calculé », jamais 0
    expect(ligne('8/3 10 h')).toContain(`${formatNumber(a)} %`)
    expect(ligne('8/3 11 h')).toContain('non calculé')
    expect(ligne('8/3 11 h')).not.toMatch(/\d %/)
    // heure absente de la série : même trou
    expect(ligne('8/3 12 h')).toContain('non calculé')

    // mois au choix : avril
    fireEvent.change(within(bloc).getByTestId('acal447-mois'), { target: { value: '4' } })
    expect(await within(bloc).findByTestId('acal447-titre')).toHaveTextContent('du 8 au 14 avril 2020 (')
    expect(ligne('9/4 10 h')).toContain(`${formatNumber(b)} %`)
  })

  it('ACAL447 — le titre de la semaine est AU-DESSUS de la courbe, lisible (≥ 12 px, texte normal)', async () => {
    const [a] = socs()
    calepinageApi.calepinages.exportCsv.mockResolvedValue({ data: csv([`2020;3;8;10;${fr(a)}`]) })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donneesSimulees() })
    rendre()

    const bloc = await screen.findByTestId('acal447-semaine')
    const titre = await within(bloc).findByTestId('acal447-titre')
    const courbe = bloc.querySelector('[role="img"]')
    expect(courbe).not.toBeNull()
    // le titre précède le graphique dans le DOM
    expect(titre.compareDocumentPosition(courbe) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // pas plus petit que 12 px, pas grisé
    expect(titre.className).not.toMatch(/text-\[(\d|1[01])px\]/)
    expect(titre.className).not.toContain('text-muted-foreground')
  })

  it('série agrégée au jour : le motif nomme la cause, aucune courbe', async () => {
    calepinageApi.calepinages.exportCsv.mockResolvedValue({ data: csv(['2020;3;8;;55,0']) })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donneesSimulees() })
    rendre()
    expect(await screen.findByTestId('acal447-motif'))
      .toHaveTextContent('courbe horaire indisponible : série agrégée au jour')
  })

  it('ACAL447 — série type (TMY) : le motif dit qu\u2019elle ne porte que le jour 15 de chaque mois', async () => {
    calepinageApi.calepinages.exportCsv.mockResolvedValue({
      data: csv(['2020;3;15;10;55,0', '2020;3;15;11;56,0']),
    })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donneesSimulees() })
    rendre()
    const motif = await screen.findByTestId('acal447-motif')
    expect(motif).toHaveTextContent('la série type (TMY) ne porte que le jour 15 de chaque mois')
    expect(motif).toHaveTextContent('mars')
  })

  it('ACAL447 — hors série type, le motif simple reste dit', async () => {
    calepinageApi.calepinages.exportCsv.mockResolvedValue({
      data: csv(['2020;3;8;10;', '2020;3;20;10;55,0']),
    })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donneesSimulees() })
    rendre()
    const motif = await screen.findByTestId('acal447-motif')
    expect(motif).toHaveTextContent('aucun état de charge servi pour mars')
    expect(motif.textContent).not.toContain('TMY')
  })

  it('série agrégée au jour de forme réelle (cellule « Pas de temps » servie) : la phrase attendue reste dite', async () => {
    const pas = 'Pas de temps;"jour — puissances = moyenne de la journée (énergie du jour = valeur × 24 h), énergies = sommes"'
    calepinageApi.calepinages.exportCsv.mockResolvedValue({ data: [pas, csv(['2020;3;8;;55,0'])].join('\r\n') })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donneesSimulees() })
    rendre()
    const motif = await screen.findByTestId('acal447-motif')
    expect(motif).toHaveTextContent('courbe horaire indisponible : série agrégée au jour')
    expect(motif).toHaveTextContent('puissances = moyenne de la journée')
  })
})

describe('PanneauBatterie — seuils de protection hors réseau (ACAL791)', () => {
  const VIDE = exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple_vide')
  const AVANCE = exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple_hors_reseau_avance').hors_reseau
  const poste = () => calepinageApi.calepinages.enregistrerEntreeElectrique.mock.calls[0][1]
  const rendreExpert = (expert = true) => render(
    <MemoryRouter initialEntries={[expert ? '/?mode=expert' : '/']}><PanneauBatterie calepinageId={1} /></MemoryRouter>,
  )

  beforeEach(() => {
    calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: { entree: VIDE.entree } })
    servir('exemple')
  })

  it('trois seuils saisis postent hors_reseau.seuils ; le refus du serveur se lit sous la veille', async () => {
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValueOnce({ data: {} })
    calepinageApi.calepinages.entreeElectrique
      .mockResolvedValueOnce({ data: { entree: VIDE.entree } })
      .mockResolvedValueOnce({ data: { entree: { ...VIDE.entree, hors_reseau: { actif: true, seuils: AVANCE.seuils } } } })
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    expect(screen.queryByTestId('acal791-seuils')).toBeNull()
    fireEvent.click(document.getElementById('acal167-actif'))
    for (const [cle, valeur] of Object.entries(AVANCE.seuils)) {
      fireEvent.change(document.getElementById(`acal791-${cle}`), { target: { value: String(valeur) } })
    }
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))

    await screen.findByTestId('acal167-message')
    expect(poste()).toEqual({ hors_reseau: { actif: true, seuils: AVANCE.seuils } })

    const motif = 'Le seuil de veille est sous le seuil d’arrêt.'
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValueOnce({
      response: { status: 400, data: { 'hors_reseau.seuils.veille_pct': motif } },
    })
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))
    expect(await screen.findByTestId('acal791-veille_pct-erreur')).toHaveTextContent(motif)
  })

  it('trois champs vides sans seuil enregistré ne postent aucun seuil', async () => {
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    fireEvent.click(document.getElementById('acal167-actif'))
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))

    await screen.findByTestId('acal167-message')
    expect(poste()).toEqual({ hors_reseau: { actif: true } })
  })

  it('hors mode expert, ou site raccordé, les champs n’existent pas', async () => {
    rendreExpert(false)
    await screen.findByTestId('acal167-declaration')
    fireEvent.click(document.getElementById('acal167-actif'))
    expect(screen.queryByTestId('acal791-seuils')).toBeNull()
    cleanup()
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    expect(screen.queryByTestId('acal791-seuils')).toBeNull()
  })
})

describe('PanneauBatterie — groupe d’appoint hors réseau (ACAL803)', () => {
  const VIDE = exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple_vide')
  const GROUPE = exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple_hors_reseau_avance').hors_reseau.groupe
  const SERVI = exempleContrat('calepinage', 'calepinage_simulation').hors_reseau
  const poste = () => calepinageApi.calepinages.enregistrerEntreeElectrique.mock.calls[0][1]
  const declaration = () => screen.findByTestId('acal167-declaration', {}, { timeout: 10_000 })
  const rendreExpert = (expert = true) => render(
    <MemoryRouter initialEntries={[expert ? '/?mode=expert' : '/']}><PanneauBatterie calepinageId={1} /></MemoryRouter>,
  )
  // Même patron que les blocs plus haut : la charge part de donneesSimulees()
  // (contrat calepinage_resultat, qui sert bien `hors_reseau`).
  const servirHorsReseau = (horsReseau) => {
    const donnees = donneesSimulees()
    donnees.hors_reseau = horsReseau
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donnees })
  }

  beforeEach(() => {
    calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: { entree: VIDE.entree } })
  })

  it('le groupe saisi poste `hors_reseau.groupe` ; heures de marche et banque du mois chargé de l’exemple s’affichent', async () => {
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValueOnce({ data: {} })
    calepinageApi.calepinages.entreeElectrique
      .mockResolvedValueOnce({ data: { entree: VIDE.entree } })
      .mockResolvedValueOnce({ data: { entree: { ...VIDE.entree, hors_reseau: { actif: true, groupe: GROUPE } } } })
    servirHorsReseau(SERVI)
    rendreExpert()
    await declaration()
    fireEvent.click(document.getElementById('acal167-actif'))
    expect(document.getElementById('acal803-puissance_kw')).toBeNull()
    fireEvent.click(document.getElementById('acal803-actif'))
    for (const cle of ['puissance_kw', 'soc_demarrage_pct', 'soc_arret_pct', 'heures_max_par_jour']) {
      const saisie = document.getElementById(`acal803-${cle}`)
      expect(saisie.value, `${cle} jamais prérempli`).toBe('')
      fireEvent.change(saisie, { target: { value: String(GROUPE[cle]) } })
    }
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))
    await screen.findByTestId('acal167-message')
    expect(poste()).toEqual({ hors_reseau: { actif: true, groupe: GROUPE } })

    const g = SERVI.groupe
    expect(screen.getByTestId('acal803-groupe')).toHaveTextContent(
      `Le groupe a tourné ${formatNumber(g.heures_de_marche)} h dans l’année (${formatNumber(g.energie_fournie_kwh, { decimals: 0 })} kWh fournis)`)
    expect(screen.getAllByTestId('acal803-groupe-mois')).toHaveLength(g.par_mois.length)
    const b = SERVI.banque_mois_charge
    expect(screen.getByTestId('acal803-banque-mois')).toHaveTextContent(
      `Pour le mois le plus chargé (Décembre) : banque de ${formatNumber(b.capacite_utile_kwh, { decimals: 0 })} kWh utiles, `
      + `défaillance ${formatNumber(b.defaillance_kwh, { decimals: 0 })} kWh`)

    const motif = 'Le groupe démarre batterie basse.'
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValueOnce({
      response: { status: 400, data: { 'hors_reseau.groupe.soc_demarrage_pct': motif } },
    })
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))
    expect(await screen.findByTestId('acal803-soc_demarrage_pct-erreur')).toHaveTextContent(motif)
  })

  it('ACAL1932 — seuils veille 30 % / démarrage 20 % : « 0 h » s’accompagne de la cause servie ; un groupe qui a tourné n’en porte pas', async () => {
    const cause = 'le groupe ne démarre jamais : seuil de démarrage sous la veille '
      + '(démarrage à 20 %, veille à 30 %) — la batterie cesse de se décharger à la veille, '
      + 'son état de charge n’atteint donc jamais le démarrage'
    servirHorsReseau({
      ...SERVI,
      groupe: { ...SERVI.groupe, heures_de_marche: 0, energie_fournie_kwh: 0, par_mois: [], cause_inactif: cause },
    })
    rendreExpert()
    await declaration()
    const lecture = await screen.findByTestId('acal803-groupe')
    expect(lecture).toHaveTextContent(/Le groupe a tourné 0 h dans l’année/)
    expect(lecture).toHaveTextContent('le groupe ne démarre jamais : seuil de démarrage sous la veille')
    expect(lecture).toHaveTextContent('démarrage à 20 %, veille à 30 %')
  })

  it('ACAL1932 — le groupe de l’exemple (90 h de marche, cause nulle) ne porte aucune phrase de cause', async () => {
    expect(SERVI.groupe.cause_inactif).toBeNull()
    servirHorsReseau(SERVI)
    rendreExpert()
    await declaration()
    const lecture = await screen.findByTestId('acal803-groupe')
    expect(lecture).not.toHaveTextContent('ne démarre jamais')
  })

  it('case décochée et rien au stock : aucun groupe posté ; sans groupe servi, rien de nouveau', async () => {
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    servirHorsReseau({ ...SERVI, groupe: null, banque_mois_charge: null, motif_banque_mois_charge: 'Mois non calculé.' })
    rendreExpert()
    await declaration()
    fireEvent.click(document.getElementById('acal167-actif'))
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))
    await screen.findByTestId('acal167-message')
    expect(poste()).toEqual({ hors_reseau: { actif: true } })
    expect(screen.queryByTestId('acal803-groupe')).toBeNull()
    expect(screen.getByTestId('acal803-banque-mois')).toHaveTextContent('non calculé : Mois non calculé.')
  })

  it('ACAL970 — la case hors réseau est un `Checkbox` de l’ERP, les listes portent `bg-card`', async () => {
    servirHorsReseau(SERVI)
    rendreExpert(false)
    await declaration()
    const caseHorsReseau = document.getElementById('acal167-actif')
    expect(caseHorsReseau.tagName).toBe('BUTTON')
    expect(caseHorsReseau).toHaveAttribute('role', 'checkbox')
    fireEvent.click(screen.getByText('Le site est hors réseau'))
    expect(caseHorsReseau).toHaveAttribute('data-state', 'checked')
    for (const cle of ['strategie', 'couplage']) {
      const liste = document.getElementById(`acal167-${cle}`)
      expect(liste).toHaveClass('bg-card', 'border-input', 'text-foreground', 'h-[var(--control-h)]')
      expect(liste).not.toHaveClass('bg-black/30')
    }
  })

  it('hors mode expert, l’interrupteur du groupe n’existe pas', async () => {
    servirHorsReseau(SERVI)
    rendreExpert(false)
    await declaration()
    fireEvent.click(document.getElementById('acal167-actif'))
    expect(document.getElementById('acal803-actif')).toBeNull()
  })
})

describe('PanneauBatterie — réglages propres à la stratégie (ACAL792)', () => {
  const VIDE = exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple_vide')
  const poste = () => calepinageApi.calepinages.enregistrerEntreeElectrique.mock.calls[0][1]
  const regler = (id, valeur) => fireEvent.change(document.getElementById(id), { target: { value: String(valeur) } })
  const rendreExpert = (expert = true) => render(
    <MemoryRouter initialEntries={[expert ? '/?mode=expert' : '/']}><PanneauBatterie calepinageId={1} /></MemoryRouter>,
  )

  beforeEach(() => {
    calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: { entree: VIDE.entree } })
    servir('exemple')
  })

  it('« charger de 10 h à 14 h jusqu’à 80 % » poste les fenêtres et met les listes d’heures à null', async () => {
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'decalage' } })
    fireEvent.click(screen.getByTestId('acal792-ajouter-charge'))
    fireEvent.click(screen.getByTestId('acal792-ajouter-decharge'))
    regler('acal792-charge-0-debut', 10)
    regler('acal792-charge-0-fin', 14)
    regler('acal792-charge-0-soc', 80)
    regler('acal792-decharge-0-debut', 18)
    regler('acal792-decharge-0-fin', 22)
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))

    await screen.findByTestId('acal167-message')
    expect(poste()).toEqual({
      batterie: {
        strategie: 'decalage',
        fenetres: {
          charge: [{ heures: [10, 11, 12, 13], soc_cible_pct: 80 }],
          decharge: [{ heures: [18, 19, 20, 21], soc_cible_pct: null }],
        },
        heures_charge: null,
        heures_decharge: null,
      },
    })
  })

  it('« Ajouter une fenêtre » se désactive à 3 ; un recouvrement refusé se lit sous la fenêtre fautive', async () => {
    const motif = 'La fenêtre « fenetres.decharge[0] » recouvre une fenêtre de charge.'
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue({
      response: { status: 400, data: { 'batterie.fenetres.decharge[0]': motif } },
    })
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'decalage' } })
    for (let i = 0; i < 3; i += 1) fireEvent.click(screen.getByTestId('acal792-ajouter-charge'))
    expect(screen.getByTestId('acal792-ajouter-charge')).toBeDisabled()
    expect(screen.getByTestId('acal792-ajouter-decharge')).not.toBeDisabled()
    fireEvent.click(screen.getByTestId('acal792-ajouter-decharge'))
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))

    expect(await screen.findByTestId('acal792-decharge-0-erreur')).toHaveTextContent('La 1re fenêtre de décharge recouvre une fenêtre de charge.')
  })

  it('« Effacement de pointe » : part et plafond effaçables postés, vides = rien', async () => {
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.entreeElectrique
      .mockResolvedValueOnce({ data: { entree: VIDE.entree } })
      .mockResolvedValueOnce({ data: { entree: { ...VIDE.entree, batterie: { strategie: 'peak_shaving' } } } })
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'peak_shaving' } })
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))
    await screen.findByTestId('acal167-message')
    expect(poste()).toEqual({ batterie: { strategie: 'peak_shaving' } })

    calepinageApi.calepinages.enregistrerEntreeElectrique.mockClear()
    regler('acal792-part', 60)
    regler('acal792-plafond', 5)
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))
    await vi.waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique).toHaveBeenCalled())
    expect(poste()).toEqual({ batterie: { strategie: 'peak_shaving', part_effacable_pct: 60, plafond_effacable_kw: 5 } })
  })

  it('ACAL792 — « Effacement de pointe » : les deux libellés exacts se lisent sur les champs', async () => {
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'peak_shaving' } })
    expect(screen.getByLabelText('Part de la consommation qu’on accepte d’effacer (%)')).toBe(document.getElementById('acal792-part'))
    expect(screen.getByLabelText('Puissance effaçable maximale (kW)')).toBe(document.getElementById('acal792-plafond'))
  })

  it('ACAL792 — l’exemple du contrat « exemple_commande_avancee » se relit en fenêtres et se reposte à l’identique', async () => {
    const { batterie } = exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple_commande_avancee')
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.entreeElectrique
      .mockResolvedValue({ data: { entree: { ...VIDE.entree, batterie } } })
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    expect(document.getElementById('acal792-charge-0-debut')).toHaveValue(batterie.fenetres.charge[0].heures[0])
    expect(document.getElementById('acal792-charge-0-soc')).toHaveValue(batterie.fenetres.charge[0].soc_cible_pct)
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))

    await screen.findByTestId('acal167-message')
    expect(poste().batterie.strategie).toBe(batterie.strategie)
    expect(poste().batterie.fenetres).toEqual(batterie.fenetres)
  })

  it('hors mode expert, aucun de ces réglages n’existe', async () => {
    rendreExpert(false)
    await screen.findByTestId('acal167-declaration')
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'decalage' } })
    expect(screen.queryByTestId('acal792-fenetres')).toBeNull()
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'peak_shaving' } })
    expect(screen.queryByTestId('acal792-pointe')).toBeNull()
  })
})

describe('PanneauBatterie — détails du mode expert (ACAL789)', () => {
  const rendreExpert = (expert = true) => render(
    <MemoryRouter initialEntries={[expert ? '/?mode=expert' : '/']}><PanneauBatterie calepinageId={1} /></MemoryRouter>,
  )

  it('l’exemple du contrat : cycles lus, « non calculé » + motif servi pour le reste', async () => {
    const donnees = donneesSimulees()
    const { vieillissement } = donnees.batterie.total
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donnees })
    rendreExpert()

    const details = await screen.findByTestId('acal789-details')
    expect(within(details).getByTestId('acal789-cycles'))
      .toHaveTextContent(`Cycles par an : ${formatNumber(vieillissement.cycles_annuels)} (en moyenne`)
    expect(within(details).getByTestId('acal789-capacite'))
      .toHaveTextContent(`non calculé : ${vieillissement.motif_absence}`)
    // Jamais 0 pour une valeur absente : la pointe est nulle hors « peak_shaving ».
    expect(within(details).getByTestId('acal789-pointe')).toHaveTextContent('Pointe : non calculé')
    expect(within(details).getByTestId('acal789-pointe')).not.toHaveTextContent(/0 kW/)
    expect(within(details).getByTestId('acal789-depassements')).toHaveTextContent('Dépassements restants : non calculé')
  })

  it('les valeurs servies se lisent : capacité par année, pointe avant/après, dépassements', async () => {
    const donnees = donneesSimulees()
    Object.assign(donnees.batterie.total, {
      pointe_avant_kw: 9.5, pointe_apres_kw: 6.5, nombre_depassements_residuels: 12,
    })
    donnees.batterie.total.vieillissement.annees = [
      { annee: 1, cycles_cumules: 240, capacite_batterie_pct: 100, au_dela_fiche: false },
      { annee: 2, cycles_cumules: 480, capacite_batterie_pct: null, au_dela_fiche: true },
    ]
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donnees })
    rendreExpert()

    const details = await screen.findByTestId('acal789-details')
    expect(within(details).getByTestId('acal789-capacite'))
      .toHaveTextContent(`année 1 ${formatNumber(100, { decimals: 1 })} %, année 2 —`)
    expect(within(details).getByTestId('acal789-pointe')).toHaveTextContent(
      `${formatNumber(9.5, { decimals: 1 })} kW avant, ${formatNumber(6.5, { decimals: 1 })} kW après`)
    expect(within(details).getByTestId('acal789-depassements')).toHaveTextContent('12 heures par an')
  })

  it('hors mode expert le bloc n’existe pas', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donneesSimulees() })
    rendreExpert(false)

    await screen.findByTestId('calx14-batterie')
    expect(screen.queryByTestId('acal789-details')).toBeNull()
  })
})

describe('PanneauBatterie — garde-fou, faits de la série et verdict (ACAL795)', () => {
  const rendreExpert = (expert = true) => render(
    <MemoryRouter initialEntries={[expert ? '/?mode=expert' : '/']}><PanneauBatterie calepinageId={1} /></MemoryRouter>,
  )
  const pct = (v) => `${formatNumber(v * 100, { decimals: 0 })} %`
  const n = (v) => formatNumber(v, { decimals: 0 })

  it('les trois faits, le garde-fou et le mot se lisent ; sans verdict le motif remplace le mot', async () => {
    // Même patron que servirHorsReseau : contrat calepinage_resultat, qui sert `batterie`.
    const haute = donneesSimulees()
    haute.batterie = exempleContrat('calepinage', 'calepinage_simulation', 'exemple_borne_haute').batterie
    const f = haute.batterie.total.faits_serie
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: haute })
    const premier = rendreExpert()
    const bloc = await screen.findByTestId('acal795-faits')
    expect(within(bloc).getByTestId('acal795-garde-fou')).toHaveTextContent(
      `Votre production est déjà consommée à ${pct(f.taux_autoconsommation_sans_batterie)} sans batterie`)
    expect(within(bloc).getByTestId('acal795-pleine'))
      .toHaveTextContent(`La batterie atteint 100 % ${n(f.jours_pleine)} jours sur ${n(f.jours_total)}`)
    expect(within(bloc).getByTestId('acal795-vide'))
      .toHaveTextContent(`Elle est vide avant l’aube ${n(f.nuits_au_plancher)} nuits sur ${n(f.jours_total)}`)
    expect(within(bloc).getByTestId('acal795-surplus'))
      .toHaveTextContent(`${pct(f.part_surplus_injecte)} du surplus part encore sur le réseau`)
    expect(within(bloc).getByTestId('acal795-mot')).toHaveTextContent('Adaptée à votre consommation')
    expect(within(bloc).queryByTestId('acal795-sans-verdict')).toBeNull()
    premier.unmount()

    const sansVerdict = donneesSimulees()
    expect(sansVerdict.batterie.total.verdict).toBeNull()
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: sansVerdict })
    rendreExpert()
    const bloc2 = await screen.findByTestId('acal795-faits')
    expect(within(bloc2).queryByTestId('acal795-mot')).toBeNull()
    expect(within(bloc2).getByTestId('acal795-sans-verdict'))
      .toHaveTextContent(`Pas de verdict : ${sansVerdict.batterie.total.motif_verdict}`)
    expect(within(bloc2).getByTestId('acal795-pleine')).toHaveTextContent(n(f.jours_pleine))
  })

  it('un fait absent se lit « non calculé », jamais 0', async () => {
    const donnees = donneesSimulees()
    donnees.batterie.total.faits_serie = { ...donnees.batterie.total.faits_serie, part_surplus_injecte: null }
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donnees })
    rendreExpert()
    expect(await screen.findByTestId('acal795-surplus')).toHaveTextContent('non calculé')
  })

  it('hors mode expert : rien', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donneesSimulees() })
    rendreExpert(false)
    await screen.findByTestId('calx14-batterie')
    expect(screen.queryByTestId('acal795-faits')).toBeNull()
  })
})

/* ACAL1644 — champs touchables (≥ 44 px, un par ligne) et refus nommés en mots, par le vrai formulaire. */
describe('PanneauBatterie — champs lisibles et refus en mots (ACAL1644)', () => {
  const VIDE = exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple_vide')
  const regler = (id, valeur) => fireEvent.change(document.getElementById(id), { target: { value: String(valeur) } })
  const champReserve = () => document.getElementById('acal167-reserve_backup_kwh')
  const rendreExpert = () => render(
    <MemoryRouter initialEntries={['/?mode=expert']}><PanneauBatterie calepinageId={1} /></MemoryRouter>,
  )

  beforeEach(() => {
    calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: { entree: VIDE.entree } })
    servir('exemple')
  })

  it('un refus sur −1 se lit sous le champ, en mots, sans chemin technique', async () => {
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue({
      response: {
        status: 400,
        data: { 'batterie.appareils[0].puissance_continue_kw': 'Batterie.appareils[0].puissance continue kw : L’appareil n° 1 : est à saisir' },
      },
    })
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'backup' } })
    fireEvent.click(screen.getByTestId('acal788-ajouter'))
    regler('acal788-0-puissance_continue_kw', -1)
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))

    expect(await screen.findByTestId('acal788-0-puissance_continue_kw-erreur'))
      .toHaveTextContent('Puissance en marche de l’appareil n° 1 : saisissez un nombre positif')
    expect(document.body.textContent).not.toMatch(/Batterie\.appareils|puissance continue kw/)
  })

  it('ACAL1644 — une 2e fenêtre de charge dont la fin précède le début est refusée en mots sous « À », sans appel du serveur', async () => {
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'decalage' } })
    fireEvent.click(screen.getByTestId('acal792-ajouter-charge'))
    fireEvent.click(screen.getByTestId('acal792-ajouter-charge'))
    regler('acal792-charge-0-debut', 10)
    regler('acal792-charge-0-fin', 14)
    regler('acal792-charge-1-debut', 14)
    regler('acal792-charge-1-fin', 10)
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))

    const refus = await screen.findByTestId('acal792-charge-1-fin-erreur')
    expect(refus).toHaveTextContent('La 2e fenêtre de charge : l’heure de fin doit suivre l’heure de début.')
    expect(screen.queryByTestId('acal792-charge-0-fin-erreur')).toBeNull()
    expect(calepinageApi.calepinages.enregistrerEntreeElectrique).not.toHaveBeenCalled()
    expect(document.body.textContent).not.toMatch(/fenetres\.|charge\[1\]/)
  })

  it('une fenêtre refusée est nommée « La 2e fenêtre de charge », sans chemin technique', async () => {
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue({
      response: { status: 400, data: { 'batterie.fenetres.charge[1]': 'Batterie.fenetres.charge[1] : recouvre une fenêtre de décharge.' } },
    })
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'decalage' } })
    fireEvent.click(screen.getByTestId('acal792-ajouter-charge'))
    fireEvent.click(screen.getByTestId('acal792-ajouter-charge'))
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))

    expect(await screen.findByTestId('acal792-charge-1-erreur'))
      .toHaveTextContent('La 2e fenêtre de charge : recouvre une fenêtre de décharge.')
    expect(document.body.textContent).not.toMatch(/Batterie\.fenetres/)
  })

  it('ACAL2062 — heures de charge « 8, 31 » : la raison servie est dite en mots, jamais la phrase générale', async () => {
    // Message recopié de `services/validation_batterie.py` (refus de `batterie.heures_charge`).
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue({ response: { status: 400, data: {
      'batterie.heures_charge': '« heures_charge » doit être une liste d\'heures entières comprises entre 0 et 23.' } } })
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    regler('acal167-heures_charge', '8, 31')
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))

    const refus = await screen.findByTestId('acal167-erreur-heures_charge')
    expect(refus).toHaveTextContent('Heures de charge : les heures de charge vont de 0 à 23, séparées par des virgules.')
    expect(refus.textContent).not.toMatch(/refusé par le serveur|heures_charge/)
  })

  it('ACAL1644 — refus de la forme réelle du serveur (chemin dans la phrase) : la 2e fenêtre de décharge est nommée en mots', async () => {
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue({
      response: { status: 400, data: { 'batterie.fenetres.decharge[1]': 'La fenêtre « fenetres.decharge[1] » recouvre une fenêtre de décharge précédente.' } },
    })
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'decalage' } })
    fireEvent.click(screen.getByTestId('acal792-ajouter-decharge'))
    fireEvent.click(screen.getByTestId('acal792-ajouter-decharge'))
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))
    const refus = await screen.findByTestId('acal792-decharge-1-erreur')
    expect(refus.textContent).toBe('La 2e fenêtre de décharge recouvre une fenêtre de décharge précédente.')
    expect(refus.textContent.split('fenêtre de décharge').length - 1, 'le libellé n’apparaît qu’une fois, puis la phrase du serveur').toBe(2)
    expect(document.body.textContent).not.toMatch(/fenetres\.|decharge\[1\]/)
  })

  it('ACAL1644 — décalage sans fenêtre de décharge : le bandeau nomme « Fenêtres de décharge », la phrase du serveur est lue sous le champ, chaque fenêtre a son titre', async () => {
    const phrase = 'Ajoutez au moins une fenêtre de décharge (les heures où la batterie rend son énergie).'
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue({
      response: { status: 400, data: { 'batterie.fenetres.decharge': phrase } },
    })
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'decalage' } })
    fireEvent.click(screen.getByTestId('acal792-ajouter-charge'))
    fireEvent.click(screen.getByTestId('acal792-ajouter-charge'))
    expect(screen.getAllByTestId('acal792-fenetre-titre').map((t) => t.textContent)).toEqual(['Fenêtre 1', 'Fenêtre 2'])
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))
    expect(await screen.findByTestId('acal167-bandeau')).toHaveTextContent('Fenêtres de décharge')
    expect(screen.getByTestId('acal167-bandeau').textContent).not.toMatch(/un champ est refusé/)
    expect(screen.getByText(new RegExp(phrase.replace(/[()]/g, '\\$&')))).toBeInTheDocument()
  })

  it('ACAL1644 — la case « groupe sur le site » a la même cible tactile de 44 px que « hors réseau » (même élément, même règle de la feuille)', async () => {
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    fireEvent.click(document.getElementById('acal167-actif'))
    const horsReseau = document.getElementById('acal167-actif')
    const groupe = document.getElementById('acal803-actif')
    expect(groupe.tagName).toBe(horsReseau.tagName)
    expect(groupe).toHaveAttribute('role', 'checkbox')
    expect(groupe.className).not.toContain('size-5')
    // la feuille réelle : tout <button> reçoit les 44 px au toucher, donc les deux cases aussi
    const css = readFileSync(join(import.meta.dirname, '../../../styles/deploy/01-base.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const regle = /@media \(pointer: coarse\)[\s\S]*?@layer base \{\s*([^{]*?)\{\s*min-height: 44px/.exec(css)
    expect(regle?.[1]).toMatch(/\bbutton\b/)
  })

  it('ACAL1644 — l’état de charge visé d’une fenêtre (chemin dans la phrase) est dit en mots sous la fenêtre', async () => {
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue({
      response: { status: 400, data: { 'batterie.fenetres.charge[0].soc_cible_pct': MESSAGES_SERVEUR.soc } },
    })
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'decalage' } })
    fireEvent.click(screen.getByTestId('acal792-ajouter-charge'))
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))
    const refus = await screen.findByTestId('acal792-charge-0-erreur')
    expect(refus.textContent).toBe(`La 1re fenêtre de charge : ${MESSAGES_SERVEUR.soc.replace(' de « fenetres.charge[0] »', '')}`)
    expect(refus.textContent.split('1re fenêtre de charge').length - 1, 'le libellé une seule fois').toBe(1)
    expect(document.body.textContent).not.toMatch(/fenetres|charge\[0\]|soc_cible_pct/)
  })

  it('ACAL1644 — les refus des coupures (« duree_h », « heure_debut ») disent la question de l’écran, sans clé technique', async () => {
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue({
      response: { status: 400, data: { 'batterie.coupures.duree_h': MESSAGES_SERVEUR.duree, 'batterie.coupures.heure_debut': MESSAGES_SERVEUR.heure } },
    })
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'backup' } })
    fireEvent.change(document.getElementById('acal799-nombre_par_an'), { target: { value: '2' } })
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))
    expect((await screen.findByTestId('acal799-duree_h-erreur')).textContent)
      .toBe('De combien d’heures ? Saisissez un entier supérieur ou égal à 1.')
    expect(screen.getByTestId('acal799-heure_debut-erreur').textContent)
      .toBe('Vers quelle heure commencent-elles ? Saisissez un entier de 0 à 23 (reçu : « 25 »).')
    expect(screen.getByTestId('acal167-bandeau').textContent).toMatch(/De combien d’heures, Vers quelle heure commencent-elles\./)
    expect(document.body.textContent).not.toMatch(/duree_h|heure_debut|None/)
    // le nom dit par le refus est celui de la <label> affichée
    for (const cle of ['nombre_par_an', 'duree_h', 'heure_debut']) {
      const affiche = document.querySelector(`label[for="acal799-${cle}"]`).textContent.replace(/\s*\(.*$/, '')
      expect(libelleDuChemin(`batterie.coupures.${cle}`), cle).toBe(affiche)
    }
  })

  // INVENTAIRE des refus de la déclaration batterie (`services/batterie_declaration.py` + `services/batterie.py`), messages recopiés mot pour mot.
  const MESSAGES_SERVEUR = {
    soc: 'L’état de charge visé de « fenetres.charge[0] » se compte en pourcentage de la capacité utile, entre 0 et 100 (reçu : 150).',
    duree: '« duree_h » : saisissez un entier supérieur ou égal à 1 (reçu : « None »).',
    heure: '« heure_debut » : saisissez un entier de 0 à 23 (reçu : « 25 »).',
  }
  it.each([
    ['soc_cible_pct d’une fenêtre de décharge', 'batterie.fenetres.decharge[2].soc_cible_pct',
      'L’état de charge visé de « fenetres.decharge[2] » se compte en pourcentage de la capacité utile, entre 0 et 100 (reçu : \'abc\').',
      'La 3e fenêtre de décharge : L’état de charge visé se compte en pourcentage de la capacité utile, entre 0 et 100 (reçu : \'abc\').'],
    ['coupures.duree_h vide', 'batterie.coupures.duree_h', '« duree_h » : saisissez un entier supérieur ou égal à 1 (reçu : « None »).',
      'De combien d’heures ? Saisissez un entier supérieur ou égal à 1.'],
    ['coupures.nombre_par_an à 0', 'batterie.coupures.nombre_par_an', '« nombre_par_an » : saisissez un entier supérieur ou égal à 1 (reçu : « 0 »).',
      'Combien de coupures par an ? Saisissez un entier supérieur ou égal à 1 (reçu : « 0 »).'],
    ['coupures.heure_debut hors plage', 'batterie.coupures.heure_debut', MESSAGES_SERVEUR.heure,
      'Vers quelle heure commencent-elles ? Saisissez un entier de 0 à 23 (reçu : « 25 »).'],
    ['coupures : pas un objet', 'batterie.coupures', '« coupures » doit être un objet {nombre_par_an, duree_h, heure_debut} ou null.',
      'Les coupures de réseau : trois réponses sont attendues, le nombre par an, la durée en heures et l’heure de début.'],
    ['réserve nue ET appareils', 'batterie.reserve_backup_kwh',
      'Une réserve de secours nue (« reserve_backup_kwh ») et des appareils secourus sont déclarés : la réserve se saisit d’une seule façon, jamais les deux.',
      'Réserve de secours : Une réserve de secours nue et des appareils secourus sont déclarés : la réserve se saisit d’une seule façon, jamais les deux.'],
    ['durée de coupure absente', 'batterie.duree_secours_h',
      'La durée de coupure à tenir est à saisir, en heures : sans elle, aucune réserve ne se déduit des appareils.',
      'La durée de coupure à tenir est à saisir, en heures : sans elle, aucune réserve ne se déduit des appareils.'],
    ['appareil nommé avec un décimal (pas une clé technique)', 'batterie.appareils[0].puissance_pointe_kw',
      '« Pompe 1.5 » : la puissance de pointe (1.5 kW) ne peut pas être inférieure à la puissance continue (2.5 kW).',
      '« Pompe 1.5 » : la puissance de pointe (1.5 kW) ne peut pas être inférieure à la puissance continue (2.5 kW).'],
    ['liste d’heures entre crochets (pas un chemin)', 'batterie.fenetres.charge[0]',
      'Cette fenêtre recouvre une fenêtre de charge précédente (heures [3]) : une heure ne suit qu’une seule consigne.',
      'Cette fenêtre recouvre une fenêtre de charge précédente (heures [3]) : une heure ne suit qu’une seule consigne.'],
    ['motif lisible d’un champ inconnu avec un décimal', 'batterie.zone_inconnue',
      'La valeur 1.5 est refusée : saisissez un nombre entier.', 'La valeur 1.5 est refusée : saisissez un nombre entier.'],
  ])('ACAL1644 — refus réel du serveur, %s', (_, cle, message, attendu) => {
    expect(refusEnMots({ [cle]: message }, {})[cle]).toBe(attendu)
  })

  it('ACAL1644 — un chemin inconnu de la table ne s’affiche jamais brut', () => {
    const mots = refusEnMots({ 'batterie.zone_inconnue[2].largeur_mm': 'batterie.zone_inconnue[2].largeur_mm est refusé' }, {})
    const texte = Object.values(mots).join(' ')
    expect(texte).not.toMatch(/zone_inconnue|largeur_mm|\[2\]/)
    expect(texte).toMatch(/saisie|champ/i)
  })

  it('ACAL1644 — chaque champ de la déclaration (stratégie, hors réseau, appareils, fenêtres) porte la hauteur tactile de 44 px', async () => {
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'decalage' } })
    fireEvent.click(screen.getByTestId('acal792-ajouter-charge'))
    const trop = [...document.querySelectorAll('[data-testid="acal167-declaration"] input:not([type="checkbox"]), [data-testid="acal167-declaration"] select')]
      .filter((el) => !/\bmin-h-11\b/.test(el.className)).map((el) => el.id)
    expect(trop).toEqual([])
  })

  it('ACAL1644 — « De », « À » et « Jusqu’à » montrent « 10 », « 14 », « 80 » entiers : un champ par ligne, aucune largeur fixe', async () => {
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'decalage' } })
    fireEvent.click(screen.getByTestId('acal792-ajouter-charge'))
    regler('acal792-charge-0-debut', 10)
    regler('acal792-charge-0-fin', 14)
    regler('acal792-charge-0-soc', 80)
    const champs = ['debut', 'fin', 'soc'].map((c) => document.getElementById(`acal792-charge-0-${c}`))
    expect(champs.map((c) => c.value)).toEqual(['10', '14', '80'])
    champs.forEach((c) => expect(c.className).not.toMatch(/(^|\s)(w|max-w)-(?!full)\S+/))
    const ligne = champs[0].closest('.grid')
    expect(ligne).toContainElement(champs[2])
    expect(ligne.className).toContain('grid-cols-1')
    expect(ligne.className).not.toMatch(/(sm|md|lg):grid-cols/)
  })

  it('ACAL1666 — stratégie changée : appareils, durée et fenêtres masqués ne sont plus postés, mais restent à l’écran', async () => {
    const SECOURS = exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple_secours').batterie
    const stocke = { ...VIDE.entree, batterie: { ...SECOURS, strategie: 'backup', fenetres: { charge: [{ heures: [10, 11], soc_cible_pct: 80 }], decharge: [] } } }
    calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: { entree: stocke } })
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    expect(document.getElementById('acal788-0-nom')).toHaveValue(SECOURS.appareils[0].nom)
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'peak_shaving' } })
    regler('acal167-seuil_effacement_kw', 1.2)
    expect(champReserve()).not.toBeDisabled()
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))
    await screen.findByTestId('acal167-message')
    const { batterie } = calepinageApi.calepinages.enregistrerEntreeElectrique.mock.calls[0][1]
    expect(batterie.strategie).toBe('peak_shaving')
    expect(batterie.seuil_effacement_kw).toBe(1.2)
    ;['appareils', 'duree_secours_h', 'coupures', 'fenetres'].forEach((cle) => expect(batterie[cle]).toBeNull())
    // Revenir à « Secours » retrouve les appareils, gardés à l'écran.
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'backup' } })
    expect(document.getElementById('acal788-0-nom')).toHaveValue(SECOURS.appareils[0].nom)
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))
    await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique).toHaveBeenCalledTimes(2))
    expect(calepinageApi.calepinages.enregistrerEntreeElectrique.mock.calls[1][1].batterie.appareils).toEqual(SECOURS.appareils)
  })

  it('ACAL1644 — le toast global est coupé (le refus se lit sous le champ) et le bandeau nomme le champ fautif', async () => {
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue({
      response: { status: 400, data: { 'batterie.appareils[0].puissance_continue_kw': 'Batterie.appareils[0].puissance continue kw : est à saisir' } },
    })
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'backup' } })
    fireEvent.click(screen.getByTestId('acal788-ajouter'))
    regler('acal788-0-puissance_continue_kw', -1)
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))
    expect(await screen.findByTestId('acal167-bandeau')).toHaveTextContent('Puissance en marche de l’appareil n° 1')
    // Aucune bulle globale, ni sur un refus ni sur un délai dépassé : l'écran dit les deux lui-même.
    expect(calepinageApi.calepinages.enregistrerEntreeElectrique.mock.calls[0][2])
      .toEqual({ suppressErrorToast: true, silencieuxExpiration: true })
    expect(document.body.textContent).not.toMatch(/Batterie\.appareils|puissance continue kw/)
  })

  it('ACAL1644 — phrase RÉELLE du serveur pour −1 (`valider_secours`) : le refus en mots est dans le bloc du champ, sous lui, pas seulement dans le bandeau', async () => {
    // Clé relue sur la pile de revue (`batterie_declaration.py::valider_secours`, 18/12) ; phrase du serveur depuis ACAL2094
    // (une puissance saisie négative « doit être positive », elle n'est plus dite « à saisir ») ; l'id du
    // refus sous le champ est `acal788-<rang>-<clé>-erreur` (le parcours ne doit pas chercher `acal788-erreur…`).
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue({
      response: {
        status: 400,
        data: { 'batterie.appareils[0].puissance_continue_kw': 'L’appareil n° 1 : la puissance en marche (kW) doit être positive — saisissez un nombre positif.' },
      },
    })
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'backup' } })
    fireEvent.click(screen.getByTestId('acal788-ajouter'))
    fireEvent.click(screen.getByTestId('acal788-ajouter'))
    regler('acal788-0-puissance_continue_kw', -1)
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))
    const refus = await screen.findByTestId('acal788-0-puissance_continue_kw-erreur')
    expect(refus).toHaveTextContent('Puissance en marche de l’appareil n° 1 : saisissez un nombre positif')
    const champ = document.getElementById('acal788-0-puissance_continue_kw')
    expect(champ.parentElement).toBe(refus.parentElement) // même bloc que le champ
    expect(champ.compareDocumentPosition(refus) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy() // sous le champ
    expect(screen.getByTestId('acal167-bandeau')).not.toHaveTextContent('saisissez un nombre positif')
    expect(screen.queryByTestId('acal788-1-puissance_continue_kw-erreur')).toBeNull()
    expect(refus).not.toHaveTextContent('est à saisir') // ACAL2094 : ni l'écran ni le serveur ne disent « à saisir » pour −1
    expect(document.body.textContent).not.toMatch(/la puissance en marche \(kW\)|doit être positive/) // la phrase du serveur n'est pas recopiée brute
  })

  // ACAL2094 — rejeu du lot 41 : −1, 0 ou vide sur la puissance ET durée de coupure vide ; seul le refus de la durée
  // sortait. Le serveur les rend désormais tous (`valider_secours` → `refus`), phrases recopiées de `refus_secours`.
  it.each([
    ['-1', 'L’appareil n° 1 : la puissance en marche (kW) doit être positive — saisissez un nombre positif.',
      'Puissance en marche de l’appareil n° 1 : saisissez un nombre positif'],
    ['0', 'L’appareil n° 1 : la puissance en marche (kW) doit être positive — saisissez un nombre positif.',
      'Puissance en marche de l’appareil n° 1 : saisissez un nombre positif'],
    ['', 'L’appareil n° 1 : la puissance en marche (kW) est à saisir — elle se lit sur la plaque de l’appareil.',
      // vide : la phrase du serveur est lue telle quelle (française, sans clé technique) — « à saisir », jamais « positif »
      'L’appareil n° 1 : la puissance en marche (kW) est à saisir — elle se lit sur la plaque de l’appareil.'],
  ])('ACAL2094 — puissance « %s » et durée vide : chaque refus rendu est sous SON champ, la saisie reste telle quelle', async (tape, phrase, attendu) => {
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue({
      response: {
        status: 400,
        data: {
          'batterie.duree_secours_h': 'La durée de coupure à tenir est à saisir, en heures : sans elle, aucune réserve ne se déduit des appareils.',
          'batterie.appareils[0].puissance_continue_kw': phrase,
          'batterie.coupures.duree_h': MESSAGES_SERVEUR.duree,
        },
      },
    })
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'backup' } })
    fireEvent.click(screen.getByTestId('acal788-ajouter'))
    regler('acal788-0-puissance_continue_kw', tape)
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))
    const puissance = await screen.findByTestId('acal788-0-puissance_continue_kw-erreur')
    expect(puissance.textContent).toBe(attendu)
    expect(puissance.parentElement).toBe(document.getElementById('acal788-0-puissance_continue_kw').parentElement)
    expect(screen.getByTestId('acal788-duree-erreur').textContent)
      .toBe('La durée de coupure à tenir est à saisir, en heures : sans elle, aucune réserve ne se déduit des appareils.')
    expect(screen.getByTestId('acal788-duree-erreur').parentElement).toBe(document.getElementById('acal788-duree').parentElement)
    expect(screen.getByTestId('acal799-duree_h-erreur').textContent).toBe('De combien d’heures ? Saisissez un entier supérieur ou égal à 1.')
    expect(document.getElementById('acal788-0-puissance_continue_kw').value).toBe(tape) // ni corrigée ni effacée
    expect(screen.getByTestId('acal167-bandeau').textContent)
      .toBe('Déclaration non enregistrée : à corriger — Durée de coupure à tenir, Puissance en marche de l’appareil n° 1, De combien d’heures.')
  })

  it('critique D3 — un seul mot par champ hors réseau : le bandeau et la phrase du refus disent ce que la <label> affiche', async () => {
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    fireEvent.click(document.getElementById('acal167-actif'))
    fireEvent.click(document.getElementById('acal803-actif'))
    const champs = [
      ['acal803-puissance_kw', 'hors_reseau.groupe.puissance_kw'], ['acal803-soc_demarrage_pct', 'hors_reseau.groupe.soc_demarrage_pct'],
      ['acal803-soc_arret_pct', 'hors_reseau.groupe.soc_arret_pct'], ['acal803-heures_max_par_jour', 'hors_reseau.groupe.heures_max_par_jour'],
      ['acal791-veille_pct', 'hors_reseau.seuils.veille_pct'], ['acal791-entretien_pct', 'hors_reseau.seuils.entretien_pct'],
      ['acal791-arret_pct', 'hors_reseau.seuils.arret_pct'],
    ]
    for (const [id, chemin] of champs) {
      const affiche = document.querySelector(`label[for="${id}"]`).textContent.replace(/\s*\(.*$/, '')
      expect(libelleDuChemin(chemin), id).toBe(affiche)
    }
  })

  it('ACAL1666 — le serveur range la stratégie retenue seule : après l’enregistrement, appareils et durée reviennent en « Secours »', async () => {
    const SECOURS = exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple_secours').batterie
    let stocke = { ...VIDE.entree, batterie: { ...SECOURS, strategie: 'backup' } }
    calepinageApi.calepinages.entreeElectrique.mockImplementation(() => Promise.resolve({ data: { entree: stocke } }))
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockImplementation((_id, corps) => {
      stocke = { ...stocke, ...corps }
      return Promise.resolve({ data: {} })
    })
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'peak_shaving' } })
    regler('acal167-seuil_effacement_kw', 1.2)
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))
    await screen.findByTestId('acal167-message')
    expect(stocke.batterie.appareils).toBeNull() // rangé : seule la stratégie retenue est au stock
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'backup' } })
    expect(document.getElementById('acal788-0-nom')).toHaveValue(SECOURS.appareils[0].nom)
    expect(document.getElementById('acal788-duree')).toHaveValue(Number(SECOURS.duree_secours_h))
  })

  it('ACAL1667 — l’avertissement servi par l’enregistrement (groupe sous la veille) se lit à côté de « Déclaration enregistrée. »', async () => {
    const AVIS = 'Le groupe démarre sous le seuil de veille : il ne tournera jamais (démarrage à 20 %, veille à 30 %).'
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: { avertissements: ['Autre avis sans rapport.', AVIS] } })
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))
    await screen.findByTestId('acal167-message')
    expect(screen.getByTestId('acal167-avertissements')).toHaveTextContent(AVIS)
    expect(screen.getByTestId('acal167-avertissements')).not.toHaveTextContent('sans rapport')
  })

  it('ACAL1667 — à la réouverture, l’avertissement servi par le GET (forme du contrat) se lit sans réenregistrer', async () => {
    const AVIS = 'Le groupe démarre sous le seuil de veille : il ne tournera jamais (démarrage à 20 %, veille à 30 %).'
    calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: { ...VIDE, avertissements: [AVIS] } })
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    expect(await screen.findByTestId('acal167-avertissements')).toHaveTextContent(AVIS)
    expect(calepinageApi.calepinages.enregistrerEntreeElectrique).not.toHaveBeenCalled()
  })

  it('ACAL1668 — sans devis lié, la liste des batteries du stock (celle du comparateur) pose batterie.produit', async () => {
    const donnees = donneesSimulees()
    const stock = donnees.batterie.capacites_candidates.capacites_stock
    expect(stock.length).toBeGreaterThan(1)
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donnees })
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    rendreExpert()
    await screen.findByTestId('acal167-declaration', {}, { timeout: 8000 })
    const liste = document.getElementById('acal167-produit')
    const options = Array.from(liste.querySelectorAll('option')).slice(1)
    expect(options.map((o) => o.value)).toEqual(stock.map((s) => String(s.produit)))
    expect(options[1]).toHaveTextContent(stock[1].libelle)
    fireEvent.change(liste, { target: { value: String(stock[1].produit) } })
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))
    await screen.findByTestId('acal167-message')
    expect(calepinageApi.calepinages.enregistrerEntreeElectrique.mock.calls[0][1])
      .toEqual({ batterie: { produit: stock[1].produit } })
  })

  it('ACAL1668 — sans choix de produit, rien n’est posté (la ligne du devis lié reste le défaut)', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donneesSimulees() })
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    rendreExpert()
    await screen.findByTestId('acal167-declaration', {}, { timeout: 8000 })
    expect(document.getElementById('acal167-produit')).toHaveValue('')
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))
    await screen.findByTestId('acal167-message')
    expect(calepinageApi.calepinages.enregistrerEntreeElectrique.mock.calls[0][1]).toEqual({})
  })

  // ACAL1668 (persistance) — la batterie enregistrée sans relance rend la simulation périmée (elle entre dans
  // l'empreinte) : la liste ne dépend plus d'une simulation fraîche, elle vient du catalogue servi par
  // `GET entree-electrique/` (`candidats.batteries`), la route que le formulaire lit déjà.
  const EXEMPLE = exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple')
  const catalogue = () => [...EXEMPLE.candidats.batteries, { ...EXEMPLE.candidats.batteries[0], id: 906, libelle: 'Batterie 10 kWh (exemple)' }]
  const servirEntree = (batterie, extra = {}) => calepinageApi.calepinages.entreeElectrique.mockResolvedValue({
    data: { ...VIDE, entree: { ...VIDE.entree, batterie }, candidats: { ...VIDE.candidats, batteries: catalogue() }, ...extra },
  })

  it.each(['exemple_perime', 'exemple_vide'])('ACAL1668 — simulation %s : la batterie enregistrée est relue et reste modifiable', async (variante) => {
    servir(variante)
    servirEntree({ produit: 905 })
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    rendreExpert()
    await screen.findByTestId('acal167-declaration', {}, { timeout: 8000 })
    const liste = await waitFor(() => {
      const el = document.getElementById('acal167-produit')
      expect(el).not.toBeNull()
      return el
    })
    expect(liste).toHaveValue('905')
    expect(Array.from(liste.querySelectorAll('option')).slice(1).map((o) => o.value)).toEqual(['905', '906'])
    fireEvent.change(liste, { target: { value: '906' } })
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))
    await screen.findByTestId('acal167-message')
    expect(calepinageApi.calepinages.enregistrerEntreeElectrique.mock.calls[0][1]).toEqual({ batterie: { produit: 906 } })
  })

  it('ACAL1668 — le choix posté puis « Enregistrer et relancer » : la simulation est relancée et le produit est relu à l’identique', async () => {
    servir('exemple_vide')
    let stocke = null
    calepinageApi.calepinages.entreeElectrique.mockImplementation(() => Promise.resolve({
      data: { ...VIDE, entree: { ...VIDE.entree, batterie: stocke }, candidats: { ...VIDE.candidats, batteries: catalogue() } },
    }))
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockImplementation((_id, corps) => {
      stocke = corps.batterie
      return Promise.resolve({ data: {} })
    })
    calepinageApi.calepinages.simuler.mockResolvedValue({ data: {} })
    rendreExpert()
    await screen.findByTestId('acal167-declaration', {}, { timeout: 8000 })
    const liste = await waitFor(() => {
      const el = document.getElementById('acal167-produit')
      expect(el).not.toBeNull()
      return el
    })
    fireEvent.change(liste, { target: { value: '906' } })
    fireEvent.click(screen.getByTestId('acal167-enregistrer-relancer'))
    await waitFor(() => expect(calepinageApi.calepinages.simuler).toHaveBeenCalledWith(1, { forcer: true }))
    expect(calepinageApi.calepinages.enregistrerEntreeElectrique.mock.calls[0][1]).toEqual({ batterie: { produit: 906 } })
    await screen.findByTestId('acal167-message')
    expect(stocke).toEqual({ produit: 906 })
    expect(document.getElementById('acal167-produit')).toHaveValue('906')
  })

  it('ACAL1668 — une batterie enregistrée hors du catalogue servi reste affichée par sa désignation', async () => {
    servir('exemple_perime')
    servirEntree({ produit: 777 }, {
      candidats: { batteries: [] },
      materiel: { ...VIDE.materiel, batterie: { produit_id: 777, designation: 'Batterie retirée du catalogue', provenance: 'explicite' } },
    })
    rendreExpert()
    await screen.findByTestId('acal167-declaration', {}, { timeout: 8000 })
    const liste = await waitFor(() => {
      const el = document.getElementById('acal167-produit')
      expect(el).not.toBeNull()
      return el
    })
    expect(liste).toHaveValue('777')
    expect(liste.selectedOptions[0]).toHaveTextContent('Batterie retirée du catalogue')
  })

  it('ACAL1668 — sans devis lié, l’option vide ne parle pas d’une ligne de devis', async () => {
    servir('exemple_vide')
    servirEntree(null)
    rendreExpert()
    await screen.findByTestId('acal167-declaration', {}, { timeout: 8000 })
    const liste = await waitFor(() => {
      const el = document.getElementById('acal167-produit')
      expect(el).not.toBeNull()
      return el
    })
    expect(liste.querySelector('option[value=""]')).not.toHaveTextContent('devis')
    // R100 F2 — sans devis, la phrase « reprennent la ligne batterie du devis lié » n'est pas écrite.
    expect(screen.getByTestId('acal167-declaration')).not.toHaveTextContent('ligne batterie du devis lié')
  })

  // ACAL1668 — avec un devis lié (`candidats.batterie_du_devis` servi par `enrichir_candidats`), la ligne du devis
  // reste le choix par défaut : l'option présélectionnée la nomme et rien n'est posté tant qu'on n'en change pas.
  it('ACAL1668 — avec un devis lié, la ligne batterie du devis est proposée par défaut et rien n’est posté', async () => {
    servir('exemple_vide')
    const duDevis = { produit_id: 905, designation: 'Batterie du devis (exemple)', packs: 2 }
    servirEntree(null, { candidats: { ...VIDE.candidats, batteries: catalogue(), batterie_du_devis: duDevis } })
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    rendreExpert()
    await screen.findByTestId('acal167-declaration', {}, { timeout: 8000 })
    const liste = await waitFor(() => {
      const el = document.getElementById('acal167-produit')
      expect(el).not.toBeNull()
      return el
    })
    expect(liste).toHaveValue('')
    expect(liste.selectedOptions[0]).toHaveTextContent('Ligne batterie du devis lié')
    expect(screen.getByTestId('acal167-declaration'))
      .toHaveTextContent('Le produit et le nombre de packs reprennent la ligne batterie du devis lié.')
    expect(Array.from(liste.querySelectorAll('option')).slice(1).map((o) => o.value)).toEqual(['905', '906'])
    fireEvent.click(screen.getByTestId('acal167-enregistrer'))
    await screen.findByTestId('acal167-message')
    expect(calepinageApi.calepinages.enregistrerEntreeElectrique.mock.calls[0][1]).toEqual({})
  })

  it('chaque champ fait au moins 44 px (min-h-11) et s’empile sur une colonne', async () => {
    rendreExpert()
    await screen.findByTestId('acal167-declaration')
    fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'backup' } })
    fireEvent.click(screen.getByTestId('acal788-ajouter'))
    fireEvent.click(document.getElementById('acal167-actif'))
    fireEvent.click(await screen.findByLabelText('Il y a un groupe sur le site'))
    const ids = ['acal788-0-puissance_continue_kw', 'acal788-duree', 'acal791-veille_pct', 'acal803-puissance_kw']
    ids.forEach((id) => expect(document.getElementById(id).className).toContain('min-h-11'))
    expect(screen.getByTestId('acal788-appareil').className).toContain('grid-cols-1')
    expect(screen.getByTestId('acal788-appareil').className).not.toMatch(/sm:grid-cols/)
  })
  // R41-27 — rejeu 4 : un même appareil porte TOUJOURS son nom saisi (« l’appareil n° 1 » seulement sans nom) ; aucune phrase en
  // capitales ; après un refus, le bandeau est amené en vue et reçoit le focus.
  describe('refus du secours : nom de l’appareil, casse, focus (R41-27)', () => {
    const PHRASES = (nom) => ({
      'batterie.appareils[0].puissance_continue_kw': `${nom} : la puissance en marche (kW) doit être positive — saisissez un nombre positif.`,
      'batterie.appareils[0].puissance_pointe_kw': `${nom} : la puissance au démarrage (pointe, kW) est à saisir — aucun facteur de pointe n’est supposé.`,
      'batterie.appareils[0].quantite': `${nom} : la quantité secourue est à saisir.`,
      'batterie.duree_secours_h': 'La durée de coupure à tenir est à saisir, en heures : sans elle, aucune réserve ne se déduit des appareils.',
    })
    const refuser = async (nom, serveur) => {
      calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue({ response: { status: 400, data: PHRASES(serveur) } })
      rendreExpert()
      await screen.findByTestId('acal167-declaration')
      fireEvent.change(document.getElementById('acal167-strategie'), { target: { value: 'backup' } })
      fireEvent.click(screen.getByTestId('acal788-ajouter'))
      regler('acal788-0-nom', nom)
      regler('acal788-0-puissance_continue_kw', -1)
      regler('acal788-0-quantite', 0)
      fireEvent.click(screen.getByTestId('acal167-enregistrer'))
      await screen.findByTestId('acal167-bandeau')
      return [...document.querySelectorAll('[data-testid$="-erreur"], [data-testid="acal167-bandeau"]')].map((el) => el.textContent)
    }

    it('appareil nommé « Frigo » : tous ses refus (écran et bandeau) disent « Frigo », aucun « l’appareil n° 1 »', async () => {
      const textes = await refuser('Frigo', '« Frigo »')
      const joint = textes.join('\n')
      expect(joint).toContain('Puissance en marche de « Frigo » : saisissez un nombre positif')
      expect(joint).toContain('Quantité de « Frigo » : saisissez un nombre positif')
      expect(joint).toContain('« Frigo » : la puissance au démarrage')
      expect(screen.getByTestId('acal167-bandeau')).toHaveTextContent('Puissance en marche de « Frigo »')
      expect(joint).not.toMatch(/l’appareil (n° )?\d/)
    })

    it('appareil sans nom : « l’appareil n° 1 » partout', async () => {
      const textes = await refuser('', 'L’appareil n° 1')
      const joint = textes.join('\n')
      expect(joint).toContain('Puissance en marche de l’appareil n° 1 : saisissez un nombre positif')
      expect(joint).toContain('Quantité de l’appareil n° 1 : saisissez un nombre positif')
      expect(screen.getByTestId('acal167-bandeau')).toHaveTextContent('Puissance en marche de l’appareil n° 1')
      expect(joint).not.toMatch(/l’appareil 1/)
    })

    it('aucune phrase affichée ne contient un mot de 4 lettres ou plus tout en capitales', async () => {
      const textes = await refuser('Frigo', '« Frigo »')
      textes.forEach((t) => expect(t).not.toMatch(/\b[A-ZÀ-Ý]{4,}\b/))
    })

    it('après un enregistrement refusé, le bandeau (role="alert") est amené en vue et prend le focus', async () => {
      const defiler = vi.fn()
      const avant = Element.prototype.scrollIntoView
      Element.prototype.scrollIntoView = defiler
      try {
        await refuser('Frigo', '« Frigo »')
        const bandeau = screen.getByTestId('acal167-bandeau')
        expect(bandeau).toHaveAttribute('role', 'alert')
        await waitFor(() => expect(bandeau).toHaveFocus())
        expect(defiler.mock.instances).toContain(bandeau)
      } finally {
        Element.prototype.scrollIntoView = avant
      }
    })
  })
})

it('lecture seule (lot 69) : la déclaration de batterie se lit, rien ne se modifie ni ne s’enregistre', async () => {
  servir('exemple')
  render(<MemoryRouter><PanneauBatterie calepinageId={1} lectureSeule /></MemoryRouter>)
  expect(champsOuverts(await screen.findByTestId('acal167-declaration'))).toEqual([])
  expect(screen.getByTestId('acal167-enregistrer')).toBeDisabled()
  expect(screen.getByTestId('acal167-enregistrer-relancer')).toBeDisabled()
})

describe('lot 69 — une lecture en échec ne vide ni la déclaration ni le résultat', () => {
  it('déclaration jamais lue : message et « Réessayer », aucun formulaire vide ; la relecture l’affiche', async () => {
    servir('exemple')
    calepinageApi.calepinages.entreeElectrique
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue({ data: { entree: {} } })
    rendre()
    expect(await screen.findByText(/La déclaration de la batterie n’a pas pu être lue/)).toBeInTheDocument()
    expect(screen.queryByTestId('acal167-declaration')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('acal167-declaration')).toBeInTheDocument()
  })

  it('relecture du résultat en échec : le panneau reste, « pas à jour » et « Réessayer » relit', async () => {
    const accuse = exempleContrat('calepinage', 'calepinage_simulation', 'exemple_accepte')
    calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: { entree: {} } })
    const lu = reponseContrat('calepinage', 'calepinage_resultat', 'exemple')
    calepinageApi.calepinages.resultat
      .mockResolvedValueOnce(lu).mockRejectedValueOnce(new Error('boom')).mockResolvedValue(lu)
    calepinageApi.calepinages.simuler.mockResolvedValue({ data: accuse })
    calepinageApi.moteur.resultat.mockResolvedValue({ data: { ...accuse, statut: 'done', progress_pct: 100 } })
    render(<MemoryRouter><PanneauBatterie calepinageId={1} intervalleMs={5} /></MemoryRouter>)

    await screen.findByTestId('calx14-panneau')
    fireEvent.click(screen.getByTestId('calx48-lancer-bouton'))
    expect(await screen.findByText(/pas à jour : la relecture a échoué/)).toBeInTheDocument()
    expect(screen.getByTestId('calx14-panneau')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByText(/pas à jour : la relecture a échoué/)).toBeNull())
  })
})
