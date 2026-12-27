// AGNR31 — `validate()` dit ce que `lignesEnvoyees` ne gardera pas : une
// ligne « prix à renseigner » bloque (nommée) et ne satisfait plus la garde
// « au moins une pompe » ; une ligne produit à quantité 0 est annoncée
// (avertissement non bloquant) au lieu de disparaître.
//
// Run : npx vitest run src/pages/ventes/DevisGenerator.agnrLignesNonEnregistrables.test.jsx
import { describe, it, expect, vi } from 'vitest'
import { cycleEcran } from '../../test/cycleEcran'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'

import { DATE_FIGEE, monter, attendreStable, DEVIS_AGRICOLE_POMPE, DEVIS_REGISTRE, CATALOGUE } from './DevisGeneratorGoldenHarnais'

vi.mock('../../api/crmApi', async () => (await import('../../test/mocksApiDevis.js')).apiAutoMock())
vi.mock('../../api/stockApi', async () => (await import('../../test/mocksApiDevis.js')).apiAutoMock())
vi.mock('../../api/parametresApi', async () => (await import('../../test/mocksApiDevis.js')).apiAutoMock())
vi.mock('../../api/ventesApi', async () => (await import('../../test/mocksApiDevis.js')).apiAutoMock())

cycleEcran({ date: DATE_FIGEE })

const taper = async (el, v) => { await act(async () => { fireEvent.change(el, { target: { value: v } }) }) }
const enregistrer = async () => {
  const b = [...document.querySelectorAll('button')]
    .find((x) => /Enregistrer les modifications/.test(x.textContent || ''))
  await act(async () => { fireEvent.click(b) })
}
const SMART = CATALOGUE.find((p) => /Smart Meter/.test(p.nom))

describe('AGNR31 — lignes que l’enregistrement ne gardera pas', () => {
  it('ACAL1326 — (a) pompage : la seule pompe est « prix à renseigner » ⇒ bloqué, nommée, aucun envoi', async () => {
    // Le devis agricole SANS sa ligne pompe ; la pompe est un placeholder.
    const devis = { ...DEVIS_AGRICOLE_POMPE, lignes: DEVIS_AGRICOLE_POMPE.lignes.filter((l) => !/Pompe/.test(l.designation)) }
    const vue = await monter(`/ventes/devis/nouveau?edit=${devis.id}`, { devis })
    await attendreStable(vue.container, act)
    await act(async () => {
      fireEvent.click([...document.querySelectorAll('button')].find((b) => /Ajouter ligne/.test(b.textContent || '')))
    })
    // La dernière ligne ajoutée : désignation, quantité 1, prix 0.
    const derniere = [...document.querySelectorAll('tr[data-line-key]')].at(-1)
    const champs = [...derniere.querySelectorAll('input')]
    await taper(champs[0], 'Pompe OSP 30-5 — prix à renseigner')
    await taper(derniere.querySelector('[data-role="line-qty"]'), '1')
    await attendreStable(vue.container, act)
    // R5-01 (recette 22/11) — le refus se DIT comme un refus (jamais « ne sera
    // pas enregistrée », lu comme un avertissement) et le bandeau est amené
    // sous les yeux : un clic sur « Créer » en haut de page n'est jamais muet.
    const defile = vi.spyOn(window.HTMLElement.prototype, 'scrollIntoView')
    await enregistrer()
    await attendreStable(vue.container, act)
    expect(vue.ventesApi.replaceLignesDevis).not.toHaveBeenCalled()
    expect(screen.getByTestId('erreur-enregistrement').textContent)
      .toBe('Enregistrement bloqué : 1 ligne « prix à renseigner » (Pompe OSP 30-5) — '
        + 'saisissez son prix dans Stock ou supprimez la ligne.')
    // ACAL1326 — le refus est ANNONCÉ : un [role=alert] de la page le porte.
    expect(screen.getAllByRole('alert').some((a) => (a.textContent || '')
      .includes('Enregistrement bloqué : 1 ligne « prix à renseigner »'))).toBe(true)
    await waitFor(() => expect(defile.mock.contexts.map((el) => el.dataset?.testid))
      .toContain('erreur-enregistrement'))
    defile.mockRestore()
  }, 150000)

  it('(b) une ligne produit à prix tapé passée à quantité 0 ⇒ avertie, l’envoi part sans elle', async () => {
    const devis = {
      ...DEVIS_REGISTRE,
      lignes: [...DEVIS_REGISTRE.lignes, {
        id: 3, produit: SMART.id, designation: 'Smart Meter', quantite: '1', prix_unitaire: '1000.00',
        taux_tva: '20.00', remise: '0.00', ordre: 2, type_ligne: 'produit', optionnelle: false,
        variante: '', prix_manuel: true,
      }],
    }
    const vue = await monter(`/ventes/devis/nouveau?edit=${devis.id}`, { devis })
    await attendreStable(vue.container, act)
    const qtes = [...document.querySelectorAll('[data-role="line-qty"]')]
    await taper(qtes[2], '0')
    await attendreStable(vue.container, act)
    // Annoncé AVANT l'envoi.
    expect(screen.getByTestId('avis-quantite-nulle').textContent)
      .toBe('1 ligne à quantité 0 ne sera pas enregistrée : Smart Meter')
    await enregistrer()
    await waitFor(() => expect(vue.ventesApi.replaceLignesDevis).toHaveBeenCalled(), { timeout: 5000 })
    const [, lignes] = vue.ventesApi.replaceLignesDevis.mock.calls.at(-1)
    expect(lignes).toHaveLength(2)
  }, 60000)

  // Lot 90 (B67) — le serveur additionne TOUTES les lignes d'un devis à une option : 21 120 + 19 420 + 19 200 (batterie) = 59 740 TTC.
  it('lot 90 — pompage avec une ligne de batterie : le total la compte et l’enregistrement la garde', async () => {
    const batterie = CATALOGUE.find((p) => /Batterie/.test(p.nom))
    const devis = {
      ...DEVIS_AGRICOLE_POMPE,
      lignes: [...DEVIS_AGRICOLE_POMPE.lignes, {
        id: 5, produit: batterie.id, designation: batterie.nom, quantite: '1.00', prix_unitaire: '16000.00',
        taux_tva: '20.00', remise: '0.00', ordre: 4, type_ligne: 'produit', optionnelle: false, variante: '',
      }],
    }
    const vue = await monter(`/ventes/devis/nouveau?edit=${devis.id}`, { devis })
    await attendreStable(vue.container, act)
    const total = Number(screen.getByTestId('gen-rail-total').textContent.replace(/\D/g, ''))
    expect(Math.abs(total - 59740), `total affiché ${total}`).toBeLessThanOrEqual(100) // palier commercial de 100 MAD
    await enregistrer()
    await waitFor(() => expect(vue.ventesApi.replaceLignesDevis).toHaveBeenCalled(), { timeout: 5000 })
    const [, lignes] = vue.ventesApi.replaceLignesDevis.mock.calls.at(-1)
    expect(lignes.map((l) => l.designation)).toEqual(devis.lignes.map((l) => l.designation))
  }, 60000)

  it('lot 90 — « Nettoyage des panneaux » × 2 ne gonfle pas l’éditeur : 12 panneaux, 8,58 kWc', async () => {
    const [panneau, ...autres] = DEVIS_REGISTRE.lignes
    const devis = {
      ...DEVIS_REGISTRE,
      lignes: [{ ...panneau, quantite: '12' }, ...autres, {
        id: 3, produit: SMART.id, designation: 'Nettoyage des panneaux, 1re année', quantite: '2', prix_unitaire: '500.00',
        taux_tva: '20.00', remise: '0.00', ordre: 2, type_ligne: 'produit', optionnelle: false, variante: '', prix_manuel: true,
      }],
    }
    const vue = await monter(`/ventes/devis/nouveau?edit=${devis.id}`, { devis })
    await attendreStable(vue.container, act)
    const rail = screen.getByTestId('gen-rail-systeme').textContent
    expect(rail).toMatch(/8,58\s*kWc/)
    expect(rail).toContain('12 panneaux')
  }, 60000)

  // Lot 90 (B66) — « Réviser » ouvre la version suivante SUR L'ÉCRAN DÉJÀ OUVERT (`reviserEtOuvrir` → `?edit=` change seul).
  it('lot 90 — la version ouverte depuis l’éditeur est relue : ses panneaux et ses lignes, jamais ceux de l’ancienne', async () => {
    const [panneau, ...autres] = DEVIS_REGISTRE.lignes
    const version = (id, quantite) => ({ ...DEVIS_REGISTRE, id, lignes: [{ ...panneau, quantite }, ...autres] })
    const devis = { 36: version(36, '12'), 37: version(37, '7') }
    const vue = await monter('/ventes/devis/nouveau?edit=36', {
      devis: devis[36], avant: ({ ventesApi }) => ventesApi.getDevisById.mockImplementation((id) => Promise.resolve({ data: devis[id] })),
    })
    await attendreStable(vue.container, act)
    expect(screen.getByTestId('gen-rail-systeme').textContent).toContain('12 panneaux')
    await act(async () => { vue.naviguer('/ventes/devis/nouveau?edit=37') })
    await attendreStable(vue.container, act)
    expect(screen.getByTestId('gen-rail-systeme').textContent).toContain('7 panneaux')
    await enregistrer()
    await waitFor(() => expect(vue.ventesApi.replaceLignesDevis).toHaveBeenCalled(), { timeout: 5000 })
    const [id, lignes] = vue.ventesApi.replaceLignesDevis.mock.calls.at(-1)
    expect([String(id), Number(lignes[0].quantite)]).toEqual(['37', 7])
  }, 60000)

  it('ligne_composee_a_quantite_zero_annoncee — AGNR59 : une ligne COMPOSÉE passée à 0 est annoncée', async () => {
    const devis = {
      ...DEVIS_REGISTRE,
      lignes: [...DEVIS_REGISTRE.lignes, {
        id: 3, produit: SMART.id, designation: 'Smart Meter', quantite: '1', prix_unitaire: '1000.00',
        taux_tva: '20.00', remise: '0.00', ordre: 2, type_ligne: 'produit', optionnelle: false,
        variante: '', prix_manuel: false, ligne_composee: true,
      }],
    }
    const vue = await monter(`/ventes/devis/nouveau?edit=${devis.id}`, { devis })
    await attendreStable(vue.container, act)
    const qtes = [...document.querySelectorAll('[data-role="line-qty"]')]
    await taper(qtes[2], '0')
    await attendreStable(vue.container, act)
    expect(screen.getByTestId('avis-quantite-nulle').textContent)
      .toBe('1 ligne à quantité 0 ne sera pas enregistrée : Smart Meter')
    await enregistrer()
    await waitFor(() => expect(vue.ventesApi.replaceLignesDevis).toHaveBeenCalled(), { timeout: 5000 })
    const [, lignes] = vue.ventesApi.replaceLignesDevis.mock.calls.at(-1)
    expect(lignes).toHaveLength(2)
  }, 60000)

  it('ligne_sans_produit_deux_clics_ecran — AGNR78 / AGNR73 : 1er clic averti sans envoi, 2e clic envoyé sans elle', async () => {
    const vue = await monter(`/ventes/devis/nouveau?edit=${DEVIS_REGISTRE.id}`, { devis: DEVIS_REGISTRE })
    await attendreStable(vue.container, act)
    await act(async () => {
      fireEvent.click([...document.querySelectorAll('button')].find((b) => /Ajouter ligne/.test(b.textContent || '')))
    })
    const derniere = [...document.querySelectorAll('tr[data-line-key]')].at(-1)
    await taper(derniere.querySelectorAll('input')[0], 'Câble')
    await taper(derniere.querySelector('[data-role="line-qty"]'), '2')
    await enregistrer()
    await attendreStable(vue.container, act)
    expect(vue.ventesApi.replaceLignesDevis).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('1 ligne sans produit ne sera pas enregistrée : Câble')
    await enregistrer()
    await waitFor(() => expect(vue.ventesApi.replaceLignesDevis).toHaveBeenCalled(), { timeout: 5000 })
    const [, lignes] = vue.ventesApi.replaceLignesDevis.mock.calls.at(-1)
    expect(lignes.map((l) => l.designation)).not.toContain('Câble')
  }, 60000)

  it('T4-U3-008 — le bandeau des lignes écartées porte SON bouton de confirmation : un geste, jamais un clic muet', async () => {
    const vue = await monter(`/ventes/devis/nouveau?edit=${DEVIS_REGISTRE.id}`, { devis: DEVIS_REGISTRE })
    await attendreStable(vue.container, act)
    await act(async () => {
      fireEvent.click([...document.querySelectorAll('button')].find((b) => /Ajouter ligne/.test(b.textContent || '')))
    })
    const derniere = [...document.querySelectorAll('tr[data-line-key]')].at(-1)
    await taper(derniere.querySelectorAll('input')[0], 'Câble')
    await taper(derniere.querySelector('[data-role="line-qty"]'), '2')
    await enregistrer()
    await attendreStable(vue.container, act)
    expect(vue.ventesApi.replaceLignesDevis).not.toHaveBeenCalled()
    const bandeau = document.querySelector('[data-testid="lignes-ecartees"]')
    expect(bandeau.textContent).toContain('1 ligne sans produit ne sera pas enregistrée : Câble')
    expect(bandeau.textContent).toContain('donnez-lui un produit')
    const confirmer = [...bandeau.querySelectorAll('button')]
      .find((b) => /Enregistrer sans cette ligne/.test(b.textContent || ''))
    expect(confirmer).toBeTruthy()
    await act(async () => { fireEvent.click(confirmer) })
    await waitFor(() => expect(vue.ventesApi.replaceLignesDevis).toHaveBeenCalled(), { timeout: 5000 })
    const [, lignes] = vue.ventesApi.replaceLignesDevis.mock.calls.at(-1)
    expect(lignes.map((l) => l.designation)).not.toContain('Câble')
  }, 60000)
})
