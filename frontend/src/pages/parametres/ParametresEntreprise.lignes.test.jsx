// Famille « listes éditées ligne par ligne » : niveaux de relance, messages et
// noms de référentiels, sur la page réelle.
import {
  definirProfil, rendreParametresAvecRouteur,
} from '../../test/parametresEntrepriseHarness'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import ventesApi from '../../api/ventesApi'
import crmApi from '../../api/crmApi'

const DIRECTEUR = {
  role: 'admin', role_nom: 'Directeur',
  permissions: ['parametres_modifier', 'crm_voir', 'ventes_voir', 'passe_outre_directeur'],
}
const refus = (champs) => ({ response: { status: 400, data: champs } })

describe('Niveaux de relance', () => {
  beforeEach(() => {
    definirProfil({ id: 1, nom: 'Démo', updated_at: '2026-10-08T10:00:00Z' })
    ventesApi.getNiveauxRelance.mockResolvedValue(
      { data: [{ id: 3, ordre: 1, nom: 'Premier', delai_jours: 7, message: '' }] })
  })
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it('le bouton attend un changement ; un délai vidé ou négatif ne part pas et la phrase se lit dessous', async () => {
    ventesApi.saveNiveauRelance.mockRejectedValue(
      refus({ delai_jours: ['Un nombre entier valide est requis.'] }))
    rendreParametresAvecRouteur('/parametres?onglet=messages', DIRECTEUR)
    const jours = await screen.findByLabelText('Jours de retard')
    expect(screen.queryByRole('button', { name: 'Enregistrer les niveaux' })).toBeNull()
    fireEvent.change(jours, { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les niveaux' }))
    expect(await screen.findByTestId('erreur-niveau-3-delai_jours')).toHaveTextContent('nombre entier')
    expect(ventesApi.saveNiveauRelance).not.toHaveBeenCalled()
    // Un nombre négatif non plus ne part pas ; un nombre juste part.
    fireEvent.change(jours, { target: { value: '-3' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les niveaux' }))
    expect(await screen.findByTestId('erreur-niveau-3-delai_jours')).toHaveTextContent('0 ou plus')
    expect(ventesApi.saveNiveauRelance).not.toHaveBeenCalled()
    fireEvent.change(jours, { target: { value: '9' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les niveaux' }))
    await waitFor(() => expect(ventesApi.saveNiveauRelance).toHaveBeenCalledWith(3, { delai_jours: 9 }))
  })
})

describe('Renommer une étiquette', () => {
  const sert = (nom) => crmApi.getTags.mockResolvedValue({ data: [{ id: 9, nom, en_usage: 0 }] })
  beforeEach(() => {
    definirProfil({ id: 1, nom: 'Démo', updated_at: '2026-10-08T10:00:00Z' })
    crmApi.saveTag.mockResolvedValue({ data: {} })
    sert('VIP')
  })
  afterEach(() => { cleanup(); vi.clearAllMocks() })
  const quitterAvec = async (valeur) => {
    rendreParametresAvecRouteur('/parametres?onglet=leads', DIRECTEUR)
    const champ = await screen.findByDisplayValue('VIP')
    return () => { fireEvent.change(champ, { target: { value: valeur } }); fireEvent.blur(champ) }
  }

  it('quitter le champ sans rien changer n’écrit pas', async () => {
    const quitter = await quitterAvec('VIP')
    quitter()
    await new Promise(r => setTimeout(r, 0))
    expect(crmApi.saveTag).not.toHaveBeenCalled()
  })

  it('un nom changé entre-temps par quelqu’un d’autre est demandé', async () => {
    const quitter = await quitterAvec('Prioritaire')
    sert('Grand compte')
    quitter()
    expect(await screen.findByText(/Nom « Grand compte »/, {}, { timeout: 5000 })).toBeInTheDocument()
    expect(crmApi.saveTag).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Garder ma version' }))
    await waitFor(() => expect(crmApi.saveTag).toHaveBeenCalledWith(9, { nom: 'Prioritaire' }))
  })

  it('un refus se lit sous le champ', async () => {
    crmApi.saveTag.mockRejectedValue(refus({ nom: ['Cette étiquette existe déjà.'] }))
    const quitter = await quitterAvec('Chaud')
    quitter()
    expect(await screen.findByTestId('erreur-nom')).toHaveTextContent('existe déjà')
  })
})
