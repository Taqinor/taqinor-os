/* CALX39 — l'écran de calage, branché sur la porte d'import de plan.

   Tout ce qui est affirmé ici vient de l'échantillon COMMITTÉ
   `apps/calepinage/contract_samples/calepinage_import_plan.json` (PACT10/13) —
   le test backend `test_calx39_import_plan.py` affirme le MÊME fichier, en
   appelant la porte sur un vrai DXF : les deux moitiés ne peuvent pas diverger.

   Ce qui est prouvé :
   1. sans plan rattaché, l'écran offre le DÉPÔT (avant CALX39, il disait
      seulement qu'il n'avait rien à caler) et l'analyse passe le fichier au
      serveur ;
   2. les calques SERVIS sont proposés, et le motif d'échelle du serveur est
      affiché — aucune échelle n'est estimée à l'écran ;
   3. le contour du calque choisi devient celui qu'on cale ;
   4. un refus atterrit SOUS le champ fautif, avec le bandeau qui le NOMME
      (`fichier` ou `calque`), et le motif vient du serveur ;
   5. l'import n'enregistre RIEN : `enregistrerLayoutCalepinage` n'est pas
      appelé. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'

vi.mock('../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      layout: vi.fn(),
      enregistrerLayoutCalepinage: vi.fn(),
      importerPlan: vi.fn(),
    },
  },
}))

import calepinageApi from '../../api/calepinageApi'
import PlanImporteCalage from './PlanImporteCalage'

const contrat = (variante) => exempleContrat(
  'calepinage', 'calepinage_import_plan', variante,
)

const reponse = (variante) => reponseContrat(
  'calepinage', 'calepinage_import_plan', variante,
)

const PLAN = () => new File(['0\nSECTION\n'], 'plan-toiture.dxf',
  { type: 'application/dxf' })

const rendre = () => render(
  <MemoryRouter><PlanImporteCalage calepinageId={7} /></MemoryRouter>,
)

const deposer = async (utilisateur) => {
  await utilisateur.upload(screen.getByTestId('cal-calage-fichier'), PLAN())
  await utilisateur.click(screen.getByTestId('cal-calage-analyser'))
}

beforeEach(() => {
  vi.clearAllMocks()
  calepinageApi.calepinages.layout.mockResolvedValue({ data: { roof_layout: null } })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('PlanImporteCalage (CALX39) — le dépôt d’un plan', () => {
  it('offre le dépôt même sans plan rattaché, et envoie le fichier au serveur', async () => {
    const utilisateur = userEvent.setup()
    calepinageApi.calepinages.importerPlan
      .mockResolvedValue(reponse('exemple_sans_calque'))
    rendre()

    await screen.findByTestId('cal-calage-sans-plan')
    expect(screen.getByTestId('cal-calage-import')).toBeInTheDocument()

    await deposer(utilisateur)

    await waitFor(() => expect(calepinageApi.calepinages.importerPlan)
      .toHaveBeenCalledTimes(1))
    const [id, corps] = calepinageApi.calepinages.importerPlan.mock.calls[0]
    expect(id).toBe(7)
    expect(corps).toBeInstanceOf(FormData)
    expect(corps.get('fichier')).toBeTruthy()
    // Première analyse : aucun calque n'est choisi à la place de l'utilisateur.
    expect(corps.get('calque')).toBeNull()
  })

  it('propose les calques SERVIS et affiche le motif d’échelle du serveur', async () => {
    const utilisateur = userEvent.setup()
    calepinageApi.calepinages.importerPlan
      .mockResolvedValue(reponse('exemple_sans_calque'))
    rendre()
    await screen.findByTestId('cal-calage-sans-plan')
    await deposer(utilisateur)

    const servi = contrat('exemple_sans_calque')
    await screen.findByTestId('cal-calage-analyse')
    const selecteur = screen.getByTestId('cal-calage-calque')
    servi.calques.forEach((calque) => {
      expect(selecteur).toHaveTextContent(calque.nom)
    })
    expect(screen.getByTestId('cal-calage-motif-echelle'))
      .toHaveTextContent(servi.motif_echelle)
    expect(screen.getByTestId('cal-calage-unite')).toHaveTextContent(servi.unite)
    // Aucune échelle n'est servie : elle ne peut donc pas être affichée.
    expect(servi.echelle).toBeNull()
  })

  it('cale le contour du calque choisi, et n’enregistre rien au passage', async () => {
    const utilisateur = userEvent.setup()
    calepinageApi.calepinages.importerPlan
      .mockResolvedValueOnce(reponse('exemple_sans_calque'))
      .mockResolvedValueOnce(reponse('exemple'))
    rendre()
    await screen.findByTestId('cal-calage-sans-plan')
    await deposer(utilisateur)
    await screen.findByTestId('cal-calage-analyse')

    const avecCalque = contrat('exemple')
    await utilisateur.selectOptions(screen.getByTestId('cal-calage-calque'),
      avecCalque.calque)
    await utilisateur.click(screen.getByTestId('cal-calage-proposer'))

    await waitFor(() => expect(calepinageApi.calepinages.importerPlan)
      .toHaveBeenCalledTimes(2))
    const [, corps] = calepinageApi.calepinages.importerPlan.mock.calls[1]
    expect(corps.get('calque')).toBe(avecCalque.calque)

    // Le contour SERVI devient celui qu'on cale.
    await waitFor(() => expect(screen.getByTestId('cal-calage-sommets'))
      .toHaveTextContent(String(avecCalque.contour.length)))
    // … et rien n'a été enregistré : l'écriture reste le geste de l'utilisateur.
    expect(avecCalque.enregistre).toBe(false)
    expect(calepinageApi.calepinages.enregistrerLayoutCalepinage)
      .not.toHaveBeenCalled()
  })
})

describe('PlanImporteCalage (ACAL1443) — des champs qui se voient, un sélecteur de fichier français', () => {
  it('champs avec classe de champ ; bouton fichier français', async () => {
    const utilisateur = userEvent.setup()
    calepinageApi.calepinages.importerPlan
      .mockResolvedValueOnce(reponse('exemple_sans_calque'))
    rendre()
    await screen.findByTestId('cal-calage-sans-plan')

    // Les deux sélecteurs (plan DXF/PDF, image de fond) sont des boutons français reliés à l'`input` masqué.
    const boutons = screen.getAllByText('Choisir un fichier')
    expect(boutons).toHaveLength(2)
    expect(boutons[0]).toHaveAttribute('for', 'cal-calage-fichier')
    expect(screen.getAllByText('Aucun fichier choisi')).toHaveLength(2)
    expect(screen.queryByText('Choose File')).toBeNull()

    await deposer(utilisateur)
    expect(await screen.findByText('plan-toiture.dxf')).toBeInTheDocument()
    await screen.findByTestId('cal-calage-analyse')
    // Le champ « Calque » porte la classe de champ de l'atelier : bordure, fond de champ, 44 px — plus de fond noir.
    const classe = screen.getByTestId('cal-calage-calque').className
    expect(classe).toContain('border-border')
    expect(classe).toContain('bg-muted')
    expect(classe).toContain('min-h-11')
    expect(classe).not.toContain('bg-black')
  })

  // Défaut du 06/12 — « Proposer ce contour » sans calque choisi ne faisait rien : l'écran dit ce qui manque, sous le champ du
  // calque, annoncé, sans rien d'autre (aucun nouvel envoi, aucun bandeau).
  it('« Proposer ce contour » sans calque dit le calque à choisir, sous son champ, sans envoyer', async () => {
    const utilisateur = userEvent.setup()
    calepinageApi.calepinages.importerPlan.mockResolvedValue(reponse('exemple_sans_calque'))
    rendre()
    await screen.findByTestId('cal-calage-sans-plan')
    await deposer(utilisateur)
    await screen.findByTestId('cal-calage-analyse')
    expect(calepinageApi.calepinages.importerPlan).toHaveBeenCalledTimes(1)

    await utilisateur.click(screen.getByTestId('cal-calage-proposer'))
    const manque = await screen.findByTestId('cal-calage-calque-manquant')
    expect(manque).toHaveTextContent('Choisissez d’abord le calque du plan qui porte le contour')
    expect(manque).toHaveAttribute('role', 'alert')
    expect(screen.getByTestId('cal-calage-champ-calque')).toContainElement(manque)
    expect(screen.getByTestId('cal-calage-calque')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByTestId('cal-calage-bandeau-import')).toBeNull()
    expect(calepinageApi.calepinages.importerPlan).toHaveBeenCalledTimes(1)

    // Le calque choisi, le message s'efface.
    await utilisateur.selectOptions(screen.getByTestId('cal-calage-calque'), contrat('exemple').calque)
    expect(screen.queryByTestId('cal-calage-calque-manquant')).toBeNull()
  })
})

describe('PlanImporteCalage (CALX39) — les refus nomment leur champ', () => {
  it('un calque inconnu : message SOUS le champ et bandeau qui le nomme', async () => {
    const utilisateur = userEvent.setup()
    const refus = contrat('refus_calque')
    calepinageApi.calepinages.importerPlan
      .mockResolvedValueOnce(reponse('exemple_sans_calque'))
      .mockRejectedValueOnce({ response: { data: refus } })
    rendre()
    await screen.findByTestId('cal-calage-sans-plan')
    await deposer(utilisateur)
    await screen.findByTestId('cal-calage-analyse')

    await utilisateur.selectOptions(screen.getByTestId('cal-calage-calque'),
      contrat('exemple').calque)
    await utilisateur.click(screen.getByTestId('cal-calage-proposer'))

    const sousLeChamp = await screen.findByTestId('cal-calage-erreur-calque')
    expect(sousLeChamp).toHaveTextContent(refus.calque)
    expect(screen.getByTestId('cal-calage-bandeau-import'))
      .toHaveTextContent('le calque d’enveloppe')
    expect(screen.getByTestId('cal-calage-bandeau-import').textContent).not.toMatch(/Le champ|«\s*calque\s*»/)
    expect(screen.getByTestId('cal-calage-calque'))
      .toHaveAttribute('aria-invalid', 'true')
  })

  it('un fichier non vectoriel : le motif du serveur, sous « fichier »', async () => {
    const utilisateur = userEvent.setup()
    const refus = contrat('refus_fichier_image')
    calepinageApi.calepinages.importerPlan
      .mockRejectedValue({ response: { data: refus } })
    rendre()
    await screen.findByTestId('cal-calage-sans-plan')
    await deposer(utilisateur)

    const sousLeChamp = await screen.findByTestId('cal-calage-erreur-fichier')
    expect(sousLeChamp).toHaveTextContent(refus.fichier)
    expect(screen.getByTestId('cal-calage-bandeau-import'))
      .toHaveTextContent('le fichier du plan')
    expect(screen.getByTestId('cal-calage-bandeau-import').textContent).not.toMatch(/Le champ|«\s*fichier\s*»/)
    expect(screen.getByTestId('cal-calage-fichier'))
      .toHaveAttribute('aria-invalid', 'true')
  })

  /* ACAL2062 (défaut 6) — « Ce fichier dépasse 5 Mo » était en rose très pâle sur blanc (text-red-300, contraste 1,9).
     Le jeton que l'élément LIT est relu dans `49-jetons-v2.css` (vraies valeurs, clair ET sombre) et son contraste
     calculé (WCAG) sur les fonds du module ; une couleur hors jeton (l'ancienne) n'a pas de valeur : rouge. */
  it('ACAL2062 — le refus « Ce fichier dépasse 5 Mo » se lit : contraste ≥ 4,5 en clair et en sombre', async () => {
    const utilisateur = userEvent.setup()
    const trop = 'Ce fichier dépasse 5 Mo : simplifiez-le (purge des calques inutiles) puis réessayez.'
    calepinageApi.calepinages.importerPlan.mockRejectedValue({ response: { status: 400, data: { fichier: [trop] } } })
    rendre()
    await screen.findByTestId('cal-calage-sans-plan')
    await deposer(utilisateur)
    const refus = await screen.findByTestId('cal-calage-erreur-fichier')
    expect(refus).toHaveTextContent(trop)

    const jeton = [...refus.classList].map((c) => /^text-\[color:var\((--cal-[\w-]+)\)\]$/.exec(c)?.[1]).find(Boolean)
    expect(jeton, `couleur hors jeton : ${refus.className}`).toBeTruthy()
    const source = readFileSync(resolve(globalThis.process.cwd(), 'src/styles/calepinage/49-jetons-v2.css'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
    const bloc = (dark) => Object.fromEntries([...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter(([, sel]) => sel.split(',').some((x) => x.trim() === (dark ? '.dark .cal-coque' : '.cal-coque')))
      .flatMap(([, , corps]) => corps.split(';').map((d) => d.split(':').map((x) => x.trim())).filter(([k, v]) => k && v)))
    const rgb = (v) => String(v).match(/\d+/g).slice(0, 3).map(Number)
    const lum = (c) => c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
    const contraste = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)
    for (const dark of [false, true]) {
      const t = bloc(dark)
      for (const fond of ['--cal-surface', '--cal-papier']) {
        const c = contraste(rgb(t[jeton]), rgb(t[fond]))
        expect(c, `${dark ? 'sombre' : 'clair'} : ${jeton} sur ${fond} = ${c.toFixed(2)}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('lot 22 — un refus sous une clé technique du serveur : le motif seul, ni la clé ni l’enveloppe `error`', async () => {
    const utilisateur = userEvent.setup()
    calepinageApi.calepinages.importerPlan
      .mockRejectedValue({ response: { data: {
        rotation_deg: ['La rotation doit être comprise entre -360 et 360.'],
        error: { code: 'validation_error', message: 'Requête invalide.', fields: {}, request_id: 'r-5' },
      } } })
    rendre()
    await screen.findByTestId('cal-calage-sans-plan')
    await deposer(utilisateur)

    const bandeau = await screen.findByTestId('cal-calage-bandeau-import')
    expect(bandeau).toHaveTextContent('La rotation doit être comprise entre -360 et 360.')
    expect(bandeau.textContent).not.toMatch(/rotation_deg|error|Le champ/)
  })

  it('cliquer « Analyser » sans fichier nomme le champ, sans appeler le serveur', async () => {
    const utilisateur = userEvent.setup()
    rendre()
    await screen.findByTestId('cal-calage-sans-plan')

    await utilisateur.click(screen.getByTestId('cal-calage-analyser'))

    expect(screen.getByTestId('cal-calage-erreur-fichier')).toBeInTheDocument()
    expect(calepinageApi.calepinages.importerPlan).not.toHaveBeenCalled()
  })
})

describe('PlanImporteCalage (ACAL213) — le choix de l’entité et le garde-fou 3 sommets', () => {
  it('liste les entités du calque avec leur aire et envoie entite', async () => {
    const utilisateur = userEvent.setup()
    calepinageApi.calepinages.importerPlan
      .mockResolvedValueOnce(reponse('exemple_sans_calque'))
      .mockResolvedValueOnce(reponse('exemple'))
    rendre()
    await screen.findByTestId('cal-calage-sans-plan')
    await deposer(utilisateur)
    await screen.findByTestId('cal-calage-analyse')

    const avecCalque = contrat('exemple')
    await utilisateur.selectOptions(screen.getByTestId('cal-calage-calque'),
      avecCalque.calque)
    const detail = contrat('exemple_sans_calque').calques
      .find((calque) => calque.nom === avecCalque.calque).entites_detail[0]
    const ligne = await screen.findByTestId(`cal-calage-entite-${detail.rang}`)
    expect(screen.getByTestId('cal-calage-entites'))
      .toHaveTextContent(`aire ${Number(detail.aire).toFixed(2)}`)
    expect(screen.getByTestId('cal-calage-entites'))
      .toHaveTextContent(`${Number(detail.emprise.largeur).toFixed(2)} × `
        + `${Number(detail.emprise.hauteur).toFixed(2)}`)

    await utilisateur.click(ligne)
    await utilisateur.click(screen.getByTestId('cal-calage-proposer'))

    await waitFor(() => expect(calepinageApi.calepinages.importerPlan)
      .toHaveBeenCalledTimes(2))
    const [, corps] = calepinageApi.calepinages.importerPlan.mock.calls[1]
    expect(corps.get('calque')).toBe(avecCalque.calque)
    expect(corps.get('entite')).toBe(String(detail.rang))
  })

  it('un refus nommé du serveur (tracé non fermé) est affiché sous Calque', async () => {
    const utilisateur = userEvent.setup()
    calepinageApi.calepinages.importerPlan
      .mockResolvedValueOnce(reponse('exemple_sans_calque'))
      .mockRejectedValueOnce({
        response: { data: { calque: 'tracé non fermé : 4 segments isolés' } },
      })
    rendre()
    await screen.findByTestId('cal-calage-sans-plan')
    await deposer(utilisateur)
    await screen.findByTestId('cal-calage-analyse')
    await utilisateur.selectOptions(screen.getByTestId('cal-calage-calque'),
      contrat('exemple').calque)
    await utilisateur.click(screen.getByTestId('cal-calage-proposer'))

    expect(await screen.findByTestId('cal-calage-erreur-calque'))
      .toHaveTextContent('tracé non fermé : 4 segments isolés')
  })

  it('ACAL70 — « Convertir en tracé de toit » n’existe plus (il écrivait des unités de plan dans outline)', async () => {
    const utilisateur = userEvent.setup()
    calepinageApi.calepinages.importerPlan
      .mockResolvedValueOnce(reponse('exemple_sans_calque'))
      .mockResolvedValueOnce(reponse('exemple'))
    rendre()
    await screen.findByTestId('cal-calage-sans-plan')
    await deposer(utilisateur)
    await screen.findByTestId('cal-calage-analyse')
    await utilisateur.selectOptions(screen.getByTestId('cal-calage-calque'),
      contrat('exemple').calque)
    await utilisateur.click(screen.getByTestId('cal-calage-proposer'))
    await screen.findByTestId('cal-calage-plan')

    expect(screen.queryByTestId('cal-calage-convertir')).toBeNull()
    expect(screen.queryByTestId('cal-calage-aimantation')).toBeNull()
    expect(screen.queryByTestId('cal-calage-enregistrer')).toBeNull()
    expect(screen.getByRole('button', { name: 'Poser comme pan du toit' })).toBeInTheDocument()
    expect(calepinageApi.calepinages.enregistrerLayoutCalepinage).not.toHaveBeenCalled()
  })
})
