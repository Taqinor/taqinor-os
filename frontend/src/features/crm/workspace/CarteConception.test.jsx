// ALEA71 (D-ACAL-97, contrôle C4-E7) — la carte « Conception » de la fiche du
// lead LIT le moteur unique (`GET ventes/conception/<lead>/`) et n'en calcule
// rien. Les réponses mockées sont celles du contrat committé
// `conception_lead.json` (PACT10), jamais écrites à la main.
// Nouveau fichier car : composant neuf.
//
// Run : npx vitest run --pool=threads --maxWorkers=1 src/features/crm/workspace/CarteConception.test.jsx
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act, fireEvent } from '@testing-library/react'

import { exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/ventesApi', () => ({
  default: { getConceptionLead: vi.fn() },
}))

import ventesApi from '../../../api/ventesApi'
import CarteConception from './CarteConception'
import { facturesRecaleesAffichables } from '../../ventes/etudeHorairePreviewPur'
import { relireConceptionLead, useConceptionEnRecalcul, ATTENTE_DELAI_MS, ATTENTE_MAX_RELECTURES } from './useConceptionLead'
import { useBrouillonsConception } from './useBrouillonsConception'
import lireConception, { devisSigne } from './lectureConception'

const CONCEPTION = exempleContrat('ventes', 'conception_lead')
const clone = (o) => JSON.parse(JSON.stringify(o))
const introuvable = () => Object.assign(new Error('404'), { response: { status: 404 } })
const rendre = (props = {}) => render(
  <CarteConception leadId={1} delaiRelectureMs={5} maxRelectures={3} {...props} />,
)
const texte = () => screen.getByTestId('carte-conception').textContent
const sansEspaces = (s) => s.replace(/\s/g, '')
const fr = (n) => sansEspaces(new Intl.NumberFormat('fr-FR').format(n))

beforeEach(() => {
  vi.clearAllMocks()
  ventesApi.getConceptionLead.mockResolvedValue({ data: CONCEPTION })
})

afterEach(() => { vi.useRealTimers() })

describe('ALEA71 — carte « Conception » de la fiche du lead', () => {
  it.each([
    [{ kwc: '5.70', perimee: true }, true],
    [{ kwc: '5.70', etat: 'en_calcul' }, true],
    [{ kwc: '5.70' }, false],
    [null, false],
  ])('pastille de puissance : la fiche servie %j dit « en recalcul » = %s', (conception, attendu) => {
    expect(lireConception({ conception }).enRecalcul).toBe(attendu)
  })

  // Défaut 1 du vérificateur (jumeau de L5F-284) : lead signé, brouillon fait après.
  it('pastille de puissance : un brouillon postérieur au devis accepté ne donne pas des kWc « devisés »', () => {
    const conception = { kwc: '5.70', devis: { id: 9, statut: 'brouillon', kwc: '4.56' } }
    const signe = { conception, devis: [{ id: 9, statut: 'brouillon' }, { id: 4, statut: 'accepte', retenu: true }] }
    expect(lireConception(signe)).toMatchObject({ conceptionLibelle: 'conçus', kwcTexte: expect.stringMatching(/^5,70?\skWc$/) })
    // Le devis servi EST le retenu (ou aucun n'est marqué) : rien ne change.
    const seul = { conception, devis: [{ id: 9, statut: 'brouillon', retenu: true }] }
    expect(lireConception(seul).conceptionLibelle).toBe('devisés')
    expect(lireConception({ conception }).conceptionLibelle).toBe('devisés')
  })

  it.each([[{ kwc: '5.70', perimee: true }, true], [null, false]])('lecture stable %j = %s', (conception, attendu) => {
    expect(lireConception({ conception }).enRecalcul).toBe(attendu)
  })

  // Essai à l'écran du 01/01/2027 : facture changée, page rechargée, l'ancienne puissance restait affichée sans rien dire.
  it.each([
    ['version périmée servie', { data: { ...clone(CONCEPTION), perimee: true } }, 'oui'],
    ['calcul en file', { data: { etat: 'en_calcul', code: 'conception_en_calcul' } }, 'oui'],
    ['version à jour', { data: clone(CONCEPTION) }, 'non'],
  ])('le signal « recalcul en cours » d’une puissance lue ailleurs : %s', async (_cas, reponse, attendu) => {
    ventesApi.getConceptionLead.mockResolvedValue(reponse)
    const Temoin = () => <output data-testid="signal">{useConceptionEnRecalcul(41) ? 'oui' : 'non'}</output>
    render(<Temoin />)
    await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve() })
    expect(screen.getByTestId('signal').textContent).toBe(attendu)
    expect(ventesApi.getConceptionLead).toHaveBeenCalledTimes(1)
  })

  it('R11-31 — refus périmé : l’ancien refus reste, marqué « Recalcul en cours », puis la carte se met à jour seule', async () => {
    vi.useFakeTimers()
    const refus = { ...clone(CONCEPTION), etat: 'refus', perimee: true, refus: { champ: 'ville', message: 'Ville non reconnue.' } }
    ventesApi.getConceptionLead.mockResolvedValue({ data: refus })
    render(<CarteConception leadId={1} />) // délais de l'écran : le calcul mesuré a dépassé 60 s
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    expect(texte()).toContain('Ville non reconnue.')
    expect(texte()).toContain('Recalcul en cours')
    for (let i = 0; i < 16; i += 1) await act(async () => { await vi.advanceTimersByTimeAsync(4000) })
    expect(texte()).toContain('Recalcul en cours')
    ventesApi.getConceptionLead.mockResolvedValue({ data: clone(CONCEPTION) })
    await act(async () => { await vi.advanceTimersByTimeAsync(4000) })
    expect(texte()).not.toContain('Ville non reconnue.')
    expect(texte()).not.toContain('Recalcul en cours')
  })

  it('m1 — version périmée après la dernière relecture : « Le recalcul n’est pas terminé. » + « Relire » (une lecture de plus, bornée)', async () => {
    vi.useFakeTimers()
    ventesApi.getConceptionLead.mockResolvedValue({ data: { ...clone(CONCEPTION), perimee: true } })
    rendre({ delaiRelectureMs: 1000, maxRelectures: 2 })
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    expect(screen.getByTestId('carte-conception-recalcul')).toHaveTextContent('Recalcul en cours')
    await act(async () => { await vi.advanceTimersByTimeAsync(5000) })
    expect(ventesApi.getConceptionLead).toHaveBeenCalledTimes(3) // 1 lecture + 2 relectures, puis plus rien
    expect(screen.queryByTestId('carte-conception-recalcul')).toBeNull()
    expect(screen.getByTestId('carte-conception-recalcul-long').textContent).toContain("Le recalcul n'est pas terminé.")
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Relire' })); await vi.advanceTimersByTimeAsync(5000) })
    expect(ventesApi.getConceptionLead).toHaveBeenCalledTimes(4) // une seule lecture de plus
    expect(screen.getByTestId('carte-conception-recalcul-long')).toBeTruthy()
    // la relecture donne une version à jour : la phrase disparaît
    ventesApi.getConceptionLead.mockResolvedValue({ data: CONCEPTION })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Relire' })); await vi.advanceTimersByTimeAsync(10) })
    expect(screen.queryByTestId('carte-conception-recalcul-long')).toBeNull()
  })

  it('Q3 — deux options : la colonne de l’option retenue porte « retenue », l’autre non ; une seule option : aucune marque', async () => {
    const deux = clone(CONCEPTION)
    deux.option_retenue = 'avec'
    ventesApi.getConceptionLead.mockResolvedValue({ data: deux })
    const { unmount } = rendre()
    await screen.findByTestId('carte-conception')
    expect(screen.getByTestId('carte-conception-retenue-avec').textContent).toBe('retenue')
    expect(screen.queryByTestId('carte-conception-retenue-sans')).toBeNull()
    unmount()
    const industriel = exempleContrat('ventes', 'conception_lead', 'exemple_industriel')
    ventesApi.getConceptionLead.mockResolvedValue({ data: industriel })
    rendre()
    await screen.findByTestId('carte-conception')
    expect(screen.queryByTestId('carte-conception-retenue-sans')).toBeNull()
    expect(screen.queryByTestId('carte-conception-retenue-avec')).toBeNull()
  })

  // Essai 4, reste de D1 — lead signé : la carte lit la même source que la pastille (`conception.devis` servi), jamais
  // la conception recalculée depuis (autre puissance, autre montant, autre option).
  it('lead signé : le devis accepté et sa puissance, rien de la conception recalculée', async () => {
    const server = {
      devis: [{ id: 12, statut: 'brouillon' }, { id: 9, statut: 'accepte', retenu: true }],
      conception: { kwc: '12.15', devis: { id: 9, reference: 'DEV-202701-0009', statut: 'accepte', kwc: 5.72 } },
    }
    rendre({ devisSigne: devisSigne(server) })
    const carte = await screen.findByTestId('carte-conception-signee')
    expect(sansEspaces(carte.textContent)).toBe('ConceptionDevissignéDEV-202701-0009Puissance5,72kWc')
    expect(carte.textContent).not.toMatch(/retenue|batterie|MAD/)
    expect(ventesApi.getConceptionLead).not.toHaveBeenCalled()
  })

  // Le montant signé est celui du devis accepté lui-même (`devis[].total_ttc` de la fiche, qui suit l'option acceptée).
  it('lead signé : le montant du devis accepté, jamais celui d’un brouillon plus récent', async () => {
    const server = {
      devis: [{ id: 12, statut: 'brouillon', total_ttc: '72000.00' },
        { id: 9, statut: 'accepte', retenu: true, total_ttc: '42500.00' }],
      conception: { kwc: '12.15', devis: { id: 9, reference: 'DEV-202701-0009', statut: 'accepte', kwc: 5.72 } },
    }
    rendre({ devisSigne: devisSigne(server) })
    const carte = await screen.findByTestId('carte-conception-signee')
    expect(sansEspaces(carte.textContent)).toBe('ConceptionDevissignéDEV-202701-0009Puissance5,72kWcMontant42500MAD')
    expect(carte.textContent).not.toMatch(/72\s?000|retenue|batterie/)
  })

  it('devis signé : rien d’inventé quand la puissance n’est pas servie, et null sans signature', () => {
    expect(devisSigne({ devis: [{ id: 9, statut: 'accepte', retenu: true }] })).toEqual({})
    rendre({ devisSigne: {} })
    expect(screen.getByTestId('carte-conception-signee').textContent).toBe('ConceptionDevis signé')
    expect(devisSigne({ devis: [{ id: 12, statut: 'brouillon', retenu: true }], conception: { devis: { id: 12, statut: 'brouillon' } } })).toBeNull()
  })

  it('MAJEUR1 — option avec batterie non livrable : jamais « retenue », ni économies ni retour, la raison du devis', async () => {
    const corps = clone(CONCEPTION)
    corps.option_retenue = 'avec'
    corps.livrabilite = { option: 'sans', avec: { livrable: false, verdicts_bloquants_avec: [],
      stockage_refuse: { capacite_kwh: 4.6, remplissage: { pire_mois: { mois: 12, ratio: 0.08 } } } } }
    ventesApi.getConceptionLead.mockResolvedValue({ data: corps })
    rendre()
    await screen.findByTestId('carte-conception')
    expect(screen.queryByTestId('carte-conception-retenue-avec')).toBeNull()
    expect(screen.getByTestId('carte-conception-retenue-sans')).toHaveTextContent('retenue')
    expect(screen.getByTestId('carte-conception-non-livrable-avec').textContent).toBe(
      'Option batterie non livrable pour cette taille : Batterie de ce devis : en décembre, le surplus solaire '
      + 'd’une journée ne remplirait la batterie de 4,6 kWh qu’à 8 %.')
    const avec = screen.getByTestId('carte-conception-option-avec').textContent
    expect(avec).toContain('panneaux')
    expect(avec).not.toMatch(/Économies|Retour|MAD/)
    expect(screen.getByTestId('carte-conception-option-sans').textContent).toContain('Économies')
  })

  it('lit les valeurs de la route : taille, production, économies, retour, source du prix', async () => {
    rendre()
    await screen.findByTestId('carte-conception')
    expect(ventesApi.getConceptionLead).toHaveBeenCalledWith(1)
    // Les deux options du contrat, chacune avec SES valeurs servies.
    for (const [option, v] of Object.entries(CONCEPTION.valeurs)) {
      const colonne = screen.getByTestId(`carte-conception-option-${option}`).textContent
      expect(colonne).toContain(`${v.nb_panneaux.valeur} panneaux`)
      expect(sansEspaces(colonne)).toContain(`${String(v.puissance_kwc.valeur).replace('.', ',')}kWc`)
      expect(sansEspaces(colonne)).toContain(fr(v.production_annuelle.valeur))
      expect(sansEspaces(colonne)).toContain(fr(v.economies_annuelles.valeur))
      expect(colonne).toContain(`${v.payback.valeur} ans`)
      // T4-X9-016 — le montant et l'économie de CETTE option, et la phrase du calcul.
      const calcul = screen.getByTestId(`carte-conception-calcul-${option}`).textContent
      expect(sansEspaces(calcul)).toContain(`${fr(v.payback.investissement)}MAD${v.payback.base}`)  // T4-X6-006 : la base dite
      expect(sansEspaces(calcul)).toContain(fr(v.payback.economie_annuelle))
      expect(calcul).toContain(v.payback.calcul)
    }
    expect(texte()).toContain(`d'après le devis ${CONCEPTION.payback_devis.devis_ref}`)
    expect(texte()).not.toContain('Économies (conception du lead)')
  })

  it('R5F-N1 — économie du devis ≠ économie de la conception : la ligne « Économies » dit qu’elle est celle de la conception', async () => {
    const ecart = clone(CONCEPTION)
    ecart.valeurs.sans.economies_annuelles.valeur = 35542
    ecart.valeurs.sans.payback.economie_annuelle = 17432
    ventesApi.getConceptionLead.mockResolvedValue({ data: ecart })
    rendre()
    await screen.findByTestId('carte-conception')
    const sans = screen.getByTestId('carte-conception-option-sans').textContent
    expect(sans).toContain('Économies (conception du lead)')
    expect(sansEspaces(sans)).toContain(fr(35542))
    expect(sansEspaces(screen.getByTestId('carte-conception-calcul-sans').textContent)).toContain(fr(17432))
    // L'autre colonne, sans écart, garde « Économies ».
    expect(screen.getByTestId('carte-conception-option-avec').textContent).not.toContain('(conception du lead)')
  })

  it('dit chaque supposition avec son champ, et l\'historique « Recalculé le … »', async () => {
    rendre()
    await screen.findByTestId('carte-conception')
    for (const s of CONCEPTION.suppositions) {
      expect(texte()).toContain(s.message)
      expect(screen.getByTestId(`carte-conception-supposition-${s.champ}`)).toBeTruthy()
    }
    expect(screen.getByTestId('carte-conception-historique').textContent)
      .toContain(CONCEPTION.declencheur.raison)
  })

  it('décision du 18/12/2026 — taille reprise de la pose (entrees_utilisees.pose servi) : la carte le dit avec le compte servi ; sans pose : rien', async () => {
    const industriel = exempleContrat('ventes', 'conception_lead', 'exemple_industriel')
    ventesApi.getConceptionLead.mockResolvedValue({ data: industriel })
    const { unmount } = rendre()
    await screen.findByTestId('carte-conception')
    expect(screen.getByTestId('carte-conception-taille-pose').textContent)
      .toBe(`Taille reprise de la pose du calepinage : ${industriel.entrees_utilisees.pose.valeur} panneaux.`)
    unmount()
    // Sans calepinage dont la pose donne la taille (l'exemple résidentiel) : aucune phrase de plus.
    expect(CONCEPTION.entrees_utilisees.pose).toBeUndefined()
    ventesApi.getConceptionLead.mockResolvedValue({ data: CONCEPTION })
    rendre()
    await screen.findByTestId('carte-conception')
    expect(screen.queryByTestId('carte-conception-taille-pose')).toBeNull()
    expect(texte()).not.toContain('Taille reprise')
  })

  it('D-ACAL-275 — panneaux posés hors chaîne : la production de la pose et LA phrase servie, telle quelle ; tous raccordés : rien', async () => {
    const industriel = exempleContrat('ventes', 'conception_lead', 'exemple_industriel')
    expect(industriel.production_comptee).toMatch(/^Production comptée sur \d+ des \d+ panneaux posés/)
    ventesApi.getConceptionLead.mockResolvedValue({ data: industriel })
    const { unmount } = rendre()
    await screen.findByTestId('carte-conception')
    expect(sansEspaces(texte())).toContain(`${fr(industriel.valeurs.sans.production_annuelle.valeur)}kWh/an`)
    expect(screen.getByTestId('carte-conception-production-comptee').textContent).toBe(industriel.production_comptee)
    unmount()
    expect(CONCEPTION.production_comptee).toBeNull()
    ventesApi.getConceptionLead.mockResolvedValue({ data: CONCEPTION })
    rendre()
    await screen.findByTestId('carte-conception')
    expect(screen.queryByTestId('carte-conception-production-comptee')).toBeNull()
  })

  it('lot 59 (rejeu 25) — la pose simulée donne 0 kWh : la réserve de Résultats (raison servie, geste), les chiffres gardés ; sinon rien', async () => {
    const raison = 'par forte chaleur, la tension des panneaux (105,4 V) tombe sous la plage de travail de cet onduleur (150,0 V)'
    ventesApi.getConceptionLead.mockResolvedValue({ data: { ...clone(CONCEPTION), production_nulle: { raisons: [raison] } } })
    const { unmount } = rendre()
    await screen.findByTestId('carte-conception')
    const reserve = screen.getByTestId('carte-conception-production-nulle')
    for (const t of ['La simulation ne trouve aucune production pour cette pose.', 'Cause : Par forte chaleur, la tension des panneaux (105,4 V)', 'à l’étape Électrique']) expect(reserve).toHaveTextContent(t)
    expect(sansEspaces(texte())).toContain(`${fr(CONCEPTION.valeurs.sans.production_annuelle.valeur)}kWh/an`)
    unmount()
    expect(CONCEPTION.production_nulle).toBeNull()
    ventesApi.getConceptionLead.mockResolvedValue({ data: CONCEPTION })
    rendre()
    await screen.findByTestId('carte-conception')
    expect(screen.queryByTestId('carte-conception-production-nulle')).toBeNull()
  })

  it('lot 61 (rejeu 26) — facture d’hiver tombée dans un saut du barème : LA phrase du générateur ; hors saut : rien', async () => {
    // La réponse réelle du moteur unique (rejeu 26, lead à 900 MAD) : blocs.etude_horaire.detail_consommation.
    const saut = { montant_declare_mad: 900, montant_retenu_mad: 831.61, montant_au_dessus_du_saut_mad: 954.59, kwh_mensuel: 510 }
    const [phrase] = facturesRecaleesAffichables({ montants_dans_un_saut: [saut] }, { facture_hiver: 900 })
    expect(phrase).toMatch(/^Facture d'hiver déclarée 900 MAD : .*831,61 MAD/)
    const recalee = clone(CONCEPTION)
    recalee.entrees_utilisees = { ...recalee.entrees_utilisees, facture_hiver: { valeur: 900, source: 'lead' } }
    recalee.blocs = { ...recalee.blocs, etude_horaire: { ...recalee.blocs?.etude_horaire,
      detail_consommation: { methode: 'inversion_bareme_tranches', montants_dans_un_saut: [saut] } } }
    ventesApi.getConceptionLead.mockResolvedValue({ data: recalee })
    const { unmount } = rendre()
    await screen.findByTestId('carte-conception')
    expect(screen.getByTestId('carte-conception-facture-recalee')).toHaveTextContent(phrase)
    unmount()
    ventesApi.getConceptionLead.mockResolvedValue({ data: CONCEPTION })
    rendre()
    await screen.findByTestId('carte-conception')
    expect(screen.queryByTestId('carte-conception-facture-recalee')).toBeNull()
  })

  it('« Recalcul en cours » quand la version est périmée, avec les valeurs gardées', async () => {
    ventesApi.getConceptionLead.mockResolvedValue({ data: { ...clone(CONCEPTION), perimee: true } })
    rendre({ delaiRelectureMs: 600000 }) // la relecture suivante n'a pas encore eu lieu : le recalcul est en cours
    await screen.findByTestId('carte-conception')
    expect(texte()).toContain('Recalcul en cours')
    expect(texte()).toContain(`${CONCEPTION.valeurs.sans.nb_panneaux.valeur} panneaux`)
  })

  // R5A-N6 — un 404 est la réponse NORMALE « aucune conception calculée » : état calme, UNE lecture, aucune relecture
  // automatique (avant : 1 + 6 relectures de 404 par ouverture de fiche) ; une ACTION qui crée la conception la relit.
  it('R5A-N6 — lead sans conception rangée (404) : phrase calme, UNE seule lecture, aucune relecture automatique', async () => {
    ventesApi.getConceptionLead.mockRejectedValue(introuvable())
    rendre({ delaiRelectureMs: 5 })
    expect((await screen.findByTestId('carte-conception-sans-conception')).textContent)
      .toContain('Pas encore de conception')
    await new Promise((r) => setTimeout(r, 60))
    expect(ventesApi.getConceptionLead).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('carte-conception-attente')).toBeNull()
  })

  // Lot 69 (toit neuf) — un calepinage existe déjà sans conception rangée : la carte ne dit plus « Pas encore de conception »,
  // elle le nomme (référence SERVIE) et offre le geste « Ouvrir le calepinage » (même onglet : un lien, pas une fenêtre muette).
  it('Lot 69 — calepinage existant, aucune conception : « Calepinage en cours » + lien « Ouvrir le calepinage »', async () => {
    ventesApi.getConceptionLead.mockRejectedValue(introuvable())
    rendre({ calepinage: { id: 12, statut: 'brouillon', reference: 'CAL-2026-0012' } })
    const carte = await screen.findByTestId('carte-conception-sans-conception')
    expect(carte.textContent).toContain('Calepinage en cours')
    expect(carte.textContent).toContain('CAL-2026-0012')
    expect(carte.textContent).not.toContain('Pas encore de conception')
    const lien = screen.getByRole('link', { name: 'Ouvrir le calepinage' })
    expect(lien.getAttribute('href')).toBe('/calepinage/12')
    expect(lien.getAttribute('target')).toBeNull()
  })

  it('R5A-N6 — une action qui crée la conception (fiche enregistrée, devis créé) la relit : la carte se remplit', async () => {
    ventesApi.getConceptionLead.mockRejectedValueOnce(introuvable()).mockResolvedValue({ data: CONCEPTION })
    rendre()
    await screen.findByTestId('carte-conception-sans-conception')
    await act(async () => { relireConceptionLead(1) })
    await screen.findByTestId('carte-conception-option-avec')
    expect(ventesApi.getConceptionLead).toHaveBeenCalledTimes(2)
    expect(screen.queryByTestId('carte-conception-sans-conception')).toBeNull()
  })

  // La PREMIÈRE conception d'un lead se calcule en ARRIÈRE-PLAN (regroupement ~5 s + calcul) : jusqu'à sa première version le
  // serveur répond 404. Pour un lead qui vient d'être créé (ou déjà « en cours de calcul »), ce 404 est « en cours de calcul »,
  // relu d'elle-même, borné ; un ACTION (fiche enregistrée) pendant l'attente la relance.
  const recent = () => new Date().toISOString()

  it('lead récent + action pendant l’attente : la conception apparaît SANS aucune autre action (relue d’elle-même)', async () => {
    vi.useFakeTimers()
    ventesApi.getConceptionLead
      .mockRejectedValueOnce(introuvable()) // ouverture : lead créé à l'instant
      .mockRejectedValueOnce(introuvable()) // l'enregistrement relit : la tâche de fond n'a pas démarré
      .mockRejectedValueOnce(introuvable())
      .mockResolvedValue({ data: CONCEPTION })
    render(<CarteConception leadId={1} creeLe={recent()} />)
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    expect(screen.getByTestId('carte-conception-attente').textContent).toContain('Conception en cours de calcul…')
    await act(async () => { relireConceptionLead(1); await vi.advanceTimersByTimeAsync(0) })
    expect(screen.getByTestId('carte-conception-attente')).toBeTruthy()
    await act(async () => { await vi.advanceTimersByTimeAsync(ATTENTE_DELAI_MS * 2 + 50) })
    expect(screen.getByTestId('carte-conception-option-avec')).toBeTruthy()
    expect(screen.queryByTestId('carte-conception-attente')).toBeNull()
    expect(ventesApi.getConceptionLead).toHaveBeenCalledTimes(4)
  })

  it('lead récent, 404 persistant : relue 6 × 4 s au plus (une minuterie pour deux cartes), puis l’état calme', async () => {
    vi.useFakeTimers()
    ventesApi.getConceptionLead.mockRejectedValue(introuvable())
    render(<><CarteConception leadId={1} creeLe={recent()} /><CarteConception leadId={1} creeLe={recent()} /></>)
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    expect(screen.getAllByTestId('carte-conception-attente').length).toBe(2)
    await act(async () => { await vi.advanceTimersByTimeAsync(ATTENTE_DELAI_MS * (ATTENTE_MAX_RELECTURES + 3)) })
    expect(ventesApi.getConceptionLead).toHaveBeenCalledTimes(1 + ATTENTE_MAX_RELECTURES) // ouverture + 6 relectures, une seule file
    expect(screen.getAllByTestId('carte-conception-sans-conception').length).toBe(2)
  })

  it('lead ANCIEN sans conception + enregistrement d’un champ sans rapport : UNE lecture de plus, jamais « en cours de calcul »', async () => {
    vi.useFakeTimers()
    ventesApi.getConceptionLead.mockRejectedValue(introuvable())
    render(<CarteConception leadId={1} creeLe="2026-01-01T10:00:00Z" />)
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    expect(screen.getByTestId('carte-conception-sans-conception')).toBeTruthy()
    await act(async () => { relireConceptionLead(1); await vi.advanceTimersByTimeAsync(0) })
    expect(screen.queryByTestId('carte-conception-attente')).toBeNull()
    expect(screen.getByTestId('carte-conception-sans-conception')).toBeTruthy()
    await act(async () => { await vi.advanceTimersByTimeAsync(ATTENTE_DELAI_MS * (ATTENTE_MAX_RELECTURES + 2)) })
    expect(ventesApi.getConceptionLead).toHaveBeenCalledTimes(2)
  })

  it('lead ancien : la saisie fait naître la conception — l’historique qui change la relit, elle apparaît sans rechargement', async () => {
    vi.useFakeTimers()
    ventesApi.getConceptionLead.mockRejectedValueOnce(introuvable()).mockRejectedValueOnce(introuvable())
      .mockResolvedValue({ data: CONCEPTION })
    render(<CarteConception leadId={1} creeLe="2026-01-01T10:00:00Z" />)
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    await act(async () => { relireConceptionLead(1); await vi.advanceTimersByTimeAsync(0) }) // enregistrement : 404 calme
    expect(screen.queryByTestId('carte-conception-attente')).toBeNull()
    // Le serveur a rangé la première version : la ligne « Conception recalculée » change l'historique -> relecture simple.
    await act(async () => { relireConceptionLead(1, { attendre: false }); await vi.advanceTimersByTimeAsync(0) })
    expect(screen.getByTestId('carte-conception-option-avec')).toBeTruthy()
    expect(ventesApi.getConceptionLead).toHaveBeenCalledTimes(3)
  })

  it('lead créé à l’instant, ouvert sans action : le 404 de la première lecture est « en cours de calcul », puis la conception apparaît', async () => {
    vi.useFakeTimers()
    ventesApi.getConceptionLead.mockRejectedValueOnce(introuvable()).mockResolvedValue({ data: CONCEPTION })
    render(<CarteConception leadId={1} creeLe={new Date().toISOString()} />)
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    expect(screen.getByTestId('carte-conception-attente')).toBeTruthy()
    await act(async () => { await vi.advanceTimersByTimeAsync(ATTENTE_DELAI_MS + 50) })
    expect(screen.getByTestId('carte-conception-option-avec')).toBeTruthy()
  })

  it('lead créé il y a longtemps : le 404 à l’ouverture reste calme (une seule lecture)', async () => {
    ventesApi.getConceptionLead.mockRejectedValue(introuvable())
    render(<CarteConception leadId={1} creeLe="2026-01-01T10:00:00Z" />)
    await screen.findByTestId('carte-conception-sans-conception')
    await new Promise((r) => setTimeout(r, 40))
    expect(ventesApi.getConceptionLead).toHaveBeenCalledTimes(1)
  })

  it('R5A-N6 — plusieurs consommateurs montés sur la même fiche (carte + avis brouillons) : UNE seule requête, un 404 sans erreur', async () => {
    ventesApi.getConceptionLead.mockRejectedValue(introuvable())
    const Brouillons = () => { useBrouillonsConception(1); return null }
    render(<><CarteConception leadId={1} /><Brouillons /><Brouillons /></>)
    await screen.findByTestId('carte-conception-sans-conception')
    await new Promise((r) => setTimeout(r, 30))
    expect(ventesApi.getConceptionLead).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('carte-conception-indisponible')).toBeNull()
  })

  // Lead neuf : le serveur répond 200 `exemple_aucune` (contrat), plus un 404 — même état calme, aucune erreur console.
  it('lead neuf — 200 « aucune » du contrat : phrase calme, UNE lecture partagée, aucune erreur console, aucune relecture', async () => {
    const aucune = exempleContrat('ventes', 'conception_lead', 'exemple_aucune')
    ventesApi.getConceptionLead.mockResolvedValue({ data: aucune })
    const erreurs = vi.spyOn(console, 'error').mockImplementation(() => {})
    const Brouillons = () => { useBrouillonsConception(1); return null }
    render(<><CarteConception leadId={1} creeLe="2026-01-01T10:00:00Z" /><Brouillons /><Brouillons /></>)
    expect((await screen.findByTestId('carte-conception-sans-conception')).textContent).toContain('Pas encore de conception')
    await new Promise((r) => setTimeout(r, 60))
    expect(ventesApi.getConceptionLead).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('carte-conception-attente')).toBeNull()
    expect(screen.queryByTestId('carte-conception-indisponible')).toBeNull()
    expect(erreurs).not.toHaveBeenCalled()
    erreurs.mockRestore()
  })

  it('lead neuf — 200 « aucune » puis une action qui crée la conception : la carte se remplit', async () => {
    const aucune = exempleContrat('ventes', 'conception_lead', 'exemple_aucune')
    ventesApi.getConceptionLead.mockResolvedValueOnce({ data: aucune }).mockResolvedValue({ data: CONCEPTION })
    rendre()
    await screen.findByTestId('carte-conception-sans-conception')
    await act(async () => { relireConceptionLead(1) })
    await screen.findByTestId('carte-conception-option-avec')
  })

  it('lead récent — 200 « aucune » : « en cours de calcul », relu de façon bornée comme l’était le 404', async () => {
    const aucune = exempleContrat('ventes', 'conception_lead', 'exemple_aucune')
    ventesApi.getConceptionLead.mockResolvedValue({ data: aucune })
    render(<CarteConception leadId={1} creeLe={new Date().toISOString()} />)
    expect((await screen.findByTestId('carte-conception-attente')).textContent).toContain('en cours de calcul')
  })

  // Lot 69 — le calcul de repli d'un lead (pas récent) est en file : le serveur le DIT (`exemple_en_calcul`) ; la carte disait
  // « Pas encore de conception ». Relu de façon bornée, puis la conception rangée remplit la carte.
  it('calcul en file — 200 « en_calcul » du contrat : « Conception en cours de calcul… » sans heuristique, relu borné', async () => {
    vi.useFakeTimers()
    const enCalcul = exempleContrat('ventes', 'conception_lead', 'exemple_en_calcul')
    ventesApi.getConceptionLead.mockResolvedValue({ data: enCalcul })
    render(<CarteConception leadId={1} creeLe="2026-01-01T10:00:00Z" />)
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    expect(screen.getByTestId('carte-conception-attente').textContent).toContain('Conception en cours de calcul')
    await act(async () => { await vi.advanceTimersByTimeAsync(ATTENTE_DELAI_MS * (ATTENTE_MAX_RELECTURES + 3)) })
    expect(ventesApi.getConceptionLead).toHaveBeenCalledTimes(1 + ATTENTE_MAX_RELECTURES) // borné, jamais une boucle
    expect(screen.getByTestId('carte-conception-attente')).toBeTruthy() // le serveur le dit encore : jamais « pas encore »
    ventesApi.getConceptionLead.mockResolvedValue({ data: CONCEPTION })
    await act(async () => { relireConceptionLead(1, { attendre: false }); await vi.advanceTimersByTimeAsync(0) })
    expect(screen.getByTestId('carte-conception-option-avec')).toBeTruthy()
  })

  it('un refus nomme le champ à remplir, jamais des zéros', async () => {
    const refus = exempleContrat('ventes', 'conception_lead', 'exemple_refus')
    ventesApi.getConceptionLead.mockResolvedValue({ data: refus })
    rendre()
    const carte = await screen.findByTestId('carte-conception')
    expect(carte.textContent).toContain(refus.refus.message)
    // Lot 42 (R42-3) — l'objet du refus en mots (`refus.objet`), jamais le nom technique du champ.
    const bandeau = screen.getByTestId('carte-conception-refus').textContent
    expect(bandeau).toContain(`(à corriger : ${refus.refus.objet})`)
    expect(bandeau).not.toContain('champ :')
    expect(screen.queryByTestId('carte-conception-option-sans')).toBeNull()
    expect(carte.textContent).not.toMatch(/\b0 (panneaux|kWc|ans)/)
  })

  it('payback nul : la phrase du serveur, puis « d\'après le devis DEV-… » une fois un devis rangé', async () => {
    const sansDevis = clone(CONCEPTION)
    for (const o of Object.values(sansDevis.valeurs)) o.payback = { valeur: null, unite: 'ans', source: 'devis' }
    sansDevis.payback_devis = { devis_ref: null, motif: 'retour sur investissement : après un premier devis' }
    ventesApi.getConceptionLead.mockResolvedValue({ data: sansDevis })
    const { unmount } = rendre()
    await screen.findByTestId('carte-conception')
    expect(texte()).toContain('retour sur investissement : après un premier devis')
    expect(texte()).not.toMatch(/retour\s*retour/i) // rejeu lot 40 : jamais « Retour retour sur investissement »
    expect(texte()).not.toContain("d'après le devis")
    unmount()
    ventesApi.getConceptionLead.mockResolvedValue({ data: CONCEPTION })
    rendre()
    await screen.findByTestId('carte-conception')
    expect(texte()).toContain(`d'après le devis ${CONCEPTION.payback_devis.devis_ref}`)
  })

  it('R27-6 — facture corrigée après le devis : jamais « d\'après le devis », la phrase servie dit la nouvelle facture', async () => {
    const corrige = clone(CONCEPTION)
    const phrase = (o) => `Avec la nouvelle facture : 8 749 MAD par an, un retour de 7,8 ans sur le montant du devis ${corrige.payback_devis.devis_ref} (${o}).`
    for (const [o, v] of Object.entries(corrige.valeurs)) {
      if (v.payback) Object.assign(v.payback, { source: 'conception', phrase: phrase(o) })
    }
    ventesApi.getConceptionLead.mockResolvedValue({ data: corrige })
    rendre()
    await screen.findByTestId('carte-conception')
    expect(texte()).not.toContain("d'après le devis")
    for (const [o, v] of Object.entries(corrige.valeurs)) {
      if (v.payback?.valeur != null) expect(screen.getByTestId(`carte-conception-devis-ecart-${o}`).textContent).toBe(phrase(o))
    }
  })

  it('rejeu 22 — devis d’une autre taille : chaque colonne dit SA conception (`motifs[option]`), jamais celle de l’autre', async () => {
    const autre = clone(CONCEPTION)
    for (const o of Object.values(autre.valeurs)) o.payback = { valeur: null, unite: 'ans', source: 'devis' }
    const phrase = (n, o) => `retour sur investissement non chiffré : le devis DEV-1 porte 4 panneaux, la conception ${n} (${o} batterie)`
    autre.payback_devis = { devis_ref: 'DEV-1', motif: phrase(12, 'avec'), motifs: { sans: phrase(10, 'sans'), avec: phrase(12, 'avec') } }
    ventesApi.getConceptionLead.mockResolvedValue({ data: autre })
    rendre()
    expect((await screen.findByTestId('carte-conception-retour-motif-sans')).textContent).toBe(phrase(10, 'sans'))
    expect(screen.getByTestId('carte-conception-retour-motif-avec').textContent).toBe(phrase(12, 'avec'))
  })

  it('fiche technique incomplète : la phrase `non_calcule` est une supposition à corriger, pas une erreur', async () => {
    const phrase = 'Fiche technique de l’onduleur incomplète : renseigner la tension MPPT maximale.'
    const incomplet = clone(CONCEPTION)
    incomplet.valeurs.sans.verdicts.valeur.non_calcule = phrase
    ventesApi.getConceptionLead.mockResolvedValue({ data: incomplet })
    rendre()
    await screen.findByTestId('carte-conception')
    const ligne = screen.getByTestId('carte-conception-non-calcule')
    expect(ligne.textContent).toContain(phrase)
    expect(ligne.closest('[role="alert"]')).toBeNull()
  })

  it('lane E9 — fiche vide : UNE ligne par produit (« Fiche technique de « … » incomplète (N champs) »), champs sur demande', async () => {
    // La phrase TELLE QUE le moteur la sert (`electrical_service.motifs_fiche_incomplete` joints par « ; »).
    const motif = (champ, de) => `« ${champ} » non renseigné(e) sur la fiche technique ${de} — complétez la fiche `
      + 'technique du produit (Stock → Catalogue).'
    const champsPanneau = ['puissance crête (Wc)', 'tension circuit ouvert — Voc (V)', 'courant de court-circuit — Isc (A)']
    const phrase = [...champsPanneau.map((c) => motif(c, 'du panneau')), motif('tension MPPT maximale (V)', "de l'onduleur")]
      .join(' ; ')
    const incomplet = clone(CONCEPTION)
    incomplet.valeurs.sans.verdicts.valeur.non_calcule = phrase
    ventesApi.getConceptionLead.mockResolvedValue({ data: incomplet })
    rendre()
    await screen.findByTestId('carte-conception')
    const lignes = screen.getAllByTestId('carte-conception-non-calcule')
    const module = incomplet.valeurs.sans.module.valeur
    const onduleur = incomplet.valeurs.sans.onduleurs.valeur[0].designation
    expect(lignes.map((l) => l.querySelector('[data-zone="fiche-titre"]').textContent)).toEqual([
      `Fiche technique de « ${module} » incomplète (3 champs) : complétez-la dans Stock → Catalogue`,
      `Fiche technique de « ${onduleur} » incomplète (1 champ) : complétez-la dans Stock → Catalogue`,
    ])
    // Les champs sont DANS un dépli « Voir les champs », fermé par défaut.
    const depli = lignes[0].querySelector('details')
    expect(depli.open).toBe(false)
    expect(depli.querySelector('summary').textContent).toBe('Voir les champs')
    expect([...depli.querySelectorAll('li')].map((li) => li.textContent)).toEqual(champsPanneau)
    expect(texte()).not.toContain('non renseigné(e)')
  })

  it('une seule option servie : pas de seconde colonne vide', async () => {
    const industriel = exempleContrat('ventes', 'conception_lead', 'exemple_industriel')
    ventesApi.getConceptionLead.mockResolvedValue({ data: industriel })
    rendre()
    await screen.findByTestId('carte-conception')
    expect(screen.getByTestId('carte-conception-option-sans')).toBeTruthy()
    expect(screen.queryByTestId('carte-conception-option-avec')).toBeNull()
    expect(document.querySelectorAll('[data-testid^="carte-conception-option-"]').length).toBe(1)
  })

  it('D-ACAL-109 / 110 — l’option qui porte le matériel désigné le dit ; les phrases servies (deux arrondis) sont toutes affichées', async () => {
    const designee = clone(CONCEPTION)
    designee.valeurs.avec.onduleur_produit = { ...designee.valeurs.avec.onduleur_produit, source: 'impose' }
    const arrondi = (option) => ({ code: 'panneaux_au_module_designe', champ: 'module_produit', source: 'defaut',
      valeur: { option }, message: `phrase servie de l’arrondi ${option}` })
    designee.suppositions = [...designee.suppositions,
      { code: 'option_materiel_du_moteur', champ: 'onduleur_produit', valeur: 'sans', source: 'defaut',
        message: 'phrase servie laquelle est laquelle' }, arrondi('sans'), arrondi('avec')]
    ventesApi.getConceptionLead.mockResolvedValue({ data: designee })
    rendre()
    await screen.findByTestId('carte-conception')
    expect(screen.getByTestId('carte-conception-designe-avec')).toHaveTextContent('matériel désigné')
    expect(screen.queryByTestId('carte-conception-designe-sans')).toBeNull()
    for (const phrase of ['phrase servie laquelle est laquelle', 'phrase servie de l’arrondi sans',
      'phrase servie de l’arrondi avec']) expect(texte()).toContain(phrase)
    expect(screen.getAllByTestId('carte-conception-supposition-module_produit')).toHaveLength(2)
  })

  it('erreur autre que 404 : la carte le dit sans casser la fiche', async () => {
    ventesApi.getConceptionLead.mockRejectedValue(
      Object.assign(new Error('x'), { response: { status: 500 } }))
    rendre()
    expect((await screen.findByTestId('carte-conception-indisponible')).textContent)
      .toContain('indisponible')
  })
})
