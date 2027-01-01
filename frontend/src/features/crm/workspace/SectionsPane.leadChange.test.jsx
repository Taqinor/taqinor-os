import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { initState } from './draftCore'
import SectionsPane from './SectionsPane'
import { nettoyerSectionsPane, sectionsPaneBase } from '../../../test/sectionsPaneSetup'
import { documentContrat } from '../../../test/fixtures/contractSamples'

/* CRX36 — ce qui est ouvert est recalculé au CHANGEMENT DE LEAD, plus seulement au montage :
   le workspace ne se démonte PAS d'un lead à l'autre. Les groupes de « Le reste de la fiche »
   s'ouvrent tous fermés ; l'ouverture faite sur le lead A ne se reporte pas sur le lead B.
   L'oracle : l'état obtenu par RE-RENDU est celui d'un MONTAGE NEUF. */

vi.mock('../../../hooks/useDuplicateCheck', () => ({ useDuplicateCheck: () => [] }))
vi.mock('../useCanaux', () => ({ default: () => ({ labels: {} }) }))
vi.mock('../../../components/AssigneePicker', () => ({ default: () => <div data-testid="assignee" /> }))
vi.mock('../../../components/CustomFieldsInput', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/AppointmentBooker', () => ({ default: () => <div data-testid="booker" /> }))

afterEach(nettoyerSectionsPane)

const base = sectionsPaneBase('edit')

// Lead A : richement renseigné. Lead B : quasi vide. Deux profils opposés,
// donc deux replis automatiques différents, quels que soient les identifiants
// de sections du registre.
const leadRempli = {
  id: 1,
  nom: 'Bennani', prenom: 'Amina',
  telephone: '0612345678', whatsapp: '0612345678',
  email: 'amina@exemple.ma', adresse: '12 rue X', ville: 'Casablanca',
  gps_lat: 33.5, gps_lng: -7.6,
  facture_hiver: 3500, tranche_onee: 'T3',
  type_toiture: 'terrasse_beton', surface_toiture_m2: 120,
  orientation: 'sud', ombrage: 'aucun',
  visite_notes: 'Toiture accessible', visite_effectuee: true,
  note: 'Client pressé',
}
const leadVide = { id: 2, nom: 'Sans données' }

const etat = (lead) => initState({ lead, mode: 'edit' })
const sectionsDepliees = () => screen
  .queryAllByRole('button', { expanded: true })
  .map((b) => b.textContent)
  .sort()

const ouvrirGroupe = (cle) => fireEvent.click(document.querySelector(`button[data-groupe="${cle}"]`))

describe('CRX36 — groupes ouverts recalculés au changement de lead', () => {
  it('à l’ouverture tous les groupes sont fermés, que le lead soit rempli ou vide', () => {
    for (const lead of [leadRempli, leadVide]) {
      render(<SectionsPane state={etat(lead)} {...base} />)
      expect(sectionsDepliees()).toEqual([])
      cleanup()
    }
  })

  it('changer de lead SANS démonter donne le même état qu’un montage neuf', () => {
    const { rerender } = render(<SectionsPane state={etat(leadRempli)} {...base} />)
    ouvrirGroupe('contact')
    expect(sectionsDepliees()).not.toEqual([])
    rerender(<SectionsPane state={etat(leadVide)} {...base} />)
    expect(sectionsDepliees()).toEqual([])
  })

  it('un re-rendu sur le MÊME lead ne referme rien', () => {
    const state = etat(leadVide)
    const { rerender } = render(<SectionsPane state={state} {...base} />)
    ouvrirGroupe('contact')
    const avant = sectionsDepliees()
    expect(avant).not.toEqual([])
    rerender(<SectionsPane state={{ ...state, fields: { ...state.fields, ville: 'Rabat' } }} {...base} />)
    expect(sectionsDepliees()).toEqual(avant)
  })
})

/* AGR416 — lead AGRICOLE : le groupe du type d'installation mène par « Pompage » ; les
   sections résidentielles restent atteignables, jamais supprimées. Lead de base = l'exemple
   du contrat partagé `lead_pompage.json` (importé, jamais inventé). */
describe('AGR416 — sections d’un lead agricole', () => {
  const contrat = documentContrat('crm', 'lead_pompage')
  const residentielPartiel = {
    facture_hiver: 900, surface_toiture_m2: 80, equip_piscine: true,
  }
  const etatPour = (extra) => initState({
    lead: { ...contrat.exemple, ...residentielPartiel, ...extra }, mode: 'edit',
  })
  const sections = () => [...document.querySelectorAll('.lw-section')].map((n) => n.dataset.navId)

  it('lead agricole : Pompage est là, et aucune section résidentielle n’est supprimée', () => {
    render(<SectionsPane state={etatPour({})} {...base} />)
    expect(sections()).toEqual(expect.arrayContaining(['pompage', 'energie', 'equipements', 'toiture']))
    expect(document.querySelector('.lw-section[data-nav-id="pompage"] .lw-section-head')).toHaveAttribute('aria-expanded', 'false')
  })

  it('même lead en résidentiel : les sections résidentielles sont là, aucune « Pompage »', () => {
    render(<SectionsPane state={etatPour({ type_installation: 'residentiel' })} {...base} />)
    expect(sections()).toEqual(expect.arrayContaining(['energie', 'equipements', 'toiture']))
    expect(sections()).not.toContain('pompage')
  })
})

/* Le surlignage suit la section affichée. jsdom ne met rien en page : chaque
   test POSE la géométrie (rail collant de 45 px, sections à des hauteurs
   choisies) ; l'ancrage visuel réel reste à vérifier à l'écran. */
describe('création, rail des sections — le repère surligné', () => {
  const rect = (top, hauteur) => () => ({
    top, bottom: top + hauteur, height: hauteur, left: 0, right: 0, width: 0, x: 0, y: top,
  })
  const monter = () => {
    const { container } = render(<SectionsPane state={initState({ lead: null, mode: 'create' })} {...base} mode="create" />)
    const box = container.querySelector('.lw-center')
    const nav = box.querySelector('.lw-secnav')
    nav.getBoundingClientRect = rect(0, 45)
    const todo = box.querySelector('.lw-todo')
    if (todo) todo.getBoundingClientRect = rect(45, 0)
    const sections = [...box.querySelectorAll('[data-nav-id]')]
    const reperes = [...nav.querySelectorAll('button')]
    return { box, sections, reperes }
  }
  // Pose les sections de 45 px (repliées) à partir de la section `rang`, posée `decalage` px sous le rail.
  const poser = (sections, rang, decalage = 0) => sections.forEach((el, i) => {
    el.getBoundingClientRect = rect(45 + decalage + (i - rang) * 45, 45)
  })
  const surligne = () => screen.getByRole('navigation', { name: 'Sections du lead' })
    .querySelector('[aria-current="true"]').textContent
  const defiler = async (box) => {
    fireEvent.scroll(box)
    await new Promise((fin) => requestAnimationFrame(() => requestAnimationFrame(fin)))
  }

  it('clic sur chaque repère : c’est LUI qui est surligné après le défilement, pas son voisin', async () => {
    const { box, sections, reperes } = monter()
    for (let i = 0; i < reperes.length; i += 1) {
      fireEvent.click(reperes[i])
      // Arrivée en haut : la section cible est passée sous le rail, ses voisines courtes suivent juste en dessous.
      poser(sections, i, -40)
      await defiler(box)
      expect(surligne()).toBe(reperes[i].textContent)
    }
  })

  it('défilement à la main : une section courte n’est pas doublée par la suivante', async () => {
    const { box, sections, reperes } = monter()
    poser(sections, 1)
    await defiler(box)
    await waitFor(() => expect(surligne()).toBe(reperes[1].textContent))
  })

  it('un geste (molette) rend la main à la géométrie après un clic', async () => {
    const { box, sections, reperes } = monter()
    fireEvent.click(reperes[1])
    fireEvent.wheel(box)
    poser(sections, 3)
    await defiler(box)
    await waitFor(() => expect(surligne()).toBe(reperes[3].textContent))
  })

  it('tout en bas du défilement, la dernière section est surlignée', async () => {
    const { box, sections, reperes } = monter()
    Object.defineProperties(box, {
      scrollHeight: { configurable: true, value: 1000 },
      clientHeight: { configurable: true, value: 600 },
      scrollTop: { configurable: true, value: 400 },
    })
    // Les quatre dernières sont visibles ensemble : la dernière reste loin sous le rail.
    poser(sections, sections.length - 4)
    await defiler(box)
    await waitFor(() => expect(surligne()).toBe(reperes[reperes.length - 1].textContent))
  })
})
