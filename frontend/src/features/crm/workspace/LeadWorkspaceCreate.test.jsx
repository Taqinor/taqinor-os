import { describe, it, expect, vi } from 'vitest'
import { renderLeadWorkspace } from '../../../test/leadWorkspaceHarness'
import { installerHooksLeadWorkspace } from '../../../test/leadWorkspaceMocks'
import { screen, fireEvent, waitFor } from '@testing-library/react'
import crmApi from '../../../api/crmApi'
import LeadWorkspace from './LeadWorkspace'

// Les clés que les sections écrivent réellement : le réducteur est le vrai, on note seulement chaque saisie.
const saisies = vi.hoisted(() => new Set())
vi.mock('./draftCore', async (importOriginal) => {
  const reel = await importOriginal()
  return {
    ...reel,
    reducer: (etat, action) => {
      if (action.type === 'SET_FIELD') saisies.add(action.key)
      return reel.reducer(etat, action)
    },
  }
})
// La carte du rattachement réduite à son geste : choisir une ville proche.
vi.mock('./sections/VilleCheckDialog', () => ({
  default: ({ onChoisir }) => (
    <button type="button" data-choisir-ville onClick={() => onChoisir({ mode: 'proche', ville: 'Ville Essai' })}>
      Choisir
    </button>
  ),
}))

/* LW12 — mode création : formulaire rapide, défauts VX93, « créer un autre ».
   On neutralise les enfants qui feraient un appel réseau au montage + l'API. */
vi.mock('../../../api/crmApi', () => ({
  default: {
    getAssignableUsers: () => Promise.resolve({ data: [] }),
    getTags: () => Promise.resolve({ data: [] }),
    getMotifsPerte: () => Promise.resolve({ data: [] }),
    getLead: () => Promise.resolve({ data: {} }),
    getLeadDuplicates: () => Promise.resolve({ data: [] }),
    // La ville tapée est vérifiée 700 ms après (SectionContact) : sans elle, la minuterie lève dès que le test dure.
    villeStatut: () => Promise.resolve({ data: { statut: 'connue' } }),
    updateLead: () => Promise.resolve({ data: {} }),
    createLead: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
  },
}))
vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: () => null }))

installerHooksLeadWorkspace()

const renderCreate = (props = {}) => renderLeadWorkspace({ onClose: props.onClose || vi.fn(), ...props })
const submitCreateForm = () => fireEvent.submit(document.getElementById('lw-create-form'))
const typeInto = (id, value) => fireEvent.change(document.querySelector(id), { target: { value } })

const VALEURS = { email: 'essai@example.com', date: '2027-01-05', time: '08:00', number: '7' }
// Un cas par type d'installation (le parcours des quatre à la suite dépassait le délai sur une machine chargée) ;
// la clé citée prouve que la section propre au segment a bien été remplie.
const TYPES_INSTALLATION = [
  ['residentiel', 'note'],
  ['commercial', 'note'],
  ['industriel', 'secteur_industriel'],
  ['agricole', 'culture'],
]

// Saisit chaque contrôle des sections une fois ; recommence tant qu'une saisie en fait apparaître de nouveaux.
function remplirLesSections(vus) {
  let nouveaux = 1
  while (nouveaux) {
    nouveaux = 0
    for (const el of document.querySelectorAll('#lw-create-form :is(input, select, textarea)')) {
      if (vus.has(el) || el.disabled || el.id === 'lf-type-installation' || el.type === 'file') continue
      vus.add(el)
      nouveaux += 1
      if (el.type === 'checkbox' || el.type === 'radio') fireEvent.click(el)
      else if (el.tagName === 'SELECT') {
        const choix = [...el.options].filter((o) => o.value && !o.disabled).at(-1)
        if (choix) fireEvent.change(el, { target: { value: choix.value } })
      } else fireEvent.change(el, { target: { value: VALEURS[el.type] ?? '7' } })
    }
  }
}

describe('création — tout champ saisi dans une section part avec la fiche (EX-F-22)', () => {
  it.each(TYPES_INSTALLATION)('%s : aucune clé écrite par une section ne manque dans la charge de création', async (type, cleDuSegment) => {
    saisies.clear()
    localStorage.setItem('taqinor.leadForm.creerUnAutre', '0')
    renderCreate()
    typeInto('#lf-type-installation', type)
    remplirLesSections(new Set())
    fireEvent.click(document.querySelector('[data-choisir-ville]'))
    typeInto('#lf-nom', 'Essai')
    typeInto('#lf-telephone', '0600000000')
    submitCreateForm()
    await waitFor(() => expect(crmApi.createLead).toHaveBeenCalled())

    // Garde contre un parcours vide.
    expect([...saisies]).toEqual(expect.arrayContaining([cleDuSegment, 'note', 'ville_reference']))
    const charge = crmApi.createLead.mock.calls.at(-1)[0]
    expect([...saisies].filter((cle) => !(cle in charge))).toEqual([])
  })
})

describe('LW12 — LeadWorkspace création', () => {
  it('ouvre « Nouveau lead » avec le bouton « Créer le lead »', () => {
    renderCreate()
    expect(document.querySelector('[role="dialog"]')).toBeInTheDocument()
    expect(screen.getByText('Nouveau lead')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Créer le lead' })).toBeInTheDocument()
    // Défaut VX93 : owner pré-rempli = utilisateur courant (dans le payload).
    expect(document.querySelector('#lf-nom')).toBeInTheDocument()
  })

  it('« Créer le lead » ferme la fenêtre quand le Switch est OFF', async () => {
    localStorage.setItem('taqinor.leadForm.creerUnAutre', '0')
    const onClose = vi.fn()
    renderCreate({ onClose })
    typeInto('#lf-nom', 'Karim')
    typeInto('#lf-telephone', '0600000000')
    submitCreateForm()
    await waitFor(() => expect(crmApi.createLead).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('L5F-182 — un nom sans moyen de contact : rien n’est créé, la raison est dite sous Téléphone', async () => {
    renderCreate()
    typeInto('#lf-nom', 'Karim')
    submitCreateForm()
    expect(await screen.findByText('Indiquez un téléphone, un e-mail ou un WhatsApp')).toBeInTheDocument()
    expect(crmApi.createLead).not.toHaveBeenCalled()
  })

  it('L5F-184 — le lead créé est rendu à la page AVANT la fermeture du formulaire (la page ouvre sa fiche à la fermeture)', async () => {
    localStorage.setItem('taqinor.leadForm.creerUnAutre', '0')
    const ordre = []
    const onClose = vi.fn(() => ordre.push('fermer'))
    const onSaved = vi.fn(() => ordre.push('prévenir'))
    renderCreate({ onClose, onSaved })
    typeInto('#lf-nom', 'Karim')
    typeInto('#lf-telephone', '0600000000')
    submitCreateForm()
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(undefined, undefined, { cree: { id: 1 } }))
    expect(ordre).toEqual(['prévenir', 'fermer'])
  })

  it('L5F-184 — « créer un autre » : la saisie continue, aucune fiche à ouvrir', async () => {
    localStorage.setItem('taqinor.leadForm.creerUnAutre', '1')
    const onSaved = vi.fn()
    renderCreate({ onSaved })
    typeInto('#lf-nom', 'Karim')
    typeInto('#lf-telephone', '0600000000')
    submitCreateForm()
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(onSaved.mock.calls[0]).toEqual([])
  })

  it('rafale de 2 leads : le 2e garde owner=moi, customData vide, ville mémorisée, focus sur Nom', async () => {
    localStorage.setItem('taqinor.leadForm.creerUnAutre', '1')
    const onClose = vi.fn()
    renderCreate({ onClose })

    typeInto('#lf-nom', 'Karim')
    typeInto('#lf-telephone', '0600000000')
    typeInto('#lf-ville', 'Casablanca')
    submitCreateForm()
    await waitFor(() => expect(crmApi.createLead).toHaveBeenCalledTimes(1))
    const payload1 = crmApi.createLead.mock.calls[0][0]
    expect(payload1.nom).toBe('Karim')
    expect(payload1.owner).toBe('42') // VX93 owner=moi
    expect(payload1.ville).toBe('Casablanca')

    // Switch ON → pas de fermeture, reset complet + refocus #lf-nom.
    expect(onClose).not.toHaveBeenCalled()
    await waitFor(() => expect(document.querySelector('#lf-nom').value).toBe(''))
    await waitFor(() => expect(document.activeElement?.id).toBe('lf-nom'))

    // 2e lead : owner=moi, ville mémorisée, customData vide.
    typeInto('#lf-nom', 'Sara')
    typeInto('#lf-telephone', '0600000001')
    submitCreateForm()
    await waitFor(() => expect(crmApi.createLead).toHaveBeenCalledTimes(2))
    const payload2 = crmApi.createLead.mock.calls[1][0]
    expect(payload2.nom).toBe('Sara')
    expect(payload2.owner).toBe('42')
    expect(payload2.ville).toBe('Casablanca') // mémorisée via rememberVille
    expect(payload2.custom_data).toEqual({}) // parité LW4 (customData purgé)
  })
})
