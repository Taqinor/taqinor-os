import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { formatNumber as formatNumberBrut } from '../../../lib/format'
import OutilPosePompage from '../commun/OutilPosePompage'

/* ============================================================================
   CAL159 — L'ÉCRAN POMPAGE NE CALCULE RIEN, IL REND CE QUE LE SERVEUR SERT.
   ----------------------------------------------------------------------------
   La charge utile vient du contrat COMMITTÉ `calepinage_pompage.json`
   (PACT10) — le MÊME fichier que la vue CAL159 (moitié serveur) affirme.
   Aucun objet n'est écrit à la main ici : un mock maison serait une seconde
   source de vérité, exactement l'incident du 03/08/2026.

   CE QUE CE TEST TIENT :
     * la courbe et le point de fonctionnement sont ceux du serveur — l'écran
       n'interpole rien (aucun point n'est calculé côté navigateur) ;
     * un champ fautif porte SON message SOUS LUI, et le bandeau le NOMME
       (règle fondateur « jamais un refus générique ») ;
     * un volume non calculable rend « non calculé — pompe sans courbe »,
       jamais un 0 ;
     * la saisie n'est jamais snappée : `noValidate` + `step="any"`.
   ========================================================================== */

// L'écran écrit ses espaces insécables ; jest-dom compare le texte avec des espaces simples.
const formatNumber = (n) => formatNumberBrut(n).replace(/\s/g, ' ')
const RESULTAT = exempleContrat('calepinage', 'calepinage_pompage')
const RESULTAT_VIDE = exempleContrat('calepinage', 'calepinage_pompage',
  'exemple_vide')

const pompage = vi.fn()
const explications = vi.fn()
const designContext = vi.fn()
const layout = vi.fn()
vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: {
    pompage: (...a) => pompage(...a), explications: (...a) => explications(...a),
    designContext: (...a) => designContext(...a), // T4-U3-012 — `prefill_lead` servi
    layout: (...a) => layout(...a), // ACAL1669 — le document enregistré (modules posés)
  } },
}))

const { default: PompagePanel } = await import('./PompagePanel')
const { oublierLecturesServies } = await import('../atelier/coque/etapes/panneaux/lectures')

const rendre = () => render(
  <MemoryRouter><PompagePanel calepinageId={1} /></MemoryRouter>,
)

const calculer = () => fireEvent.submit(screen.getByTestId('cal-pompage-form'))

beforeEach(() => {
  vi.clearAllMocks()
  oublierLecturesServies()
  designContext.mockResolvedValue({ data: { ...exempleContrat('calepinage', 'calepinage_design_context', 'exemple_vide'), prefill_lead: null } })
})
afterEach(() => { cleanup() })

describe('CAL159 — la saisie du puits, du besoin et du réservoir', () => {
  it('monte les groupes de champs (puits, niveau d’eau, besoin, réservoir), tous libres de saisie', () => {
    rendre()
    for (const groupe of ['puits', 'niveau_eau', 'besoin', 'reservoir', 'champ_solaire']) {
      expect(screen.getByTestId(`cal-pompage-groupe-${groupe}`)).toBeInTheDocument()
    }
    // Règle fondateur : l'écran ne refuse ni n'arrondit jamais une frappe.
    expect(screen.getByTestId('cal-pompage-form')).toHaveAttribute('noValidate')
    const champ = screen.getByLabelText(/Débit souhaité/)
    expect(champ).toHaveAttribute('step', 'any')
  })

  it('envoie au serveur EXACTEMENT ce qui a été tapé, sans conversion', () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    fireEvent.change(screen.getByLabelText(/Débit souhaité/), { target: { value: '8.25' } })
    fireEvent.change(screen.getByLabelText(/Niveau statique/), { target: { value: '40' } })
    calculer()
    expect(pompage).toHaveBeenCalledWith(1, expect.objectContaining({
      debit_souhaite_m3h: '8.25', niveau_statique_m: '40',
    }))
  })
  it('la grille des champs suit la largeur du PANNEAU (conteneur), pas celle de la fenêtre : une colonne dans un panneau étroit', () => {
    rendre()
    expect(screen.getByTestId('cal-pompage-panel')).toHaveClass('@container')
    const grille = screen.getByTestId('cal-pompage-groupe-puits').querySelector('div.grid')
    expect(grille).toHaveClass('grid-cols-1', '@lg:grid-cols-3')
    expect(grille.className).not.toMatch(/(^|\s)sm:grid-cols/)
  })
})

describe('CAL159 — le rendu d’un dimensionnement SERVI', () => {
  it('affiche HMT, pompe, variateur et autonomie tels que servis', async () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    calculer()

    expect(await screen.findByTestId('cal-pompage-hmt'))
      .toHaveTextContent(formatNumber(RESULTAT.hmt.hmt_m))
    // Restes-b 4 — la source se dit en mots, jamais par son code (« calculee »).
    expect(screen.getByTestId('cal-pompage-hmt')).toHaveTextContent('HMT — calculée')
    expect(screen.getByTestId('cal-pompage-pompe'))
      .toHaveTextContent(RESULTAT.pompe.nom)
    expect(screen.getByTestId('cal-pompage-variateur'))
      .toHaveTextContent(RESULTAT.variateur.nom)
    expect(screen.getByTestId('cal-pompage-autonomie'))
      .toHaveTextContent(formatNumber(RESULTAT.besoin.autonomie_jours))
    expect(screen.getByTestId('cal-pompage-irradiation'))
      .toHaveTextContent('PVGIS, calculée au point du site')
  })

  it('ACAL2158 — la puissance de la pompe retenue s’écrit avec la virgule française, jamais « 1.1 kW »', async () => {
    pompage.mockResolvedValue({ data: { ...RESULTAT, pompe: { ...RESULTAT.pompe, pompe_kw: 1.1 } } })
    rendre()
    calculer()
    const bloc = await screen.findByTestId('cal-pompage-pompe')
    expect(bloc).toHaveTextContent('Pompe retenue · 1,1 kW')
    expect(bloc).not.toHaveTextContent('1.1')
  })

  it('Restes-b 4 : la source de la HMT et celle de l’irradiation sont dites en mots, jamais par leur code', async () => {
    const cas = [
      [{ hmt: { ...RESULTAT.hmt, source: 'saisie' }, volumes: { ...RESULTAT.volumes, source_irradiation: 'pvgis_ville_proche:agadir~45km' } },
        'HMT — saisie', 'PVGIS, ville de référence la plus proche (à 45 km)'],
      [{ hmt: { ...RESULTAT.hmt, source: 'mesuree' }, volumes: { ...RESULTAT.volumes, source_irradiation: 'pvgis_ville:casablanca' } },
        'HMT — mesurée sur site', 'PVGIS, table de la ville du site'],
      [{ hmt: { ...RESULTAT.hmt, source: 'code_inconnu' }, volumes: { ...RESULTAT.volumes, source_irradiation: 'repli' } },
        'HMT — —', 'repli : calcul plat (débit × heures de pompage)'],
    ]
    for (const [surcharge, hmt, irradiation] of cas) {
      pompage.mockResolvedValue({ data: { ...RESULTAT, ...surcharge } })
      rendre()
      calculer()
      const carteHmt = await screen.findByTestId('cal-pompage-hmt')
      expect(carteHmt).toHaveTextContent(hmt)
      expect(screen.getByTestId('cal-pompage-irradiation')).toHaveTextContent(irradiation)
      for (const brut of ['calculee', 'mesuree', 'code_inconnu', 'pvgis_live', 'pvgis_ville', '~45km']) {
        expect(carteHmt).not.toHaveTextContent(brut)
        expect(screen.getByTestId('cal-pompage-irradiation')).not.toHaveTextContent(brut)
      }
      cleanup()
    }
  })

  it('trace la courbe SERVIE et le point de fonctionnement SERVI', async () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    calculer()

    const svg = await screen.findByTestId('cal-pompage-courbe')
    const polyline = svg.querySelector('polyline')
    // Autant de points tracés que le serveur en a publié — ni plus (pas
    // d'interpolation), ni moins.
    expect(polyline.getAttribute('points').trim().split(/\s+/))
      .toHaveLength(RESULTAT.pompe.courbe.debits_m3h.length)
    expect(screen.getByTestId('cal-pompage-point')).toBeInTheDocument()
  })

  it('rend les DOUZE volumes mensuels, plat et PVGIS', async () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    calculer()

    const table = await screen.findByTestId('cal-pompage-volumes')
    expect(table).toBeInTheDocument()
    for (let i = 0; i < 12; i += 1) {
      const ligne = screen.getByTestId(`cal-pompage-mois-${i}`)
      expect(ligne).toHaveTextContent(formatNumber(RESULTAT.volumes.m3_mois_plat[i]))
      expect(ligne).toHaveTextContent(formatNumber(RESULTAT.volumes.m3_mois_pvgis[i]))
    }
  })
})

describe('Lot 66 — série mensuelle non calculée, débit plafonné, barres dans la carte', () => {
  it('sans série PVGIS : « Volumes mensuels : non calculés — <cause servie> », aucun des douze volumes plats', async () => {
    const motif = 'aucune variante du champ n’est retenue : retenez-en une'
    pompage.mockResolvedValue({ data: { ...RESULTAT,
      volumes: { ...RESULTAT.volumes, m3_mois_pvgis: null, motif_mensuel: motif } } })
    rendre()
    calculer()
    expect(await screen.findByTestId('lot66-volumes-non-calcules'))
      .toHaveTextContent(`Volumes mensuels : non calculés — ${motif}`)
    expect(screen.queryByTestId('cal-pompage-volumes')).toBeNull()
    expect(screen.queryByText(formatNumber(RESULTAT.volumes.m3_mois_plat[0]))).toBeNull()
    // Lot 69 (ACAL2158) — le geste demandé existe : la phrase mène à l'onglet « Comparer les variantes » de ce calepinage.
    expect(screen.getByTestId('lot69-pompage-lien-variantes')).toHaveAttribute('href', '/calepinage/1/variantes')
  })

  it('ACAL2158 — la phrase EXACTE que le serveur sert (`SANS_VARIANTE`) porte le lien « Retenir une variante »', async () => {
    const servi = 'la puissance du champ solaire n’est pas encore arrêtée : aucune variante du champ n’est retenue. '
      + 'Retenez-en une dans « Comparer les variantes » pour calculer les volumes mois par mois'
    pompage.mockResolvedValue({ data: { ...RESULTAT, motif_volumes: servi,
      volumes: { ...RESULTAT.volumes, m3_mois_pvgis: null, motif_mensuel: servi } } })
    rendre()
    calculer()
    const bloc = await screen.findByTestId('lot66-volumes-non-calcules')
    expect(bloc).toHaveTextContent(`Volumes mensuels : non calculés — ${servi}`)
    expect(within(bloc).getByRole('link', { name: 'Retenir une variante' })).toHaveAttribute('href', '/calepinage/1/variantes')
  })

  it('ACAL2158 — une autre cause servie : la phrase seule, aucun lien vers les variantes', async () => {
    pompage.mockResolvedValue({ data: { ...RESULTAT,
      volumes: { ...RESULTAT.volumes, m3_mois_pvgis: null, motif_mensuel: 'la production mois par mois n’est pas servie' } } })
    rendre()
    calculer()
    expect(await screen.findByTestId('lot66-volumes-non-calcules')).toBeInTheDocument()
    expect(screen.queryByTestId('lot69-pompage-lien-variantes')).toBeNull()
  })

  it('mois à 0 m³ : la phrase servie sous la table ; aucun mois à zéro : rien', async () => {
    const mention = '0 m³ en juin, juillet : à la puissance solaire de ces mois, la hauteur à élever dépasse le point'
    pompage.mockResolvedValue({ data: { ...RESULTAT, volumes: { ...RESULTAT.volumes, mention_mois_nuls: mention } } })
    rendre()
    calculer()
    expect(await screen.findByTestId('lot66-mois-nuls')).toHaveTextContent(mention)
    cleanup()
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    calculer()
    await screen.findByTestId('cal-pompage-volumes')
    expect(screen.queryByTestId('lot66-mois-nuls')).toBeNull()
  })

  it('lot 69 — sous la table, une phrase dit l’hypothèse de chaque colonne : heures de pompage servies contre heures de soleil', async () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    calculer()
    const phrase = await screen.findByTestId('lot69-hypotheses-colonnes')
    expect(phrase).toHaveTextContent(
      `m³ (plat) : débit retenu à cette HMT × ${formatNumber(RESULTAT.entrees.heures_pompage)} h de pompage par jour`)
    expect(phrase).toHaveTextContent('m³ (PVGIS) : production heure par heure sur les heures de soleil du site')
    expect(phrase).toHaveTextContent('la couverture se lit sur cette colonne')
    cleanup()
    // heures non servies : aucun nombre supposé, le mot seul.
    pompage.mockResolvedValue({ data: { ...RESULTAT, entrees: { ...RESULTAT.entrees, heures_pompage: null } } })
    rendre()
    calculer()
    expect(await screen.findByTestId('lot69-hypotheses-colonnes'))
      .toHaveTextContent('débit retenu à cette HMT × heures de pompage par jour')
  })

  it('forage plafonnant : le débit retenu est dit sous le débit lu sur la courbe ; sinon rien', async () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    calculer()
    expect(RESULTAT.volumes.plafond_atteint).toBe(true)
    expect(await screen.findByTestId('lot66-debit-plafonne'))
      .toHaveTextContent(`retenu : ${formatNumber(RESULTAT.volumes.plafond_forage_m3h)} m³/h, plafonné par le forage`)
    cleanup()
    pompage.mockResolvedValue({ data: { ...RESULTAT, volumes: { ...RESULTAT.volumes, plafond_atteint: false } } })
    rendre()
    calculer()
    await screen.findByTestId('cal-pompage-volumes')
    expect(screen.queryByTestId('lot66-debit-plafonne')).toBeNull()
  })

  it('les douze barres du réservoir se partagent la carte : initiale visible, nom entier pour le lecteur d’écran', async () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    calculer()
    const carte = await screen.findByTestId('cal-pompage-bilan')
    const rangee = carte.querySelector('[aria-label="Jours où l’eau manque, mois par mois"]')
    expect(rangee.className).toContain('grid-cols-12')
    const barres = [...rangee.querySelectorAll('[data-mois-manque]')]
    expect(barres.every((b) => b.className.includes('min-w-0'))).toBe(true)
    expect(within(barres[7]).getByText('Août')).toHaveClass('sr-only')
  })
})

describe('CAL159 — ce que le serveur ne sert PAS n’est jamais inventé', () => {
  it('sans pompe retenue : « non calculé — pompe sans courbe », jamais 0', async () => {
    pompage.mockResolvedValue({ data: RESULTAT_VIDE })
    rendre()
    calculer()

    expect(RESULTAT_VIDE.volumes).toBeNull()
    const absent = await screen.findByTestId('cal-pompage-volumes-absents')
    // Lot 66 — la cause SERVIE (`motif_volumes`), jamais « pompe sans courbe » supposée.
    expect(absent).toHaveTextContent(`Volumes non calculés — ${RESULTAT_VIDE.motif_volumes}`)
    expect(absent).not.toHaveTextContent('pompe sans courbe')
    expect(screen.queryByTestId('cal-pompage-volumes')).toBeNull()
    expect(screen.queryByTestId('cal-pompage-courbe')).toBeNull()
    // La pompe et le variateur valent `null` au contrat : « — », pas « 0 ».
    expect(screen.getByTestId('cal-pompage-pompe')).toHaveTextContent('—')
    expect(screen.getByTestId('cal-pompage-variateur')).toHaveTextContent('—')
  })

  it('chaque champ fautif porte SON message, et le bandeau le nomme', async () => {
    pompage.mockResolvedValue({ data: RESULTAT_VIDE })
    rendre()
    calculer()

    for (const [cle, message] of Object.entries(RESULTAT_VIDE.erreurs)) {
      const sousChamp = await screen.findByTestId(`cal-pompage-erreur-${cle}`)
      expect(sousChamp).toHaveTextContent(message.slice(0, 30))
      // Le message est posé DANS le champ, pas ailleurs sur l'écran.
      expect(screen.getByTestId(`cal-pompage-champ-${cle}`)).toContainElement(sousChamp)
      expect(document.getElementById(`cal-pompage-${cle}`))
        .toHaveAttribute('aria-invalid', 'true')
    }
    // Le bandeau NOMME les champs et y emmène — jamais « Non enregistré ».
    const bandeau = screen.getByTestId('cal-pompage-bandeau')
    expect(bandeau).toHaveTextContent('Débit souhaité')
    expect(bandeau.querySelector('a[href="#cal-pompage-debit_souhaite_m3h"]'))
      .toBeTruthy()
  })

  it('corriger un champ fautif retire SON message et le nomme plus au bandeau ; les autres restent', async () => {
    pompage.mockResolvedValue({ data: RESULTAT_VIDE })
    rendre()
    calculer()
    const [premier, ...autres] = Object.keys(RESULTAT_VIDE.erreurs)
    await screen.findByTestId(`cal-pompage-erreur-${premier}`)

    fireEvent.change(document.getElementById(`cal-pompage-${premier}`), { target: { value: '12' } })

    expect(screen.queryByTestId(`cal-pompage-erreur-${premier}`)).toBeNull()
    expect(document.getElementById(`cal-pompage-${premier}`)).not.toHaveAttribute('aria-invalid', 'true')
    for (const cle of autres) expect(screen.getByTestId(`cal-pompage-erreur-${cle}`)).toBeTruthy()
    const bandeau = screen.queryByTestId('cal-pompage-bandeau')
    if (autres.length) expect(bandeau.querySelector(`a[href="#cal-pompage-${premier}"]`)).toBeNull()
    else expect(bandeau).toBeNull()
  })

  it('les avertissements du serveur sont répétés tels quels', async () => {
    pompage.mockResolvedValue({ data: RESULTAT_VIDE })
    rendre()
    calculer()
    expect(await screen.findByTestId('cal-pompage-avertissements'))
      .toHaveTextContent('pompe sans courbe')
  })

  it('refus du serveur : son message, sous une alerte', async () => {
    pompage.mockRejectedValue({ response: { data: { detail: 'Calepinage introuvable.' } } })
    rendre()
    calculer()
    expect(await screen.findByTestId('cal-pompage-refus'))
      .toHaveTextContent('Calepinage introuvable.')
  })
})

describe('CAL159 — l’écran est ATTEIGNABLE', () => {
  it('le module déclare la route `/calepinage/:id/pompage` avec ses rôles', async () => {
    const { default: config } = await import('../module.config.jsx')
    const route = config.routes.find((r) => r.path === '/calepinage/:id/pompage')
    expect(route, 'route de pompage absente du module').toBeTruthy()
    expect(Array.isArray(route.roles) && route.roles.length > 0).toBe(true)
  })
})

describe('ACAL807 — le niveau d’eau, le réservoir jour par jour, les alertes sous leur champ', () => {
  it('le groupe « Le niveau d’eau » porte ses cinq champs et les 12 pastilles de mois', () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    const groupe = screen.getByTestId('cal-pompage-groupe-niveau_eau')
    for (const cle of ['niveau_statique_ete_m', 'niveau_statique_hiver_m', 'profondeur_calage_m',
      'diametre_tubage_mm', 'debit_exploitation_m3h']) {
      expect(groupe).toContainElement(screen.getByTestId(`cal-pompage-champ-${cle}`))
    }
    for (let m = 1; m <= 12; m += 1) {
      expect(groupe).toContainElement(screen.getByTestId(`cal-pompage-mois-bas-${m}`))
    }
    fireEvent.click(screen.getByTestId('cal-pompage-mois-bas-7'))
    fireEvent.click(screen.getByTestId('cal-pompage-mois-bas-8'))
    expect(screen.getByTestId('cal-pompage-mois-bas-7')).toHaveAttribute('aria-pressed', 'true')
    calculer()
    expect(pompage.mock.calls[0][1]).toEqual({ mois_niveau_bas: [7, 8] })
  })

  it('la carte « Réservoir jour par jour » se lit sur l’exemple du contrat', async () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    calculer()
    const bilan = RESULTAT.bilan_reservoir
    const carte = await screen.findByTestId('cal-pompage-bilan')
    expect(carte).toHaveTextContent(`Jours où l'eau manque : ${bilan.jours_manque} sur 365`)
    expect(carte).toHaveTextContent(
      `Jours où le réservoir est plein (la pompe s'arrête) : ${bilan.jours_plein}`)
    expect(carte).toHaveTextContent(`Besoin couvert : ${formatNumber(bilan.besoin_couvert_pct)} %`)
    expect(carte).toHaveTextContent(bilan.mention)
    expect(carte.querySelectorAll('[data-mois-manque]')).toHaveLength(12)
    expect(screen.queryByTestId('cal-pompage-bilan-motif')).toBeNull()
  })

  it('ACAL807 — chaque barre de jours de manque porte la valeur du mois servi et une hauteur proportionnelle', async () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    calculer()
    const carte = await screen.findByTestId('cal-pompage-bilan')
    const servis = RESULTAT.bilan_reservoir.jours_manque_mois
    expect(servis).toHaveLength(12)
    expect(Math.max(...servis)).toBeGreaterThan(0)
    const barres = [...carte.querySelectorAll('[data-mois-manque]')]
    expect(barres.map((b) => Number(b.getAttribute('data-mois-manque')))).toEqual(servis)
    barres.forEach((barre, i) => {
      expect(parseFloat(barre.firstElementChild.style.height)).toBeCloseTo((servis[i] / 31) * 48, 5)
    })
  })

  it('chaque alerte apparaît SOUS son champ : une phrase simple puis le texte du serveur', async () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    calculer()
    const alerte = await screen.findByTestId('cal-pompage-alerte-immersion_minimale')
    expect(screen.getByTestId('cal-pompage-champ-profondeur_calage_m')).toContainElement(alerte)
    expect(alerte).toHaveTextContent('La pompe risque de tourner à sec')
    expect(alerte).toHaveTextContent(RESULTAT.alertes[0].message)
    const forage = screen.getByTestId('cal-pompage-alerte-plafond_forage')
    expect(screen.getByTestId('cal-pompage-champ-debit_exploitation_m3h')).toContainElement(forage)
    expect(forage).toHaveTextContent('Le forage ne donne pas assez d\'eau pour ce besoin')
  })

  it('ACAL807 — l’alerte diametre_tubage porte « La pompe ne passe pas dans le tubage » sous le champ du diamètre', async () => {
    pompage.mockResolvedValue({ data: { ...RESULTAT, alertes: [
      { code: 'diametre_tubage', champ: 'diametre_tubage_mm', message: 'Message serveur du tubage.' },
    ] } })
    rendre()
    calculer()
    const alerte = await screen.findByTestId('cal-pompage-alerte-diametre_tubage')
    expect(screen.getByTestId('cal-pompage-champ-diametre_tubage_mm')).toContainElement(alerte)
    expect(alerte).toHaveTextContent('La pompe ne passe pas dans le tubage')
    expect(alerte).toHaveTextContent('Message serveur du tubage.')
  })

  it('sans réservoir, la carte dit pourquoi elle est absente', async () => {
    pompage.mockResolvedValue({ data: RESULTAT_VIDE })
    rendre()
    calculer()
    expect(await screen.findByTestId('cal-pompage-bilan-motif')).toHaveTextContent(
      `Bilan du réservoir non calculé : ${RESULTAT_VIDE.bilan_reservoir.motif}`)
    expect(screen.queryByTestId('cal-pompage-bilan')).toBeNull()
  })
})

describe('ACAL811 — le verdict des modules en série contre la fenêtre du variateur', () => {
  const CHAINES = RESULTAT.chaines_variateur
  const avecChaines = (surcharge) => ({
    ...RESULTAT, chaines_variateur: { ...CHAINES, ...surcharge },
  })

  it('le groupe « Le champ solaire » propose série et parallèles, et les modules posés', async () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    const groupe = screen.getByTestId('cal-pompage-groupe-champ_solaire')
    for (const cle of ['modules_en_serie', 'chaines_paralleles']) {
      expect(groupe).toContainElement(screen.getByTestId(`cal-pompage-champ-${cle}`))
    }
    calculer()
    await screen.findByTestId('cal-pompage-chaines')
    expect(groupe).toHaveTextContent(`Modules posés : ${CHAINES.modules_poses}`)
  })

  it('champ au sol seul (surfaces de pose, aucun pan tracé) : « Modules posés » compte les 420 modules, comme la barre du projet', async () => {
    layout.mockResolvedValue({ data: { roof_layout: { zones: [{ id: 'PAN-A', vertices: [] }],
      poseSurfaces: [{ kind: 'sol', id: 'sol-1', moduleWc: 550, engine: { modules: 420 } }] } } })
    rendre()
    expect(await screen.findByText('Modules posés : 420')).toBeInTheDocument()
  })

  it('ACAL1669 — les modules posés sont lus du document avant tout calcul ; le bandeau nomme le mois bas en clair', async () => {
    layout.mockResolvedValue({ data: { roof_layout: { zones: [{ geometry: { panels: Array.from({ length: 13 }, () => ({})) } }] } } })
    pompage.mockResolvedValue({ data: { ...RESULTAT, chaines_variateur: null, erreurs: { mois_niveau_bas: ['À renseigner.'] } } })
    rendre()
    const groupe = screen.getByTestId('cal-pompage-groupe-champ_solaire')
    expect(await screen.findByText('Modules posés : 13')).toBeInTheDocument()
    expect(groupe).not.toHaveTextContent('Modules posés : —')
    calculer()
    const bandeau = await screen.findByTestId('cal-pompage-bandeau')
    expect(bandeau).toHaveTextContent('à renseigner : mois où le niveau d’eau est le plus bas')
    expect(bandeau).not.toHaveTextContent('mois_niveau_bas')
  })

  it('conforme : icône ET mot, Voc à froid, fenêtre et température du site', async () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    calculer()
    const ligne = await screen.findByTestId('cal-pompage-chaines')
    expect(ligne).toHaveTextContent('✔ Conforme')
    expect(ligne).toHaveTextContent(`${CHAINES.serie} modules en série : Voc à froid ${CHAINES.voc_froid_v} V`)
    expect(ligne).toHaveTextContent(
      `le variateur accepte ${CHAINES.fenetre.longueur_min} à ${CHAINES.fenetre.longueur_max} modules`)
    // R70 — la source en mots (jamais le code « tmy_noct »), et les nombres à la française.
    expect(ligne).toHaveTextContent('source : année type (TMY) et NOCT de la fiche')
    expect(ligne).not.toHaveTextContent(CHAINES.temperatures.source)
  })

  it('R70 — « source : tmy » et « 4.18 °C » s’écrivent en clair : « année type (TMY) » et « 4,18 °C »', async () => {
    pompage.mockResolvedValue({ data: avecChaines({
      voc_froid_v: 627.5, temperatures: { froid_c: 4.18, chaud_c: 68.5, source: 'tmy', mention: null },
    }) })
    rendre()
    calculer()
    const ligne = await screen.findByTestId('cal-pompage-chaines')
    expect(ligne).toHaveTextContent('Températures du site : 4,18 °C à froid, 68,5 °C à chaud')
    expect(ligne).toHaveTextContent('source : année type (TMY)')
    expect(ligne).toHaveTextContent('Voc à froid 627,5 V')
    expect(ligne).not.toHaveTextContent(/source : tmy/)
    expect(ligne).not.toHaveTextContent('4.18')
  })

  it('21 modules : « Hors fenêtre » en rouge, en mots simples, avec la longueur maximale', async () => {
    pompage.mockResolvedValue({ data: avecChaines({
      verdict: 'hors_fenetre', serie: 21, voc_froid_v: 1097,
      motif: 'trop longue : Voc à froid 1 097 V au-dessus des 1 000 V du variateur' }) })
    rendre()
    calculer()
    const ligne = await screen.findByTestId('cal-pompage-chaines')
    expect(ligne).toHaveTextContent('✖ Hors fenêtre')
    expect(ligne).not.toHaveTextContent('Conforme')
    expect(ligne).toHaveClass('text-destructive')
    expect(ligne).toHaveTextContent('Trop de modules en série : la tension à froid dépasse ce que le variateur accepte')
    expect(ligne).toHaveTextContent(`21 modules en série`)
    // Lot 21 — le motif chiffré suit sans répéter « trop longue : » (la phrase du dessus le dit déjà)
    expect(ligne).toHaveTextContent('Voc à froid 1 097 V au-dessus des 1 000 V du variateur')
    expect(ligne).not.toHaveTextContent('trop longue')
    expect(ligne).toHaveTextContent(`à ${CHAINES.fenetre.longueur_max} modules`)
  })

  it('non vérifiable : « À vérifier », jamais vert, et le champ à saisir est nommé sous lui', async () => {
    pompage.mockResolvedValue({ data: RESULTAT_VIDE })
    rendre()
    calculer()
    const ligne = await screen.findByTestId('cal-pompage-chaines')
    expect(ligne).toHaveTextContent('⚠ À vérifier')
    expect(ligne).not.toHaveTextContent('Conforme')
    const sousChamp = screen.getByTestId('cal-pompage-alerte-chaine_a_saisir')
    expect(screen.getByTestId('cal-pompage-champ-modules_en_serie')).toContainElement(sousChamp)
    expect(sousChamp).toHaveTextContent(RESULTAT_VIDE.chaines_variateur.motif)
    // Lot 90 (B28) — ce qui manque et où le saisir, jamais « — modules en série : Voc à froid — ».
    expect(ligne).toHaveTextContent('le nombre de modules par chaîne manque. Saisissez-le dans « Modules en série ».')
    expect(ligne.querySelector('p').textContent).not.toContain('—')
  })
})

describe('Lot 20 — les verdicts du pompage suivent les jetons du thème (lisibles sur la carte blanche)', () => {
  // Une teinte pâle faite pour un fond sombre (`text-amber-200`, `text-emerald-300`,
  // `text-red-300`…) est illisible en thème clair : les verdicts portent les
  // jetons `success-text` / `warning-text` / `destructive`, qui changent avec le thème.
  const PALE = /(^|\s)(text|bg|border)-(amber|emerald|red|green|yellow)-\d/
  const classes = (el) => el.className

  it('conforme : success-text ; hors fenêtre : destructive ; à vérifier : warning-text', async () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    calculer()
    const conforme = await screen.findByTestId('cal-pompage-chaines')
    expect(conforme).toHaveClass('text-success-text')
    expect(classes(conforme)).not.toMatch(PALE)
    cleanup()
    pompage.mockResolvedValue({ data: RESULTAT_VIDE })
    rendre()
    calculer()
    const aVerifier = await screen.findByTestId('cal-pompage-chaines')
    expect(aVerifier).toHaveClass('text-warning-text')
    expect(classes(aVerifier)).not.toMatch(PALE)
    const sousChamp = screen.getByTestId('cal-pompage-alerte-chaine_a_saisir')
    expect(sousChamp).toHaveClass('text-warning-text')
    expect(classes(sousChamp)).not.toMatch(PALE)
  })

  it('avertissements servis, bandeau et appoint : jetons du thème, aucune teinte pâle', async () => {
    pompage.mockResolvedValue({ data: { ...RESULTAT, avertissements: ['Avertissement servi'],
      erreurs: { mois_niveau_bas: ['À renseigner.'] } } })
    rendre()
    calculer()
    const bandeau = await screen.findByTestId('cal-pompage-bandeau')
    expect(bandeau).toHaveClass('text-destructive', 'bg-destructive/10', 'border-destructive/40')
    expect(classes(bandeau)).not.toMatch(PALE)
    cleanup()
    pompage.mockResolvedValue({ data: { ...RESULTAT, avertissements: ['Avertissement servi'] } })
    rendre()
    calculer()
    const avert = await screen.findByText('Avertissement servi')
    expect(avert).toHaveClass('text-warning-text')
    expect(classes(avert)).not.toMatch(PALE)
    expect(classes(screen.getByTestId('cal-pompage-appoint'))).not.toMatch(PALE)
  })
})

describe('ACAL815 — « Pompage direct » contre « Avec le réservoir »', () => {
  it('les deux cartes se lisent sur l’exemple du contrat : 6,0 m³/h contre 2,4 m³/h', async () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    calculer()
    const bloc = await screen.findByTestId('cal-pompage-comparaison')
    const [direct, avec] = bloc.querySelectorAll('[data-option]')
    expect(direct).toHaveAttribute('data-option', 'direct')
    expect(direct).toHaveTextContent('Pompage direct')
    expect(direct).toHaveTextContent('Débit de conception : 6,0 m³/h')
    expect(direct).toHaveTextContent('Mois critique : Jan')
    expect(avec).toHaveAttribute('data-option', 'avec_reservoir')
    expect(avec).toHaveTextContent('Avec le réservoir')
    expect(avec).toHaveTextContent('Débit de conception : 2,4 m³/h')
    expect(avec).toHaveTextContent('Mois critique : Déc')
    expect(avec).toHaveTextContent('Jours où l\'eau manque : 0')
  })

  it('sans heures de demande, la carte « direct » dit quel champ remplir', async () => {
    const comparaison = { ...RESULTAT.comparaison_reservoir, direct: null,
      motif: 'fenêtre de demande non saisie' }
    pompage.mockResolvedValue({ data: { ...RESULTAT, comparaison_reservoir: comparaison } })
    rendre()
    calculer()
    const bloc = await screen.findByTestId('cal-pompage-comparaison')
    const direct = bloc.querySelector('[data-option="direct"]')
    expect(direct).toHaveTextContent('fenêtre de demande non saisie')
    expect(direct).toHaveTextContent('Heures par jour où l’on tire l’eau')
    expect(direct).not.toHaveTextContent('Débit de conception')
    expect(screen.getByLabelText(/Heures par jour où l’on tire l’eau/)).toHaveAttribute('step', 'any')
  })

  it('R70 — sans heures de demande ni réservoir, chaque carte ne dit que son propre motif', async () => {
    const comparaison = { direct: null, avec_reservoir: null,
      motif: 'fenêtre de demande non saisie ; aucun réservoir déclaré' }
    pompage.mockResolvedValue({ data: { ...RESULTAT, comparaison_reservoir: comparaison } })
    rendre()
    calculer()
    const bloc = await screen.findByTestId('cal-pompage-comparaison')
    const direct = bloc.querySelector('[data-option="direct"]')
    const avec = bloc.querySelector('[data-option="avec_reservoir"]')
    expect(direct).toHaveTextContent('Non calculé : fenêtre de demande non saisie')
    expect(direct).not.toHaveTextContent('réservoir déclaré')
    expect(direct).toHaveTextContent('Heures par jour où l’on tire l’eau')
    expect(avec).toHaveTextContent('Non calculé : aucun réservoir déclaré')
    expect(avec).not.toHaveTextContent('fenêtre de demande')
    expect(avec).not.toHaveTextContent('Heures par jour où l’on tire l’eau')
  })

  it('R70 — un motif sans carte désignée (« besoin non saisi ») reste sur les deux cartes', async () => {
    pompage.mockResolvedValue({ data: { ...RESULTAT,
      comparaison_reservoir: { direct: null, avec_reservoir: null, motif: 'besoin non saisi' } } })
    rendre()
    calculer()
    const bloc = await screen.findByTestId('cal-pompage-comparaison')
    for (const carte of bloc.querySelectorAll('[data-option]')) {
      expect(carte).toHaveTextContent('Non calculé : besoin non saisi')
    }
  })
})

describe('ACAL821 — plusieurs pompes sur le même variateur', () => {
  const POMPES = RESULTAT.pompes_variateur
  const avecPompes = (surcharge) => ({ ...RESULTAT, pompes_variateur: { ...POMPES, ...surcharge } })

  it('saisie : ajouter, retirer, choisir le mode ; un kW vide n’est jamais envoyé', () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    const ajouter = screen.getByRole('button', { name: 'Ajouter une pompe' })
    fireEvent.click(ajouter)
    fireEvent.click(ajouter)
    fireEvent.click(ajouter)
    fireEvent.change(screen.getByLabelText('Nom de la pompe 1'), { target: { value: 'Secteur A' } })
    fireEvent.change(screen.getByLabelText('kW de plaque de la pompe 1'), { target: { value: '1.1' } })
    fireEvent.change(screen.getByLabelText('kW de plaque de la pompe 2'), { target: { value: '1.1' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Retirer' })[2])
    expect(screen.queryByLabelText('kW de plaque de la pompe 3')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'À tour de rôle' }))
    calculer()
    expect(pompage.mock.calls[0][1]).toEqual({
      pompes_variateur: [{ nom: 'Secteur A', kw: '1.1' }, { kw: '1.1' }],
      mode_pompes: 'a_tour_de_role',
    })
  })

  it('ACAL821 — un kW tapé puis vidé n’est jamais envoyé (ni chaîne vide, ni clé)', () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    const ajouter = screen.getByRole('button', { name: 'Ajouter une pompe' })
    fireEvent.click(ajouter)
    fireEvent.click(ajouter)
    fireEvent.change(screen.getByLabelText('Nom de la pompe 1'), { target: { value: 'Secteur A' } })
    fireEvent.change(screen.getByLabelText('kW de plaque de la pompe 1'), { target: { value: '1.1' } })
    fireEvent.change(screen.getByLabelText('Nom de la pompe 2'), { target: { value: 'B' } })
    fireEvent.change(screen.getByLabelText('kW de plaque de la pompe 2'), { target: { value: '1.1' } })
    fireEvent.change(screen.getByLabelText('kW de plaque de la pompe 2'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ensemble' }))
    calculer()
    expect(pompage.mock.calls[0][1].pompes_variateur)
      .toEqual([{ nom: 'Secteur A', kw: '1.1' }, { nom: 'B' }])
  })

  it('conforme : « 4,4 kW demandés sur 5,5 kW : conforme »', async () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    calculer()
    expect(await screen.findByTestId('cal-pompage-pompes'))
      .toHaveTextContent('4,4 kW demandés sur 5,5 kW : conforme')
  })

  it('dépasse : « 6,6 kW demandés sur 5,5 kW : le variateur est trop petit »', async () => {
    pompage.mockResolvedValue({ data: avecPompes({ verdict: 'depasse', kw_demande: 6.6, reserve_kw: -1.1,
      motif: '6,6 kW de pompes au-dessus des 5,5 kW du variateur' }) })
    rendre()
    calculer()
    const ligne = await screen.findByTestId('cal-pompage-pompes')
    expect(ligne).toHaveTextContent('6,6 kW demandés sur 5,5 kW : le variateur est trop petit')
    expect(ligne).not.toHaveTextContent(': conforme')
  })

  it('non vérifiable : « À vérifier » ; sans liste, la ligne est absente', async () => {
    pompage.mockResolvedValue({ data: avecPompes({ verdict: 'non_verifiable', kw_demande: null,
      kw_variateur: null, reserve_kw: null, motif: 'mode de marche non saisi (ensemble ou à tour de rôle)' }) })
    rendre()
    calculer()
    const ligne = await screen.findByTestId('cal-pompage-pompes')
    expect(ligne).toHaveTextContent('À vérifier : mode de marche non saisi')
    expect(ligne.textContent.split('mode de marche non saisi')).toHaveLength(2)
    cleanup()
    pompage.mockResolvedValue({ data: avecPompes({ verdict: 'non_verifiable', kw_demande: null,
      kw_variateur: null, reserve_kw: null, motif: 'aucun variateur retenu' }) })
    rendre()
    calculer()
    const sansVariateur = await screen.findByTestId('cal-pompage-pompes')
    expect(sansVariateur).toHaveTextContent('À vérifier : aucun variateur retenu')
    expect(sansVariateur).not.toHaveTextContent('kW de plaque ou mode non saisi')
    cleanup()
    pompage.mockResolvedValue({ data: RESULTAT_VIDE })
    rendre()
    calculer()
    await screen.findByTestId('cal-pompage-hmt')
    expect(screen.queryByTestId('cal-pompage-pompes')).toBeNull()
  })
})

describe('ACAL820 — appoint réseau ou groupe sur le bus DC du variateur', () => {
  const APPOINT = RESULTAT.appoint_variateur
  const avecAppoint = (surcharge) => ({ ...RESULTAT, appoint_variateur: { ...APPOINT, ...surcharge } })

  it('le choix « Réseau » part dans le corps ; « Pas d’appoint » ne l’envoie pas', () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    fireEvent.click(screen.getByRole('button', { name: 'Réseau' }))
    calculer()
    expect(pompage.mock.calls[0][1]).toEqual({ appoint: 'reseau' })
    fireEvent.click(screen.getByRole('button', { name: 'Pas d’appoint' }))
    calculer()
    expect(pompage.mock.calls[1][1]).toEqual({})
  })

  it('vmp_sous_bus (exemple du contrat) : le champ ne passe pas au-dessus du bus, en rouge', async () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    calculer()
    const ligne = await screen.findByTestId('cal-pompage-appoint')
    expect(ligne).toHaveTextContent('Appoint : le variateur est alimenté par le réseau ou un groupe en plus des panneaux')
    expect(ligne).toHaveTextContent('Le champ ne passe pas au-dessus du bus : l’appoint fait tout le travail')
    expect(ligne).not.toHaveTextContent('Conforme')
    expect(ligne).toHaveClass('text-destructive')
  })

  it('ACAL820 — « Tension trop haute à froid » et « Conforme » se lisent en mots ; « Groupe » envoie groupe', async () => {
    pompage.mockResolvedValue({ data: avecAppoint({ verdict: 'voc_au_dessus_limite' }) })
    rendre()
    calculer()
    const trop = await screen.findByTestId('cal-pompage-appoint')
    expect(trop).toHaveTextContent('Tension trop haute à froid')
    expect(trop).not.toHaveTextContent('Conforme')
    cleanup()
    pompage.mockResolvedValue({ data: avecAppoint({ verdict: 'conforme' }) })
    rendre()
    calculer()
    expect(await screen.findByTestId('cal-pompage-appoint')).toHaveTextContent('Conforme')
    cleanup()
    pompage.mockClear()
    rendre()
    fireEvent.click(screen.getByRole('button', { name: 'Groupe' }))
    calculer()
    expect(pompage.mock.calls.at(-1)[1]).toEqual({ appoint: 'groupe' })
  })

  it('sans tension redressée publiée : la ligne nomme la fiche à compléter ; sans appoint : absente', async () => {
    pompage.mockResolvedValue({ data: avecAppoint({ verdict: 'non_verifiable', vmp_chaud_v: null,
      motif: 'tension redressée du bus DC non publiée (var_bus_dc_redresse_v)' }) })
    rendre()
    calculer()
    expect(await screen.findByTestId('cal-pompage-appoint'))
      .toHaveTextContent('À vérifier : tension redressée du bus non publiée sur la fiche du variateur')
    cleanup()
    pompage.mockResolvedValue({ data: RESULTAT_VIDE })
    rendre()
    calculer()
    await screen.findByTestId('cal-pompage-hmt')
    expect(screen.queryByTestId('cal-pompage-appoint')).toBeNull()
  })

  it('ACAL820 — le choix « Appoint » et sa ligne se lisent SOUS « Le champ solaire », dans son groupe', async () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    calculer()
    const ligne = await screen.findByTestId('cal-pompage-appoint')
    const groupe = screen.getByTestId('cal-pompage-groupe-champ_solaire')
    const titre = groupe.querySelector('legend')
    expect(titre).toHaveTextContent('Le champ solaire')
    expect(groupe).toContainElement(ligne)
    expect(groupe).toContainElement(screen.getByRole('group', { name: 'Appoint' }))
    // « sous » : le titre du groupe précède la ligne dans l'ordre du document.
    expect(titre.compareDocumentPosition(ligne) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('ACAL821 — les boutons de la liste de pompes se touchent au doigt', () => {
  it('ACAL821 — « Ajouter une pompe », « Retirer », « Ensemble », « À tour de rôle » : hauteur minimale 44 px', () => {
    rendre()
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter une pompe' }))
    for (const nom of ['Ajouter une pompe', 'Retirer', 'Ensemble', 'À tour de rôle']) {
      expect(screen.getByRole('button', { name: nom })).toHaveClass('min-h-[44px]')
    }
  })
})

describe('AGR125 — la HMT calculée comme au devis (pertes singulières, pression)', () => {
  it('les champs sont vides par défaut et en step="any"', () => {
    rendre()
    for (const re of [/Pertes singulières/, /Pression de service/]) {
      const champ = screen.getByLabelText(re)
      expect(champ).toHaveValue(null)
      expect(champ).toHaveAttribute('step', 'any')
    }
  })

  it('envoie pertes_singulieres_m et pression_service_bar tapés, tels quels', () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    fireEvent.change(screen.getByLabelText(/Pertes singulières/), { target: { value: '1.35' } })
    fireEvent.change(screen.getByLabelText(/Pression de service/), { target: { value: '2.5' } })
    calculer()
    expect(pompage).toHaveBeenCalledWith(1, expect.objectContaining({
      pertes_singulieres_m: '1.35', pression_service_bar: '2.5',
    }))
  })

  it('n’envoie PAS un champ resté vide (aucun défaut inventé)', () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    fireEvent.change(screen.getByLabelText(/Débit souhaité/), { target: { value: '8' } })
    calculer()
    const corps = pompage.mock.calls[0][1]
    expect(corps).toEqual({ debit_souhaite_m3h: '8' })
    expect(corps).not.toHaveProperty('pertes_singulieres_m')
    expect(corps).not.toHaveProperty('pression_service_bar')
  })

  it('affiche le message « manquant » du serveur sous le champ HMT et dans le bandeau', async () => {
    const manquant = 'Renseignez la HMT, ou toutes ses composantes pour qu’elle soit '
      + 'calculée comme au devis — manquant : pertes singulières, pression de service.'
    pompage.mockResolvedValue({ data: { ...RESULTAT_VIDE, erreurs: { hmt_saisie: manquant } } })
    rendre()
    calculer()
    expect(await screen.findByTestId('cal-pompage-erreur-hmt_saisie'))
      .toHaveTextContent('manquant : pertes singulières, pression de service')
    expect(screen.getByTestId('cal-pompage-bandeau')).toBeInTheDocument()
  })

  it('lot 66 — une composante manquante : le message sous SON champ, le bandeau la nomme, rien sous « HMT saisie »', async () => {
    const message = 'À renseigner pour calculer la HMT comme au devis (pertes singulières), ou saisissez la HMT.'
    pompage.mockResolvedValue({ data: { ...RESULTAT_VIDE, erreurs: { pertes_singulieres_m: message } } })
    rendre()
    calculer()
    expect(await screen.findByTestId('cal-pompage-erreur-pertes_singulieres_m')).toHaveTextContent(message)
    expect(screen.queryByTestId('cal-pompage-erreur-hmt_saisie')).toBeNull()
    expect(screen.getByTestId('cal-pompage-bandeau')).toHaveTextContent('Pertes singulières (m)')
    expect(screen.getByTestId('cal-pompage-bandeau')).not.toHaveTextContent('HMT saisie')
  })
})
/* T4-U3-012 — le panneau PART des valeurs de pompage déclarées sur le lead (`prefill_lead.pompage`, design-context),
   chacune avec sa provenance ; une valeur tapée l'emporte toujours ; rien n'est préréglé sans lead. */
describe('T4-U3-012 — préremplissage depuis la fiche du lead', () => {
  const PREFILL = exempleContrat('calepinage', 'calepinage_design_context').prefill_lead
  const servirPrefill = () => designContext.mockResolvedValue({ data: { ...exempleContrat('calepinage', 'calepinage_design_context'), prefill_lead: PREFILL } })

  it('les quatre valeurs du lead sont posées, chacune avec « Repris de la fiche du lead » et sa provenance', async () => {
    servirPrefill()
    rendre()
    expect(await screen.findByDisplayValue('40')).toHaveAttribute('name', 'niveau_statique_m')
    expect(screen.getByLabelText(/HMT saisie/)).toHaveValue(80)
    expect(screen.getByLabelText(/Débit que donne le forage/)).toHaveValue(25)
    expect(screen.getByLabelText(/Débit souhaité/)).toHaveValue(20)
    expect(screen.getByTestId('cal-pompage-champ-niveau_statique_m')).toHaveTextContent('Repris de la fiche du lead · Mesuré en visite')
    expect(screen.getByTestId('cal-pompage-champ-debit_exploitation_m3h')).toHaveTextContent('Repris de la fiche du lead · Essai de pompage')
    expect(screen.getByTestId('cal-pompage-champ-debit_souhaite_m3h')).toHaveTextContent(/^.*Repris de la fiche du lead$/)
    // Lot 69 — le besoin déclaré sur la fiche (80 m³/j) est repris ; les heures de pompage restent vides (7 h du serveur).
    expect(screen.getByLabelText(/Besoin en eau/)).toHaveValue(80)
    expect(screen.getByTestId('cal-pompage-champ-besoin_m3_jour')).toHaveTextContent('Repris de la fiche du lead · Déclaré par le client')
    expect(screen.getByLabelText(/Heures de pompage par jour/)).toHaveValue(null)
  })

  it('lot 69 — un besoin tapé dans l’atelier n’est jamais écrasé par celui du lead', async () => {
    servirPrefill()
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    await screen.findByDisplayValue('40')
    fireEvent.change(screen.getByLabelText(/Besoin en eau/), { target: { value: '55' } })
    expect(screen.getByTestId('cal-pompage-champ-besoin_m3_jour')).not.toHaveTextContent('Repris de la fiche du lead')
    calculer()
    expect(pompage.mock.calls[0][1]).toMatchObject({ besoin_m3_jour: '55' })
    expect(pompage.mock.calls[0][1]).not.toHaveProperty('heures_pompage')
  })

  it('une valeur tapée l’emporte (la mention s’efface) ; le calcul envoie les valeurs du lead et la saisie', async () => {
    servirPrefill()
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    await screen.findByDisplayValue('40')
    fireEvent.change(screen.getByLabelText(/HMT saisie/), { target: { value: '95' } })
    expect(screen.getByLabelText(/HMT saisie/)).toHaveValue(95)
    expect(screen.getByTestId('cal-pompage-champ-hmt_saisie')).not.toHaveTextContent('Repris de la fiche du lead')
    calculer()
    expect(pompage.mock.calls[0][1]).toMatchObject({ niveau_statique_m: 40, hmt_saisie: '95', debit_exploitation_m3h: 25, debit_souhaite_m3h: 20 })
  })

  it('sans lead (`prefill_lead: null`) : aucun champ prérempli, aucune mention', async () => {
    rendre()
    await new Promise((r) => { queueMicrotask(r) })
    expect(screen.getByLabelText(/Niveau statique/)).toHaveValue(null)
    expect(screen.queryByText(/Repris de la fiche du lead/)).toBeNull()
  })
})

describe('ACAL877 — le « ? » des grandeurs du pompage', () => {
  const servirRegistre = async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const { fichierContrat } = await import('../../../test/fixtures/contractSamples')
    const registre = JSON.parse(readFileSync(
      join(fichierContrat('calepinage', 'x'), '..', '..', 'data', 'explications.json'), 'utf8')).entrees
    explications.mockResolvedValue({ data: { entrees: registre } })
    return registre
  }

  it('chaque grandeur a son « ? » ; le débit à la HMT cite la valeur servie', async () => {
    const userEvent = (await import('@testing-library/user-event')).default
    const { remplirPhrase } = await import('../commun/useExplications')
    const registre = await servirRegistre()
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    calculer()
    await screen.findByTestId('cal-pompage-hmt')
    for (const cle of ['hmt', 'debit_hmt', 'pompe', 'variateur', 'autonomie', 'source_irradiation',
      'm3_mensuels', 'couverture']) {
      expect(document.querySelector(`[data-grandeur="pompage.${cle}"]`), cle).not.toBeNull()
    }
    await userEvent.click(document.querySelector('[data-grandeur="pompage.debit_hmt"]'))
    const phrase = remplirPhrase(registre.find((e) => e.cle === 'pompage.debit_hmt'), RESULTAT)
    expect(phrase).toContain('Débit lu sur la courbe')
    expect(phrase).toContain('8,2 m³/h')
    expect(await screen.findByText(phrase)).toBeInTheDocument()
  })

  it('pompe sans courbe : la phrase dit pourquoi les volumes sont omis', async () => {
    const userEvent = (await import('@testing-library/user-event')).default
    const { remplirPhrase } = await import('../commun/useExplications')
    const registre = await servirRegistre()
    pompage.mockResolvedValue({ data: RESULTAT_VIDE })
    rendre()
    calculer()
    const absent = await screen.findByTestId('cal-pompage-volumes-absents')
    const bouton = absent.querySelector('[data-grandeur="pompage.volumes_omis"]')
    expect(bouton).not.toBeNull()
    // ACAL877 : la bulle s'ouvre et la phrase du registre dit pourquoi le volume est omis.
    await userEvent.click(bouton)
    const phrase = remplirPhrase(registre.find((e) => e.cle === 'pompage.volumes_omis'), RESULTAT_VIDE)
    expect(phrase).toContain('sans courbe')
    expect(phrase).toContain('aucun volume')
    expect(await screen.findByText(phrase)).toBeInTheDocument()
    expect(document.querySelector('[data-grandeur="pompage.m3_mensuels"]')).toBeNull()
  })
})

describe('Lot 69 — le calcul ÉCRIT dans le calepinage : l\u2019écran le dit avant et après', () => {
  it('une ligne sous le bouton dit que le calcul enregistre son résultat', () => {
    rendre()
    expect(screen.getByTestId('cal-pompage-aide-calcul')).toHaveTextContent('Le calcul enregistre son résultat dans le calepinage.')
  })

  it('enregistre vrai (forme du contrat) : une confirmation dit ce qui a été enregistré', async () => {
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    calculer()
    expect(await screen.findByTestId('cal-pompage-enregistrement'))
      .toHaveTextContent('Enregistré dans le calepinage : ce dimensionnement.')
  })

  it('enregistre faux (forme du contrat) : la phrase dit que rien n\u2019a été enregistré, avec le motif servi', async () => {
    pompage.mockResolvedValue({ data: RESULTAT_VIDE })
    rendre()
    calculer()
    expect(await screen.findByTestId('cal-pompage-enregistrement'))
      .toHaveTextContent(`Rien n’a été enregistré dans le calepinage : ${RESULTAT_VIDE.motif_non_enregistre}.`)
  })
})

describe('Lot 69 — la pompe nommée est celle du devis agricole', () => {
  const POMPE_DEVIS = exempleContrat('calepinage', 'calepinage_design_context', 'exemple_pompe_devis').pompe_devis
  const servir = (produit) => {
    designContext.mockResolvedValue({ data: { ...exempleContrat('calepinage', 'calepinage_design_context', 'exemple_vide'),
      prefill_lead: null, pompe_devis: { ...POMPE_DEVIS, produit } } })
    pompage.mockResolvedValue({ data: RESULTAT })
  }

  it('dit « Pompe du devis » avant tout calcul ; une autre sélection n’est qu’une proposition', async () => {
    servir(POMPE_DEVIS.produit)
    rendre()
    expect(await screen.findByTestId('cal-pompage-pompe-devis'))
      .toHaveTextContent(`Pompe du devis ${POMPE_DEVIS.devis.reference} : ${POMPE_DEVIS.designation}`)
    calculer()
    expect(await screen.findByTestId('cal-pompage-pompe')).toHaveTextContent('Autre pompe proposée par le calcul')
    expect(screen.queryByText(/Pompe retenue/)).toBeNull()
  })

  it('la sélection du calcul est la pompe du devis : aucune seconde pompe', async () => {
    servir(RESULTAT.pompe.produit)
    rendre()
    await screen.findByTestId('cal-pompage-pompe-devis')
    calculer()
    await screen.findByTestId('cal-pompage-variateur')
    expect(screen.queryByTestId('cal-pompage-pompe')).toBeNull()
    // D-ACAL-322 — la même pompe : aucune question.
    expect(screen.queryByTestId('cal-pompage-choix-pompe')).toBeNull()
  })

  it('D-ACAL-322 — deux pompes différentes : l’écran les montre et demande laquelle garder', async () => {
    servir(POMPE_DEVIS.produit)
    rendre()
    await screen.findByTestId('cal-pompage-pompe-devis')
    expect(screen.queryByTestId('cal-pompage-choix-pompe')).toBeNull()
    calculer()
    const question = await screen.findByTestId('cal-pompage-choix-pompe')
    expect(question).toHaveTextContent('Quelle pompe garder ?')
    expect(question).toHaveTextContent(POMPE_DEVIS.designation)
    expect(question).toHaveTextContent(RESULTAT.pompe.nom)
    // Garder celle du devis : le calcul repart tout de suite avec elle.
    pompage.mockResolvedValue({ data: { ...RESULTAT, pompe: { ...RESULTAT.pompe, produit: POMPE_DEVIS.produit, nom: POMPE_DEVIS.designation } } })
    fireEvent.click(within(question).getByRole('button', { name: 'Garder la pompe du devis' }))
    expect(pompage).toHaveBeenLastCalledWith(1, expect.objectContaining({ pompe_gardee: 'devis' }))
    expect(await screen.findByText(/Le dimensionnement est fait avec la pompe du devis/)).toBeInTheDocument()
    expect(screen.queryByTestId('cal-pompage-pompe')).toBeNull()
    // Et le choix se défait.
    fireEvent.click(screen.getByRole('button', { name: 'Laisser le calcul choisir' }))
    expect(pompage).toHaveBeenLastCalledWith(1, expect.objectContaining({ pompe_gardee: 'calcul' }))
  })

  it('D-ACAL-322 — garder la pompe du calcul ne change pas le devis, et l’écran le dit', async () => {
    servir(POMPE_DEVIS.produit)
    rendre()
    await screen.findByTestId('cal-pompage-pompe-devis')
    calculer()
    fireEvent.click(await screen.findByTestId('cal-pompage-garder-calcul'))
    expect(pompage).toHaveBeenLastCalledWith(1, expect.objectContaining({ pompe_gardee: 'calcul' }))
    const question = await screen.findByTestId('cal-pompage-choix-pompe')
    expect(question).toHaveTextContent('Le devis vend toujours')
    expect(question).toHaveTextContent('pour la changer, modifiez le devis')
    expect(within(question).queryByTestId('cal-pompage-garder-calcul')).toBeNull()
    expect(within(question).getByTestId('cal-pompage-garder-devis')).toBeEnabled()
  })

  it('D-ACAL-322 — un choix enregistré se recharge et repart avec le calcul', async () => {
    designContext.mockResolvedValue({ data: { ...exempleContrat('calepinage', 'calepinage_design_context', 'exemple_vide'),
      prefill_lead: null, pompe_devis: POMPE_DEVIS, pompage_saisie: { pompe_gardee: 'devis', heures_pompage: 6 } } })
    pompage.mockResolvedValue({ data: { ...RESULTAT_VIDE, erreurs: {} } })
    rendre()
    await screen.findByDisplayValue('6')
    calculer()
    expect(pompage).toHaveBeenLastCalledWith(1, expect.objectContaining({ pompe_gardee: 'devis', heures_pompage: 6 }))
    // La pompe du devis ne convient pas (aucune pompe servie) : la sortie reste offerte.
    const question = await screen.findByTestId('cal-pompage-choix-pompe')
    expect(question).toHaveTextContent('elle n’a pas pu être dimensionnée')
    expect(within(question).getByRole('button', { name: 'Laisser le calcul choisir' })).toBeEnabled()
  })
})

describe('Lot 69 — réouverture : la saisie enregistrée prime sur la fiche du lead', () => {
  it('recharge les champs enregistrés et les reposte ; le lead ne complète que le reste', async () => {
    designContext.mockResolvedValue({ data: { ...exempleContrat('calepinage', 'calepinage_design_context', 'exemple_vide'),
      prefill_lead: { pompage: { besoin_m3_jour: { valeur: 80 }, niveau_statique_m: { valeur: 35 } } },
      pompage_saisie: { besoin_m3_jour: 120, heures_pompage: 6 } } })
    pompage.mockResolvedValue({ data: RESULTAT })
    rendre()
    await screen.findByDisplayValue('120')
    expect(screen.getByDisplayValue('35')).toBeInTheDocument()
    expect(screen.queryByDisplayValue('80')).toBeNull()
    expect(screen.queryByTestId('cal-pompage-repris-besoin_m3_jour')).toBeNull()
    calculer()
    expect(pompage).toHaveBeenCalledWith(1, expect.objectContaining({
      besoin_m3_jour: 120, heures_pompage: 6, niveau_statique_m: 35 }))
  })
})

describe('P99-15 — l’atelier de pompage dit l’écart avec le devis', () => {
  const NOM = 'calepinage_design_context'
  const monter = (devisPompage, poses) => {
    const base = exempleContrat('calepinage', NOM)
    const toit = { zones: [{ id: 'z1', corners: [[33, -7], [33, -7.1], [33.1, -7]], geometry: { count: poses, kwc: poses * 0.71 } }] }
    render(<MemoryRouter><OutilPosePompage phrase="Outil de pose." contexte={{ ...base,
      cible: { ...base.cible, devis_agricole: { id: 77, reference: 'DEV-202611-0077' } },
      geometrie: { ...base.geometrie, roof_layout: toit }, devis_pompage: devisPompage }} /></MemoryRouter>)
  }
  const servi = () => exempleContrat('calepinage', NOM, 'exemple_devis_pompage').devis_pompage

  it('22 au devis, 17 posés : les deux nombres et le geste vers le devis lié', () => {
    monter(servi(), 17)
    expect(screen.getByRole('alert')).toHaveTextContent('22 panneaux au devis, 17 posés dans l’atelier.')
    expect(screen.getByRole('link', { name: 'Mettre à jour le devis' })).toHaveAttribute('href', '/ventes/devis/77')
  })

  it('P99-16 — variateur supprimé du devis : la phrase est dite à l’atelier', () => {
    monter({ ...servi(), variateur: false }, 22)
    expect(screen.getByRole('alert')).toHaveTextContent('Ce devis n’a plus de variateur : les chaînes ne peuvent pas être vérifiées.')
  })

  it('devis non lié : l’écart se lit, sans geste sans issue', () => {
    monter({ ...servi(), lie: false }, 17)
    expect(screen.getByRole('alert')).toHaveTextContent('17 posés')
    expect(screen.queryByRole('link', { name: 'Mettre à jour le devis' })).toBeNull()
  })

  it.each([[{}, 22], [{ brouillon: false }, 17], [{}, 0]])('rien n’est dit (%o, %i posés)', (ecart, poses) => {
    monter({ ...servi(), ...ecart }, poses)
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
