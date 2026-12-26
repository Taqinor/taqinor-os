/* PEM27/PEM31 — « Ma prise en main » : la carte est montée par ses écrans hôtes ;
   l'accueil et « tous mes gestes » ont leur page, sans entrée de menu.
   PEM45/46 — les écrans du Directeur (« Prises en main »). */
import { lazy } from 'react'
import { UserCheck } from 'lucide-react'
import { appGlyph } from '../../lib/apps/appGlyph'

const SuiviDirecteurPage = lazy(() => import('./priseEnMain/SuiviDirecteurPage'))
const ReglagesGestesPage = lazy(() => import('./priseEnMain/ReglagesGestesPage'))
const ReferentPage = lazy(() => import('./priseEnMain/ReferentPage'))
const FicheEmployePage = lazy(() => import('./priseEnMain/FicheEmployePage'))
const BienvenuePage = lazy(() => import('./priseEnMain/BienvenuePage'))
const PageGestes = lazy(() => import('./priseEnMain/PanneauAide').then((m) => ({ default: m.PageGestes })))

// Même règle d'accès que la garde serveur (PEM6) : gérer les comptes ; un compte sans rôle fin retombe sur son palier.
const GARDE = { roles: ['responsable', 'admin'], perm: 'users_gerer', permRepliPalier: true }

const config = {
  // La clé de la FONCTION (`fonctions` du manifest de `apps/onboarding`), livrée éteinte : tant qu'elle
  // l'est, `/auth/me/` la sert dans `modules_desactives` et le registre retire section, tuile et routes.
  key: 'prise_en_main',
  order: 200,
  nav: {
    label: 'Prise en main',
    icon: appGlyph(UserCheck),
    accent: 'azur',
    items: [
      { to: '/prises-en-main', label: 'Prises en main', icon: <UserCheck size={17} strokeWidth={1.75} aria-hidden="true" />, ...GARDE },
    ],
  },
  titles: [['/prises-en-main', 'Prise en main']],
  sectionLabels: { 'prises-en-main': 'Prises en main' },
  routes: [
    { path: '/prise-en-main', component: BienvenuePage },
    { path: '/prise-en-main/gestes', component: PageGestes },
    { path: '/prise-en-main/suivi/:id', component: ReferentPage },
    { path: '/prises-en-main', component: SuiviDirecteurPage, ...GARDE },
    { path: '/prises-en-main/reglages', component: ReglagesGestesPage, ...GARDE },
    { path: '/prises-en-main/:id', component: FicheEmployePage, ...GARDE },
  ],
}

export default config
