// D1 (relecture lot 5) — le Directeur ouvre un devis ACCEPTÉ et enregistre sans
// rien changer : aucune écriture ne part (le PDF du client dirait « Modifié …
// après acceptation »). Une vraie retouche, elle, part par le chemin normal.
//
// Run : npx vitest run src/pages/ventes/DevisGeneratorEditAccepteDirecteur.test.jsx
import { describe, it, expect, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { toast } from '../../ui/confirm'

vi.mock('../../api/crmApi', async () => (await import('../../test/mocksApiDevis.js')).crmApiAvecLead())
vi.mock('../../api/stockApi', async () => (await import('../../test/mocksApiDevis.js')).stockApiMock())
vi.mock('../../api/parametresApi', async () => (await import('../../test/mocksApiDevis.js')).parametresApiMock())
vi.mock('../../api/ventesApi', async () => (await import('../../test/mocksApiDevis.js')).ventesApiEdition())

import crmApi from '../../api/crmApi'
import stockApi from '../../api/stockApi'
import ventesApi from '../../api/ventesApi'
import DevisGenerator from './DevisGenerator'
import { bancEdition } from './devisGenerator.testHelpers.jsx'

// Compte hérité sans rôle fin, palier admin : Directeur (`useEstDirecteur`).
const { renderEdition, devisRouvert } = bancEdition({
  DevisGenerator, stockApi, crmApi, ventesApi, role: 'admin', roleNom: '',
})

/** L'accepté rouvert ; `scenario` absent du devis, comme sur le devis relu. */
async function ouvrirAccepte() {
  const rouvert = devisRouvert('exemple_accepte')
  delete rouvert.data.etude_params.scenario
  ventesApi.getDevisById.mockResolvedValue(rouvert)
  renderEdition(rouvert.data.id)
  await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(77))
  return screen.findByRole('button', { name: /Enregistrer les modifications/ })
}

describe('D1 — un accepté enregistré sans rien changer', () => {
  it('sans changement : rien n’est écrit, et l’écran le dit', async () => {
    const info = vi.spyOn(toast, 'info')
    await userEvent.click(await ouvrirAccepte())
    await waitFor(() => expect(info).toHaveBeenCalledWith(expect.stringMatching(/Aucune modification/)))
    expect(ventesApi.replaceLignesDevis).not.toHaveBeenCalled()
    expect(ventesApi.patchEtudeParams).not.toHaveBeenCalled()
    expect(ventesApi.patchDevis).not.toHaveBeenCalled()
  })

  it('une quantité changée : l’enregistrement part', async () => {
    const bouton = await ouvrirAccepte()
    const quantite = screen.getAllByDisplayValue('8')[0]
    await userEvent.click(quantite)
    fireEvent.change(quantite, { target: { value: '9' } })
    await userEvent.click(bouton)
    await waitFor(() => expect(ventesApi.replaceLignesDevis).toHaveBeenCalled())
  })
})
