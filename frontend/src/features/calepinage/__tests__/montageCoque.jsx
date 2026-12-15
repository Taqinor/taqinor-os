/* Aides de test partagées : la coque montée sur la route de l'application, les feuilles réelles chargées sous jsdom. */
import process from 'node:process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

// `Coque` est passée par le test : ses doubles (vi.mock) restent les siens.
export const coqueSurRoute = (Coque, onglet) => (
  <MemoryRouter initialEntries={[`/calepinage/1?onglet=${onglet}`]}>
    <Routes>
      <Route
        path="/calepinage/:id"
        element={<Coque calepinageId={1} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }} />}
      />
    </Routes>
  </MemoryRouter>
)

export function chargerFeuilles(...noms) {
  const style = document.createElement('style')
  style.textContent = noms.map((f) => readFileSync(resolve(process.cwd(), `src/styles/calepinage/${f}`), 'utf8')).join('\n')
  document.head.appendChild(style)
  return style
}
