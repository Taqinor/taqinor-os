import { vi } from 'vitest'

/* Panneau devis et dialogue « Signé » rendus vides : les suites de la fiche qui
   ne les regardent pas importent ce module (ses `vi.mock` valent pour elles). */
vi.mock('../pages/crm/leads/LeadDevisPanel', () => ({ default: () => null }))
vi.mock('../pages/crm/leads/SigneDialog', () => ({ default: () => null }))
