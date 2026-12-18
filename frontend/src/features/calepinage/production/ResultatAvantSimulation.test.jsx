/* Nouveau fichier car : le test de l'écran (atelier/coque/etapes/EtapeResultats.test.jsx) dépasse 2 000 lignes et ne
   grossit plus (règle FICHIER_MUR de scripts/check_forme_code.py) ; ResultatAvantSimulation.jsx n'avait pas de test voisin.
   Ce qui est prouvé (lot 41, mesure ACAL1286 : 34 contrôles au lieu de 10 à l'étape Résultats guidée d'un calepinage
   neuf) : la maquette ResultatsIncomplet.dc.html — au plus 3 lignes, « Renseigner » seul par ligne, le reste derrière
   UN « Voir les valeurs », les lignes qui bloquent d'abord — et les lignes `divers` de même titre réunies en UNE ligne
   qui dit combien, sans perdre une phrase servie (ACAL1623). L'étape entière est rendue (EtapeResultats). */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      resultat: vi.fn(), exportCsv: vi.fn(), simuler: vi.fn(), explications: vi.fn(),
      pertes: vi.fn(), enregistrerPertes: vi.fn(), designContext: vi.fn(), parcours: vi.fn(), get: vi.fn(),
    },
    moteur: { resultat: vi.fn() },
    parametres: { get: vi.fn() },
  },
}))
vi.mock('../../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))
vi.mock('../../../api/ventesApi', () => ({ default: { reviserDevis: vi.fn() } }))

import calepinageApi from '../../../api/calepinageApi'
import EtapeResultats from '../atelier/coque/etapes/EtapeResultats'
import { oublierLecturesServies } from '../atelier/coque/etapes/panneaux/lectures'
import { declarerSource } from '../atelier/simulationFraiche'

let versionDeTest = 0
beforeEach(() => {
  vi.clearAllMocks()
  versionDeTest += 1
  for (let i = 1; i <= 12; i += 1) declarerSource(i, `lot41-${versionDeTest}`) // ACAL2075 : une lecture par test
  oublierLecturesServies()
  calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
  calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
  calepinageApi.parametres.get.mockResolvedValue({ data: {} })
  calepinageApi.calepinages.resultat.mockResolvedValue({
    data: JSON.parse(JSON.stringify(exempleContrat('calepinage', 'calepinage_resultat', 'exemple_vide'))),
  })
})
afterEach(() => { cleanup() })

/* Quinze lignes servies à un calepinage neuf (plus `production_non_simulee`, que la carte sombre porte déjà), dont neuf
   `divers` : sept phrases différentes, deux redites vers une autre destination (ACAL1623 : le serveur ne les fusionne
   pas) ; une seule `bloquant`, servie en 13e. */
const DIVERS = [
  ['tension de circuit ouvert du module absente : 49,5 V supposés', 'fiches'],
  ['courant de court-circuit du module absent : 13,9 A supposés', 'fiches'],
  ['onduleur non désigné : plage MPPT de dossier supposée', 'materiel-electrique'],
  ['longueur de dossier (16 modules par chaîne) : repli assumé', 'production'],
  ['allée technique non réglée : 0,60 m supposés', 'reglages'],
  ['température de cellule de dossier supposée', 'reglages'],
  ['albédo du sol non renseigné : 0,20 supposé', 'production'],
  ['tension de circuit ouvert du module absente : 49,5 V supposés', 'materiel-electrique'],
  ['onduleur non désigné : plage MPPT de dossier supposée', 'production'],
]
const ligne = (code, gravite, message, onglet, etape = 'resultats', champ = '') => (
  { code, message, etape, gravite, nombre: 1, cible: { onglet, champ } })
const divers = ([message, onglet]) => ligne('divers', 'info', message, onglet)
const QUINZE = () => [
  ligne('norme_absente', 'a_regler', 'aucune norme électrique sélectionnée : les calculs qui en dépendent sont OMIS', 'reglages', 'electrique', 'norme'),
  ligne('production_non_simulee', 'a_regler', 'Production non simulée dans ce résultat.', 'production'),
  ligne('acces_solaire_absent', 'info', 'Le document de toiture ne porte aucun accès solaire par module.', 'production'),
  ligne('coefficients_non_sources', 'info', 'températures de référence, non sourcées', 'reglages'),
  ligne('verdict_electrique', 'a_regler', 'À compléter', 'verdict-electrique', 'electrique'),
  ligne('chutes_tension', 'a_regler', "aucun cheminement n'est tracé sur ce plan", 'cheminement-cables', 'electrique'),
  ...DIVERS.slice(0, 7).map(divers),
  ligne('reglage_manquant', 'bloquant', 'salissure : aucune valeur pour votre société', 'reglages', 'resultats', 'salissure'),
  ...DIVERS.slice(7).map(divers),
]
const rendre = () => render(
  <MemoryRouter><EtapeResultats calepinageId={5} parcours={{ manque: QUINZE() }}
    action={{ libelle: 'Préparer les documents', onClick: vi.fn() }} /></MemoryRouter>,
)

describe('Étape Résultats pas encore simulée — « Pour un résultat complet » à la maquette (lot 41)', () => {
  it('quinze lignes servies : 3 lignes visibles, « Renseigner » seul, le reste derrière « Voir les valeurs » ; 8 contrôles (≤ 12)', async () => {
    const { container } = rendre()
    const bloc = await screen.findByTestId('cal-avant-liste')
    const lignes = within(bloc).getAllByTestId('cal-avant-ligne')
    expect(lignes).toHaveLength(3)
    expect(lignes[0]).toHaveAttribute('data-code', 'reglage_manquant') // la seule ligne `bloquant`, servie en 13e
    for (const l of lignes) {
      expect(within(l).getAllByRole('link')).toHaveLength(1)
      expect(within(l).queryByRole('button')).toBeNull()
    }
    expect(screen.queryByText('?')).toBeNull()
    expect(within(bloc).getByText('et 4 autres')).toBeInTheDocument() // 6 lignes + 1 groupe, 3 visibles
    const voir = within(bloc).getByRole('button', { name: 'Voir les valeurs' })
    expect(voir).toHaveAttribute('aria-expanded', 'false')
    // 3 « Renseigner » + « Voir les valeurs » + le reste de l'étape (4) = 8 ; ACAL1286 en mesurait 34, plafond du lot 12.
    const controles = container.querySelectorAll('a[href], button, input, select, textarea, [role="button"], [role="tab"]')
    expect(controles.length).toBe(8)
    // Rien n'est perdu : chaque phrase servie se lit une fois la liste dépliée.
    fireEvent.click(voir)
    expect(voir).toHaveAttribute('aria-expanded', 'true')
    for (const m of QUINZE().filter((x) => x.code !== 'production_non_simulee')) expect(bloc.textContent).toContain(m.message)
  })

  it('neuf lignes « divers » de même titre : UNE ligne « 9 valeurs supposées », le détail liste les neuf phrases et leur « Renseigner »', async () => {
    rendre()
    const bloc = await screen.findByTestId('cal-avant-liste')
    fireEvent.click(within(bloc).getByRole('button', { name: 'Voir les valeurs' }))
    const lignes = within(bloc).getAllByTestId('cal-avant-ligne')
    expect(lignes).toHaveLength(7)
    expect(bloc).not.toHaveTextContent('une valeur supposée')
    const groupe = lignes.filter((l) => l.getAttribute('data-code') === 'divers')
    expect(groupe).toHaveLength(1)
    expect(groupe[0].querySelector('.cal-resinc-nom')).toHaveTextContent('À vérifier : 9 valeurs supposées par le calcul')
    expect(within(groupe[0]).getAllByTestId('cal-avant-servi').map((n) => n.textContent)).toEqual(DIVERS.map(([message]) => message))
    expect(within(groupe[0]).getAllByTestId('cal-avant-renseigner').map((a) => `${a.textContent} → ${a.getAttribute('href')}`))
      .toEqual(DIVERS.map(([, onglet]) => `Renseigner → ${onglet === 'reglages' ? '/calepinage/reglages' : `/calepinage/5?onglet=${onglet}`}`))
  })
})
