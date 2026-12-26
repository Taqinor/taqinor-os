// Nouveau fichier car : composant neuf
import { describe, it, expect, vi } from 'vitest'
import { cleanup, render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import BandeauChantier from './BandeauChantier'

/* ACHT1102 — le bandeau lit le contrat `chantier_pret_a_poser` (entete,
   retard) : le retard affiché est celui SERVI, jamais recalculé ici. */
const contrat = exempleContrat('installations', 'chantier_pret_a_poser')
const rendre = (props) => render(<MemoryRouter><BandeauChantier {...props} /></MemoryRouter>)

describe('ACHT1102 — BandeauChantier', () => {
  it('pose retour, titre et sous-ligne depuis l’en-tête servi', () => {
    rendre({ entete: contrat.entete, retard: contrat.retard })
    expect(screen.getByRole('link', { name: 'Retour aux chantiers' })).toHaveAttribute('href', '/chantiers')
    expect(screen.getByText(`${contrat.entete.client} — ${contrat.entete.ville}`)).toBeInTheDocument()
    expect(screen.getByText(`${contrat.entete.type_libelle} · ${contrat.entete.resume_materiel}`)).toBeInTheDocument()
  })

  it.each([['Industriel / Commercial', 'Industrie'], ['Agricole (pompage)', 'Pompage agricole'], ['commercial', 'Commerce']])(
    'type « %s » : le mot de la maquette, comme sur la carte (« %s »)', (type_libelle, dit) => {
      rendre({ entete: { ...contrat.entete, type_libelle }, retard: contrat.retard })
      expect(screen.getByText(`${dit} · ${contrat.entete.resume_materiel}`)).toBeInTheDocument()
    })

  it("dit « À l'heure » quand le serveur le dit", () => {
    expect(contrat.retard.en_retard).toBe(false)
    rendre({ entete: contrat.entete, retard: contrat.retard })
    expect(screen.getByText("À l'heure")).toBeInTheDocument()
  })

  it('dit « En retard de N jours » avec le nombre de jours SERVI, sans rien recalculer', () => {
    const { jours_retard: jours } = exempleContrat('installations', 'chantiers_synthese').retards[0]
    rendre({ entete: contrat.entete, retard: { ...contrat.retard, en_retard: true, jours } })
    expect(screen.getByText(`En retard de ${jours} jours`)).toBeInTheDocument()
    expect(screen.queryByText("À l'heure")).toBeNull()
  })

  it('ligne d’état fournie : elle remplace le délai ; « Annulé » passe devant', () => {
    rendre({ entete: contrat.entete, retard: contrat.retard, etat: <span>Acompte attendu</span> })
    expect(screen.getByText('Acompte attendu')).toBeInTheDocument()
    expect(screen.queryByText("À l'heure")).toBeNull()
    cleanup()
    rendre({ entete: contrat.entete, retard: contrat.retard, annule: true, etat: <span>Acompte attendu</span> })
    expect(screen.getByText('Annulé')).toBeInTheDocument()
    expect(screen.queryByText('Acompte attendu')).toBeNull()
  })

  it('sans retard servi ni en-tête : « à renseigner », jamais un état inventé', () => {
    const vide = exempleContrat('installations', 'chantier_pret_a_poser', 'exemple_vide')
    rendre({ entete: vide.entete ?? null, retard: null })
    expect(screen.getByText('Délai : à renseigner')).toBeInTheDocument()
    expect(screen.queryByText("À l'heure")).toBeNull()
    expect(screen.queryByText(/En retard/)).toBeNull()
  })

  it('« Ce que voit le client » n’existe que si le geste est fourni', () => {
    const { unmount } = rendre({ entete: contrat.entete, retard: contrat.retard })
    expect(screen.queryByRole('button', { name: 'Ce que voit le client' })).toBeNull()
    unmount()
    const onApercuClient = vi.fn()
    rendre({ entete: contrat.entete, retard: contrat.retard, onApercuClient })
    fireEvent.click(screen.getByRole('button', { name: 'Ce que voit le client' }))
    expect(onApercuClient).toHaveBeenCalledTimes(1)
  })

  it('le menu « … » liste les gestes de pied passés et les déclenche', () => {
    const annuler = vi.fn()
    const gestes = [
      { cle: 'annuler', libelle: 'Annuler le chantier', onClick: annuler },
      { cle: 'supprimer', libelle: 'Supprimer', onClick: vi.fn() },
      { cle: 'fermer', libelle: 'Fermer', onClick: vi.fn() },
    ]
    rendre({ entete: contrat.entete, retard: contrat.retard, gestes })
    const bouton = screen.getByRole('button', { name: 'Autres actions : annuler le chantier, supprimer, fermer' })
    expect(bouton).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(bouton)
    const menu = screen.getByRole('list', { name: 'Autres actions' })
    expect(within(menu).getAllByRole('button').map((b) => b.textContent)).toEqual(gestes.map((g) => g.libelle))
    fireEvent.click(within(menu).getByRole('button', { name: 'Annuler le chantier' }))
    expect(annuler).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('list', { name: 'Autres actions' })).toBeNull()
  })

  it('Échap menu ouvert ferme le seul menu et rend le focus ; le suivant passe au dialogue', () => {
    const dialogue = vi.fn()
    const ecouteur = (e) => { if (e.key === 'Escape') dialogue() }
    document.addEventListener('keydown', ecouteur, true)
    try {
      rendre({ entete: contrat.entete, retard: contrat.retard, gestes: [{ cle: 'fermer', libelle: 'Fermer', onClick: vi.fn() }] })
      const bouton = screen.getByRole('button', { name: 'Autres actions : fermer' })
      fireEvent.click(bouton)
      const geste = within(screen.getByRole('list', { name: 'Autres actions' })).getByRole('button', { name: 'Fermer' })
      geste.focus()
      // `false` : l'évènement a été annulé (preventDefault).
      expect(fireEvent.keyDown(geste, { key: 'Escape' })).toBe(false)
      expect(dialogue).not.toHaveBeenCalled()
      expect(screen.queryByRole('list', { name: 'Autres actions' })).toBeNull()
      expect(bouton).toHaveFocus()
      expect(fireEvent.keyDown(bouton, { key: 'Escape' })).toBe(true)
      expect(dialogue).toHaveBeenCalledTimes(1)
    } finally {
      document.removeEventListener('keydown', ecouteur, true)
    }
  })

  it('annulé : pastille « Annulé » à la place du délai', () => {
    rendre({ entete: contrat.entete, retard: contrat.retard, annule: true })
    expect(screen.getByText('Annulé')).toBeInTheDocument()
    expect(screen.queryByText("À l'heure")).toBeNull()
  })
  // C10 (rejeu direct, 390 px) — l'en-tête ne s'écrase plus dans une colonne
  // de 90 px : au téléphone il passe sur deux lignes, le titre sur toute la
  // largeur (à côté du retour), les actions dessous. jsdom ne met rien en
  // page : on lit la règle CSS livrée, au même point de rupture que la frise.
  it('C10 — au téléphone, deux lignes : titre pleine largeur, actions dessous', async () => {
    const { readFileSync } = await import('node:fs')
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/chantiers/61-coque.css`, 'utf8')
    const blocs = [...css.matchAll(/@media \(max-width: 767px\) \{([\s\S]*?)\n\}/g)].map((m) => m[1])
    const bandeau = blocs.find((b) => b.includes('.ch-bandeau '))
    expect(bandeau).toBeTruthy()
    expect(bandeau).toMatch(/\.ch-bandeau \{[^}]*flex-wrap: wrap/)
    expect(bandeau).toMatch(/\.ch-bandeau__titres \{[^}]*flex: 1 1 0/)
    expect(bandeau).toMatch(/\.ch-bandeau__espace \{[^}]*flex-basis: 100%/)
    // Ordre DOM : retour, titres, puis les actions (elles passent dessous).
    const { container } = rendre({ entete: contrat.entete, retard: contrat.retard, onApercuClient: () => {} })
    const enfants = [...container.querySelector('.ch-bandeau').children].map((e) => e.className)
    expect(enfants.indexOf('ch-bandeau__titres')).toBeLessThan(enfants.indexOf('ch-bandeau__espace'))
  })
})
