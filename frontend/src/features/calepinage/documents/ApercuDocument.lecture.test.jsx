/* Lot 69 — la première page non lue se dit, avec « Réessayer » ; un refus 4xx du serveur garde le seul modèle de page (R52). */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import ApercuDocument from './ApercuDocument'

afterEach(cleanup)

const carte = { cle: 'rapport_etude', vignette: 'rapport_etude', titre: 'Rapport d’étude', apercu: 'html', disponible: true }
const rendre = (chargerHtml, c = carte) => render(
  <ApercuDocument carte={c} enCours={false} onApercu={() => {}} onTelecharger={() => {}} chargerHtml={chargerHtml}
    chargerPdf={chargerHtml} />,
)

describe('ApercuDocument — lecture en échec', () => {
  it.each([['html', carte], ['pdf', { ...carte, apercu: 'pdf' }]])('%s : dit l’échec, « Réessayer » relit', async (_n, c) => {
    const lire = vi.fn().mockRejectedValueOnce(new Error('réseau')).mockResolvedValue(null)
    rendre(lire, c)
    expect(await screen.findByTestId('cal-docs-apercu-illisible')).toHaveTextContent('La première page n’a pas pu être lue')
    expect(screen.getByTestId('cal-docs-colonne-legende')).toHaveTextContent('Modèle de page de ce document')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await vi.waitFor(() => expect(screen.queryByTestId('cal-docs-apercu-illisible')).toBeNull())
    expect(lire).toHaveBeenCalledTimes(2)
  })

  it('un refus du serveur (4xx) : le modèle de page seul (R52)', async () => {
    const lire = vi.fn().mockRejectedValue({ response: { status: 422 } })
    rendre(lire)
    await vi.waitFor(() => expect(lire).toHaveBeenCalled())
    await Promise.resolve()
    expect(screen.queryByTestId('cal-docs-apercu-illisible')).toBeNull()
  })
})
