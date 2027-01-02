/* POI-2 — entrée des liens envoyés au client (client.html). Ni magasin, ni coquille, ni feuilles de
   l'application interne : le budget de ce premier chargement est tenu par check_bundle_budget.mjs. */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { initTheme } from './design/theme'
import { ThemeProvider } from './design/ThemeProvider'
import { installGlobalErrors } from './lib/globalErrors'
import { installerRechargementChunk } from './lib/journalProblemes'
import { initMonitoring } from './lib/monitoring'
import { Toaster } from './ui/Toaster'
import AppliClient from './features/lien/entree/AppliClient'
import './features/lien/entree/client.css'

initTheme()
installGlobalErrors()
installerRechargementChunk()
initMonitoring().catch(() => {})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeProvider>
      <AppliClient />
      <Toaster />
    </ThemeProvider>
  </StrictMode>,
)
