// Nouveau fichier car : la règle d'initiale est une fonction pure neuve, dans son propre module
// (signes/initiale.js), qu'aucun test existant n'appelait.
import { describe, expect, it } from 'vitest'
import { initiale } from './initiale'

describe('initiale — une lettre pour le rond d’une personne', () => {
  it.each([
    ['Client Test', 'C'],
    ['client test', 'C'],
    // En une lettre, un chiffre ne change rien.
    ['Commercial 1', 'C'],
    ['  Client Test  ', 'C'],
    ['de la Tour Client', 'T'],
    ['el Client', 'C'],
    ['client.test', 'C'],
    ['client-test', 'C'],
    ['client_test', 'C'],
    ['Éloi Test', 'É'],
    ['commercial 1', 'C'],
  ])('« %s » rend « %s »', (nom, attendu) => {
    expect(initiale(nom)).toBe(attendu)
  })

  it('un nom en arabe rend sa première lettre, sans la changer', () => {
    expect(initiale('عميل تجريبي')).toBe('ع')
    expect(initiale('عميل Test')).toBe('ع')
  })

  it('sans nom : rien, l’appelant écrit « ? »', () => {
    expect(initiale('')).toBe('')
    expect(initiale('   ')).toBe('')
    expect(initiale(null)).toBe('')
    expect(initiale(undefined)).toBe('')
  })

  it('que des séparateurs : le premier caractère, sans planter', () => {
    expect(initiale('-')).toBe('-')
    expect(initiale('.')).toBe('.')
  })
})

describe('initiale — deux lettres', () => {
  it.each([
    ['Client Test', 'CT'],
    ['de la Tour Fatima', 'TF'],
    ['Client Test Trois', 'CT'],
    ['Client de Test', 'CT'],
    ['Client-Test', 'CT'],
    ['Client.Test', 'CT'],
    ['Client', 'C'],
    // Aucun mot à majuscule : les deux premiers mots.
    ['client test', 'CT'],
    // Une parenthèse n'est pas un nom.
    ['Omar (Démonstration)', 'O'],
    // En deux lettres, un mot qui commence par un chiffre compte (maquette : « C1 », « C2 »).
    ['Commercial 1', 'C1'],
    ['Commercial 2', 'C2'],
    ['commercial 1', 'C1'],
    // Un mot qui ne commence ni par une lettre ni par un chiffre ne compte pas.
    ['omar (démonstration)', 'O'],
    ['عميل تجريبي', 'ع'],
    ['', ''],
    [null, ''],
    [undefined, ''],
  ])('« %s » rend « %s »', (nom, attendu) => {
    expect(initiale(nom, 2)).toBe(attendu)
  })
})
