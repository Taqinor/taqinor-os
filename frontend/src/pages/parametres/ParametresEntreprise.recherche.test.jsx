import {
  definirProfil, rendreParametresAvecRouteur, rendreParametresEntreprise,
} from '../../test/parametresEntrepriseHarness'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { fireEvent, screen, cleanup, waitFor } from '@testing-library/react'
import { SETTINGS_SEARCH_INDEX, TOUS_LES_ONGLETS, searchSettings } from './peConstants'

/* TP-18 — la recherche des réglages couvre toutes les sections, avec les mots
   de l'équipe, et pose le curseur sur le champ trouvé. */

const trouves = (mot) => searchSettings(mot).map(r => r.tab)

describe('TP-18 — mots de la recherche des réglages', () => {
  it.each(TOUS_LES_ONGLETS.map(t => t.key))('la section « %s » a au moins un mot', (cle) => {
    const entree = SETTINGS_SEARCH_INDEX.find(e => e.tab === cle)
    expect(entree?.terms?.length ?? 0).toBeGreaterThan(0)
  })

  it.each([
    ['cadence', 'referentiels'], ['mot de passe', 'securite_compte'],
    ['2FA', 'securite_compte'], ['notification', 'notifications'],
    ['référentiel', 'referentiels'], ['application', 'applications'],
    ["heure d'appel", 'leads'], ['jours fériés', 'notifications'],
    // accents et apostrophe typographique indifférents
    ['referentiel', 'referentiels'], ['heure d’appel', 'leads'],
    ['double authentification', 'securite_compte'],
  ])('« %s » trouve %s', (mot, cle) => {
    expect(trouves(mot)).toContain(cle)
  })

  it('« relance » : les impayés d’abord, leur envoi, leur texte, puis les cadences commerciales', () => {
    expect(trouves('relance')).toEqual(['messages', 'envois', 'email', 'referentiels'])
  })

  it('un mot se cherche depuis son début : « ICE » ne trouve pas « services »', () => {
    expect(trouves('ICE')).toEqual(['societe'])
  })
})

describe('TP-18 — choisir un résultat', () => {
  beforeEach(() => definirProfil({ id: 1, nom: 'Démo', updated_at: '2026-10-08T10:00:00Z' }))
  afterEach(cleanup)

  const chercher = async (mot) => {
    const zone = await screen.findByRole('textbox', { name: 'Rechercher un réglage' })
      .catch(() => screen.findByRole('searchbox', { name: 'Rechercher un réglage' }))
    fireEvent.change(zone, { target: { value: mot } })
  }
  const resultats = () => [...document.querySelectorAll('[data-resultat-reglage]')]

  it.each([
    ['ICE', 'pe-ice'],
    ["heure d'appel", 'pe-appel-heure-debut'],
    ['taux standard', 'pe-tva-standard'],
    // rangé dans un bloc replié
    ['tva intracommunautaire', 'pe-tva-intra'],
  ])('« %s » : la section s’ouvre et le curseur va sur le champ', async (mot, id) => {
    rendreParametresAvecRouteur('/parametres?onglet=email')
    await chercher(mot)
    fireEvent.click(resultats()[0])
    await waitFor(() => expect(document.activeElement?.id).toBe(id))
  })

  it('une section réservée à l’administrateur n’est pas proposée aux autres', async () => {
    rendreParametresEntreprise({ role: 'responsable', permissions: [] })
    await chercher('application')
    expect(resultats()).toHaveLength(0)
    cleanup()
    rendreParametresEntreprise()
    await chercher('application')
    expect(resultats()).toHaveLength(1)
  })
})

describe('TP-23 — champ de recherche', () => {
  afterEach(cleanup)

  it('texte d’aide court et une seule croix (celle du navigateur masquée)', async () => {
    definirProfil({ id: 1, nom: 'Démo' })
    rendreParametresEntreprise()
    const zone = await screen.findByRole('searchbox', { name: 'Rechercher un réglage' })
    expect(zone).toHaveAttribute('placeholder', 'Rechercher un réglage')
    expect(zone.className).toContain('[&::-webkit-search-cancel-button]:hidden')
    fireEvent.change(zone, { target: { value: 'ice' } })
    expect(screen.getAllByRole('button', { name: 'Effacer la recherche' })).toHaveLength(1)
  })
})
