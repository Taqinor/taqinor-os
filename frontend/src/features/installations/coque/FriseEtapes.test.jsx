// Nouveau fichier car : composant neuf
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { INSTALLATION_STATUSES, applyStatutConfig, statusLabel } from '../statuses'
import FriseEtapes from './FriseEtapes'

/* ACHT1103 — la frise suit statuses.js (ordre, libellés) et n'affiche sous
   chaque étape que ce que le contrat `chantier_pret_a_poser` sert. */
const contrat = exempleContrat('installations', 'chantier_pret_a_poser')
const statutIci = contrat.frise.find((e) => e.etat === 'ici').cle
const etapes = () => within(screen.getByRole('list')).getAllByRole('listitem')

afterEach(() => applyStatutConfig(null))

describe('ACHT1103 — FriseEtapes', () => {
  it('pose les sept étapes dans l’ordre et avec les libellés de statuses.js', () => {
    render(<FriseEtapes statut={statutIci} frise={contrat.frise} />)
    expect(etapes()).toHaveLength(INSTALLATION_STATUSES.length)
    etapes().forEach((li, i) => expect(li).toHaveTextContent(statusLabel(INSTALLATION_STATUSES[i])))
  })

  it('un libellé changé dans la configuration des statuts change la frise (aucun libellé recopié)', () => {
    applyStatutConfig([{ cle: 'planifie', libelle: 'Pose calée' }])
    render(<FriseEtapes statut="planifie" frise={contrat.frise} />)
    expect(etapes()[2]).toHaveTextContent('Pose calée')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Pose calée')
  })

  it('planifié : deux étapes faites, la troisième « Vous êtes ici », le reste à venir', () => {
    render(<FriseEtapes statut="planifie" frise={contrat.frise} />)
    const li = etapes()
    expect(li.map((e) => e.dataset.etat)).toEqual(['fait', 'fait', 'ici', 'a_venir', 'a_venir', 'a_venir', 'a_venir'])
    expect(li[2]).toHaveAttribute('aria-current', 'step')
    expect(li[2]).toHaveTextContent('Vous êtes ici')
    expect(li[0]).toHaveTextContent('étape faite')
    expect(li[3]).toHaveTextContent('étape à venir')
    // Maquette : aucune coche ; l'état se lit par le texte, pas par un pictogramme vert.
    expect(document.querySelector('.ch-frise__etapes svg')).toBeNull()
    expect(screen.getByText(`étape 3 sur ${INSTALLATION_STATUSES.length}`)).toBeInTheDocument()
  })

  it('sous chaque étape : date et mention servies ; étape faite sans l’une ni l’autre : « à renseigner » pour Signé, « date non notée » ailleurs', () => {
    const sans = (cle) => contrat.frise.map((e) => (e.cle === cle ? { ...e, date: null, mention: null } : e))
    const { unmount } = render(<FriseEtapes statut="planifie" frise={sans('materiel_commande')} />)
    expect(etapes()[1].querySelector('.ch-frise__date').textContent).toBe('date non notée')
    unmount()
    const sansSignature = sans('signe')
    render(<FriseEtapes statut="planifie" frise={sansSignature} />)
    const dates = etapes().map((li) => li.querySelector('.ch-frise__date').textContent)
    const commande = contrat.frise.find((e) => e.cle === 'materiel_commande')
    expect(dates[0]).toBe('à renseigner')
    expect(dates[1]).toContain(commande.mention)
    expect(dates[1]).toMatch(new RegExp(`^${Number(commande.date.slice(8, 10))} `))
    const enCours = contrat.frise.find((e) => e.cle === 'en_cours')
    expect(dates[3]).toBe(enCours.mention ?? '')
  })

  it('sans frise servie : les étapes restent, aucune date inventée', () => {
    render(<FriseEtapes statut="planifie" />)
    expect(etapes().filter((li) => li.dataset.etat !== 'ici').map((li) => li.querySelector('.ch-frise__date').textContent))
      .toEqual(Array(INSTALLATION_STATUSES.length - 1).fill(''))
  })

  it('annulé : frise grisée et pastille « Annulé »', () => {
    render(<FriseEtapes statut="planifie" frise={contrat.frise} annule />)
    expect(screen.getByText('Annulé')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Où en est ce chantier' })).toHaveAttribute('data-annule', 'oui')
  })

  it('affichage seul : aucun bouton ni lien pour avancer', () => {
    render(<FriseEtapes statut="planifie" frise={contrat.frise} />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it.each([[null, 'date à fixer'], ['2026-12-28', 'à venir']])('F-12 — « Planifié » à venir n’est jamais nu (pose le %s : « %s »)', (date, attendu) => {
    const frise = contrat.frise.map((e) => (e.cle === 'planifie' ? { ...e, etat: 'a_venir', date: null, mention: null }
      : e.cle === 'en_cours' ? { ...e, date } : e))
    render(<FriseEtapes statut="materiel_commande" frise={frise} />)
    expect(etapes()[2].querySelector('.ch-frise__date').textContent).toBe(attendu)
  })
})
