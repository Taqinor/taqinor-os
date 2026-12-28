import { vi } from 'vitest'

/* `crmApi` entier en espions : chaque méthode appelée naît à la demande et rend
   `{ data: [] }` tant qu'un cas ne pose pas sa réponse. Usage :
     vi.mock('…/api/crmApi', async () => (await import('…/test/crmApiVide')).crmApiVide()) */
export function crmApiVide() {
  const vide = () => Promise.resolve({ data: [] })
  const defaut = {}
  return { default: new Proxy(defaut, { get: (t, k) => (k in t ? t[k] : (t[k] = vi.fn(vide))) }) }
}
