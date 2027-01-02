// Accueil des Paramètres, barre d'enregistrement et valeur d'avant, sur la page réelle.
import {
  definirProfil, rendreParametresAvecRouteur, updateProfile,
} from '../../test/parametresEntrepriseHarness'
import { lireReglage } from './valeursReglages'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import parametresApi from '../../api/parametresApi'
import { jourParle } from './jourParle'
import { SETTINGS_GROUPS, TOUS_LES_ONGLETS } from './peConstants'
import contratFamilles from '../../../../backend/django_core/apps/parametres/contract_samples/tables/familles_ecrans.json'
import { champsChanges, listerChangements } from './ecrituresConcurrentes'

const chercher = (mot) => fireEvent.change(
  screen.getByRole('searchbox', { name: 'Rechercher un réglage' }), { target: { value: mot } })

describe('Accueil des Paramètres', () => {
  beforeEach(() => definirProfil({ id: 1, nom: 'Démo', ice: '003799642000067', updated_at: '2026-10-08T10:00:00Z' }))
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it('donne le chemin et la valeur, puis ouvre le réglage ; une seule recherche à l’écran', async () => {
    const { container, router } = rendreParametresAvecRouteur('/parametres')
    await screen.findByRole('heading', { name: 'Quel réglage cherchez-vous ?' })
    chercher('ICE')
    const [premier] = screen.getAllByTestId('resultat-accueil')
    expect(premier).toHaveTextContent('Société › Société & identité')
    expect(premier).toHaveTextContent('Aujourd’hui : 003799642000067')
    fireEvent.click(within(premier).getByRole('button', { name: 'Ouvrir « ICE »' }))
    expect(router.state.location.search).toBe('?onglet=societe')
    await waitFor(() => expect(container.querySelector('#pe-ice')).toHaveFocus())
  })

  it('« relance » mène aux relances de facture, à leur envoi et à leur texte', async () => {
    rendreParametresAvecRouteur('/parametres')
    await screen.findByRole('heading', { name: 'Quel réglage cherchez-vous ?' })
    chercher('relance')
    const noms = screen.getAllByTestId('resultat-accueil').map((r) => r.textContent).join(' | ')
    for (const ecran of ['Messages & relances', 'Ce que vos clients reçoivent', 'Email', 'Référentiels']) {
      expect(noms).toContain(ecran)
    }
  })

  it('un mot inconnu le dit, avec quoi faire', async () => {
    rendreParametresAvecRouteur('/parametres')
    await screen.findByRole('heading', { name: 'Quel réglage cherchez-vous ?' })
    chercher('zzzz')
    expect(screen.getByText(/Aucun réglage pour « zzzz ». Essayez un autre mot/)).toBeInTheDocument()
  })
})

describe('Barre d’enregistrement du profil', () => {
  beforeEach(() => definirProfil({ id: 1, nom: 'Démo', ice: '', updated_at: '2026-10-08T10:00:00Z' }))
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it('dit ce qui change, montre la valeur d’avant ; Annuler remet tout sans rien écrire', async () => {
    const { container } = rendreParametresAvecRouteur('/parametres?onglet=societe')
    await waitFor(() => expect(container.querySelector('#pe-nom')).toHaveValue('Démo'))
    expect(screen.queryByTestId('barre-enregistrement')).toBeNull()
    fireEvent.change(container.querySelector('#pe-nom'), { target: { value: 'Soleil', name: 'nom' } })
    const resume = screen.getByTestId('resume-changements')
    expect(resume).toHaveTextContent('1 changement pas encore enregistré')
    expect(resume).toHaveTextContent(/de Démo à Soleil/)
    expect(screen.getByTestId('modifie-nom')).toHaveTextContent('Modifié, avant : Démo')
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(container.querySelector('#pe-nom')).toHaveValue('Démo')
    expect(screen.queryByTestId('barre-enregistrement')).toBeNull()
    expect(updateProfile).not.toHaveBeenCalled()
    expect(parametresApi.getProfile).toBeDefined()
  })
})

describe('valeurs comparées et dates dites', () => {
  it('une heure se dit sans ses secondes', () => {
    const lu = (valeur) => lireReglage('#pe-heure-depart-depot', { form: { heure_depart_depot: valeur } }, {}).valeur
    expect(lu('07:30:00')).toBe('07:30')
    expect(lu('')).toBe('non renseigné')
  })

  it('« 7.00 » et 7 sont la même valeur, « 007 » et « 7 » non ; un groupe se compare en entier', () => {
    expect(champsChanges({ a: '7.00', b: '007', c: { x: 1 } }, { a: 7, b: '7', c: { x: 1 } })).toEqual({ b: '7' })
    expect(listerChangements({ a: true }, { a: false }, { a: 'Actif' }))
      .toEqual([{ cle: 'a', nom: 'Actif', avant: 'oui', apres: 'non' }])
  })

  it('aujourd’hui, hier, puis le jour en toutes lettres', () => {
    const maintenant = new Date('2027-01-02T12:00:00Z')
    expect(jourParle('2027-01-02T08:52:00Z', maintenant)).toBe('aujourd’hui à 08:52')
    expect(jourParle('2027-01-01T17:05:00Z', maintenant)).toBe('hier à 17:05')
    expect(jourParle('2026-12-31T11:20:00Z', maintenant)).toBe('jeudi 31 décembre 2026 à 11:20')
    expect(jourParle('')).toBe('')
  })
})

describe('familles du menu', () => {
  it('le menu et le journal disent les mêmes (contrat partagé)', () => {
    expect(Object.fromEntries(SETTINGS_GROUPS.map((g) => [g.key, g.label]))).toEqual(contratFamilles.familles)
    expect(Object.fromEntries(TOUS_LES_ONGLETS.map((t) => [t.key, t.group]))).toEqual(contratFamilles.ecrans)
  })
})
