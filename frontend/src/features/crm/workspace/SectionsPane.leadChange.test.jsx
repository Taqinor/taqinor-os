import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { initState } from './draftCore'
import SectionsPane from './SectionsPane'
import { nettoyerSectionsPane, sectionsPaneBase } from '../../../test/sectionsPaneSetup'
import { documentContrat } from '../../../test/fixtures/contractSamples'

/* CRX36 — le repli automatique des sections est recalculé au CHANGEMENT DE
   LEAD, plus seulement au montage du composant.

   Le workspace ne se démonte PAS quand on passe d'un lead à l'autre (c'est
   tout l'intérêt du shell) : l'initialiseur paresseux de `useState` ne
   s'exécutait donc qu'une fois par session, et le deuxième lead héritait du
   repli calculé sur les données du PREMIER — une section vide restait
   dépliée, une section pleine restait repliée.

   L'oracle du test ne dépend d'AUCUN identifiant de section : on compare
   l'état d'ouverture obtenu par RE-RENDU (lead A → lead B) à celui d'un
   MONTAGE NEUF sur le lead B. Avant le correctif, les deux divergeaient. */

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
  .getAllByRole('button', { expanded: true })
  .map((b) => b.textContent)
  .sort()

describe('CRX36 — repli des sections recalculé au changement de lead', () => {
  it('les deux profils de lead ne donnent PAS le même repli (oracle du test)', () => {
    render(<SectionsPane state={etat(leadRempli)} {...base} />)
    const surRempli = sectionsDepliees()
    cleanup()
    render(<SectionsPane state={etat(leadVide)} {...base} />)
    const surVide = sectionsDepliees()
    expect(surRempli).not.toEqual(surVide)
  })

  it('changer de lead SANS démonter donne le même repli qu’un montage neuf', () => {
    const { rerender } = render(
      <SectionsPane state={etat(leadRempli)} {...base} />)
    rerender(<SectionsPane state={etat(leadVide)} {...base} />)
    const apresChangement = sectionsDepliees()

    cleanup()
    render(<SectionsPane state={etat(leadVide)} {...base} />)
    const montageNeuf = sectionsDepliees()

    expect(apresChangement).toEqual(montageNeuf)
  })

  it('un re-rendu sur le MÊME lead ne rejoue pas le repli automatique', () => {
    // Replier une section sous les doigts de l'utilisatrice reste pire que ne
    // rien faire : seul un CHANGEMENT DE LEAD recalcule.
    const state = etat(leadVide)
    const { rerender } = render(<SectionsPane state={state} {...base} />)
    const avant = sectionsDepliees()
    // Même leadId, données modifiées en cours de saisie.
    const enCoursDeSaisie = { ...state, fields: { ...state.fields, ville: 'Rabat' } }
    rerender(<SectionsPane state={enCoursDeSaisie} {...base} />)
    expect(sectionsDepliees()).toEqual(avant)
  })
})

/* AGR416 — lead AGRICOLE : trois sections résidentielles repliées, Pompage
   ouverte. Lead de base = l'exemple du contrat partagé `lead_pompage.json`
   (importé, jamais inventé) ; on y ajoute les champs RÉSIDENTIELS partiels qui,
   sur un lead résidentiel, laissent ces sections OUVERTES — de sorte que le
   repli observé ne vient QUE du segment. */
describe('AGR416 — repli des sections résidentielles d’un lead agricole', () => {
  const contrat = documentContrat('crm', 'lead_pompage')
  const residentielPartiel = {
    facture_hiver: 900, surface_toiture_m2: 80, equip_piscine: true,
  }
  const etatPour = (extra) => initState({
    lead: { ...contrat.exemple, ...residentielPartiel, ...extra }, mode: 'edit',
  })
  const ouvertes = () => sectionsDepliees()
  const LIBELLES = ['Profil énergétique', "Questionnaire d'appel", 'Toiture & site']

  it('lead agricole : énergie, questionnaire d’appel et toiture repliés, Pompage ouvert', () => {
    render(<SectionsPane state={etatPour({})} {...base} />)
    const liste = ouvertes()
    for (const l of LIBELLES) expect(liste.some((t) => t.includes(l))).toBe(false)
    expect(liste.some((t) => t.includes('Pompage'))).toBe(true)
    // Repliées, jamais supprimées.
    for (const l of LIBELLES) {
      expect(screen.getAllByRole('button', { expanded: false })
        .some((b) => b.textContent.includes(l))).toBe(true)
    }
  })

  it('même lead en résidentiel : ces trois sections restent ouvertes, aucune « Pompage »', () => {
    render(<SectionsPane state={etatPour({ type_installation: 'residentiel' })} {...base} />)
    const liste = ouvertes()
    for (const l of LIBELLES) expect(liste.some((t) => t.includes(l))).toBe(true)
    expect(screen.queryByText('Pompage')).toBeNull()
  })

  it('un choix persisté de l’utilisatrice prime sur le repli agricole', () => {
    localStorage.setItem('taqinor.lw.collapsed', JSON.stringify({ toiture: false }))
    render(<SectionsPane state={etatPour({})} {...base} />)
    expect(ouvertes().some((t) => t.includes('Toiture & site'))).toBe(true)
  })
})

/* Le surlignage suit la section affichée. jsdom ne met rien en page : chaque
   test POSE la géométrie (rail collant de 45 px, sections à des hauteurs
   choisies) ; l'ancrage visuel réel reste à vérifier à l'écran. */
describe('rail des sections — le repère surligné', () => {
  const rect = (top, hauteur) => () => ({
    top, bottom: top + hauteur, height: hauteur, left: 0, right: 0, width: 0, x: 0, y: top,
  })
  const monter = () => {
    const { container } = render(<SectionsPane state={etat(leadVide)} {...base} />)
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
