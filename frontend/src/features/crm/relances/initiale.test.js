import { describe, expect, it } from 'vitest'
import { initiale } from './initiale'

describe('initiale — une lettre pour le rond d’une personne', () => {
  it.each([
    ['Client Test', 'C'],
    ['client test', 'C'],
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
