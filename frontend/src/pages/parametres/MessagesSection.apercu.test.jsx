import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import MessagesSection from './MessagesSection'

// TP-13 — l'aperçu d'un modèle montre une valeur d'exemple pour chaque variable.
// Le contrat publié par le serveur (gardé à jour par tests_apar12) les liste toutes.
const { exemple: { variables: VARIABLES } } = JSON.parse(readFileSync(resolve(
  globalThis.process.cwd(), '..', 'backend', 'django_core', 'apps', 'parametres',
  'contract_samples', 'messages_variables.json'), 'utf8'))

const apercus = (messages) => {
  render(<MessagesSection niveaux={[]} messages={messages} />)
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
