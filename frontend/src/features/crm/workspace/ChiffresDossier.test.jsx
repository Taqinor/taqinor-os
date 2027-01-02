// Nouveau fichier car : ChiffresDossier est un composant neuf ; la conception du lead y est simulée pour tout le
// fichier.
// L5F-260 — les trois chiffres du dossier : même source que leur bloc, aucun calcul à l'écran, jamais 0.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'

vi.mock('./useConceptionLead', () => ({ default: vi.fn() }))

import useConceptionLead from './useConceptionLead'
import ChiffresDossier, { ResumeDevis } from './ChiffresDossier'
import { formatKwc, formatNumber } from '../../../lib/format'
import { libelleStatutDevis } from '../../ventes/devisStatuts'
import { devisRetenu } from '../stages'

const conception = {
  etat: 'complet', option_retenue: 'avec', livrabilite: { option: 'avec' },
  valeurs: {
    sans: { nb_panneaux: { valeur: 8 }, puissance_kwc: { valeur: 4.56 } },
    avec: { nb_panneaux: { valeur: 10 }, puissance_kwc: { valeur: 5.7 } },
  },
}
const lire = (donnees, statut = 'ok') => useConceptionLead.mockReturnValue({ statut, donnees })
const etat = (server = {}, draft = {}) => ({ server: { id: 7, date_creation: '2026-11-02T10:00:00+01:00', ...server }, draft })
const chiffre = (nom) => screen.getByTestId(`chiffre-${nom}`)
const norm = (s) => s.replace(/\s+/g, ' ').trim()

beforeEach(() => lire(conception))
afterEach(cleanup)

describe('ChiffresDossier — sources', () => {
  it('facture : le champ facture_hiver de la fiche, brouillon compris (comme la section Énergie)', () => {
    render(<ChiffresDossier state={etat({ facture_hiver: '900.00' }, { facture_hiver: '1150.00' })} />)
    expect(norm(chiffre('facture').textContent)).toBe(norm(`Facture mensuelle${formatNumber(1150, { maxDecimals: 2 })} MAD / mois`))
  })

  it('puissance et panneaux : la conception du lead (magasin partagé), option retenue', () => {
    render(<ChiffresDossier state={etat({ batterie_souhaitee: 'avec' })} />)
    expect(useConceptionLead).toHaveBeenCalledWith(7, { creeLe: '2026-11-02T10:00:00+01:00' })
    expect(norm(chiffre('puissance').textContent)).toBe(norm(`Puissance, avec batterie${formatKwc(5.7)}, 10 panneaux`))
  })

  it('L5F-229 : le chiffre dit de quelle option il s’agit seulement quand il y en a deux', () => {
    lire({ ...conception, livrabilite: { option: 'sans' } })
    render(<ChiffresDossier state={etat({ batterie_souhaitee: 'sans' })} />)
    expect(norm(chiffre('puissance').textContent)).toContain('Puissance, sans batterie')
    cleanup()
    lire({ etat: 'complet', valeurs: { sans: conception.valeurs.sans } })
    render(<ChiffresDossier state={etat()} />)
    expect(norm(chiffre('puissance').textContent)).not.toContain('batterie')
  })

  it('N2 : l’option ACCEPTÉE du devis retenu commande le chiffre, quoi que dise la conception', () => {
    const devis = [{ id: 1, statut: 'accepte', retenu: true, option_acceptee: 'sans_batterie' }]
    render(<ChiffresDossier state={etat({ batterie_souhaitee: 'avec', devis })} />)
    expect(norm(chiffre('puissance').textContent)).toBe(norm(`Puissance, sans batterie${formatKwc(4.56)}, 8 panneaux`))
  })

  it.each(['', 'les_deux'])('n° 13 : souhait de batterie « %s », rien d’accepté — les deux puissances, aucune choisie', (souhait) => {
    render(<ChiffresDossier state={etat({ batterie_souhaitee: souhait })} />)
    expect(norm(chiffre('puissance').textContent))
      .toBe(norm(`Puissance, sans ou avec batterie${formatNumber(4.56, { maxDecimals: 2 })} ou ${formatNumber(5.7, { maxDecimals: 2 })} kWc`))
    cleanup()
    render(<ResumeDevis server={{ id: 7, batterie_souhaitee: souhait }} />)
    expect(norm(document.body.textContent))
      .toBe(norm(`${formatNumber(4.56, { maxDecimals: 2 })} ou ${formatNumber(5.7, { maxDecimals: 2 })} kWc`))
  })

  // Essai 5 — lead sorti de « Signé » après un changement de facture : le haut disait « 12,15 ou 14,3 kWc », le seul
  // devis, envoyé, portait 7,87 kWc ; l'explication n'était que plus bas, dans « Conception ».
  it('devis retenu non accepté d’une autre puissance : elle est dite à côté du chiffre, avec son statut', () => {
    const devis = [{ id: 31, statut: 'envoye', retenu: true }]
    render(<ChiffresDossier state={etat({ devis, conception: { devis: { id: 31, statut: 'envoye', kwc: 7.87 } } })} />)
    expect(norm(screen.getByTestId('chiffre-puissance-devis').textContent))
      .toBe(norm(`devis envoyé : ${formatNumber(7.87, { maxDecimals: 2 })} kWc`))
  })

  it.each([
    ['même puissance que l’une des deux montrées', { devis: [{ id: 31, statut: 'envoye', retenu: true }], conception: { devis: { id: 31, statut: 'envoye', kwc: 5.7 } } }],
    ['puissance du devis non servie', { devis: [{ id: 31, statut: 'envoye', retenu: true }], conception: { devis: { id: 31, statut: 'envoye', kwc: null } } }],
    ['la conception sert un autre devis que le retenu', { devis: [{ id: 31, statut: 'envoye', retenu: true }], conception: { devis: { id: 40, statut: 'brouillon', kwc: 7.87 } } }],
    ['aucun devis', {}],
  ])('%s : rien n’est ajouté', (_cas, server) => {
    render(<ChiffresDossier state={etat(server)} />)
    expect(screen.queryByTestId('chiffre-puissance-devis')).toBeNull()
  })

  // D1 — lead signé : la puissance est celle du devis accepté servi par la fiche (`conception.devis`), jamais celle de
  // la conception recalculée depuis (les panneaux de celle-ci ne sont pas ceux du devis : omis).
  it('L5F-260 : devis accepté servi avec sa puissance — c’est elle qui s’affiche, même pendant un calcul', () => {
    const devis = [{ id: 2, statut: 'brouillon' }, { id: 1, statut: 'accepte', retenu: true, option_acceptee: 'sans_batterie' }]
    const signe = { devis, conception: { kwc: 14.3, devis: { id: 1, statut: 'accepte', kwc: 7.87 } } }
    for (const lecture of [conception, null]) {
      lire(lecture, lecture ? 'charge' : 'attente')
      render(<ChiffresDossier state={etat(signe)} />)
      // La fiche ne sert pas l'option comptée dans ce kWc : le devis accepté « sans batterie » ne la nomme pas.
      expect(norm(chiffre('puissance').textContent)).toBe(norm(`Puissance${formatKwc(7.87)}`))
      cleanup()
    }
    render(<ResumeDevis server={{ id: 7, ...signe }} />)
    expect(norm(document.body.textContent)).toContain(norm(formatKwc(7.87)))
    cleanup()
    lire(conception)
    render(<ChiffresDossier state={etat({ devis, conception: { devis: { id: 1, statut: 'accepte', kwc: null } } })} />)
    expect(norm(chiffre('puissance').textContent)).toBe('PuissanceIndisponible')
  })

  it('devis : lead.devis, le devis retenu et son libellé de statut', () => {
    const server = { devis: [
      { id: 1, statut: 'refuse' },
      { id: 2, statut: 'brouillon', retenu: true },
      { id: 3, statut: 'brouillon', is_active: false },
    ] }
    render(<ChiffresDossier state={etat(server)} />)
    expect(devisRetenu(server).id).toBe(2)
    expect(norm(chiffre('devis').textContent)).toBe('Devis2 dont 1 en brouillon')
    cleanup()
    render(<ChiffresDossier state={etat({ devis: [{ id: 1, statut: 'envoye' }, { id: 2, statut: 'envoye' }] })} />)
    expect(norm(chiffre('devis').textContent)).toBe(`Devis2 ${libelleStatutDevis('envoye').toLowerCase()}s`)
  })

  it('tous les devis refusés : ils sont dits refusés', () => {
    render(<ChiffresDossier state={etat({ devis: [{ id: 1, statut: 'refuse' }] })} />)
    expect(norm(chiffre('devis').textContent)).toBe('Devis1 refusé')
  })
})

describe('ChiffresDossier — valeurs absentes', () => {
  it('« Ajouter » ou « Aucun », jamais 0', () => {
    lire(null, 'vide')
    const ajouter = vi.fn()
    render(<ChiffresDossier state={etat({ facture_hiver: '0.00', devis: [] })} onAjouterFacture={ajouter} />)
    fireEvent.click(within(chiffre('facture')).getByRole('button', { name: /Ajouter/ }))
    expect(ajouter).toHaveBeenCalledTimes(1)
    expect(chiffre('puissance').textContent).toContain('Aucun')
    expect(chiffre('devis').textContent).toContain('Aucun')
    expect(screen.getByTestId('chiffres-dossier').textContent).not.toMatch(/\b0\b/)
  })

  it('conception en calcul, en panne ou refusée : dite, sans chiffre', () => {
    for (const [statut, donnees, texte] of [
      ['attente', null, 'En calcul'], ['charge', null, '…'], ['erreur', null, 'Indisponible'],
      ['ok', { etat: 'refus', valeurs: {} }, 'Aucun'],
    ]) {
      lire(donnees, statut)
      render(<ChiffresDossier state={etat()} />)
      expect(norm(chiffre('puissance').textContent)).toBe(`Puissance${texte}`)
      cleanup()
    }
  })

  // Le serveur sert l'ancienne version avec `perimee: true` tant que le recalcul n'a pas rendu la nouvelle.
  it('conception périmée (facture changée) : la puissance est dite ancienne, recalcul en cours', () => {
    lire({ ...conception, perimee: true })
    render(<ChiffresDossier state={etat()} />)
    expect(norm(chiffre('puissance').textContent)).toContain('ancien chiffre, recalcul en cours…')
    cleanup()
    lire({ ...conception, perimee: false })
    render(<ChiffresDossier state={etat()} />)
    expect(norm(chiffre('puissance').textContent)).not.toContain('recalcul')
  })

  it('la ligne « Devis et conception » du téléphone le dit aussi', () => {
    lire({ ...conception, perimee: true })
    const { container } = render(<ResumeDevis server={etat({ batterie_souhaitee: 'avec' }).server} />)
    expect(norm(container.textContent)).toBe(norm(`${formatKwc(5.7)} (recalcul en cours)`))
  })

  it('aucun prix d’achat ni marge', () => {
    render(<ChiffresDossier state={etat({ devis: [{ id: 1, statut: 'brouillon', prix_achat: 4242, marge: 31 }] })} />)
    expect(screen.getByTestId('chiffres-dossier').textContent).not.toMatch(/4242|31|marge|achat/i)
  })
})

describe('ChiffresDossier — gestes', () => {
  it('appellent leurs fonctions', () => {
    const p = { onDevisAuto: vi.fn(), onCalepinage: vi.fn(), onOuvrirDevis: vi.fn() }
    render(<ChiffresDossier state={etat({ devis: [{ id: 1, statut: 'brouillon' }] })} {...p} />)
    fireEvent.click(screen.getByRole('button', { name: 'Devis automatique' }))
    fireEvent.click(screen.getByRole('button', { name: 'Calepinage' }))
    fireEvent.click(within(chiffre('devis')).getByRole('button'))
    expect([p.onDevisAuto, p.onCalepinage, p.onOuvrirDevis].map((f) => f.mock.calls.length)).toEqual([1, 1, 1])
  })

  it('un refus rend le bouton inactif et dit la raison', () => {
    const p = { onDevisAuto: vi.fn(), onCalepinage: vi.fn() }
    render(<ChiffresDossier state={etat()} {...p} devisAutoRefus="Renseignez la facture du lead." calepinageRefus="Lecture seule." />)
    for (const [nom, raison] of [['Devis automatique', 'Renseignez la facture du lead.'], ['Calepinage', 'Lecture seule.']]) {
      const bouton = screen.getByRole('button', { name: nom })
      expect(bouton.disabled).toBe(true)
      expect(document.getElementById(bouton.getAttribute('aria-describedby')).textContent).toBe(raison)
      fireEvent.click(bouton)
    }
    expect(p.onDevisAuto).not.toHaveBeenCalled()
    expect(p.onCalepinage).not.toHaveBeenCalled()
  })

  it('un lead d’exemple n’a pas de bouton Calepinage (comme le rail)', () => {
    render(<ChiffresDossier state={etat({ exemple: true })} />)
    expect(screen.queryByRole('button', { name: 'Calepinage' })).toBeNull()
  })
})

// L5F-240 — au téléphone, la ligne « Devis et conception » se résume comme la maquette : « 5,7 kWc · 1 brouillon ».
const texte = (server) => render(<ResumeDevis server={{ id: 7, batterie_souhaitee: 'avec', ...server }} />).container.textContent.replace(/\s+/g, ' ')
const attendu = (s) => s.replace(/\s+/g, ' ')

describe('ResumeDevis — la ligne « Devis et conception » du téléphone', () => {
  it('puissance de la conception, puis les devis du statut retenu', () => {
    expect(texte({ devis: [{ id: 1, statut: 'brouillon' }] })).toBe(attendu(`${formatKwc(5.7)} · 1 brouillon`))
    cleanup()
    expect(texte({ devis: [{ id: 1, statut: 'envoye' }, { id: 2, statut: 'envoye' }] })).toBe(attendu(`${formatKwc(5.7)} · 2 envoyés`))
  })

  it('le nombre et « kWc » ne se séparent pas au retour à la ligne', () => {
    const { container } = render(<ResumeDevis server={{ id: 7, batterie_souhaitee: 'avec', devis: [] }} />)
    expect(container.textContent).toContain('\u00a0kWc')
  })

  it('sans conception ni devis : « Aucun », jamais un chiffre inventé', () => {
    lire(null, 'vide')
    expect(texte({ devis: [] })).toBe('Aucun')
  })
})
