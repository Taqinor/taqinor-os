import { afterEach, describe, expect, it, vi } from 'vitest'
import viserChamp from './viserChamp'

const attendre = () => new Promise(r => { setTimeout(r, 0) })
let arreter
const poser = () => {
  document.body.innerHTML = '<div id="liste"></div><input id="cible">'
  const champ = document.getElementById('cible')
  let haut = 400
  champ.getBoundingClientRect = () => ({ top: haut })
  champ.scrollIntoView = vi.fn(() => { haut = 400 })
  const pousser = () => {
    haut = 5062
    document.getElementById('liste').append(document.createElement('p'))
    return attendre()
  }
  return { champ, pousser }
}

describe('viserChamp', () => {
  afterEach(() => arreter?.())

  it('ramène le champ à l’écran quand une liste se charge au-dessus', async () => {
    const { champ, pousser } = poser()
    arreter = viserChamp('#cible')
    expect(document.activeElement).toBe(champ)
    await pousser()
    expect(champ.scrollIntoView).toHaveBeenCalledTimes(2)
  })
  it.each(['wheel', 'touchstart', 'pointerdown', 'keydown'])('laisse la page tranquille après un geste (%s)', async (geste) => {
    const { champ, pousser } = poser()
    arreter = viserChamp('#cible')
    window.dispatchEvent(new Event(geste))
    await pousser()
    expect(champ.scrollIntoView).toHaveBeenCalledTimes(1)
  })
  it('attend un champ qui arrive après une lecture serveur', async () => {
    document.body.innerHTML = ''
    arreter = viserChamp('#tardif')
    document.body.innerHTML = '<input id="tardif">'
    await attendre()
    expect(document.activeElement.id).toBe('tardif')
  })
})
