import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

/* S8 — les écrans de pilotage parlent en mots simples : ni sigle ni anglais
   dans ce qui s'affiche (les commentaires sont ignorés). */

const ECRANS = [
  'pages/reporting/SavSlaPage.jsx',
  'pages/reporting/FieldServiceReportPage.jsx',
  'pages/reporting/TechnicienScorecardPage.jsx',
  'pages/reporting/PilotageChantiersPage.jsx',
  'pages/reporting/DashboardsTvPage.jsx',
  'pages/reporting/DashboardConfigPage.jsx',
  'pages/reporting/DashboardSharePage.jsx',
  'features/reporting/RepartitionLangueWidget.jsx',
]

const INTERDITS = /First-time|\bMTTR\b|\bFTF\b|% récidive|Backlog vieilli|post-MES|KPI fédérés|CA mensuel|tokenisé|sans login|\b(un|Un|le|ce) dashboard|Aucun dashboard|des dashboards|Dashboard #|Dashboard à|'Dashboard'|>Dashboard</

const sansCommentaires = (source) => source
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '')

describe('S8 — libellés français', () => {
  it.each(ECRANS)('%s', (chemin) => {
    const source = sansCommentaires(readFileSync(resolve(SRC, chemin), 'utf8'))
    expect(source.match(INTERDITS)?.[0] ?? null).toBeNull()
  })
})
