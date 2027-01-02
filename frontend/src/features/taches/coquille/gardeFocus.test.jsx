import { act, render, screen } from '@testing-library/react'
import { useEffect, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import useGardeFocus, { DELAI_MS } from './gardeFocus'

const Ligne = ({ id, children }) => (
  <div role="listitem" data-ligne={`tache:${id}`}>
    <button type="button" aria-label={`Fait : « T${id} »`}>o</button>
    <button type="button" className="ligne-corps-bouton">{`T${id}`}</button>
    {children}
  </div>
)
const poste = {}
const agir = (suite) => act(async () => { poste.setVue(suite); await Promise.resolve() })
function Ecran({ depart }) {
  useGardeFocus()
  const [vue, setVue] = useState(depart)
  useEffect(() => { poste.setVue = setVue }, [])
  return (
    <div className="tch"><div className="tch-page"><h1 className="entete-titre">À trier</h1>{vue}</div></div>
  )
}
const lignes = (...ids) => ids.map((id) => <Ligne key={id} id={id} />)
const attendre = () => act(async () => { await Promise.resolve(); vi.advanceTimersByTime(DELAI_MS + 5) })
const fait = (id) => screen.getByRole('button', { name: `Fait : « T${id} »` })

describe('le focus ne tombe jamais dans le vide', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('la ligne part : le même bouton de la ligne suivante, sinon de la précédente', async () => {
    render(<Ecran depart={lignes(1, 2, 3)} />)
    fait(2).focus()
    await agir(lignes(1, 3))
    await attendre()
    expect(fait(3)).toHaveFocus()
    await agir(lignes(1))
    await attendre()
    expect(fait(1)).toHaveFocus()
  })

  it('la dernière ligne part : le titre de l\'écran', async () => {
    render(<Ecran depart={lignes(1)} />)
    fait(1).focus()
    await agir(<p>Rien à trier.</p>)
    await attendre()
    expect(screen.getByRole('heading', { name: 'À trier' })).toHaveFocus()
  })

  it('★ : la tâche change de section, le focus la suit', async () => {
    render(<Ecran depart={<><section key="a" />{<section key="b">{lignes(1, 2)}</section>}</>} />)
    fait(1).focus()
    await agir(<><section key="a">{lignes(1)}</section><section key="b">{lignes(2)}</section></>)
    await attendre()
    expect(fait(1)).toHaveFocus()
  })

  it('« Suivant » de la revue : la carte change, le focus reste sur « Suivant »', async () => {
    render(<Ecran depart={<button key="1" type="button">Suivant</button>} />)
    screen.getByRole('button', { name: 'Suivant' }).focus()
    await agir(<button key="2" type="button">Suivant</button>)
    await attendre()
    expect(screen.getByRole('button', { name: 'Suivant' })).toHaveFocus()
  })

  it('dans une feuille ouverte, le bouton touché part : le focus reste dans la feuille, à côté de lui', async () => {
    const feuille = (...noms) => [...lignes(1), <div key="f" role="dialog"><button type="button">Fermer</button><div>{noms.map((n) => <button key={n} type="button">{n}</button>)}</div></div>]
    render(<Ecran depart={feuille('Reporter', 'Fait')} />)
    screen.getByRole('button', { name: 'Reporter' }).focus()
    await agir(feuille('Fait'))
    await attendre()
    expect(screen.getByRole('button', { name: 'Fait' })).toHaveFocus()
  })

  it('un écran qui pose le focus lui-même garde la main', async () => {
    render(<Ecran depart={lignes(1, 2)} />)
    fait(1).focus()
    await agir([<button key="x" type="button">Prévu</button>, ...lignes(2)])
    screen.getByRole('button', { name: 'Prévu' }).focus()
    await attendre()
    expect(screen.getByRole('button', { name: 'Prévu' })).toHaveFocus()
  })

  it('un clic dans le vide n\'est pas une perte : le focus ne revient pas de lui-même', async () => {
    render(<Ecran depart={lignes(1, 2)} />)
    fait(1).focus()
    fait(1).blur()
    await agir(lignes(1, 2, 3))
    await attendre()
    expect(document.body).toHaveFocus()
  })
})
