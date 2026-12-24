import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest'
import { render, screen, cleanup, waitFor, act } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { documentContrat } from '../../../test/fixtures/contractSamples'

/* Dossier ARCHIVÉ (`contexte.archive`) : le tiroir « Avancé » ne garde AUCUN bouton d'écriture actif, sur aucun onglet.
   Le balayage lit le registre des onglets ; seuls les gestes de LECTURE listés ci-dessous restent actifs. */

vi.mock('../../../hooks/useHasPermission', () => ({
  useHasPermission: () => true, useIsAdmin: () => false, useCanListAssignableUsers: () => true,
}))

// Toutes les lectures rendent l'échantillon de contrat du serveur : les écrans affichent leurs gestes.
vi.mock('../../../api/axios', async () => {
  const { documentContrat: document } = await import('../../../test/fixtures/contractSamples')
  const lireContrat = (nom, variante = 'exemple') => {
    try {
      const contrat = document('calepinage', nom)
      return contrat[variante] ?? contrat.exemple ?? {}
    } catch { return {} }
  }
  const NOMS = {
    '': 'calepinage_detail', 'design-context': 'calepinage_design_context', layout: 'roof_layout_v2.schema',
    resultat: 'calepinage_resultat', 'pose-reelle': 'calepinage_asbuilt_ecarts', 'schema-unifilaire': 'calepinage_sld',
    parcours: 'calepinage_parcours_guide', 'dossiers-reglementaires': 'dossiers_reglementaires',
    comparer: 'variantes_comparer', 'bom-fixation': 'calepinage_fixation_bom', 'export-projet.json': 'export_projet',
  }
  const lire = (url) => {
    if (/parametres\/$/.test(url)) return lireContrat('parametres_calepinage')
    if (/systemes-fixation/.test(url)) return lireContrat('calepinage_systemes_fixation')
    const chemin = /calepinages\/\d+\/(.*?)\/?$/.exec(url)?.[1]
    if (chemin === undefined) return {}
    if (chemin === 'versions') return lireContrat('calepinage_versions_liste', 'exemple_liste')
    if (/^versions\/\d+\/diff$/.test(chemin)) return lireContrat('calepinage_versions_diff')
    if (chemin === 'variantes') return lireContrat('calepinage_variantes_liste', 'exemple_liste')
    return lireContrat(NOMS[chemin] ?? `calepinage_${chemin.replace(/[-/.]/g, '_')}`)
  }
  const refuser = () => Promise.reject(new Error('dossier archivé'))
  return {
    default: {
      get: async (url) => ({ data: lire(String(url)), headers: {} }),
      post: refuser, put: refuser, patch: refuser, delete: refuser,
      interceptors: { request: { use() {} }, response: { use() {} } }, defaults: { headers: { common: {} } },
    },
  }
})

import Rail from './Rail'
import { ONGLETS } from './onglets'

const RAISON = 'Dossier archivé — restaurez-le pour modifier.'
const CTX = documentContrat('calepinage', 'calepinage_design_context').exemple
const ARCHIVE = { ...CTX, archive: true, modifiable: false, permissions: { peut_modifier: true, peut_relever: true } }

// LECTURES : expliquer, télécharger, prévisualiser, déplier, naviguer, changer de vue ou de sélection.
const LECTURES = /^(\?|Pourquoi ce chiffre|Télécharger|Aperçu|Voir|Régler dans|Exporter|Comparer avec|Où va|Réessayer|Irradiation|Couleur de la lumière|Teinter par|Affecter les chaînes$|Comparer des capacités)/
const LECTURES_REPERES = /^(cal234-module-|acal617-lien)/

// Les sélecteurs de COMPARAISON (quelle variante, quelle version) ne changent que la vue.
const CHOIX_DE_VUE = /^(Variante de (gauche|droite)|Version|État)/

const boutonsActifs = (racine) => [...racine.querySelectorAll('button, input[type="file"]')]
  .filter((b) => !b.matches(':disabled') && b.getAttribute('aria-disabled') !== 'true' && b.getAttribute('role') !== 'tab')

const nom = (b) => ((b.textContent || b.getAttribute('aria-label') || '').trim() || b.getAttribute('data-testid') || b.id || b.type)

async function monter(cle, contexte) {
  render(
    <MemoryRouter initialEntries={[`/calepinage/7?mode=expert&onglet=${cle}`]}>
      <Routes>
        <Route path="/calepinage/:id" element={(
          <Rail calepinageId={7} contexte={contexte} lectureSeule={contexte.archive === true}
            expert onBasculerExpert={() => {}} dansCoque />
        )} />
      </Routes>
    </MemoryRouter>,
  )
  const panneau = await screen.findByTestId('cal-onglet-panneau')
  await waitFor(() => {
    expect(panneau.textContent).not.toMatch(/Chargement/)
    expect(panneau.querySelector('[aria-label="Chargement…"]')).toBeNull()
  }, { timeout: 30000 })
  for (let tour = 0; tour < 5; tour += 1) await act(async () => {})
  return panneau
}

beforeAll(async () => { await import('./panneauxAtelier'); await import('./panneauxChantier') }, 600000)
afterEach(() => { cleanup() })

describe('Rail — dossier archivé : aucun bouton d’écriture actif dans « Avancé »', () => {
  it.each(ONGLETS.map((o) => o.cle))('onglet %s', async (cle) => {
    const panneau = await monter(cle, ARCHIVE)
    expect(screen.queryByTestId('cal-onglet-erreur')).toBeNull()
    expect(screen.getByText(RAISON)).toBeInTheDocument()
    const ecritures = boutonsActifs(panneau)
      .filter((b) => !(b.getAttribute('role') === 'combobox' && CHOIX_DE_VUE.test(b.getAttribute('aria-label') ?? '')))
      .filter((b) => !LECTURES.test(nom(b)) && !LECTURES_REPERES.test(b.getAttribute('data-testid') ?? ''))
      .map(nom)
    expect(ecritures).toEqual([])
  }, 60000)

  it('dossier ouvert non archivé : les mêmes écritures restent actives, sans la raison', async () => {
    const panneau = await monter('releve', { ...CTX, archive: false })
    expect(screen.queryByText(RAISON)).toBeNull()
    await waitFor(() => expect(boutonsActifs(panneau).map(nom)).toContain('+ Ajouter une chaîne'))
  }, 60000)
})
