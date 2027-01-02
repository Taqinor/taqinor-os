import { vi } from 'vitest'

/* Doublure d'API de réglages : toute lecture rend deux lignes distinctes, pour
   que les boutons répétés d'une liste (monter, archiver, supprimer) existent. */
const ligne = (id) => {
  const nom = `Ligne ${id}`
  return {
    id, cle: `c${id}`, code: `c${id}`, nom, libelle: nom, label: nom, ordre: id, actif: true,
    archived: false, protege: false, en_usage: 0, phase: 'avant', type: 'texte', obligatoire: true,
    etapes: [{ id: id * 10, libelle: `Étape ${id}`, actif: true }], items: [], options: [],
  }
}

export function apiDeuxLignes() {
  const methodes = {}
  return new Proxy(methodes, {
    get: (t, k) => {
      if (k === 'then' || typeof k !== 'string') return undefined
      t[k] ??= vi.fn(() => Promise.resolve({ data: [ligne(1), ligne(2)] }))
      return t[k]
    },
  })
}
