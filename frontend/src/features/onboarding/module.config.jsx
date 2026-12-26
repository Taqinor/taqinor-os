/* PEM45/46 — les écrans du Directeur (« Prises en main »). La carte PEM27
   (`priseEnMain/CartePriseEnMain.jsx`) reste montée par ses écrans hôtes. */
import { lazy } from 'react'
import { UserCheck } from 'lucide-react'
import { appGlyph } from '../../lib/apps/appGlyph'
import { priseEnMainEteinte } from './priseEnMain/interrupteur'

// Miroir de la garde serveur (PEM6) : gérer les comptes ; un compte sans rôle fin retombe sur son palier.
const GARDE = { roles: ['responsable', 'admin'], perm: 'users_gerer', permRepliPalier: true }
const ITEMS = [
  { to: '/prises-en-main', label: 'Prises en main', icon: <UserCheck size={17} strokeWidth={1.75} aria-hidden="true" />, ...GARDE },
]

const config = {
  key: 'onboarding',
  order: 200,
  nav: {
    label: 'Prise en main',
    icon: appGlyph(UserCheck),
    accent: 'azur',
    // Lu à chaque rendu du menu : interrupteur éteint → aucune entrée, aucune tuile.
    get items() { return priseEnMainEteinte() ? [] : ITEMS },
  },
  titles: [['/prises-en-main', 'Prise en main']],
  sectionLabels: { 'prises-en-main': 'Prises en main' },
  routes: [
    { path: '/prises-en-main', component: lazy(() => import('./priseEnMain/SuiviDirecteurPage')), ...GARDE },
    { path: '/prises-en-main/reglages', component: lazy(() => import('./priseEnMain/ReglagesGestesPage')), ...GARDE },
    { path: '/prises-en-main/:id', component: lazy(() => import('./priseEnMain/FicheEmployePage')), ...GARDE },
  ],
}

export default config
