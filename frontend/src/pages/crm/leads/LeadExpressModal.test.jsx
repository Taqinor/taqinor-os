import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

/* AERR104 — le refus 400 du serveur à la création d'un lead express se range
   SOUS son champ ; la boîte reste ouverte avec la saisie (aucun bandeau
   générique « Erreur lors de la création du lead. »).
   L5F-182 / 183 / 185 — un nom et un moyen de contact ; canal jamais posé
   d'office ; doublon signalé dès 8 chiffres avec « Ouvrir », sans bloquer. */

vi.mock('../../../api/crmApi', () => ({
  default: {
    createLead: vi.fn(),
    checkDuplicates: vi.fn(() => Promise.resolve({ data: [] })),
    getCanaux: vi.fn(() => Promise.resolve({ data: { results: [] } })),
    scanCarteVisite: vi.fn(),
  },
}))

import crmApi from '../../../api/crmApi'
import LeadExpressModal from './LeadExpressModal'

const nom = () => screen.getByPlaceholderText('Nom du prospect')
const tel = () => screen.getByPlaceholderText('06 00 00 00 00')
const mail = () => screen.getByPlaceholderText('contact@exemple.com')
const canal = () => screen.getByRole('combobox')
const saisir = (champ, value) => fireEvent.change(champ, { target: { value } })
const creer = () => fireEvent.click(screen.getByRole('button', { name: /Créer le lead/ }))
const corpsEnvoye = async () => {
  await waitFor(() => expect(crmApi.createLead).toHaveBeenCalledTimes(1))
  return crmApi.createLead.mock.calls[0][0]
}
const monter = (props) => render(<LeadExpressModal onClose={vi.fn()} onSaved={vi.fn()} {...props} />)
const sousLeChamp = (champ, message) => {
  expect(champ).toHaveAttribute('aria-invalid', 'true')
  const decrit = document.getElementById(champ.getAttribute('aria-describedby'))
  expect(decrit).toHaveTextContent(message)
}

beforeEach(() => {
  window.localStorage.clear()
  crmApi.createLead.mockResolvedValue({ data: { id: 1 } })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('LeadExpressModal — AERR104', () => {
  it('400 email : message sous E-mail, boîte ouverte', async () => {
    crmApi.createLead.mockRejectedValueOnce({
      response: { status: 400, data: { email: ['Saisissez une adresse e-mail valide.'] } },
    })
    const onClose = vi.fn()
    monter({ onClose })
    saisir(nom(), 'Test')
    saisir(mail(), 'abc@')
    creer()

    expect(await screen.findByText('Saisissez une adresse e-mail valide.')).toBeInTheDocument()
    sousLeChamp(mail(), 'Saisissez une adresse e-mail valide.')
    expect(screen.queryByText('Erreur lors de la création du lead.')).not.toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    expect(nom()).toHaveValue('Test')

    // Corriger l'e-mail efface le message.
    saisir(mail(), 'abc@x.ma')
    await waitFor(() => expect(screen.queryByText('Saisissez une adresse e-mail valide.')).not.toBeInTheDocument())
  })

  it('un refus sans champ garde le message générique', async () => {
    crmApi.createLead.mockRejectedValueOnce({ response: { status: 500, data: {} } })
    monter()
    saisir(nom(), 'Test')
    saisir(tel(), '0600000000')
    creer()
    expect(await screen.findByText('Erreur lors de la création du lead.')).toBeInTheDocument()
  })
})

describe('LeadExpressModal — L5F-182 : nom et un moyen de contact', () => {
  it('nom et téléphone suffisent', async () => {
    monter()
    saisir(nom(), 'Test')
    saisir(tel(), '0600000000')
    creer()
    expect(await corpsEnvoye()).toMatchObject({ nom: 'Test', telephone: '0600000000', email: null })
  })

  it('nom et e-mail suffisent aussi', async () => {
    monter()
    saisir(nom(), 'Test')
    saisir(mail(), 'a@exemple.ma')
    creer()
    expect(await corpsEnvoye()).toMatchObject({ telephone: null, email: 'a@exemple.ma' })
  })

  it('un nom seul demande un moyen de contact sous le champ, qui prend le focus', async () => {
    monter()
    saisir(nom(), 'Test')
    creer()
    expect(await screen.findByText('Indiquez un moyen de contact : téléphone ou e-mail.')).toBeInTheDocument()
    sousLeChamp(tel(), 'Indiquez un moyen de contact')
    expect(tel()).toHaveFocus()
    expect(crmApi.createLead).not.toHaveBeenCalled()
    // Saisir l'autre moyen de contact efface la demande.
    saisir(mail(), 'a@exemple.ma')
    expect(screen.queryByText(/Indiquez un moyen de contact/)).not.toBeInTheDocument()
  })

  it('nom vide : « Nom requis » sous le nom, qui prend le focus', async () => {
    monter()
    saisir(tel(), '0600000000')
    tel().focus()
    creer()
    expect(await screen.findByText('Nom requis')).toBeInTheDocument()
    sousLeChamp(nom(), 'Nom requis')
    expect(nom()).toHaveFocus()
    expect(crmApi.createLead).not.toHaveBeenCalled()
  })

  it.each([
    ['nom', () => nom()],
    ['telephone', () => tel()],
    ['societe', () => screen.getByPlaceholderText('Société du prospect')],
    ['canal', () => canal()],
  ])('400 sur %s (avec enveloppe error) : message sous SON champ', async (cle, champ) => {
    crmApi.createLead.mockRejectedValueOnce({
      response: {
        status: 400,
        data: { [cle]: ['Refus du champ.'], error: { code: 'invalid', message: 'x' } },
      },
    })
    monter()
    saisir(nom(), 'Test')
    saisir(tel(), '0600000000')
    creer()
    expect(await screen.findByText('Refus du champ.')).toBeInTheDocument()
    sousLeChamp(champ(), 'Refus du champ.')
    expect(screen.getAllByRole('alert')).toHaveLength(1)
  })

  it.each([
    ['detail', { detail: 'Action refusée.' }],
    ['non_field_errors', { non_field_errors: ['Action refusée.'] }],
    ['champ + non_field_errors', { telephone: ['Numéro refusé.'], non_field_errors: ['Action refusée.'] }],
  ])('400 %s : le message sans champ reste visible', async (_, data) => {
    crmApi.createLead.mockRejectedValueOnce({ response: { status: 400, data } })
    monter()
    saisir(nom(), 'Test')
    saisir(tel(), '0600000000')
    creer()
    expect(await screen.findByText('Action refusée.')).toBeInTheDocument()
  })

  it('« Formulaire complet » est à un clic quand l\'écran le fournit', () => {
    const onFormulaireComplet = vi.fn()
    monter({ onFormulaireComplet })
    fireEvent.click(screen.getByRole('button', { name: 'Formulaire complet' }))
    expect(onFormulaireComplet).toHaveBeenCalledTimes(1)
  })
})

describe('LeadExpressModal — L5F-183 : canal jamais posé d\'office', () => {
  const envoyer = async () => {
    saisir(nom(), 'Test')
    saisir(tel(), '0600000000')
    creer()
    return corpsEnvoye()
  }

  it('sans choix : canal vide, le serveur reçoit null', async () => {
    // L'ancienne mémoire pouvait contenir le « Visite » posé d'office.
    window.localStorage.setItem('taqinor.leadExpress.lastCanal', 'walk_in')
    monter()
    expect(canal()).toHaveValue('')
    expect((await envoyer()).canal).toBeNull()
  })

  it('le dernier canal choisi est proposé puis envoyé', async () => {
    monter()
    await waitFor(() => expect(canal()).not.toBeDisabled())
    saisir(canal(), 'walk_in')
    expect((await envoyer()).canal).toBe('walk_in')
    expect(window.localStorage.getItem('l5f.lead.canal')).toBe('walk_in')

    cleanup()
    crmApi.createLead.mockClear()
    monter()
    await waitFor(() => expect(canal()).toHaveValue('walk_in'))
    expect((await envoyer()).canal).toBe('walk_in')
  })
})

describe('LeadExpressModal — L5F-185 : doublon dès 8 chiffres', () => {
  const doublon = { id: 7, nom: 'Bravo', prenom: 'Test', is_archived: false }

  it('rien à 7 chiffres ; à 8 le nom et « Ouvrir », et on peut créer quand même', async () => {
    crmApi.checkDuplicates.mockResolvedValue({ data: [doublon] })
    const onOuvrirDoublon = vi.fn()
    monter({ onOuvrirDoublon })
    saisir(tel(), '0600000')
    await new Promise((r) => setTimeout(r, 500))
    expect(crmApi.checkDuplicates).not.toHaveBeenCalled()

    saisir(tel(), '06 00 00 00')
    expect(await screen.findByText(/Bravo Test/)).toBeInTheDocument()
    expect(crmApi.checkDuplicates).toHaveBeenCalledWith({ telephone: '06 00 00 00' })
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir Bravo Test' }))
    expect(onOuvrirDoublon).toHaveBeenCalledWith(doublon)

    saisir(nom(), 'Test')
    creer()
    expect(await corpsEnvoye()).toMatchObject({ telephone: '06 00 00 00' })
  })

  it('l\'avertissement disparaît quand le numéro redevient trop court', async () => {
    crmApi.checkDuplicates.mockResolvedValue({ data: [doublon] })
    monter()
    saisir(tel(), '0600000000')
    expect(await screen.findByText(/Bravo Test/)).toBeInTheDocument()
    // Sans écran pour l'ouvrir : pas de bouton mort.
    expect(screen.queryByRole('button', { name: /^Ouvrir/ })).not.toBeInTheDocument()
    saisir(tel(), '06')
    expect(screen.queryByText(/Bravo Test/)).not.toBeInTheDocument()
  })
})
