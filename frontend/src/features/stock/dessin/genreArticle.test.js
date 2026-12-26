import { describe, expect, it } from 'vitest'
import { genreArticle } from './genreArticle'

describe('genreArticle', () => {
  it.each([
    [{ nom: 'Coffret AC 63 A' }, 'coffret'],
    [{ nom: 'Câble solaire 6 mm² noir' }, 'cable'],
    [{ nom: 'Connecteur MC4, la paire' }, 'connecteur'],
    [{ nom: 'Rail aluminium 4,20 m' }, 'rail'],
    [{ nom: 'Crochet de toit pour tuile' }, 'crochet'],
    [{ nom: 'Jinko Tiger Neo', categorie: { nom: 'Divers', type_equipement: 'panneau' } }, 'panneau'],
    [{ nom: 'SUN2000-6KTL', categorie: { nom: 'Onduleurs réseau' } }, 'onduleur'],
    [{ nom: 'Onduleur hybride Deye 12 kW' }, 'onduleur'],
    [{ nom: 'Bride de fixation' }, 'crochet'],
    [{ nom: 'Transport' }, null],
    [null, null],
  ])('%j → %s', (produit, genre) => expect(genreArticle(produit)).toBe(genre))
})
