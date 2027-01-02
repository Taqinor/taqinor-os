import {
  definirProfil, rendreParametresEntreprise, updateProfile,
} from '../../test/parametresEntrepriseHarness'
import { describe, it, expect, afterEach } from 'vitest'
import { screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'

/* TP-38 — « Enregistrer » paraît au premier changement, une seule fois, dans la
   barre collée en bas ; un clic enregistre tout, puis « Enregistré ». */

const PROFIL = {
  id: 1, nom: 'Démo', email: 'a@exemple.ma', stock_scan_actif: true,
  updated_at: '2026-10-08T10:00:00Z',
}
const bouton = () => screen.queryByRole('button', { name: /Enregistr/ })
const saisir = (container, name, value) =>
  fireEvent.change(container.querySelector(`input[name="${name}"]`), { target: { name, value } })

describe('TP-38 — bouton au premier changement', () => {
  afterEach(() => { cleanup(); updateProfile.mockReset() })

  it('absent, puis unique en bas ; un clic enregistre les deux champs', async () => {
    definirProfil(PROFIL)
    updateProfile.mockImplementation((d) => Promise.resolve({ data: { ...PROFIL, ...d } }))
    const { container } = rendreParametresEntreprise()
    await waitFor(() => expect(container.querySelector('input[name="nom"]')).not.toBeNull())
    expect(bouton()).toBeNull()
    expect(screen.getByTestId('settings-save-hint')).toHaveTextContent('dès que vous modifiez')

    saisir(container, 'nom', 'Autre')
    saisir(container, 'email', 'b@exemple.ma')
    const barre = screen.getByTestId('barre-enregistrement')
    expect(barre).toHaveClass('sticky')
    expect(screen.getAllByRole('button', { name: /^Enregistrer$/ })).toHaveLength(1)
    fireEvent.click(within(barre).getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByRole('button', { name: /Enregistré !/ })).toBeInTheDocument()
    expect(updateProfile).toHaveBeenCalledTimes(1)
    expect(updateProfile.mock.calls[0][0]).toMatchObject({ nom: 'Autre', email: 'b@exemple.ma' })
  })

  it('revenir à la valeur lue retire le bouton', async () => {
    definirProfil(PROFIL)
    const { container } = rendreParametresEntreprise()
    await waitFor(() => expect(container.querySelector('input[name="nom"]')).not.toBeNull())
    saisir(container, 'nom', 'Autre')
    expect(bouton()).not.toBeNull()
    saisir(container, 'nom', 'Démo')
    expect(bouton()).toBeNull()
  })

  it('échéancier : retaper le pourcentage d’origine retire le bouton', async () => {
    definirProfil({ ...PROFIL,
      payment_terms: { residentiel: { acompte: 30, materiel: 60, solde: 10 } } })
    rendreParametresEntreprise(undefined, '/?onglet=devis')
    const pct = await screen.findByLabelText('Pourcentage 1 — Résidentiel')
    expect(bouton()).toBeNull()
    fireEvent.change(pct, { target: { value: '31' } })
    expect(bouton()).not.toBeNull()
    fireEvent.change(pct, { target: { value: '30' } })
    expect(bouton()).toBeNull()
  })

  it('onglet Stock : même règle, dans la même barre', async () => {
    definirProfil(PROFIL)
    rendreParametresEntreprise(undefined, '/?onglet=stock')
    const scan = await screen.findByRole('switch', { name: /Scan code-barres/ })
    expect(screen.queryByRole('button', { name: /^Enregistrer$/ })).toBeNull()
    fireEvent.click(scan)
    expect(within(screen.getByTestId('barre-enregistrement'))
      .getByRole('button', { name: 'Enregistrer' })).toHaveAttribute('type', 'button')
  })
})
