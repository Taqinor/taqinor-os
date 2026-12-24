import { describe, it, expect, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'

/* Lot 69, ACAL1807 et N4 — au téléphone, le toit d'abord. jsdom n'évalue pas les requêtes de largeur : on lit la feuille,
   on exige que TOUT y soit sous 600 px, puis on joue ses règles avec les vraies feuilles de la coque ; l'écran mesure. */
describe('Lot 69 — téléphone : carte de chiffres et bandeau de brouillon rendent la carte du toit', () => {
  afterEach(() => { document.head.querySelectorAll('style').forEach((s) => s.remove()); document.body.innerHTML = '' })
  const poser = (texte) => {
    const s = document.createElement('style')
    s.textContent = texte
    document.head.appendChild(s)
    return s
  }
  const jouer = () => {
    const lire = (f) => readFileSync(`${globalThis.process.cwd()}/src/${f}`, 'utf8')
    poser(lire('styles/calepinage/50-coque-atelier.css'))
    poser(lire('styles/calepinage/56-coque-responsive.css'))
    const feuille = poser(lire('features/calepinage/atelier/coque/telephone.css'))
    const regles = Array.from(feuille.sheet.cssRules)
    expect(regles.map((r) => r.media?.mediaText)).toEqual(['(max-width: 600px)'])
    feuille.textContent = Array.from(regles[0].cssRules).map((r) => r.cssText).join('\n')
  }
  const vu = (s) => getComputedStyle(document.querySelector(s)).display
  const puce = (dedans) => `<div class="cal-coque" data-etape="panneaux" data-expert="0" data-pl="1">
    <aside><span class="cal-tiroir-resume">12 panneaux · 8,58 kWc</span></aside><div class="cal-coque-sur-carte">
    <div class="cal-pan-puce"><div class="cal-indicateur cal-pan-puce-garde" id="chiffre">12</div>${dedans}</div></div></div>`

  it('étape Panneaux : la carte qui ne ferait que répéter la poignée du tiroir n’est pas peinte', () => {
    jouer()
    document.body.innerHTML = puce('')
    expect(vu('.cal-pan-puce')).toBe('none')
  })

  it('une phrase reste lue sur la carte ; seuls les chiffres répétés la quittent', () => {
    jouer()
    document.body.innerHTML = puce('<p class="cal-pan-puce-phrase">Hors ligne.</p>')
    expect(vu('.cal-pan-puce')).not.toBe('none')
    expect(vu('.cal-pan-puce-phrase')).not.toBe('none')
    expect(vu('#chiffre')).toBe('none')
  })

  it('bandeau du brouillon : les deux actions et « Voir le détail » sur une seule rangée', () => {
    jouer()
    document.body.innerHTML = `<div class="cal-coque" data-pl="1"><div class="cal-coque-alertes" data-deplie="0">
      <div class="cal-coque-alertes-contenu"><div class="cal-brouillon-bandeau"><p class="cal-brouillon-titre">Brouillon</p>
      <button data-testid="cal-brouillon-detail-toggle" aria-expanded="false">Voir le détail</button>
      <div class="cal-brouillon-actions"><button class="cal-brouillon-bouton" id="a">Reprendre</button>
      <button class="cal-brouillon-bouton" id="b">Effacer</button></div></div></div></div></div>`
    const rangee = (s) => getComputedStyle(document.querySelector(s))
    for (const s of ['#a', '#b']) expect(rangee(s).gridRow || rangee(s).gridRowStart).toMatch(/^2/)
  })
})
