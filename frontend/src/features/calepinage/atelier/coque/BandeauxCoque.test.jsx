/* Nouveau fichier car : BandeauxCoque.jsx n'avait aucun module de test voisin (ACAL1980).
   Le script du constructeur ne tourne pas sous vitest : le noeud qu'il écrit (`#rp9-pan-module-erreur`, marqué
   `data-ton="a-regler"` par zones.ts::direRefusModule) est posé à la main, comme il l'écrit ; la bande est jugée sur
   ce qu'elle LIT et CLIQUE. */
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react'
import { BandeauAlertes, StatutCarte } from './BandeauxCoque'
import { publierLecturePret } from '../../commun/lecturePretAEnvoyer'
import { readFileSync } from 'node:fs'
import { MemoryRouter } from 'react-router-dom'
import CoqueAtelier from './CoqueAtelier'

const relances = []
const MOTIF = 'Zone 1 : le module « Module 715 W » ne figure plus dans le catalogue de la société — rechargez le catalogue, ou choisissez un module de la liste.'

function monter(etape = 'electrique', id = null) {
  const surEtape = vi.fn()
  const r = render(
    <div className="cal-coque" data-etape={etape}>
      <BandeauAlertes calepinageId={id} />
      <button type="button" data-testid="cal-reessayer-lecture" onClick={() => relances.push(1)} hidden />
      <button type="button" data-testid="cal-etape-panneaux" onClick={surEtape}>Panneaux</button>
      <p id="rp9-pan-module-erreur" role="alert" hidden />
    </div>)
  const noeud = r.container.querySelector('#rp9-pan-module-erreur')
  const ecrire = (motif, ton = 'a-regler', code = 'module-absent') => act(async () => {
    noeud.textContent = motif
    noeud.hidden = !motif
    if (motif && ton) { noeud.dataset.ton = ton; noeud.dataset.code = code } else { delete noeud.dataset.ton; delete noeud.dataset.code }
    await Promise.resolve()
  })
  return { ...r, ecrire, surEtape }
}

afterEach(cleanup)

describe('BandeauAlertes — « module absent du catalogue » au ton « À régler » (ACAL1980)', () => {
  it('étape Électrique : le motif posé par le script s’affiche dans la bande, avec « À régler » et le lien de réparation', async () => {
    const t = monter('electrique')
    expect(screen.queryByTestId('cal-a-regler-module')).toBeNull()
    await t.ecrire(MOTIF)
    const ligne = screen.getByTestId('cal-a-regler-module')
    // Rejeu R5b : la lecture servie ne liste pas le point, le bandeau était pourtant caché (display:none, ton « info »).
    expect(ligne.getAttribute('role')).toBe('alert') // la CSS repliée ne garde visible que `role=alert` (bande 50-coque-atelier)
    expect(ligne.getAttribute('data-ton')).toBe('a-regler')
    expect(ligne.textContent).toContain('À régler')
    expect(ligne.textContent).toContain(MOTIF)
    fireEvent.click(screen.getByRole('button', { name: /choisir un module/i }))
    expect(t.surEtape).toHaveBeenCalledTimes(1) // mène à l'étape Panneaux, où se choisit le module
  })

  it('le motif disparaît quand le script le retire (le module est revenu au catalogue)', async () => {
    const t = monter('electrique')
    await t.ecrire(MOTIF)
    expect(screen.getByTestId('cal-a-regler-module')).toBeTruthy()
    await t.ecrire('')
    expect(screen.queryByTestId('cal-a-regler-module')).toBeNull()
  })

  it('un refus sans le marqueur « À régler » (refus d’un geste) n’est pas répété dans la bande', async () => {
    const t = monter('electrique')
    await t.ecrire('Zone 1 : ce module est grisé.', null)
    expect(screen.queryByTestId('cal-a-regler-module')).toBeNull()
  })

  it('étape Panneaux : le sélecteur porte déjà le motif, la bande ne le répète pas', async () => {
    const t = monter('panneaux')
    await t.ecrire(MOTIF)
    expect(screen.queryByTestId('cal-a-regler-module')).toBeNull()
  })

  it('la lecture servie liste le point (materiel_designe à régler) : « À régler » reste', async () => {
    publierLecturePret('77', null, [{ code: 'materiel_designe', etat: 'a_regler' }])
    const t = monter('electrique', '77')
    await t.ecrire(MOTIF)
    await act(async () => { await Promise.resolve() })
    expect(screen.getByTestId('cal-a-regler-module').textContent).toContain('À régler')
    publierLecturePret('77', null, [])
  })

  it('catalogue illisible : ni « À régler » ni « Choisir un module » ; le geste est « Réessayer »', async () => {
    const t = monter('electrique')
    await t.ecrire('Zone 1 : le catalogue des modules n’a pas pu être lu.', 'info', 'catalogue-illisible')
    const ligne = screen.getByTestId('cal-catalogue-illisible')
    expect(ligne.textContent).not.toContain('À régler')
    expect(screen.queryByRole('button', { name: /choisir un module/i })).toBeNull()
    relances.length = 0
    fireEvent.click(screen.getByRole('button', { name: /réessayer/i }))
    expect(relances).toHaveLength(1)
    expect(t.surEtape).not.toHaveBeenCalled()
  })
})

/* ACAL2076 (R87 D8) — la VRAIE coque montée (Expert, `?onglet=production`), sous les VRAIES feuilles de style du panneau
   (50-coque-atelier.css : le corps du panneau est une colonne flex ; 54-etape-resultats.css : la règle d'ordre). jsdom ne
   dispose rien : l'ordre visuel est recalculé comme le ferait un conteneur flex (propriété `order`, puis ordre du DOM). */
describe('ACAL2076 — Expert, étape Résultats : les onglets de résultat paraissent avant les groupes Toit et Pose', () => {
  const FEUILLES = ['50-coque-atelier.css', '54-etape-resultats.css']
  const styles = []
  afterEach(() => { styles.splice(0).forEach((s) => s.remove()); try { window.localStorage.clear() } catch { /* ignoré */ } })

  function monterCoque(recherche) {
    for (const nom of FEUILLES) {
      const style = document.createElement('style')
      style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${nom}`, 'utf8')
      document.head.appendChild(style)
      styles.push(style)
    }
    render(
      <MemoryRouter initialEntries={[`/calepinage/1${recherche}`]}>
        <CoqueAtelier calepinageId={null} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }}
          groupes={{ toit: <p>Groupe Toit</p>, pose: <p>Groupe Pose</p> }}
          avance={<div role="tablist">{['Production', 'Pertes', 'Économie'].map((n) => <button key={n} type="button" role="tab">{n}</button>)}</div>} />
      </MemoryRouter>)
    const corps = document.querySelector('.cal-panneau-etape-corps')
    const visibles = [...corps.children]
      .map((e, i) => ({ e, i, o: Number(getComputedStyle(e).order) || 0 }))
      .filter(({ e }) => !e.hidden && getComputedStyle(e).display !== 'none')
      .sort((a, b) => a.o - b.o || a.i - b.i)
      .map(({ e }) => (e.querySelector('[role="tablist"]') ? 'onglets' : e.getAttribute('data-groupe')))
    return { corps, visibles }
  }

  it('ACAL2076 — Expert à l’étape Résultats : onglets, puis Toit, puis Pose, dans la colonne flex du panneau', () => {
    const { corps, visibles } = monterCoque('?mode=expert&onglet=production')
    expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', 'resultats')
    expect(getComputedStyle(corps).display).toBe('flex')
    expect(visibles).toEqual(['onglets', 'toit', 'pose'])
  })

  it('ACAL2076 — jumeau : Expert à l’étape Toit, l’ordre reste Toit, Pose, onglets', () => {
    const { visibles } = monterCoque('?mode=expert&onglet=pente')
    expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', 'toit')
    expect(visibles).toEqual(['toit', 'pose', 'onglets'])
  })
})

/* ACAL2138 — la pastille d'état (`#rp9-status`, écrite par le script) : au téléphone elle peut être coupée ; son texte entier
   reste lisible en `title`. Le script ne tourne pas sous vitest : on écrit le noeud à la main, comme il l'écrit. */
describe('ACAL2138 — StatutCarte : message long, title entier', () => {
  const LONG = 'Imagerie satellite indisponible — fond neutre : tracez et enregistrez normalement.'

  it('message long : le title de la pastille porte le texte entier, et le suit quand le message change', async () => {
    const { container } = render(<StatutCarte />)
    const hote = container.querySelector('.cal-coque-statut')
    const statut = container.querySelector('#rp9-status')
    await act(async () => { statut.textContent = LONG; await Promise.resolve() })
    expect(hote.getAttribute('title')).toBe(LONG)
    await act(async () => { statut.textContent = 'Toit tracé.'; await Promise.resolve() })
    expect(hote.getAttribute('title')).toBe('Toit tracé.')
  })
})
