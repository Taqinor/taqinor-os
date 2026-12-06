import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { espions } from '../../test/fixtures/calepinageApiMock'
import { exempleContrat } from '../../test/fixtures/contractSamples'

/* ENF15 — l'onglet « Ombrière » (CALX1) est MONTÉ. Le détail (coupe, travées,
   totaux par bâtiment) vit dans `__tests__/ombriere.test.jsx` ; ici, l'onglet tel
   que le rail le monte : saisie incomplète = aucune demande au moteur, et la
   hauteur libre n'est jamais supposée. */

vi.mock('../../api/calepinageApi', async () => (await import('../../test/fixtures/calepinageApiMock')).apiDocument({ moteur: true }))

const { default: Ombriere } = await import('./Ombriere')

const monter = () => render(<MemoryRouter><Ombriere calepinageId={7} /></MemoryRouter>)

beforeEach(() => {
  vi.clearAllMocks()
  espions.layout.mockResolvedValue({ data: { roof_layout: {}, empreinte_document: 'E0' } })
})
afterEach(() => { cleanup() })

describe('Ombriere — onglet monté', () => {
  it('saisie incomplète : rien n’est envoyé au moteur, le refus est dit', async () => {
    monter()
    await waitFor(() => expect(espions.layout).toHaveBeenCalled())
    fireEvent.click(screen.getByTestId('cal-ombriere-calculer'))
    expect(espions.pose).not.toHaveBeenCalled()
    expect(await screen.findByTestId('cal-ombriere-message')).toBeInTheDocument()
  })

  it('sans hauteur libre saisie, l’écran ne suppose aucune hauteur', async () => {
    monter()
    await screen.findByTestId('cal-ombriere')
    expect(screen.getByTestId('cal-ombriere-hauteur')).not.toHaveTextContent(/\d\s*m\b/)
  })

  it('R56 n° 2 — la virgule française est lue : « 2,384 » part au moteur en 2,384, jamais 2384', async () => {
    // L'exemple de contrat du serveur ; seul le plan dont CE test a besoin est surchargé.
    espions.pose.mockResolvedValue({
      data: { ...exempleContrat('calepinage', 'pose'), plans: [{ modules: 1, tables: [], rangees: [] }] },
    })
    monter()
    await screen.findByTestId('cal-ombriere')
    const saisir = (cle, valeur) => fireEvent.change(screen.getByTestId(`cal-ombriere-${cle}`), { target: { value: valeur } })
    saisir('largeurM', '1 250,5')
    saisir('profondeurM', '10')
    saisir('moduleLongM', '2,384')
    saisir('moduleCourtM', '1,303')
    saisir('puissanceWc', '710')
    expect(screen.getByTestId('cal-ombriere-moduleLongM').value).toBe('2,384')
    fireEvent.click(screen.getByTestId('cal-ombriere-calculer'))
    await waitFor(() => expect(espions.pose).toHaveBeenCalledTimes(1))
    const { demande } = espions.pose.mock.calls[0][0]
    expect(demande.kits[0].module_long_m).toBe(2.384)
    expect(demande.kits[0].module_court_m).toBe(1.303)
    expect(demande.contour.map((p) => p[0])).toContain(1250.5)
  })
})
