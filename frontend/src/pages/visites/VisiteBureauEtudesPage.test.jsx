// VT10 — la revue bureau d'études filtre sur `statut` (champ déjà renvoyé par
// la liste, jamais une invention de paramètre), et le renvoi exige un motif
// (garde UI, en plus de la garde serveur).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Toaster } from 'sonner'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

const { getVisites, getVisite, renvoyerVisite, reviserDevisApresVisite, validerVisite } = vi.hoisted(() => ({
  validerVisite: vi.fn(),
  getVisites: vi.fn(),
  getVisite: vi.fn(),
  renvoyerVisite: vi.fn(),
  reviserDevisApresVisite: vi.fn(),
}))

// AVIS44 — le bouton « Annoter » lit le droit `visites_modifier` (hook Redux) :
// la page est rendue ici sans store, le droit est donc simulé (accordé).
vi.mock('../../hooks/useHasPermission', async (importOriginal) => ({
  ...(await importOriginal()),
  useHasPermission: () => true,
}))

vi.mock('../../api/visitesApi', () => ({
  default: {
    getVisites: (...a) => getVisites(...a),
    getVisite: (...a) => getVisite(...a),
    validerVisite: (...a) => validerVisite(...a),
    renvoyerVisite: (...a) => renvoyerVisite(...a),
    reviserDevisApresVisite: (...a) => reviserDevisApresVisite(...a),
  },
}))

// ACAL209 — serveur factice IDEMPOTENT de la porte `depuis-lead` (même
// sémantique que `views/depuis_lead.py` : un lead → toujours le MÊME
// calepinage ouvert). Le client `calepinageApi` RÉEL tourne au-dessus.
const { apiPost, calepinagesParLead } = vi.hoisted(() => {
  const calepinagesParLead = new Map()
  let suivant = 500
  const apiPost = vi.fn((url, corps) => {
    if (url === '/calepinage/calepinages/depuis-lead/') {
      if (!calepinagesParLead.has(corps.lead)) calepinagesParLead.set(corps.lead, suivant++)
      return Promise.resolve({ data: { calepinage: calepinagesParLead.get(corps.lead) } })
    }
    return Promise.reject(new Error(`URL inattendue ${url}`))
  })
  return { apiPost, calepinagesParLead }
})

vi.mock('../../api/axios', () => ({
  default: {
    get: vi.fn(() => Promise.reject(new Error('GET inattendu'))),
    post: (...a) => apiPost(...a),
    patch: vi.fn(), put: vi.fn(), delete: vi.fn(),
  },
}))

import VisiteBureauEtudesPage from './VisiteBureauEtudesPage'
import { documentContrat } from '../../test/fixtures/contractSamples'

beforeEach(() => {
  vi.clearAllMocks()
  getVisites.mockResolvedValue({
    data: [
      { id: 1, lead: 10, lead_nom: 'Lead A', ville: 'Casablanca', statut: 'terminee', date_prevue: null, complet: true, manquants_count: 0 },
      { id: 2, lead: 11, lead_nom: 'Lead B', ville: 'Rabat', statut: 'validee', date_prevue: null, complet: true, manquants_count: 0 },
      { id: 3, lead: 12, lead_nom: 'Lead C', ville: 'Fès', statut: 'en_cours', date_prevue: null, complet: false, manquants_count: 3 },
    ],
  })
  getVisite.mockResolvedValue({
    data: {
      id: 1, lead: 10, statut: 'terminee',
      checklist: [{ categorie: 'toiture', libelle: 'Toiture', slots: [{ code: 's1', libelle: 'Vue', requis: true, etat: 'ok', photos: [] }] }],
      mesures: { toiture: { longueur_m: 12, largeur_m: 8, pente_deg: 15, orientation: 'sud' } },
      client_panel: { lead_nom: 'Lead A' },
    },
  })
})

describe('VisiteBureauEtudesPage — VT10', () => {
  it('liste les visites `terminee` puis `validee` (ACVI67), jamais les autres', async () => {
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    expect(await screen.findByText('Lead A')).toBeInTheDocument()
    expect(screen.getByText('Lead B')).toBeInTheDocument()
    expect(screen.queryByText('Lead C')).not.toBeInTheDocument()
  })

  it('un 409 manquants affiche le message et la liste', async () => {
    const message = 'La visite ne peut pas être validée : 1 élément(s) manquent encore.'
    validerVisite.mockRejectedValueOnce({
      response: {
        status: 409,
        data: {
          manquants: [{ type: 'photo', categorie: 'general', code: 'general_facade', libelle: 'Façade du bâtiment' }],
          message,
          detail: message,
        },
      },
    })
    const user = userEvent.setup()
    render(<MemoryRouter><Toaster /><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    await user.click(await screen.findByRole('button', { name: /valider \(feu vert\)/i }))
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(screen.getByTestId('visite-refus-manquants')).toHaveTextContent('Façade du bâtiment')
  })

  it('le bouton Renvoyer reste désactivé tant qu’aucun motif n’est saisi', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    await user.click(await screen.findByRole('button', { name: /renvoyer/i }))
    const boutonEnvoyer = await screen.findByRole('button', { name: /^renvoyer$/i })
    expect(boutonEnvoyer).toBeDisabled()
  })

  // VISITE-QUALIF — ligne compacte lecture seule, utile au commercial closer
  // sans rouvrir le wizard terrain.
  it('sans qualification enregistrée : texte de repli, jamais un cadre vide', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    const bloc = await screen.findByTestId('visite-qualification-resume')
    expect(bloc).toHaveTextContent('Qualification non renseignée.')
  })

  it('AVIS53 (correction T3) — la page Vérifier affiche le libellé SERVI des mesures, repli local sinon', async () => {
    getVisite.mockResolvedValue({
      data: {
        id: 1, lead: 10, statut: 'terminee',
        checklist: [{
          categorie: 'toiture', libelle: 'Toiture',
          champs: [{ code: 'pente_deg', libelle: 'Pente du toit (°)' }],
          slots: [{ code: 's1', libelle: 'Vue', requis: true, etat: 'ok', photos: [] }],
        }],
        mesures: { toiture: { longueur_m: 12, largeur_m: 8, pente_deg: 15, orientation: 'sud' } },
        client_panel: { lead_nom: 'Lead A' },
      },
    })
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    expect(await screen.findByText('Pente du toit (°)')).toBeInTheDocument()
    expect(screen.queryByText('Pente')).not.toBeInTheDocument()
    expect(screen.getByText('Longueur de la zone utile')).toBeInTheDocument()
  })

  it('avec une qualification enregistrée : ligne compacte des libellés choisis', async () => {
    getVisite.mockResolvedValue({
      data: {
        id: 1, lead: 10, statut: 'terminee',
        checklist: [{ categorie: 'toiture', libelle: 'Toiture', slots: [{ code: 's1', libelle: 'Vue', requis: true, etat: 'ok', photos: [] }] }],
        mesures: { toiture: { longueur_m: 12, largeur_m: 8, pente_deg: 15, orientation: 'sud' } },
        client_panel: { lead_nom: 'Lead A' },
        qualification: {
          temperature: 'chaud', devis: 'convient', decideur: 'seul',
          frein: 'prix', declencheur: 'economies', rappel: 'demain_matin',
        },
      },
    })
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    const bloc = await screen.findByTestId('visite-qualification-resume')
    // AVIS322 — « question : réponse », plus une ligne de réponses nues.
    expect(bloc).toHaveTextContent('Température : chaud — prêt à signer')
    expect(bloc).toHaveTextContent('Décideur : seul')
    expect(bloc).toHaveTextContent('Objection : prix')
    expect(bloc).toHaveTextContent('Rappel : demain matin')
  })
})

/* AGR422 — revue d'un relevé du point d'eau (`exemple_point_eau` du contrat
   partagé `visite_terrain.json`). */
describe('VisiteBureauEtudesPage — AGR422 (gabarit point_eau)', () => {
  const contrat = documentContrat('visites', 'visite_terrain')
  const POINT_EAU = contrat.exemple_point_eau

  it('liste les mesures point_eau, avec libellés, unités et choix lisibles', async () => {
    getVisite.mockResolvedValue({ data: { ...POINT_EAU, statut: 'terminee' } })
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    expect(await screen.findByRole('heading', { name: 'Visite de relevé du point d’eau' })).toBeInTheDocument()
    // AVIS25 — le libellé figure aussi dans le volet des manquants : on lit le <dt> des mesures.
    const dt = (libelle) => screen.getAllByText(libelle).find((el) => el.tagName === 'DT').nextElementSibling
    expect(dt('Niveau statique (pompe arrêtée)')).toHaveTextContent('32 m')
    expect(dt("Source d'eau")).toHaveTextContent('Forage')
    expect(dt('Méthode de mesure du débit')).toHaveTextContent('Seau chronométré')
    expect(dt('Une pompe est-elle déjà installée ?')).toHaveTextContent('Oui')
    expect(dt("Compteur d'eau sur le forage")).toHaveTextContent('—')
  })

  it('masque le lien de calepinage toiture (atelier 3D) pour ce gabarit, même validée', async () => {
    getVisite.mockResolvedValue({ data: { ...POINT_EAU, statut: 'validee' } })
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    await screen.findByRole('heading', { name: 'Visite de relevé du point d’eau' })
    expect(screen.queryByRole('button', { name: /atelier 3d/i })).not.toBeInTheDocument()
  })

  it('une visite toiture validée garde son lien « Ouvrir l’atelier 3D »', async () => {
    getVisite.mockResolvedValue({
      data: {
        id: 1, lead: 10, statut: 'validee', gabarit: 'toiture',
        checklist: [{ categorie: 'toiture', libelle: 'Toiture', slots: [{ code: 's1', libelle: 'Vue', requis: true, etat: 'ok', photos: [] }] }],
        mesures: { toiture: { longueur_m: 12, largeur_m: 8, pente_deg: 15, orientation: 'sud' } },
        client_panel: { lead_nom: 'Lead A' },
      },
    })
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    expect(await screen.findByRole('button', { name: /atelier 3d/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Lead A' })).toBeInTheDocument()
  })
})

/* CIQ609 — revue d'une visite de site professionnel : le mock est l'`exemple_ci`
   du contrat partagé `visite_terrain.json`. Le tableau déclaré / constaté /
   écart est SERVI (CIQ606) : l'écran n'en recalcule rien. */
describe('VisiteBureauEtudesPage — CIQ609 (gabarit ci)', () => {
  const contrat = documentContrat('visites', 'visite_terrain')
  const CI = {
    ...contrat.exemple_ci,
    statut: 'terminee',
    // L'exemple ne porte qu'une catégorie de checklist : on dérive les
    // autres du contrat `gabarit_ci`.
    checklist: Object.keys(contrat.gabarit_ci).map((categorie) => ({ categorie, libelle: categorie, slots: [] })),
  }

  const ouvrir = async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    return user
  }

  it('titre « Visite technique — site professionnel » et zones de toiture récapitulées', async () => {
    getVisite.mockResolvedValue({ data: CI })
    await ouvrir()
    expect(await screen.findByRole('heading', { name: 'Visite technique — site professionnel' })).toBeInTheDocument()
    const zone = await screen.findByTestId('recap-ligne-zones_toiture-z1')
    expect(zone).toHaveTextContent('Atelier nord')
    expect(zone).toHaveTextContent('Orientation du pan : Sud')
  })

  it('affiche le tableau déclaré / constaté / écart tel que servi', async () => {
    getVisite.mockResolvedValue({ data: CI })
    await ouvrir()
    const toiture = await screen.findByTestId('releve-ci-type_toiture')
    expect(toiture).toHaveTextContent('terrasse_beton')
    expect(toiture).toHaveTextContent('bac_acier')
    expect(toiture).toHaveTextContent('Écart')
    expect(screen.getByTestId('releve-ci-niveau_tension')).toHaveTextContent('Concordant')
    expect(screen.getByTestId('releve-ci-puissance_souscrite_kva')).toHaveTextContent('Non comparable')
    expect(screen.getByTestId('releve-ci-surface_utile')).toHaveTextContent('650 m²')
    expect(screen.getByTestId('releve-ci-surface_utile')).toHaveTextContent('720 m²')
  })

  it('ne recalcule rien : l’écart affiché est celui du serveur, même s’il contredit les valeurs', async () => {
    const releve = {
      ...CI.releve_ci,
      surface_utile: { declare: 100, constate: 100, ecart: true },
      type_toiture: { declare: 'a', constate: 'b', ecart: false },
    }
    getVisite.mockResolvedValue({ data: { ...CI, releve_ci: releve } })
    await ouvrir()
    expect(await screen.findByTestId('releve-ci-surface_utile')).toHaveTextContent('Écart')
    expect(screen.getByTestId('releve-ci-type_toiture')).toHaveTextContent('Concordant')
  })

  it('une mesure non relevée se dit « non vérifié (motif) »', async () => {
    getVisite.mockResolvedValue({ data: CI })
    await ouvrir()
    await screen.findByTestId('visite-releve-ci')
    expect(screen.getAllByText(/Non vérifié \(à faire par un électricien\)/i).length).toBeGreaterThan(0)
  })

  it('une visite toiture ne montre pas le tableau déclaré / constaté', async () => {
    await ouvrir()
    await screen.findByTestId('visite-qualification-resume')
    expect(screen.queryByTestId('visite-releve-ci')).not.toBeInTheDocument()
  })
})

/* Renvoi — le corps suit le contrat serveur (VisiteRenvoiSerializer /
   renvoyer_visite) : `photos` = ids des médias, `mesures` = [{categorie, code}].
   Avant : l'écran envoyait les CODES d'emplacement et `champ` → 400 / mesure
   ignorée. Données : `exemple` du contrat partagé `visite_terrain.json`. */
describe('VisiteBureauEtudesPage — renvoi au contrat serveur', () => {
  const contrat = documentContrat('visites', 'visite_terrain')
  const VISITE = contrat.exemple

  it('ACVI67 — une visite validée se renvoie, sans bouton « Valider »', async () => {
    getVisite.mockResolvedValue({ data: { ...VISITE, statut: 'validee' } })
    renvoyerVisite.mockResolvedValue({ data: {} })
    const slot = VISITE.checklist[0].slots[0]
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead B'))
    await user.click(await screen.findByRole('button', { name: /renvoyer/i }))
    expect(screen.queryByRole('button', { name: /valider \(feu vert\)/i })).not.toBeInTheDocument()
    await user.click(await screen.findByRole('checkbox', { name: `${VISITE.checklist[0].libelle} — ${slot.libelle}` }))
    await user.clear(screen.getByLabelText(/Motif/))
    await user.type(screen.getByLabelText(/Motif/), 'Validée par erreur')
    await user.click(screen.getByRole('button', { name: /^renvoyer$/i }))
    // AVIS26 — « Obstacles et ombrages » (photo à refaire) est pré-cochée par les manquants.
    expect(renvoyerVisite).toHaveBeenCalledWith(VISITE.id, expect.objectContaining({
      photos: VISITE.checklist[0].slots.flatMap((s) => s.photos.map((p) => p.id)), motif: 'Validée par erreur',
    }))
  })

  it('envoie les ids des photos de l’emplacement choisi et {categorie, code} des mesures', async () => {
    getVisite.mockResolvedValue({ data: { ...VISITE, statut: 'terminee' } })
    renvoyerVisite.mockResolvedValue({ data: {} })
    const slot = VISITE.checklist[0].slots[0]
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    await user.click(await screen.findByRole('button', { name: /renvoyer/i }))
    await user.click(await screen.findByRole('checkbox', { name: `${VISITE.checklist[0].libelle} — ${slot.libelle}` }))
    await user.click(screen.getByRole('checkbox', { name: 'Toiture — Longueur de la zone utile' }))
    await user.clear(screen.getByLabelText(/Motif/))
    await user.type(screen.getByLabelText(/Motif/), 'Photo floue')
    await user.click(screen.getByRole('button', { name: /^renvoyer$/i }))
    // AVIS26 — les manquants du serveur (photo à refaire, mesure du mur) sont pré-cochés.
    expect(renvoyerVisite).toHaveBeenCalledWith(VISITE.id, {
      photos: VISITE.checklist[0].slots.flatMap((s) => s.photos.map((p) => p.id)),
      mesures: [
        { categorie: 'local_onduleur', code: 'largeur_mur_cm' },
        { categorie: 'toiture', code: 'longueur_m' },
      ],
      motif: 'Photo floue',
    })
  })
})

/* ACAL209 — après « Valider la visite », le bureau d'études ouvre le MODULE
   Calepinage du lead (porte idempotente `depuis-lead`) sur l'onglet « Reprise
   de la visite » ; plus aucune mesure ne part en query params vers l'ancien
   atelier lead `/devis-design/…`. */
describe('VisiteBureauEtudesPage — ACAL209', () => {
  function Sonde() {
    const loc = useLocation()
    return <div data-testid="sonde-calepinage">{`${loc.pathname}${loc.search}`}</div>
  }
  const VALIDEE = {
    id: 1, lead: 10, statut: 'validee', gabarit: 'toiture',
    checklist: [{ categorie: 'toiture', libelle: 'Toiture', slots: [{ code: 's1', libelle: 'Vue', requis: true, etat: 'ok', photos: [] }] }],
    mesures: { toiture: { longueur_m: 12, largeur_m: 8, pente_deg: 15, orientation: 'sud' } },
    client_panel: { lead_nom: 'Lead A' },
  }
  const monter = () => render(
    <><Toaster /><MemoryRouter initialEntries={['/visites/bureau-etudes']}>
      <Routes>
        <Route path="/visites/bureau-etudes" element={<VisiteBureauEtudesPage />} />
        <Route path="/calepinage/:id" element={<Sonde />} />
        <Route path="/devis-design/:id" element={<div data-testid="ancien-atelier-lead" />} />
      </Routes>
    </MemoryRouter></>,
  )

  beforeEach(() => { calepinagesParLead.clear() })

  it('ouvre le module Calepinage sur l’onglet reprise de visite', async () => {
    getVisite.mockResolvedValue({ data: VALIDEE })
    const user = userEvent.setup()
    monter()
    await user.click(await screen.findByText('Lead A'))
    await user.click(await screen.findByRole('button', { name: /atelier 3d/i }))
    const sonde = await screen.findByTestId('sonde-calepinage')
    const premiere = sonde.textContent
    expect(premiere).toMatch(/^\/calepinage\/\d+\?onglet=reprise-visite$/)
    // Aucune mesure en query params, aucun passage par l'ancien atelier lead.
    expect(premiere).not.toMatch(/pente|orientation|longueur|largeur/)
    expect(screen.queryByTestId('ancien-atelier-lead')).toBeNull()

    // Idempotent : un second clic (nouvelle ouverture) rouvre le MÊME calepinage.
    cleanup()
    monter()
    await user.click(await screen.findByText('Lead A'))
    await user.click(await screen.findByRole('button', { name: /atelier 3d/i }))
    expect((await screen.findByTestId('sonde-calepinage')).textContent).toBe(premiere)
  })

  it('un refus du serveur s’affiche, rien n’est ouvert', async () => {
    getVisite.mockResolvedValue({ data: VALIDEE })
    apiPost.mockImplementationOnce(() => Promise.reject({ response: { data: { lead: ['Lead introuvable.'] } } }))
    const user = userEvent.setup()
    monter()
    await user.click(await screen.findByText('Lead A'))
    await user.click(await screen.findByRole('button', { name: /atelier 3d/i }))
    // AERR52 — le refus par champ nomme le champ.
    expect(await screen.findByText(/Module Calepinage : Lead : Lead introuvable\./)).toBeInTheDocument()
    expect(screen.queryByTestId('sonde-calepinage')).toBeNull()
  })
})

/* CSV14 — après le feu vert d'une visite C&I, « Préparer le devis révisé ».
   Les DEUX côtés sont les exemples des contrats partagés : `visite_terrain.json`
   (la visite) et `ventes/devis_revise_visite.json` (la réponse du service CORC2).
   Aucune réponse écrite à la main. */
describe('VisiteBureauEtudesPage — CSV14 (devis révisé après visite C&I)', () => {
  const contrat = documentContrat('visites', 'visite_terrain')
  const revise = documentContrat('ventes', 'devis_revise_visite')
  const DEVIS = [{ id: revise.corps.devis, numero: 'DEV-202610-0111', statut: 'envoye', date: '2026-10-26', total_ttc: '0.00', lignes: [] }]
  const CI_VALIDEE = {
    ...contrat.exemple_ci,
    statut: 'validee',
    checklist: Object.keys(contrat.gabarit_ci).map((categorie) => ({ categorie, libelle: categorie, slots: [] })),
    devis: DEVIS,
  }

  const ouvrir = async (visite) => {
    getVisite.mockResolvedValue({ data: visite })
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    return user
  }

  it('visite C&I validée : Préparer le devis révisé affiche les lignes changées du contrat', async () => {
    reviserDevisApresVisite.mockResolvedValue({ data: revise.exemple })
    const user = await ouvrir(CI_VALIDEE)
    await user.click(await screen.findByRole('button', { name: 'Préparer le devis révisé' }))
    expect(reviserDevisApresVisite).toHaveBeenCalledTimes(1)
    expect(reviserDevisApresVisite).toHaveBeenCalledWith(revise.corps.devis)
    const bloc = await screen.findByTestId('devis-revise')
    for (const ligne of revise.exemple.lignes_changees) {
      const rendu = within(bloc).getAllByRole('listitem').find((li) => li.textContent.includes(ligne.designation))
      const avant = ligne.avant ? `${Number(ligne.avant.quantite)}` : 'ajoutée'
      const apres = ligne.apres ? `${Number(ligne.apres.quantite)}` : 'retirée'
      expect(rendu).toBeTruthy()
      expect(rendu).toHaveTextContent(`${avant} → ${apres}`)
    }
    for (const mesure of revise.exemple.mesures_utilisees) {
      expect(bloc).toHaveTextContent(` : ${mesure.valeur}`)
    }
    // Rejeu CSV11 — les clés sont dites comme au relevé (D-CMP-2), jamais en code.
    const dc = revise.exemple.mesures_utilisees.find((m) => m.cle === 'longueur_dc_m')
    expect(bloc).toHaveTextContent(`Distance champ → onduleur (un sens, m) : ${dc.valeur}`)
    expect(bloc).not.toHaveTextContent('longueur_dc_m')
    const lien = within(bloc).getByRole('link', { name: new RegExp(revise.exemple.reference) })
    expect(lien).toHaveAttribute('href', `/ventes/devis?devis=${revise.exemple.devis_id}`)
    expect(lien).toHaveTextContent(`V${revise.exemple.version}`)
  })

  it('refus 409 : le détail du serveur sous le bouton, avec le champ nommé', async () => {
    reviserDevisApresVisite.mockRejectedValue({
      response: { status: 409, data: { detail: 'Aucune visite C&I validée sur ce lead.', field: 'visite' } },
    })
    const user = await ouvrir(CI_VALIDEE)
    await user.click(await screen.findByRole('button', { name: 'Préparer le devis révisé' }))
    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent('Aucune visite C&I validée sur ce lead.')
    expect(alerte).toHaveTextContent('visite')
    expect(screen.queryByTestId('devis-revise')).not.toBeInTheDocument()
  })

  it('bouton absent : visite non C&I, visite pas encore validée, ou lead sans devis', async () => {
    const cas = [
      { ...CI_VALIDEE, gabarit: 'toiture', checklist: [{ categorie: 'toiture', libelle: 'Toiture', slots: [] }] },
      { ...CI_VALIDEE, statut: 'terminee' },
      { ...CI_VALIDEE, devis: [] },
    ]
    for (const visite of cas) {
      cleanup()
      await ouvrir(visite)
      await screen.findByTestId('visite-qualification-resume')
      expect(screen.queryByRole('button', { name: 'Préparer le devis révisé' })).not.toBeInTheDocument()
    }
  })
})

describe('VisiteBureauEtudesPage — AERR112 (ouvrir A puis B)', () => {
  const visite = (id, nom) => ({
    data: {
      id, lead: 10 + id, statut: 'terminee',
      checklist: [{ categorie: 'toiture', libelle: 'Toiture', slots: [{ code: 's1', libelle: 'Vue', requis: true, etat: 'ok', photos: [] }] }],
      mesures: { toiture: { longueur_m: 12, largeur_m: 8, pente_deg: 15, orientation: 'sud' } },
      client_panel: { lead_nom: nom },
    },
  })

  it('ouvrir A (réponse lente) puis B : seule B s’affiche', async () => {
    let finA
    getVisite.mockImplementation((id) => (id === 1
      ? new Promise((r) => { finA = () => r(visite(1, 'Lead A')) })
      : Promise.resolve(visite(2, 'Lead B'))))
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    await user.click(await screen.findByText('Lead B'))
    await act(async () => { finA() })
    expect(await screen.findByTestId('visite-qualification-resume')).toBeInTheDocument()
    expect(getVisite).toHaveBeenCalledWith(2)
    expect(screen.queryByText('Lead A')).not.toBeInTheDocument()
  })
})

/* AVIS25 / AVIS26 — revue à deux volets, Valider en deux gestes, raccourcis
   clavier annoncés, « Demander un complément » pré-rempli par les manquants. */
describe('VisiteBureauEtudesPage — AVIS25/26 (revue à deux volets)', () => {
  const VISITE = documentContrat('visites', 'visite_terrain').exemple

  beforeEach(() => {
    getVisites.mockResolvedValue({
      data: [
        { id: 1, lead: 10, lead_nom: 'Lead A', ville: 'Casablanca', statut: 'terminee', complet: true, manquants_count: 0 },
        { id: 2, lead: 11, lead_nom: 'Lead B', ville: 'Rabat', statut: 'terminee', complet: true, manquants_count: 0 },
      ],
    })
    getVisite.mockImplementation((id) => Promise.resolve({ data: { ...VISITE, id, statut: 'terminee' } }))
    validerVisite.mockResolvedValue({ data: {} })
  })

  it('complétude du serveur en tête, photos à gauche, manquants et données à droite', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    const completude = await screen.findByTestId('visite-completude')
    expect(completude).toHaveTextContent('67 %')
    expect(completude).toHaveTextContent('6/9')
    expect(screen.getByRole('progressbar', { name: /complétude/i })).toHaveAttribute('aria-valuenow', '67')
    const volets = screen.getByTestId('visite-deux-volets')
    expect(within(volets).getByTestId('visite-manquants')).toHaveTextContent('Largeur du mur libre (cm)')
    // la complétude précède les volets dans le document
    expect(completude.compareDocumentPosition(volets) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  // AVIS321 — « Valider » est désactivé sur une visite incomplète : ces
  // tests-ci valident donc une visite que le serveur dit complète.
  const completeSiValidable = () => getVisite.mockImplementation((id) => Promise.resolve({
    data: { ...VISITE, id, statut: 'terminee', completude: { ...VISITE.completude, complet: true, manquants: [] } },
  }))

  it('Valider : deux gestes (ouvrir, valider), sans boîte intermédiaire', async () => {
    completeSiValidable()
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    await user.click(await screen.findByRole('button', { name: /valider \(feu vert\)/i }))
    expect(validerVisite).toHaveBeenCalledTimes(1)
    expect(validerVisite).toHaveBeenCalledWith(1)
  })

  it('les raccourcis sont annoncés à l’écran', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    expect(await screen.findByTestId('visite-raccourcis')).toHaveTextContent('V valider')
  })

  it('la touche V valide ; elle est ignorée dans un champ de saisie', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    await screen.findByTestId('visite-raccourcis')
    await user.keyboard('r')
    const motif = await screen.findByLabelText(/Motif/)
    await user.type(motif, 'v')
    expect(validerVisite).not.toHaveBeenCalled()
  })

  it('la touche V valide hors champ de saisie', async () => {
    completeSiValidable()
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    await screen.findByTestId('visite-raccourcis')
    await user.keyboard('v')
    expect(validerVisite).toHaveBeenCalledWith(1)
  })

  it('→ ouvre la visite suivante de la liste, ← la précédente', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    await screen.findByTestId('visite-raccourcis')
    await user.keyboard('{ArrowRight}')
    await vi.waitFor(() => expect(getVisite).toHaveBeenLastCalledWith(2))
    await vi.waitFor(() => expect(getVisite.mock.calls.length).toBeGreaterThan(1))
  })

  it('« Demander un complément » : cases et motif pré-remplis depuis les manquants', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    await user.click(await screen.findByRole('button', { name: /demander un complément/i }))
    expect(await screen.findByRole('checkbox', { name: 'Toiture — Obstacles et ombrages' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Emplacement onduleur — Largeur du mur libre' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Toiture — Vue générale du toit' })).not.toBeChecked()
    expect(screen.getByLabelText(/Motif/).value).toContain('Obstacles et ombrages')
    expect(screen.getByRole('button', { name: /^renvoyer$/i })).toBeEnabled()
  })
})

describe('VisiteBureauEtudesPage — AVIS302 (photos)', () => {
  it('la vignette lit `url`, l’agrandissement lit `url_originale`', async () => {
    getVisite.mockResolvedValue({
      data: {
        id: 1, lead: 10, statut: 'terminee',
        checklist: [{ categorie: 'toiture', libelle: 'Toiture', slots: [{
          code: 's1', libelle: 'Vue', requis: true, etat: 'ok',
          photos: [{
            id: 9, filename: 'toit.jpg',
            url: '/api/django/visites/visites/1/photos/9/fichier/?taille=vignette',
            url_originale: '/api/django/visites/visites/1/photos/9/fichier/?taille=originale',
          }],
        }] }],
        mesures: {}, client_panel: { lead_nom: 'Lead A' },
      },
    })
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    const bouton = await screen.findByRole('button', { name: 'Agrandir toit.jpg' })
    expect(within(bouton).getByRole('img').getAttribute('src')).toContain('taille=vignette')
    await user.click(bouton)
    const agrandie = await screen.findByAltText('toit.jpg (agrandie)')
    expect(agrandie.getAttribute('src')).toContain('taille=originale')
  })
})

/* AVIS321 / AVIS322 — la revue dit date, technicien et complétude ; une lecture
   en échec n'est jamais « tout est traité » ; photos, valeurs et qualification
   lisibles. */
describe('VisiteBureauEtudesPage — AVIS321 / AVIS322', () => {
  const VISITE = documentContrat('visites', 'visite_terrain').exemple

  it('lecture en échec : « Lecture impossible » + Réessayer, jamais « Aucune visite à revoir »', async () => {
    getVisites.mockRejectedValueOnce(new Error('réseau'))
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    expect(await screen.findByText('Lecture impossible')).toBeInTheDocument()
    expect(screen.queryByText('Aucune visite à revoir')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Lead A')).toBeInTheDocument()
    expect(getVisites).toHaveBeenCalledTimes(2)
  })

  it('deux groupes titrés et une ligne « date · créneau · technicien · Complétude N % »', async () => {
    getVisites.mockResolvedValue({
      data: [
        { id: 1, lead: 10, lead_nom: 'Lead A', ville: 'Casa', statut: 'terminee', date_prevue: '2026-12-07', heure_debut: '15:00', duree_minutes: 60, technicien: { id: 5, nom: 'Youssef Technicien' }, completude_pourcent: 40, complet: false, manquants_count: 3 },
        { id: 2, lead: 11, lead_nom: 'Lead B', ville: 'Rabat', statut: 'validee', date_prevue: null, complet: true, manquants_count: 0 },
      ],
    })
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    expect(await screen.findByRole('heading', { name: 'À revoir (1)' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Validées (1)' })).toBeInTheDocument()
    expect(screen.getByTestId('revue-ligne-1')).toHaveTextContent('07/12/2026 · 15:00–16:00 · Youssef Technicien · Complétude 40 %')
  })

  it('le détail montre notes du technicien, en-tête du rendez-vous et liens', async () => {
    getVisite.mockResolvedValue({ data: { ...VISITE, statut: 'terminee', retour_terrain: 'Toit terrasse dégagé, acrotère 80 cm.' } })
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    expect(await screen.findByTestId('visite-notes')).toHaveTextContent('acrotère 80 cm')
    expect(screen.getByTestId('visite-entete-rdv')).toHaveTextContent('15/09/2026 · 09:30')
    expect(screen.getByTestId('visite-entete-rdv')).toHaveTextContent(VISITE.commercial.nom_affiche)
    const liens = screen.getByTestId('visite-liens')
    expect(within(liens).getByRole('link', { name: 'Lead' })).toHaveAttribute('href', `/crm/leads/${VISITE.liens.lead.id}`)
    expect(within(liens).getByRole('link', { name: 'Fiche client' })).toBeInTheDocument()
    expect(within(liens).getByRole('link', { name: 'Devis' })).toBeInTheDocument()
  })

  it('visite incomplète : « Valider » désactivé avec son motif', async () => {
    getVisite.mockResolvedValue({ data: { ...VISITE, statut: 'terminee' } })
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    expect(await screen.findByRole('button', { name: /valider \(feu vert\)/i })).toBeDisabled()
    expect(screen.getByTestId('visite-valider-motif')).toHaveTextContent(
      `Visite incomplète : ${VISITE.completude.manquants.length} éléments manquent`)
  })

  it('un renvoi réussi dit « renvoyée au technicien <nom> »', async () => {
    getVisite.mockResolvedValue({ data: { ...VISITE, statut: 'terminee' } })
    renvoyerVisite.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    render(<MemoryRouter><Toaster /><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    await user.click(await screen.findByRole('button', { name: /demander un complément/i }))
    await user.click(await screen.findByRole('button', { name: /^renvoyer$/i }))
    // (sonner garde les toasts des tests précédents : on cherche, sans exiger l'unicité)
    expect((await screen.findAllByText(`Visite renvoyée au technicien ${VISITE.commercial.nom_affiche}`)).length).toBeGreaterThan(0)
  })

  it('AVIS322 — valeurs en libellés français (résidentiel) et qualification « question : réponse »', async () => {
    getVisite.mockResolvedValue({
      data: {
        id: 1, lead: 10, statut: 'terminee', gabarit: 'toiture',
        checklist: [{ categorie: 'toiture', libelle: 'Toiture', slots: [{ code: 's1', libelle: 'Vue', requis: true, etat: 'ok', photos: [] }] }],
        mesures: { toiture: { type_couverture: 'tuile', orientation: 'nord' } },
        client_panel: { lead_nom: 'Lead A' },
        qualification: { decideur: 'seul', frein: 'aucun' },
      },
    })
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    const dt = (t) => screen.getByText(t).nextElementSibling
    expect(dt('Type de couverture')).toHaveTextContent('Tuile')
    expect(dt('Orientation')).toHaveTextContent('Nord')
    expect(await screen.findByTestId('visite-qualification-resume')).toHaveTextContent('Décideur : seul')
    expect(screen.getByTestId('visite-qualification-resume')).toHaveTextContent('Objection : aucun')
  })

  it('AVIS322 — photos en grille légendée, visionneuse titrée par l’emplacement qui défile', async () => {
    getVisite.mockResolvedValue({
      data: {
        id: 1, lead: 10, statut: 'terminee',
        checklist: [{ categorie: 'toiture', libelle: 'Toiture', slots: [{
          code: 's1', libelle: 'Vue générale du toit', requis: true, etat: 'ok',
          photos: [
            { id: 8, filename: 'a.jpg', url: '/a.jpg', prise_le: '2026-12-07T14:05:00+01:00' },
            { id: 9, filename: 'b.jpg', url: '/b.jpg' },
          ],
        }] }],
        mesures: {}, client_panel: { lead_nom: 'Lead A' },
      },
    })
    const user = userEvent.setup()
    render(<MemoryRouter><VisiteBureauEtudesPage /></MemoryRouter>)
    await user.click(await screen.findByText('Lead A'))
    const grille = await screen.findByTestId('photos-grille')
    expect(grille.className).toMatch(/grid-cols-3/)
    expect(within(grille).getAllByText(/Vue générale du toit/)).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Agrandir a.jpg' }))
    expect(await screen.findByRole('heading', { name: 'Vue générale du toit' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Photo suivante' }))
    expect(await screen.findByAltText('b.jpg (agrandie)')).toBeInTheDocument()
  })
})
