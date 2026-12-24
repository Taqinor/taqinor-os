/* Nouveau fichier car : EtapeToit.jsx est un composant neuf (écran guidé de l'étape Toit, maquettes Main /
   ToitSombre) sans module de test voisin ; le script du constructeur ne tourne pas sous vitest : le DOM qu'il
   possède (`rp9-*`) est posé à la main, comme il l'écrit, et l'écran est jugé sur ce qu'il LIT et CLIQUE.
   Ce qui est prouvé : blocs et libellés de la maquette dans l'ordre, crochets e2e, figures lues dans le DOM du
   constructeur (bloc omis sans donnée), renvoi de chaque geste au vrai contrôle `rp9-*`, la règle « À confirmer »,
   « Confirmer » = la requête de « Enregistrer la pente », « Je ne la connais pas » n'écrit rien, le compte des
   contrôles, et la feuille 51-etape-toit.css sans couleur littérale (thème sombre par les jetons). */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, renderHook, screen, cleanup, within, fireEvent, waitFor, act } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'

const layout = vi.fn()
const designContext = vi.fn()
const cibleFactures = vi.fn() // H3 — la taille des factures, lue à part du design-context
const enregistrerSectionLayout = vi.fn()
vi.mock('../../../../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      layout: (...a) => layout(...a),
      designContext: (...a) => designContext(...a),
      cibleFactures: (...a) => cibleFactures(...a),
      enregistrerSectionLayout: (...a) => enregistrerSectionLayout(...a),
      releveVisite: vi.fn(async () => ({ data: null })),
    },
    parametres: { suggestionPenteDisponible: vi.fn(async () => ({ data: { disponible: false } })) },
  },
}))

const { default: EtapeToit } = await import('./EtapeToit')
const { ContexteCoque } = await import('../contexteCoque')
const H = await import('./EtapeToit.helpers')
const { oublierLecturesServies } = await import('./panneaux/lectures')

/* Le DOM que le constructeur possède, tel qu'il l'écrit (ids, textes, attributs) : 2 pans, contour fermé,
   facture connue, une cheminée et un chauffe-eau. */
const CONSTRUCTEUR = `
  <div class="rp9-map-wrap"><div><button id="rp9-finish" disabled>Terminer le tracé</button>
    <button id="rp9-undo-point" hidden>Annuler le dernier point</button></div>
    <div class="maplibregl-ctrl-compass"><span class="maplibregl-ctrl-icon" style="transform: scale(1) rotateX(0deg) rotateZ(0deg)"></span></div></div>
  <div class="cal-coque-groupe" data-groupe="toit">
    <div><button id="rp9-clear">Effacer</button><button id="rp9-add-area">+ Ajouter une zone</button>
      <div id="rp9-formes-toit"></div>
      <form id="rp9-toit-cotes" hidden><input name="longueur" value="24,8"><input name="largeur" value="8,6"><input name="orientation"></form>
      <p><span id="rp9-area-value">~54 m²</span></p></div>
    <div id="rp9-config">
      <button data-rooftype="flat" aria-pressed="false">Toit plat</button>
      <button data-rooftype="pitched" aria-pressed="true">Toit en pente</button>
      <span id="rp9-pitch-value">22°</span><span id="rp9-facing-value">Sud · 180°</span>
      <p id="rp9-pitch-note">Pente : 22° par défaut — à confirmer</p>
      <div><button id="rp9-obstacle" aria-pressed="false">Ajouter un obstacle (cheminée…)</button>
        <details id="rp9-objets-site"><ul>
          <li><button data-objet="o1" data-pan="area-1">Cheminée · 0,6 × 0,6 m · hauteur 1,2 m · Relevé sur place · Pan 1</button></li>
          <li><button data-objet="o2" data-pan="area-2">Chauffe-eau solaire · 2,0 × 1,2 m · hauteur — · Non renseignée · Pan 2</button></li>
        </ul></details></div>
      <div><button id="rp9-mesure-distance" data-mesure-kind="distance" aria-pressed="false">Distance</button>
        <button id="rp9-mesure-finish" hidden>Terminer la mesure</button><button id="rp9-mesure-cancel" hidden>Annuler</button></div>
    </div>
  </div>
  <div id="rp9-areas-window">
    <div id="rp9-pan-geometry"><input id="rp9-pan-largeur" value="8,6"><input id="rp9-pan-longueur" value="12,4">
      <button id="rp9-pan-coter">Appliquer les cotes</button></div>
    <ul id="rp9-areas-list"><li data-area-row="area-1"></li><li data-area-row="area-2"></li></ul>
    <table><tbody>
      <tr data-pan-stat="area-1"><td>Pan 1</td><td>0</td><td>0</td><td>180°</td><td>22°</td><td>54</td><td>—</td></tr>
      <tr data-pan-stat="area-2"><td>Pan 2</td><td>0</td><td>0</td><td>0°</td><td>22°</td><td>53</td><td>—</td></tr>
    </tbody></table>
  </div>
  <dl><dd id="rp9-reco-kwc">7,2 kWc</dd><dd id="rp9-reco-cover">104 %</dd><dd id="rp9-reco-savings">≈ 9 000 MAD/an</dd></dl>
  <button id="rp9-layout-undo" disabled>↶ Annuler</button><button id="rp9-layout-redo" disabled>↷ Rétablir</button>`

const ZONE = { id: 'area-1', label: 'Pan 1', pitchDeg: 22, facingAzimuthDeg: 180, roofType: 'pitched' }
const $ = (id) => document.getElementById(id)
let surCarte
let pied
let builderApi

/** ACAL1971 — l'URL courante du routeur, lue pour prouver que `champ` est retiré une fois consommé. */
function SondeUrl() {
  return <span data-testid="sonde-url" hidden>{useLocation().search}</span>
}

function rendre(props = {}, avant = null, url = '/') {
  const hote = document.createElement('div')
  hote.className = 'rp9-host cal-coque'
  hote.dataset.avance = '0'
  hote.dataset.etape = 'toit'
  hote.innerHTML = CONSTRUCTEUR
  // ACAL1827 (critique D1) — le script (`toitParCotes.ts`) sert les cotes du toit ENTIER par `form.toitEntier()` : celles de
  // « Créer le toit » tant que les pans dessinés sont ceux qu'il a créés, sinon `null`. Jamais le texte des champs saisis.
  hote.querySelector('#rp9-toit-cotes').toitEntier = () => ({ longueur: '24,8', largeur: '8,6' })
  avant?.(hote)
  surCarte = document.createElement('div')
  surCarte.className = 'cal-coque-sur-carte'
  hote.appendChild(surCarte)
  const panneau = document.createElement('div')
  hote.appendChild(panneau)
  pied = document.createElement('div')
  hote.appendChild(pied)
  document.body.appendChild(hote)
  const coque = { noeuds: { surCarte, panneau: null, pied }, prendrePied: () => () => {} }
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ContexteCoque.Provider value={coque}>
        <EtapeToit calepinageId={7} builderApi={builderApi} documentVivant={null} {...props} />
        <SondeUrl />
      </ContexteCoque.Provider>
    </MemoryRouter>,
    { container: panneau },
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  builderApi = { panActifId: () => 'area-1', appliquerVue: vi.fn() }
  designContext.mockResolvedValue({ data: { calepinage: { lead: 42 } } })
  cibleFactures.mockResolvedValue({ data: { cible_factures: { panneaux: 11, kwc: 6.93, module_wc: 630 } } })
  layout.mockResolvedValue({ data: { roof_layout: { zones: [ZONE, { ...ZONE, id: 'area-2', label: 'Pan 2' }] }, empreinte_document: 'jeton-1' } })
  enregistrerSectionLayout.mockImplementation(async (_id, corps) => ({ data: {
    empreinte_document: 'jeton-2',
    roof_layout: { zones: [{ ...ZONE, ...corps.champs }, { ...ZONE, id: 'area-2', label: 'Pan 2' }] },
  } }))
})
afterEach(() => { cleanup(); document.body.innerHTML = ''; vi.useRealTimers(); oublierLecturesServies() })

describe('Étape Toit — le panneau de la maquette Main', () => {
  it('Guidé sans contour : la coque porte data-sans-toit (champ d’adresse visible) ; avec contour : retiré', async () => {
    const { unmount } = rendre({}, (hote) => hote.querySelector('#rp9-add-area').remove())
    const coque = document.querySelector('.cal-coque')
    expect(coque.dataset.sansToit).toBe('1')
    unmount()
    expect(coque.dataset.sansToit).toBeUndefined()
    cleanup(); document.body.innerHTML = ''
    rendre()
    expect(document.querySelector('.cal-coque').dataset.sansToit).toBeUndefined()
  })

  it('ACAL1410 — retrait à chaud : un contour fermé sans démontage retire data-sans-toit ; sa disparition le repose', async () => {
    vi.useFakeTimers() // horloge simulée : la relecture (500 ms) ne dépend plus de la charge de la suite
    rendre({}, (hote) => hote.querySelector('#rp9-add-area').remove())
    const coque = document.querySelector('.cal-coque')
    expect(coque.dataset.sansToit).toBe('1')
    const ajouter = Object.assign(document.createElement('button'), { id: 'rp9-add-area' })
    coque.appendChild(ajouter) // le constructeur rend « Ajouter une zone » dès qu'un contour est fermé
    await act(() => vi.advanceTimersByTimeAsync(500)); expect(coque.dataset.sansToit).toBeUndefined()
    ajouter.remove()
    await act(() => vi.advanceTimersByTimeAsync(500)); expect(coque.dataset.sansToit).toBe('1')
  })

  // ACAL1945 — le moteur lit ce drapeau pour ne montrer aucun panneau posé à l'étape Toit du Guidé ; Expert : la 3D reste.
  it('ACAL1945 — Guidé : la coque porte data-pose-masquee tant que l’étape Toit est montée, et le moteur en est prévenu à l’entrée et à la sortie ; Expert : aucun drapeau', () => {
    const signaux = vi.fn()
    document.addEventListener('cal:pose-etape', signaux)
    const { unmount } = rendre()
    const coque = document.querySelector('.cal-coque')
    expect(coque.dataset.poseMasquee).toBe('1')
    expect(signaux).toHaveBeenCalledTimes(1)
    unmount()
    expect(coque.dataset.poseMasquee).toBeUndefined()
    expect(signaux).toHaveBeenCalledTimes(2)
    cleanup(); document.body.innerHTML = ''
    rendre({}, (hote) => { hote.dataset.expert = '1' })
    expect(document.querySelector('.cal-coque').dataset.poseMasquee).toBeUndefined()
    document.removeEventListener('cal:pose-etape', signaux)
  })

  // R5B-N7 (rejeu 26/11) + réponse n° 8 (06/12) — plusieurs pans : les champs portent le TOIT ENTIER (maquette v2, lecture
  // seule) et la cote du pan sélectionné est dite, nommément, en ligne secondaire ; un seul pan : le pan est le toit.
  it('réponse n° 8 — plusieurs pans : champs = toit entier, cote du pan en ligne secondaire ; un seul pan : rien de plus', async () => {
    rendre()
    const dims = screen.getByTestId('cal-toit-dimensions').closest('.cal-toit-bloc-dimensions')
    // ACAL1293 — le toit entier se LIT (un <output> nommé), il ne se saisit pas : aucun champ de plus à l'écran.
    expect(within(dims).getByLabelText('Longueur')).toHaveTextContent('24,8')
    expect(within(dims).getByLabelText('Largeur')).toHaveTextContent('8,6')
    expect(within(dims).getByLabelText('Longueur').tagName).toBe('OUTPUT')
    expect(dims.querySelector('[data-zone="cotes-du-pan"]')).toHaveTextContent('Pan sélectionné — le toit en compte 2.')
    expect(dims.querySelector('[data-zone="cotes-du-pan"]')).not.toHaveTextContent('ne sont pas connues')
    // Réponse n° 2 (06/12) : la cote du pan est dite par ses propres champs, nommés « du pan ».
    expect(within(dims).getByLabelText('Longueur du pan')).toHaveValue('12,4')
    expect(within(dims).getByLabelText('Largeur du pan')).toHaveValue('8,6')
    cleanup()
    document.body.innerHTML = ''
    rendre({}, (hote) => hote.querySelector('#rp9-areas-list li[data-area-row="area-2"]').remove())
    expect(screen.getByTestId('cal-toit-dimensions')).toBeInTheDocument()
    expect(document.querySelector('[data-zone="cotes-du-pan"]')).toBeNull()
    expect(screen.getByLabelText('Longueur')).toHaveValue('12,4')
    expect(screen.getByLabelText('Longueur')).not.toBeDisabled()
  })

  it('réponse n° 8 — plusieurs pans sans cotes du toit (tracé à la main) : champs vides, la ligne le dit', async () => {
    rendre({}, (hote) => {
      hote.querySelector('#rp9-toit-cotes input[name="longueur"]').value = ''
      hote.querySelector('#rp9-toit-cotes input[name="largeur"]').value = ''
      hote.querySelector('#rp9-toit-cotes').toitEntier = () => null
    })
    const dims = screen.getByTestId('cal-toit-dimensions').closest('.cal-toit-bloc-dimensions')
    expect(within(dims).getByLabelText('Longueur')).toHaveTextContent(/^—$/)
    expect(within(dims).getByLabelText('Largeur')).toHaveTextContent(/^—$/)
    expect(dims.querySelector('[data-zone="cotes-du-pan"]')).toHaveTextContent(
      'Pan sélectionné — le toit en compte 2. Les cotes du toit entier ne sont pas connues.')
    expect(within(dims).getByLabelText('Longueur du pan')).toHaveValue('12,4')
  })

  // ACAL1827 critique D1 — les champs de « Créer le toit » restent remplis (le script ne les vide jamais) : un pan tracé en plus,
  // un recotage ou un effacement suivi d'un nouveau tracé les rendent PÉRIMÉS. Le toit entier vient du script (`toitEntier()`,
  // `null` dès que le dessin a changé) ; un script qui ne le sert pas, ou le texte des champs, n'affirme jamais rien.
  it('critique D1 — cotes saisies périmées (le script dit null) ou script sans `toitEntier` : champs vides, jamais le chiffre périmé', () => {
    rendre({}, (hote) => { hote.querySelector('#rp9-toit-cotes').toitEntier = () => null }) // les champs disent encore 24,8 × 8,6
    expect(screen.getByLabelText('Longueur')).toHaveTextContent(/^—$/)
    expect(screen.getByLabelText('Largeur')).toHaveTextContent(/^—$/)
    expect(document.querySelector('[data-zone="cotes-du-pan"]')).toHaveTextContent('Les cotes du toit entier ne sont pas connues.')
    cleanup()
    document.body.innerHTML = ''
    rendre({}, (hote) => { delete hote.querySelector('#rp9-toit-cotes').toitEntier })
    expect(screen.getByLabelText('Longueur')).toHaveTextContent(/^—$/)
    expect(document.querySelector('[data-zone="cotes-du-pan"]')).toHaveTextContent('Les cotes du toit entier ne sont pas connues.')
  })

  // Réponse n° 2 (06/12) : les champs du haut = le toit entier ; les deux champs du pan se modifient, comme avant le
  // commit 5fe086d7f (`surSortie` -> `appliquerCotes`), même avec plusieurs pans.
  it('réponse n° 2 — plusieurs pans : les champs du pan sont modifiables et partent dans « Appliquer les cotes »', () => {
    rendre()
    const coter = vi.fn()
    $('rp9-pan-coter').addEventListener('click', coter)
    const longueur = screen.getByLabelText('Longueur du pan')
    expect(longueur).not.toBeDisabled()
    expect(screen.getByLabelText('Longueur').tagName).toBe('OUTPUT') // le toit entier ne se modifie pas d'ici
    fireEvent.change(longueur, { target: { value: '12,5' } })
    expect(longueur).toHaveValue('12,5')
    expect(screen.getByLabelText('Longueur')).toHaveTextContent('24,8') // le toit entier n'a pas bougé sous la saisie du pan
    fireEvent.blur(longueur)
    expect($('rp9-pan-longueur').value).toBe('12,5')
    expect($('rp9-pan-largeur').value).toBe('8,6')
    expect(coter).toHaveBeenCalledTimes(1)
  })

  it('réponse n° 2 — Entrée dans le champ du pan : mêmes cotes, un seul « Appliquer les cotes »', () => {
    rendre()
    const coter = vi.fn()
    $('rp9-pan-coter').addEventListener('click', coter)
    fireEvent.change(screen.getByLabelText('Largeur du pan'), { target: { value: '7,9' } })
    fireEvent.submit(screen.getByTestId('cal-pan-dimensions'))
    expect($('rp9-pan-largeur').value).toBe('7,9')
    expect($('rp9-pan-longueur').value).toBe('12,4')
    expect(coter).toHaveBeenCalledTimes(1)
  })

  it('blocs dans l’ordre de la maquette, libellés mot pour mot, crochets e2e', async () => {
    rendre()
    const titres = [...document.querySelectorAll('.cal-etape-toit h2')].map((n) => n.textContent)
    expect(titres).toEqual(['Forme', 'Dimensions', 'Pente et orientation', 'Obstacles · 2']) // ACAL1827 — le nombre est dit
    const dims = screen.getByTestId('cal-toit-dimensions')
    expect(within(dims).getByLabelText('Longueur')).toHaveTextContent('24,8') // réponse n° 8 — le toit entier (2 pans)
    expect(within(dims).getByLabelText('Largeur')).toHaveTextContent('8,6')
    expect([...dims.querySelectorAll('.cal-toit-saisie > span')].map((n) => n.textContent)).toEqual(['m', 'm'])
    const carte = screen.getByTestId('cal-toit-pente-carte')
    await waitFor(() => expect(within(carte).getByText('22° · face sud')).toBeInTheDocument())
    expect(within(carte).getByText('À confirmer')).toBeInTheDocument()
    expect(within(carte).getByText('Valeur de départ, pas une mesure : à relever à la visite (fiche du prospect, champs « Inclinaison / pente (°) » et « Orientation »), puis à confirmer ici.')).toBeInTheDocument()
    expect(screen.getByTestId('cal-toit-pente-confirmer')).toHaveTextContent('Confirmer')
    expect(screen.getByTestId('cal-toit-pente-inconnue')).toHaveTextContent('Je ne la connais pas')
    const obstacles = screen.getByTestId('cal-toit-obstacles')
    expect(within(obstacles).getByRole('button', { name: '+ Ajouter' })).toBeInTheDocument()
    const lignes = within(obstacles).getAllByRole('option').map((li) => [
      li.querySelector('.cal-toit-obstacle-nom').textContent, li.querySelector('.cal-toit-obstacle-cotes').textContent,
    ])
    expect(lignes).toEqual([['Cheminée', '0,6 × 0,6 m · 1,2 m'], ['Chauffe-eau solaire', '2,0 × 1,2 m']])
  })

  it('sans obstacle : l’en-tête et « + Ajouter » seuls, aucune ligne inventée', () => {
    rendre({}, (hote) => hote.querySelectorAll('#rp9-objets-site li').forEach((n) => n.remove()))
    const bloc = screen.getByTestId('cal-toit-obstacles')
    expect(within(bloc).queryByRole('listbox')).toBeNull()
    expect(within(bloc).getAllByRole('button').map((b) => b.textContent)).toEqual(['+ Ajouter'])
  })

  // ACAL1291 — le tableau « Objets du site » n'est plus écrit à la main : le VRAI `monterObjetsSite` du script le
  // pose depuis les obstacles de l'atelier (une cheminée 0,8 × 0,8 m, hauteur 1,2 m), et l'écran en tire sa ligne.
  // Mutant : retirer la hauteur du texte de la ligne (`objetsSite.ts`) ⇒ « 0,8 × 0,8 m » seul ⇒ échec.
  it('ACAL1291 — une cheminée de l’atelier (0,8 × 0,8 m, 1,2 m) : ligne « Cheminée ▪ 0,8 × 0,8 m · 1,2 m » sous « Obstacles »', async () => {
    const { monterObjetsSite } = await import('@roofpro/objetsSite')
    const cheminee = { id: 'c1', centerLng: -9.6, centerLat: 30.4, lengthM: 0.8, widthM: 0.8, type: 'cheminee', heightM: 1.2, provenance: 'RELEVE' }
    const ctx = { activeAreaId: 'area-1', obstacles: [cheminee], areas: [{ id: 'area-1', obstacles: [] }] }
    const choisi = vi.fn()
    rendre({}, (hote) => {
      hote.querySelector('#rp9-objets-site').outerHTML = '<div id="rp9-env-panel"></div>'
      document.body.appendChild(hote) // `$` du script cherche dans le document
      monterObjetsSite(ctx, { selectArea: vi.fn(), selectObstacle: choisi })
    })
    const bloc = screen.getByTestId('cal-toit-obstacles')
    expect(bloc.querySelector('h2').textContent).toBe('Obstacles · 1')
    const [ligne] = within(bloc).getAllByRole('option')
    expect(ligne.querySelector('.cal-toit-obstacle-nom').textContent).toBe('Cheminée')
    expect(ligne.querySelector('.cal-toit-obstacle-cotes').textContent).toBe('0,8 × 0,8 m · 1,2 m')
    fireEvent.click(ligne)
    expect(choisi).toHaveBeenCalledWith('c1') // un clic sur la ligne sélectionne l'obstacle (`selectObstacle`)
  })

  it('clic sur une ligne d’obstacle = clic sur sa ligne du tableau « Objets du site » ; « + Ajouter » = `rp9-obstacle`', () => {
    rendre()
    const ligneScript = document.querySelector('[data-objet="o2"]')
    const surLigne = vi.fn()
    ligneScript.addEventListener('click', surLigne)
    fireEvent.click(screen.getAllByRole('option')[1])
    expect(surLigne).toHaveBeenCalledTimes(1)
    expect(screen.getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'true')
    const ajouter = vi.fn()
    $('rp9-obstacle').addEventListener('click', ajouter)
    fireEvent.click(screen.getByRole('button', { name: '+ Ajouter' }))
    expect(ajouter).toHaveBeenCalledTimes(1)
  })
})

describe('ACAL1971 — « Régler » d’un obstacle fautif', () => {
  it('?champ=<id de l’obstacle> : l’obstacle est sélectionné à l’arrivée, comme un clic sur sa ligne', async () => {
    const surLigne = vi.fn()
    rendre({}, (hote) => hote.querySelector('[data-objet="o2"]').addEventListener('click', surLigne), '/?onglet=pente&champ=o2')
    await waitFor(() => expect(surLigne).toHaveBeenCalledTimes(1))
    expect(screen.getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'true')
    expect(screen.getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'false')
  })

  it('après l’arrivée : ↓ avance depuis l’obstacle visé, et `champ` est retiré de l’URL (onglet gardé) pour qu’un remontage ne le rejoue pas', async () => {
    const surLigne = vi.fn()
    rendre({}, (hote) => hote.querySelector('[data-objet="o2"]').addEventListener('click', surLigne), '/?onglet=pente&champ=o1')
    const liste = await screen.findByRole('listbox')
    await waitFor(() => expect(screen.getByTestId('sonde-url')).toHaveTextContent('?onglet=pente'))
    expect(screen.getByTestId('sonde-url').textContent).not.toContain('champ')
    expect(screen.getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true')
    fireEvent.keyDown(liste, { key: 'ArrowDown' })
    expect(liste).toHaveAttribute('aria-activedescendant', 'cal-toit-obstacle-1')
    fireEvent.keyDown(liste, { key: 'Enter' })
    expect(surLigne).toHaveBeenCalledTimes(1)
    expect(screen.getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'true')
  })

  it('un champ qui n’est pas un obstacle ne sélectionne rien', async () => {
    rendre({}, null, '/?onglet=pente&champ=inconnu')
    await screen.findAllByRole('option')
    screen.getAllByRole('option').forEach((o) => expect(o).toHaveAttribute('aria-selected', 'false'))
  })
})

describe('Étape Toit — « Pente et orientation »', () => {
  it('« Confirmer » envoie la requête de « Enregistrer la pente » (même section, même source) ; « À confirmer » disparaît', async () => {
    rendre()
    await waitFor(() => expect(screen.getByText('22° · face sud')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('cal-toit-pente-confirmer'))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    expect(enregistrerSectionLayout).toHaveBeenCalledWith(7, {
      cle: 'zones', zone_id: 'area-1', champs: { pitchDeg: 22, pitchSource: { mode: 'degres', degres: 22 } }, base_empreinte: 'jeton-1',
    })
    await waitFor(() => expect(screen.queryByText('À confirmer')).toBeNull())
    expect(within(screen.getByTestId('cal-toit-pente-carte')).getByRole('status')).toHaveTextContent('Pente enregistrée sur le pan « Pan 1 ».')
  })

  it('ACAL1735 — la pente confirmée vaut aussi pour le pan voisin de la même découpe (même pente, sans source), pas pour un pan à l’écart', async () => {
    const A = [[-7.6, 33.5], [-7.599, 33.5], [-7.599, 33.501], [-7.6, 33.501]]
    const B = [[-7.599, 33.5], [-7.598, 33.5], [-7.598, 33.501], [-7.599, 33.501]] // partage l'arête du faîtage avec A
    const LOIN = [[-7.5, 33.4], [-7.499, 33.4], [-7.499, 33.401], [-7.5, 33.401]]
    const zones = [{ ...ZONE, vertices: A }, { ...ZONE, id: 'area-2', label: 'Pan 2', vertices: B }, { ...ZONE, id: 'area-3', label: 'Pan 3', vertices: LOIN }]
    layout.mockResolvedValue({ data: { roof_layout: { zones }, empreinte_document: 'jeton-1' } })
    let jeton = 1
    enregistrerSectionLayout.mockImplementation(async (_id, corps) => {
      zones.forEach((z, i) => { if (z.id === corps.zone_id) zones[i] = { ...z, ...corps.champs } })
      jeton += 1
      return { data: { empreinte_document: `jeton-${jeton}`, roof_layout: { zones: zones.map((z) => ({ ...z })) } } }
    })
    rendre()
    await waitFor(() => expect(screen.getByText('22° · face sud')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('cal-toit-pente-confirmer'))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(2))
    expect(enregistrerSectionLayout.mock.calls.map((c) => c[1].zone_id)).toEqual(['area-1', 'area-2'])
    expect(enregistrerSectionLayout.mock.calls[1][1]).toEqual({
      cle: 'zones', zone_id: 'area-2', champs: { pitchDeg: 22, pitchSource: { mode: 'degres', degres: 22 } }, base_empreinte: 'jeton-2',
    })
  })

  it('« Je ne la connais pas » : rien n’est écrit, la valeur reste « À confirmer », la visite la vérifiera', async () => {
    rendre()
    await waitFor(() => expect(screen.getByText('22° · face sud')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('cal-toit-pente-inconnue'))
    expect(enregistrerSectionLayout).not.toHaveBeenCalled()
    expect(screen.getByText('À confirmer')).toBeInTheDocument()
    expect(within(screen.getByTestId('cal-toit-pente-carte')).getByRole('status')).toHaveTextContent('elle sera vérifiée à la visite. Votre toit ne change pas.')
    expect(screen.queryByTestId('cal-toit-pente-confirmer')).toBeNull()
  })

  it('R41 — après « Je ne la connais pas », un retour reste offert : « Confirmer » et « Je ne la connais pas » reviennent', async () => {
    rendre()
    await waitFor(() => expect(screen.getByText('22° · face sud')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('cal-toit-pente-inconnue'))
    expect(screen.queryByTestId('cal-toit-pente-inconnue')).toBeNull()
    fireEvent.click(screen.getByTestId('cal-toit-pente-revenir'))
    expect(screen.getByTestId('cal-toit-pente-confirmer')).toBeInTheDocument()
    expect(screen.getByTestId('cal-toit-pente-inconnue')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-toit-pente-revenir')).toBeNull()
    expect(enregistrerSectionLayout).not.toHaveBeenCalled() // le retour n'écrit rien non plus
  })

  it('une pente déjà confirmée (`pitchSource` posé) : ni « À confirmer » ni boutons ; « Modifier la pente » reste', async () => {
    layout.mockResolvedValue({ data: { roof_layout: { zones: [{ ...ZONE, pitchDeg: 30, facingAzimuthDeg: 135, pitchSource: { mode: 'degres', degres: 30 } }] }, empreinte_document: 'j' } })
    rendre()
    await waitFor(() => expect(screen.getByText('30° · face sud-est')).toBeInTheDocument())
    expect(screen.queryByText('À confirmer')).toBeNull()
    expect(screen.queryByTestId('cal-toit-pente-confirmer')).toBeNull()
    expect(screen.getByText('Modifier la pente').tagName).toBe('SUMMARY')
  })

  it('pan pas encore enregistré : la pente du script s’affiche, « À confirmer » suit sa mention `rp9-pitch-note`', async () => {
    builderApi = { panActifId: () => 'area-9', appliquerVue: vi.fn() }
    rendre()
    expect(await screen.findByText('22° · face sud')).toBeInTheDocument()
    expect(screen.getByText('À confirmer')).toBeInTheDocument()
  })

  it('ACAL1428 — pan absent du document servi : « Confirmer » confirme le pan vivant, sans écriture ni « Enregistrez d’abord »', async () => {
    builderApi = { panActifId: () => 'area-9', appliquerVue: vi.fn() }
    const surPuce = vi.fn()
    rendre({}, (hote) => {
      // le moteur : un clic sur la puce « ~22° » écrit pitchSource sur le pan et retire la mention « à confirmer »
      const puce = document.createElement('button')
      puce.dataset.pitch = '22'
      puce.addEventListener('click', () => { surPuce(); hote.querySelector('#rp9-pitch-note').textContent = '' })
      hote.appendChild(puce)
    })
    expect(await screen.findByText('22° · face sud')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('cal-toit-pente-confirmer'))
    expect(surPuce).toHaveBeenCalledTimes(1)
    expect(within(screen.getByTestId('cal-toit-pente-carte')).getByRole('status')).toHaveTextContent('Pente confirmée')
    expect(within(screen.getByTestId('cal-toit-pente-carte')).getByRole('status')).not.toHaveTextContent('Enregistrez d’abord')
    expect(enregistrerSectionLayout).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByText('À confirmer')).toBeNull())
  })
})

describe('Critique ACAL1428 × ACAL1429 — toit PLAT tracé, pas encore enregistré', () => {
  it('« Confirmer » confirme le pan vivant (même chemin que la pente), sans « Enregistrez d’abord » ni écriture', async () => {
    builderApi = { panActifId: () => 'area-9', appliquerVue: vi.fn() }
    const surPuce = vi.fn()
    rendre({}, (hote) => {
      hote.querySelector('[data-rooftype="flat"]').setAttribute('aria-pressed', 'true')
      hote.querySelector('[data-rooftype="pitched"]').setAttribute('aria-pressed', 'false')
      const puce = document.createElement('button')
      puce.dataset.pitch = '22'
      puce.addEventListener('click', () => { surPuce(); hote.querySelector('#rp9-pitch-note').textContent = '' })
      hote.appendChild(puce)
    })
    const carte = screen.getByTestId('cal-toit-pente-carte')
    await waitFor(() => expect(within(carte).getByText('Toit plat')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('cal-toit-pente-confirmer'))
    expect(surPuce).toHaveBeenCalledTimes(1)
    expect(within(carte).getByRole('status')).toHaveTextContent('Toit plat confirmé')
    expect(within(carte).getByRole('status')).not.toHaveTextContent('Enregistrez d’abord')
    expect(enregistrerSectionLayout).not.toHaveBeenCalled()
  })
})

describe('ACAL1429 — toit plat jamais confirmé', () => {
  const PLAT = { id: 'area-1', label: 'Pan 1', roofType: 'flat', pitchDeg: 0, facingAzimuthDeg: 180 }

  it('pastille « À confirmer » et deux actions ; « Confirmer » écrit pitchSource {mode: plat} et 0°', async () => {
    layout.mockResolvedValue({ data: { roof_layout: { zones: [PLAT] }, empreinte_document: 'jeton-1' } })
    enregistrerSectionLayout.mockImplementation(async (_id, corps) => ({ data: {
      empreinte_document: 'jeton-2', roof_layout: { zones: [{ ...PLAT, ...corps.champs }] } } }))
    rendre()
    const carte = screen.getByTestId('cal-toit-pente-carte')
    await waitFor(() => expect(within(carte).getByText('Toit plat')).toBeInTheDocument())
    expect(within(carte).getByText('À confirmer')).toBeInTheDocument()
    expect(screen.getByTestId('cal-toit-pente-inconnue')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('cal-toit-pente-confirmer'))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    expect(enregistrerSectionLayout.mock.calls[0][1].champs).toEqual({ pitchDeg: 0, pitchSource: { mode: 'plat' } })
    await waitFor(() => expect(within(carte).queryByText('À confirmer')).toBeNull())
    expect(within(carte).getByText('Toit plat')).toBeInTheDocument()
  })

  it('ACAL1922 : le serveur rend le pan SANS pitchSource = écriture non retenue : la carte GARDE « À confirmer », le refus est dit, la conception est relue', async () => {
    layout.mockResolvedValue({ data: { roof_layout: { zones: [PLAT] }, empreinte_document: 'jeton-1' } })
    enregistrerSectionLayout.mockImplementation(async () => ({ data: {
      empreinte_document: 'jeton-2', roof_layout: { zones: [PLAT] } } }))
    rendre()
    const carte = screen.getByTestId('cal-toit-pente-carte')
    await waitFor(() => expect(within(carte).getByText('Toit plat')).toBeInTheDocument())
    const lectures = layout.mock.calls.length
    fireEvent.click(screen.getByTestId('cal-toit-pente-confirmer'))
    await waitFor(() => expect(within(carte).getByRole('status')).toHaveTextContent('n’a pas été retenue'))
    expect(within(carte).getByText('À confirmer')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-toit-plat-confirme')).toBeNull()
    await waitFor(() => expect(layout.mock.calls.length).toBeGreaterThan(lectures)) // relu, pas un écho
  })

  it('ACAL1922 : le serveur rend le pan avec pitchSource ⇒ « Toit plat · confirmé », sans bouton', async () => {
    layout.mockResolvedValue({ data: { roof_layout: { zones: [PLAT] }, empreinte_document: 'jeton-1' } })
    enregistrerSectionLayout.mockImplementation(async (_id, corps) => ({ data: {
      empreinte_document: 'jeton-2', roof_layout: { zones: [{ ...PLAT, ...corps.champs }] } } }))
    rendre()
    const carte = screen.getByTestId('cal-toit-pente-carte')
    await waitFor(() => expect(within(carte).getByText('Toit plat')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('cal-toit-pente-confirmer'))
    await waitFor(() => expect(within(carte).queryByText('À confirmer')).toBeNull())
    expect(within(carte).getByTestId('cal-toit-plat-confirme')).toHaveTextContent('confirmé')
    expect(screen.queryByTestId('cal-toit-pente-confirmer')).toBeNull()
  })

  it('un plat déjà confirmé (pitchSource plat) : ni pastille ni actions', async () => {
    layout.mockResolvedValue({ data: { roof_layout: { zones: [{ ...PLAT, pitchSource: { mode: 'plat' } }] }, empreinte_document: 'jeton-1' } })
    rendre()
    await waitFor(() => expect(within(screen.getByTestId('cal-toit-pente-carte')).getByText('Toit plat')).toBeInTheDocument())
    expect(screen.queryByText('À confirmer')).toBeNull()
    expect(screen.queryByTestId('cal-toit-pente-confirmer')).toBeNull()
  })
})

describe('Étape Toit — sur la carte', () => {
  it('puce « Surface du toit | Pans | Besoin d’après la facture » : surface et pans du constructeur, besoin servi', async () => {
    rendre()
    const puce = within(surCarte).getByTestId('cal-sur-carte-resume')
    await waitFor(() => expect([...puce.querySelectorAll('.cal-indicateur')].map((n) => n.textContent))
      .toEqual(['Surface du toit107 m²', 'Pans2', "Besoin d'après la facture≈ 6,93 kWc"]))
    expect(cibleFactures).toHaveBeenCalledWith(7)
  })

  it('« Besoin » vient SEULEMENT de `cible_factures.kwc` : jamais la puissance posée/recommandée du constructeur', async () => {
    // Recette M2, calepinage 5 : la reco du constructeur (39,60 kWc, « 809 % ») n'est pas un besoin de facture.
    cibleFactures.mockResolvedValue({ data: { cible_factures: null } })
    rendre()
    $('rp9-reco-kwc').textContent = '39,60 kWc'
    $('rp9-reco-cover').textContent = '809 %'
    await waitFor(() => expect(cibleFactures).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 600))
    const puce = within(surCarte).getByTestId('cal-sur-carte-resume')
    expect([...puce.querySelectorAll('.cal-indicateur')].map((n) => n.textContent)).toEqual(['Surface du toit107 m²', 'Pans2'])
    expect(within(surCarte).queryByText(/39,60/)).toBeNull()
    expect(H.texteBesoin(null)).toBeNull()
    expect(H.texteBesoin({ panneaux: 10, kwc: null })).toBeNull()
    expect(H.texteBesoin({ panneaux: 10, kwc: 7.2 })).toBe('≈ 7,20 kWc')
  })

  it('H2 — lecture de la facture en cours : la puce dit « calcul… », aucun chiffre ; un délai relu une fois de lui-même, puis l’échec dit ce qui manque (793)', async () => {
    let finir
    cibleFactures.mockImplementation(() => new Promise((ok, ko) => { finir = { ok, ko } }))
    rendre()
    const puce = within(surCarte).getByTestId('cal-sur-carte-resume')
    const blocs = () => [...puce.querySelectorAll('.cal-indicateur')].map((n) => n.textContent)
    await waitFor(() => expect(cibleFactures).toHaveBeenCalledTimes(1))
    expect(blocs()).toEqual(['Surface du toit107 m²', 'Pans2', "Besoin d'après la facturecalcul…"]) // lot 70 : jamais un chiffre provisoire
    const delai = () => act(async () => { finir.ko(Object.assign(new Error('timeout of 20000ms exceeded'), { code: 'ECONNABORTED' })) })
    await delai(); await waitFor(() => expect(cibleFactures).toHaveBeenCalledTimes(2)); expect(blocs()[2]).toBe("Besoin d'après la facturecalcul…"); await delai()
    const reessayer = await within(surCarte).findByRole('button', { name: "La taille d'après la facture met trop de temps à répondre — réessayer" })
    cibleFactures.mockResolvedValue({ data: { cible_factures: { panneaux: 4, kwc: 2.84, module_wc: 710 } } }); fireEvent.click(reessayer)
    await waitFor(() => expect(blocs()).toEqual(['Surface du toit107 m²', 'Pans2', "Besoin d'après la facture≈ 2,84 kWc"]))
    expect(cibleFactures).toHaveBeenCalledTimes(3)
  })

  it('H2/H3 — le design-context de l’atelier (`contexte`) prime, la taille lue à part ; lot 70 : calcul en file ⇒ « calcul… », conception recalculée ⇒ dit', async () => {
    const troisieme = () => [...within(surCarte).getByTestId('cal-sur-carte-resume').querySelectorAll('.cal-indicateur')].map((n) => n.textContent)[2]
    cibleFactures.mockResolvedValue({ data: { cible_factures: null, calcul_en_cours: true } }); rendre({ contexte: { calepinage: { lead: 42 }, consommation_lead: { facture_mensuelle_mad: 900 } } })
    await waitFor(() => expect(troisieme()).toBe("Besoin d'après la facturecalcul…")) // premier calcul en file : aucun chiffre
    cleanup(); document.body.innerHTML = ''; oublierLecturesServies(); cibleFactures.mockClear()
    cibleFactures.mockResolvedValue({ data: { cible_factures: { panneaux: 4, kwc: 2.84, module_wc: 710, version: 4, raison: 'pose enregistrée' } } }); rendre({ contexte: { calepinage: { lead: 42 }, cible: { version: 3 } } })
    await waitFor(() => expect(troisieme()).toBe("Besoin d'après la facture≈ 2,84 kWc · recalculé")) // relevé 801 : v3 ouverte, v4 relue après « Enregistrer »
    expect(surCarte.querySelector('[data-zone="besoin-recalcule"]')).toHaveAttribute('title', 'Conception recalculée : pose enregistrée')
    expect(designContext).not.toHaveBeenCalled(); expect(cibleFactures).toHaveBeenCalledTimes(1)
  })

  it('T4-X7-018 — un tracé à l’échelle du pays : « trop petite pour une rangée » à côté d’une surface vaste = alerte, sans refus', async () => {
    rendre()
    document.querySelectorAll('[data-pan-stat]').forEach((n) => n.remove())
    const statut = document.createElement('p')
    statut.id = 'rp9-status'
    statut.textContent = 'Surface trop petite pour une rangée — élargissez le tracé.'
    document.body.querySelector('.rp9-host').appendChild(statut)
    $('rp9-area-value').textContent = '~120 534 611 780 m²'
    expect(H.traceHorsEchelle(document, H.lireSurface(document))).toBe(true)
    // Une vraie petite surface au même message : aucune alerte d'échelle.
    $('rp9-area-value').textContent = '~3 m²'
    expect(H.traceHorsEchelle(document, H.lireSurface(document))).toBe(false)
    // Surface vaste sans le message du script : aucune alerte.
    $('rp9-area-value').textContent = '~120 534 611 780 m²'
    statut.textContent = 'Calcul prêt.'
    expect(H.traceHorsEchelle(document, H.lireSurface(document))).toBe(false)
  })

  it('T4-X7-018 — tracé hors échelle : aucune surface absurde, la phrase contradictoire masquée, « Poser les panneaux » désactivé avec son motif', async () => {
    rendre({ action: { libelle: 'Poser les panneaux', onClick: vi.fn() } }, (hote) => {
      hote.appendChild(Object.assign(document.createElement('p'), { id: 'rp9-status', textContent: 'Surface trop petite pour une rangée — élargissez le tracé.' }))
      hote.querySelectorAll('[data-pan-stat]').forEach((n) => n.remove())
      hote.querySelector('#rp9-area-value').textContent = '~868 298 030 010 m²'
    })
    const action = await within(pied).findByTestId('cal-action-etape-suivante')
    expect(action).toBeDisabled()
    expect(action).toHaveAttribute('title', expect.stringContaining('Retracez'))
    expect(within(surCarte).queryByText(/868/)).toBeNull() // aucune surface absurde imprimée par l'atelier
    expect(within(surCarte).queryByTestId('cal-sur-carte-resume')).toBeNull()
    await waitFor(() => expect($('rp9-status')).toHaveAttribute('data-contredit', '1'))
    // Le même message avec une vraie petite surface : rien n'est masqué, ni désactivé, la puce garde son chiffre.
    cleanup(); document.body.innerHTML = ''
    rendre({ action: { libelle: 'Poser les panneaux', onClick: vi.fn() } }, (hote) => {
      hote.appendChild(Object.assign(document.createElement('p'), { id: 'rp9-status', textContent: 'Surface trop petite pour une rangée — élargissez le tracé.' }))
      hote.querySelectorAll('[data-pan-stat]').forEach((n) => n.remove())
      hote.querySelector('#rp9-area-value').textContent = '~3 m²'
    })
    expect(within(pied).queryByTestId('cal-action-etape-suivante')).toBeNull()
    expect(within(surCarte).getByTestId('cal-sur-carte-resume')).toBeInTheDocument()
    expect($('rp9-status')).not.toHaveAttribute('data-contredit')
    // Lot 70 — « Plat » choisi sans « Créer le toit » : aucun pan, l'action reste désactivée et le motif est dit à côté.
    cleanup(); document.body.innerHTML = ''; rendre({ action: { libelle: 'Poser les panneaux', onClick: vi.fn() } }, (hote) => { hote.querySelector('#rp9-areas-list').innerHTML = '<li data-area-row="area-1">Pan 1 — — panneaux · à tracer</li>' })
    expect(within(pied).getByTestId('cal-action-etape-suivante')).toBeDisabled(); expect(within(pied).getByText('Créez d’abord le toit')).toBeVisible()
  })

  it('T4-X7-018 — au doigt, l’aide du contour dit « Touchez deux fois », jamais « Double-cliquez »', () => {
    vi.useFakeTimers()
    const ancien = window.matchMedia
    window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} })
    rendre()
    $('rp9-add-area').disabled = true
    $('rp9-finish').disabled = false
    act(() => { vi.advanceTimersByTime(600) })
    $('rp9-finish').disabled = true
    $('rp9-add-area').disabled = false
    act(() => { vi.advanceTimersByTime(600) })
    expect(within(surCarte).getByText('Glissez un coin pour le déplacer. Touchez deux fois un bord pour ajouter un point.')).toBeInTheDocument()
    window.matchMedia = ancien
  })

  // ACAL1808 (reprise B2) — la bulle « Nouveau pan » lit le pointeur : au doigt, le geste réel et ce qui annule vraiment.
  describe.each([
    ['au doigt', true, 'Touchez la carte pour poser chaque coin du pan, puis touchez le premier coin pour le fermer. Pour annuler, touchez de nouveau « Ajouter un pan ».'],
    ['à la souris', false, 'Cliquez sur la carte pour poser chaque coin du pan, double-cliquez pour le fermer. Échap annule l’ajout.'],
  ])('bulle « Nouveau pan » %s', (_nom, tactile, attendu) => {
    it('dit le geste de ce pointeur', async () => {
      const ancien = window.matchMedia
      window.matchMedia = () => ({ matches: tactile, addEventListener() {}, removeEventListener() {} })
      try {
        rendre({}, (hote) => { scriptZones(hote) })
        fireEvent.click(within(within(surCarte).getByRole('toolbar')).getByRole('button', { name: 'Ajouter un pan' }))
        await waitFor(() => expect(within(surCarte).getByText('Nouveau pan')).toBeInTheDocument())
        const texte = within(surCarte).getByText('Nouveau pan').parentElement.textContent
        expect(texte).toContain(attendu)
        if (tactile) expect(texte).not.toMatch(/cliqu|double-cli|Échap/i)
      } finally { window.matchMedia = ancien }
    })
  })

  it('sans contour, pas de puce', () => {
    rendre()
    document.querySelectorAll('[data-pan-stat]').forEach((n) => n.remove())
    $('rp9-area-value').textContent = '—'
    expect(H.lireSurface(document)).toBeNull()
  })

  it('barre d’outils : 4 outils | annuler · rétablir | Plan · 3D, dans l’ordre de la maquette', () => {
    rendre()
    const barre = within(surCarte).getByRole('toolbar', { name: 'Outils du plan' })
    expect(barre).toHaveAttribute('data-testid', 'cal-barre-outils-carte')
    expect(within(barre).getAllByRole('button').map((b) => b.getAttribute('aria-label') || b.textContent))
      .toEqual(['Sélectionner', 'Ajouter un pan', 'Ajouter un obstacle', 'Mesurer', 'Annuler', 'Rétablir', 'Plan', '3D'])
    expect(within(barre).getByRole('button', { name: 'Sélectionner' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(barre).getByRole('button', { name: 'Plan' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(barre).getByRole('button', { name: 'Rétablir' })).toBeDisabled()
  })

  // T4-X8-009 — au téléphone (390 px), la barre défile (427 px dans 364) et « 3D » commençait à x = 387 : le choix
  // Plan / 3D passe EN TÊTE de la barre (ordre visuel seul, l'ordre lu reste celui de la maquette), suivi de son filet ;
  // les autres outils peuvent défiler. jsdom n'évalue pas les @media : les règles du bloc téléphone sont posées seules.
  it('T4-X8-009 — téléphone : Plan / 3D en tête de la barre, jamais coupé au bord droit', () => {
    const source = document.createElement('style')
    source.textContent = readFileSync(resolve(process.cwd(), 'src/styles/calepinage/56-coque-responsive.css'), 'utf8')
    document.head.appendChild(source)
    const telephone = [...source.sheet.cssRules].filter((r) => r.media && r.media.mediaText === '(max-width: 639px)')
      .flatMap((r) => [...r.cssRules].map((x) => x.cssText))
    source.remove()
    const style = document.createElement('style')
    style.textContent = telephone.join(' ')
    document.head.appendChild(style)
    try {
      rendre()
      const barre = within(surCarte).getByRole('toolbar', { name: 'Outils du plan' })
      const ordre = (el) => Number(getComputedStyle(el).order || 0)
      const vue = within(barre).getByRole('group', { name: 'Vue' })
      const filets = [...barre.querySelectorAll('.cal-barre-outils-separateur')]
      const outils = within(barre).getAllByRole('button').filter((b) => !vue.contains(b))
      expect(getComputedStyle(vue).flexShrink).toBe('0')
      for (const b of outils) expect(ordre(vue)).toBeLessThan(ordre(b))
      expect(ordre(vue)).toBeLessThan(ordre(filets[filets.length - 1]))
      for (const b of outils) expect(ordre(filets[filets.length - 1])).toBeLessThan(ordre(b)); expect(ordre(outils.find((b) => b.getAttribute('aria-label') === 'Annuler'))).toBeLessThan(ordre(outils[0])) // P101-03 : « Annuler » devant
    } finally { style.remove() }
  })

  it('P89-3 — outils fermés : dessiner est inactif avec sa raison ; sélectionner, mesurer et changer de vue restent ouverts', () => {
    rendre({ outilsFermes: true }, (h) => { h.querySelector('#rp9-layout-undo').disabled = false })
    expect(within(surCarte).getAllByRole('button').filter((b) => b.disabled && /^Lecture seule/.test(b.title)).map((b) => b.getAttribute('aria-label'))).toEqual(['Ajouter un pan', 'Ajouter un obstacle', 'Annuler', 'Rétablir'])
  })
  it('chaque outil clique le VRAI contrôle du constructeur', async () => {
    rendre()
    const barre = within(surCarte).getByRole('toolbar')
    const espion = (id) => { const f = vi.fn(); $(id).addEventListener('click', f); return f }
    const obstacle = espion('rp9-obstacle')
    const zone = espion('rp9-add-area')
    const mesure = espion('rp9-mesure-distance')
    fireEvent.click(within(barre).getByRole('button', { name: 'Ajouter un obstacle' }))
    fireEvent.click(within(barre).getByRole('button', { name: 'Ajouter un pan' }))
    fireEvent.click(within(barre).getByRole('button', { name: 'Mesurer' }))
    expect([obstacle, zone, mesure].map((f) => f.mock.calls.length)).toEqual([1, 1, 1])
    // Pendant un tracé, « Annuler » retire le dernier point ; sinon l'historique de pose.
    const point = espion('rp9-undo-point')
    $('rp9-undo-point').hidden = false
    await waitFor(() => expect(within(barre).getByRole('button', { name: 'Annuler' })).not.toBeDisabled())
    fireEvent.click(within(barre).getByRole('button', { name: 'Annuler' }))
    expect(point).toHaveBeenCalledTimes(1)
    fireEvent.click(within(barre).getByRole('button', { name: '3D' }))
    expect(builderApi.appliquerVue).toHaveBeenCalledWith('trois-quarts')
  })

  it('la bulle « Contour tracé » paraît quand un tracé EN COURS se ferme, puis s’efface', () => {
    vi.useFakeTimers()
    rendre()
    $('rp9-add-area').disabled = true
    $('rp9-finish').disabled = false
    act(() => { vi.advanceTimersByTime(600) })
    expect(within(surCarte).queryByText('Contour tracé')).toBeNull()
    $('rp9-finish').disabled = true
    $('rp9-add-area').disabled = false
    act(() => { vi.advanceTimersByTime(600) })
    expect(within(surCarte).getByText('Contour tracé')).toBeInTheDocument()
    expect(within(surCarte).getByText('Glissez un coin pour le déplacer. Double-cliquez un bord pour ajouter un point.')).toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(9000) })
    expect(within(surCarte).queryByText('Contour tracé')).toBeNull()
  })

  it('l’étape s’ouvre en « Plan » : la caméra du dessus est posée à l’entrée', () => {
    vi.useFakeTimers()
    rendre()
    act(() => { vi.advanceTimersByTime(10) })
    expect(builderApi.appliquerVue).toHaveBeenCalledWith('dessus')
    expect(builderApi.appliquerVue).not.toHaveBeenCalledWith('trois-quarts')
  })
})

/* ACAL1445 — l'étape Toit face à Main / ToitSombre : bulle de consigne tant qu'aucun coin n'est déplacé, bloc « Soleil »
   à côté de la barre d'outils, boussole sous la pile de zoom, « Je ne la connais pas » sur une ligne. */
describe('ACAL1445 — bulle, bloc Soleil, boussole', () => {
  const SOLEIL = '<input id="rp9-sun-date" type="date" value="2028-06-21"><input id="rp9-sun-hour" type="range" min="6" max="18" value="14">'
  let style
  beforeEach(() => {
    style = document.createElement('style')
    style.textContent = ['49-jetons-v2.css', '50-coque-atelier.css', '51-etape-toit.css']
      .map((f) => readFileSync(resolve(process.cwd(), `src/styles/calepinage/${f}`), 'utf8')).join('\n')
    document.head.appendChild(style)
  })
  afterEach(() => { style.remove() })

  it('un toit déjà tracé s’ouvre avec la bulle « Contour tracé » ; un coin déplacé (historique actif) la retire', () => {
    vi.useFakeTimers()
    rendre()
    expect(within(surCarte).getByText('Contour tracé')).toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(20000) }) // pas de minuteur : elle reste tant que rien n'est déplacé
    expect(within(surCarte).getByText('Contour tracé')).toBeInTheDocument()
    $('rp9-layout-undo').disabled = false // le moteur a gardé le déplacement d'un coin
    act(() => { vi.advanceTimersByTime(600) })
    expect(within(surCarte).queryByText('Contour tracé')).toBeNull()
    $('rp9-layout-undo').disabled = true // annuler jusqu'au début ne la ramène pas : le coin a bien été déplacé
    act(() => { vi.advanceTimersByTime(600) })
    expect(within(surCarte).queryByText('Contour tracé')).toBeNull()
  })

  it('sans contour fermé, pas de bulle', () => {
    rendre({}, (hote) => hote.querySelector('#rp9-add-area').remove())
    expect(within(surCarte).queryByText('Contour tracé')).toBeNull()
  })

  it('bloc « Soleil » : le jour et l’heure du soleil du constructeur, jamais inventés', () => {
    rendre({}, (hote) => { hote.insertAdjacentHTML('beforeend', SOLEIL) })
    const bloc = within(surCarte).getByTestId('cal-toit-soleil')
    expect(bloc).toHaveTextContent('Soleil21 juin · 14 h')
    expect(bloc).toHaveAttribute('aria-label', 'Soleil : 21 juin · 14 h')
    expect(bloc.tagName).not.toBe('BUTTON') // un repère, pas un contrôle de plus : l'heure se règle à l'étape Panneaux
    cleanup(); document.body.innerHTML = ''
    rendre() // le constructeur ne donne ni date ni heure : le bloc n'affirme rien
    expect(within(surCarte).queryByTestId('cal-toit-soleil')).toBeNull()
  })

  it('boussole : sous la pile de zoom, rien d’autre à cacher en Guidé sur cette étape', () => {
    rendre({}, (hote) => hote.insertAdjacentHTML('beforeend', '<div id="rp9-compass" class="rp9-compass"><div class="rp9-compass-arrow"><span>N</span><span>S</span></div></div>'))
    expect(getComputedStyle($('rp9-compass')).display).not.toBe('none')
  })

  it('« Je ne la connais pas » tient sur une ligne', () => {
    rendre()
    const bouton = screen.getByTestId('cal-toit-pente-inconnue')
    expect(getComputedStyle(bouton).whiteSpace).toBe('nowrap')
  })
})

/* ACAL1827 — l'étape Toit à sa maquette v2 (Main) : compte des obstacles, carte de pente avec son cadran, « Confirmer » et
   « Je ne la connais pas » côte à côte, champs de dimensions et lignes d'obstacles aux mesures de la maquette. */
describe('ACAL1827 — l’étape Toit à sa maquette v2', () => {
  let style
  beforeEach(() => {
    style = document.createElement('style')
    style.textContent = ['49-jetons-v2.css', '50-coque-atelier.css', '51-etape-toit.css']
      .map((f) => readFileSync(resolve(process.cwd(), `src/styles/calepinage/${f}`), 'utf8')).join('\n')
    document.head.appendChild(style)
  })
  afterEach(() => { style.remove() })
  const cs = (el) => getComputedStyle(el)

  it('l’en-tête des obstacles porte leur nombre ; sans obstacle, l’en-tête seul', () => {
    rendre()
    const tete = within(screen.getByTestId('cal-toit-obstacles')).getByRole('heading', { level: 2 })
    expect(tete).toHaveTextContent('Obstacles · 2')
    cleanup(); document.body.innerHTML = ''
    rendre({}, (hote) => hote.querySelectorAll('#rp9-objets-site li').forEach((n) => n.remove()))
    expect(within(screen.getByTestId('cal-toit-obstacles')).getByRole('heading', { level: 2 })).toHaveTextContent(/^Obstacles$/)
  })

  it('la carte de pente porte un cadran dont l’aiguille suit la face lue ; sans face lue, pas d’aiguille', async () => {
    rendre()
    const carte = screen.getByTestId('cal-toit-pente-carte')
    const cadran = await within(carte).findByRole('img', { name: 'Face sud, 180°' })
    expect(cadran.querySelector('[data-aiguille]')).toHaveAttribute('transform', 'rotate(180 32 32)')
    cleanup(); document.body.innerHTML = ''
    builderApi = { panActifId: () => 'area-9', appliquerVue: vi.fn() }
    rendre({}, (hote) => { hote.querySelector('#rp9-facing-value').textContent = '' })
    await waitFor(() => expect(screen.getByTestId('cal-toit-pente-carte')).toHaveTextContent('22°'))
    expect(within(screen.getByTestId('cal-toit-pente-carte')).queryByRole('img')?.querySelector('[data-aiguille]') ?? null).toBeNull()
  })

  it('« Confirmer » et « Je ne la connais pas » : deux colonnes 1:1, hors de la carte crème', async () => {
    rendre()
    const confirmer = await screen.findByTestId('cal-toit-pente-confirmer')
    const inconnue = screen.getByTestId('cal-toit-pente-inconnue')
    const actions = confirmer.parentElement
    expect(inconnue.parentElement).toBe(actions)
    expect(cs(actions).display).toBe('grid')
    expect(cs(actions).gridTemplateColumns).toBe('repeat(2, minmax(0, 1fr))')
    expect(actions.closest('.cal-toit-pente-cadre')).toBeNull() // les boutons sont sous la carte crème, pas dedans
    expect(cs(confirmer).height).toBe('44px')
    expect(cs(inconnue).height).toBe('44px')
    expect(cs(inconnue).borderRadius).toBe('var(--cal-rayon-bouton)')
  })

  it('intitulés de section 13 px demi-gras en texte 2 ; champs de dimensions 44 px, rayon 10, fond des jetons', () => {
    rendre()
    const titre = document.querySelector('.cal-etape-toit .cal-section-etape-tete h2')
    expect(cs(titre).fontSize).toBe('0.8125rem')
    expect(cs(titre).color).toBe('var(--cal-texte-2)')
    const champ = document.querySelector('.cal-toit-saisie')
    expect(cs(champ).height).toBe('44px')
    expect(cs(champ).borderRadius).toBe('10px')
    expect(cs(champ).background).toBe('var(--cal-surface)')
    expect(cs(document.querySelector('.cal-toit-champ > label')).color).toBe('var(--cal-texte-3)')
  })

  it('« Modifier la pente » se lit sur la ligne de l’intitulé et ne prend aucune ligne de plus tant qu’elle est fermée', async () => {
    rendre()
    const resume = await screen.findByText('Modifier la pente')
    expect(cs(resume).position).toBe('absolute')
    expect(cs(resume.closest('details')).marginTop).toBe('-10px')
  })

  it('lignes d’obstacles de 40 px dans un cadre de rayon 12, nom 14 px, cotes 13 px en texte 3', () => {
    rendre()
    const ligne = document.querySelector('.cal-toit-obstacles > li')
    expect(cs(ligne).minHeight).toBe('40px')
    expect(cs(document.querySelector('.cal-toit-obstacles')).borderRadius).toBe('var(--cal-rayon-tuile)')
    const cotes = document.querySelector('.cal-toit-obstacle-cotes')
    expect(cs(cotes).fontSize).toBe('0.8125rem')
    expect(cs(cotes).color).toBe('var(--cal-texte-3)')
  })
})

/* Le script, réduit à ce que fait « + Ajouter une zone » (`addArea`) : une zone vide ACTIVE (« à tracer »), le
   pan d'avant passe en « Voir », le bouton se désactive ; « × » la supprime, « Voir » réactive un pan. */
function scriptZones(hote) {
  const liste = hote.querySelector('#rp9-areas-list')
  const ligne = (id, actif, aTracer) => `<li data-area-row="${id}">${id} — ${aTracer ? '— panneaux · à tracer' : '30 panneaux · 21,6 kWc'}
    ${actif ? '<span>● active</span>' : `<button data-area-select="${id}">Voir</button>`}<button data-area-del="${id}">×</button></li>`
  const etat = { zones: [{ id: 'area-1', aTracer: false }], active: 'area-1' }
  const peindre = () => { liste.innerHTML = etat.zones.map((z) => ligne(z.id, z.id === etat.active, z.aTracer)).join('') }
  peindre()
  hote.querySelectorAll('[data-pan-stat="area-2"]').forEach((n) => n.remove())
  const ajouter = hote.querySelector('#rp9-add-area')
  ajouter.addEventListener('click', () => {
    etat.zones.push({ id: 'area-2', aTracer: true })
    etat.active = 'area-2'
    ajouter.disabled = true
    hote.querySelector('#rp9-area-value').textContent = '—'
    hote.querySelector('#rp9-reco-kwc').textContent = '—'
    hote.querySelector('#rp9-pan-geometry').hidden = true
    peindre()
  })
  liste.addEventListener('click', (e) => {
    const del = e.target.closest('[data-area-del]')?.dataset.areaDel
    const voir = e.target.closest('[data-area-select]')?.dataset.areaSelect
    if (del) { etat.zones = etat.zones.filter((z) => z.id !== del); etat.active = etat.zones[0].id; ajouter.disabled = false }
    if (voir) etat.active = voir
    hote.querySelector('#rp9-area-value').textContent = '~54 m²'
    peindre()
  })
  return { etat, fermerZone2: () => { etat.zones[1].aTracer = false; ajouter.disabled = false; peindre() } }
}

describe('Étape Toit — « Ajouter un pan » sur un toit existant (jamais destructif)', () => {
  it('le bouton dit ce qu’il fait ; pendant l’ajout la puce et les cotes gardent le toit ; Échap retire la zone vide', async () => {
    let script
    rendre({}, (hote) => { script = scriptZones(hote) })
    const barre = within(surCarte).getByRole('toolbar')
    const puce = () => [...within(surCarte).getByTestId('cal-sur-carte-resume').querySelectorAll('.cal-indicateur')].map((n) => n.textContent)
    await waitFor(() => expect(puce()).toEqual(['Surface du toit54 m²', 'Pans1', 'Besoin d\'après la facture≈ 6,93 kWc']))
    fireEvent.click(within(barre).getByRole('button', { name: 'Ajouter un pan' }))
    expect(script.etat.zones.map((z) => z.id)).toEqual(['area-1', 'area-2'])
    await waitFor(() => expect(within(barre).getByRole('button', { name: 'Ajouter un pan' })).toHaveAttribute('aria-pressed', 'true'))
    expect(within(surCarte).getByText('Nouveau pan')).toBeInTheDocument()
    expect(puce()).toEqual(['Surface du toit54 m²', 'Pans1', 'Besoin d\'après la facture≈ 6,93 kWc'])
    expect(screen.getByLabelText('Longueur')).toHaveValue('12,4')
    expect(screen.getByLabelText('Longueur')).toBeDisabled()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(script.etat.zones.map((z) => z.id)).toEqual(['area-1'])
    expect(script.etat.active).toBe('area-1')
    await waitFor(() => expect(within(barre).getByRole('button', { name: 'Ajouter un pan' })).toHaveAttribute('aria-pressed', 'false'))
    expect(within(surCarte).queryByText('Nouveau pan')).toBeNull()
  })

  it('ACAL1329 — outil de tracé : nom selon la présence d’un toit ; l’ajout n’écrit rien avant le dernier point', async () => {
    rendre({}, (hote) => { hote.querySelector('#rp9-add-area').disabled = true }) // aucun toit fermé
    const barre = within(surCarte).getByRole('toolbar')
    expect(within(barre).getByRole('button', { name: 'Tracer un contour' })).toBeInTheDocument()
    expect(within(barre).queryByRole('button', { name: 'Ajouter un pan' })).toBeNull()
    cleanup(); document.body.innerHTML = ''
    let script
    rendre({}, (hote) => { script = scriptZones(hote) }) // un toit enregistré
    const bouton = () => within(surCarte).getByRole('button', { name: 'Ajouter un pan' })
    fireEvent.click(bouton())
    await waitFor(() => expect(bouton()).toHaveAttribute('aria-pressed', 'true'))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(script.etat.zones.map((z) => z.id)).toEqual(['area-1'])
    // L'écran n'écrit jamais lui-même : ni section, ni document, pendant l'ajout ni à son annulation.
    expect(enregistrerSectionLayout).not.toHaveBeenCalled()
  })

  it('re-cliquer annule aussi ; un contour fermé termine l’ajout et garde le nouveau pan', async () => {
    let script
    rendre({}, (hote) => { script = scriptZones(hote) })
    const bouton = () => within(surCarte).getByRole('button', { name: 'Ajouter un pan' })
    fireEvent.click(bouton())
    await waitFor(() => expect(bouton()).toHaveAttribute('aria-pressed', 'true'))
    fireEvent.click(bouton())
    expect(script.etat.zones.map((z) => z.id)).toEqual(['area-1'])
    fireEvent.click(bouton())
    await waitFor(() => expect(bouton()).toHaveAttribute('aria-pressed', 'true'))
    script.fermerZone2()
    await waitFor(() => expect(bouton()).toHaveAttribute('aria-pressed', 'false'), { timeout: 3000 })
    expect(script.etat.zones.map((z) => z.id)).toEqual(['area-1', 'area-2'])
  })
})

describe('Étape Toit — Dimensions renvoyées au constructeur', () => {
  it('contour fermé, un seul pan : la saisie reste sous le curseur, puis part dans les cotes du pan (« Appliquer les cotes »)', () => {
    rendre({}, (hote) => hote.querySelector('#rp9-areas-list li[data-area-row="area-2"]').remove())
    const coter = vi.fn()
    $('rp9-pan-coter').addEventListener('click', coter)
    const longueur = screen.getByLabelText('Longueur')
    fireEvent.change(longueur, { target: { value: '12,5' } })
    expect(longueur).toHaveValue('12,5')
    fireEvent.blur(longueur)
    expect($('rp9-pan-longueur').value).toBe('12,5')
    expect($('rp9-pan-largeur').value).toBe('8,6')
    expect(coter).toHaveBeenCalledTimes(1)
  })

  it('avant tout contour : Entrée soumet « Créer le toit » du script avec longueur × largeur', () => {
    rendre({}, (hote) => {
      hote.querySelector('#rp9-toit-cotes').hidden = false
      hote.querySelector('#rp9-pan-geometry').hidden = true
    })
    const soumis = vi.fn((e) => e.preventDefault())
    $('rp9-toit-cotes').addEventListener('submit', soumis)
    expect(screen.getByRole('button', { name: 'Créer le toit' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Longueur'), { target: { value: '12,5' } })
    fireEvent.change(screen.getByLabelText('Largeur'), { target: { value: '8' } })
    fireEvent.submit(screen.getByTestId('cal-toit-dimensions'))
    expect(soumis).toHaveBeenCalledTimes(1)
    const form = $('rp9-toit-cotes')
    expect([form.querySelector('[name=longueur]').value, form.querySelector('[name=largeur]').value]).toEqual(['12,5', '8'])
    expect(screen.getByLabelText('Longueur')).toHaveValue('12,5')
  })
})

describe('Étape Toit — E110-1 : « En L » par les cotes, en Guidé', () => {
  // La rangée du script une fois « En L » choisie : ses deux champs de décroché ne sont plus `hidden` (la feuille de style
  // cache la rangée entière en Guidé — seul l'écran guidé peut les montrer).
  const enL = (hote) => {
    const form = hote.querySelector('#rp9-toit-cotes')
    form.hidden = false
    hote.querySelector('#rp9-pan-geometry').hidden = true
    form.querySelectorAll('input').forEach((i) => { i.value = '' })
    for (const [name, nom] of [['aile1', 'Décroché longueur (m)'], ['aile2', 'Décroché largeur (m)']]) {
      const i = form.appendChild(document.createElement('input'))
      i.name = name
      i.setAttribute('aria-label', nom)
    }
  }
  const saisir = (nom, value) => fireEvent.change(screen.getByLabelText(nom), { target: { value } })
  const envoyer = () => {
    const soumis = vi.fn((e) => e.preventDefault())
    $('rp9-toit-cotes').addEventListener('submit', soumis)
    fireEvent.submit(screen.getByTestId('cal-toit-dimensions'))
    return soumis
  }

  it('14 × 12, décroché 6,37 × 5 : les quatre cotes partent dans le formulaire du script', () => {
    rendre({}, enL)
    saisir('Longueur', '14')
    saisir('Largeur', '12')
    saisir('Décroché longueur', '6,37')
    saisir('Décroché largeur', '5')
    expect(envoyer()).toHaveBeenCalledTimes(1)
    const form = $('rp9-toit-cotes')
    expect(['longueur', 'largeur', 'aile1', 'aile2'].map((n) => form.querySelector(`[name=${n}]`).value)).toEqual(['14', '12', '6,37', '5'])
  })

  it('décroché vide ou plus grand que le toit : rien ne part, le champ fautif le dit', () => {
    rendre({}, enL)
    saisir('Longueur', '14')
    saisir('Largeur', '12')
    saisir('Décroché longueur', '20')
    expect(envoyer()).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Décroché longueur')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Décroché longueur')).toHaveAccessibleDescription(/plus petit que la longueur du toit/)
    expect(screen.getByLabelText('Décroché largeur')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Longueur')).not.toHaveAttribute('aria-invalid')
  })
})

describe('Étape Toit — budget de contrôles et thème', () => {
  it('ACAL1293 — contrôles visibles de l’écran (panneau + calques de carte) : 13 avec plusieurs pans comme avec un seul, chacun nommé (sélecteur de calepinage-mesures-ecran)', () => {
    const SEL = 'button, a[href], input, select, textarea, [role=tab]'
    const compter = () => ({
      panneau: [...document.querySelectorAll('.cal-etape-toit')].flatMap((n) => [...n.querySelectorAll(SEL)]).length,
      carte: surCarte.querySelectorAll(SEL).length,
    })
    rendre()
    // Panneau : deux champs de cotes (plusieurs pans : ceux « du pan » ; le toit entier se LIT, ACAL1293), Confirmer, Je ne la
    // connais pas, + Ajouter (les lignes d'obstacles sont des options d'une liste à UNE tabulation ; « Modifier la pente » est
    // un <summary>). Carte : 8 de la barre. Chaque champ a un nom lu SANS <label> (la mesure de l'écran ne lit que l'attribut).
    expect(compter()).toEqual({ panneau: 5, carte: 8 })
    expect([...document.querySelectorAll('.cal-etape-toit input')].map((n) => n.getAttribute('aria-label')))
      .toEqual(['Longueur du pan', 'Largeur du pan'])
    // Un seul pan : le pan est le toit, la ligne « du pan » et ses deux champs disparaissent (Dimensions, `pans > 1`).
    cleanup()
    document.body.innerHTML = ''
    rendre({}, (hote) => hote.querySelector('#rp9-areas-list li[data-area-row="area-2"]').remove())
    expect(screen.queryByLabelText('Longueur du pan')).toBeNull()
    expect(compter()).toEqual({ panneau: 5, carte: 8 })
  })

  it('51-etape-toit.css : aucune couleur littérale, toutes les couleurs passent par les jetons', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/styles/calepinage/51-etape-toit.css'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/url\("data:[^"]*"\)/g, 'url()') // masques des pictogrammes MapLibre : forme seule, jamais une couleur
    expect(css).not.toMatch(/rgba?\(|hsla?\(|#[0-9a-fA-F]{3,8}\b/)
    expect(css).not.toMatch(/:\s*(white|black|gray|grey)\b/i)
    expect(css).not.toMatch(/\.dark\b/)
  })

  it('six tuiles de forme illustrées en guidé (Plat, 2 pans, 4 pans, En L, En T, Tracé libre) ; « 1 pan » masqué', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/styles/calepinage/51-etape-toit.css'), 'utf8')
    for (const forme of ['flat', 'gable', 'hip', 'l_gable', 't_gable', 'libre']) {
      expect(css.includes(`[data-forme='${forme}'] { --cal-forme: url("data:image/svg+xml,`), forme).toBe(true)
    }
    expect(css).toContain("#rp9-formes-toit > [data-forme='shed']")
    expect(css).toContain('grid-template-columns: repeat(3, minmax(0, 1fr))')
  })
})

/* ACAL1803 — la tête et le pied v2 du panneau d'étape : cinq traits (fait / actif / à venir lus du parcours servi),
   « Étape n sur 5 » 12 px, titre Archivo 24 px, bouton d'étape 52 px rayon 14 en 15 px graisse 700 à ombre dorée.
   Le panneau est RENDU ; la feuille 49 + 50 est chargée dans le DOM de test et lue par getComputedStyle. */
describe('ACAL1803 — tête et pied du panneau d’étape (maquettes v2)', () => {
  let style
  beforeEach(() => {
    style = document.createElement('style')
    style.textContent = ['49-jetons-v2.css', '50-coque-atelier.css']
      .map((f) => readFileSync(resolve(process.cwd(), `src/styles/calepinage/${f}`), 'utf8')).join('\n')
    document.head.appendChild(style)
  })
  afterEach(() => { style.remove(); cleanup() })

  it('le panneau d’étape rend cinq traits, l’actif au rang de l’étape, les faits lus du parcours', async () => {
    const { default: PanneauEtape } = await import('../PanneauEtape')
    const { BoutonOr } = await import('../primitives')
    render(
      <div className="rp9-host cal-coque">
        <PanneauEtape numero={2} total={5} titre="Les panneaux" etats={{ toit: 'fait', panneaux: 'en_cours' }}
          pied={<BoutonOr plein fleche>Raccorder les panneaux</BoutonOr>} />
      </div>,
    )
    const traits = [...screen.getByTestId('cal-progression-etapes').children]
    expect(traits.map((t) => t.getAttribute('data-etat'))).toEqual(['fait', 'actif', 'a-venir', 'a-venir', 'a-venir'])
    expect(screen.getByTestId('cal-progression-etapes')).toHaveAttribute('aria-hidden', 'true')
    const cs = (el) => getComputedStyle(el)
    // ACAL2003 — seul le trait de l'étape COURANTE est doré ; les faites sont neutres soutenues, les autres claires.
    expect(cs(traits[0]).background).toContain('--cal-progression-faite')
    expect(cs(traits[1]).background).toContain('--cal-action')
    expect(cs(traits[2]).background).toContain('--cal-progression-a-venir')
    expect(traits.map((t) => cs(t).background.includes('--cal-action'))).toEqual([false, true, false, false, false])
    expect(cs(traits[0]).height).toBe('4px')
    const rang = screen.getByText('Étape 2 sur 5')
    expect(cs(rang).fontSize).toBe('0.75rem')
    const titre = screen.getByTestId('cal-panneau-etape-titre')
    expect(titre).toHaveTextContent('Les panneaux')
    expect(cs(titre).fontSize).toBe('1.5rem')
    expect(cs(titre).fontFamily).toBe('var(--cal-police-titre)') // ACAL1941 — Archivo en tête (49-jetons-v2.css)
    const bouton = screen.getByRole('button', { name: 'Raccorder les panneaux' })
    expect(cs(bouton).height).toBe('52px')
    expect(cs(bouton).borderRadius).toBe('var(--cal-rayon-pile)')
    expect(cs(bouton).fontSize).toBe('0.9375rem')
    expect(cs(bouton).fontWeight).toBe('700')
    expect(cs(bouton).boxShadow).toBe('var(--cal-action-ombre)')
  })

  it('ACAL2003 — aux cinq étapes, un seul trait est doré : celui de l’étape courante', async () => {
    const { default: PanneauEtape } = await import('../PanneauEtape')
    const { ETAPES } = await import('../../parcoursGuide')
    const etats = Object.fromEntries(ETAPES.map((e) => [e.cle, 'fait']))
    for (let n = 1; n <= 5; n += 1) {
      const { unmount } = render(
        <div className="rp9-host cal-coque"><PanneauEtape numero={n} total={5} titre="x" etats={etats} /></div>,
      )
      const dores = [...screen.getByTestId('cal-progression-etapes').children]
        .map((t) => getComputedStyle(t).background.includes('--cal-action'))
      expect(dores.filter(Boolean)).toHaveLength(1)
      expect(dores[n - 1]).toBe(true)
      unmount()
    }
  })

  it('panneau caché ou tiroir (tablette) : aucun trait — la tablette garde sa tête actuelle', async () => {
    const { default: PanneauEtape } = await import('../PanneauEtape')
    const { rerender } = render(<PanneauEtape numero={1} titre="Le toit" tiroir />)
    expect(screen.queryByTestId('cal-progression-etapes')).toBeNull()
    rerender(<PanneauEtape numero={1} titre="Le toit" cache />)
    expect(screen.queryByTestId('cal-progression-etapes')).toBeNull()
  })
})

/* ACAL2001 — un message ne cache jamais le bouton d'action : tant que l'atelier est monté, le Toaster de l'ERP
   (bas droite) se pose à gauche du panneau d'étape. Le crochet est RENDU, la feuille 50 est chargée dans le DOM de
   test et lue par getComputedStyle sur une région sonner posée comme sonner la pose. */
describe('ACAL2001 — les messages se posent hors du bouton d’étape', () => {
  let style
  beforeEach(() => {
    style = document.createElement('style')
    style.textContent = ['49-jetons-v2.css', '50-coque-atelier.css']
      .map((f) => readFileSync(resolve(process.cwd(), `src/styles/calepinage/${f}`), 'utf8')).join('\n')
    document.head.appendChild(style)
  })
  afterEach(() => { style.remove(); cleanup() })

  function regionToasts(position = ['bottom', 'right']) {
    const ol = document.createElement('ol')
    ol.setAttribute('data-sonner-toaster', 'true')
    ol.setAttribute('data-y-position', position[0])
    ol.setAttribute('data-x-position', position[1])
    document.body.appendChild(ol)
    return ol
  }

  it('dans l’atelier, la région des messages quitte le coin du bouton ; hors atelier rien ne change', async () => {
    const { useToastsHorsDuBouton } = await import('../toastsAtelier')
    function Atelier() { useToastsHorsDuBouton(); return null }
    const ol = regionToasts()
    expect(getComputedStyle(ol).right).not.toBe('var(--cal-toast-droite)')
    const { unmount } = render(<Atelier />)
    expect(document.body).toHaveAttribute('data-cal-atelier', '1')
    expect(getComputedStyle(ol).right).toBe('var(--cal-toast-droite)')
    expect(getComputedStyle(ol).bottom).toBe('var(--cal-toast-bas)')
    expect(getComputedStyle(document.body).getPropertyValue('--cal-toast-droite')).toBe('416px')
    unmount()
    expect(document.body).not.toHaveAttribute('data-cal-atelier')
    expect(getComputedStyle(ol).right).not.toBe('var(--cal-toast-droite)')
    ol.remove()
  })

  /* T3-VAGUEC (S3) — au bureau le message du bas (356 × 54) tombait à 16 px du bord, sur la moitié droite de la barre du soleil
     et de la barre d'outils (rangée de 69 px depuis le bord). Il se pose au-dessus de cette rangée, avec un jeu de 8 px. */
  it('au bureau, la région des messages est relevée au-dessus de la barre du soleil et de la barre d’outils', async () => {
    const { useToastsHorsDuBouton } = await import('../toastsAtelier')
    function Atelier() { useToastsHorsDuBouton(); return null }
    render(<Atelier />)
    const bas = parseFloat(getComputedStyle(document.body).getPropertyValue('--cal-toast-bas'))
    expect(bas).toBeGreaterThanOrEqual(69 + 8 + 16) // rangée du bas (69) + jeu (8) + marge de la région au bord (16)
  })

  it('une région en haut (téléphone) n’est pas déplacée', async () => {
    const { useToastsHorsDuBouton } = await import('../toastsAtelier')
    function Atelier() { useToastsHorsDuBouton(); return null }
    const ol = regionToasts(['top', 'center'])
    render(<Atelier />)
    expect(getComputedStyle(ol).right).not.toBe('var(--cal-toast-droite)')
    ol.remove()
  })
})

/* T3-VAGUEC (S3) — « Affiner ma consommation » : le panneau d'étape ne fait que 384 px, mais les quatre tuiles chiffrées du
   bandeau de synthèse suivaient `sm:grid-cols-4`, réglé sur la FENÊTRE (≥ 640 px) : quatre colonnes de ~78 px, libellés et
   montants superposés. Le vrai balisage partagé est rendu sous `.rp9-host` avec la règle Tailwind d'origine (posée sans sa
   requête de média, que jsdom n'évalue pas) et la feuille du constructeur : le bandeau passe à deux colonnes. */
describe('« Affiner ma consommation » — les quatre tuiles chiffrées ne se chevauchent pas', () => {
  let style
  let hote
  beforeEach(async () => {
    const { CONS_WINDOW_HTML } = await import('@roofpro/consumptionMarkup')
    style = document.createElement('style')
    style.textContent = `.sm\\:grid-cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }\n${
      readFileSync(resolve(process.cwd(), 'src/styles/roofbuilder.css'), 'utf8')}`
    document.head.appendChild(style)
    hote = document.createElement('div')
    hote.className = 'rp9-host'
    hote.innerHTML = CONS_WINDOW_HTML
    document.body.appendChild(hote)
  })
  afterEach(() => { style.remove(); hote.remove() })

  it('le bandeau de synthèse tient en deux colonnes dans le panneau, ses quatre tuiles y sont toutes', () => {
    const bandeau = hote.querySelector('#rp9-cons-panel > dl')
    expect(bandeau.children).toHaveLength(4)
    expect(getComputedStyle(bandeau).getPropertyValue('grid-template-columns').trim()).toMatch(/^repeat\(2,/)
    // Mot coupé « AUTOCONSOMMAT / ION » : jamais de coupe n'importe où dans un mot ; au pire un trait d'union (fr).
    for (const libelle of bandeau.querySelectorAll('dt')) expect(getComputedStyle(libelle).overflowWrap).not.toBe('anywhere')
  })
})

/* ACAL1904 — la carte d'adresse (#rp9-search) du calepinage sans toit : la pile de zoom reste libre, un clic de tracé hors
   des champs passe à la carte, la carte ne tient que la hauteur d'un champ tant qu'on n'écrit pas. Le composant de la
   carte est RENDU ; les feuilles 49 + 50 sont chargées dans le DOM de test et lues par getComputedStyle. */
describe('ACAL1904 — carte d’adresse sans toit', () => {
  let style
  beforeEach(() => {
    style = document.createElement('style')
    style.textContent = ['49-jetons-v2.css', '50-coque-atelier.css']
      .map((f) => readFileSync(resolve(process.cwd(), `src/styles/calepinage/${f}`), 'utf8')).join('\n')
    document.head.appendChild(style)
  })
  afterEach(() => { style.remove() })
  const cs = (el) => getComputedStyle(el)

  async function rendreCarte() {
    const { default: BuilderCarte } = await import('../../BuilderCarte.jsx')
    const hote = document.createElement('div')
    hote.className = 'rp9-host cal-coque'
    hote.dataset.avance = '0'
    hote.dataset.sansToit = '1'
    const scene = document.createElement('div')
    scene.className = 'cal-coque-scene'
    hote.appendChild(scene)
    document.body.appendChild(hote)
    render(<BuilderCarte chipClass="rp9-chip" inputClass="rp9-input" mapWrapRef={{ current: null }}
      basculerPleinEcran3d={() => {}} contourClientBrut={null} photoToit={null} photoToitVisible={false}
      pleinEcran3d={false} toitClientVisible={false} />, { container: scene })
    // Ce que le moteur de dessin ajoute à côté du champ (mapDraw.ts : notes de pays et de source, champs « Date de la photo »).
    const parent = document.getElementById('rp9-address').parentElement
    parent.insertAdjacentHTML('beforeend', '<span id="rp9-geocode-country" class="rp9-geocode-country">Recherche limitée au pays : MA</span>'
      + '<span id="rp9-image-source" class="rp9-image-source">Source</span>'
      + '<label class="rp9-image-capture">Date de la photo <input id="rp9-image-date"></label>')
    hote.insertAdjacentHTML('beforeend', '<div class="maplibregl-ctrl-top-right"><div class="maplibregl-ctrl maplibregl-ctrl-group"><button class="maplibregl-ctrl-zoom-in"></button></div></div>')
    return document.getElementById('rp9-search')
  }

  it('la carte laisse la pile de zoom libre : elle s’arrête avant elle, à la largeur d’une pile + sa marge', async () => {
    const carte = await rendreCarte()
    const pile = document.querySelector('.maplibregl-ctrl-top-right')
    const droiteCarte = parseFloat(cs(carte).right)
    const largeurZoom = parseFloat(cs(pile.querySelector('button')).width)
    expect(cs(carte).position).toBe('absolute')
    expect(largeurZoom).toBe(44)
    expect(droiteCarte).toBeGreaterThanOrEqual(parseFloat(cs(pile).right) + largeurZoom)
  })

  // T4-X5-017 — plein écran : la pile zoom / plein écran / boussole restait décalée de la largeur du panneau d'étape
  // (au milieu de l'écran, x ≈ 985 sur 1 440) alors qu'aucune pièce ne couvre plus la carte.
  it('T4-X5-017 — en plein écran, la pile de la carte suit le bord de l’écran (16 px), plus la place du panneau', async () => {
    // jsdom n'évalue pas les @media : on applique, par le CSSOM, les règles du BUREAU (≥ 640 px, sans borne haute),
    // comme sur l'écran de 1 440 px du constat.
    const source = document.createElement('style')
    source.textContent = readFileSync(resolve(process.cwd(), 'src/styles/calepinage/56-coque-responsive.css'), 'utf8')
    document.head.appendChild(source)
    const bureau = [...source.sheet.cssRules].filter((r) => r.media && /min-width: 640px/.test(r.media.mediaText)
      && !/max-width/.test(r.media.mediaText)).flatMap((r) => [...r.cssRules].map((x) => x.cssText))
    source.remove()
    const responsive = document.createElement('style')
    responsive.textContent = bureau.join('\n')
    document.head.appendChild(responsive)
    // T4-X5-017 (rejeu X9) — la boussole de l'étape Panneaux (52-etape-panneaux.css) restait à la place du panneau.
    const panneaux = document.createElement('style')
    panneaux.textContent = readFileSync(resolve(process.cwd(), 'src/styles/calepinage/52-etape-panneaux.css'), 'utf8')
    document.head.insertBefore(panneaux, responsive)
    try {
      await rendreCarte()
      document.querySelector('.cal-coque').dataset.etape = 'panneaux'
      const enveloppe = document.querySelector('[data-testid="rp9-map-wrap"]')
      enveloppe.setAttribute('data-plein-ecran', '1')
      document.getElementById('rp9-map').insertAdjacentHTML('beforeend', '<div class="maplibregl-ctrl-top-right" data-test="dans-la-carte"></div>')
      const pile = document.querySelector('[data-test="dans-la-carte"]')
      expect(cs(pile).right).toBe('16px')
      expect(cs(pile).top).toBe('16px')
      const boussole = document.getElementById('rp9-compass')
      expect(boussole.closest('[data-testid="rp9-map-wrap"]')).toBe(enveloppe) // même conteneur que la pile
      expect(cs(boussole).right).toBe('16px')
      // Le recadrage tardif de l'entrée d'étape ne compte plus les pièces : aucune ne couvre une carte en plein écran.
      const { margesCouvertes } = await import('../cadrageZoneLibre')
      expect(margesCouvertes(document)).toEqual({ haut: 0, bas: 0, gauche: 0, droite: 0 })
    } finally {
      responsive.remove()
      panneaux.remove()
    }
  })

  it('ACAL1421 — la ligne d’origine de l’image est masquée au repos en Guidé, visible en Expert', async () => {
    await rendreCarte()
    const ligne = document.getElementById('rp9-image-source')
    expect(cs(ligne).display).toBe('none')
    document.querySelector('.cal-coque').dataset.avance = '1'
    expect(cs(ligne).display).not.toBe('none')
  })

  it('un clic hors des champs traverse la carte ; les champs, le bouton et les suggestions le reçoivent', async () => {
    const carte = await rendreCarte()
    expect(cs(carte).pointerEvents).toBe('none')
    for (const el of [document.getElementById('rp9-address'), carte.querySelector('button[type="submit"]'),
      document.getElementById('rp9-image-date'), document.getElementById('rp9-suggestions')]) {
      expect(cs(el).pointerEvents).toBe('auto')
    }
  })

  // ACAL1904 — la boussole était `aria-hidden` + `pointer-events: none`, dans la carte : un clic dessus tombait sur la carte et
  // y posait un point de tracé. Elle est un bouton HORS de la carte : il remet le nord (le contrôle de MapLibre) et la carte n'en voit rien.
  it('un clic sur la boussole remet le nord et ne pose JAMAIS de point sur la carte', async () => {
    const roofbuilder = document.createElement('style')
    roofbuilder.textContent = readFileSync(resolve(process.cwd(), 'src/styles/roofbuilder.css'), 'utf8')
    document.head.appendChild(roofbuilder)
    try {
      await rendreCarte()
      const nord = vi.fn()
      const control = document.createElement('button')
      control.className = 'maplibregl-ctrl-compass'
      control.addEventListener('click', nord)
      document.querySelector('[data-testid="rp9-map-wrap"]').appendChild(control) // (le vrai contrôle vit dans la carte ; MapLibre ignore ses clics)
      const carte = vi.fn()
      for (const type of ['pointerdown', 'mousedown', 'click']) document.getElementById('rp9-map').addEventListener(type, carte)
      const boussole = document.getElementById('rp9-compass')
      expect(boussole.tagName).toBe('BUTTON')
      expect(boussole.getAttribute('aria-hidden')).toBeNull()
      expect(boussole.getAttribute('aria-label')).toBe('Remettre le nord en haut')
      expect(cs(boussole).pointerEvents).toBe('auto')
      expect(boussole.closest('#rp9-map')).toBeNull()
      for (const type of ['pointerdown', 'mousedown']) boussole.dispatchEvent(new MouseEvent(type, { bubbles: true }))
      boussole.click()
      expect(nord).toHaveBeenCalledTimes(1)
      expect(carte).not.toHaveBeenCalled()
    } finally {
      roofbuilder.remove()
    }
  })

  it('ACAL1410 — Guidé sans toit : le champ est visible (display flex, jamais none), Localiser fait 44 px', async () => {
    const carte = await rendreCarte()
    expect(cs(carte).display).toBe('flex')
    expect(cs(carte).display).not.toBe('none')
    expect(cs(carte.querySelector('button[type="submit"]')).height).toBe('44px')
    expect(cs(document.getElementById('rp9-address')).height).toBe('44px')
  })

  it('ACAL1410 — le champ disparaît dès qu’un contour est fermé (Guidé) ; en Expert la règle flottante ne s’applique pas', async () => {
    const carte = await rendreCarte()
    const hote = document.querySelector('.cal-coque')
    expect(cs(carte).display).toBe('flex')
    // Contour fermé : la coque perd data-sans-toit, la règle du Guidé masque le champ.
    delete hote.dataset.sansToit
    expect(cs(carte).display).toBe('none')
    // Expert (data-avance='1') avec data-sans-toit : la règle du Guidé (bornée à data-avance='0') ne s'applique pas.
    hote.dataset.avance = '1'
    hote.dataset.sansToit = '1'
    expect(cs(carte).display).not.toBe('none')
    expect(cs(carte).position).not.toBe('absolute')
    expect(cs(carte).minHeight).not.toBe('44px')
  })

  it('au repos la carte ne tient que la hauteur d’un champ ; elle ne déplie notes et date que pendant la saisie', async () => {
    const carte = await rendreCarte()
    // 44 px : aucun remplissage ni filet autour d'un champ de 44 px et d'un bouton de 44 px.
    expect(cs(carte).minHeight).toBe('44px')
    expect(parseFloat(cs(carte).paddingTop) + parseFloat(cs(carte).paddingBottom)).toBe(0)
    expect(parseFloat(cs(carte).borderTopWidth) || 0).toBe(0)
    expect(cs(document.getElementById('rp9-address')).height).toBe('44px')
    for (const id of ['rp9-geocode-country', 'rp9-image-source']) expect(cs(document.getElementById(id)).display).toBe('none')
    expect(cs(document.querySelector('.rp9-image-capture')).display).toBe('none')
  })

  it('pendant la saisie (le focus est dans la carte), les notes et les champs de la date se déplient', async () => {
    await rendreCarte()
    document.getElementById('rp9-address').focus() // (lu AVANT toute autre lecture : jsdom garde le style calculé jusqu'à une mutation)
    expect(cs(document.getElementById('rp9-geocode-country')).display).toBe('block')
    expect(cs(document.getElementById('rp9-image-source')).display).toBe('block')
    expect(cs(document.querySelector('.rp9-image-capture')).display).toBe('block')
  })

  // ACAL1904 — après « Localiser » le focus reste sur le bouton : la carte se replie (44 px), le premier clic de tracé
  // ne tombe plus sur un libellé « Date de la photo » déplié.
  it('après « Localiser » (focus sur le bouton, plus dans l’adresse), notes et champs de date sont repliés', async () => {
    await rendreCarte() // (le style calculé n'est lu qu'APRÈS le focus : jsdom le garde jusqu'à une mutation)
    document.querySelector('#rp9-search button[type="submit"]').focus()
    expect(cs(document.querySelector('.rp9-image-capture')).display).toBe('none')
    expect(cs(document.getElementById('rp9-geocode-country')).display).toBe('none')
    expect(cs(document.getElementById('rp9-image-source')).display).toBe('none')
  })
})

/* ACAL1907 — rien de la carte ne dépasse ni ne se cache. Mesurable sans navigateur : la hauteur de la bande d'alertes publiée
   sur la coque (le composant est RENDU), les règles de la feuille lues par getComputedStyle (jsdom n'évalue pas les @media : celles-ci
   sont lues sur les règles ANALYSÉES). Non mesurable sans navigateur : la place réelle des pièces à l'écran (voir le rapport). */
describe('ACAL1907 — pièces de la carte', () => {
  let style
  const feuilles = ['49-jetons-v2.css', '50-coque-atelier.css', '56-coque-responsive.css']
  beforeEach(() => {
    style = document.createElement('style')
    style.textContent = feuilles.map((f) => readFileSync(resolve(process.cwd(), `src/styles/calepinage/${f}`), 'utf8')).join('\n')
    document.head.appendChild(style)
  })
  afterEach(() => { style.remove() })
  const regleMedia = (media, hote) => [...style.sheet.cssRules]
    .filter((r) => r.type === 4 && r.media.mediaText.includes(media))
    .flatMap((m) => [...m.cssRules]).filter((r) => r.selectorText && hote.matches(r.selectorText))

  it('la pile de zoom suit la bande d’alertes : sa hauteur (+ l’écart de 16 px) est publiée sur la coque, 0 sans alerte', async () => {
    const { BandeauAlertes } = await import('../BandeauxCoque')
    const observateurs = []
    const ancien = globalThis.ResizeObserver
    globalThis.ResizeObserver = class { constructor(cb) { this.cb = cb; observateurs.push(this) } observe() {} disconnect() {} }
    let hauteur = 52
    const descripteur = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true, get() { return this.classList?.contains('cal-coque-alertes') ? hauteur : 0 },
    })
    try {
      const hote = document.createElement('div')
      hote.className = 'rp9-host cal-coque'
      document.body.appendChild(hote)
      render(<BandeauAlertes><p>GPS corrigé</p></BandeauAlertes>, { container: hote })
      expect(hote.style.getPropertyValue('--cal-alertes-h')).toBe('68px')
      hauteur = 0 // l'alerte disparaît : la bande n'occupe plus rien
      act(() => { observateurs.forEach((o) => o.cb()) })
      expect(hote.style.getPropertyValue('--cal-alertes-h')).toBe('0px')
      // La feuille ajoute cette hauteur au décalage haut des contrôles de la carte (pile de zoom, plein écran, boussole).
      const coque = document.createElement('div')
      coque.className = 'rp9-host cal-coque'
      document.body.appendChild(coque)
      const [regle] = regleMedia('min-width: 640px', coque).filter((r) => r.style.getPropertyValue('--cal-libre-haut'))
      expect(regle, 'règle du décalage haut au bureau').toBeTruthy()
      expect(regle.style.getPropertyValue('--cal-libre-haut')).toContain('var(--cal-alertes-h')
    } finally {
      globalThis.ResizeObserver = ancien
      if (descripteur) Object.defineProperty(HTMLElement.prototype, 'offsetHeight', descripteur)
      else delete HTMLElement.prototype.offsetHeight
    }
  })

  it('Expert > Résultats : la carte reste montée mais n’est plus visible autour du panneau plein', () => {
    document.body.innerHTML = '<div class="rp9-host cal-coque" data-expert="1" data-etape="resultats"><main class="cal-coque-centre"></main></div>'
    const centre = document.querySelector('.cal-coque-centre')
    const regles = regleMedia('min-width: 640px', centre).filter((r) => r.style.getPropertyValue('visibility'))
    expect(regles.map((r) => r.style.getPropertyValue('visibility'))).toEqual(['hidden'])
    expect(centre).toBeInTheDocument() // jamais démonté
  })

  it('« Localiser » : 44 px comme un champ, bouton secondaire (jamais l’aplat doré), centré sur la rangée dès 640 px', async () => {
    const { default: BuilderCarte } = await import('../../BuilderCarte.jsx')
    const hote = document.createElement('div')
    hote.className = 'rp9-host cal-coque'
    hote.dataset.avance = '1'
    document.body.appendChild(hote)
    render(<BuilderCarte chipClass="rp9-chip" inputClass="rp9-input" mapWrapRef={{ current: null }}
      basculerPleinEcran3d={() => {}} contourClientBrut={null} photoToit={null} photoToitVisible={false}
      pleinEcran3d={false} toitClientVisible={false} />, { container: hote })
    const bouton = hote.querySelector('#rp9-search button[type="submit"]')
    expect(bouton).toHaveTextContent('Localiser')
    const c = getComputedStyle(bouton)
    expect(c.height).toBe('44px')
    expect(c.background).toContain('--cal-surface')
    expect(c.background).not.toMatch(/--cal-action|--primary|brass/)
    expect(regleMedia('min-width: 640px', bouton).map((r) => r.style.getPropertyValue('align-self'))).toContain('center')
  })
})

// T4-X5-017 — la carte passait en plein écran sans que le toit soit recadré : il restait à sa place d'avant.
/* T4-X7-019 — la bulle « 1 · Localisez le toit… » du constructeur (`#rp9-etat-vide`, posée en style inline à 12 px du haut
   de la carte) passait SOUS le bandeau du projet : dès 640 px la carte est plein écran sous les pièces. Elle se pose
   dans la zone libre, sous la carte d'adresse, centrée entre le rail et le panneau d'étape. */
describe('T4-X7-019 — la bulle de consigne n’est jamais sous le bandeau', () => {
  it('dès 640 px (bureau et tablette) : sous la zone libre et la carte d’adresse, centrée entre rail et panneau', () => {
    // jsdom ne fait pas primer `!important` sur le style inline : la règle est lue et appliquée à l'élément par `matches`.
    const source = document.createElement('style')
    source.textContent = readFileSync(resolve(process.cwd(), 'src/styles/calepinage/56-coque-responsive.css'), 'utf8')
    document.head.appendChild(source)
    const large = [...source.sheet.cssRules].filter((r) => r.media && r.media.mediaText === '(min-width: 640px)')
      .flatMap((r) => [...r.cssRules])
    const hote = document.createElement('div')
    hote.innerHTML = '<div class="rp9-host cal-coque" data-avance="0" data-cadre="carte"><div class="rp9-map-wrap"><div id="rp9-map">'
      + '<div id="rp9-etat-vide" style="position:absolute;left:50%;top:12px">1</div></div></div></div>'
    document.body.appendChild(hote)
    try {
      const bulle = hote.querySelector('#rp9-etat-vide')
      const regles = large.filter((r) => r.selectorText && bulle.matches(r.selectorText) && r.style.getPropertyValue('top'))
      expect(regles).toHaveLength(1)
      expect(regles[0].style.getPropertyValue('top')).toBe('calc(var(--cal-libre-haut) + 84px)')
      expect(regles[0].style.getPropertyValue('left')).toBe('calc((var(--cal-libre-gauche) + 100% - var(--cal-libre-droite)) / 2)')
      // jsdom perd la priorité : elle est lue dans la feuille (`!important` est requis contre le style inline du moteur).
      const brut = source.textContent.split(String.fromCharCode(13)).join('')
      const bloc = brut.slice(brut.indexOf('#rp9-etat-vide {'), brut.indexOf('}', brut.indexOf('#rp9-etat-vide {')))
      expect(bloc).toMatch(/top: calc\(var\(--cal-libre-haut\) \+ 84px\) !important;/)
      expect(bloc).toMatch(/left: calc\(.*\) !important;/)
    } finally { source.remove(); hote.remove() }
  })
})

/* Lot 11 (rejeu R1a, ACAL1835 « rien ne passe sous le panneau ») — à 820 px la zone libre fait 344 px (calque « sur la
   carte » : 376 px, débord de 16) : la barre d'outils du plan (≈ 440 px, centrée) passait sous le rail et sous le panneau,
   le repère « Soleil » (50 % + 228 px) entièrement sous le panneau, la puce « Surface du toit / Pans » débordait (libellés
   sur une ligne, ou poussée à 328 px par la bulle). Règles appliquées par `matches`, bloc par bloc selon la largeur. */
describe('ACAL1835 — tablette étroite (820 px) : barre d’outils, Soleil et puce tiennent dans la zone libre', () => {
  const vaut = (texte, largeur) => {
    const min = /min-width:\s*(\d+)px/.exec(texte)
    const max = /max-width:\s*(\d+)px/.exec(texte)
    if (!min && !max) return false
    return (!min || largeur >= Number(min[1])) && (!max || largeur <= Number(max[1]))
  }
  const monter = () => {
    const source = document.createElement('style')
    source.textContent = readFileSync(resolve(process.cwd(), 'src/styles/calepinage/56-coque-responsive.css'), 'utf8')
    document.head.appendChild(source)
    const hote = document.createElement('div')
    hote.innerHTML = '<div class="rp9-host cal-coque" data-expert="0" data-avance="0" data-cadre="carte"><div class="cal-coque-sur-carte">'
      + '<div class="cal-toit-bulle"></div>'
      + '<div class="cal-carte-flottante cal-sur-carte-resume" data-testid="cal-sur-carte-resume"></div>'
      + '<div class="cal-carte-flottante cal-barre-outils-carte" role="toolbar"><button class="cal-outil-carte"></button>'
      + '<span class="cal-barre-outils-separateur"></span><button class="cal-outil-carte"></button>'
      + '<span class="cal-barre-outils-separateur"></span><div role="group"></div></div>'
      + '<div class="cal-carte-flottante cal-toit-soleil"></div></div></div>'
    document.body.appendChild(hote)
    const vise = (el, sel) => { try { return el.matches(sel) } catch { return false } }
    // la dernière déclaration (ordre de la feuille) des règles qui visent l'élément à cette largeur
    const prop = (largeur, el, nom) => [...source.sheet.cssRules]
      .filter((r) => r.media && vaut(r.media.mediaText, largeur)).flatMap((r) => [...r.cssRules])
      .filter((r) => r.selectorText && r.style.getPropertyValue(nom) && vise(el, r.selectorText))
      .map((r) => r.style.getPropertyValue(nom)).pop() ?? ''
    return { source, hote, prop }
  }

  it('à 820 px : barre bornée à la zone (16 px de chaque bord) et défilante, Plan / 3D en tête ; Soleil au-dessus ; puce sur plusieurs lignes', () => {
    const { source, hote, prop } = monter()
    try {
      const barre = hote.querySelector('.cal-barre-outils-carte')
      expect(prop(820, barre, 'transform')).toBe('none')
      expect(prop(820, barre, 'left')).toBe('16px')
      expect(prop(820, barre, 'right')).toBe('16px')
      expect(prop(820, barre, 'max-width')).toBe('calc(100% - 32px)')
      expect(prop(820, barre, 'overflow-x')).toBe('auto')
      expect(prop(820, barre.querySelector('[role="group"]'), 'order')).toBe('-3') // P101-03 : Plan / 3D, son filet (-2), Annuler / Rétablir (-1), le reste (0)
      expect(prop(820, barre.querySelector('button'), 'flex-shrink')).toBe('0')
      const soleil = hote.querySelector('.cal-toit-soleil')
      expect(prop(820, soleil, 'left')).toBe('16px')
      expect(['calc(96px)', 'calc(28px + 56px + 12px)']).toContain(prop(820, soleil, 'bottom')) // jsdom réduit le calc
      const resume = hote.querySelector('.cal-sur-carte-resume')
      // avec la bulle (qui prend la zone), la puce se tait comme au téléphone — jamais poussée à 328 px sous le panneau
      expect(prop(820, resume, 'display')).toBe('none')
      hote.querySelector('.cal-toit-bulle').remove()
      expect(prop(820, resume, 'display')).toBe('')
      expect(prop(820, resume, 'left')).toBe('16px')
      expect(prop(820, resume, 'right')).toBe('16px')
      expect(prop(820, resume, 'white-space')).toBe('normal')
      expect(prop(820, resume, 'height')).toBe('auto')
    } finally { source.remove(); hote.remove() }
  })

  it('1 180 et 1 440 px : aucune de ces règles ne s’applique (la maquette y reste telle quelle)', () => {
    const { source, hote, prop } = monter()
    try {
      for (const largeur of [1180, 1440]) {
        const barre = hote.querySelector('.cal-barre-outils-carte')
        expect(prop(largeur, barre, 'left')).toBe('')
        expect(prop(largeur, barre, 'overflow-x')).toBe('')
        expect(prop(largeur, barre.querySelector('[role="group"]'), 'order')).toBe('')
        expect(prop(largeur, hote.querySelector('.cal-toit-soleil'), 'left')).toBe('')
        expect(prop(largeur, hote.querySelector('.cal-sur-carte-resume'), 'white-space')).toBe('')
        expect(prop(largeur, hote.querySelector('.cal-sur-carte-resume'), 'display')).toBe('')
      }
    } finally { source.remove(); hote.remove() }
  })
})

/* R46-1 (rejeu 11, 390 × 664 / 844, tracé du toit) — la pastille de consigne (bande du haut) recouvrait la carte de résumé
   (11 396 px²) et la consigne noire « 2 · Touchez la carte… » cachait la cote du haut. Règles de la vraie feuille, appliquées
   par sélecteur au DOM du tracé (un coin posé : « Annuler le dernier point » visible). */
describe('R46-1 — pendant le tracé au téléphone, ni carte de résumé ni consigne noire sous la pastille', () => {
  it('R46-1 — à 390 px, un coin posé : résumé et consigne noire masqués ; contour fermé : ils reviennent ; 1 440 px : rien', () => {
    const source = document.createElement('style')
    source.textContent = readFileSync(resolve(process.cwd(), 'src/styles/calepinage/56-coque-responsive.css'), 'utf8')
    document.head.appendChild(source)
    const hote = document.createElement('div')
    hote.innerHTML = '<div class="rp9-host cal-coque" data-etape="toit" data-expert="0" data-avance="0" data-cadre="carte">'
      + '<div class="cal-coque-scene"><div class="rp9-map-wrap"><div><button id="rp9-finish" disabled></button>'
      + '<button id="rp9-undo-point"></button></div><div id="rp9-etat-vide"></div></div></div>'
      + '<div class="cal-coque-sur-carte"><div class="cal-carte-flottante cal-sur-carte-resume"></div></div></div>'
    document.body.appendChild(hote)
    const etroit = (m, l) => { const max = /max-width:\s*(\d+)px/.exec(m); return Boolean(max) && l <= Number(max[1]) }
    const vise = (el, sel) => { try { return el.matches(sel) } catch { return false } }
    const display = (l, el) => [...source.sheet.cssRules].filter((r) => r.media && etroit(r.media.mediaText, l))
      .flatMap((r) => [...r.cssRules]).filter((r) => r.selectorText && r.style.getPropertyValue('display') && vise(el, r.selectorText))
      .map((r) => r.style.getPropertyValue('display')).pop() ?? ''
    try {
      const resume = hote.querySelector('.cal-sur-carte-resume')
      const consigne = hote.querySelector('#rp9-etat-vide')
      expect(display(390, resume)).toBe('none')
      expect(display(390, consigne)).toBe('none')
      expect(display(1440, resume)).toBe('')
      hote.querySelector('#rp9-undo-point').hidden = true // contour fermé : plus de geste de tracé
      expect(display(390, resume)).toBe('')
      expect(display(390, consigne)).toBe('')
    } finally { source.remove(); hote.remove() }
  })
})

/* T4-X8-008 / T4-X8-006 / R5D-N4 — Expert au téléphone : le tiroir se réduit comme en guidé, le centre défile dans ses limites
   (les puces du tracé ne passent plus sur la barre des étapes), la barre des étapes est au-dessus. Règles lues dans la feuille
   et appliquées aux éléments par `matches` (jsdom ne lit pas les requêtes de média). */
describe('T4-X8-008 — Expert au téléphone : tiroir réductible, rien ne déborde sur la barre des étapes', () => {
  it('le tiroir Expert réduit mesure --cal-tiroir (96 px), centre défilant, rail au-dessus', () => {
    const source = document.createElement('style')
    source.textContent = readFileSync(resolve(process.cwd(), 'src/styles/calepinage/56-coque-responsive.css'), 'utf8')
    document.head.appendChild(source)
    const tel = [...source.sheet.cssRules].filter((r) => r.media && r.media.mediaText === '(max-width: 639px)')
      .flatMap((r) => [...r.cssRules])
    const hote = document.createElement('div')
    hote.innerHTML = '<div class="cal-coque" data-expert="1"><div class="cal-coque-corps"><div class="cal-coque-centre">'
      + '<div class="cal-coque-scene"><div class="rp9-map-wrap" data-plein-ecran="1"></div></div></div><nav class="cal-rail"></nav>'
      + '<aside class="cal-panneau-etape" data-tiroir="1" data-deplie="0"><div class="cal-panneau-etape-corps"></div></aside></div></div>'
    document.body.appendChild(hote)
    try {
      const prop = (el, nom) => tel.filter((r) => r.selectorText && r.style.getPropertyValue(nom) && el.matches(r.selectorText))
        .map((r) => r.style.getPropertyValue(nom))
      expect(prop(hote.querySelector('.cal-coque'), '--cal-tiroir').pop()).toBe('96px')
      expect(prop(hote.querySelector('.cal-panneau-etape'), 'height')).toContain('var(--cal-tiroir)')
      expect(prop(hote.querySelector('.cal-panneau-etape-corps'), 'display')).toContain('none')
      expect(prop(hote.querySelector('.cal-coque-centre'), 'overflow-y')).toContain('auto')
      expect(prop(hote.querySelector('.cal-rail'), 'z-index').pop()).toBe('calc(var(--z-base) + 40)')
      // Le plein écran de repli de la carte passe au-dessus du rail (+40) et sous la feuille « Avancé » (+45).
      expect(prop(hote.querySelector('.rp9-map-wrap'), 'z-index').pop()).toBe('calc(var(--z-base) + 42)')
      // Déplié : le tiroir n'est plus réduit (la hauteur pleine du bloc téléphone s'applique seule).
      hote.querySelector('.cal-panneau-etape').setAttribute('data-deplie', '1')
      expect(prop(hote.querySelector('.cal-panneau-etape-corps'), 'display')).not.toContain('none')
    } finally { source.remove(); hote.remove() }
  })
})

/* T4-X8-011 — le tiroir du bas se déplie au toucher ET au balayage (la poignée de 96 × 20 px était la seule prise, sans geste). */
describe('T4-X8-011 — geste du tiroir', () => {
  it('décision : balayage haut ≥ 40 px ouvre, bas ≥ 40 px referme, toucher < 10 px bascule, entre les deux rien', async () => {
    const { decisionGesteTiroir } = await import('../gesteTiroir')
    expect(decisionGesteTiroir({ dy: -60, deplie: false })).toBe('ouvrir')
    expect(decisionGesteTiroir({ dy: -60, deplie: true })).toBeNull()
    expect(decisionGesteTiroir({ dy: 60, deplie: true })).toBe('fermer')
    expect(decisionGesteTiroir({ dy: 60, deplie: false })).toBeNull()
    expect(decisionGesteTiroir({ dy: 3, deplie: false })).toBe('basculer')
    expect(decisionGesteTiroir({ dy: -25, deplie: false })).toBeNull()
    expect(decisionGesteTiroir({ dy: Number.NaN, deplie: false })).toBeNull()
  })

  it('le composant : toucher de la poignée ou du titre bascule, balayage haut ouvre (sans double bascule), le bureau n’a aucun geste', async () => {
    const { default: PanneauEtape } = await import('../PanneauEtape')
    const onDeplier = vi.fn()
    const monter = (props) => render(<PanneauEtape titre="Les panneaux" refCorps={() => {}} refPied={() => {}} {...props} />)
    const { unmount } = monter({ tiroir: true, deplie: false, onDeplier })
    const poignee = screen.getByRole('button', { name: 'Agrandir ou réduire le panneau du bas' })
    // toucher sur la poignée : son clic
    fireEvent.click(poignee)
    expect(onDeplier).toHaveBeenLastCalledWith(true)
    // balayage vers le haut sur la poignée : ouvre UNE fois, le clic qui suit est avalé
    onDeplier.mockClear()
    fireEvent.pointerDown(poignee, { clientY: 700, pointerId: 1 })
    fireEvent.pointerUp(poignee, { clientY: 640, pointerId: 1 })
    fireEvent.click(poignee, { detail: 1 }) // un vrai click de pointeur (detail >= 1)
    expect(onDeplier.mock.calls).toEqual([[true]])
    // toucher et balayage sur la rangée du titre
    onDeplier.mockClear()
    const tete = screen.getByTestId('cal-panneau-etape-titre').parentElement
    fireEvent.pointerDown(tete, { clientY: 700, pointerId: 2 })
    fireEvent.pointerUp(tete, { clientY: 698, pointerId: 2 })
    expect(onDeplier.mock.calls).toEqual([[true]])
    onDeplier.mockClear()
    fireEvent.pointerDown(tete, { clientY: 700, pointerId: 3 })
    fireEvent.pointerUp(tete, { clientY: 650, pointerId: 3 })
    expect(onDeplier.mock.calls).toEqual([[true]])
    // un balayage sur le titre, puis l'activation AU CLAVIER de la poignée (click sans pointerdown, detail 0) : elle bascule
    onDeplier.mockClear()
    fireEvent.pointerDown(tete, { clientY: 700, pointerId: 5 })
    fireEvent.pointerUp(tete, { clientY: 650, pointerId: 5 })
    expect(onDeplier.mock.calls).toEqual([[true]])
    onDeplier.mockClear()
    fireEvent.click(poignee, { detail: 0 })
    expect(onDeplier.mock.calls).toEqual([[true]])
    // un balayage tactile sur la poignée SANS click derrière, puis le drapeau retombe : le click suivant (même avec detail 1) bascule
    onDeplier.mockClear()
    vi.useFakeTimers()
    try {
      fireEvent.pointerDown(poignee, { clientY: 700, pointerId: 6 })
      fireEvent.pointerUp(poignee, { clientY: 640, pointerId: 6 })
      expect(onDeplier.mock.calls).toEqual([[true]])
      vi.advanceTimersByTime(400)
      onDeplier.mockClear()
      fireEvent.click(poignee, { detail: 1 })
      expect(onDeplier.mock.calls).toEqual([[true]])
    } finally { vi.useRealTimers() }
    unmount()
    // hors tiroir (bureau, tablette) : ni poignée ni geste
    onDeplier.mockClear()
    monter({ tiroir: false, onDeplier })
    const tete2 = screen.getByTestId('cal-panneau-etape-titre').parentElement
    fireEvent.pointerDown(tete2, { clientY: 700, pointerId: 4 })
    fireEvent.pointerUp(tete2, { clientY: 700, pointerId: 4 })
    expect(onDeplier).not.toHaveBeenCalled()
  })
})

describe('T4-X5-017 — plein écran de la carte (useAtelierVues)', () => {
  // T4-X5-017 (rejeu X9) — le toit restait dans la moitié gauche : la coque re-cadrait dans la zone libre (pièces comptées)
  // après la bascule. Le recadrage passe par LE cadrage de la coque, à l'entrée ET à la sortie, au rendu du nouvel état.
  it('entrer puis sortir du plein écran recadre le toit chaque fois, par le cadrage de la coque ; rien au montage', async () => {
    const { useAtelierVues } = await import('../../useAtelierVues')
    const { ZOOM_MAX_CADRAGE_ATELIER } = await import('../../useAtelierBoot')
    const cadrerToit = vi.fn(() => true)
    const { result } = renderHook(() => useAtelierVues({ builderApi: { current: { cadrerToit } }, calepinageId: 1, devisId: null }))
    // jsdom n'a pas l'API plein écran : la bascule prend le repli CSS (`enPleinEcran: true`), comme Safari iPhone.
    result.current.mapWrapRef.current = document.createElement('div')
    await new Promise((fin) => { requestAnimationFrame(fin) })
    expect(cadrerToit).not.toHaveBeenCalled()
    await act(async () => { result.current.basculerPleinEcran3d() })
    await waitFor(() => expect(result.current.pleinEcran3d).toBe(true))
    await waitFor(() => expect(cadrerToit).toHaveBeenCalledWith({ zoomMax: ZOOM_MAX_CADRAGE_ATELIER, basPx: 0 }))
    await act(async () => { result.current.basculerPleinEcran3d() })
    await waitFor(() => expect(result.current.pleinEcran3d).toBe(false))
    await waitFor(() => expect(cadrerToit).toHaveBeenCalledTimes(2))
  })
})

// ACAL1982 — téléphone 390 × 664 (mesures WebKit de la pile, R97) : les chiffres (y 132-208), la pastille « Imagerie satellite
// indisponible » (y 208-251), la légende du soleil (y 356-428) et son lecteur (y 436-492) sont posés SUR la carte (y 120-600,
// tiroir réduit dès y 504) : le toit se cadre entre eux, jamais dessous. Au bureau (rail vertical), rien de nouveau n'est compté.
describe('ACAL1982 — zone libre du téléphone : pièces posées sur la carte', () => {
  const poser = (html, boites) => {
    document.body.innerHTML = html
    for (const [sel, [x, y, r, b]] of Object.entries(boites)) {
      document.querySelector(sel).getBoundingClientRect = () => ({ left: x, top: y, right: r, bottom: b, width: r - x, height: b - y, x, y })
    }
  }
  const DOM = `<div class="cal-coque"><nav data-testid="cal-rail-etapes"></nav><div id="rp9-map"></div>
    <div class="cal-coque-sur-carte"><div class="cal-pan-puce"></div><div class="cal-carte-soleil"><div class="cal-pan-legende"></div>
    <div class="cal-pan-lecteur"></div></div></div><div class="cal-coque-statut"></div>
    <aside id="rp9-studio-inspecteur" data-tiroir="1"></aside></div>`
  const PIECES = {
    '#rp9-map': [0, 120, 390, 600], '#rp9-studio-inspecteur': [0, 504, 390, 600], '.cal-pan-puce': [12, 132, 378, 208],
    '.cal-coque-statut': [12, 208, 322, 251], '.cal-pan-legende': [12, 372, 322, 428], '.cal-pan-lecteur': [12, 436, 378, 492],
  }
  afterEach(() => { document.body.innerHTML = '' })

  it('téléphone : le haut compte les chiffres et la pastille, le bas la légende et le lecteur (+ 8 px d’écart)', async () => {
    const { margesCouvertes } = await import('../cadrageZoneLibre')
    poser(DOM, { ...PIECES, '[data-testid="cal-rail-etapes"]': [0, 600, 390, 664] })
    expect(margesCouvertes(document)).toEqual({ haut: 251 - 120 + 8, bas: 600 - 372 + 8, gauche: 0, droite: 0 })
  })

  it('pastille masquée (boîte vide) : elle ne compte plus', async () => {
    const { margesCouvertes } = await import('../cadrageZoneLibre')
    poser(DOM, { ...PIECES, '.cal-coque-statut': [0, 0, 0, 0], '[data-testid="cal-rail-etapes"]': [0, 600, 390, 664] })
    expect(margesCouvertes(document).haut).toBe(208 - 120 + 8)
  })

  // Mesuré en Chromium à 390 × 664 avec un bandeau d'alerte (carte de 309 px de haut) : les marges dépassaient la carte, le
  // moteur recevait une zone libre négative et la carte tombait en erreur (« Invalid LngLat NaN »).
  it('carte plus basse que ses pièces : les marges sont réduites, il reste une zone libre d’au moins 64 px', async () => {
    const { margesCouvertes } = await import('../cadrageZoneLibre')
    poser(DOM, { ...PIECES, '#rp9-map': [0, 291, 390, 600], '.cal-pan-puce': [12, 303, 378, 379], '.cal-coque-statut': [12, 379, 322, 405],
      '[data-testid="cal-rail-etapes"]': [0, 600, 390, 664] })
    const m = margesCouvertes(document)
    expect(m.haut).toBeGreaterThan(0)
    expect(m.bas).toBeGreaterThan(0)
    expect(m.haut + m.bas).toBeLessThanOrEqual(309 - 64)
  })

  // ACAL1982 (rejeu E, 390 × 664, grand toit sur le calepinage 348, en-tête de 207 px : carte de 393 px) — la légende (y 368-428)
  // a son milieu (398) juste au-dessus de celui de la carte (403) : comptée en HAUT, la marge du haut montait à 229 px (jusque sous
  // la légende) et la réduction proportionnelle posait la bande libre de 64 px en y 394-459, ENTIÈRE sous la légende et le lecteur :
  // le toit (y 412-440) et la cote de l'obstacle y étaient cachés. L'espace vraiment libre est le trou entre la pastille (y 344)
  // et la légende (y 368) ; la bande restante se centre dessus.
  const CARTE_COURTE = {
    '#rp9-map': [0, 207, 390, 600], '#rp9-studio-inspecteur': [0, 504, 390, 600], '.cal-pan-puce': [12, 219, 378, 295],
    '.cal-coque-statut': [12, 295, 322, 344], '.cal-pan-legende': [12, 368, 322, 428], '.cal-pan-lecteur': [12, 436, 378, 492],
    '[data-testid="cal-rail-etapes"]': [0, 600, 390, 664],
  }
  it('téléphone court : la zone libre ne se réduit pas à une bande couverte (elle se centre sur le trou entre les pièces)', async () => {
    const { margesCouvertes } = await import('../cadrageZoneLibre')
    poser(DOM, CARTE_COURTE)
    const m = margesCouvertes(document)
    expect(m.haut + m.bas).toBe(393 - 64)
    const [bandeHaut, bandeBas] = [207 + m.haut, 600 - m.bas]
    expect(Math.abs((bandeHaut + bandeBas) / 2 - (344 + 368) / 2)).toBeLessThanOrEqual(1)
    expect(bandeHaut).toBeLessThanOrEqual(344)
    expect(bandeBas).toBeGreaterThanOrEqual(368)
  })

  it('la légende du soleil est posée en bas (comme son lecteur) même quand son milieu passe dans la moitié haute d’une carte courte', async () => {
    const { margesCouvertes } = await import('../cadrageZoneLibre')
    poser(DOM, { ...CARTE_COURTE, '#rp9-map': [0, 0, 390, 1000], '.cal-pan-puce': [0, 0, 0, 0], '.cal-coque-statut': [0, 0, 0, 0],
      '.cal-pan-legende': [12, 420, 322, 480], '.cal-pan-lecteur': [12, 490, 378, 546], '#rp9-studio-inspecteur': [0, 900, 390, 1000] })
    expect(margesCouvertes(document)).toMatchObject({ haut: 0, bas: 1000 - 420 + 8 })
  })

  // ACAL1824 (garde K-COUCHE-FIXE) — au bureau aussi la puce, la pastille et les pièces du soleil couvrent la carte : le toit
  // cadré passait dessous (1 440 × 900 : sommets en y 188 sous la puce, y 784 sous la pastille). Elles comptent comme au téléphone.
  it('ACAL1824 — bureau (rail vertical) : les pièces posées sur la carte comptent dans les marges, comme au téléphone', async () => {
    const { margesCouvertes } = await import('../cadrageZoneLibre')
    poser(DOM, { ...PIECES, '[data-testid="cal-rail-etapes"]': [0, 120, 72, 600] })
    expect(margesCouvertes(document)).toEqual({ haut: 251 - 120 + 8, bas: 600 - 372 + 8, gauche: 72, droite: 0 })
  })

  it('ACAL1824 — la pastille de l’étape Électrique (`.cel-pastille`) compte dans la marge du haut, comme la puce de Panneaux', async () => {
    const { margesCouvertes } = await import('../cadrageZoneLibre')
    poser(`<div class="cal-coque"><nav data-testid="cal-rail-etapes"></nav><div id="rp9-map"></div><div class="cal-coque-sur-carte">
      <div class="cel-pastille"></div></div></div>`, {
      '#rp9-map': [0, 0, 1440, 900], '[data-testid="cal-rail-etapes"]': [16, 156, 92, 884], '.cel-pastille': [108, 156, 801, 218],
    })
    expect(margesCouvertes(document).haut).toBe(218 + 8)
  })

  // R41-16 — 1 180 × 820, étape Toit (capture du rejeu) : la bulle « Contour tracé » (y 92-184) et la bande « Surface du toit »
  // (x 100-449, y 197-264) empilées en haut à gauche couvraient la cote « 12,4 m » (y ≈ 241) du toit cadré sous le seul bandeau.
  it('R41-16 — bureau (rail vertical) : la bulle et la bande « Surface du toit » posées en haut comptent dans la marge du haut', async () => {
    const { margesCouvertes } = await import('../cadrageZoneLibre')
    poser(`<div class="cal-coque"><nav data-testid="cal-rail-etapes"></nav><div id="rp9-map"></div><div class="cal-coque-sur-carte">
      <div class="cal-toit-bulle"></div><div class="cal-sur-carte-resume"></div></div></div>`, {
      '#rp9-map': [0, 0, 1180, 820], '[data-testid="cal-rail-etapes"]': [0, 0, 92, 820],
      '.cal-toit-bulle': [92, 92, 388, 184], '.cal-sur-carte-resume': [100, 197, 449, 264],
    })
    expect(margesCouvertes(document)).toMatchObject({ haut: 264 + 8, gauche: 92 })
  })

  // R42-16 / ACAL1824 (rejeu P14, 390 × 664, carte raccourcie par un bandeau d'alerte) — la pastille, empilée sur la barre d'outils
  // (bas 420 = haut de la barre 428 − 8), a son milieu (y 400) dans la moitié HAUTE de la carte (milieu 450) : elle compte en bas.
  const TOIT_TEL = `<div class="cal-coque" data-etape="toit" data-expert="0" data-cadre="carte"><nav data-testid="cal-rail-etapes"></nav>
    <div id="rp9-map"></div><div class="cal-coque-sur-carte"><div data-testid="cal-barre-outils-carte"></div></div>
    <div class="cal-coque-statut"><p id="rp9-status">Imagerie satellite indisponible</p></div>
    <aside id="rp9-studio-inspecteur" data-tiroir="1"></aside></div>`
  const TOIT_BOITES = {
    '#rp9-map': [0, 300, 390, 600], '#rp9-studio-inspecteur': [0, 504, 390, 600],
    '[data-testid="cal-barre-outils-carte"]': [12, 428, 378, 484], '.cal-coque-statut': [13, 379, 321, 420],
  }
  it('ACAL1824 — téléphone, étape Toit : marge basse = tiroir + barre + pastille + écarts, rien en haut', async () => {
    const { margesCouvertes } = await import('../cadrageZoneLibre')
    poser(TOIT_TEL, { ...TOIT_BOITES, '[data-testid="cal-rail-etapes"]': [0, 600, 390, 664] })
    expect(margesCouvertes(document)).toEqual({ haut: 0, bas: 600 - 379 + 8, gauche: 0, droite: 0 })
  })

  // ACAL2114 — au téléphone la pastille a sa bande réservée AU-DESSUS de la carte (56-coque-responsive.css) : elle ne la couvre
  // plus, le toit se cadre au-dessus de la barre seule (comptée en bas comme sur la carte, elle prenait toute la carte).
  it('ACAL2114 — téléphone, étape Toit : la pastille dans sa bande au-dessus de la carte ne compte dans aucune marge', async () => {
    const { margesCouvertes } = await import('../cadrageZoneLibre')
    poser(TOIT_TEL, { ...TOIT_BOITES, '.cal-coque-statut': [0, 256, 390, 300], '[data-testid="cal-rail-etapes"]': [0, 600, 390, 664] })
    expect(margesCouvertes(document)).toEqual({ haut: 0, bas: 600 - 428, gauche: 0, droite: 0 })
  })

  it('ACAL1824 — bureau / tablette (rail vertical) : la pastille garde la règle du milieu (1 440 et 1 180 inchangés)', async () => {
    const { margesCouvertes } = await import('../cadrageZoneLibre')
    poser(TOIT_TEL, { ...TOIT_BOITES, '[data-testid="cal-rail-etapes"]': [0, 300, 72, 600] })
    expect(margesCouvertes(document).haut).toBeGreaterThan(0)
  })

  it('R42-16 — l’état qui empile la pastille sur la barre : Toit, Guidé, carte ; ni Panneaux, ni Expert, ni présentation', () => {
    const ETAT = ".cal-coque.cal-coque.cal-coque[data-etape='toit'][data-expert='0'][data-cadre='carte']:not([data-presentation='1']) .cal-coque-statut"
    document.body.innerHTML = TOIT_TEL
    const coque = document.querySelector('.cal-coque')
    expect(document.querySelector(ETAT)).toBe(document.querySelector('.cal-coque-statut'))
    for (const [attr, val] of [['data-etape', 'panneaux'], ['data-expert', '1'], ['data-presentation', '1']]) {
      const avant = coque.getAttribute(attr)
      coque.setAttribute(attr, val)
      expect(document.querySelector(ETAT), `${attr}=${val}`).toBeNull()
      if (avant === null) coque.removeAttribute(attr); else coque.setAttribute(attr, avant)
    }
  })
})

/* Lot 26 — défauts d'écran lus dans la VRAIE feuille 51-etape-toit.css (corps de règle par sélecteur exact). */
describe('Lot 26 — feuille 51-etape-toit.css : bande de résumé, total des zones, carte obstacle', () => {
  const feuille = () => readFileSync(resolve(process.cwd(), 'src/styles/calepinage/51-etape-toit.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const corps = (selecteur) => {
    const re = new RegExp(`(?:^|\\})\\s*${selecteur.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`, 'm')
    return (feuille().match(re) || [])[1] || ''
  }

  it('ACAL1904 — la bande de résumé a une largeur maximale (pile de zoom et panneau libres) et passe à la ligne', () => {
    const r = corps('.cal-coque .cal-sur-carte-resume')
    expect(r).not.toMatch(/white-space:\s*nowrap/)
    expect(r).toMatch(/flex-wrap:\s*wrap/)
    // centrée : 72 px de réserve de chaque côté (44 px de pile + 16 de marge + 12 d'écart) = 144 px de moins que la carte
    expect(r).toMatch(/max-width:\s*calc\(100%\s*-\s*(\d+)px\)/)
    expect(parseInt(/max-width:\s*calc\(100%\s*-\s*(\d+)px\)/.exec(r)[1], 10)).toBeGreaterThanOrEqual(144)
  })

  /* ACAL1904 (suite au rejeu, 1 440 × 900) — au bureau la bande est posée par 56-coque-responsive.css (à 16 px du rail) :
     sa hauteur fixe de 62 px laissait déborder un long message, la carte d'adresse (site sans toit) la couvrait, et à côté
     de la bulle « Contour tracé » elle passait sous la pile de zoom. Règles lues dans les blocs @media de la vraie feuille. */
  const bloc = (media) => {
    const src = readFileSync(resolve(process.cwd(), 'src/styles/calepinage/56-coque-responsive.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const debut = src.indexOf(`${media} {`)
    if (debut < 0) return ''
    let prof = 0
    for (let i = src.indexOf('{', debut); i < src.length; i += 1) {
      if (src[i] === '{') prof += 1
      if (src[i] === '}' && --prof === 0) return src.slice(debut, i)
    }
    return ''
  }
  const regle = (texte, selecteur) => {
    const re = new RegExp(`(?:\\{|\\})\\s*${selecteur.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`)
    return (texte.match(re) || [])[1] || ''
  }
  const reserve = (r) => /max-width:\s*calc\(100%\s*-\s*(\d+)px\s*-\s*(\d+)px\)/.exec(r)?.slice(1).map(Number) ?? []

  it('ACAL1904 (rejeu) — au bureau, la bande grandit avec son message et s’arrête avant la pile de zoom', () => {
    const bureau = bloc('@media (min-width: 640px)')
    const r = regle(bureau, '.cal-coque .cal-coque-sur-carte .cal-sur-carte-resume')
    expect(r).toMatch(/height:\s*auto/)
    expect(r).toMatch(/min-height:\s*62px/)
    // pile : 16 px de débord du calque + 16 de marge + 46 de pile + 12 d'écart = 90 px à droite ; 16 px à gauche (rail)
    const [gauche, droite] = reserve(r)
    expect(gauche).toBe(16)
    expect(droite).toBeGreaterThanOrEqual(90)
    const aCote = regle(bureau, '.cal-coque .cal-coque-sur-carte:has(.cal-toit-bulle) .cal-sur-carte-resume')
    expect(reserve(aCote)).toEqual([328, droite]) // posée à 16 + 296 + 16 px, après la bulle
  })

  it('ACAL1904 (rejeu) — site sans toit : la bande garde sa place (16 px), la carte d’adresse et la bulle « 2 · … » se retirent le temps de la bande', () => {
    const bureau = bloc('@media (min-width: 640px)')
    // la place de la maquette (ACAL1804) n'est pas déplacée pour le site sans toit
    expect(bureau).not.toMatch(/data-sans-toit='1'\][^{}]*\.cal-sur-carte-resume\s*\{[^}]*\btop:/)
    expect(regle(bureau, ".cal-coque[data-avance='0'][data-sans-toit='1'] .cal-coque-scene:has(.cal-sur-carte-resume) #rp9-search"))
      .toMatch(/display:\s*none/)
    expect(regle(bureau, ".rp9-host.cal-coque[data-avance='0'][data-sans-toit='1']:has(.cal-sur-carte-resume) #rp9-etat-vide"))
      .toMatch(/display:\s*none\s*!important/)
    // tablette : la bande s'arrête avant la pile (descendue de 74 px)
    const tab = bloc('@media (min-width: 640px) and (max-width: 1023px)')
    expect(regle(tab, ".cal-coque[data-avance='0'][data-sans-toit='1'] .cal-coque-scene:has(#rp9-search) .cal-sur-carte-resume"))
      .toMatch(/right:\s*90px/)
  })

  it('ACAL1904 (rejeu) — 1 024 à 1 279 px : la bande passe sous la bulle « Contour tracé » au lieu d’être écrasée à côté', () => {
    const etroit = bloc('@media (min-width: 1024px) and (max-width: 1279px)')
    expect(regle(etroit, ".cal-coque[data-avance='0'] .cal-coque-sur-carte:not([hidden]):has(.cal-toit-bulle)"))
      .toMatch(/flex-direction:\s*column/)
    expect(regle(etroit, ".cal-coque[data-avance='0'] .cal-coque-sur-carte:has(.cal-toit-bulle) :is(.cal-toit-bulle, .cal-sur-carte-resume)"))
      .toMatch(/position:\s*static/)
    expect(regle(etroit, ".cal-coque[data-avance='0'] .cal-coque-sur-carte:has(.cal-toit-bulle) .cal-sur-carte-resume"))
      .toMatch(/order:\s*1;.*max-width:\s*calc\(100% - 74px\)/)
  })

  it('ACAL1519 — deux colonnes du total des zones tiennent dans les 254 px d’une colonne de 272 px', () => {
    const r = corps('.cal-coque #rp9-areas-window dl')
    const min = parseFloat(/minmax\(\s*([\d.]+)rem/.exec(r)[1]) * 16
    expect(2 * min + 24).toBeLessThanOrEqual(254) // 24 px : l'écart de colonnes `gap-x-6` d'InspecteurBuilder
  })

  it('ACAL1441 — la parenthèse de dégagement est une note à part, sur sa ligne sous la mesure', () => {
    expect(corps('.cal-coque #rp9-obs-edit #rp9-obs-dims .rp9-obs-dims-note')).toMatch(/display:\s*block/)
  })
})

/* R42-15 / R42-8 (ACAL2105) — téléphone, tracé en cours : la bande « Terminer le tracé » / « Annuler le dernier point » est
   posée AU-DESSUS du tiroir réduit par une règle qui ne vaut QUE dans un état précis du DOM : coque guidée, carte hors plein
   écran, la bande enfant direct de l'enveloppe de la carte et parent direct des deux boutons, un des deux montré par le
   constructeur. jsdom ne mesure pas la mise en page : on vérifie que le VRAI bandeau de `BuilderCarte` entre dans cet état
   pendant le tracé et en sort hors tracé (un bandeau déplacé, emballé ou renommé laisserait les boutons sous le tiroir). */
describe('R42-15 — la bande du tracé entre dans l’état qui la pose au-dessus du tiroir', () => {
  const ETAT_TRACE = ".cal-coque[data-expert='0'] .rp9-map-wrap:not([data-plein-ecran='1'])"
    + ' > div:has(> :is(#rp9-finish:not(:disabled), #rp9-undo-point:not([hidden])))'
  it('hors tracé la bande est hors de l’état ; un coin posé (Annuler montré) ou Terminer actif l’y fait entrer', async () => {
    const { default: BuilderCarte } = await import('../../BuilderCarte')
    const { container } = render(
      <div className="cal-coque" data-expert="0">
        <ContexteCoque.Provider value={{}}>
          <BuilderCarte chipClass="" inputClass="" mapWrapRef={{ current: null }} basculerPleinEcran3d={() => {}}
            pleinEcran3d={false} contourClientBrut={null} toitClientVisible={false} photoToit={null} photoToitVisible={false} />
        </ContexteCoque.Provider>
      </div>)
    const finish = container.querySelector('#rp9-finish')
    const annuler = container.querySelector('#rp9-undo-point')
    const bande = finish.parentElement
    expect(bande).toBe(annuler.parentElement)
    expect(bande.parentElement).toBe(screen.getByTestId('rp9-map-wrap'))
    expect(container.querySelector(ETAT_TRACE)).toBeNull()
    annuler.hidden = false
    expect(container.querySelector(ETAT_TRACE)).toBe(bande)
    finish.disabled = false
    annuler.hidden = true
    expect(container.querySelector(ETAT_TRACE)).toBe(bande)
    finish.disabled = true
    expect(container.querySelector(ETAT_TRACE)).toBeNull()
  })
})

/* ACAL1441 — les cibles de la carte « Obstacle sélectionné » : les feuilles RÉELLES (49 à 51) appliquées à la structure que le moteur
   monte (obstaclesUi.ts), mesurées par getComputedStyle (44 px de cible, 14 px pour la mesure : 0,875 rem). */
describe('ACAL1441 — cibles de 44 px de la carte « Obstacle sélectionné »', () => {
  let style
  beforeEach(() => {
    style = document.createElement('style')
    style.textContent = ['49-jetons-v2.css', '50-coque-atelier.css', '51-etape-toit.css']
      .map((f) => readFileSync(resolve(process.cwd(), `src/styles/calepinage/${f}`), 'utf8')).join('\n')
    document.head.appendChild(style)
    document.body.innerHTML = '<div class="rp9-host cal-coque"><div id="rp9-obs-edit"><div>'
      + '<button id="rp9-obs-minus">−</button><span id="rp9-obs-dims">0,6 × 0,6 m</span><button id="rp9-obs-plus">+</button></div>'
      + '<button id="rp9-obs-delete">Supprimer</button></div></div>'
  })
  afterEach(() => { style.remove(); document.body.innerHTML = '' })

  it('« − » et « + » mesurent 44 × 44 px, « Supprimer » au moins 44 px de haut, la mesure se lit en 0,875 rem (14 px)', () => {
    const cs = (id) => getComputedStyle(document.getElementById(id))
    for (const id of ['rp9-obs-minus', 'rp9-obs-plus']) {
      expect([cs(id).width, cs(id).height]).toEqual(['44px', '44px'])
    }
    expect(cs('rp9-obs-delete').minHeight).toBe('44px')
    expect(cs('rp9-obs-dims').fontSize).toBe('0.875rem')
  })
})
