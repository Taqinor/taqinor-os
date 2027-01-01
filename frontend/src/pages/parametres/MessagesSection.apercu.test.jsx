import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import MessagesSection from './MessagesSection'
import { renderAvecAuth } from '../../test/renderAvecAuth'

const ADMIN = { role: 'admin', role_nom: null, permissions: [] }
const LECTEUR = { role: 'responsable', role_nom: 'Lecteur', permissions: ['parametres_voir'] }
const afficher = (ui, auth = ADMIN) => renderAvecAuth(ui, auth, { routeur: false })

// TP-13 — l'aperçu d'un modèle montre une valeur d'exemple pour chaque variable.
// Le contrat publié par le serveur (gardé à jour par tests_apar12) les liste toutes.
const { exemple: { variables: VARIABLES } } = JSON.parse(readFileSync(resolve(
  globalThis.process.cwd(), '..', 'backend', 'django_core', 'apps', 'parametres',
  'contract_samples', 'messages_variables.json'), 'utf8'))

const apercus = (messages) => {
  afficher(<MessagesSection niveaux={[]} messages={messages} />)
  return screen.getAllByText('Aperçu (exemple)').map((el) => el.nextElementSibling.textContent)
}
const message = (cle, champs) => ({
  cle, label: cle, corps_fr: '', corps_darija: '', placeholders: [], ...champs,
})

describe('TP-13 — aperçu des messages', () => {
  afterEach(cleanup)

  it('aucune variable permise ne garde d’accolade à l’aperçu', () => {
    expect(VARIABLES.length).toBeGreaterThan(10)
    const rendus = apercus(VARIABLES.map((variable) => message(variable, {
      corps_fr: `Bonjour ${variable}`, placeholders: [variable],
    })))
    expect(rendus.filter((r) => /[{}]/.test(r))).toEqual([])
    expect(screen.queryByText(/n’est pas reconnu/)).toBeNull()
  })

  it('une variable inconnue reste telle quelle et l’écran le dit', () => {
    const [rendu] = apercus([message('devis_unique', {
      corps_fr: 'Bonjour {nom} {xyz}', corps_darija: 'Salam {ville} {nom}',
      placeholders: ['{nom}'],
    })])
    expect(rendu).toBe('Salam {ville} Alami')
    expect(screen.getByText(/n’est pas reconnu/).textContent).toContain('{xyz}, {ville}')
  })
})

// TP-42 — rôle lecture : aucun bouton d’enregistrement (la phrase est dite par la page).
describe('TP-42 MessagesSection en lecture seule', () => {
  it('ne propose aucun bouton d’enregistrement', () => {
    afficher(<MessagesSection niveaux={[]} messages={[message('relance', {})]} />, LECTEUR)
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).toBeNull()
  })
})

describe('TP-40 — portée des messages et des niveaux de relance', () => {
  afterEach(cleanup)
  const phrases = [/Un message déjà envoyé ne change pas/, /Les relances déjà faites gardent leur trace/]

  it('une phrase par groupe ; aucune en lecture seule', () => {
    const ecran = <MessagesSection niveaux={[]} messages={[message('relance', {})]} />
    const { unmount } = afficher(ecran)
    phrases.forEach((p) => expect(screen.getByText(p)).toBeInTheDocument())
    unmount()
    afficher(ecran, LECTEUR)
    phrases.forEach((p) => expect(screen.queryByText(p)).toBeNull())
  })
})
