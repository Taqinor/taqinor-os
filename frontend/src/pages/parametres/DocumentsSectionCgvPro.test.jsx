import { describe, it, expect, afterEach, vi } from 'vitest'
import { screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/* CIQ313 — Paramètres › Documents : « CGV commerciales » et « CGV
   industrielles » à côté des CGV standard (`cgv_par_mode`, CIQ218). Aucun
   texte suggéré ; variante vide = « reprend les CGV standard » ; enregistrer →
   rouvrir → enregistrer sans toucher = objet serveur identique. */

const { getDocumentTemplates, updateDocumentTemplates } = vi.hoisted(() => ({
  getDocumentTemplates: vi.fn(),
  updateDocumentTemplates: vi.fn(),
}))

vi.mock('../../api/parametresApi', () => ({
  default: { getDocumentTemplates, updateDocumentTemplates },
}))
vi.mock('../../ui/confirm', () => ({
  useConfirmDialog: () => ({ confirm: () => Promise.resolve(true) }),
  toast: { error: vi.fn(), success: vi.fn() },
}))

import DocumentsSection from './DocumentsSection'
import { renderAvecAuth } from '../../test/renderAvecAuth'

const ADMIN = { role: 'admin', role_nom: null, permissions: [] }
const LECTEUR = { role: 'responsable', role_nom: 'Lecteur', permissions: ['parametres_voir'] }
const afficher = (ui, auth = ADMIN) => renderAvecAuth(ui, auth, { routeur: false })

afterEach(() => { cleanup(); vi.clearAllMocks() })

// Forme de `DocumentTemplatesSerializer.validate_cgv_par_mode` (CIQ218).
const CGV_SERVEUR = {
  commercial: { titre: 'Conditions commerciales', bullets: ['Réserve de propriété.', '{echeancier}'] },
  industriel: { titre: '', bullets: ['{retenue}', '{tva_note}'] },
}

async function rendre(cgvParMode = {}) {
  getDocumentTemplates.mockResolvedValue({ data: {
    cgv_titre: '', cgv_bullets: null, cgv_par_mode: cgvParMode, version: 3,
  } })
  afficher(<DocumentsSection />)
  await screen.findByTestId('cgv-pro')
}

describe('CIQ313 — CGV commerciales et industrielles', () => {
  it('deux éditeurs sur le même écran, vides : aucun texte suggéré', async () => {
    await rendre()
    expect(screen.getByTestId('cgv-pro-commercial')).toBeInTheDocument()
    expect(screen.getByTestId('cgv-pro-industriel')).toBeInTheDocument()
    expect(screen.queryAllByLabelText(/^Puce \d+ — CGV/)).toHaveLength(0)
    expect(screen.getByTestId('cgv-pro-commercial-vide'))
      .toHaveTextContent('les conditions générales du devis qui s’impriment')
    expect(screen.getByTestId('cgv-pro-industriel-vide'))
      .toHaveTextContent('les conditions générales du devis qui s’impriment')
    expect(screen.getAllByText(/\{echeancier\}/).length).toBeGreaterThan(0)
  })

  it('saisie → enregistrement : corps cgv_par_mode conforme au serveur', async () => {
    const user = userEvent.setup()
    updateDocumentTemplates.mockResolvedValue({ data: { version: 4, cgv_par_mode: {
      industriel: { titre: 'Industriel', bullets: ['Réception et réserves.'] } } } })
    await rendre()
    await user.click(screen.getByRole('button', { name: /Ajouter une puce — CGV industrielles/ }))
    await user.type(screen.getByLabelText('Puce 1 — CGV industrielles'), 'Réception et réserves.')
    await user.type(screen.getByLabelText('Titre — CGV industrielles'), 'Industriel')
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/ }))
    await waitFor(() => expect(updateDocumentTemplates).toHaveBeenCalledTimes(1))
    const corps = updateDocumentTemplates.mock.calls[0][0]
    expect(corps.cgv_par_mode).toEqual({
      industriel: { titre: 'Industriel', bullets: ['Réception et réserves.'] },
    })
    // Seul le champ changé part : les puces standard ne sont pas renvoyées.
    expect(corps).not.toHaveProperty('cgv_bullets')
  })

  it('variantes vides : rien n’est envoyé pour ce mode (repli sur le standard)', async () => {
    const user = userEvent.setup()
    await rendre()
    await user.click(screen.getByRole('button', { name: /Ajouter une puce — CGV commerciales/ }))
    // Une puce vide ne change rien à ce qui serait envoyé : pas de bouton.
    expect(screen.queryByRole('button', { name: /^Enregistrer$/ })).toBeNull()
  })

  it('enregistrer → rouvrir → enregistrer sans toucher aux variantes = objet serveur identique', async () => {
    const user = userEvent.setup()
    updateDocumentTemplates.mockResolvedValue({ data: { version: 4, cgv_par_mode: CGV_SERVEUR } })
    await rendre(CGV_SERVEUR)
    expect(screen.getByLabelText('Puce 1 — CGV commerciales')).toHaveValue('Réserve de propriété.')
    expect(screen.getByLabelText('Titre — CGV commerciales')).toHaveValue('Conditions commerciales')
    expect(screen.queryByTestId('cgv-pro-commercial-vide')).toBeNull()
    // TP-38 — le bouton n'existe qu'après un changement, ici hors des variantes.
    await user.click(screen.getByRole('button', { name: 'Ajouter une puce' }))
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/ }))
    await waitFor(() => expect(updateDocumentTemplates).toHaveBeenCalledTimes(1))
    // Les variantes non touchées ne partent pas : le serveur les garde telles.
    expect(updateDocumentTemplates.mock.calls[0][0]).not.toHaveProperty('cgv_par_mode')
  })

  it('une liste saisie reste telle', async () => {
    getDocumentTemplates.mockResolvedValue({ data: {
      cgv_titre: '', cgv_bullets: ['Tarifs de référence : barème ONEE/SRM'], cgv_par_mode: {}, version: 3,
    } })
    afficher(<DocumentsSection />)
    expect(await screen.findByLabelText('Puce 1')).toHaveValue('Tarifs de référence : barème ONEE/SRM')
  })

  it('serveur sans cgv_par_mode : les éditeurs ne s’affichent pas', async () => {
    getDocumentTemplates.mockResolvedValue({ data: { cgv_titre: '', cgv_bullets: ['Puce'], version: 1 } })
    afficher(<DocumentsSection />)
    await screen.findByLabelText('Puce 1')
    expect(screen.queryByTestId('cgv-pro')).toBeNull()
  })
})

describe('TP-39 documents : l’échec reste à côté du bouton', () => {
  it('le champ nommé par le serveur est dit, la saisie reste', async () => {
    const user = userEvent.setup()
    updateDocumentTemplates.mockRejectedValue({ response: { status: 400,
      data: { cgv_titre: ['Titre trop long.'] } } })
    await rendre()
    await user.click(screen.getByRole('button', { name: /Ajouter une puce — CGV industrielles/ }))
    await user.type(screen.getByLabelText('Puce 1 — CGV industrielles'), 'Réserves.')
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/ }))
    expect(await screen.findByTestId('erreur-cgv_titre')).toHaveTextContent('Titre trop long.')
    expect(screen.getByText(/Non enregistré, votre saisie est gardée\./))
      .toHaveTextContent('Titre trop long.')
    expect(screen.getByLabelText('Puce 1 — CGV industrielles')).toHaveValue('Réserves.')
  })
})

// TP-42 — rôle lecture : aucun bouton d’enregistrement (la phrase est en
// tête de page : `ParametresEntreprise.ongletsVisibles.test.jsx`).
describe('TP-42 DocumentsSection en lecture seule', () => {
  it('ne propose aucun bouton d’enregistrement', async () => {
    afficher(<DocumentsSection />, LECTEUR)
    await screen.findByTestId('cgv-pro')
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).toBeNull()
  })
})

describe('TP-40 — portée des modèles de documents', () => {
  it('dit qu’un devis déjà envoyé garde ses textes', async () => {
    await rendre()
    expect(screen.getByText(/garde les textes du jour de son envoi/)).toBeInTheDocument()
  })
})

// Textes servis par le moteur (`textes_par_defaut`).
const DEFAUTS = {
  validite_badge_p1: '{validite}', garantie_titre: '', bpa_titre: 'Bon pour accord',
  cgv_bullets: ['{validite_offre}', 'Acompte à la commande : {acompte}%'],
}
const puces = () => screen.getAllByLabelText(/^Puce \d+$/).map(c => c.value)

describe('blocs repliés : la ligne fermée dit ce qui est à vous', () => {
  it('les blocs arrivent fermés et un refus ouvre le sien', async () => {
    getDocumentTemplates.mockResolvedValue({ data: {
      cgv_titre: '', garantie_titre: 'Nos garanties', cgv_bullets: null, version: 1 } })
    updateDocumentTemplates.mockRejectedValueOnce({ response: { status: 400, data: { cgv_titre: ['Titre trop long.'] } } })
    const user = userEvent.setup()
    afficher(<DocumentsSection />)
    const bloc = (nom) => screen.getByRole('group', { name: nom }).querySelector('details')
    await screen.findByRole('group', { name: 'Garanties' })
    expect(bloc('Garanties').open).toBe(false)
    expect(bloc('Garanties')).toHaveTextContent('1 texte à vous')
    expect(bloc('Conditions générales du devis')).toHaveTextContent('Textes d’origine')
    await user.type(within(bloc('Conditions générales du devis')).getByLabelText(/^Titre/), 'Long')
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }))
    await waitFor(() => expect(bloc('Conditions générales du devis').open).toBe(true))
  })

  it('un bloc fermé à la main le reste pendant la frappe dans un autre', async () => {
    getDocumentTemplates.mockResolvedValue({ data: { cgv_bullets: ['Un'], version: 1 } })
    const user = userEvent.setup()
    afficher(<DocumentsSection />)
    const bloc = (nom) => screen.getByRole('group', { name: nom }).querySelector('details')
    await user.type(await screen.findByLabelText('Puce 1'), ' deux')
    expect(bloc('Conditions générales du devis').open).toBe(true)
    bloc('Conditions générales du devis').open = false
    await user.type(within(bloc('Garanties')).getByLabelText(/^Titre/), 'Nos garanties')
    expect(bloc('Conditions générales du devis').open).toBe(false)
  })

  it('une puce longue se lit en entier et reste un seul paragraphe', async () => {
    getDocumentTemplates.mockResolvedValue({ data: { cgv_bullets: ['Un'], version: 1 } })
    const user = userEvent.setup()
    afficher(<DocumentsSection />)
    const puce = await screen.findByLabelText('Puce 1')
    expect(puce.tagName).toBe('TEXTAREA')
    await user.type(puce, '{Enter}deux')
    expect(puce).toHaveValue('Un deux')
  })
})

describe('Puces et indices : ceux que le devis imprime vraiment', () => {
  const ouvrir = async (data = {}) => {
    getDocumentTemplates.mockResolvedValue({ data: {
      cgv_bullets: null, version: 1, textes_par_defaut: DEFAUTS, ...data } })
    afficher(<DocumentsSection />)
    await screen.findByLabelText('Puce 1')
  }

  it('modifier une puce n’ajoute aucune durée ni aucun délai aux autres', async () => {
    const user = userEvent.setup()
    updateDocumentTemplates.mockResolvedValue({ data: { version: 2 } })
    await ouvrir()
    expect(puces()).toEqual(DEFAUTS.cgv_bullets)
    await user.type(screen.getByLabelText('Puce 2'), ' TTC')
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/ }))
    await waitFor(() => expect(updateDocumentTemplates).toHaveBeenCalledTimes(1))
    expect(updateDocumentTemplates.mock.calls[0][0].cgv_bullets)
      .toEqual(['{validite_offre}', 'Acompte à la commande : {acompte}% TTC'])
  })

  it('un texte composé par le moteur est dit, jamais un chiffre inventé', async () => {
    await ouvrir()
    expect(screen.getAllByText(/composé depuis les fiches des produits/).length).toBeGreaterThan(0)
    expect(document.body).not.toHaveTextContent(/30 jours|30 ans|87,4/)
    expect(screen.queryByText(/durée de validité fixe/)).toBeNull()
  })

  it('M-9 : chaque carte dit sur quels devis son texte s’imprime', async () => {
    await ouvrir()
    expect(screen.getAllByText('Où c’est imprimé :')).toHaveLength(4)
    expect(screen.queryByLabelText(/Libellé performance/)).toBeNull()
  })

  it('une durée fixe déjà enregistrée est signalée', async () => {
    await ouvrir({ cgv_bullets: ['Validité de l’offre : 30 jours'] })
    expect(screen.getByText(/durée de validité fixe/)).toBeInTheDocument()
  })
})
