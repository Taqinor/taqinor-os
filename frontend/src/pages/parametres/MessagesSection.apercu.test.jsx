import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import MessagesSection from './MessagesSection'

// TP-13 — l'aperçu d'un modèle montre une valeur d'exemple pour chaque variable.
const SOURCE = readFileSync(resolve(
  globalThis.process.cwd(), '../backend/django_core/apps/parametres/models_messages.py'), 'utf8')

// Toutes les chaînes Python du fichier des textes livrés, hors commentaires
// et hors f-strings (du code, pas un texte livré).
const LITTERAUX = SOURCE.split('\n')
  .filter((ligne) => !ligne.trim().startsWith('#'))
  .flatMap((ligne) => [...ligne.matchAll(/(?<![a-zA-Z])'((?:[^'\\]|\\.)*)'|(?<![a-zA-Z])"((?:[^"\\]|\\.)*)"/g)])
  .map((m) => m[1] ?? m[2])
  .filter((texte) => texte.includes('{'))

const apercus = (messages) => {
  render(<MessagesSection niveaux={[]} messages={messages} />)
  return screen.getAllByText('Aperçu (exemple)').map((el) => el.nextElementSibling.textContent)
}
const message = (cle, champs) => ({
  cle, label: cle, corps_fr: '', corps_darija: '', placeholders: [], ...champs,
})

describe('TP-13 — aperçu des messages', () => {
  afterEach(cleanup)

  it('aucun texte livré ne garde d’accolade à l’aperçu', () => {
    expect(LITTERAUX.length).toBeGreaterThan(100)
    const rendus = apercus(LITTERAUX.map((texte, i) => message(`m${i}`, {
      corps_fr: texte, placeholders: texte.match(/\{\w+\}/g) ?? [],
    })))
    expect(rendus.filter((r) => r.includes('{') || r.includes('}'))).toEqual([])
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
