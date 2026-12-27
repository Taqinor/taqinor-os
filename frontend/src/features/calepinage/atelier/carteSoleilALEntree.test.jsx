import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { carteSoleilAllumee, useCarteSoleilALEntree } from './carteSoleilALEntree'

/* ACAL1984 — le crochet partagé par l'écran guidé (EtapePanneaux) et la coque en Expert. La fausse bascule se comporte
   comme celle de `shadingUi.ts` : un clic inverse `aria-pressed`. */
function monterBascule(presse = false) {
  document.body.innerHTML = `<button id="rp9-heatmap-toggle" aria-pressed="${presse}">carte</button>`
  const bouton = document.getElementById('rp9-heatmap-toggle')
  const clics = []
  bouton.addEventListener('click', () => {
    clics.push(bouton.getAttribute('aria-pressed'))
    bouton.setAttribute('aria-pressed', String(bouton.getAttribute('aria-pressed') !== 'true'))
  })
  return { bouton, clics }
}

describe('ACAL1984 — useCarteSoleilALEntree', () => {
  afterEach(() => { document.body.innerHTML = '' })

  it('hors de l’étape (actif faux) : aucun clic, la carte reste éteinte', () => {
    const { clics } = monterBascule()
    renderHook(() => useCarteSoleilALEntree(false))
    expect(clics).toEqual([])
    expect(carteSoleilAllumee()).toBe(false)
  })

  it('entrée (actif vrai) : la carte est allumée une fois ; sortie (actif faux) : éteinte', () => {
    const { clics } = monterBascule()
    const { rerender } = renderHook(({ actif }) => useCarteSoleilALEntree(actif), { initialProps: { actif: true } })
    expect(clics).toEqual(['false'])
    expect(carteSoleilAllumee()).toBe(true)
    rerender({ actif: true })
    expect(clics).toHaveLength(1) // un nouveau rendu ne reclique pas
    rerender({ actif: false })
    expect(carteSoleilAllumee()).toBe(false)
    expect(clics).toEqual(['false', 'true'])
  })

  it('éteinte par l’utilisateur pendant l’étape : elle le reste, la sortie ne la rallume pas', () => {
    const { bouton, clics } = monterBascule()
    const { rerender, unmount } = renderHook(({ actif }) => useCarteSoleilALEntree(actif), { initialProps: { actif: true } })
    bouton.click() // le choix de l'utilisateur
    expect(carteSoleilAllumee()).toBe(false)
    rerender({ actif: true })
    expect(carteSoleilAllumee()).toBe(false)
    unmount()
    expect(carteSoleilAllumee()).toBe(false)
    expect(clics).toEqual(['false', 'true'])
  })

  it('lot 90 (B60) — le constructeur n’écoute pas encore : le geste est rejoué jusqu’à ce que la carte s’allume, puis plus', () => {
    vi.useFakeTimers()
    try {
      document.body.innerHTML = '<button id="rp9-heatmap-toggle" aria-pressed="false">carte</button>'
      renderHook(() => useCarteSoleilALEntree(true))
      expect(carteSoleilAllumee()).toBe(false)
      const { bouton, clics } = monterBascule() // le constructeur est prêt
      vi.advanceTimersByTime(1000)
      expect(carteSoleilAllumee()).toBe(true)
      bouton.click() // éteinte par l'utilisateur : elle le reste
      vi.advanceTimersByTime(5000)
      expect(clics).toEqual(['false', 'true'])
    } finally { vi.useRealTimers() }
  })

  it('déjà allumée à l’entrée : aucun clic, ni à l’entrée ni à la sortie', () => {
    const { clics } = monterBascule(true)
    const { unmount } = renderHook(() => useCarteSoleilALEntree(true))
    unmount()
    expect(clics).toEqual([])
    expect(carteSoleilAllumee()).toBe(true)
  })
})
