import { describe, it, expect, afterEach, vi } from 'vitest'
// Harnais partagé en premier : ses `vi.mock` couvrent les API du montage.
import { rendreParametresAvecRouteur } from '../../test/parametresEntrepriseHarness'
import { screen, waitFor, cleanup, fireEvent } from '@testing-library/react'
import parametresApi from '../../api/parametresApi'

// TP-58 — la fenêtre de confirmation d'un message WhatsApp parle comme celle des
// e-mails, et la marque « Modifié » disparaît après la remise.
const MODELE = {
  cle: 'devis_unique', label: 'Devis', corps_fr: 'Mon texte', corps_darija: '',
  default_fr: 'Texte d’origine', default_darija: '', placeholders: [],
}

describe('TP-58 — remettre le texte d’origine d’un message WhatsApp', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it('confirme dans les mêmes mots, puis retire la marque « Modifié »', async () => {
    parametresApi.getMessages.mockResolvedValue({ data: [MODELE] })
    parametresApi.saveMessage.mockResolvedValue(
      { data: { cle: 'devis_unique', corps_fr: MODELE.default_fr, corps_darija: '' } })
    rendreParametresAvecRouteur('/parametres?onglet=messages')
    expect(await screen.findByText('Modifié')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Remettre le texte d'origine/ }))
    expect(await screen.findByText('Remettre le texte d\'origine de « Devis » ?')).toBeTruthy()
    expect(parametresApi.saveMessage).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Remettre' }))
    await waitFor(() => expect(parametresApi.saveMessage)
      .toHaveBeenCalledWith({ cle: 'devis_unique', reset: true }))
    await waitFor(() => expect(screen.queryByText('Modifié')).toBeNull())
    expect(screen.getByDisplayValue('Texte d’origine')).toBeTruthy()
  })
})
