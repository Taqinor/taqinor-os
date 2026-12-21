/* global process */
import { describe, it, expect, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const feuille = readFileSync(resolve(process.cwd(), 'src/styles/calepinage/50-coque-atelier.css'), 'utf8')

/* ACAL2164 — maquettes v2 Main et Documents : la tuile ACTIVE du rail (600, 12 px, dans 60 px) porte `letter-spacing: -0.02em` ;
   sans lui le mot « Documents » touche les bords de son bouton. On pose la feuille réelle dans le DOM et on lit le style calculé. */
describe('Rail — la tuile active serre ses lettres comme la maquette v2', () => {
  afterEach(() => { document.head.innerHTML = ''; document.body.innerHTML = '' })

  it('la tuile active a -0.02em, les autres tuiles gardent l’espacement normal', () => {
    const style = document.createElement('style')
    style.textContent = feuille
    document.head.appendChild(style)
    document.body.innerHTML = `<div class="cal-coque"><button class="cal-rail-etape" aria-current="step" id="a">Documents</button>`
      + '<button class="cal-rail-etape" id="b">Panneaux</button></div>'
    expect(getComputedStyle(document.getElementById('a')).getPropertyValue('letter-spacing')).toBe('-0.02em')
    expect(getComputedStyle(document.getElementById('b')).getPropertyValue('letter-spacing')).not.toBe('-0.02em')
  })
})
