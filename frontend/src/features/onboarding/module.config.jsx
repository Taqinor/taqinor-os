/* PEM27/PEM31 — « Ma prise en main » : la carte est montée par ses écrans hôtes ;
   l'accueil et « tous mes gestes » ont leur page, sans entrée de menu. */
import { lazy } from 'react'

const BienvenuePage = lazy(() => import('./priseEnMain/BienvenuePage'))
const PageGestes = lazy(() => import('./priseEnMain/PanneauAide').then((m) => ({ default: m.PageGestes })))

const config = {
  key: 'onboarding',
  order: 200,
  routes: [
    { path: '/prise-en-main', component: BienvenuePage },
    { path: '/prise-en-main/gestes', component: PageGestes },
  ],
}

export default config
