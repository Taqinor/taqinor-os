import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cwd } from 'node:process'
import { render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { PAGES_CLIENT } from './adresses'
import HorsDuClient from './HorsDuClient'

const src = (f) => join(cwd(), 'src', f)

describe('POI-2 — entrée des liens client', () => {
  it('chaque adresse a sa page, et la page est celle que le préchargement annonce', () => {
    const entree = readFileSync(src('features/lien/entree/AppliClient.jsx'), 'utf8')
    for (const [adresse, page] of Object.entries(PAGES_CLIENT)) {
      expect(existsSync(src(page)), page).toBe(true)
      const importee = entree.match(new RegExp(`'${adresse}': lazy\\(\\(\\) => import\\('([^']+)'\\)`))?.[1]
      expect(page, adresse).toBe(`${importee.replace(/^\.\.\/\.\.\/\.\.\//, '').replace(/^\.\.\/\.\.\//, 'features/')}.jsx`)
    }
    expect(entree.match(/: lazy\(/g)).toHaveLength(Object.keys(PAGES_CLIENT).length)
  })

  it('chaque page est dans la feuille de styles du client', () => {
    const css = readFileSync(src('features/lien/entree/client.css'), 'utf8')
    const sources = [...css.matchAll(/@source "((?:\.\.\/)+)([^"]+)"/g)]
      .map((m) => ({ '../': 'features/lien/', '../../': 'features/', '../../../': '' }[m[1]] + m[2]).replace(/\*\*.*$/, ''))
    for (const page of Object.values(PAGES_CLIENT)) expect(sources.some((s) => page.startsWith(s)), page).toBe(true)
  })

  it('une adresse de l’application est redemandée au serveur, avec ses paramètres', async () => {
    const ouvrir = vi.fn()
    const routeur = createMemoryRouter([{ path: '*', element: <HorsDuClient ouvrir={ouvrir} /> }], { initialEntries: ['/login?next=%2Fa#b'] })
    render(<RouterProvider router={routeur} />)
    await waitFor(() => expect(ouvrir).toHaveBeenCalledWith('/login?next=%2Fa#b'))
    expect(screen.getByRole('status')).toHaveTextContent('Chargement de votre page…')
  })

  it('l’attente de l’écran est la même que celle du HTML brut : rien ne saute', () => {
    const html = readFileSync(join(cwd(), 'client.html'), 'utf8')
    expect(html).toContain('<p role="status" style="margin:0;padding:24px 20px;font:500 14px system-ui,sans-serif">Chargement de votre page…</p>')
  })
})
