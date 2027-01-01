import { describe, it, expect, vi, beforeEach, afterEach, onTestFinished } from 'vitest'
import { render, screen, cleanup, waitFor, within, fireEvent, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

/* « Montrer au client » (maquette TelephoneClient).
   1. Repli 2D (L7 — pas de WebGL, ou le temps du démarrage) : le toit ENREGISTRÉ dessiné (jamais une
      image d'exemple), les tuiles dans l'ordre de la maquette et seulement avec des données servies, le
      partage désactivé AVEC sa raison, aucun montant.
   2. Mode présentation (L8, ACAL1314) : l'ATELIER lui-même (même écran ToitureDesign, constructeur simulé
      du harnais), en lecture seule ; bandeau, rail et panneau masqués ; le soleil renvoyé aux VRAIS
      contrôles du constructeur ; AUCUNE requête d'écriture au chargement ni en bougeant le soleil ;
      aucun chiffre d'argent ni libellé interne dans ce qui est visible. */

vi.mock('../../../hooks/useHasPermission', () => ({ useHasPermission: () => false, useIsAdmin: () => false, useCanListAssignableUsers: () => true }))
await import('../../../test/toitureDesignHarnessCalepinage')
const { reinitialiserBoot, apiBuilder } = await import('../../../test/toitureDesignHarness')
const { default: calepinageApi } = await import('../../../api/calepinageApi')
const { toast, toastWarning } = await import('../../../lib/toast') // simulé par le harnais
const { default: ventesApi } = await import('../../../api/ventesApi')
const { default: axios } = await import('../../../api/axios')
const { default: crmApi } = await import('../../../api/crmApi')
const { default: VueClient } = await import('./VueClient')
const { navigation } = await import('./partiesClient')

/** L'onglet ouvert vide dans le geste (D-ACAL-191) : on y lit l'adresse posée ensuite. */
const ongletFactice = () => ({ opener: window, location: { href: '' }, close: vi.fn() })
/** Le lien wa.me tel que le SERVEUR le rend (`whatsapp-preview`) : l'écran ne l'assemble jamais. */
const WA_SERVI = 'https://wa.me/212661234567?text=Bonjour%20%E2%80%94%20https%3A%2F%2Ftaqinor.ma%2Fproposition%2Fjeton-public'
const { oublierLecturesServies } = await import('../atelier/coque/etapes/panneaux/lectures')

const ZONE = {
  id: 'z1', label: 'Pan sud',
  vertices: [[-7.6, 33.5], [-7.5998, 33.5], [-7.5998, 33.5001], [-7.6, 33.5001]],
  geometry: { origin: [-7.5999, 33.50005], panels: [{ cx: -1, cy: 0 }, { cx: 1, cy: 0 }], tiltDeg: 20, azimuthDeg: 180 },
}
const RESULTAT = {
  simule: true, simulation_perimee: false,
  pose: { total_modules: 2, kwc: 1.1 },
  production: { total: { p50_kwh: 11480.4, complete: true } },
  autoconsommation: { taux_couverture: 0.82 },
}
/* ACAL2023 — la conception COURANTE servie par le design-context (`chiffrage`) : la vue client la lit, ne calcule rien. */
const CHIFFRAGE = {
  marche: 'residentiel', regles_calcul: 15,
  kwc: { valeur: 1.1, unite: 'kWc', source: 'conception', etat: 'servi' },
  production_annuelle_kwh: { valeur: 11480.4, unite: 'kWh/an', source: 'calepinage_enregistre', etat: 'servi' },
  economie_annee1_mad: { valeur: 7420, unite: 'MAD', source: 'conception', etat: 'servi', option: 'sans_batterie' },
  autoconsommation_pct: { valeur: 60, unite: '%', source: 'conception', etat: 'servi' },
  couverture_pct: { valeur: 82, unite: '%', source: 'conception', etat: 'servi' },
  omissions: [],
}
const contexteAvec = (chiffrage) => {
  const ctx = exempleContrat('calepinage', 'calepinage_design_context')
  return { data: { ...ctx, calepinage: { ...ctx.calepinage, titre: 'Villa Bennani', client_ville: 'Casablanca' }, chiffrage } }
}
const api = calepinageApi.calepinages
// Le chunk de l'atelier (lazy) se charge sous charge en plus d'1 s (délai par défaut de findBy) : 15 s.
const ATTENTE_ATELIER = { timeout: 15000 }

const rendre = (props = { webgl: false }, entree = '/calepinage/7/client') => render(
  <MemoryRouter initialEntries={[entree]}>
    <Routes><Route path="/calepinage/:id/client" element={<VueClient {...props} />} /></Routes>
  </MemoryRouter>,
)

/** Les chiffres de la carte bleu nuit, dans l'ordre du DOM : la production en grand d'abord, puis les autres. */
const chiffres = () => {
  const carte = screen.queryByTestId('client-tuiles')
  return carte ? [...carte.querySelectorAll('[data-testid^="client-tuile-"]')] : []
}

/** Le bureau (grand écran ≥ 1024 px) : `matchMedia` répond « vrai » à sa requête. */
function auBureau() {
  window.matchMedia = vi.fn((requete) => ({
    matches: requete === '(min-width: 1024px)', media: requete,
    addEventListener: () => {}, removeEventListener: () => {},
  }))
}

beforeEach(() => {
  toastWarning.mockReset()
  vi.clearAllMocks()
  reinitialiserBoot()
  api.layout.mockResolvedValue({ data: { roof_layout: { zones: [ZONE], activeAreaId: 'z1' }, empreinte_document: 'e' } })
  // Le contexte COMMITTÉ (contrat), au titre et à la ville de la maquette.
  api.designContext.mockResolvedValue(contexteAvec(CHIFFRAGE))
  api.resultat.mockResolvedValue({ data: RESULTAT })
  // D-ACAL-191 — le lead du devis lié est lu au chargement (contact permis ?) ; par défaut, contactable.
  vi.spyOn(crmApi, 'getLead').mockResolvedValue({ data: { id: 1 } })
})
afterEach(() => { cleanup(); oublierLecturesServies(); delete window.matchMedia })

describe('Montrer au client — repli 2D, avec les seules données servies', () => {
  it('toit enregistré dessiné, puce du projet, trois tuiles dans l’ordre (la médiane marine), pied', async () => {
    rendre()
    const plan = await screen.findByTestId('client-plan')
    expect(plan.querySelectorAll('.cal-client-pan')).toHaveLength(1)
    await waitFor(() => expect(plan.querySelectorAll('.cal-client-module')).toHaveLength(2)) // ACAL1353 : le moteur se charge à part
    expect(await screen.findByTestId('client-projet')).toHaveTextContent('Villa Bennani')
    // J1 — l'orientation lue sur la face SERVIE du pan (azimut 180°), jamais son libellé.
    expect(screen.getByTestId('client-projet')).toHaveTextContent('Casablanca · pan sud')
    await waitFor(() => expect(chiffres()).toHaveLength(3))
    // ACAL1837 — UNE carte bleu nuit : la production en grand d'abord, puis les panneaux et la couverture.
    const tuiles = chiffres()
    expect(tuiles.map((t) => t.dataset.testid)).toEqual(['client-tuile-kwh', 'client-tuile-panneaux', 'client-tuile-couverture'])
    expect(screen.getByTestId('client-tuiles').tagName).toBe('SECTION')
    // Lot 23 — simulation à jour et complète : son P50, sous la pilule de la maquette, « Estimation » (D-ACAL-419).
    expect(tuiles[0].textContent.replace(/\s/g, ' ')).toMatch(/^11.480Estimation ?kWh la première année$/)
    expect(tuiles[0].querySelector('.cal-client-marine-gros')).toHaveTextContent(/^11.480$/)
    expect(tuiles[1]).toHaveTextContent('2panneaux')
    expect(tuiles[2]).toHaveTextContent('82 %')
    expect(screen.getByText('Simulée sur votre toit. Les montants figurent dans le devis.')).toBeInTheDocument()
    // T4-X8-007 — adresse ouverte directement : le retour mène à l'atelier (jamais au relevé d'office).
    expect(screen.getByTestId('client-retour-atelier')).toHaveTextContent('Retour à l’atelier')
    expect(screen.getByTestId('client-retour-atelier').getAttribute('href')).toBe('/calepinage/7')
    expect(screen.getByTestId('cal-vue-client').textContent).not.toMatch(/MAD|DH|prix|marge/i)
  })

  it('P94-01 — toit et champ au sol : tous les panneaux posés sont comptés, et la production simulée se montre', async () => {
    api.layout.mockResolvedValue({ data: { empreinte_document: 'e', roof_layout: {
      zones: [ZONE], activeAreaId: 'z1', poseSurfaces: [{ id: 's1', kind: 'sol', moduleWc: 710, engine: { modules: 28 } }],
    } } })
    api.resultat.mockResolvedValue({ data: { ...RESULTAT, pose: { total_modules: 30, kwc: 21.3 } } })
    rendre()
    await waitFor(() => expect(chiffres()).toHaveLength(3))
    expect(screen.getByTestId('client-tuile-panneaux')).toHaveTextContent('30panneaux')
    expect(screen.getByTestId('client-tuile-kwh').textContent).toMatch(/^11.480/)
  })

  it('H2 / ACAL2023 — conception non servie (borne haute publiée) : ni production ni couverture devant le client ; restent panneaux et puissance', async () => {
    api.designContext.mockResolvedValue(contexteAvec(null))
    api.resultat.mockResolvedValue({ data: {
      ...RESULTAT,
      production: { total: { p50_kwh: 52695.1, complete: false, mention: 'borne haute — 17 pertes non renseignées' } },
    } })
    rendre()
    await waitFor(() => expect(chiffres()).toHaveLength(2))
    const tuiles = chiffres()
    expect(tuiles.map((t) => t.dataset.testid)).toEqual(['client-tuile-panneaux', 'client-tuile-kwc'])
    expect(tuiles[1]).toHaveTextContent('1,10kWc de puissance') // la pose servie du document (2 panneaux dessinés)
    expect(screen.getByTestId('client-tuiles').querySelector('.cal-client-pilule')).toBeNull() // pas de production : pas de pilule
    const texte = screen.getByTestId('cal-vue-client').textContent
    expect(texte).not.toMatch(/52.695|kWh|estimation|année moyenne|%/)
  })

  it('ACAL1268 — lead de pompage : ni kWh par an, ni part de consommation, ni « estimation » devant le client ; la pose (panneaux, kWc) reste', async () => {
    api.designContext.mockResolvedValue(contexteAvec({ ...CHIFFRAGE, marche: 'agricole' })) // même si une production est servie
    rendre()
    await waitFor(() => expect(chiffres()).toHaveLength(2))
    expect(chiffres().map((t) => t.dataset.testid)).toEqual(['client-tuile-panneaux', 'client-tuile-kwc'])
    expect(screen.getByTestId('cal-vue-client').textContent).not.toMatch(/kWh|estimation|année moyenne|%/)
  })

  it('ACAL1268 — un autre marché (résidentiel) : les trois tuiles d’avant, inchangées', async () => {
    api.designContext.mockResolvedValue(contexteAvec({ ...CHIFFRAGE, marche: 'residentiel' }))
    rendre()
    await waitFor(() => expect(chiffres()).toHaveLength(3))
    expect(chiffres().map((t) => t.dataset.testid)).toEqual(['client-tuile-kwh', 'client-tuile-panneaux', 'client-tuile-couverture'])
  })

  it('H2 — les lectures sont partagées : un seul design-context, un seul résultat, un seul document', async () => {
    rendre()
    await waitFor(() => expect(chiffres()).toHaveLength(3))
    expect(api.designContext).toHaveBeenCalledTimes(1)
    expect(api.resultat).toHaveBeenCalledTimes(1)
    expect(api.layout).toHaveBeenCalledTimes(1)
  })

  it('D-ACAL-191 — devis lié : « Envoyer le lien » ouvre le lien WhatsApp SERVI (aperçu gardé, sans changer le statut)', async () => {
    let rendreLien
    ventesApi.whatsappPreviewDevis.mockReturnValue(new Promise((ok) => { rendreLien = ok }))
    const onglet = ongletFactice()
    const ouvrir = vi.spyOn(window, 'open').mockReturnValue(onglet)
    onTestFinished(() => ouvrir.mockRestore())
    rendre()
    const bouton = await screen.findByTestId('client-envoyer-lien')
    await waitFor(() => expect(bouton).toBeEnabled())
    expect(bouton).toHaveTextContent('Envoyer le lien')
    expect(screen.queryByTestId('client-lien-raison')).toBeNull()
    await userEvent.click(bouton)
    // iPhone : l'onglet s'ouvre DANS le geste, avant toute réponse du réseau (Safari bloque un open après un await).
    expect(ouvrir).toHaveBeenCalledTimes(1)
    expect(ouvrir).toHaveBeenCalledWith('', '_blank')
    expect(onglet.opener).toBeNull()
    rendreLien({ data: { wa_url: WA_SERVI, devis_statut: 'brouillon', preview: true } })
    await waitFor(() => expect(onglet.location.href).toBe(WA_SERVI))
    expect(ouvrir).toHaveBeenCalledTimes(1)
    // Le devis LIÉ du contrat (id 1), par l'APERÇU : le serveur garde le contact (409 opposé) et ne marque rien envoyé.
    expect(ventesApi.whatsappPreviewDevis).toHaveBeenCalledWith(1)
    expect(ventesApi.shareLinkDevis).not.toHaveBeenCalled()
  })

  it('D-ACAL-191 — lead opposé au contact : « Envoyer le lien » grisé avec la raison, aucun onglet ni lien demandé', async () => {
    crmApi.getLead.mockResolvedValue({ data: { id: 1, ne_plus_contacter: true } })
    const ouvrir = vi.spyOn(window, 'open')
    onTestFinished(() => ouvrir.mockRestore())
    rendre()
    const raison = await screen.findByText('Contact refusé : la personne a demandé à ne plus être contactée.')
    expect(raison).toHaveAttribute('data-testid', 'client-lien-raison')
    const bouton = screen.getByTestId('client-envoyer-lien')
    expect(bouton).toBeDisabled()
    expect(bouton.getAttribute('aria-describedby')).toBe('client-lien-raison')
    await userEvent.click(bouton)
    expect(ouvrir).not.toHaveBeenCalled()
    expect(ventesApi.whatsappPreviewDevis).not.toHaveBeenCalled()
    expect(crmApi.getLead).toHaveBeenCalledWith(1)
  })

  it('D-ACAL-191 — lead perdu ou archivé : grisé, la raison le dit', async () => {
    for (const lead of [{ perdu: true }, { is_archived: true }]) {
      crmApi.getLead.mockResolvedValue({ data: { id: 1, ...lead } })
      rendre()
      await waitFor(() => expect(screen.getByTestId('client-lien-raison'))
        .toHaveTextContent('Envoi refusé : le lead de ce devis est perdu ou archivé.'))
      expect(screen.getByTestId('client-envoyer-lien')).toBeDisabled()
      cleanup()
    }
    expect(ventesApi.whatsappPreviewDevis).not.toHaveBeenCalled()
  })

  it('D-ACAL-191 — onglet refusé par le navigateur (null) : la page elle-même va vers WhatsApp', async () => {
    ventesApi.whatsappPreviewDevis.mockResolvedValue({ data: { wa_url: WA_SERVI } })
    const ouvrir = vi.spyOn(window, 'open').mockReturnValue(null)
    onTestFinished(() => ouvrir.mockRestore())
    const aller = vi.spyOn(navigation, 'aller').mockImplementation(() => {})
    onTestFinished(() => aller.mockRestore())
    rendre()
    const bouton = await screen.findByTestId('client-envoyer-lien')
    await waitFor(() => expect(bouton).toBeEnabled())
    await userEvent.click(bouton)
    await waitFor(() => expect(aller).toHaveBeenCalledTimes(1))
    expect(aller).toHaveBeenCalledWith(WA_SERVI)
    expect(ouvrir).toHaveBeenCalledTimes(1)
  })

  it('L93J (ACAL1314) — pendant que le serveur prépare le lien, le bouton le dit ; le lien rendu, il redevient muet et actif', async () => {
    let rendreLien = null
    ventesApi.whatsappPreviewDevis.mockReturnValue(new Promise((ok) => { rendreLien = ok }))
    const onglet = ongletFactice()
    const ouvrir = vi.spyOn(window, 'open').mockReturnValue(onglet)
    onTestFinished(() => ouvrir.mockRestore())
    rendre()
    const bouton = await screen.findByTestId('client-envoyer-lien')
    await waitFor(() => expect(bouton).toBeEnabled())
    fireEvent.click(bouton)
    expect(bouton).toBeDisabled()
    expect(screen.getByTestId('client-lien-raison-courte')).toHaveTextContent('Préparation du lien…')
    await act(async () => { rendreLien({ data: { wa_url: WA_SERVI } }) })
    expect(onglet.location.href).toBe(WA_SERVI)
    expect(bouton).toBeEnabled()
    expect(screen.queryByTestId('client-lien-raison-courte')).toBeNull()
  })

  it('D-ACAL-191 — le lien ne vient pas : l’onglet ouvert est refermé et la raison est dite sous le bouton', async () => {
    ventesApi.whatsappPreviewDevis.mockRejectedValue(Object.assign(new Error('réseau'), { response: { status: 400 } }))
    const onglet = ongletFactice()
    const ouvrir = vi.spyOn(window, 'open').mockReturnValue(onglet)
    onTestFinished(() => ouvrir.mockRestore())
    rendre()
    const bouton = await screen.findByTestId('client-envoyer-lien')
    await waitFor(() => expect(bouton).toBeEnabled())
    await userEvent.click(bouton)
    await waitFor(() => expect(onglet.close).toHaveBeenCalledTimes(1))
    expect(onglet.location.href).toBe('')
    expect(await screen.findByTestId('client-lien-raison')).toHaveTextContent('Le lien de la page client n’a pas pu être préparé. Réessayez.')
    expect(bouton).toBeEnabled()
  })

  it('D-ACAL-191 — le serveur refuse (403) : la raison dit que l’envoi du lien est réservé aux responsables', async () => {
    ventesApi.whatsappPreviewDevis.mockRejectedValue(Object.assign(new Error('interdit'), { response: { status: 403 } }))
    const onglet = ongletFactice()
    const ouvrir = vi.spyOn(window, 'open').mockReturnValue(onglet)
    onTestFinished(() => ouvrir.mockRestore())
    rendre()
    const bouton = await screen.findByTestId('client-envoyer-lien')
    await waitFor(() => expect(bouton).toBeEnabled())
    await userEvent.click(bouton)
    await waitFor(() => expect(onglet.close).toHaveBeenCalledTimes(1))
    const raison = await screen.findByTestId('client-lien-raison')
    expect(raison).toHaveTextContent('Le lien n’est pas parti : revenez à l’atelier.')
    expect(raison).not.toHaveTextContent('Réessayez')
    fireEvent.click(screen.getByTestId('client-retour-atelier'))
    expect(toastWarning).toHaveBeenCalledWith('Lien non envoyé au client : L’envoi du lien au client est réservé aux responsables.', { duration: 15000 })
  })

  it.each([
    ['motif servi', { detail: 'Contact refusé : la personne a demandé à ne plus être contactée' }, 'Contact refusé : la personne a demandé à ne plus être contactée'],
    ['ombrage périmé', { code: 'ombrage_a_recalculer', detail: 'Envoi refusé : dans le calepinage « X », l’ombrage du pan « Sud » date…' },
      'l’ombrage date d’avant un changement de panneaux. Relancez-le à l’étape Panneaux, puis renvoyez le lien.'],
  ])('L93 (H4) — refus 409, %s : rien d’interne devant le client, le motif au vendeur en quittant la vue', async (_, data, motif) => {
    ventesApi.whatsappPreviewDevis.mockRejectedValue(Object.assign(new Error('conflit'), {
      response: { status: 409, data },
    }))
    const onglet = ongletFactice()
    const ouvrir = vi.spyOn(window, 'open').mockReturnValue(onglet)
    onTestFinished(() => ouvrir.mockRestore())
    rendre()
    const bouton = await screen.findByTestId('client-envoyer-lien')
    await waitFor(() => expect(bouton).toBeEnabled())
    await userEvent.click(bouton)
    await waitFor(() => expect(onglet.close).toHaveBeenCalledTimes(1))
    expect(await screen.findByTestId('client-lien-raison')).toHaveTextContent('Le lien n’est pas parti : revenez à l’atelier.')
    expect(screen.getByTestId('client-lien-raison-courte')).toHaveTextContent('Lien non parti')
    expect(screen.getByTestId('client-lien-raison')).toHaveClass('sr-only') // aucune ligne en plus : la maison garde sa place
    expect(document.body).not.toHaveTextContent(data.detail)
    expect(toastWarning).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('client-retour-atelier'))
    expect(toastWarning).toHaveBeenCalledWith(`Lien non envoyé au client : ${motif}`, { duration: 15000 })
    expect(onglet.location.href).toBe('')
  })

  it('D-ACAL-191 — sans devis lié : « Envoyer le lien » grisé, la raison écrite en français, rien n’est demandé', async () => {
    const ctx = contexteAvec(CHIFFRAGE)
    ctx.data.calepinage.devis_lie = null
    api.designContext.mockResolvedValue(ctx)
    rendre()
    await waitFor(() => expect(screen.getByTestId('client-lien-raison')).toHaveTextContent('Aucun devis n’est lié à ce calepinage'))
    const bouton = screen.getByTestId('client-envoyer-lien')
    expect(bouton).toHaveTextContent('Envoyer le lien')
    expect(bouton).toBeDisabled()
    expect(bouton.getAttribute('aria-describedby')).toBe('client-lien-raison')
    expect(ventesApi.whatsappPreviewDevis).not.toHaveBeenCalled()
  })

  it('L93 — le toit pas lu : l’attente, jamais « Aucun toit enregistré » ; l’avis levé dans l’atelier ne suit pas chez le client', async () => {
    api.layout.mockRejectedValue(Object.assign(new Error('x'), { code: 'ECONNABORTED' }))
    rendre()
    await waitFor(() => expect(api.layout).toHaveBeenCalled())
    await act(() => new Promise((r) => { setTimeout(r, 50) }))
    expect(screen.getByTestId('client-sans-toit')).toHaveTextContent('Lecture du toit enregistré…')
    expect(toast.dismiss).toHaveBeenCalled()
  })

  it('une simulation périmée retire les tuiles servies par elle ; sans toit, rien n’est dessiné', async () => {
    api.resultat.mockResolvedValue({ data: { ...RESULTAT, simulation_perimee: true } })
    api.layout.mockResolvedValue({ data: { roof_layout: {}, empreinte_document: '' } })
    rendre()
    // Le bloc existe dès l'état « Lecture du toit enregistré… » : on attend le TEXTE final, pas le bloc.
    await waitFor(() => expect(screen.getByTestId('client-sans-toit')).toHaveTextContent('Aucun toit enregistré pour ce calepinage.'))
    await waitFor(() => expect(api.resultat).toHaveBeenCalled())
    expect(screen.queryByTestId('client-tuiles')).toBeNull()
    expect(screen.queryByTestId('client-plan')).toBeNull()
  })
})

/* Les noms des méthodes d'API qui ÉCRIVENT (POST/PUT/PATCH/DELETE) : enregistrer, envoyer, effacer, créer,
   synchroniser, recentrer, réviser, partager… Toute méthode appelée doit être une lecture. */
const ECRITURE = /enregistr|envoy|effac|cre(e|r)|sync|recentr|revis|share|maj|suppr|delete|post|put|patch|ecri|ajout|depuis|valid|appliqu|rattach|lier|dupliq|archiv|copier/i

function appelsDEcriture() {
  const appels = []
  for (const [groupe, methodes] of Object.entries(calepinageApi)) {
    if (!methodes || typeof methodes !== 'object') continue
    for (const [nom, fn] of Object.entries(methodes)) {
      if (fn?.mock?.calls?.length && ECRITURE.test(nom)) appels.push(`calepinageApi.${groupe}.${nom}`)
    }
  }
  for (const [nom, fn] of Object.entries(ventesApi)) {
    if (fn?.mock?.calls?.length && !/^get/.test(nom)) appels.push(`ventesApi.${nom}`)
  }
  if (axios.post.mock.calls.length) appels.push('axios.post')
  return appels
}

/** Le texte VISIBLE : tout le DOM moins les sous-arbres `hidden` (ce que la coque masque). */
function texteVisible(racine) {
  const copie = racine.cloneNode(true)
  copie.querySelectorAll('[hidden]').forEach((n) => n.remove())
  return copie.textContent.replace(/\s+/g, ' ')
}

describe('Montrer au client — l’atelier en mode présentation (vraie 3D)', () => {
  it('le même atelier, en lecture seule : bandeau, rail et panneau masqués (montés), l’habillage autour', async () => {
    const appliquerVue = vi.fn()
    reinitialiserBoot({ appliquerVue })
    rendre({ webgl: true })
    const coque = await screen.findByTestId('cal-coque', {}, ATTENTE_ATELIER)
    expect(coque).toHaveAttribute('data-presentation', '1')
    // Montés mais masqués : les contrôles du constructeur restent là (le soleil leur est renvoyé).
    expect(screen.getByTestId('cal-barre-projet').hidden).toBe(true)
    expect(screen.getByTestId('cal-rail-etapes').hidden).toBe(true)
    expect(screen.getByTestId('cal-panneau-etape').hidden).toBe(true)
    expect(document.getElementById('rp9-map')).not.toBeNull()
    expect(document.getElementById('rp9-sun-hour')).not.toBeNull()
    // La 3D de trois-quarts est demandée au constructeur ; la puce du projet est posée sur la scène.
    await waitFor(() => expect(appliquerVue).toHaveBeenCalledWith('client'))
    const scene = document.getElementById('rp9-studio-scene')
    expect(await within(scene).findByTestId('client-projet')).toHaveTextContent('Villa Bennani')
    // Les tuiles et le pied de la maquette.
    await waitFor(() => expect(chiffres()).toHaveLength(3))
    // D-ACAL-191 — le contexte servi à l'atelier porte le devis lié : le bouton est actif.
    expect(screen.getByTestId('client-envoyer-lien')).toBeEnabled()
    // Aucun bouton d'enregistrement : l'atelier est en lecture seule.
    expect(screen.queryByTestId('cal-enregistrer-calepinage')).toBeNull()
  })

  it('le soleil : Été / Hiver et l’heure sont renvoyés aux VRAIS contrôles du constructeur', async () => {
    reinitialiserBoot({ appliquerVue: vi.fn() })
    rendre({ webgl: true })
    const lecteur = await screen.findByTestId('client-soleil', {}, ATTENTE_ATELIER)
    const ete = document.querySelector('[data-sun-season="summer"]')
    const clicEte = vi.fn()
    ete.addEventListener('click', clicEte)
    await userEvent.click(within(lecteur).getByRole('button', { name: 'Été' }))
    expect(clicEte).toHaveBeenCalledTimes(1)
    const heure = document.getElementById('rp9-sun-hour')
    const entree = vi.fn()
    heure.addEventListener('input', entree)
    fireEvent.change(within(lecteur).getByRole('slider', { name: 'Heure du soleil' }), { target: { value: '15' } })
    await waitFor(() => expect(entree).toHaveBeenCalled())
    expect(heure.value).toBe('15')
  })

  it('ACAL1906 — le curseur d’heure du client se touche sur 44 px, la carte garde sa hauteur (aucune règle du client ne l’annule)', async () => {
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = ['49-jetons-v2.css', '50-coque-atelier.css', '52-etape-panneaux.css', '56-coque-responsive.css']
      .map((f) => readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${f}`, 'utf8')).join('\n')
    document.head.appendChild(style)
    try {
      reinitialiserBoot({ appliquerVue: vi.fn() })
      rendre({ webgl: true })
      const lecteur = await screen.findByTestId('client-soleil', {}, ATTENTE_ATELIER)
      const c = getComputedStyle(within(lecteur).getByRole('slider', { name: 'Heure du soleil' }))
      expect(parseFloat(c.height)).toBeGreaterThanOrEqual(44)
      expect(parseFloat(c.height) + parseFloat(c.marginTop) + parseFloat(c.marginBottom)).toBe(6)
    } finally {
      style.remove()
    }
  })

  it('aucune requête d’écriture au chargement ni en bougeant le soleil', async () => {
    reinitialiserBoot({ appliquerVue: vi.fn() })
    rendre({ webgl: true })
    const lecteur = await screen.findByTestId('client-soleil', {}, ATTENTE_ATELIER)
    await waitFor(() => expect(api.designContext).toHaveBeenCalled())
    await userEvent.click(within(lecteur).getByRole('button', { name: 'Été' }))
    await userEvent.click(within(lecteur).getByRole('button', { name: 'Hiver' }))
    fireEvent.change(within(lecteur).getByRole('slider', { name: 'Heure du soleil' }), { target: { value: '9' } })
    // Laisse passer le sondage « scène modifiée » (1,5 s) et le planificateur de brouillon.
    await new Promise((r) => { setTimeout(r, 2000) })
    expect(appelsDEcriture()).toEqual([])
  })

  it('H6/J1 — la vue de trois quarts TENUE par le constructeur ; la 3D montrée quand elle est prête ; rendu à la sortie', async () => {
    let prete = null
    const modePresentation = vi.fn((actif, vue) => { if (actif) prete = vue.surPrete; return actif })
    const cadrerToit = vi.fn(() => Boolean(screen.queryByTestId('client-aide-geste')))
    reinitialiserBoot({ appliquerVue: vi.fn(), modePresentation, cadrerToit })
    rendre({ webgl: true })
    await screen.findByTestId('client-soleil', {}, ATTENTE_ATELIER)
    await waitFor(() => expect(modePresentation).toHaveBeenCalledWith(true, expect.objectContaining({
      vue: 'client', cadrage: expect.objectContaining({ zoomMax: 22, part: 0.8, cielPx: 0, largeurMax: 0.84 }),
    })))
    // ACAL1839 — la zone libre est MESURÉE à chaque cadrage : au téléphone, le corps couvre le bas de la carte.
    const cadrage = modePresentation.mock.calls[0][1].cadrage
    // L94 — la largeur tenue au téléphone DEBOUT cède quand il est tourné (relu à chaque cadrage) : couché, le pied de la maison se voit.
    vi.stubGlobal('innerWidth', 390); vi.stubGlobal('innerHeight', 844)
    expect(cadrage.largeurMin).toBe(0.82)
    vi.stubGlobal('innerWidth', 844); vi.stubGlobal('innerHeight', 390)
    expect(cadrage.largeurMin).toBe(0)
    vi.unstubAllGlobals()
    const boite = (top, left, width, height) => ({ top, left, width, height, bottom: top + height, right: left + width, x: left, y: top })
    const carteEl = document.getElementById('rp9-map')
    const corps = screen.getByTestId('cal-vue-client')
    vi.spyOn(carteEl, 'getBoundingClientRect').mockReturnValue(boite(0, 0, 390, 844))
    vi.spyOn(corps, 'getBoundingClientRect').mockReturnValue(boite(385, 0, 390, 459))
    vi.spyOn(screen.getByTestId('client-projet'), 'getBoundingClientRect').mockReturnValue(boite(20, 20, 280, 56))
    expect(cadrage.margesPx).toEqual({ haut: 76, gauche: 0, droite: 0, bas: 459 })
    // Tant que la vue n'est pas posée et le toit cadré : le toit enregistré de dessus, dit en mots de client.
    expect(screen.getByTestId('client-repli-2d')).toBeInTheDocument()
    expect(screen.getByTestId('client-voir-3d')).toHaveTextContent('La vue 3D se prépare…')
    expect(screen.getByTestId('client-voir-3d').closest('a')).toBeNull()
    act(() => prete())
    expect(await screen.findByTestId('client-aide-geste')).toHaveTextContent('Glissez un doigt pour tourner autour')
    expect(cadrerToit.mock.results.at(-1).value).toBe(true) // lot 90 (B59) — recadrée une fois l'aide à l'écran
    // Lot 64 (B62-G4-F1, 390 × 844 : maison 116 × 135 px, 10 % du canvas) — le haut de la zone libre est le bas MESURÉ de l'aide
    // (112 px), plus un ciel forfaitaire de 150 px qui la tassait : la maison grandit sans passer sous l'aide.
    vi.spyOn(screen.getByTestId('client-aide-geste'), 'getBoundingClientRect').mockReturnValue(boite(80, 16, 241, 32))
    expect(cadrage.margesPx).toEqual({ haut: 112, gauche: 0, droite: 0, bas: 459 })
  })

  it('L93 (ACAL1838) — au bureau, la maison se centre à 612 sur 1440 comme la maquette : 184 px gardés à gauche, 400 à droite', async () => {
    const boite = (top, left, width, height) => ({ top, left, width, height, bottom: top + height, right: left + width, x: left, y: top })
    const modePresentation = vi.fn(() => true)
    reinitialiserBoot({ appliquerVue: vi.fn(), modePresentation, cadrerToit: vi.fn(() => true) })
    auBureau(); rendre({ webgl: true })
    await screen.findByTestId('client-soleil', {}, ATTENTE_ATELIER)
    await waitFor(() => expect(modePresentation.mock.calls.at(-1)[1]?.cadrage.largeurMax).toBe(0.77))
    vi.spyOn(document.getElementById('rp9-map'), 'getBoundingClientRect').mockReturnValue(boite(0, 0, 1440, 900))
    vi.spyOn(screen.getByTestId('client-tuiles'), 'getBoundingClientRect').mockReturnValue(boite(196, 1040, 372, 380))
    const { gauche, droite } = modePresentation.mock.calls.at(-1)[1].cadrage.margesPx
    expect([Math.round(gauche), droite]).toEqual([184, 400])
  })

  it('H6 — le décor de la maquette est derrière la carte, dans la scène ; rendu à la sortie', async () => {
    const modePresentation = vi.fn((actif, vue) => { if (actif) queueMicrotask(vue.surPrete); return actif })
    reinitialiserBoot({ appliquerVue: vi.fn(), modePresentation, cadrerToit: vi.fn(() => true) })
    const { unmount } = rendre({ webgl: true })
    await screen.findByTestId('client-aide-geste', {}, ATTENTE_ATELIER)
    expect(screen.queryByTestId('client-repli-2d')).toBeNull()
    // Le décor de la maquette (ciel, soleil et halo, collines, arbres) est DERRIÈRE la carte, dans la scène même — pas sur les pièces.
    const ciel = screen.getByTestId('client-ciel')
    expect(ciel.parentElement).toBe(document.getElementById('rp9-studio-scene'))
    expect(ciel.parentElement).not.toBe(screen.getByTestId('client-projet').parentElement)
    expect(ciel).toHaveAttribute('aria-hidden', 'true')
    for (const t of ['client-decor-soleil', 'client-decor-sol', 'client-decor-arbre-gauche', 'client-decor-arbre-droit']) {
      expect(within(ciel).getByTestId(t)).toBeInTheDocument()
    }
    unmount()
    expect(modePresentation).toHaveBeenLastCalledWith(false)
  })

  it('L92M (M1) — 3D perdue en cours de route : perdue → l’attente ; revenue → la maison ; pas revenue → c’est dit, avec « Réessayer »', async () => {
    let vue = null
    reinitialiserBoot({ appliquerVue: vi.fn(), modePresentation: vi.fn((actif, v) => { if (actif) vue = v; return actif }), cadrerToit: vi.fn(() => true) })
    rendre({ webgl: true })
    await screen.findByTestId('client-soleil', {}, ATTENTE_ATELIER)
    await waitFor(() => expect(vue).not.toBeNull())
    act(() => vue.surPrete())
    await screen.findByTestId('client-aide-geste')
    act(() => vue.surScene('perdue'))
    expect(screen.queryByTestId('client-aide-geste')).toBeNull()
    expect(screen.getByTestId('client-voir-3d')).toHaveTextContent('La vue 3D se prépare…')
    act(() => vue.surScene('rendue'))
    expect(screen.getByTestId('client-aide-geste')).toBeInTheDocument()
    act(() => vue.surScene('echec'))
    expect(screen.getByTestId('client-3d-retard')).toHaveTextContent('La vue 3D n’a pas pu démarrer.')
    expect(within(screen.getByTestId('client-3d-retard')).getByRole('button', { name: 'Réessayer' })).toBeEnabled()
  })

  it('J1 — l’atelier sous la vue client est inerte (ni Tab ni lecteur d’écran) ; la vue client reste vivante', async () => {
    reinitialiserBoot({ appliquerVue: vi.fn() })
    rendre({ webgl: true })
    await screen.findByTestId('client-soleil', {}, ATTENTE_ATELIER)
    await waitFor(() => expect(screen.getByTestId('cal-rail-etapes').closest('[inert]')).not.toBeNull())
    for (const t of ['cal-barre-projet', 'cal-panneau-etape']) {
      expect(screen.getByTestId(t).closest('[inert]')?.getAttribute('aria-hidden')).toBe('true')
    }
    for (const t of ['client-soleil', 'client-envoyer-lien', 'client-retour-atelier', 'client-projet']) {
      expect(screen.getByTestId(t).closest('[inert]')).toBeNull()
    }
    // Les VRAIS contrôles du soleil restent montés (inertes) : la vue client les pilote toujours.
    expect(document.getElementById('rp9-sun-hour').closest('[inert]')).not.toBeNull()
  })

  it('« Glissez pour tourner autour » — la toile de la carte créée APRÈS l’ouverture (MapLibre tardif) redevient vivante ; l’atelier reste inerte', async () => {
    reinitialiserBoot({ appliquerVue: vi.fn() })
    rendre({ webgl: true })
    await screen.findByTestId('client-soleil', {}, ATTENTE_ATELIER)
    const carte = document.getElementById('rp9-map')
    // La carte encore vide à l'ouverture : sa branche est rendue inerte (aucune garde dedans).
    await waitFor(() => expect(carte.closest('[inert]')).not.toBeNull())
    // MapLibre crée sa toile ensuite, DANS la carte : la souris et le doigt doivent pouvoir la tourner.
    const toile = document.createElement('div')
    toile.className = 'maplibregl-canvas-container'
    toile.appendChild(document.createElement('canvas'))
    carte.appendChild(toile)
    await waitFor(() => expect(toile.closest('[inert]')).toBeNull())
    expect(carte.closest('[aria-hidden="true"]')).toBeNull()
    // Rien de ce qui édite ne redevient atteignable.
    for (const t of ['cal-rail-etapes', 'cal-barre-projet', 'cal-panneau-etape']) {
      expect(screen.getByTestId(t).closest('[inert]')).not.toBeNull()
    }
    expect(document.getElementById('rp9-sun-hour').closest('[inert]')).not.toBeNull()
  })

  it('J1 — ouverture en été à midi quand la scène porte l’instant par défaut du constructeur', async () => {
    api.layout.mockResolvedValue({ data: {
      roof_layout: { zones: [ZONE], activeAreaId: 'z1', scene: { sunDay: 355, sunHour: 12 } }, empreinte_document: 'e',
    } })
    const clicEte = vi.fn()
    document.addEventListener('click', (e) => { if (e.target?.dataset?.sunSeason === 'summer') clicEte() }, true)
    reinitialiserBoot({ appliquerVue: vi.fn() })
    rendre({ webgl: true })
    await screen.findByTestId('client-soleil', {}, ATTENTE_ATELIER)
    await waitFor(() => expect(clicEte).toHaveBeenCalledTimes(1))
  })

  it('L93 (ACAL1837) — « 21 juin · 12 h » et « Été » dès l’ouverture, avant que la 3D soit prête', async () => {
    api.layout.mockResolvedValue({ data: {
      roof_layout: { zones: [ZONE], activeAreaId: 'z1', scene: { sunDay: 355, sunHour: 12 } }, empreinte_document: 'e',
    } })
    reinitialiserBoot({ appliquerVue: vi.fn(), modePresentation: vi.fn(() => true), cadrerToit: vi.fn(() => true) }) // jamais prête
    rendre({ webgl: true })
    const barre = await screen.findByTestId('client-soleil', {}, ATTENTE_ATELIER)
    expect(barre).toHaveTextContent('21 juin · 12 h')
    expect(within(barre).getByRole('button', { name: 'Été' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(barre).getByRole('button', { name: 'Hiver' })) // un geste rend la main au vrai état
    expect(barre).not.toHaveTextContent('21 juin')
  })

  it.each([[172, 12, '21 juin · 12 h', 'Été'], [100, 15, '10 avril · 15 h', null], [355, 10, '21 décembre · 10 h', 'Hiver']])(
    'L93 (dossiers 977 et 751) — instant enregistré (jour %i, %i h) : la barre le dit dès l’ouverture, jamais celui du constructeur', async (sunDay, sunHour, quand, saison) => {
      auBureau()
      api.layout.mockResolvedValue({ data: { roof_layout: { zones: [ZONE], activeAreaId: 'z1', scene: { sunDay, sunHour } }, empreinte_document: 'e' } })
      reinitialiserBoot({ appliquerVue: vi.fn(), modePresentation: vi.fn(() => true), cadrerToit: vi.fn(() => true) }) // jamais prête
      rendre({ webgl: true })
      const barre = await screen.findByTestId('client-soleil', {}, ATTENTE_ATELIER)
      await waitFor(() => expect(barre).toHaveTextContent(quand))
      expect(barre.querySelector('.cal-client-soleil-reperes')?.style.visibility).toBe('hidden') // bornes du jour pas encore servies
      expect(within(barre).queryAllByRole('button', { pressed: true }).map((b) => b.textContent)).toEqual(saison ? [saison] : [])
    })

  it('J1 — un instant CHOISI par le commercial est gardé (aucun Été posé d’office)', async () => {
    api.layout.mockResolvedValue({ data: {
      roof_layout: { zones: [ZONE], activeAreaId: 'z1', scene: { sunDay: 100, sunHour: 15 } }, empreinte_document: 'e',
    } })
    const clicEte = vi.fn()
    const ecoute = (e) => { if (e.target?.dataset?.sunSeason === 'summer') clicEte() }
    document.addEventListener('click', ecoute, true)
    reinitialiserBoot({ appliquerVue: vi.fn() })
    rendre({ webgl: true })
    await screen.findByTestId('client-soleil', {}, ATTENTE_ATELIER)
    await waitFor(() => expect(chiffres().length).toBeGreaterThan(0))
    await new Promise((r) => { setTimeout(r, 300) })
    document.removeEventListener('click', ecoute, true)
    expect(clicEte).not.toHaveBeenCalled()
  })

  it('H6 — un constructeur sans mode présentation : aucune aide de geste (un doigt n’y fait pas tourner)', async () => {
    reinitialiserBoot({ appliquerVue: vi.fn() })
    rendre({ webgl: true })
    await screen.findByTestId('client-soleil', {}, ATTENTE_ATELIER)
    await waitFor(() => expect(screen.getByTestId('client-projet')).toBeInTheDocument())
    expect(screen.queryByTestId('client-aide-geste')).toBeNull()
  })

  /* T4-X8-005 — le mode Expert MÉMORISÉ (préférence gardée d'une séance à l'autre) n'atteint jamais la vue client : ni
     l'adresse, ni la date de photo, ni « Localiser », ni les rangées d'outils de l'atelier, au téléphone comme au bureau. */
  for (const [nom, poser] of [['au téléphone', () => {}], ['au bureau', auBureau]]) {
    it(`T4-X8-005 — ${nom}, après l’atelier en Expert : aucun outil de l’atelier devant le client`, async () => {
      const { readFileSync } = await import('node:fs')
      const { store } = await import('../../../store')
      const { cleModeExpert } = await import('../atelier/modeExpert')
      const utilisateur = (() => { try { return store.getState()?.auth?.user?.id ?? null } catch { return null } })()
      localStorage.setItem(cleModeExpert(utilisateur), '1')
      const style = document.createElement('style')
      style.textContent = ['49-jetons-v2.css', '50-coque-atelier.css', '56-coque-responsive.css']
        .map((f) => readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${f}`, 'utf8')).join('\n')
      document.head.appendChild(style)
      try {
        poser()
        reinitialiserBoot({ appliquerVue: vi.fn() })
        rendre({ webgl: true })
        const coque = await screen.findByTestId('cal-coque', {}, ATTENTE_ATELIER)
        await screen.findByTestId('client-soleil', {}, ATTENTE_ATELIER)
        expect(coque).toHaveAttribute('data-expert', '0')
        expect(coque).toHaveAttribute('data-avance', '0')
        expect(document.body.dataset.modeExpert).toBeUndefined()
        expect(document.getElementById('rp9-search')).not.toBeVisible()
        expect(within(coque).queryByRole('button', { name: 'Localiser' })).toBeNull()
      } finally {
        style.remove()
        localStorage.removeItem(cleModeExpert(utilisateur))
      }
    })
  }

  it('rien d’argent ni de libellé interne dans ce que voit le client', async () => {
    reinitialiserBoot({ appliquerVue: vi.fn(), ...apiBuilder() })
    rendre({ webgl: true })
    await screen.findByTestId('client-soleil', {}, ATTENTE_ATELIER)
    await waitFor(() => expect(chiffres()).toHaveLength(3))
    const visible = texteVisible(screen.getByTestId('cal-coque'))
    expect(visible).not.toMatch(/MAD|DH\b|€|prix|marge|achat|Interne|Expert|Avancé|Enregistrer|Générer le devis/i)
    expect(visible).toContain('Envoyer le lien')
  })
})

describe('J1 — tuiles tenues hors de l’atelier, orientation certaine', () => {
  it('une lecture du résultat en échec est relue seule : la tuile de puissance arrive sans recharger la page', async () => {
    api.designContext.mockResolvedValue(contexteAvec(null)) // conception non servie : seuls les faits du document et du résultat
    api.resultat.mockRejectedValueOnce(Object.assign(new Error('timeout'), { code: 'ECONNABORTED' }))
    api.resultat.mockResolvedValue({ data: { ...RESULTAT, production: { total: { p50_kwh: 1, complete: false } } } })
    rendre()
    await waitFor(() => expect(chiffres()).toHaveLength(1))
    await waitFor(() => expect(chiffres()).toHaveLength(2), { timeout: 9000 })
    expect(api.resultat).toHaveBeenCalledTimes(2)
    expect(api.layout).toHaveBeenCalledTimes(1) // la lecture réussie n'est pas refaite
  })

  it('deux pans de faces différentes : aucune orientation dite ; deux pans au sud : « orienté sud »', async () => {
    const ouest = { ...ZONE, id: 'z2', geometry: { ...ZONE.geometry, azimuthDeg: 270 } }
    api.layout.mockResolvedValue({ data: { roof_layout: { zones: [ZONE, ouest] }, empreinte_document: 'e' } })
    rendre()
    await waitFor(() => expect(screen.getByTestId('client-projet')).toHaveTextContent('Casablanca'))
    await waitFor(() => expect(screen.getByTestId('client-plan')).toBeInTheDocument())
    expect(screen.getByTestId('client-projet').textContent).toMatch(/Casablanca · 2 pans$/) // L93 (ACAL1837) : leur nombre, jamais une direction
    cleanup()
    oublierLecturesServies()
    api.layout.mockResolvedValue({ data: { roof_layout: { zones: [ZONE, { ...ZONE, id: 'z3' }] }, empreinte_document: 'e' } })
    rendre()
    await waitFor(() => expect(screen.getByTestId('client-projet')).toHaveTextContent('Casablanca · orienté sud'))
  })
})

/* ACAL2023 (D-ACAL-97 : un seul moteur ; T4-X2-007) — « Montrer au client » montre la conception COURANTE du lead : sa production et sa
   part « de votre consommation » sont celles du bloc `chiffrage` servi (les mêmes que l'atelier), pertes par défaut dites ; aucune
   estimation propre à la vue, ni lue sur l'atelier, ni calculée ; conception en cours : « calcul en cours », sans chiffre. */
/* ACAL1353 — le moteur du toit n'est plus importé statiquement : ces tests le chargent comme le fait la vue (UN import
   dynamique) et le passent aux fonctions pures ; leurs assertions sont inchangées. */
async function tuilesAvecMoteur() {
  const { tuilesClient, chargerMoteur } = await import('./vueClient.helpers')
  const moteur = await chargerMoteur()
  return { tuilesClient: (d, r, c = null) => tuilesClient(d, r, c, moteur) }
}

describe('ACAL2023 — la vue client lit la conception courante servie', () => {
  const INCOMPLET = { ...RESULTAT, production: { total: { p50_kwh: 52695.1, complete: false } }, autoconsommation: { taux_couverture: 0.35 } }
  const sans = (cle) => Object.fromEntries(Object.entries(CHIFFRAGE).filter(([k]) => k !== cle))

  it('tuilesClient : sans simulation à jour, production et part de la conception servie, JAMAIS celles du résultat publié (35 % ≠ 82 %) ni une estimation', async () => {
    const { tuilesClient } = await tuilesAvecMoteur()
    const document = { zones: [ZONE] }
    const tuiles = tuilesClient(document, INCOMPLET, CHIFFRAGE)
    expect(tuiles.map((t) => t.cle)).toEqual(['panneaux', 'kwh', 'couverture'])
    expect(tuiles[1].valeur.replace(/\s/g, ' ')).toBe('11 480')
    expect(tuiles[1].libelle).toBe('kWh par an')
    expect(tuiles[1].etiquette).toBe('Estimation') // D-ACAL-419 : la pilule dit « Estimation » dans tous les états ; D-ACAL-88 reste dit par la mention
    expect(tuiles[1].nature).toBeUndefined() // pose réelle : pas de pertes par défaut à dire
    expect(tuiles[2].valeur).toBe('82 %') // la part SERVIE — le résultat publié disait 35 %
    // pertes par défaut (production de la ville, pas de la pose) : DITES
    const ville = { ...CHIFFRAGE, production_annuelle_kwh: { ...CHIFFRAGE.production_annuelle_kwh, source: 'standard_ville' } }
    expect(tuilesClient(document, INCOMPLET, ville).find((t) => t.cle === 'kwh').nature).toBe('pertes')
    // sans part servie : aucune couverture (jamais celle du résultat publié)
    expect(tuilesClient(document, INCOMPLET, sans('couverture_pct')).map((t) => t.cle)).toEqual(['panneaux', 'kwh'])
    // sans conception servie : les faits du document seulement ; en cours de calcul : « calcul en cours », sans chiffre
    expect(tuilesClient(document, INCOMPLET, null).map((t) => t.cle)).toEqual(['panneaux', 'kwc'])
    // lot 23 — une simulation à jour et complète de cette pose : SON P50 et SA part, avec ou sans conception servie (l'étape
    // Résultats aussi)
    expect(tuilesClient(document, RESULTAT, null).map((t) => t.cle)).toEqual(['panneaux', 'kwh', 'couverture'])
    expect(tuilesClient(document, RESULTAT, null)[1].nature).toBe('simulation')
    const enCours = { ...CHIFFRAGE, production_annuelle_kwh: { valeur: null, unite: 'kWh/an', source: null, etat: 'omis' },
      omissions: [{ grandeur: 'production_annuelle_kwh', motif: 'premier calcul de la conception en cours' }] }
    const attente = tuilesClient(document, INCOMPLET, enCours)
    expect(attente.map((t) => t.cle)).toEqual(['panneaux', 'calcul', 'kwc'])
    expect(attente.find((t) => t.cle === 'calcul').valeur).toBe('calcul en cours')
    expect(attente.find((t) => t.cle === 'kwh')).toBeUndefined()
  })

  it('R28-1 — facture du lead corrigée, simulation de la pose en train de se refaire : « calcul en cours », jamais l’estimation ni la part d’avant', async () => {
    const { tuilesClient } = await tuilesAvecMoteur()
    const document = { zones: [ZONE] }
    const refaite = { ...INCOMPLET, simulation_perimee: true,
      simulation_automatique: { en_cours: true, raison: 'La consommation du lead a changé : la simulation de la pose se refait.' } }
    const attente = tuilesClient(document, refaite, CHIFFRAGE)
    expect(attente.map((t) => t.cle)).toEqual(['panneaux', 'calcul', 'kwc'])
    expect(attente.find((t) => t.cle === 'calcul').valeur).toBe('calcul en cours')
    // la re-simulation finie ou abandonnée (plus en cours) : l'estimation de la conception servie, dite comme telle
    const finie = { ...refaite, simulation_automatique: { en_cours: false } }
    expect(tuilesClient(document, finie, CHIFFRAGE).find((t) => t.cle === 'kwh').etiquette).toBe('Estimation')
  })

  it('T4-X7-002 — écart réel trouvé par la simulation (`autre_installation`, batterie) : jamais la part de la conception ; la part de la pose simulée quand l’atelier la dit', async () => {
    const { tuilesClient } = await tuilesAvecMoteur()
    const document = { zones: [ZONE] }
    const ecart = { taux_couverture: 0.474, taux_source: 'autre_installation' }
    // sans simulation à jour : la part de la conception est tue (l'étape Panneaux la tait), et la part publiée n'est pas lue
    const tuiles = tuilesClient(document, { ...INCOMPLET, autoconsommation: ecart }, CHIFFRAGE)
    expect(tuiles.map((t) => t.cle)).toEqual(['panneaux', 'kwh'])
    expect(tuiles.map((t) => t.valeur).join(' ')).not.toMatch(/82|47/)
    // lot 23 — simulation à jour : l'étape Résultats dit le taux de CETTE pose (aucune phrase de tailles) ⇒ le même, jamais 82 %
    const autrePose = tuilesClient(document, { ...RESULTAT, autoconsommation: ecart }, CHIFFRAGE)
    expect(autrePose.find((t) => t.cle === 'couverture').valeur).toBe('47 %')
    expect(autrePose.map((t) => t.valeur).join(' ')).not.toMatch(/82/)
    // la conception décrit CETTE pose : sa part reste dite
    const memePose = { ...RESULTAT, autoconsommation: { taux_couverture: 0.82, taux_source: 'conception' } }
    expect(tuilesClient(document, memePose, CHIFFRAGE).find((t) => t.cle === 'couverture').valeur).toBe('82 %')
  })

  it('lot 90 — 4 718 kWh autoconsommés sur 5 856 : « 81 % de votre consommation », jamais les 99 % de la conception', async () => {
    const { tuilesClient } = await tuilesAvecMoteur()
    const { autoconsommation } = exempleContrat('calepinage', 'calepinage_resultat', 'part_consommation')
    expect(tuilesClient({ zones: [ZONE] }, { ...RESULTAT, autoconsommation }, CHIFFRAGE).find((t) => t.cle === 'couverture'))
      .toMatchObject({ valeur: '81 %', libelle: 'de votre consommation' })
  })

  it('ACAL2024 — simulation faite sans consommation : le taux de la conception servi à l’atelier n’est jamais montré au client', async () => {
    const { tuilesClient } = await tuilesAvecMoteur()
    const document = { zones: [ZONE] }
    const sansConso = { ...RESULTAT, autoconsommation: { motif_absence: 'Aucune consommation connue.',
      taux_couverture: 0.6397, taux_autoconsommation: 0.7748, taux_source: 'conception' } }
    const tuiles = tuilesClient(document, sansConso, CHIFFRAGE)
    expect(tuiles.map((t) => t.cle)).toEqual(['panneaux', 'kwh'])
    expect(tuiles.map((t) => t.valeur).join(' ')).not.toMatch(/64|82/)
  })

  it('T4-X7-002 — aucun taux de conception à la simulation (`pose`), ou résultat rangé sans clé : une part reste dite, celle de l’atelier', async () => {
    const { tuilesClient } = await tuilesAvecMoteur()
    const document = { zones: [ZONE] }
    // ce que le serveur sert quand la conception n'était pas complète au moment de la simulation : le bilan propre, `pose`
    const bilanPropre = { taux_couverture: 0.35, taux_source: 'pose' }
    // sans simulation à jour : la part SERVIE de la conception (celle de l'étape Panneaux)
    expect(tuilesClient(document, { ...INCOMPLET, autoconsommation: bilanPropre }, CHIFFRAGE)
      .find((t) => t.cle === 'couverture').valeur).toBe('82 %')
    // lot 23 — simulation à jour : la part de la tuile « De la consommation » des Résultats
    expect(tuilesClient(document, { ...RESULTAT, autoconsommation: bilanPropre }, CHIFFRAGE)
      .find((t) => t.cle === 'couverture').valeur).toBe('35 %')
    const avant = { ...RESULTAT, autoconsommation: { taux_couverture: 0.64 } } // ≠ 82 % de la conception : c'est bien la part simulée
    expect(tuilesClient(document, avant, CHIFFRAGE).find((t) => t.cle === 'couverture').valeur).toBe('64 %')
  })

  it('B1 — conception d’une AUTRE taille que la pose : aucun nombre de production ni de couverture, une phrase vraie ; même taille : les nombres', async () => {
    const { tuilesClient } = await tuilesAvecMoteur()
    const document = { zones: [ZONE] } // 2 panneaux posés, pose de 1,1 kWc
    const autre = { ...CHIFFRAGE, kwc: { ...CHIFFRAGE.kwc, valeur: 21.6 } } // conception de 48 panneaux
    // sans simulation à jour (lot 23 : sinon c'est son P50, celui de la pose elle-même, qui se montre)
    const tuiles = tuilesClient(document, INCOMPLET, autre)
    expect(tuiles.find((t) => t.cle === 'kwh')).toBeUndefined()
    expect(tuiles.find((t) => t.cle === 'couverture')).toBeUndefined()
    expect(tuiles.map((t) => t.valeur).join(' ')).not.toMatch(/11.480|82/)
    expect(tuiles.find((t) => t.cle === 'miseajour').libelle).toBe('Production : calculée à la mise à jour de la conception.')
    expect(tuiles.find((t) => t.cle === 'panneaux').valeur).toBe('2')
    // taille de la conception non servie : rien ne prouve la même taille ⇒ aucun nombre non plus
    expect(tuilesClient(document, INCOMPLET, sans('kwc')).find((t) => t.cle === 'kwh')).toBeUndefined()
    // même taille (écart < 0,005) : les nombres de la conception
    const egale = { ...CHIFFRAGE, kwc: { ...CHIFFRAGE.kwc, valeur: 1.1004 } }
    expect(tuilesClient(document, INCOMPLET, egale).map((t) => t.cle)).toEqual(['panneaux', 'kwh', 'couverture'])
    // aucune conception : comme avant
    expect(tuilesClient(document, INCOMPLET, null).map((t) => t.cle)).toEqual(['panneaux', 'kwc'])
  })

  it('B1 — à l’écran : la phrase remplace la production et la part ; pas un chiffre de l’autre taille', async () => {
    api.designContext.mockResolvedValue(contexteAvec({ ...CHIFFRAGE, kwc: { ...CHIFFRAGE.kwc, valeur: 21.6 } }))
    api.resultat.mockResolvedValue({ data: INCOMPLET }) // sans simulation à jour : la production est celle de la conception
    rendre()
    await waitFor(() => expect(screen.getByTestId('client-mention-miseajour')).toHaveTextContent('Production : calculée à la mise à jour de la conception.'))
    expect(screen.queryByTestId('client-tuile-kwh')).toBeNull()
    expect(screen.queryByTestId('client-tuile-couverture')).toBeNull()
    expect(screen.getByTestId('cal-vue-client').textContent).not.toMatch(/11.480|82 %|kWh par an/)
  })

  it('L93 (dossier 751) — résultat pas encore lu : ni « calculée à la mise à jour », ni chiffre de production ; lu : la phrase', async () => {
    api.designContext.mockResolvedValue(contexteAvec({ ...CHIFFRAGE, kwc: { ...CHIFFRAGE.kwc, valeur: 21.6 } }))
    let repondre
    api.resultat.mockReturnValue(new Promise((r) => { repondre = r }))
    rendre()
    await screen.findByTestId('client-tuile-panneaux')
    await act(() => new Promise((r) => { setTimeout(r, 100) }))
    for (const t of ['client-mention-miseajour', 'client-tuile-kwh', 'client-tuile-couverture']) expect(screen.queryByTestId(t)).toBeNull()
    await act(async () => { repondre({ data: INCOMPLET }) })
    expect(await screen.findByTestId('client-mention-miseajour')).toBeInTheDocument()
  })

  it('P08-1 — une pose qui n’est pas celle de la conception (Est-Ouest, ou une autre inclinaison) : ni kWh ni part devant le client', async () => {
    const { tuilesClient } = await tuilesAvecMoteur()
    const ville = { ...CHIFFRAGE, production_annuelle_kwh: { ...CHIFFRAGE.production_annuelle_kwh, source: 'standard_ville' },
      plan_conception: { inclinaison_deg: 20, azimut_deg: 180 } }
    const pose = (azimut, inclinaison) => ({ ...INCOMPLET, pose: { ...INCOMPLET.pose,
      pans: [{ ...INCOMPLET.pose?.pans?.[0], azimut_deg: azimut, inclinaison_deg: inclinaison }] } })
    for (const [azimut, inclinaison] of [[90, 10], [180, 10]]) {
      const tuiles = tuilesClient({ zones: [ZONE] }, pose(azimut, inclinaison), ville)
      expect(tuiles.map((t) => t.cle)).toEqual(['panneaux', 'miseajour', 'kwc'])
      expect(tuiles[1].valeur).toBe('')
      // Lot 90 (B62) — aucun calcul ne tourne : l'état vrai ; un calcul servi en cours : l'attente.
      expect(tuiles[1].libelle).toBe('Production pas encore calculée pour votre toiture')
      for (const vivant of [{ simulation_automatique: { en_cours: true } }, { conception: { en_recalcul: true } }]) {
        expect(tuilesClient({ zones: [ZONE] }, { ...pose(azimut, inclinaison), ...vivant }, ville)[1].libelle)
          .toBe('Production en cours de calcul pour votre toiture')
      }
      expect(JSON.stringify(tuiles)).not.toMatch(/simulation|étape/i) // jamais une consigne d'atelier au client
    }
    expect(tuilesClient({ zones: [ZONE] }, pose(180, 20), ville).map((t) => t.cle)).toEqual(['panneaux', 'kwh', 'couverture'])
    // L'écran entier, pas seulement les tuiles.
    api.designContext.mockResolvedValue(contexteAvec(ville))
    api.resultat.mockResolvedValue({ data: pose(90, 10) })
    rendre()
    expect(await screen.findByText('Production pas encore calculée pour votre toiture')).toBeInTheDocument()
    expect(screen.getByTestId('cal-vue-client').textContent).not.toMatch(/simulation|étape|kWh|MAD/i)
  })

  it('lot 90 (B70) — le calcul finit pendant que l’écran est ouvert : « en cours » s’efface sans recharger, puis plus aucune lecture', async () => {
    const ville = { ...CHIFFRAGE, production_annuelle_kwh: { ...CHIFFRAGE.production_annuelle_kwh, source: 'standard_ville' },
      plan_conception: { inclinaison_deg: 20, azimut_deg: 180 } }
    const pose = { ...INCOMPLET, pose: { ...INCOMPLET.pose, pans: [{ ...INCOMPLET.pose?.pans?.[0], azimut_deg: 90, inclinaison_deg: 10 }] } }
    api.designContext.mockResolvedValue(contexteAvec(ville))
    api.resultat.mockResolvedValue({ data: pose }).mockResolvedValueOnce({ data: { ...pose, conception: { en_recalcul: true } } })
    rendre()
    expect(await screen.findByText('Production en cours de calcul pour votre toiture')).toBeInTheDocument()
    expect(await screen.findByText('Production pas encore calculée pour votre toiture', {}, { timeout: 8000 })).toBeInTheDocument()
    expect(api.resultat).toHaveBeenCalledTimes(2)
    await act(() => new Promise((r) => { setTimeout(r, 3500) }))
    expect(api.resultat).toHaveBeenCalledTimes(2)
  }, 20_000)

  it('3D : la production est celle de la conception, jamais l’estimation du constructeur ; les pertes par défaut sont dites', async () => {
    api.designContext.mockResolvedValue(contexteAvec({
      ...CHIFFRAGE, production_annuelle_kwh: { ...CHIFFRAGE.production_annuelle_kwh, source: 'standard_ville' },
    }))
    api.resultat.mockResolvedValue({ data: INCOMPLET })
    reinitialiserBoot({ appliquerVue: vi.fn(), ...apiBuilder() })
    rendre({ webgl: true })
    await screen.findByTestId('client-soleil', {}, ATTENTE_ATELIER)
    // Le constructeur de l'atelier publie son estimation dans « Recommandation » (`#rp9-reco-prod`) : la vue client ne la lit plus.
    let prod = document.getElementById('rp9-reco-prod')
    if (!prod) { prod = document.createElement('p'); prod.id = 'rp9-reco-prod'; document.body.appendChild(prod) }
    prod.textContent = '5 571 kWh/an'
    await waitFor(() => expect(screen.getByTestId('client-tuile-kwh')).toBeInTheDocument(), { timeout: 5000 })
    const tuile = screen.getByTestId('client-tuile-kwh')
    expect(tuile.textContent.replace(/\s/g, ' ')).toMatch(/^11 480Estimation ?kWh par an$/)
    expect(screen.getAllByTestId('client-tuile-kwh')).toHaveLength(1)
    expect(screen.getByTestId('client-mention-pertes')).toHaveTextContent('Estimation de la pose : pertes par défaut')
    expect(screen.getByTestId('client-tuile-couverture')).toHaveTextContent('82 %')
    expect(texteVisible(screen.getByTestId('cal-coque'))).not.toMatch(/5.571|52.695|au plus|borne haute/)
    prod.textContent = '—'
  })

  it('conception en cours de calcul : « calcul en cours », aucun chiffre de production ni de couverture (repli 2D)', async () => {
    api.designContext.mockResolvedValue(contexteAvec({
      ...CHIFFRAGE, production_annuelle_kwh: { valeur: null, unite: 'kWh/an', source: null, etat: 'omis' },
      couverture_pct: { valeur: null, unite: '%', source: null, etat: 'omis' },
      omissions: [{ grandeur: 'production_annuelle_kwh', motif: 'premier calcul de la conception en cours' }],
    }))
    api.resultat.mockResolvedValue({ data: INCOMPLET }) // lot 23 : une simulation à jour montrerait son P50, calcul ou non
    rendre()
    await waitFor(() => expect(screen.getByTestId('client-tuile-calcul')).toHaveTextContent('calcul en cours'))
    // 390 px : la valeur en mots passe à la ligne (classe « texte »), elle n'est plus tronquée en « calcul en c »
    expect(screen.getByTestId('client-tuile-calcul').querySelector('.cal-client-marine-valeur-texte')).not.toBeNull()
    expect(screen.queryByTestId('client-tuile-kwh')).toBeNull()
    expect(screen.queryByTestId('client-tuile-couverture')).toBeNull()
    expect(screen.getByTestId('cal-vue-client').textContent).not.toMatch(/\d\s?%|kWh par an/)
  })

  /* ACAL2023 — « calcul en cours » rogné au bureau (capture 1440) : la règle de la valeur en mots (`white-space: normal`, 1,25 rem)
     était écrasée, sous 1024 px et plus, par `.cal-client-marine-valeur { font-size: 2.5rem }` (même poids, plus bas dans la feuille) ;
     la colonne de la carte (≈ 150 px) ne tenait plus « calcul » à 40 px dans une carte à `overflow: hidden`. jsdom ne pose pas la
     page : on lit la feuille et on exige que, à toute largeur, la valeur en mots garde la ligne qui passe et une taille de texte. */
  it('la valeur en mots garde sa taille de texte et passe à la ligne à toute largeur (feuille du téléphone / bureau)', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    // eslint-disable-next-line no-undef -- vitest tourne depuis frontend/
    const css = readFileSync(join(process.cwd(), 'src', 'styles', 'calepinage', '56-coque-responsive.css'), 'utf8')
    const regles = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .map((m) => ({ sel: m[1].trim().split('\n').pop().trim(), corps: m[2] }))
      .filter((r) => /^\.cal-client-marine-valeur(-texte)?(?![\w-])/.test(r.sel) && !/small/.test(r.sel))
    // la DERNIÈRE règle de la feuille qui déclare la taille de la valeur doit être celle de la valeur en mots
    const derniere = regles.filter((r) => /font-size\s*:/.test(r.corps)).pop()
    expect(derniere.sel).toMatch(/cal-client-marine-valeur-texte/)
    expect(regles.filter((r) => /cal-client-marine-valeur-texte/.test(r.sel) && /white-space\s*:\s*normal/.test(r.corps))).not.toHaveLength(0)
  })
})

/* Lot 23 (rejeu R89) — « Montrer au client » montre LE chiffre de l'étape Résultats, lu par le même sélecteur
   (`production/chiffresServis.js::etatSimulation`) : simulation à jour et complète ⇒ SON P50, sous la pilule de la
   maquette (« Estimation » : devant le client, la production en reste une ; fondateur, 28/12/2026) ; sans elle (jamais simulé, périmé…), la
   production de la conception : MÊME pilule « Estimation » (D-ACAL-419, tous les états), et c'est la mention sous la carte qui dit
   « Estimation de la pose » (D-ACAL-88). Réponses du serveur : les échantillons du contrat. */
describe('Lot 23 — la vue client montre les chiffres de l’atelier', () => {
  const SIMULE = exempleContrat('calepinage', 'calepinage_resultat')
  const PERIME = exempleContrat('calepinage', 'calepinage_resultat', 'exemple_perime')
  const JAMAIS = exempleContrat('calepinage', 'calepinage_resultat', 'exemple_vide') // `simule: false`, jamais simulé
  const P50 = Math.round(SIMULE.production.total.p50_kwh)
  // Le document enregistré de CETTE pose (autant de panneaux que la pose servie) et une conception de la même taille dont la
  // production n'est PAS celle de la simulation : le cas du rejeu.
  const ZONE_POSE = { ...ZONE, geometry: { ...ZONE.geometry,
    panels: Array.from({ length: SIMULE.pose.total_modules }, (_, i) => ({ cx: i, cy: 0 })) } }
  const CONCEPTION = { ...CHIFFRAGE, kwc: { ...CHIFFRAGE.kwc, valeur: SIMULE.pose.kwc } }
  const KWH_CONCEPTION = Math.round(CONCEPTION.production_annuelle_kwh.valeur)
  const chiffreDe = (texte) => Number(String(texte).replace(/\D/g, ''))

  it('tuilesClient : simulation à jour ⇒ le P50 servi sous « Estimation » ; périmée ou jamais simulée ⇒ la production de la conception, même pilule', async () => {
    const { tuilesClient } = await tuilesAvecMoteur()
    const document = { zones: [ZONE_POSE] }
    expect(KWH_CONCEPTION).not.toBe(P50) // deux chiffres servis différents, comme au rejeu
    const kwh = tuilesClient(document, SIMULE, CONCEPTION).find((t) => t.cle === 'kwh')
    expect(chiffreDe(kwh.valeur)).toBe(P50)
    expect(kwh.etiquette).toBe('Estimation')
    expect(kwh.libelle).toBe('kWh la première année')
    // P95-12 — des panneaux câblés absents du calcul : le même P50, jamais dit « à jour »
    const partielle = { ...SIMULE, avertissements: ['10 panneaux du pan « Pan Sud » sont câblés mais absents de la simulation : …'] }
    expect(tuilesClient(document, partielle, CONCEPTION).find((t) => t.cle === 'kwh').etiquette).toBe('Simulation partielle')
    // périmée ou jamais simulée : la production de la conception (jamais un troisième chiffre), dite « estimation de la pose »
    for (const avant of [PERIME, JAMAIS]) {
      const conception = tuilesClient(document, avant, CONCEPTION).find((t) => t.cle === 'kwh')
      expect(chiffreDe(conception.valeur)).toBe(KWH_CONCEPTION)
      expect(conception.etiquette).toBe('Estimation')
      expect(conception.nature).toBeUndefined() // ce n'est pas le P50 : la mention le dit, pas la pilule
      expect(conception.libelle).toBe('kWh par an')
    }
  })

  it('ACAL1837 (D-ACAL-419) — à l’écran, périmée ou jamais simulée : la pilule dit « Estimation », la mention « Estimation de la pose » (D-ACAL-88)', async () => {
    api.layout.mockResolvedValue({ data: { roof_layout: { zones: [ZONE_POSE] }, empreinte_document: 'e' } })
    api.designContext.mockResolvedValue(contexteAvec(CONCEPTION))
    for (const [i, avant] of [PERIME, JAMAIS].entries()) {
      if (i) { cleanup(); oublierLecturesServies() }
      api.resultat.mockResolvedValue({ data: avant })
      rendre()
      await waitFor(() => expect(screen.getByTestId('client-tuile-kwh')).toBeInTheDocument())
      const tuile = screen.getByTestId('client-tuile-kwh')
      expect(chiffreDe(tuile.querySelector('.cal-client-marine-gros').textContent)).toBe(KWH_CONCEPTION)
      expect(tuile.querySelector('.cal-client-pilule')).toHaveTextContent(/^Estimation$/)
      expect(tuile.querySelector('.cal-client-marine-unite')).toHaveTextContent(/^kWh par an$/)
      expect(screen.getByText(/^Estimation de la pose.*\. Les montants figurent dans le devis\.$/)).toBeInTheDocument()
      expect(screen.getByTestId('cal-vue-client').textContent).not.toMatch(/Simulation à jour|Simulée sur votre toit/)
    }
  })

  it('à l’écran, au téléphone et au bureau : le P50 de la simulation, pilule « Estimation » (ACAL1837, fondateur 28/12)', async () => {
    api.layout.mockResolvedValue({ data: { roof_layout: { zones: [ZONE_POSE] }, empreinte_document: 'e' } })
    api.designContext.mockResolvedValue(contexteAvec(CONCEPTION))
    api.resultat.mockResolvedValue({ data: SIMULE })
    for (const bureau of [false, true]) {
      if (bureau) { cleanup(); oublierLecturesServies(); auBureau() }
      rendre()
      await waitFor(() => expect(screen.getByTestId('client-tuile-kwh')).toBeInTheDocument())
      const tuile = screen.getByTestId('client-tuile-kwh')
      expect(chiffreDe(tuile.querySelector('.cal-client-marine-gros').textContent)).toBe(P50)
      expect(tuile.querySelector('.cal-client-pilule')).toHaveTextContent(/^Estimation$/)
      expect(tuile.querySelector('.cal-client-marine-unite')).toHaveTextContent(/^kWh la première année$/)
      expect(screen.getByText('Simulée sur votre toit pour une année moyenne à Casablanca. '
        + 'Les montants figurent dans le devis.')).toBeInTheDocument()
      expect(screen.getByTestId('cal-vue-client').textContent).not.toMatch(/Simulation à jour|Estimation de la pose/)
    }
  })

  it('ACAL1837 (D-ACAL-419) — la pilule ne dit « Simulation à jour » ni « Estimation de la pose » dans aucun état servi', async () => {
    const { tuilesClient } = await tuilesAvecMoteur()
    const document = { zones: [ZONE_POSE] }
    const incomplet = { ...SIMULE, production: { ...SIMULE.production, total: { ...SIMULE.production.total, complete: false } } }
    const etats = { simule: SIMULE, perime: PERIME, jamais: JAMAIS, incomplet }
    for (const [nom, resultat] of Object.entries(etats)) {
      const kwh = tuilesClient(document, resultat, CONCEPTION).find((t) => t.cle === 'kwh')
      expect(kwh?.etiquette, `état ${nom}`).toBe('Estimation')
    }
  })

  /* La part « de votre consommation » : celle que l'atelier dit pour le même calepinage, lue par les mêmes sélecteurs
     (`partServie`, `partDeLaConceptionDite`, `partDAutreTaille`) ; tue sinon, jamais un ratio. Le cas du rejeu (simulation à
     jour SANS courbe horaire : `taux_couverture` null et son motif servi) n'a pas de variante au contrat : il se dérive de
     l'exemple en ne changeant que ces deux clés. */
  const SANS_COURBE = { ...SIMULE, autoconsommation: { ...SIMULE.autoconsommation, taux_couverture: null,
    motif_absence: 'Aucune courbe horaire (consommation ou production) n’est disponible.' } }
  const PART_SIMULEE = `${Math.round(SIMULE.autoconsommation.taux_couverture * 100)} %`

  it('tuilesClient : simulation à jour ⇒ SA part (celle de la tuile « De la consommation ») ; non servie ⇒ aucune part', async () => {
    const { tuilesClient } = await tuilesAvecMoteur()
    const document = { zones: [ZONE_POSE] }
    const couverture = (r, c = CONCEPTION) => tuilesClient(document, r, c).find((t) => t.cle === 'couverture')
    expect(`${CONCEPTION.couverture_pct.valeur} %`).not.toBe(PART_SIMULEE) // deux parts servies différentes
    expect(couverture(SIMULE).valeur).toBe(PART_SIMULEE)
    expect(couverture(SIMULE, null).valeur).toBe(PART_SIMULEE) // la part de la simulation ne dépend pas du bloc `chiffrage`
    // le rejeu : l'atelier dit « — » et le motif ⇒ la vue ne montre aucune part, ni celle de la conception
    expect(couverture(SANS_COURBE)).toBeUndefined()
    expect(tuilesClient(document, SANS_COURBE, CONCEPTION).map((t) => t.valeur).join(' ')).not.toMatch(/%/)
    // la conception servie avec le résultat : même taille ⇒ la part ; autre taille ⇒ l'atelier dit la phrase des tailles, la vue tait
    const conception = exempleContrat('calepinage', 'calepinage_resultat', 'acal2015_conception')
    expect(couverture({ ...SIMULE, conception }).valeur).toBe(PART_SIMULEE)
    expect(couverture({ ...SIMULE, conception: { ...conception, puissance_kwc: 21.6 } })).toBeUndefined()
    // Lot 69 (D-ACAL-310) — sans simulation à jour : jamais simulée ⇒ la part de la conception (devis SANS batterie : la grandeur
    // que la simulation sert), tue quand la simulation la dit non calculée ; périmée ⇒ aucune part, jamais celle d'avant.
    expect(CONCEPTION.economie_annee1_mad.option).toBe('sans_batterie')
    expect(couverture(JAMAIS).valeur).toBe(`${CONCEPTION.couverture_pct.valeur} %`)
    expect(couverture({ ...JAMAIS, autoconsommation: SANS_COURBE.autoconsommation })).toBeUndefined()
    expect(couverture(PERIME)).toBeUndefined()
    expect(couverture({ ...SANS_COURBE, simulation_perimee: true })).toBeUndefined()
  })

  it('P94-02 — batterie du devis non simulée : la part servie garde son chiffre et dit « sans la batterie du devis »', async () => {
    const { tuilesClient } = await tuilesAvecMoteur()
    const libelle = (resultat) => tuilesClient({ zones: [ZONE_POSE] }, resultat, CONCEPTION).find((t) => t.cle === 'couverture')
    const batterie_du_devis_non_simulee = exempleContrat('calepinage', 'calepinage_resultat', 'batterie_du_devis_non_simulee')
    expect(libelle(SIMULE)).toEqual(expect.objectContaining({ valeur: PART_SIMULEE, libelle: 'de votre consommation' }))
    expect(libelle({ ...SIMULE, batterie_du_devis_non_simulee })).toEqual(expect.objectContaining({
      valeur: PART_SIMULEE, libelle: 'de votre consommation, sans la batterie du devis' }))
  })

  /* Lot 69 (D-ACAL-310) — UNE règle d'ordre, deux écrans : la page hôte relaie à l'outil ce que `partDeLaConsommation` dit (même
     chaîne que `ToitureDesign.jsx`), l'outil le peint (`couvertureServie`, arrondi de la carte), la vue client le lit. Même jeu
     (exemples du contrat ; la part simulée de 53 % et la conception à 100 % avec batterie dérivées en ne changeant que ces clés). */
  it('lot 69 — conception 100 % avec batterie + simulation 53 % ⇒ partout 53 % ; sans simulation : « — » et « simulation à lancer »', async () => {
    const helpers = await import('./vueClient.helpers')
    const moteur = await helpers.chargerMoteur()
    const { chiffrageAvecSimulation, consommationFraiche, p50Frais } = await import('../atelier/simulationFraiche')
    const { couvertureServie } = await import('@roofpro/affichageErp')
    const document = { zones: [ZONE_POSE] }
    const AVEC = { ...CONCEPTION, couverture_pct: { ...CONCEPTION.couverture_pct, valeur: 100 },
      economie_annee1_mad: { ...CONCEPTION.economie_annee1_mad, option: 'avec_batterie' } }
    const SIM53 = { ...SIMULE, autoconsommation: { ...SIMULE.autoconsommation, taux_couverture: 0.53 } }
    const relais = (resultat, chiffrage) => {
      const kwc = resultat?.pose?.kwc ?? null
      const part = helpers.partDeLaConsommation(resultat, chiffrage, moteur, kwc)
      return chiffrageAvecSimulation(chiffrage, p50Frais(resultat), null, kwc, null, {
        couverture: part.source === 'simulation' ? part.taux : null, consommation: consommationFraiche(resultat),
        conceptionDite: part.source === 'conception' && part.taux != null, repondu: resultat != null })
    }
    const outil = (resultat, chiffrage) => {
      const pct = couvertureServie(relais(resultat, chiffrage), SIMULE.pose.kwc)
      return pct == null ? '—' : `${Math.round(pct)} %`
    }
    const vue = (resultat, chiffrage) => helpers.tuilesClient(document, resultat, chiffrage, moteur).find((t) => t.cle === 'couverture')
    expect(outil(SIM53, AVEC)).toBe('53 %')
    expect(vue(SIM53, AVEC).valeur).toBe('53 %')
    for (const c of [CONCEPTION, AVEC]) {
      expect(outil(SIMULE, c)).toBe(PART_SIMULEE)
      expect(vue(SIMULE, c).valeur).toBe(PART_SIMULEE)
    }
    // jamais simulée, devis sans batterie : la part de la conception des deux côtés
    expect(outil(JAMAIS, CONCEPTION)).toBe(`${CONCEPTION.couverture_pct.valeur} %`)
    expect(vue(JAMAIS, CONCEPTION).valeur).toBe(`${CONCEPTION.couverture_pct.valeur} %`)
    // jamais simulée, devis avec batterie : autre grandeur ⇒ « — » à l'outil, « — » et « simulation à lancer » devant le client
    expect(outil(JAMAIS, AVEC)).toBe('—')
    expect(vue(JAMAIS, AVEC)).toEqual(expect.objectContaining({ valeur: '—', libelle: helpers.PART_A_SIMULER }))
    // périmée ⇒ aucune part ; `resultat/` sans réponse ⇒ « — » à l'outil
    expect(outil(PERIME, CONCEPTION)).toBe('—')
    expect(vue(PERIME, CONCEPTION)).toBeUndefined()
    expect(outil(null, CONCEPTION)).toBe('—')
  })

  it('à l’écran : la part de la simulation ; le cas du rejeu (aucune courbe horaire) n’affiche aucune part', async () => {
    api.layout.mockResolvedValue({ data: { roof_layout: { zones: [ZONE_POSE] }, empreinte_document: 'e' } })
    api.designContext.mockResolvedValue(contexteAvec(CONCEPTION))
    api.resultat.mockResolvedValue({ data: SIMULE })
    rendre()
    await waitFor(() => expect(screen.getByTestId('client-tuile-couverture')).toHaveTextContent(PART_SIMULEE))
    cleanup()
    oublierLecturesServies()
    api.resultat.mockResolvedValue({ data: SANS_COURBE })
    rendre()
    await waitFor(() => expect(screen.getByTestId('client-tuile-kwh')).toBeInTheDocument())
    expect(screen.queryByTestId('client-tuile-couverture')).toBeNull()
    expect(screen.getByTestId('cal-vue-client').textContent).not.toMatch(/\d\s?%/)
  })

  /* Lot 50 (rejeu 19) — ACAL1602 / ACAL1912 : un panneau posé n'est raccordé à aucune chaîne, le P50 ne le compte pas.
     L'écran disait « 15 panneaux » à côté d'une production de 14 sans le dire ; il dit maintenant la phrase de l'étape
     Résultats (`productionComptee`, clé servie `panneaux_non_raccordes`), et rien sans la clé. */
  it('ACAL1602 — une production comptée sur une partie des panneaux posés le dit, comme l’étape Résultats', async () => {
    const NON_RACCORDES = exempleContrat('calepinage', 'calepinage_resultat', 'acal1623_non_raccordes')
    const RACCORDE_EN_PARTIE = { ...SIMULE, panneaux_non_raccordes: NON_RACCORDES.panneaux_non_raccordes,
      production: { ...SIMULE.production, hors_chaine: NON_RACCORDES.production.hors_chaine,
        total: { ...SIMULE.production.total, kwc: 5.76 } } }
    api.layout.mockResolvedValue({ data: { roof_layout: { zones: [ZONE_POSE] }, empreinte_document: 'e' } })
    api.designContext.mockResolvedValue(contexteAvec(CONCEPTION))
    for (const [resultat, attendu] of [[RACCORDE_EN_PARTIE, 'Production comptée sur 8 des 12 panneaux posés (5,76 kWc sur 8,64 kWc).'], [SIMULE, null]]) {
      cleanup(); oublierLecturesServies()
      api.resultat.mockResolvedValue({ data: resultat })
      rendre()
      await waitFor(() => expect(screen.getByTestId('client-tuile-kwh')).toBeInTheDocument())
      expect(chiffreDe(screen.getByTestId('client-tuile-kwh').querySelector('.cal-client-marine-gros').textContent)).toBe(P50)
      expect(screen.getByTestId('client-tuile-panneaux')).toHaveTextContent('12')
      if (attendu) expect(screen.getByTestId('client-mention-comptee')).toHaveTextContent(attendu)
      else expect(screen.queryByTestId('client-mention-comptee')).toBeNull()
    }
  })

  /* ACAL2023 (D-ACAL-275, replay 20) — devis ENVOYÉ : son chiffre ne bouge pas ; l'écran dit en une phrase pourquoi la pose
     en donne un autre (les panneaux raccordés), avec les seules clés servies ; devis brouillon (`recu` faux) : rien. */
  it('ACAL2023 — devis envoyé : une phrase dit pourquoi la pose actuelle en donne un autre chiffre', async () => {
    const NON_RACCORDES = exempleContrat('calepinage', 'calepinage_resultat', 'acal1623_non_raccordes')
    const ECART = exempleContrat('calepinage', 'calepinage_resultat', 'exemple_ecart_devis').ecart_devis
    const base = { ...SIMULE, panneaux_non_raccordes: NON_RACCORDES.panneaux_non_raccordes,
      production: { ...SIMULE.production, hors_chaine: NON_RACCORDES.production.hors_chaine,
        total: { ...SIMULE.production.total, kwc: 5.76 } } }
    const p50 = Math.round(SIMULE.production.total.p50_kwh)
    const devis = Math.round(ECART.production_devis_kwh)
    const fr = (n) => n.toLocaleString('fr-FR').replace(/\s/g, ' ')
    api.layout.mockResolvedValue({ data: { roof_layout: { zones: [ZONE_POSE] }, empreinte_document: 'e' } })
    api.designContext.mockResolvedValue(contexteAvec(CONCEPTION))
    for (const [ecart, attendu] of [[ECART, true], [{ ...ECART, recu: false }, false]]) {
      cleanup(); oublierLecturesServies()
      api.resultat.mockResolvedValue({ data: { ...base, ecart_devis: ecart } })
      rendre()
      await waitFor(() => expect(screen.getByTestId('client-tuile-kwh')).toBeInTheDocument())
      expect(chiffreDe(screen.getByTestId('client-tuile-kwh').querySelector('.cal-client-marine-gros').textContent)).toBe(P50)
      const phrase = screen.queryByTestId('client-mention-devis-envoye')
      if (!attendu) { expect(phrase).toBeNull(); continue }
      expect(phrase.textContent.replace(/\s/g, ' ')).toBe(
        `Le devis envoyé annonce ${fr(devis)} kWh/an ; la pose actuelle en donne ${fr(p50)} : 8 panneaux sur 12 sont raccordés.`)
      expect(phrase.textContent).not.toMatch(/_|ecart|production_devis/)
    }
  })
})

/* ACAL1837 — « Montrer au client » au téléphone sur sa maquette v2 : l'attente présentable, la carte bleu nuit,
   le pied (chevron, partage). Aucun chiffre ni prix de plus : seules les données servies. */
describe('ACAL1837 — le téléphone sur sa maquette v2', () => {
  it('ACAL1837 — le chunk de l’atelier tarde (repli du Suspense) : le même état d’attente, un ciel et une silhouette, aucun plan technique', async () => {
    // Le chunk de l'atelier ne se résout jamais : c'est le repli du Suspense (VueClient2D, état « attente ») qui est à l'écran.
    vi.doMock('../../../pages/ventes/ToitureDesign', () => new Promise(() => {}))
    onTestFinished(() => { vi.doUnmock('../../../pages/ventes/ToitureDesign') })
    rendre({ webgl: true })
    const scene = await screen.findByTestId('client-scene')
    expect(within(scene).getByTestId('client-attente')).toBeInTheDocument()
    expect(screen.queryByTestId('client-plan')).toBeNull()
    expect(screen.getByTestId('client-voir-3d')).toHaveTextContent('La vue 3D se prépare…')
  })

  it('en attente de la 3D : un ciel et une silhouette, aucun plan technique ; le plan dessus revient à l’échec', async () => {
    const modePresentation = vi.fn(() => true) // jamais « prête » : la vue de trois quarts n'est pas posée
    reinitialiserBoot({ appliquerVue: vi.fn(), modePresentation, cadrerToit: vi.fn(() => true) })
    rendre({ webgl: true })
    await screen.findByTestId('client-soleil', {}, ATTENTE_ATELIER)
    expect(screen.getByTestId('client-repli-2d')).toBeInTheDocument()
    expect(within(screen.getByTestId('client-repli-2d')).getByTestId('client-attente')).toBeInTheDocument()
    expect(screen.queryByTestId('client-plan')).toBeNull()
    expect(screen.getByTestId('client-voir-3d')).toHaveTextContent('La vue 3D se prépare…')
  })

  // R82 O6 — au téléphone, pendant l'attente de la 3D le pied d'actions flottait au milieu de l'écran (sous la scène de 464 px,
  // la feuille vide ne prenant que sa hauteur) puis sautait de 256 px quand les chiffres arrivaient. La feuille prend
  // maintenant TOUT le reste de la colonne : le pied est au bas de l'écran dès l'attente, avec ou sans chiffres.
  it('R82 O6 — au téléphone, la feuille remplit la colonne : le pied reste en bas, il ne saute pas à l’arrivée des chiffres', async () => {
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = ['49-jetons-v2.css', '50-coque-atelier.css', '56-coque-responsive.css']
      .map((f) => readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${f}`, 'utf8')).join('\n')
    document.head.appendChild(style)
    try {
      rendre()
      const corps = await waitFor(() => {
        const c = document.querySelector('.cal-tel > .cal-client-corps')
        expect(c).not.toBeNull()
        return c
      })
      const tel = corps.parentElement
      expect(getComputedStyle(tel).display).toBe('flex')
      expect(getComputedStyle(tel).flexDirection).toBe('column')
      expect(getComputedStyle(corps).flexGrow).toBe('1')
      expect(corps.nextElementSibling).toHaveClass('cal-tel-pied')
    } finally {
      style.remove()
    }
  })

  it('sans WebGL (aucune 3D à attendre) : le plan dessus du toit enregistré, pas la silhouette', async () => {
    rendre({ webgl: false })
    expect(await screen.findByTestId('client-plan')).toBeInTheDocument()
    expect(screen.queryByTestId('client-attente')).toBeNull()
  })

  it('sans WebGL : le repli 2D garde le ciel et le soleil de la maquette, DERRIÈRE le plan dessus, sans chiffre ni image', async () => {
    rendre({ webgl: false })
    const plan = await screen.findByTestId('client-plan')
    const scene = screen.getByTestId('client-scene')
    const decor = within(scene).getByTestId('client-ciel')
    expect(within(decor).getByTestId('client-decor-soleil')).toBeInTheDocument()
    expect(within(decor).getByTestId('client-decor-arbre-droit')).toBeInTheDocument()
    expect(scene.firstElementChild).toBe(decor) // premier de la scène (z-index -1 en CSS) : jamais par-dessus le toit
    expect(decor.compareDocumentPosition(plan) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(decor.textContent).toBe('') // du dessin seulement : aucun texte, aucun chiffre
    expect(decor.querySelector('img, image, [src], [href]')).toBeNull() // SVG en ligne, aucune ressource à charger
  })

  it('la carte bleu nuit groupe les chiffres : production en grand + pilule (le mot de l’atelier), panneaux, couverture ; la mention est SOUS la carte', async () => {
    rendre()
    await waitFor(() => expect(chiffres()).toHaveLength(3))
    const carte = screen.getByTestId('client-tuiles')
    expect(carte).toHaveAttribute('aria-label', 'Votre installation en trois chiffres')
    expect(carte.querySelector('.cal-client-pilule')).toHaveTextContent(/^Estimation$/)
    expect(carte.querySelector('.cal-client-marine-unite')).toHaveTextContent(/^kWh la première année$/)
    expect(carte.querySelectorAll('.cal-client-marine-grille [data-testid^="client-tuile-"]')).toHaveLength(2)
    expect(carte.querySelector('.cal-client-marine-sur')).toBeNull() // le sur-titre est celui du bureau
    const mention = screen.getByText('Simulée sur votre toit. Les montants figurent dans le devis.')
    expect(carte.contains(mention)).toBe(false)
  })

  it('la puce porte le pictogramme maison ; le pied : chevron « Retour au relevé » + « Envoyer le lien » dit pourquoi il est grisé, en entier', async () => {
    const ctx = contexteAvec(CHIFFRAGE)
    ctx.data.calepinage.devis_lie = null
    api.designContext.mockResolvedValue(ctx)
    rendre(undefined, { pathname: '/calepinage/7/client', state: { depuis: 'releve' } })
    expect(await screen.findByTestId('client-projet')).toHaveTextContent('Villa Bennani')
    expect(screen.getByTestId('client-projet').querySelector('.cal-client-puce-icone svg')).not.toBeNull()
    expect(screen.getByTestId('client-retour-releve').querySelector('svg')).not.toBeNull()
    expect(screen.getByTestId('client-envoyer-lien').querySelector('svg')).not.toBeNull()
    await waitFor(() => expect(screen.getByTestId('client-lien-raison').textContent)
      .toBe('Aucun devis n’est lié à ce calepinage : le lien de la page client se crée avec le devis.'))
  })

  it('la feuille : rayon 26, carte nuit 22, conseil de geste 32 px, boutons du pied 54 et 56 px de rayon 15 — lus dans la feuille de style', async () => {
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = ['49-jetons-v2.css', '50-coque-atelier.css', '56-coque-responsive.css']
      .map((f) => readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${f}`, 'utf8')).join('\n')
    document.head.appendChild(style)
    try {
      rendre()
      await waitFor(() => expect(chiffres()).toHaveLength(3))
      expect(getComputedStyle(document.querySelector('.cal-client-corps')).borderRadius).toBe('26px 26px 0 0')
      expect(getComputedStyle(screen.getByTestId('client-tuiles')).borderRadius).toBe('var(--cal-rayon-carte)')
      expect(getComputedStyle(screen.getByTestId('client-envoyer-lien')).height).toBe('54px')
      expect(getComputedStyle(screen.getByTestId('client-envoyer-lien')).borderRadius).toBe('15px')
      expect(getComputedStyle(screen.getByTestId('client-retour-atelier')).height).toBe('56px')
    } finally {
      style.remove()
    }
  })

  it('ACAL1314 — sans devis lié, la raison est DANS le bouton grisé (la feuille ne remonte plus) ; lot 40 — une raison dite après le geste garde ses 16 px sous le pied', async () => {
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = ['49-jetons-v2.css', '50-coque-atelier.css', '56-coque-responsive.css']
      .map((f) => readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${f}`, 'utf8')).join('\n')
    document.head.appendChild(style)
    try {
      const ctx = contexteAvec(CHIFFRAGE)
      ctx.data.calepinage.devis_lie = null
      api.designContext.mockResolvedValue(ctx)
      rendre()
      const raison = await screen.findByTestId('client-lien-raison')
      expect(raison.closest('.cal-tel')).not.toBeNull()
      await waitFor(() => expect(screen.getByTestId('client-lien-raison-courte')).toHaveTextContent('Aucun devis lié'))
      expect(raison).toHaveClass('sr-only') // la phrase entière : lecteur d'écran et info-bulle
      const bouton = screen.getByTestId('client-envoyer-lien')
      expect(bouton).toHaveAccessibleName('Envoyer le lien')
      expect(bouton).toHaveAccessibleDescription(/Aucun devis n’est lié/)
      expect(bouton.title).toBe(raison.textContent)
      // Rejeu lot 40 — la vue 3D (HabillageClient) pose le pied dans la coque de présentation, hors `.cal-tel` :
      // la note y garde aussi ses 16 px (le rejeu lisait `0 4px`, la règle de `.cal-client-mention`).
      const coque = document.createElement('div')
      coque.className = 'cal-coque'
      coque.setAttribute('data-presentation', '1')
      const note = document.createElement('p')
      note.className = 'cal-client-mention cal-client-raison'
      coque.appendChild(note)
      document.body.appendChild(coque)
      expect(getComputedStyle(note).paddingLeft).toBe('16px')
      expect(getComputedStyle(note).paddingRight).toBe('16px')
      expect(getComputedStyle(note).backgroundColor).toBe('var(--cal-surface)')
      coque.remove()
    } finally {
      style.remove()
    }
  })
})

/* T4-X8-007 — « Retour » ramène là d'où l'on vient, et le dit : du relevé → « Retour au relevé » ; de l'atelier ou d'une
   adresse ouverte directement → « Retour à l'atelier ». Au téléphone comme au bureau. */
describe('T4-X8-007 — le retour de la vue client', () => {
  const origines = [
    ['venue du relevé', { pathname: '/calepinage/7/client', state: { depuis: 'releve' } }, 'client-retour-releve', 'Retour au relevé', '/calepinage/7/releve'],
    ['venue de l’atelier', { pathname: '/calepinage/7/client', state: { depuis: 'atelier' } }, 'client-retour-atelier', 'Retour à l’atelier', '/calepinage/7'],
    ['adresse directe', '/calepinage/7/client', 'client-retour-atelier', 'Retour à l’atelier', '/calepinage/7'],
  ]
  for (const [nom, entree, testId, libelle, cible] of origines) {
    for (const bureau of [false, true]) {
      it(`${nom}, ${bureau ? 'au bureau' : 'au téléphone'} : « ${libelle} » → ${cible}`, async () => {
        if (bureau) auBureau()
        rendre(undefined, entree)
        const retour = await screen.findByTestId(testId)
        expect(retour).toHaveTextContent(libelle)
        expect(retour.getAttribute('href')).toBe(cible)
        expect(screen.getAllByRole('link', { name: /^Retour/ })).toHaveLength(1)
      })
    }
  }

  it('ACAL1319 — « Retour au relevé » rend au relevé son origine (la page devis), pour que « Terminer » y revienne', async () => {
    const Vue = () => <div data-testid="etat-releve">{String(useLocation().state?.depuis)}</div>
    render(
      <MemoryRouter initialEntries={[{ pathname: '/calepinage/7/client', state: { depuis: 'releve', origine: '/ventes/devis/3/design' } }]}>
        <Routes>
          <Route path="/calepinage/:id/client" element={<VueClient webgl={false} />} />
          <Route path="/calepinage/:id/releve" element={<Vue />} />
        </Routes>
      </MemoryRouter>,
    )
    fireEvent.click(await screen.findByTestId('client-retour-releve'))
    expect(await screen.findByTestId('etat-releve')).toHaveTextContent('/ventes/devis/3/design')
  })
})

/* ACAL1838 — « Montrer au client » au BUREAU (≥ 1024 px, maquette Presentation) : mêmes pièces, autre disposition ; le pied
   mène à l'atelier ; la carte héros porte son sur-titre et la mention ; la barre du soleil a ses repères ; aucun prix. */
describe('ACAL1838 — le grand écran sur sa maquette v2', () => {
  it('au bureau, le pied mène à l’atelier (« Retour à l’atelier »), jamais au relevé ; sans devis lié, « Envoyer le lien » reste grisé et dit pourquoi', async () => {
    auBureau()
    const ctx = contexteAvec(CHIFFRAGE)
    ctx.data.calepinage.devis_lie = null
    api.designContext.mockResolvedValue(ctx)
    rendre()
    await screen.findByTestId('client-lien-raison')
    const retour = await screen.findByTestId('client-retour-atelier')
    expect(retour).toHaveTextContent('Retour à l’atelier')
    expect(retour.getAttribute('href')).toBe('/calepinage/7')
    expect(screen.queryByTestId('client-retour-releve')).toBeNull()
    expect(screen.getByTestId('cal-vue-client').textContent).not.toMatch(/Retour au relevé/)
    expect(screen.getByTestId('client-envoyer-lien')).toBeDisabled()
    expect(screen.getByTestId('client-lien-raison')).toBeInTheDocument()
  })

  it('la carte héros : « Votre toit produirait », la production, les chiffres servis et la mention DANS la carte ; aucun prix', async () => {
    auBureau()
    rendre()
    await waitFor(() => expect(chiffres()).toHaveLength(3))
    const carte = screen.getByTestId('client-tuiles')
    expect(carte.querySelector('.cal-client-marine-sur')).toHaveTextContent('Votre toit produirait')
    expect(carte.querySelector('.cal-client-marine-gros')).toHaveTextContent(/^11.480$/)
    expect(carte).toHaveTextContent('Simulée sur votre toit. Les montants figurent dans le devis.')
    expect(carte.textContent).not.toMatch(/MAD|DH\b|€|prix|marge|achat/i)
    expect(screen.getByTestId('cal-vue-client').textContent).not.toMatch(/MAD|DH\b|€|prix|marge|achat/i)
  })

  it('la barre du soleil : « Soleil », l’heure, des repères de la borne basse à la borne haute SERVIES, Hiver | Été ; le conseil dit « Glissez pour tourner autour »', async () => {
    auBureau()
    let prete = null
    const modePresentation = vi.fn((actif, vue) => { if (actif) prete = vue.surPrete; return actif })
    reinitialiserBoot({ appliquerVue: vi.fn(), modePresentation, cadrerToit: vi.fn(() => true) })
    rendre({ webgl: true })
    const lecteur = await screen.findByTestId('client-soleil', {}, ATTENTE_ATELIER)
    expect(within(lecteur).getByText('Soleil')).toBeInTheDocument()
    const reperes = [...lecteur.querySelectorAll('.cal-client-soleil-reperes span')].map((s) => s.textContent)
    expect(reperes).toEqual(['6 h', '9 h', '12 h', '15 h', '18 h'])
    expect(within(lecteur).getByRole('button', { name: 'Hiver' })).toBeInTheDocument()
    act(() => prete())
    expect(await screen.findByTestId('client-aide-geste')).toHaveTextContent(/^Glissez pour tourner autour$/)
    expect(await screen.findByTestId('client-retour-atelier')).toBeInTheDocument()
  })
})

describe('ACAL1353 — la vue client n’importe plus le moteur du toit statiquement', () => {
  it('échec du chargement : le hook dit l’échec (plan 2D des pans seul), « Réessayer » relance et le moteur arrive', async () => {
    const { useMoteurToit, planDessus } = await import('./vueClient.helpers')
    const { renderHook } = await import('@testing-library/react')
    const moteurSimule = { modulesDuDocument: () => [], memeTaille: () => true }
    const charger = vi.fn().mockRejectedValueOnce(new Error('chunk perdu')).mockResolvedValue(moteurSimule)
    const { result } = renderHook(() => useMoteurToit(charger))
    await waitFor(() => expect(result.current.echec).toBe(true))
    expect(result.current.moteur).toBeNull()
    expect(planDessus({ zones: [ZONE] }, result.current.moteur).sansModules).toBe(true)
    act(() => result.current.reessayer())
    await waitFor(() => expect(result.current.moteur).toBe(moteurSimule))
    expect(result.current.echec).toBe(false)
    expect(charger).toHaveBeenCalledTimes(2)
  })

  /** `window.location.reload` simulé le temps du test (jsdom ne le rend pas espionnable). */
  const simulerRechargement = () => {
    const origine = window.location
    const reload = vi.fn()
    Object.defineProperty(window, 'location', { configurable: true, value: { ...origine, reload } })
    onTestFinished(() => Object.defineProperty(window, 'location', { configurable: true, value: origine }))
    return reload
  }
  const moteurPerdu = () => Promise.reject(new Error('chunk roof-tool perdu'))

  it('échec du moteur, téléphone SANS WebGL : l’écran le dit et « Réessayer » recharge la page', async () => {
    const reload = simulerRechargement()
    rendre({ webgl: false, chargerMoteur: moteurPerdu })
    const avis = await screen.findByTestId('cal-client-moteur-echec')
    expect(avis).toHaveTextContent('Les panneaux n’ont pas pu s’afficher.')
    expect(screen.getByTestId('client-voir-3d')).toHaveTextContent('Vue de dessus')
    fireEvent.click(within(avis).getByRole('button', { name: 'Réessayer' }))
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('échec du moteur, vue 3D (présentation) : le même avis, « Réessayer » recharge la page', async () => {
    reinitialiserBoot({ appliquerVue: vi.fn() })
    rendre({ webgl: true, chargerMoteur: moteurPerdu })
    await screen.findByTestId('client-soleil', {}, ATTENTE_ATELIER)
    const reload = simulerRechargement() // après le démarrage : l'atelier lit window.location
    const avis = await screen.findByTestId('cal-client-moteur-echec', {}, ATTENTE_ATELIER)
    expect(avis.closest('[data-testid="cal-vue-client"]')).not.toBeNull()
    fireEvent.click(within(avis).getByRole('button', { name: 'Réessayer' }))
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('moteur chargé : aucun avis d’échec', async () => {
    rendre({ webgl: false, chargerMoteur: () => Promise.resolve({ modulesDuDocument: () => [], memeTaille: () => true }) })
    await screen.findByTestId('client-voir-3d')
    await act(async () => {})
    expect(screen.queryByTestId('cal-client-moteur-echec')).toBeNull()
  })

  it('un pan dont le module est introuvable : le plan garde le motif du moteur et le dit sous le dessin', async () => {
    const { planDessus } = await import('./vueClient.helpers')
    const { PlanDessus } = await import('./partiesClient')
    const motif = "le panneau posé n'est plus au catalogue : choisissez-le de nouveau à l'étape Panneaux"
    const moteur = { modulesDuDocument: () => [{ panId: 'z', quads: [], motif }, { panId: 'y', quads: [], motif }], memeTaille: () => true }
    const plan = planDessus({ zones: [ZONE] }, moteur)
    expect(plan.modules).toEqual([])
    expect(plan.motifs).toEqual([motif])
    render(<PlanDessus plan={plan} />)
    expect(screen.getByTestId('client-plan-motif')).toHaveTextContent(/^Le panneau posé n'est plus au catalogue/)
    cleanup()
    render(<PlanDessus plan={planDessus({ zones: [ZONE] }, { modulesDuDocument: () => [], memeTaille: () => true })} />)
    expect(screen.queryByTestId('client-plan-motif')).toBeNull()
  })

  it('sans moteur : le plan 2D des pans seul (aucun module deviné) et des tuiles sans production de la conception ni part', async () => {
    const { planDessus, tuilesClient } = await import('./vueClient.helpers')
    const document = { zones: [ZONE] }
    const plan = planDessus(document)
    expect(plan.pans).toHaveLength(1)
    expect(plan.modules).toEqual([])
    expect(plan.sansModules).toBe(true)
    const perimee = { ...RESULTAT, simulation_perimee: true }
    expect(tuilesClient(document, perimee, CHIFFRAGE).map((t) => t.cle)).toEqual(['panneaux', 'kwc'])
    // lot 23 — le P50 d'une simulation à jour de CETTE pose n'a pas de taille à vérifier : il se montre sans moteur, avec SA part
    // (aucune conception servie avec le résultat : l'atelier dit le taux, sans phrase de tailles)
    const sansMoteur = tuilesClient(document, RESULTAT, CHIFFRAGE)
    expect(sansMoteur.map((t) => t.cle)).toEqual(['panneaux', 'kwh', 'couverture'])
    expect(sansMoteur[2].valeur).toBe(`${Math.round(RESULTAT.autoconsommation.taux_couverture * 100)} %`)
    // une conception servie avec le résultat : sa taille est invérifiable sans le prédicat ⇒ la part est tue, le P50 reste
    const conception = exempleContrat('calepinage', 'calepinage_resultat', 'acal2015_conception')
    expect(tuilesClient(document, { ...RESULTAT, conception }, CHIFFRAGE).map((t) => t.cle)).toEqual(['panneaux', 'kwh'])
  })

  // DERNIER TEST DU FICHIER, à garder dernier : `vi.resetModules()` vide le registre des modules — un test d'atelier joué après
  // chargerait un ToitureDesign NEUF, que le harnais (`reinitialiserBoot`, instance d'avant) ne pilote plus.
  it('le graphe de la vue client n’évalue pas le moteur du toit tant qu’on ne le demande pas ; chargerMoteur() l’évalue une fois', async () => {
    // Un graphe neuf, où chaque ÉVALUATION des deux modules du moteur du toit est comptée (le vrai module est rendu tel quel).
    vi.resetModules()
    const evaluationsMoteur = { geo: 0, taille: 0 }
    vi.doMock('@roofpro/modulesGeo', async (importOriginal) => { evaluationsMoteur.geo += 1; return importOriginal() })
    vi.doMock('@roofpro/tailleConception', async (importOriginal) => { evaluationsMoteur.taille += 1; return importOriginal() })
    onTestFinished(() => { vi.doUnmock('@roofpro/modulesGeo'); vi.doUnmock('@roofpro/tailleConception') })
    await import('./VueClient')
    const { chargerMoteur } = await import('./vueClient.helpers')
    expect(evaluationsMoteur).toEqual({ geo: 0, taille: 0 })
    const moteur = await chargerMoteur()
    expect(evaluationsMoteur).toEqual({ geo: 1, taille: 1 })
    expect(typeof moteur.modulesDuDocument).toBe('function')
    expect(typeof moteur.memeTaille).toBe('function')
    await chargerMoteur() // mis en cache : aucune seconde évaluation
    expect(evaluationsMoteur).toEqual({ geo: 1, taille: 1 })
  })
})

describe('Vue client — « Envoyer le lien » selon le droit (D-ACAL-106)', () => {
  it('sans `calepinage_gerer` (Technicien) ni le bouton ni sa raison ; avec, le bouton désactivé et sa raison', async () => {
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    const boutique = (permissions) => configureStore({ reducer: { auth: (s = { role: 'technicien', permissions }) => s } })
    const { PiedClient, TuilesClient } = await import('./partiesClient')
    const monter = (permissions) => render(
      <Provider store={boutique(permissions)}>
        <MemoryRouter><PiedClient id={7} /><TuilesClient tuiles={[]} ville="" /></MemoryRouter>
      </Provider>,
    )
    const { unmount } = monter(['calepinage_voir'])
    expect(screen.queryByTestId('client-envoyer-lien')).toBeNull()
    expect(screen.queryByTestId('client-lien-raison')).toBeNull()
    unmount()
    monter(['calepinage_voir', 'calepinage_gerer'])
    expect(screen.getByTestId('client-envoyer-lien')).toBeDisabled()
    expect(screen.getByTestId('client-lien-raison')).toBeInTheDocument()
  })
})

describe('ACAL1837 — la mention des montants sans kWh servi', () => {
  it('sans tuile de production, des panneaux et des kWc seuls disent quand même que les montants figurent dans le devis', async () => {
    const { TuilesClient } = await import('./partiesClient')
    render(<TuilesClient tuiles={[{ cle: 'panneaux', valeur: '12', libelle: 'panneaux' }, { cle: 'kwc', valeur: '6,60', libelle: 'kWc de puissance' }]} ville="" />)
    expect(screen.getByTestId('client-mention-montants')).toHaveTextContent('Les montants figurent dans le devis.')
  })
  it('avec une production servie, la mention existante reste seule (jamais deux fois la phrase)', async () => {
    const { TuilesClient } = await import('./partiesClient')
    render(<TuilesClient tuiles={[{ cle: 'kwh', valeur: '9 000', libelle: 'kWh la première année', nature: 'simulation' }]} ville="" />)
    expect(screen.queryByTestId('client-mention-montants')).toBeNull()
    expect(screen.getAllByText(/Les montants figurent dans le devis/)).toHaveLength(1)
  })
})

describe('L93 — « Les montants figurent dans le devis » seulement une fois le devis trouvé', () => {
  it('pendant la recherche du devis : rien n’est affirmé ; devis trouvé : la phrase ; aucun devis : jamais', async () => {
    let repondre
    api.designContext.mockReturnValue(new Promise((r) => { repondre = r }))
    const servi = contexteAvec(CHIFFRAGE)
    rendre()
    await waitFor(() => expect(screen.getByTestId('client-lien-raison-courte')).toHaveTextContent('Recherche du devis…'))
    await screen.findByTestId('client-tuiles')
    expect(document.body.textContent).not.toContain('montants figurent dans le devis')
    await act(async () => { repondre(servi) })
    expect(await screen.findByText(/Les montants figurent dans le devis\./)).toBeInTheDocument()
  })
})

/* R5D-N1 — téléphone en PAYSAGE (844 × 390) : deux colonnes, la scène à gauche, la feuille défilante à droite. Les règles du bloc
   (orientation: landscape) sont lues dans la feuille et appliquées par `matches` (jsdom ne lit pas les requêtes de média). */
describe('R5D-N1 — vue client en paysage court', () => {
  it('la scène prend la colonne de gauche sur toute la hauteur ; la feuille des chiffres défile à droite, le pied dessous', async () => {
    const { readFileSync } = await import('node:fs')
    const source = document.createElement('style')
    source.textContent = ['56-coque-responsive.css']
      .map((f) => readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${f}`, 'utf8')).join('\n')
    document.head.appendChild(source)
    const paysage = [...source.sheet.cssRules].findLast((r) => r.media && /orientation:\s*landscape/.test(r.media.mediaText)
      && /max-height:\s*520px/.test(r.media.mediaText))
    expect(paysage, 'bloc paysage court').toBeTruthy()
    const regles = [...paysage.cssRules]
    const hote = document.createElement('div')
    hote.innerHTML = '<div class="cal-tel"><div class="cal-client-scene"></div><div class="cal-client-corps"></div>'
      + '<footer class="cal-tel-pied"></footer></div>'
    document.body.appendChild(hote)
    try {
      const valeur = (sel, nom) => regles.filter((r) => r.selectorText && !r.selectorText.includes('::') && hote.querySelector(sel)?.matches(r.selectorText))
        .map((r) => r.style.getPropertyValue(nom)).filter(Boolean).pop()
      expect(valeur('.cal-tel', 'display')).toBe('grid')
      expect(valeur('.cal-client-scene', 'grid-row')).toBe('1 / span 2')
      expect(valeur('.cal-client-scene', 'height')).toBe('auto')
      expect(valeur('.cal-client-corps', 'overflow-y')).toBe('auto')
      expect(valeur('.cal-client-corps', 'grid-column')).toBe('2')
      expect(valeur('.cal-tel-pied', 'grid-row')).toBe('2')
    } finally { source.remove(); hote.remove() }
  })
})

describe('lot 69 : le décor de la vue client n\u2019est jamais masqué en ligne', () => {
  it('le décor est rendu sans attribut hidden ni display en ligne, avec ses quatre pièces (la règle de feuille est jugée par themeAtelier.test.mjs)', async () => {
    const { default: DecorClient } = await import('./DecorClient')
    render(<div className="cal-coque-scene"><DecorClient /></div>)
    const ciel = screen.getByTestId('client-ciel')
    expect(ciel).not.toHaveAttribute('hidden')
    expect(ciel.style.display).toBe('')
    expect(within(ciel).getByTestId('client-decor-soleil')).toBeInTheDocument()
  })
})

describe('lot 69 : la grande valeur de la vue client garde son séparateur de milliers', () => {
  it('11531 s\u2019écrit « 11 531 » (espace insécable), 950 reste 950, la valeur ne perd aucun chiffre', async () => {
    const { nombreGrand } = await import('./vueClient.helpers')
    expect(nombreGrand(11531)).toBe('11\u00a0531')
    expect(nombreGrand(950)).toBe('950')
    expect(nombreGrand(1234567)).toBe('1\u00a0234\u00a0567')
    expect(nombreGrand(11531)).not.toBe('11531')
  })
})

/* ACAL1837 / ACAL1838 (preuves 76) — cotes des maquettes TelephoneClient et Presentation. jsdom ne calcule aucune mise en page :
   les RÈGLES qui portent les cotes sont lues dans la feuille (la dernière qui s'applique l'emporte). */
describe('ACAL1837 / ACAL1838 — vue client : les règles qui portent les cotes des maquettes', () => {
  const monter = async () => {
    const { readFileSync } = await import('node:fs')
    const source = document.createElement('style')
    source.textContent = ['56-coque-responsive.css']
      .map((f) => readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${f}`, 'utf8')).join('\n')
    document.head.appendChild(source)
    const hote = document.createElement('div')
    hote.innerHTML = '<div class="cal-coque" data-presentation="1"><div class="cal-client-soleil">'
      + '<div class="cal-client-soleil-curseur"><span class="cal-client-soleil-quand"></span></div>'
      + '<div class="cal-client-soleil-piste"><input class="cal-pan-heure"></div><div class="cal-segmente"></div></div>'
      + '<div class="cal-client-nuit"><hr class="cal-client-marine-filet"><div class="cal-client-marine-grille"></div>'
      + '<svg class="cal-client-decor-sol"><path class="cal-client-decor-tel"/><path class="cal-client-decor-bureau"/></svg><span class="cal-client-pastille cal-client-geste"></span>'
      + '<span class="cal-client-marine-unite"></span><span class="cal-client-marine-valeur"><small></small></span>'
      + '<div class="cal-client-marine-mentions"></div></div><span class="cal-client-mention"></span></div>'
    document.body.appendChild(hote)
    const bureau = [...source.sheet.cssRules].filter((r) => r.media && /min-width:\s*1024px/.test(r.media.mediaText))
      .flatMap((r) => [...r.cssRules])
    const lire = (regles) => (sel, nom) => [...regles].filter((r) => r.selectorText && !r.selectorText.includes('::') && hote.querySelector(sel)?.matches(r.selectorText))
      .map((r) => r.style.getPropertyValue(nom)).filter(Boolean).pop()
    const etroit = [...source.sheet.cssRules].filter((r) => r.media?.mediaText === 'all and (max-width: 359px)')
      .flatMap((r) => [...r.cssRules])
    return { base: lire(source.sheet.cssRules), bureau: lire(bureau), etroit: lire(etroit), sortir: () => { source.remove(); hote.remove() } }
  }

  it('téléphone : la piste n’ajoute aucune ligne sous le curseur (barre de 66 px), la part a la place de son libellé', async () => {
    const { base, sortir } = await monter()
    try {
      expect(base('.cal-client-soleil-piste > input', 'display')).toBe('block')
      expect(base('.cal-client-marine-grille', 'grid-template-columns')).toBe('minmax(max-content, 1fr) minmax(calc(50% - 7px), max-content)')
      expect(base('.cal-client-marine-filet', 'margin')).toBe('12px 0px')
      // L92M (ACAL1837) — interlignes et retrait de la maquette : les valeurs du bas à y 633, jamais poussées par la police du « % ».
      expect(base('.cal-client-marine-unite', 'line-height')).toBe('1.3')
      expect(base('.cal-client-marine-valeur small', 'line-height')).toBe('1')
      expect(base('.cal-client-nuit + .cal-client-mention:last-child', 'min-height')).toBe('3em') // la feuille reste à y 426
    } finally { sortir() }
  })

  it('sous 360 px : la date du soleil prend la largeur des boutons de saison, qui descendent d’une rangée', async () => {
    const { base, etroit, sortir } = await monter()
    try {
      expect(etroit('.cal-client-soleil-curseur', 'grid-column')).toBe('2 / -1')
      expect(etroit('.cal-client-soleil .cal-segmente', 'grid-row')).toBe('2')
      // À 360 px et plus : la carte d’avant.
      expect(base('.cal-client-soleil-curseur', 'grid-column')).toBe('2')
      expect(base('.cal-client-soleil .cal-segmente', 'grid-row')).toBe('1 / span 2')
    } finally { sortir() }
  })

  it('L93 — ordinateur : les crêtes de la maquette (jamais celles du téléphone, ni coupées), le conseil à x 600 sur 1440', async () => {
    const { base, bureau, sortir } = await monter()
    try {
      expect([base('.cal-client-decor-bureau', 'display'), bureau('.cal-client-decor-bureau', 'display'), bureau('.cal-client-decor-tel', 'display')])
        .toEqual(['none', 'inline', 'none'])
      expect(bureau('.cal-client-decor-sol', 'overflow')).toBe('visible')
      expect(bureau('.cal-client-geste', 'left')).toBe('41.667%')
    } finally { sortir() }
  })

  it('ordinateur : la date du soleil tient sur une ligne et la carte héros perd ses espaces en trop (383 px, L92M)', async () => {
    const { base, bureau, sortir } = await monter()
    try {
      expect(bureau('.cal-client-soleil', 'grid-template-columns')).toBe('50px minmax(118px, max-content) minmax(0, 1fr) auto')
      expect(base('.cal-client-soleil-quand', 'white-space')).toBe('nowrap')
      expect(bureau('.cal-client-marine-filet', 'margin')).toBe('22px 0px')
      expect(bureau('.cal-client-marine-mentions', 'margin-top')).toBe('22px')
      expect(bureau('.cal-client-soleil', 'background')).toContain('97.8%') // blanc 0,88 (0,90 × 97,8 %)
    } finally { sortir() }
  })
})

/* ACAL2164 — « Montrer au client » accorde la tuile des panneaux : un seul panneau posé se lit « 1 panneau ». */
describe('tuile des panneaux montrée au client', () => {
  const tuilePanneaux = async (n) => {
    const { tuilesClient } = await import('./vueClient.helpers')
    const doc = { zones: [{ id: 'z1', geometry: { panels: Array.from({ length: n }, (_, i) => ({ cx: i, cy: 0 })) } }] }
    return tuilesClient(doc, null, null).find((t) => t.cle === 'panneaux')
  }

  it('écrit « panneau » au singulier pour un seul panneau', async () => {
    expect(await tuilePanneaux(1)).toMatchObject({ valeur: '1', libelle: 'panneau' })
  })

  it('garde le pluriel à partir de deux', async () => {
    expect((await tuilePanneaux(2)).libelle).toBe('panneaux')
  })
})

describe('L92L-1 : le soleil du décor suit l’heure et la saison', () => {
  // Maison à Casablanca, panneaux au sud : la vue client regarde vers 328° (cap d'ouverture, `cibleVue('client', 180)`).
  const place = async (date, heure, cap = 328) => {
    const { soleilDuDecor } = await import('./vueClient.helpers')
    const { sunDirection } = await import('@rooflib/roofPro2')
    return soleilDuDecor({ sunDirection, latitude: 33.5, date, heure, cap, capOuverture: 328 })
  }
  it('été, 8 h, 12 h, 16 h : à droite puis à gauche, au plus haut à midi, à la place de la maquette (78 %)', async () => {
    const [matin, midi, soir] = [await place('2026-06-21', 8), await place('2026-06-21', 12), await place('2026-06-21', 16)]
    expect([midi.x, midi.bas]).toEqual([expect.closeTo(0.815, 3), expect.closeTo(0, 3)])
    expect(matin.x).toBeGreaterThan(midi.x + 0.08)
    expect(soir.x).toBeLessThan(midi.x - 0.3)
    for (const p of [matin, soir]) expect(p.bas).toBeGreaterThan(0.1)
    for (const p of [matin, midi, soir]) { expect(p.x).toBeGreaterThanOrEqual(0.08); expect(p.x).toBeLessThanOrEqual(0.93) }
  })
  it('hiver : plus bas qu’en été à la même heure ; tourner la maison déplace le soleil avec la lumière', async () => {
    for (const h of [8, 12, 16]) expect((await place('2026-12-21', h)).bas).toBeGreaterThan((await place('2026-06-21', h)).bas + 0.1)
    expect((await place('2026-06-21', 8, 148)).x).toBeLessThan(0.5) // vue du nord : le matin passe à gauche
  })
  it('rien de supposé : sans latitude, date ou heure, le disque garde la place de la feuille', async () => {
    const { soleilDuDecor, latitudeDuToit } = await import('./vueClient.helpers')
    const { sunDirection } = await import('@rooflib/roofPro2')
    const base = { sunDirection, latitude: 33.5, date: '2026-06-21', heure: 12, cap: 328 }
    for (const manque of [{ latitude: null }, { date: '' }, { heure: null }, { cap: undefined }, { sunDirection: null }]) expect(soleilDuDecor({ ...base, ...manque })).toBeNull()
    expect(latitudeDuToit({ zones: [{ vertices: [[-7.6, 33.5], [-7.5, 33.5], [-7.5, 33.6]] }] })).toBe(33.5)
    expect(latitudeDuToit({ zones: [] })).toBeNull()
    const { default: DecorClient } = await import('./DecorClient')
    const { rerender } = render(<DecorClient />)
    expect(screen.getByTestId('client-decor-soleil').getAttribute('style')).toBeNull()
    rerender(<DecorClient soleil={{ x: 0.364, bas: 0.25 }} />)
    expect(screen.getByTestId('client-decor-soleil').style.getPropertyValue('--cal-soleil-x')).toBe('36.4%')
  })
})
