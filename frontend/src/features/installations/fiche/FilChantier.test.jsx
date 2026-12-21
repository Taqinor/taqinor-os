// Nouveau fichier car : composant neuf
import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { reponseContrat } from '../../../test/fixtures/contractSamples'
import FilChantier from './FilChantier'

/* ACHT1201 — le fil servi est rendu tel quel, du plus récent au plus ancien. */
const fil = reponseContrat('installations', 'chantier_fil').data
const vide = reponseContrat('installations', 'chantier_fil', 'exemple_vide').data
const technicien = reponseContrat('installations', 'chantier_fil', 'exemple_technicien').data
const titres = () => within(screen.getByRole('list')).getAllByRole('listitem')
  .map((li) => li.querySelector('span + div > span').textContent)

describe('ACHT1201 — FilChantier', () => {
  it('ACHT1413 — une entrée photo rend ses vignettes servies (au plus quatre) ; les autres entrées aucune image', () => {
    render(<FilChantier fil={fil} />)
    const photo = fil.entrees.find((e) => e.genre === 'photo')
    const li = screen.getByText(photo.titre).closest('li')
    const images = within(li).getAllByRole('img')
    expect(images).toHaveLength(Math.min(4, photo.vignettes.length))
    expect(images[0]).toHaveAttribute('src', photo.vignettes[0].url)
    expect(within(screen.getByRole('list')).getAllByRole('img')).toHaveLength(images.length)
  })

  it('exemple_vide ⇒ phrase vide explicite, aucun compteur matériel inventé', () => {
    render(<FilChantier fil={vide} />)
    expect(screen.getByText(/Rien dans le fil pour l’instant/)).toBeInTheDocument()
    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.getByRole('button', { name: 'Matériel' })).toBeInTheDocument()
    expect(screen.queryByText('0 / 0')).toBeNull()
    expect(screen.queryByText(/plus ancienne/)).toBeNull()
  })

  it('exemple ⇒ entrées triées du plus récent au plus ancien, même servies dans le désordre', () => {
    const attendu = [...fil.entrees].sort((a, b) => Date.parse(b.date_heure) - Date.parse(a.date_heure)).map((e) => e.titre)
    render(<FilChantier fil={{ ...fil, entrees: [...fil.entrees].reverse() }} />)
    expect(titres()).toEqual(attendu)
    expect(titres()[0]).toBe(fil.entrees[0].titre)
  })

  it('date et heure lues dans la chaîne servie ; minuit local ⇒ pas d’heure', () => {
    const minuit = { ...fil.entrees[3], id: 'minuit', date_heure: '2026-12-01T00:00:00+01:00' }
    render(<FilChantier fil={{ ...fil, entrees: [fil.entrees[0], minuit] }} />)
    const [premiere, seconde] = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(premiere.firstChild.textContent).toBe('Mer. 1616:05')
    expect(seconde.firstChild.textContent).toBe('Mar. 1er')
  })

  it('détail et auteur sur la ligne grise ; compteurs servis ; la suite est un BOUTON qui demande la page 2', async () => {
    const onVoirPlus = vi.fn().mockResolvedValue(undefined)
    render(<FilChantier fil={fil} onVoirPlus={onVoirPlus} />)
    expect(screen.getByText('WhatsApp · lu, pas encore de réponse · par Salma')).toBeInTheDocument()
    expect(screen.getByText('par Reda')).toBeInTheDocument()
    expect(screen.getByText('14 / 14')).toBeInTheDocument()
    // Plus de texte mort « +7 plus anciennes » : un bouton, une seule fois.
    expect(screen.queryByText(`+${fil.suite} plus anciennes`)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: `Voir les ${fil.suite} entrées plus anciennes` }))
    expect(onVoirPlus).toHaveBeenCalledWith(2)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('page suivante en échec : refus dit en clair, le bouton reste là pour réessayer', async () => {
    const onVoirPlus = vi.fn().mockRejectedValue(new Error('réseau'))
    render(<FilChantier fil={{ ...fil, suite: 1 }} onVoirPlus={onVoirPlus} />)
    await userEvent.click(screen.getByRole('button', { name: 'Voir l’entrée plus ancienne' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Les entrées plus anciennes n’ont pas pu être chargées')
    expect(screen.getByRole('button', { name: 'Voir l’entrée plus ancienne' })).toBeEnabled()
  })

  it('le fil technicien ne contient aucun paiement : rien n’est ajouté', () => {
    render(<FilChantier fil={technicien} />)
    expect(titres()).toHaveLength(technicien.entrees.length)
    expect(screen.queryByText(/DH/)).toBeNull()
  })

  it('filtre Matériel ⇒ seules les entrées matériel ; un clic remonte le code', async () => {
    const onFiltre = vi.fn()
    render(<FilChantier fil={fil} filtre="materiel" onFiltre={onFiltre} />)
    expect(titres()).toEqual(fil.entrees.filter((e) => e.genre === 'materiel').map((e) => e.titre))
    await userEvent.click(screen.getByRole('button', { name: /Photos/ }))
    expect(onFiltre).toHaveBeenCalledWith('photos')
  })

  it('pastilles de la fiche (une seule rangée) : une pastille remonte son code, le fil reste entier', async () => {
    const onPastille = vi.fn()
    render(<FilChantier fil={fil} onPastille={onPastille} />)
    const nav = screen.getByRole('navigation', { name: 'Aller au détail du chantier' })
    const photos = within(nav).getByRole('button', { name: /Photos/ })
    expect(photos).not.toHaveAttribute('aria-pressed')
    await userEvent.click(photos)
    expect(onPastille).toHaveBeenCalledWith('photos')
    expect(titres()).toHaveLength(fil.entrees.length)
  })

  it('« Noter » passe le texte saisi au geste de note puis vide la zone', async () => {
    const onNoter = vi.fn().mockResolvedValue(undefined)
    render(<FilChantier fil={fil} onNoter={onNoter} />)
    const champ = screen.getByRole('textbox', { name: 'Écrire une note sur ce chantier' })
    await userEvent.type(champ, '  Client absent le matin ')
    await userEvent.click(screen.getByRole('button', { name: 'Noter' }))
    expect(onNoter).toHaveBeenCalledWith('Client absent le matin')
    expect(champ).toHaveValue('')
  })
})
