import { describe, it, expect } from 'vitest'
import { screen, cleanup, waitFor, fireEvent, within } from '@testing-library/react'
import { api, preparer, appliquerFeuille, style, renderPage, droits, lot3, servir } from '../../test/planificationSemaineHarness'
import userEvent from '@testing-library/user-event'
import { reponseContrat } from '../../test/fixtures/contractSamples'

/* « Planning » (`/planification`) — les cartes « À placer » : ce qui se glisse, ce qui attend, ce qui avertit. */

preparer()

describe('PlanificationPage — Planning de la semaine : à placer', () => {
  it('ACHT1404 écart 5 · « À placer » : poignée sur la carte prête, cadenas sur celle qui attend, phrase « Glissez… » quand une carte se glisse', async () => {
    const { data } = reponseContrat('installations', 'chantiers_planning_semaine')
    const sansPrete = JSON.parse(JSON.stringify(data))
    sansPrete.a_placer = sansPrete.a_placer.filter((p) => !p.prete)
    api.getPlanningSemaine.mockResolvedValue({ data: sansPrete })
    renderPage('responsable', droits)
    // Relecture du 24/12 (G8) : aucune carte ne se glisse, la phrase ne le promet donc pas.
    await screen.findByText('Semaine du 21 décembre')
    expect(screen.queryByText('Glissez une carte sur un jour libre de la grille.')).toBeNull()
    expect(screen.getByText('prêts à poser, sans date')).toBeInTheDocument()
    const attente = screen.getByText('Boulangerie Nour — Salé').closest('.pl-placer__item')
    expect(attente.querySelector('.pl-placer__cadenas')).not.toBeNull()
    expect(attente.querySelector('.pl-placer__poignee')).toBeNull()
    expect(attente).toHaveAttribute('aria-disabled', 'true')
    cleanup()
    api.getPlanningSemaine.mockResolvedValue({ data })
    renderPage('responsable', droits)
    const prete = (await screen.findByText('Villa Idrissi — Mohammedia')).closest('.pl-placer__item')
    expect(prete.querySelector('.pl-placer__poignee')).not.toBeNull()
    expect(prete.querySelector('.pl-placer__cadenas')).toBeNull()
    // La poignée précède le texte, comme la maquette (icône à gauche).
    expect(prete.firstElementChild).toHaveClass('pl-placer__poignee')
  })

  it('tour 2 (6) · « À placer » dit le nombre de panneaux dès qu’il est servi', async () => {
    const d = lot3()
    d.a_placer[0].nb_panneaux = 10
    servir(d)
    renderPage('responsable', droits)
    const [avec, sans] = (await screen.findAllByText(/kWc$/, { selector: '.pl-placer__detail' })).map((e) => e.textContent)
    expect(avec).toMatch(/^10 panneaux · 5,8/)
    expect(sans).not.toContain('panneau')
  })

  it('tour 3 (E2, G9) · « À placer » en 13 px, et la petite fenêtre de retrait garde sa marge haute', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    appliquerFeuille()
    const item = document.querySelector('.pl-placer__item')
    expect(style(item.querySelector('.pl-placer__detail')).fontSize).toBe('13px')
    expect(style(document.querySelector('.pl-placer .pl-cote__titre span')).fontFamily).toMatch(/Hanken Grotesk/)
    await userEvent.click(screen.getAllByRole('button', { name: /^Retirer l’indisponibilité/ })[0])
    const fenetre = await screen.findByRole('alertdialog')
    expect(fenetre).toHaveClass('chantiers-v2', 'pl-dialogue')
  })

  it('tour 5 (F1) · « Charge de la semaine » ne descend plus : la colonne fait la fenêtre, « À placer » défile', async () => {
    const d = lot3()
    d.conflits = [21, 22, 23, 24, 25].map((n) => ({ ...d.conflits[0], date: `2026-12-${n}`, conflit_id: `c${n}`, remede: n === 21 ? d.conflits[0].remede : null }))
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    appliquerFeuille()
    const [cote, placer, charge] = ['.pl-cote', '.pl-placer', '.pl-charge'].map((x) => document.querySelector(x))
    expect(style(cote).height).toBe('calc(100vh - 104px)')
    expect(style(placer).overflowY).toBe('auto')
    expect([style(placer).flexGrow, style(placer).flexShrink, style(charge).flexGrow, style(charge).flexShrink]).toEqual(['1', '1', '0', '0'])
    // Cinq conflits : trois dits, les autres comptés, le panneau ne pousse pas la charge.
    const panneau = document.querySelector('.pl-conflit')
    expect(within(panneau).getAllByText(/^Aussi : /)).toHaveLength(2)
    expect(panneau).toHaveTextContent('Et 2 autres, encadrés en rouge dans la grille.')
  })

  it('tour 3 · « À placer » : les panneaux non servis se lisent sur la fiche du chantier', async () => {
    api.getInstallation.mockImplementation((id) => (id === '102' ? Promise.resolve({ data: { entete: { resume_materiel: '10 panneaux · 5,8 kWc · 1 onduleur 5 kW' } } }) : Promise.reject(new Error('non lue'))))
    renderPage('responsable', droits)
    expect(await screen.findByText(/^10 panneaux · 5,8/, { selector: '.pl-placer__detail' })).toBeInTheDocument()
    expect(screen.getByText(/^16/, { selector: '.pl-placer__detail' })).not.toHaveTextContent('panneau')
  })

  // Tour 6 (M2) — le dossier réseau manque : la carte se glisse quand même.
  const sansDossier = (fiche) => {
    const d = lot3()
    const p = { ...d.a_placer.find((x) => x.prete), prete: false, prete_libelle: null, manques: ['dossier_82_21'] }
    d.a_placer = [{ ...d.a_placer.find((x) => !x.prete), manques: ['acompte', 'dossier_82_21'] }, p]
    servir(d)
    api.getInstallation.mockImplementation((id) => (String(id) === String(p.installation_id) ? fiche : Promise.reject(new Error('non lue'))))
    return p
  }
  const point = (valeur) => ({ pret_a_poser: { points: [{ cle: 'dossier_82_21', ok: false, valeur }] } })

  it.each([
    ['« Non concerné » n’est jamais un manque', { regime_8221: 'non_concerne', ...point('à renseigner') }, null],
    ['à renseigner', { regime_8221: 'declaration', ...point('à renseigner') }, 'Dossier réseau à renseigner'],
    ['à déposer', { regime_8221: 'non_concerne', ...point('Dossier requis non approuvé (À déposer).') }, 'Dossier réseau : à déposer'],
  ])('tour 6 (M2) · dossier réseau %s : la carte « À placer » reste glissable', async (_nom, chantier, dit) => {
    const p = sansDossier(Promise.resolve({ data: chantier }))
    renderPage('responsable', droits)
    const carte = (await screen.findByText((t) => t.startsWith(p.client), { selector: '.pl-placer__titre' })).closest('.pl-placer__item')
    expect(carte).toHaveAttribute('draggable', 'true')
    expect(carte).toHaveTextContent('Prête : matériel et acompte en règle')
    // Posable d'abord : la carte qui se glisse est la première vue.
    expect(document.querySelector('.pl-placer__item')).toBe(carte)
    expect(document.querySelectorAll('.pl-placer__item')[1]).toHaveTextContent("Attend l'acompte")
    await waitFor(() => expect(api.getInstallation).toHaveBeenCalledTimes(2))
    if (dit) expect(await within(carte).findByRole('link', { name: `${dit} : ouvrir la fiche de ${p.client}` })).toHaveAttribute('href', `/chantiers?id=${p.installation_id}`)
    else expect(carte).not.toHaveTextContent('Dossier réseau')
    fireEvent.drop(document.querySelector('.pl-case[data-jour="2026-12-26"]'), { dataTransfer: { getData: () => String(p.installation_id) } })
    expect(await screen.findByText(`Planifier la pose · ${p.client}`)).toBeInTheDocument()
    expect(screen.getByLabelText('Date de pose')).toHaveValue('2026-12-26')
  })
})
