import { describe, it, expect } from 'vitest'
import temoin from '../../../../backend/django_core/apps/portail/tests/fixtures/arabe_relu.json'
import { ARABE_RELU } from './langueLien'

// Le même témoin est affirmé côté messages (`apps/portail/tests/test_txt_messages_client.py`).
describe('question N — l’arabe des pages et des messages', () => {
  it('s’allume des deux côtés, ou d’aucun', () => {
    expect(ARABE_RELU).toBe(temoin.arabe_relu)
  })
})
