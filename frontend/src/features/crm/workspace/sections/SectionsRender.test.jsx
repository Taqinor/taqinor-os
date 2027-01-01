import { useReducer } from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { axe } from 'vitest-axe'
import * as axeMatchers from 'vitest-axe/matchers'
import { initState, dirtyKeys, reducer, toPayload } from '../draftCore'
import fieldLabels from '../fieldLabels'
import { sectionDuChamp } from '../missingFields'
import { nettoyerSectionsPane, sectionsPaneBase } from '../../../../test/sectionsPaneSetup'
import { documentContrat } from '../../../../test/fixtures/contractSamples'
import SectionContact from './SectionContact'
import SectionPipeline from './SectionPipeline'
import SectionEnergie, { SectionPompage, SectionEquipements } from './SectionEnergie'
import SectionSite from './SectionSite'
import SectionVisite from './SectionVisite'
import SectionDivers, { SectionOrigine, SectionWebQuestionnaire } from './SectionDivers'
import SectionPro from './SectionPro'
import SectionsPane from '../SectionsPane'
import { COLD_STAGE } from '../../stages'

expect.extend(axeMatchers)

/* LW11 — rendu des 6 fichiers de sections. On neutralise les dépendances qui
   feraient un appel réseau au montage (doublons live, canaux, champs perso,
   AppointmentBooker) : ce test vérifie le PORT DES CHAMPS, pas ces satellites. */
const doublons = vi.hoisted(() => ({ cherche: [], rendus: [] }))
vi.mock('../../../../hooks/useDuplicateCheck', () => ({
  useDuplicateCheck: (telephone) => { doublons.cherche.push(telephone); return doublons.rendus },
}))
vi.mock('../../useCanaux', () => ({ default: () => ({ labels: { walk_in: 'Visite/Walk-in' } }) }))
vi.mock('../../../../components/AssigneePicker', () => ({ default: () => <div data-testid="assignee" /> }))
vi.mock('../../../../components/CustomFieldsInput', () => ({ default: () => null }))
vi.mock('../../../../pages/crm/leads/AppointmentBooker', () => ({ default: () => <div data-testid="booker" /> }))
// ALEA55 — la modale de planification (module visites) : seul son ouverture compte ici.
vi.mock('../../relances/PlanifierVisiteModal', () => ({
  default: ({ open, leadId }) => (open ? <div data-testid="modal-planifier-visite" data-lead={leadId} /> : null),
}))

afterEach(nettoyerSectionsPane)

const base = sectionsPaneBase('create')
const createState = () => initState({ mode: 'create', currentUserId: 1 })

describe('LW11 — rendu des sections (port 1:1 des champs)', () => {
  it('SectionContact rend #lf-nom, tel, whatsapp, ville, email, GPS', () => {
    render(<SectionContact state={createState()} {...base} />)
    expect(document.querySelector('#lf-nom')).toBeInTheDocument()
    expect(document.querySelector('#lf-telephone')).toBeInTheDocument()
    expect(document.querySelector('#lf-whatsapp')).toBeInTheDocument()
    expect(document.querySelector('#lf-ville')).toBeInTheDocument()
    expect(document.querySelector('#lf-email')).toBeInTheDocument()
    expect(document.querySelector('#lf-gps-lat')).toBeInTheDocument()
  })

  it('L5F-185 — doublon : numéro cherché dès 8 chiffres, « Ouvrir » ouvre la fiche trouvée, la saisie reste libre', () => {
    const avec = (telephone) => initState({ lead: { id: 3, nom: 'X', telephone }, mode: 'edit' })
    doublons.rendus = [{ id: 9, nom: 'Bravo' }]
    try {
      doublons.cherche.length = 0
      const { unmount } = render(<SectionContact state={avec('0612345')} {...base} />)
      expect(doublons.cherche.every((numero) => numero === '')).toBe(true)      // 7 chiffres : pas cherché
      expect(screen.queryByRole('button', { name: 'Ouvrir Bravo' })).toBeNull()
      unmount()
      const onOpenDuplicate = vi.fn()
      render(<SectionContact state={avec('06 12 34 56')} {...base} refData={{ ...base.refData, onOpenDuplicate }} />)
      expect(doublons.cherche.at(-1)).toBe('06 12 34 56')                        // 8 chiffres : cherché
      fireEvent.click(screen.getByRole('button', { name: 'Ouvrir Bravo' }))
      expect(onOpenDuplicate).toHaveBeenCalledWith(9)
      expect(document.querySelector('#lf-telephone')).not.toBeDisabled()
    } finally { doublons.rendus = [] }
  })

  it('T4-U1-031 — « Vérifier la ville » / « Modifier le rattachement » vit DANS le champ Ville, jamais sur « Email »', () => {
    const state = initState({ lead: { id: 3, nom: 'X', ville: 'Marrakech', ville_reference: 'Marrakech' }, mode: 'edit' })
    render(<SectionContact state={state} {...base} />)
    const bouton = screen.getByRole('button', { name: 'Modifier le rattachement' })
    const champVille = document.querySelector('#lf-ville').closest('.form-group')
    expect(champVille).not.toBeNull()
    expect(champVille.contains(bouton)).toBe(true)
    expect(champVille.contains(document.querySelector('#lf-email'))).toBe(false)
  })

  it('T4-U3-020 — « maroc » (statut inconnue) : la raison SERVIE est imprimée à côté du champ Ville', async () => {
    const { default: crmApi } = await import('../../../../api/crmApi')
    const { reponseContrat } = await import('../../../../test/fixtures/contractSamples')
    const espion = vi.spyOn(crmApi, 'villeStatut').mockResolvedValue(reponseContrat('crm', 'lead_ville_statut', 'exemple_inconnue'))
    try {
      const state = initState({ lead: { id: 4, nom: 'Y', ville: 'maroc' }, mode: 'edit' })
      render(<SectionContact state={state} {...base} />)
      const raison = await screen.findByTestId('lf-ville-raison', {}, { timeout: 3000 })
      expect(raison).toHaveTextContent('ville non reconnue : choisissez-la dans la liste ou posez le point GPS')
      expect(document.querySelector('#lf-ville').closest('.form-group').contains(raison)).toBe(true)
    } finally { espion.mockRestore() }
  })

  it('SectionPipeline rend type/priorité/canal/tags SANS select d\'étape', () => {
    render(<SectionPipeline state={createState()} {...base} />)
    expect(document.querySelector('#lf-type-installation')).toBeInTheDocument()
    expect(document.querySelector('#lf-priorite')).toBeInTheDocument()
    expect(document.querySelector('#lf-canal')).toBeInTheDocument()
    expect(document.querySelector('#lf-tags')).toBeInTheDocument()
    // L'étape est déléguée au StageControl (LW16) — jamais un select ici.
    expect(document.querySelector('#lf-stage')).toBeNull()
  })

  it('SectionEnergie rend la facture (placeholder e2e « ex: 650 ») + raccordement', () => {
    render(<SectionEnergie state={createState()} {...base} />)
    const hiver = document.querySelector('#lf-facture-hiver')
    expect(hiver).toBeInTheDocument()
    expect(hiver.getAttribute('placeholder')).toBe('ex: 650')
    expect(document.querySelector('#lf-raccordement')).toBeInTheDocument()
  })

  // OFFGRID (ajout produit onduleur hors réseau) — crm.Lead.Raccordement.AUCUN
  // ('aucun') : le site n'a jamais été raccordé à l'ONEE (devis hors réseau).
  // Sans cette option le choix backend n'a AUCUN moyen d'être saisi côté écran.
  it('SectionEnergie — le raccordement « Non raccordé (site isolé) » est sélectionnable', () => {
    render(<SectionEnergie state={createState()} {...base} />)
    const select = document.querySelector('#lf-raccordement')
    const option = Array.from(select.options).find((o) => o.value === 'aucun')
    expect(option).toBeTruthy()
    expect(option.textContent).toBe('Non raccordé (site isolé)')
    // Les trois choix historiques restent inchangés (jamais retirés/renommés).
    const values = Array.from(select.options).map((o) => o.value)
    expect(values).toEqual(['', 'monophase', 'triphase', 'inconnu', 'aucun'])
  })

  it('SectionPompage rend les champs hydrauliques (CV actuel, HMT, débit)', () => {
    render(<SectionPompage state={createState()} {...base} />)
    expect(document.querySelector('#lf-pompe-actuelle-cv')).toBeInTheDocument()
    expect(document.querySelector('#lf-pompe-hmt')).toBeInTheDocument()
    expect(document.querySelector('#lf-pompe-debit')).toBeInTheDocument()
  })

  // L4 — script d'appel équipements : tri-état par défaut, la grandeur
  // n'apparaît QUE quand le booléen passe à « Oui », aucune n'a de défaut.
  it('SectionEquipements — tri-état « — » par défaut, aucune grandeur affichée', () => {
    render(<SectionEquipements state={createState()} {...base} />)
    expect(document.querySelector('#lf-occupation-jour').value).toBe('')
    expect(document.querySelector('#lf-equip-piscine').value).toBe('')
    expect(document.querySelector('#lf-equip-ve').value).toBe('')
    expect(document.querySelector('#lf-equip-clim').value).toBe('')
    expect(document.querySelector('#lf-equip-chauffe-eau').value).toBe('')
    expect(document.querySelector('#lf-equip-piscine-kw')).toBeNull()
    expect(document.querySelector('#lf-equip-ve-km')).toBeNull()
    expect(document.querySelector('#lf-equip-clim-pieces')).toBeNull()
  })

  it('SectionEquipements — occupation en journée : valeur du lead affichée, changement appelle setField', () => {
    const setField = vi.fn()
    const state = initState({ lead: { id: 1, occupation_jour: 'partiel' }, mode: 'edit' })
    render(<SectionEquipements state={state} {...base} setField={setField} />)
    expect(document.querySelector('#lf-occupation-jour').value).toBe('partiel')
    fireEvent.change(document.querySelector('#lf-occupation-jour'), { target: { value: 'present' } })
    expect(setField).toHaveBeenCalledWith('occupation_jour', 'present')
  })

  it('SectionEquipements — renvoie vers les autres questions du même appel (raccordement, facture)', () => {
    render(<SectionEquipements state={createState()} {...base} />)
    expect(screen.getByRole('button', { name: 'Raccordement : monophasé ou triphasé ?' }))
      .toBeInTheDocument()
    // T4-U1-020 — l'unité du champ qu'elle remplit (« Facture mensuelle (MAD/mois) », #lf-facture-hiver).
    expect(screen.getByRole('button', { name: 'Facture mensuelle (MAD/mois)' }))
      .toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /MAD\/kWh/ })).toBeNull()
  })

  it('cliquer « Raccordement » depuis le questionnaire d\'appel déplie « Énergie » et y focalise le champ', async () => {
    const { container } = render(
      <SectionsPane
        state={initState({ lead: { id: 1, nom: 'Test' }, mode: 'edit' })}
        setField={vi.fn()} errors={{}} mode="edit"
        refData={{ users: [], tagOptions: [], motifOptions: [] }}
      />,
    )
    // « Questionnaire d'appel » n'a pas de cœur déclaré : vide → repliée par
    // défaut (comme « Visite »). On la déplie d'abord pour atteindre le
    // renvoi qu'elle porte.
    const equipHead = container.querySelector('[data-nav-id="equipements"] .lw-section-head')
    if (equipHead?.getAttribute('aria-expanded') === 'false') fireEvent.click(equipHead)
    fireEvent.click(screen.getByRole('button', { name: 'Raccordement : monophasé ou triphasé ?' }))
    await waitFor(() => expect(document.getElementById('lf-raccordement')).toBeInTheDocument())
  })

  it('SectionEquipements — passer un booléen à Oui révèle son champ de grandeur, SANS valeur préremplie', () => {
    const state = initState({
      lead: {
        id: 1, equip_piscine: true, equip_voiture_electrique: true, equip_clim: true,
      },
      mode: 'edit',
    })
    render(<SectionEquipements state={state} {...base} />)
    expect(document.querySelector('#lf-equip-piscine').value).toBe('oui')
    const kw = document.querySelector('#lf-equip-piscine-kw')
    expect(kw).toBeInTheDocument()
    expect(kw.value).toBe('') // aucun défaut chiffré (source non fiable)
    expect(document.querySelector('#lf-equip-ve-km')).toBeInTheDocument()
    expect(document.querySelector('#lf-equip-clim-pieces')).toBeInTheDocument()
  })

  it('SectionEquipements — Non reste un Non explicite, distinct de « — » (inconnu)', () => {
    const state = initState({ lead: { id: 1, equip_chauffe_eau_electrique: false }, mode: 'edit' })
    render(<SectionEquipements state={state} {...base} />)
    expect(document.querySelector('#lf-equip-chauffe-eau').value).toBe('non')
  })

  it('SectionEquipements — sélectionner Oui appelle setField avec `true` (booléen, pas une chaîne)', () => {
    const setField = vi.fn()
    render(<SectionEquipements state={createState()} {...base} setField={setField} />)
    fireEvent.change(document.querySelector('#lf-equip-piscine'), { target: { value: 'oui' } })
    expect(setField).toHaveBeenCalledWith('equip_piscine', true)
  })

  // L-FRONT lot 4 (contrat L-BACK) — grandeurs/créneaux estimation_conso :
  // masquées par défaut, révélées avec le même booléen que la question
  // existante, jamais de valeur préremplie, posent bien au Lead API via
  // setField.
  it('SectionEquipements lot4 — masquées par défaut, aucune valeur préremplie', () => {
    render(<SectionEquipements state={createState()} {...base} />)
    expect(document.querySelector('#lf-equip-piscine-heures')).toBeNull()
    expect(document.querySelector('#lf-equip-ve-chargeur-kw')).toBeNull()
    expect(document.querySelector('#lf-equip-ve-creneau')).toBeNull()
    expect(document.querySelector('#lf-equip-clim-kw')).toBeNull()
    expect(document.querySelector('#lf-equip-chauffe-eau-kw')).toBeNull()
    expect(document.querySelector('#lf-equip-chauffe-eau-creneau')).toBeNull()
  })

  it('SectionEquipements lot4 — piscine/VE/clim/chauffe-eau à Oui révèle puissance+créneau, sans défaut chiffré', () => {
    const state = initState({
      lead: {
        id: 1, equip_piscine: true, equip_voiture_electrique: true,
        equip_clim: true, equip_chauffe_eau_electrique: true,
      },
      mode: 'edit',
    })
    render(<SectionEquipements state={state} {...base} />)
    expect(document.querySelector('#lf-equip-piscine-heures').value).toBe('')
    expect(document.querySelector('#lf-equip-ve-chargeur-kw').value).toBe('')
    expect(document.querySelector('#lf-equip-ve-creneau').value).toBe('')
    expect(document.querySelector('#lf-equip-clim-kw').value).toBe('')
    expect(document.querySelector('#lf-equip-chauffe-eau-kw').value).toBe('')
    expect(document.querySelector('#lf-equip-chauffe-eau-creneau').value).toBe('')
  })

  it('SectionEquipements lot4 — champ de créneau/puissance appelle setField (round-trip Lead API)', () => {
    const setField = vi.fn()
    const state = initState({
      lead: { id: 1, equip_voiture_electrique: true }, mode: 'edit',
    })
    render(<SectionEquipements state={state} {...base} setField={setField} />)
    fireEvent.change(document.querySelector('#lf-equip-ve-chargeur-kw'), { target: { value: '7.4' } })
    expect(setField).toHaveBeenCalledWith('equip_ve_chargeur_kw', '7.4')
    fireEvent.change(document.querySelector('#lf-equip-ve-creneau'), { target: { value: 'nuit' } })
    expect(setField).toHaveBeenCalledWith('equip_ve_creneau', 'nuit')
  })

  it('la section « Équipements » apparaît dans le registre SectionsPane', () => {
    const { container } = render(
      <SectionsPane
        state={createState()} setField={vi.fn()} errors={{}} mode="create"
        formId="lw-create" onSubmit={vi.fn()}
        refData={{ users: [], tagOptions: [], motifOptions: [] }}
      />,
    )
    expect(container.querySelector('[data-nav-id="equipements"]')).toBeInTheDocument()
  })

  it('SectionSite rend toiture/surface/orientation/étages', () => {
    render(<SectionSite state={createState()} {...base} />)
    expect(document.querySelector('#lf-type-toiture')).toBeInTheDocument()
    expect(document.querySelector('#lf-surface-toiture')).toBeInTheDocument()
    expect(document.querySelector('#lf-orientation')).toBeInTheDocument()
    expect(document.querySelector('#lf-nb-etages')).toBeInTheDocument()
  })

  it('SectionVisite rend les champs visite (booker masqué en création)', () => {
    render(<SectionVisite state={createState()} {...base} />)
    expect(document.querySelector('#lf-visite-prevue')).toBeInTheDocument()
    expect(document.querySelector('#lf-visite-notes')).toBeInTheDocument()
    expect(screen.queryByTestId('booker')).toBeNull()
  })

  it('SectionDivers rend la note générale', () => {
    render(<SectionDivers state={createState()} {...base} />)
    expect(document.querySelector('#lf-note')).toBeInTheDocument()
  })

  it('SectionOrigine rend les champs web capturés en lecture seule', () => {
    const state = initState({ lead: { id: 1, utm_source: 'meta', roi_band: 'haut' }, mode: 'edit' })
    render(<SectionOrigine state={state} />)
    expect(screen.getByText('UTM source')).toBeInTheDocument()
    expect(screen.getByText('meta')).toBeInTheDocument()
  })

  /* DÉCISION FONDATEUR 2026-08-18 — « toutes les questions et les détails
     doivent atteindre l'ERP » : le questionnaire web complet + l'estimation
     montrée au visiteur + les colonnes structurées QK1/QW2/QW3 arrivent déjà
     par le GET détail mais n'avaient aucune place à l'écran. */
  it('SectionWebQuestionnaire rend les 3 sous-blocs, humanise les clés, omet le vide', () => {
    const state = initState({
      lead: {
        id: 1,
        distributeur: 'onee',
        roof_age: 12,
        phone_is_foreign: true,
        page: '', // vide → JAMAIS rendu (règle dure)
        web_questionnaire: { tension_raccordement: 'BT', puissance_kva: '' },
        web_estimate: { kwc: 6.2, prodKwh: 9800 },
      },
      mode: 'edit',
    })
    render(<SectionWebQuestionnaire state={state} />)
    // (a) colonnes structurées — libellés FR + valeur brute conservée
    expect(screen.getByText('Distributeur')).toBeInTheDocument()
    expect(screen.getByText('onee')).toBeInTheDocument()
    expect(screen.getByText('Âge du toit')).toBeInTheDocument()
    expect(screen.getByText('Téléphone étranger')).toBeInTheDocument()
    expect(screen.getByText('Oui')).toBeInTheDocument()
    expect(screen.queryByText("Page d'origine")).toBeNull() // vide → omis
    // (b) « Détails du questionnaire » — clé snake_case humanisée
    expect(screen.getByText('Détails du questionnaire')).toBeInTheDocument()
    expect(screen.getByText('Tension raccordement')).toBeInTheDocument()
    expect(screen.getByText('BT')).toBeInTheDocument()
    expect(screen.queryByText('Puissance kva')).toBeNull() // clé vide → omise
    // (c) « Estimation montrée au visiteur » — libellé dédié + unité au libellé
    expect(screen.getByText('Estimation montrée au visiteur')).toBeInTheDocument()
    expect(screen.getByText('Puissance (kWc)')).toBeInTheDocument()
    expect(screen.getByText('6.2')).toBeInTheDocument()
  })

  it('SectionWebQuestionnaire rend les booléens du blob en « Oui »/« Non »', () => {
    // Les booléens du questionnaire (acceptés tels quels par `_bool()` dans
    // webhooks._extract_web_questionnaire) sortaient bruts en anglais
    // (« true »/« false ») juste sous un « Non » produit par formatStructured
    // pour la même nature de donnée.
    const state = initState({
      lead: {
        id: 1,
        phone_is_foreign: false,
        web_questionnaire: { weekend: true, piscine: false, has_generator: true },
      },
      mode: 'edit',
    })
    render(<SectionWebQuestionnaire state={state} />)
    expect(screen.getByText('Weekend')).toBeInTheDocument()
    expect(screen.getByText('Piscine')).toBeInTheDocument()
    expect(screen.queryByText('true')).toBeNull()
    expect(screen.queryByText('false')).toBeNull()
    // 2 « Oui » (weekend, has_generator) et 2 « Non » (piscine + la colonne
    // structurée phone_is_foreign, déjà formatée ainsi).
    expect(screen.getAllByText('Oui')).toHaveLength(2)
    expect(screen.getAllByText('Non')).toHaveLength(2)
  })

  it('SectionWebQuestionnaire libelle nbPanneaux et bassinM3 (unité réelle m³)', () => {
    // WJ124 — les deux clés traversent désormais la whitelist serveur
    // (_ESTIMATE_SHOWN_KEYS) : elles doivent avoir un libellé FR, et le
    // bassin est un VOLUME (m³), pas un débit journalier.
    const state = initState({
      lead: { id: 1, web_estimate: { nbPanneaux: 28, bassinM3: 45 } },
      mode: 'edit',
    })
    render(<SectionWebQuestionnaire state={state} />)
    expect(screen.getByText('Nombre de panneaux')).toBeInTheDocument()
    expect(screen.getByText('28')).toBeInTheDocument()
    expect(screen.getByText('Bassin recommandé (m³)')).toBeInTheDocument()
    expect(screen.getByText('45')).toBeInTheDocument()
    // Jamais la clé brute humanisée à la place du libellé dédié.
    expect(screen.queryByText('Nb panneaux')).toBeNull()
  })

  it('SectionWebQuestionnaire ne rend rien quand rien n\'a été capturé (aucun chrome)', () => {
    const state = initState({ lead: { id: 1, nom: 'Test' }, mode: 'edit' })
    const { container } = render(<SectionWebQuestionnaire state={state} />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('LW-QUESTIONNAIRE — registre : section « Réponses du questionnaire web »', () => {
  it('apparaît dans SectionsPane quand web_questionnaire est non vide', () => {
    const state = initState({ lead: { id: 1, web_questionnaire: { region: 'Souss' } }, mode: 'edit' })
    const { container } = render(
      <SectionsPane
        state={state} setField={vi.fn()} errors={{}} mode="edit"
        refData={{ users: [], tagOptions: [], motifOptions: [] }}
      />,
    )
    expect(container.querySelector('[data-nav-id="questionnaire"]')).toBeInTheDocument()
  })

  it('absente quand aucune donnée web n\'a été capturée', () => {
    const state = initState({ lead: { id: 1, nom: 'Test' }, mode: 'edit' })
    const { container } = render(
      <SectionsPane
        state={state} setField={vi.fn()} errors={{}} mode="edit"
        refData={{ users: [], tagOptions: [], motifOptions: [] }}
      />,
    )
    expect(container.querySelector('[data-nav-id="questionnaire"]')).toBeNull()
  })

  it('apparaît aussi via une seule colonne structurée renseignée (ex. distributeur)', () => {
    const state = initState({ lead: { id: 1, distributeur: 'onee' }, mode: 'edit' })
    const { container } = render(
      <SectionsPane
        state={state} setField={vi.fn()} errors={{}} mode="edit"
        refData={{ users: [], tagOptions: [], motifOptions: [] }}
      />,
    )
    expect(container.querySelector('[data-nav-id="questionnaire"]')).toBeInTheDocument()
  })

  it('repliée par défaut, comme « Origine web »', () => {
    const state = initState({ lead: { id: 1, web_estimate: { kwc: 6 } }, mode: 'edit' })
    const { container } = render(
      <SectionsPane
        state={state} setField={vi.fn()} errors={{}} mode="edit"
        refData={{ users: [], tagOptions: [], motifOptions: [] }}
      />,
    )
    expect(container.querySelector('[data-nav-id="questionnaire"] .lw-section-head'))
      .toHaveAttribute('aria-expanded', 'false')
  })
})

/* LW35 — passe a11y axe-core sur SectionsPane MONTÉ (le vrai centre : nav-chips
   de scroll-spy + accordéon de sections, pas les sections isolées ci-dessus).
   `aria-current` sur le chip actif (grep DoD) + boutons repliables natifs
   (aria-expanded déjà posé par WorkspaceSection) : on vérifie qu'aucune
   régression de balisage ne s'y est glissée. */
describe('LW35 — SectionsPane (nav de sections) : axe-core, aucune violation critique', () => {
  it('le centre en édition (nav-chips + sections repliables) n\'a aucune violation axe', async () => {
    const state = initState({ lead: { id: 1, nom: 'Test' }, mode: 'edit' })
    const { container } = render(
      <SectionsPane
        state={state}
        setField={vi.fn()}
        errors={{}}
        mode="edit"
        formId="lw-test-form"
        onSubmit={vi.fn()}
        refData={{ users: [], tagOptions: [], motifOptions: [] }}
      />,
    )
    expect(container.querySelector('.lw-secnav-chip[aria-current="true"]')).toBeInTheDocument()
    const results = await axe(container)
    expect(results).toHaveNoViolations()
  })
})

/* ROUND 5 — BANDEAU « À COMPLÉTER » + REPLI AUTOMATIQUE À L'OUVERTURE.
   ---------------------------------------------------------------------------
   Le verdict de la recherche design : l'ORDRE des sections ne bouge JAMAIS
   (Salesforce Path, HubSpot required-per-stage, et la littérature
   anti-réordonnancement d'Office 2000 à NN/g — un formulaire qui se réorganise
   détruit la mémoire spatiale). L'intuition fondateur « voir d'abord ce qui
   manque selon l'étape » se livre par un bandeau qui POINTE et par un repli
   qui met de côté ce qui est fini. Ces tests protègent exactement ça, plus la
   règle d'or : rien ne se replie PENDANT la session. */
// L'en-tête d'une section, ciblé par son ancre de registre : le libellé seul
// est AMBIGU (le rail de navigation porte les mêmes mots, ce sont aussi des
// boutons) — on vise la vraie tête d'accordéon.
const tete = (container, id) => container.querySelector(`[data-nav-id="${id}"] .lw-section-head`)

function monter(lead, extra = {}) {
  return render(
    <SectionsPane
      state={initState({ lead, mode: 'edit' })}
      setField={vi.fn()}
      errors={{}}
      mode="edit"
      refData={{ users: [], tagOptions: [], motifOptions: [] }}
      {...extra}
    />,
  )
}

const LEAD_COMPLET = {
  id: 1, nom: 'Test', stage: 'NEW',
  telephone: '0600000000', ville: 'Marrakech',
  facture_hiver: 800,
  surface_toiture_m2: 90, orientation: 'sud', type_toiture: 'terrasse',
  devis_auto: { pret: true, manquants: [] },
}

describe('ROUND 5 — bandeau « À compléter »', () => {
  it('ABSENT quand rien ne manque : zéro chrome quand tout va bien', () => {
    const { container } = monter(LEAD_COMPLET)
    expect(container.querySelector('.lw-todo')).toBeNull()
    // Pas non plus de boîte « tout est complet ✓ » : elle occuperait la place
    // à chaque ouverture pour ne rien apprendre (leçon de la « case grise »).
    expect(screen.queryByLabelText('Informations à compléter')).toBeNull()
  })

  it('une chip par manquant du devis, plus la relance attendue par l’ÉTAPE', () => {
    monter({
      ...LEAD_COMPLET,
      stage: 'FOLLOW_UP',
      facture_hiver: null,
      relance_date: null,
      devis_auto: { pret: false, manquants: ['facture hiver'], manquants_detail: [{ champ: 'facture_hiver', label: 'facture hiver' }], requis: [['facture_hiver']] },
    })
    const bandeau = screen.getByLabelText('Informations à compléter')
    expect(bandeau).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Compléter : facture hiver' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Compléter : Relance non planifiée' })).toBeInTheDocument()
  })

  it('chips exactes en AGRICOLE (pompage) — les libellés serveur trouvent leur champ', () => {
    monter({
      ...LEAD_COMPLET,
      type_installation: 'agricole',
      devis_auto: {
        pret: false,
        manquants: ['pompe (CV)', 'HMT', 'débit souhaité'],
        manquants_detail: [
          { champ: 'pompe_cv', label: 'pompe (CV)' },
          { champ: 'pompe_hmt_m', label: 'HMT' },
          { champ: 'pompe_debit_m3h', label: 'débit souhaité' },
        ],
        requis: [['pompe_cv'], ['pompe_hmt_m'], ['pompe_debit_m3h']],
      },
    })
    for (const l of ['pompe (CV)', 'HMT', 'débit souhaité']) {
      expect(screen.getByRole('button', { name: `Compléter : ${l}` })).toBeInTheDocument()
    }
  })

  it('ALEA67 — « Manque : ville » : la puce NOMME la ville et mène au champ ; ville reconnue ⇒ plus de puce', async () => {
    // Bloc servi par le CRM pour une ville que le moteur ne situe pas (ni GPS).
    const nonSituee = {
      pret: false, manquants: ['ville'], message: 'Manque : ville',
      manquants_detail: [{ champ: 'ville', label: 'ville' }], requis: [['facture_hiver'], ['ville', 'gps_lat']],
    }
    const { container, unmount } = monter({ ...LEAD_COMPLET, ville: 'Xyzzyville', devis_auto: nonSituee })
    const puce = within(screen.getByLabelText('Informations à compléter'))
      .getByRole('button', { name: 'Compléter : ville' })
    expect(puce).toHaveTextContent(/^ville$/)
    // « Contact » porte le manque : ouverte, sans coche, et la puce focalise la ville.
    expect(tete(container, 'contact')).toHaveAttribute('aria-expanded', 'true')
    expect(tete(container, 'contact')).not.toHaveTextContent('✓')
    fireEvent.click(puce)
    await waitFor(() => expect(document.activeElement?.id).toBe('lf-ville'))
    unmount()
    // La ville redevient reconnue : le serveur sert « prêt », la fiche ne réclame plus rien.
    const { container: apres } = monter({ ...LEAD_COMPLET, ville: 'Casablanca',
      devis_auto: { ...nonSituee, pret: true, manquants: [], message: null, manquants_detail: [] } })
    expect(apres.querySelector('.lw-todo')).toBeNull()
    expect(tete(apres, 'contact')).toHaveTextContent('✓')
  })

  it('cliquer une chip DÉPLIE la section cible puis focalise le champ', async () => {
    const { container } = monter({
      ...LEAD_COMPLET,
      facture_hiver: null,
      devis_auto: { pret: false, manquants: ['facture hiver'], manquants_detail: [{ champ: 'facture_hiver', label: 'facture hiver' }], requis: [['facture_hiver']] },
    })
    // « Énergie » porte un manquant : elle ne s'est donc PAS auto-repliée.
    // On la replie à la main pour vérifier que la chip la rouvre.
    fireEvent.click(tete(container, 'energie'))
    expect(document.getElementById('lf-facture-hiver')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Compléter : facture hiver' }))
    await waitFor(() => expect(document.getElementById('lf-facture-hiver')).toBeInTheDocument())
    await waitFor(() => expect(document.activeElement?.id).toBe('lf-facture-hiver'))
  })
})

describe('ROUND 5 — repli automatique À L’OUVERTURE (jamais pendant la session)', () => {
  it('une section COMPLÈTE s’ouvre repliée, avec une coche discrète', () => {
    const { container } = monter(LEAD_COMPLET)
    // Contact : téléphone + ville renseignés.
    const contact = tete(container, 'contact')
    expect(contact).toHaveAttribute('aria-expanded', 'false')
    expect(contact).toHaveTextContent('✓')
    expect(document.getElementById('lf-telephone')).toBeNull()
  })

  it('une section VIDE sans cœur (Visite) s’ouvre repliée ; la zone de TRAVAIL jamais', () => {
    const { container } = monter(LEAD_COMPLET)
    expect(tete(container, 'visite')).toHaveAttribute('aria-expanded', 'false')
    // Le pipeline est l'outil qu'on a en main : il reste ouvert, complet ou non.
    expect(tete(container, 'pipeline')).toHaveAttribute('aria-expanded', 'true')
  })

  it('une section POINTÉE par le bandeau reste OUVERTE (jamais se contredire)', () => {
    const { container } = monter({
      ...LEAD_COMPLET,
      facture_hiver: 800, // cœur complet…
      devis_auto: { pret: false, manquants: ['facture hiver'], manquants_detail: [{ champ: 'facture_hiver', label: 'facture hiver' }], requis: [['facture_hiver']] }, // …mais pointée
    })
    expect(tete(container, 'energie')).toHaveAttribute('aria-expanded', 'true')
  })

  it('RIEN ne se replie pendant la session : remplir le dernier champ ne referme pas la section', () => {
    // La stabilité est la règle d'or — l'automatisme n'a droit qu'à l'instant
    // zéro. Ici « Visite » s'ouvre OUVERTE (elle porte une note) ; on vide le
    // lead en re-rendant avec un état complet : elle doit RESTER ouverte.
    const { rerender, container } = render(
      <SectionsPane
        state={initState({ lead: { ...LEAD_COMPLET, telephone: '', ville: '' }, mode: 'edit' })}
        setField={vi.fn()} errors={{}} mode="edit"
        refData={{ users: [], tagOptions: [], motifOptions: [] }}
      />,
    )
    // Contact incomplet → ouverte.
    expect(tete(container, 'contact')).toHaveAttribute('aria-expanded', 'true')
    rerender(
      <SectionsPane
        state={initState({ lead: LEAD_COMPLET, mode: 'edit' })}
        setField={vi.fn()} errors={{}} mode="edit"
        refData={{ users: [], tagOptions: [], motifOptions: [] }}
      />,
    )
    // Le cœur est maintenant complet — et pourtant elle reste OUVERTE.
    expect(tete(container, 'contact')).toHaveAttribute('aria-expanded', 'true')
  })

  it('en CRÉATION, aucun repli automatique : tout est à saisir', () => {
    const { container } = render(
      <SectionsPane
        state={initState({ lead: null, mode: 'create' })}
        setField={vi.fn()} errors={{}} mode="create"
        formId="lw-create" onSubmit={vi.fn()}
        refData={{ users: [], tagOptions: [], motifOptions: [] }}
      />,
    )
    expect(tete(container, 'visite')).toHaveAttribute('aria-expanded', 'true')
    // Le bandeau non plus n'a rien à faire dans un formulaire vierge.
    expect(screen.queryByLabelText('Informations à compléter')).toBeNull()
  })
})

/* T4-U3-023 — « Phase du site » (groupe servi ['raccordement'], contrat devis_auto_pret.json › exemple_agricole) : le
   champ COMPTÉ le dit, et la phase déjà lue sur la plaque de la pompe conservée s'y reporte en un geste. */
describe('T4-U3-023 — la phase du site : le champ compté, la plaque reprise en un geste', () => {
  const { requis } = documentContrat('crm', 'devis_auto_pret').exemple_agricole.devis_auto
  const etat = (sur) => initState({
    lead: { id: 9, nom: 'Fellah', type_installation: 'agricole', mode_pompe: 'existante', raccordement: '',
      devis_auto: { pret: false, manquants: [], requis }, ...sur },
    mode: 'edit',
  })

  it('plaque « Triphasé », phase du site vide : « Reprendre Triphasé de la plaque » pose raccordement = triphase', () => {
    const setField = vi.fn()
    render(<SectionEnergie state={etat({ pompe_actuelle_phases: 'tri' })} {...base} setField={setField} />)
    expect(screen.getByTestId('lf-raccordement-compte')).toHaveTextContent('« Phase du site »')
    fireEvent.click(screen.getByRole('button', { name: 'Reprendre « Triphasé » de la plaque de la pompe' }))
    expect(setField).toHaveBeenCalledWith('raccordement', 'triphase')
  })

  it('phase du site déjà dite, ou plaque muette : aucune reprise proposée', () => {
    const r = render(<SectionEnergie state={etat({ pompe_actuelle_phases: 'tri', raccordement: 'monophase' })} {...base} />)
    expect(screen.queryByRole('button', { name: /de la plaque de la pompe/ })).toBeNull()
    r.unmount()
    render(<SectionEnergie state={etat({ pompe_actuelle_phases: '' })} {...base} />)
    expect(screen.queryByRole('button', { name: /de la plaque de la pompe/ })).toBeNull()
  })
})

/* AGR415 — la section Pompage complète, contre le contrat partagé
   `lead_pompage.json` (check_api_shapes) : aucun mock inventé. */
describe('AGR415 — SectionPompage : chaque colonne du contrat a son champ', () => {
  const contrat = documentContrat('crm', 'lead_pompage')
  const colonnes = contrat.colonnes.filter((c) => !c.question.startsWith('(aucune'))
  const exemple = contrat.exemple
  const leadAgricole = { ...exemple, nom: 'Fellah' }
  const monter = (lead = leadAgricole, props = {}) => render(
    <SectionPompage state={initState({ lead, mode: 'edit' })} {...base} {...props} />,
  )

  it('chaque colonne a un inputId réel (plus aucun `pending` pompage) atteignable', () => {
    monter()
    for (const { nom } of colonnes) {
      const entree = fieldLabels[nom]
      expect(entree, nom).toBeTruthy()
      expect(entree.pending, nom).toBeUndefined()
      expect(entree.section, nom).toBe('pompage')
      expect(document.getElementById(entree.inputId), `${nom} → #${entree.inputId}`).toBeInTheDocument()
    }
  })

  it('la question de l’appel sous chaque champ = celle du contrat, mot pour mot', () => {
    monter()
    for (const { nom, question } of colonnes) {
      const hint = document.getElementById(`${fieldLabels[nom].inputId}-hint`)
      expect(hint, nom).toBeInTheDocument()
      expect(hint.textContent, nom).toBe(question)
    }
  })

  it('les choix fermés de chaque select sont ceux du contrat', () => {
    monter()
    for (const { nom, choix } of colonnes.filter((c) => Array.isArray(c.choix))) {
      const select = document.getElementById(fieldLabels[nom].inputId)
      const valeurs = Array.from(select.options).map((o) => o.value).filter(Boolean)
      expect(valeurs.sort(), nom).toEqual([...choix].sort())
    }
  })

  it('T4-U3-002 — « Mesuré en visite » / « Saisi sur le site » restent visibles mais ne se choisissent pas', () => {
    monter()
    const niveau = document.getElementById('lf-niveau-statique-source')
    const opt = (sel, v) => Array.from(sel.options).find((o) => o.value === v)
    expect(opt(niveau, 'mesure_visite').disabled).toBe(true)
    expect(opt(niveau, 'mesure_visite').textContent).toContain('relevé de la visite technique')
    expect(opt(niveau, 'site_web').disabled).toBe(true)
    expect(opt(niveau, 'declare').disabled).toBe(false)
    const debit = document.getElementById('lf-debit-forage-source')
    expect(opt(debit, 'foreur').disabled).toBe(false)
    expect(opt(debit, 'mesure_visite').disabled).toBe(true)
  })

  it('T4-V2-001 — une origine CHOISIE dans la liste n’a pas une seconde étiquette sous le chiffre', () => {
    // « Estimation du client » dans la liste et « Provenance : déclaré » sous
    // le champ disaient la même chose en deux mots : la liste suffit.
    const entrees = [
      { colonne: 'debit_forage_m3h', valeur: 30, provenance: 'client', origine: 'client' },
      { colonne: 'besoin_eau_m3j', valeur: 135, provenance: 'client' },
      { colonne: 'niveau_statique_m', valeur: 32, provenance: 'mesure_visite' },
    ]
    monter({ ...leadAgricole, debit_forage_m3h: '30.00', debit_forage_source: 'client',
      entrees_pompage: { entrees, manquants: [] } })
    expect(document.querySelector('[data-provenance="debit_forage_m3h"]')).toBeNull()
    expect(document.querySelector('[data-provenance="besoin_eau_m3j"]')).toBeNull()
    expect(document.getElementById('lf-debit-forage-source').value).toBe('client')
    // Une origine posée AILLEURS (visite, site) reste dite sous le chiffre.
    expect(document.querySelector('[data-provenance="niveau_statique_m"]').textContent)
      .toContain('mesuré en visite')
  })

  it('T4-U3-001 — règle servie : * sur HMT et débit, renvoi « Raccordement * » vers Profil énergétique', () => {
    const requis = [['pompe_hmt_m'], ['pompe_debit_m3h', 'besoin_eau_m3j', 'pompe_actuelle_debit_m3h'], ['raccordement']]
    monter({ ...leadAgricole, devis_auto: { pret: false, requis } })
    for (const id of ['lf-pompe-hmt', 'lf-pompe-debit', 'lf-besoin-eau']) {
      expect(document.querySelector(`label[for="${id}"] .req-auto`), id).not.toBeNull()
    }
    expect(document.querySelector('label[for="lf-niveau-statique"] .req-auto')).toBeNull()
    const renvoi = document.querySelector('[data-renvoi="raccordement"]')
    expect(renvoi.textContent).toContain('Raccordement')
    expect(renvoi.textContent).toContain('« Profil énergétique »')
    expect(renvoi.textContent).toContain('*')
  })

  it('T4-U3-001 — sans règle servie (fiche pas encore créée), la note ne renvoie pas à des * absents', () => {
    render(<SectionPompage state={initState({ mode: 'create', currentUserId: 1 })} {...base} />)
    const note = document.querySelector('[data-note-requis-pompage]')
    expect(note.textContent).toContain('dès la fiche créée')
    expect(document.querySelector('[data-renvoi="raccordement"]')).toBeNull()
  })

  it('regroupée en 5 blocs, dans l’ordre de l’appel', () => {
    monter()
    const titres = Array.from(document.querySelectorAll('.lw-bloc-titre')).map((h) => h.textContent)
    expect(titres).toEqual(['Énergie actuelle', 'Eau', 'Besoin', 'Pompe actuelle & site', 'Règles & aides'])
  })

  it('la pompe actuelle est libellée « information, jamais la pompe du devis »', () => {
    monter()
    const label = document.querySelector('label[for="lf-pompe-actuelle-cv"]')
    expect(label.textContent).toContain('information, jamais la pompe du devis')
  })

  it('toutes les saisies numériques sont step="any" (jamais d’arrondi forcé)', () => {
    monter()
    expect(document.querySelectorAll('input[inputmode="decimal"]').length).toBeGreaterThan(10)
    const nombres = document.querySelectorAll('input[type="number"]')
    for (const n of nombres) expect(n.getAttribute('step'), n.id).toBe('any')
  })

  it('une saisie de 12,5 part telle quelle', () => {
    const setField = vi.fn()
    monter(leadAgricole, { setField })
    fireEvent.change(document.getElementById('lf-pompe-debit'), { target: { value: '12.5' } })
    expect(setField).toHaveBeenCalledWith('pompe_debit_m3h', '12.5')
  })

  it('enregistrer → rouvrir → enregistrer sans toucher : aucun écart avec le serveur', () => {
    const state = initState({ lead: leadAgricole, mode: 'edit' })
    render(<SectionPompage state={state} {...base} />)
    const relu = {}
    for (const { nom } of colonnes) {
      const el = document.getElementById(fieldLabels[nom].inputId)
      if (!el || el.type === 'checkbox') continue
      if (el.tagName === 'SELECT' && el.value === '') {
        relu[nom] = null
      } else if (el.tagName === 'SELECT' && /^(oui|non)$/.test(el.value)) {
        relu[nom] = el.value === 'oui'
      } else {
        relu[nom] = el.value
      }
    }
    // Les mois sont des cases à cocher : relues comme la liste d'entiers.
    relu.mois_irrigation = Array.from(document.querySelectorAll('[id^="lf-mois-irrigation"]'))
      .map((c, i) => (c.checked ? i + 1 : null)).filter(Boolean)
    expect(relu.mois_irrigation).toEqual(exemple.mois_irrigation)
    expect(dirtyKeys({ ...state, draft: relu })).toEqual([])
  })

  it('l’étoile « requis devis auto » ne marque que les groupes de la règle servie', () => {
    const requis = [
      ['pompe_hmt_m', 'niveau_statique_m'],
      ['pompe_debit_m3h', 'besoin_eau_m3j', 'pompe_actuelle_debit_m3h'],
    ]
    monter({ ...leadAgricole, devis_auto: { pret: true, manquants: [], manquants_detail: [], requis } })
    const etoiles = Array.from(document.querySelectorAll('label .req-auto'))
      .map((e) => e.closest('label').getAttribute('for'))
    expect([...etoiles].sort()).toEqual([
      'lf-besoin-eau', 'lf-niveau-statique', 'lf-pompe-actuelle-debit', 'lf-pompe-debit', 'lf-pompe-hmt',
    ])
    // Le CV (pompe ACTUELLE) n'est plus requis (AGR403).
    expect(etoiles).not.toContain('lf-pompe-actuelle-cv')
  })

  it('les provenances servies s’affichent en lecture seule', () => {
    monter()
    const niveau = document.querySelector('[data-provenance="niveau_statique_m"]')
    expect(niveau.textContent).toContain('mesuré en visite')
    expect(document.querySelector('[data-provenance="pompe_hmt_m"]').textContent).toContain('site web')
    expect(document.querySelector('[data-provenance="culture"]')).toBeNull()
  })

  it('avertissement NON bloquant quand le débit souhaité égale la HMT', () => {
    monter({ ...leadAgricole, pompe_hmt_m: '80.00', pompe_debit_m3h: '80' })
    expect(document.querySelector('[data-avertissement="debit-egal-hmt"]').textContent)
      .toContain('Valeurs identiques')
    cleanup()
    monter({ ...leadAgricole, pompe_hmt_m: '80', pompe_debit_m3h: '12' })
    expect(document.querySelector('[data-avertissement="debit-egal-hmt"]')).toBeNull()
  })

  it('rappel interne ABH / permis du foreur pour un forage à creuser', () => {
    monter({ ...leadAgricole, projet_pompage: 'nouveau_forage' })
    const rappel = document.querySelector('[data-rappel="forage-a-creuser"]')
    expect(rappel.textContent).toContain('ABH')
    expect(rappel.textContent).toContain('art. 112 et 114')
    cleanup()
    monter({ ...leadAgricole, projet_pompage: 'existant' })
    expect(document.querySelector('[data-rappel="forage-a-creuser"]')).toBeNull()
  })
})

/* CIQ418 — la section « Professionnel » d'un lead commercial / industriel,
   contre le contrat partagé `lead_pro.json` (CIQ1, check_api_shapes) : aucun
   mock inventé. */
describe('CIQ418 — SectionPro : chaque colonne du contrat est atteignable', () => {
  const contrat = documentContrat('crm', 'lead_pro')
  const colonnes = contrat.colonnes_pro
  const leadCommercial = { ...contrat.exemple, nom: 'Hôtel' }
  const leadIndustriel = { ...contrat.exemple_industriel, nom: 'Atelier' }
  const colonnesDe = (segment) => colonnes.filter((c) => c.segment === 'commun' || c.segment === segment)
  const toutDeplier = () => {
    const ouvert = Object.fromEntries(
      ['contact', 'pipeline', 'pro', 'energie', 'equipements', 'toiture', 'visite', 'divers']
        .map((id) => [id, false]),
    )
    localStorage.setItem('taqinor.lw.collapsed', JSON.stringify(ouvert))
  }
  const monterPane = (lead) => render(
    <SectionsPane
      state={initState({ lead, mode: 'edit' })} setField={vi.fn()} errors={{}} mode="edit"
      refData={{ users: [], tagOptions: [], motifOptions: [] }}
    />,
  )
  const monterPro = (lead = leadCommercial, props = {}) => render(
    <SectionPro state={initState({ lead, mode: 'edit' })} {...base} {...props} />,
  )

  it.each([
    ['commercial', leadCommercial],
    ['industriel', leadIndustriel],
  ])('lead %s : chaque colonne a un inputId réel, atteignable dans la fiche', (segment, lead) => {
    toutDeplier()
    monterPane(lead)
    for (const { nom } of colonnesDe(segment)) {
      const entree = fieldLabels[nom]
      expect(entree, nom).toBeTruthy()
      expect(entree.pending, nom).toBeUndefined()
      expect(document.getElementById(entree.inputId), `${nom} → #${entree.inputId}`).toBeInTheDocument()
    }
  })

  it('plus aucun `pending` sur une colonne pro dans fieldLabels', () => {
    for (const { nom } of colonnes) {
      expect(fieldLabels[nom]?.pending, nom).toBeUndefined()
    }
  })

  it('la question de l’appel sous chaque champ de la section = celle du contrat, mot pour mot', () => {
    monterPro()
    for (const { nom, question } of colonnesDe('commercial')) {
      if (fieldLabels[nom].section !== 'pro') continue
      const hint = document.getElementById(`${fieldLabels[nom].inputId}-hint`)
      expect(hint, nom).toBeInTheDocument()
      expect(hint.textContent, nom).toBe(question)
    }
  })

  it('les choix fermés de chaque select sont ceux du contrat', () => {
    monterPro(leadIndustriel)
    for (const { nom, choix } of colonnesDe('industriel').filter((c) => Array.isArray(c.choix))) {
      if (fieldLabels[nom].section !== 'pro') continue
      const select = document.getElementById(fieldLabels[nom].inputId)
      const valeurs = Array.from(select.options).map((o) => o.value).filter(Boolean)
      expect(valeurs.sort(), nom).toEqual(choix.filter(Boolean).sort())
    }
  })

  it('cinq blocs dans l’ordre de l’appel, puis les deux blocs questionnaire', () => {
    monterPro()
    const titres = Array.from(document.querySelectorAll('.lw-bloc-titre')).map((h) => h.textContent)
    expect(titres).toEqual([
      'Facture & conso', 'Raccordement', 'Activité & rythme', 'Surface', 'Décideur',
      'Site & énergie', 'Société',
    ])
  })

  it('toutes les saisies numériques sont step="any" ; 12,5 kVA n’est jamais arrondi', () => {
    const setField = vi.fn()
    monterPro(leadCommercial, { setField })
    for (const n of document.querySelectorAll('input[type="number"]')) {
      expect(n.getAttribute('step'), n.id).toBe('any')
    }
    fireEvent.change(document.getElementById('lf-compteur-puissance-kva'), { target: { value: '12.5' } })
    expect(setField).toHaveBeenCalledWith('compteur_puissance_kva', '12.5')
  })

  // Fondateur 24/11/2026 — la puissance maximale et la charge moyenne, à côté
  // de la puissance souscrite (lead Hasnaoui : 380 kVA connus seulement).
  it('industriel : puissance maximale et charge moyenne sous la puissance souscrite, « vide = 50 % » dit', () => {
    const setField = vi.fn()
    monterPro(leadIndustriel, { setField })
    const souscrite = document.getElementById('lf-compteur-puissance-kva')
    const maximale = document.getElementById('lf-puissance-max-appelee-kva')
    const charge = document.getElementById('lf-charge-moyenne-pct')
    expect(maximale).toBeInTheDocument()
    expect(charge).toBeInTheDocument()
    expect(souscrite.compareDocumentPosition(maximale) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(document.querySelector('[data-charge-supposee]').textContent).toContain('vide = 50 % supposés')
    fireEvent.change(maximale, { target: { value: '380' } })
    expect(setField).toHaveBeenCalledWith('puissance_max_appelee_kva', '380')
    // Une saisie ici ne pose JAMAIS la provenance de la puissance souscrite.
    expect(setField).not.toHaveBeenCalledWith('puissance_souscrite_source', 'declare')
  })

  it('enregistrer → rouvrir → enregistrer sans toucher : aucun écart avec le serveur', () => {
    const state = initState({ lead: leadCommercial, mode: 'edit' })
    render(<SectionPro state={state} {...base} />)
    const relu = {}
    for (const [nom, entree] of Object.entries(fieldLabels)) {
      if (entree.section !== 'pro') continue
      const el = document.getElementById(entree.inputId)
      if (!el || !['INPUT', 'SELECT'].includes(el.tagName) || el.type === 'checkbox') continue
      relu[nom] = el.value === '' ? null : el.value
    }
    relu.jours_ouverture = Array.from(document.querySelectorAll('[id^="lf-jours-ouverture"]'))
      .map((c, i) => (c.checked ? i + 1 : null)).filter(Boolean)
    expect(relu.jours_ouverture).toEqual(leadCommercial.jours_ouverture)
    expect(dirtyKeys({ ...state, draft: relu })).toEqual([])
  })

  it('l’étoile « requis devis auto » ne marque que les groupes de la règle servie', () => {
    monterPro({ ...leadCommercial, devis_auto: { ...leadCommercial.devis_auto, requis: [['releve_conso', 'compteur_puissance_kva']] } })
    const etoiles = Array.from(document.querySelectorAll('label .req-auto'))
      .map((e) => e.closest('label').getAttribute('for'))
    expect([...etoiles].sort()).toEqual(['lf-compteur-puissance-kva', 'lf-releve-conso'])
  })

  it('le drapeau « visite avant devis » est affiché avec ses motifs', () => {
    monterPro()
    expect(document.querySelector('[data-visite-avant-devis]').textContent)
      .toContain('puissance souscrite inconnue')
  })

  // ALEA55 — la note « Visite avant devis » porte le geste : « Planifier la visite »
  // ouvre la modale de planification du lead (module visites), sans quitter la fiche.
  it('« Planifier la visite » à côté de la note « Visite avant devis » ouvre la planification', () => {
    monterPro()
    const note = document.querySelector('[data-visite-avant-devis]')
    const bouton = note.querySelector('[data-planifier-visite]')
    expect(bouton).toHaveTextContent('Planifier la visite')
    expect(screen.queryByTestId('modal-planifier-visite')).toBeNull()
    fireEvent.click(bouton)
    expect(screen.getByTestId('modal-planifier-visite')).toHaveAttribute('data-lead', String(leadCommercial.id))
  })

  it('pas de note « Visite avant devis » (rien à planifier) ⇒ pas de bouton', () => {
    monterPro({ ...leadCommercial, devis_auto: { ...leadCommercial.devis_auto, visite_avant_devis: { requise: false, motifs: [] } } })
    expect(document.querySelector('[data-planifier-visite]')).toBeNull()
  })

  it('les provenances servies s’affichent en lecture seule', () => {
    monterPro()
    expect(document.querySelector('[data-provenance="tension_raccordement"]').textContent).toContain('facture')
    expect(document.querySelector('[data-provenance="regime_equipes"]').textContent).toContain('déclaré')
    expect(document.querySelector('[data-provenance="ice"]')).toBeNull()
  })

  it('les registres MT du relevé n’apparaissent qu’en moyenne tension', () => {
    monterPro()
    expect(document.getElementById('lf-releve-conso-0-kwh').value).toBe('17600.00')
    expect(document.getElementById('lf-releve-conso-0-kwh_pointe')).toBeNull()
    cleanup()
    monterPro({ ...leadCommercial, tension_raccordement: 'mt' })
    expect(document.getElementById('lf-releve-conso-0-kwh_pointe')).toBeInTheDocument()
  })

  it('« Type de site (pro) » (facility_type) n’est plus un champ de la fiche', () => {
    toutDeplier()
    monterPane(leadCommercial)
    expect(document.getElementById('lf-facility-type')).toBeNull()
    expect(fieldLabels.facility_type).toBeUndefined()
  })

  it('pro : les sections résidentielles s’ouvrent repliées, « Professionnel » ouverte', () => {
    const { container } = monterPane(leadCommercial)
    expect(tete(container, 'pro')).toHaveAttribute('aria-expanded', 'true')
    for (const id of ['energie', 'toiture']) {
      expect(tete(container, id), id).toHaveAttribute('aria-expanded', 'false')
    }
  })

  // ALEA53 — le questionnaire d'appel RÉSIDENTIEL (présence en journée, piscine,
  // VE, clim, chauffe-eau) n'est pas monté pour un lead pro ; « Tarif / tranche
  // ONEE » et le second « Raccordement » non plus (phase = section Professionnel).
  it.each([['commercial', leadCommercial], ['industriel', leadIndustriel]])(
    'lead %s : ni questionnaire d’appel résidentiel, ni tranche ONEE, ni second « Raccordement »',
    (segment, lead) => {
      toutDeplier()
      const { container } = monterPane(lead)
      expect(container.querySelector('[data-nav-id="equipements"]')).toBeNull()
      expect(document.getElementById('lf-occupation-jour')).toBeNull()
      expect(document.getElementById('lf-tranche-onee')).toBeNull()
      // UN seul champ « Phase » (id lf-raccordement), dans la section Professionnel.
      const phase = document.querySelectorAll('#lf-raccordement')
      expect(phase).toHaveLength(1)
      expect(phase[0].closest('[data-nav-id]').dataset.navId).toBe('pro')
      // …et un renvoi « Saisi ailleurs » dans le profil énergétique.
      expect(container.querySelector('[data-nav-id="energie"] [data-renvoi="raccordement"]')).not.toBeNull()
    },
  )

  it('lead résidentiel : « Tarif / tranche ONEE » et « Raccordement » restent dans le profil énergétique', () => {
    toutDeplier()
    const { container } = monterPane({ id: 9, nom: 'Villa', type_installation: 'residentiel' })
    expect(document.getElementById('lf-tranche-onee')).toBeInTheDocument()
    expect(document.getElementById('lf-raccordement').closest('[data-nav-id]').dataset.navId).toBe('energie')
    expect(container.querySelector('[data-nav-id="equipements"]')).not.toBeNull()
  })

  it('lead résidentiel AVEC société : un champ « ICE » sous « Société », dans la section contact', () => {
    const { container } = monterPane({ id: 9, nom: 'Villa', type_installation: 'residentiel', societe: 'Atlas SARL' })
    expect(container.querySelectorAll('#lf-ice')).toHaveLength(1)
    expect(document.getElementById('lf-ice').closest('[data-nav-id]').dataset.navId).toBe('contact')
  })

  it('lead résidentiel SANS société : pas de champ ICE', () => {
    const { container } = monterPane({ id: 9, nom: 'Villa', type_installation: 'residentiel', societe: '' })
    expect(container.querySelector('#lf-ice')).toBeNull()
  })

  it('lead résidentiel sans société mais ICE déjà saisi : le champ reste visible', () => {
    const { container } = monterPane({ id: 9, nom: 'Villa', type_installation: 'residentiel', societe: '', ice: '001234567000089' })
    expect(container.querySelectorAll('#lf-ice')).toHaveLength(1)
  })

  it('lead professionnel avec société : UN seul champ ICE, dans « Professionnel »', () => {
    toutDeplier()
    const { container } = monterPane({ id: 9, nom: 'Usine', type_installation: 'industriel', societe: 'Atlas SARL' })
    expect(container.querySelectorAll('#lf-ice')).toHaveLength(1)
    expect(document.getElementById('lf-ice').closest('[data-nav-id]').dataset.navId).toBe('pro')
  })

  it('« aller au champ ICE » vise le contact hors segment pro, « pro » pour un lead pro', () => {
    expect(sectionDuChamp('ice', 'residentiel')).toBe('contact')
    expect(sectionDuChamp('ice', null)).toBe('contact')
    expect(sectionDuChamp('ice', 'commercial')).toBe('pro')
    expect(sectionDuChamp('ice', 'industriel')).toBe('pro')
  })

  it('un lead résidentiel est rendu à l’identique : aucune section « Professionnel »', () => {
    const { container } = monterPane({ id: 9, nom: 'Résidentiel', type_installation: 'residentiel' })
    expect(container.querySelector('[data-nav-id="pro"]')).toBeNull()
    const chips = Array.from(container.querySelectorAll('.lw-secnav-chip')).map((b) => b.textContent)
    expect(chips).toEqual([
      'Contact', 'Suivi commercial', 'Profil énergétique', "Questionnaire d'appel",
      'Toiture & site', 'Visite technique', 'Compléments',
    ])
  })
})

/* ALEA53 — les questions C&I de l'appel au MÊME endroit : la phase du site dans
   « Raccordement », la provenance « Déclarée » par défaut et repliée, la tension
   déduite du contrat, le raccourci « Lun–Sam, 8 h–18 h ». Un vrai réducteur (pas
   un setField simulé) : on voit ce que l'ouvrier voit après chaque geste. */
describe('ALEA53 — SectionPro : phase, provenance repliée, tension du contrat, raccourci', () => {
  const contrat = documentContrat('crm', 'lead_pro')
  const vierge = (segment, extra = {}) => ({
    id: 5, nom: 'Site', type_installation: segment, tension_raccordement: '', tension_source: '',
    contrat_electricite: '', compteur_puissance_kva: '', puissance_souscrite_source: '',
    type_surface: '', surface_source: '', raccordement: '', jours_ouverture: null,
    heure_debut: null, heure_fin: null, ...extra,
  })
  function Banc({ lead }) {
    const [state, dispatch] = useReducer(reducer, lead, (l) => initState({ lead: l, mode: 'edit' }))
    const setField = (key, value) => dispatch({ type: 'SET_FIELD', key, value })
    return <SectionPro state={state} setField={setField} errors={{}} />
  }
  const monter = (lead) => render(<Banc lead={lead} />)
  const choisir = (id, valeur) => fireEvent.change(document.getElementById(id), { target: { value: valeur } })
  const valeur = (id) => document.getElementById(id).value

  it.each(['commercial', 'industriel'])('lead %s : « Phase du site » dans Raccordement, écrit `raccordement`', (segment) => {
    monter(vierge(segment))
    const bloc = document.querySelector('[aria-label="Raccordement"]')
    const phase = bloc.querySelector('#lf-raccordement')
    expect(phase).toBeInTheDocument()
    expect(bloc).toHaveTextContent('Phase du site (monophasé / triphasé)')
    expect(Array.from(phase.options).map((o) => o.value).filter(Boolean)).toEqual(['monophase', 'triphase', 'inconnu'])
    choisir('lf-raccordement', 'triphase')
    expect(valeur('lf-raccordement')).toBe('triphase')
    // Plus de renvoi « Phase : monophasé ou triphasé ? » vers un autre bloc.
    expect(document.querySelector('[data-renvoi="raccordement"]')).toBeNull()
  })

  it('provenance : « Déclarée » posée à la saisie, selects repliés sous « Préciser la provenance »', () => {
    monter(vierge('commercial'))
    // Repliés (hidden) mais présents : une ancre par champ, atteignable.
    for (const id of ['lf-tension-source', 'lf-puissance-souscrite-source', 'lf-surface-source']) {
      expect(document.getElementById(id).closest('[hidden]'), id).not.toBeNull()
      expect(valeur(id), id).toBe('')
    }
    choisir('lf-tension-raccordement', 'bt')
    choisir('lf-compteur-puissance-kva', '60')
    choisir('lf-type-surface', 'toiture')
    expect(valeur('lf-tension-source')).toBe('declare')
    expect(valeur('lf-puissance-souscrite-source')).toBe('declare')
    expect(valeur('lf-surface-source')).toBe('declare')
    // Le résumé dit ce qui sera enregistré.
    expect(document.querySelector('[data-provenance-resume]').textContent).toContain('Tension : Déclarée')
    // Un clic sur le bouton les déplie ; une provenance déjà posée n'est jamais écrasée.
    fireEvent.click(screen.getAllByRole('button', { name: /Préciser la provenance/ })[0])
    expect(document.getElementById('lf-tension-source').closest('[hidden]')).toBeNull()
    choisir('lf-tension-source', 'facture')
    choisir('lf-tension-raccordement', 'mt')
    expect(valeur('lf-tension-source')).toBe('facture')
  })

  it('contrat « BT … » / « MT » + tension vide ⇒ tension remplie, et dite', () => {
    monter(vierge('industriel'))
    choisir('lf-contrat-electricite', 'bt_force_motrice')
    expect(valeur('lf-tension-raccordement')).toBe('bt')
    expect(valeur('lf-tension-source')).toBe('declare')
    expect(document.querySelector('[data-tension-deduite]').textContent)
      .toContain("Tension remplie d'après le contrat (Basse tension (BT))")
  })

  it('contrat MT ⇒ tension « mt » ; tension déjà posée ⇒ jamais écrasée ; « ne sait pas » ⇒ rien', () => {
    monter(vierge('commercial'))
    choisir('lf-contrat-electricite', 'ne_sait_pas')
    expect(valeur('lf-tension-raccordement')).toBe('')
    choisir('lf-contrat-electricite', 'mt_general')
    expect(valeur('lf-tension-raccordement')).toBe('mt')
    cleanup()
    monter(vierge('commercial', { tension_raccordement: 'mt' }))
    choisir('lf-contrat-electricite', 'bt_patente')
    expect(valeur('lf-tension-raccordement')).toBe('mt')
    expect(document.querySelector('[data-tension-deduite]')).toBeNull()
  })

  it('« Lun–Sam, 8 h–18 h » remplit jours et heures, visibles et modifiables', () => {
    monter(vierge('commercial'))
    fireEvent.click(screen.getByRole('button', { name: 'Lun–Sam, 8 h–18 h' }))
    expect(valeur('lf-heure-debut')).toBe('8')
    expect(valeur('lf-heure-fin')).toBe('18')
    const jours = Array.from(document.querySelectorAll('input[type="checkbox"][id^="lf-jours-ouverture"]')).map((c) => c.checked)
    expect(jours).toEqual([true, true, true, true, true, true, false])
    choisir('lf-heure-fin', '19')
    expect(valeur('lf-heure-fin')).toBe('19')
  })

  it('le contrat partage les questions de la tension et du contrat (sanity)', () => {
    expect(contrat.colonnes_pro.map((c) => c.nom)).toEqual(expect.arrayContaining(['tension_source', 'contrat_electricite']))
  })
})

/* CIQ428 — l'indicateur INTERNE « audit énergétique obligatoire probable »
   (contrat `lead_pro.json`, `indicateurs_internes.audit_47_09`) : affiché
   SEULEMENT au seuil atteint ; un lead résidentiel ne porte rien. */
describe('CIQ428 — indicateur audit 47-09 dans la section Professionnel', () => {
  const contrat = documentContrat('crm', 'lead_pro')
  const lead = { ...contrat.exemple, nom: 'Hôtel' }
  const monterPro = (l) => render(<SectionPro state={initState({ lead: l, mode: 'edit' })} {...base} />)
  const avec = (statut, motif = 'motif') => ({
    ...lead,
    indicateurs_internes: { audit_47_09: { ...contrat.exemple.indicateurs_internes.audit_47_09, statut, motif } },
  })

  it('le contrat porte la clé au détail', () => {
    expect(contrat.exemple.indicateurs_internes).toHaveProperty('audit_47_09')
  })

  it('affiché au seuil atteint, avec la mention « indicatif — sur déclaratif »', () => {
    monterPro(avec('seuil_atteint_electricite_seule', "l'électricité déclarée seule atteint 516 tep"))
    const note = document.querySelector('[data-audit-47-09]')
    expect(note.textContent).toContain('516 tep')
    expect(note.textContent).toContain('Indicatif — sur')
    expect(note.textContent).toContain('à vérifier avec le client')
  })

  it('absent quand le seuil n’est pas atteint ou indéterminable', () => {
    for (const statut of ['non_determine', null]) {
      monterPro(avec(statut))
      expect(document.querySelector('[data-audit-47-09]')).toBeNull()
      cleanup()
    }
  })

  it('un lead résidentiel ne porte rien (aucune section Professionnel)', () => {
    const { container } = render(
      <SectionsPane
        state={initState({ lead: { id: 3, nom: 'Villa', type_installation: 'residentiel' }, mode: 'edit' })}
        setField={vi.fn()} errors={{}} mode="edit" refData={{ users: [], tagOptions: [], motifOptions: [] }}
      />,
    )
    expect(container.querySelector('[data-audit-47-09]')).toBeNull()
  })
})

/* CIQ666 — contrat d'électricité DÉCLARÉ (décision fondateur 08/10/2026) :
   le champ de la section « Professionnel » montre la valeur servie par le
   contrat `lead_pro.json` et écrit la clé serveur, sans contrat supposé. */
describe('CIQ666 — contrat d’électricité du lead pro', () => {
  const contrat = documentContrat('crm', 'lead_pro')
  const monter = (lead, props = {}) => render(
    <SectionPro state={initState({ lead: { ...lead, nom: 'Commerce' }, mode: 'edit' })} {...base} {...props} />,
  )

  it('affiche le contrat servi et ses choix (vocabulaire du tarif déclaré)', () => {
    monter(contrat.exemple)
    const select = document.getElementById('lf-contrat-electricite')
    expect(select.value).toBe('bt_patente')
    const valeurs = Array.from(select.options).map((o) => o.value).filter(Boolean)
    const colonne = contrat.colonnes_pro.find((c) => c.nom === 'contrat_electricite')
    expect(valeurs).toEqual(colonne.choix)
    expect(document.getElementById('lf-option-tarifaire-bt').value).toBe('')
  })

  it('un lead sans contrat déclaré n’en affiche aucun (jamais un défaut)', () => {
    monter({ ...contrat.exemple, contrat_electricite: null })
    expect(document.getElementById('lf-contrat-electricite').value).toBe('')
  })

  it('choisir la force motrice et le bi-horaire écrit les clés serveur', () => {
    const setField = vi.fn()
    monter(contrat.exemple, { setField })
    fireEvent.change(document.getElementById('lf-contrat-electricite'), { target: { value: 'bt_force_motrice' } })
    expect(setField).toHaveBeenCalledWith('contrat_electricite', 'bt_force_motrice')
    fireEvent.change(document.getElementById('lf-option-tarifaire-bt'), { target: { value: 'bi_horaire' } })
    expect(setField).toHaveBeenCalledWith('option_tarifaire_bt', 'bi_horaire')
  })

  it('la provenance servie de l’entrée `contrat_electricite` s’affiche', () => {
    monter(contrat.exemple)
    expect(document.querySelector('[data-provenance="contrat_electricite"]').textContent).toContain('déclaré')
  })
})

// Un `type="number"` lit « 60,5 » comme 605 hors navigateur français : les
// décimaux se tapent en texte, virgule ou point, et partent avec un point.
describe('Saisie décimale — virgule ou point, jamais une autre valeur', () => {
  let brouillon
  function Fiche() {
    const [state, dispatch] = useReducer(reducer, undefined, () => initState({ lead: { id: 7 }, mode: 'edit' }))
    brouillon = state.draft
    return <SectionPompage state={state} {...base} setField={(key, value) => dispatch({ type: 'SET_FIELD', key, value })} />
  }
  const taper = (texte) => {
    const champ = document.getElementById('lf-pompe-hmt')
    fireEvent.change(champ, { target: { value: texte } })
    return champ
  }
  const envoye = () => toPayload(brouillon).pompe_hmt_m

  it.each([['60,5', '60.5'], ['60.5', '60.5'], ['1 250,75', '1250.75'], ['1\u00a0234,5', '1234.5'], ['1\u202f234,5', '1234.5']])('« %s » envoie %s et reste affiché tel que tapé', (tape, attendu) => {
    render(<Fiche />)
    const champ = taper(tape)
    expect(envoye()).toBe(attendu)
    expect(champ).toHaveValue(tape)
    fireEvent.blur(champ)
    expect(champ).toHaveValue(attendu)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('« abc » n’envoie rien et le dit sous le champ', () => {
    render(<Fiche />)
    fireEvent.blur(taper('abc'))
    expect(brouillon).not.toHaveProperty('pompe_hmt_m')
    expect(screen.getByRole('alert')).toHaveTextContent('« abc » n’est pas un nombre : rien n’est enregistré.')
  })

  it('après une valeur valide, une saisie illisible la conserve', () => {
    render(<Fiche />)
    const champ = taper('60,5')
    fireEvent.blur(champ)
    taper('abc')
    fireEvent.blur(champ)
    expect(envoye()).toBe('60.5')
    expect(champ).toHaveValue('60.5')
    expect(screen.getByRole('alert')).toHaveTextContent('la valeur 60.5 est conservée')
  })

  // Frappe par frappe : ni « 1.234 » ni « 6 » ne doivent partir en chemin.
  it.each([
    ['1.234,5', ['1', '1.', '1.2', '1.23', '1.234', '1.234,', '1.234,5']],
    ['1,234.5', ['1', '1,', '1,234', '1,234.', '1,234.5']],
    ['6 5', ['6', '6 ', '6 5']],
    ['12 34', ['1', '12', '12 ', '12 3', '12 34']],
  ])('« %s », ambigu, n’envoie rien et dit quoi écrire', (tape, frappes) => {
    render(<Fiche />)
    let champ
    frappes.forEach((f) => { champ = taper(f) })
    fireEvent.blur(champ)
    expect(envoye()).toBeFalsy()
    expect(champ).toHaveValue('')
    expect(screen.getByRole('alert')).toHaveTextContent('Écrivez par exemple 1234,5')
  })
})

// « 6,5 » dans un compte entier ne devient jamais 65 : rien n'est enregistré.
describe('Saisie entière — « 6,5 » n’est jamais lu comme 65', () => {
  let brouillon
  function Fiche() {
    const [state, dispatch] = useReducer(reducer, undefined, () => initState({ lead: { id: 7 }, mode: 'edit' }))
    brouillon = state.draft
    return <SectionPompage state={state} {...base} setField={(key, value) => dispatch({ type: 'SET_FIELD', key, value })} />
  }
  // Frappe par frappe : le « 6 » tapé en chemin ne doit pas rester.
  const taper = (...frappes) => {
    const champ = document.getElementById('lf-pompe-actuelle-tension')
    for (const value of frappes) fireEvent.change(champ, { target: { value } })
    fireEvent.blur(champ)
    return champ
  }
  const envoye = () => toPayload(brouillon).pompe_actuelle_tension_v

  it.each([['6,5'], ['6.5']])('« %s » n’enregistre rien et le dit sous le champ', (tape) => {
    render(<Fiche />)
    const champ = taper('6', tape.slice(0, 2), tape)
    expect(envoye() ?? null).toBeNull()
    expect(champ).toHaveValue('')
    expect(screen.getByRole('alert')).toHaveTextContent(`« ${tape} » : nombre entier attendu, rien n’est enregistré.`)
  })

  it('après un entier valide, « 6,5 » retapé conserve la valeur d’avant', () => {
    render(<Fiche />)
    taper('3', '38', '380')
    const champ = taper('6', '6,', '6,5')
    expect(envoye()).toBe('380')
    expect(champ).toHaveValue('380')
    expect(screen.getByRole('alert')).toHaveTextContent('la valeur 380 est conservée')
  })

  it('« 380,0 » est l’entier 380', () => {
    render(<Fiche />)
    taper('380,0')
    expect(envoye()).toBe('380')
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

/* Inventaire « groupe : champs » de la fiche, par type d'installation. Il sert
   à prouver qu'aucun champ ne disparaît quand les groupes sont réorganisés :
   un champ retiré, ajouté ou déplacé se lit dans la différence. Les noms sont
   les identifiants à l'écran sans « lf- » ; les cases d'un même groupe (jours,
   mois) comptent pour un champ. Lead rempli et toutes sections dépliées, pour
   montrer aussi les champs conditionnels. Catalogue de structures vide : la
   structure est le champ « structure » de repli. */
const LEAD_INVENTAIRE = {
  id: 1, nom: 'Exemple', societe: 'Société exemple', stage: COLD_STAGE, perdu: true,
  motif_perte: 'prix', contact_preference: 'phone_ok', ville: 'Marrakech',
  gps_lat: '31.6', gps_lng: '-8.0', facture_hiver: 800, facture_ete: 900,
  ete_differente: true, raccordement: 'triphase', canal: 'walk_in',
  equip_piscine: true, equip_voiture_electrique: true, equip_clim: true,
  equip_chauffe_eau_electrique: true, visite_effectuee: true,
  contact_secondaire_nom: 'Contact exemple',
}

const liste = (texte) => texte.trim().split(/\s+/)

const CONTACT = liste(`adresse email gps-lat gps-lng lien-maps nom prenom societe
  telephone ville whatsapp`)
const PIPELINE = liste(`canal civilite contact-preference contact-secondaire-nom
  contact-secondaire-tel date-cloture declencheur frein-principal langue-preferee
  montant-estime motif-perte owner priorite relance-date tags type-installation`)
const ENERGIE = liste(`bill-kwh conso-mensuelle distributeur facture-ete facture-hiver
  facture-periode regularisation-8221`)
const ENERGIE_PARTICULIER = [...ENERGIE, 'raccordement', 'tranche-onee']
const EQUIPEMENTS = liste(`equip-chauffe-eau equip-chauffe-eau-creneau equip-chauffe-eau-kw
  equip-clim equip-clim-creneau equip-clim-kw equip-clim-pieces equip-piscine
  equip-piscine-creneau equip-piscine-heures equip-piscine-kw equip-ve
  equip-ve-chargeur-kw equip-ve-creneau equip-ve-km equip-ve-statut occupation-jour`)
const TOITURE = liste(`batterie inclinaison nb-etages ombrage ombrage-notes orientation
  structure surface-toiture taille-souhaitee type-toiture`)
const VISITE = liste('visite-effectuee visite-notes visite-prevue')
const DIVERS = liste('custom-data financing-intent note ownership project-timeline roof-age')
const POMPAGE = liste(`autorisation-debit autorisation-numero autorisation-prelevement
  autorisation-volume besoin-eau besoin-eau-source butane-bouteilles-jour
  carburant-litres-mois carburant-prix compteur-eau culture debit-forage
  debit-forage-source decideur deja-beneficiaire-fda depense-carburant
  depense-electricite-pompe depense-electricite-pompe-part-fixe distance-forage-champ
  electricite-sur-place irrigation-methode jours-irrigation-semaine mode-pompe
  mois-irrigation niveau-statique niveau-statique-source pompage-heures-jour
  pompe-actuelle-cv pompe-actuelle-debit pompe-actuelle-kw pompe-actuelle-phases
  pompe-actuelle-tension pompe-actuelle-type pompe-alim-actuelle pompe-debit pompe-hmt
  pompe-hmt-source profondeur-forage projet-pompage region-agricole source-eau
  surface-irriguee`)
const PRO = liste(`adresse-siege charge-moyenne-pct compteur-puissance-kva
  contact-secondaire-email contact-secondaire-fonction contrat-electricite
  equipements-hors-horaires facture-tranche fermeture-mois fonction-contact
  groupe-depense groupe-electrogene groupe-kva groupe-litres-mois heure-debut heure-fin
  ice if-fiscal jours-ouverture option-tarifaire-bt puissance-max-appelee-kva
  puissance-souscrite-source pv-existant raccordement rc regime-equipes releve-conso
  surface-source tension-raccordement tension-source tva-recuperable type-surface`)

const PARTICULIER = [
  ['contact', [...CONTACT, 'ice']],
  ['pipeline', PIPELINE],
  ['energie', ENERGIE_PARTICULIER],
  ['equipements', EQUIPEMENTS],
  ['toiture', TOITURE],
  ['visite', VISITE],
  ['divers', DIVERS],
]
const professionnel = (propres) => [
  ['contact', CONTACT],
  ['pipeline', PIPELINE],
  ['pro', [...PRO, ...propres]],
  ['energie', ENERGIE],
  ['toiture', TOITURE],
  ['visite', VISITE],
  ['divers', DIVERS],
]

const INVENTAIRE = {
  residentiel: PARTICULIER,
  agricole: [
    ...PARTICULIER.slice(0, 4),
    ['pompage', POMPAGE],
    ...PARTICULIER.slice(4, 6),
    ['divers', [...DIVERS, 'dossier-subvention', 'dossier-subvention-le']],
  ],
  commercial: professionnel(['categorie-commerciale', 'reponses-categorie']),
  industriel: professionnel(['cos-phi', 'cos-phi-source', 'export-ue', 'secteur-industriel']),
}

// Les champs à l'écran, groupe par groupe, dans l'ordre des groupes.
function champsParGroupe(lead) {
  const { container } = monter(lead)
  for (const bouton of container.querySelectorAll('button[aria-expanded="false"]')) fireEvent.click(bouton)
  return [...container.querySelectorAll('[data-nav-id]')].map((groupe) => {
    const ids = [
      ...[...groupe.querySelectorAll('label[for]')].map((e) => e.htmlFor),
      ...[...groupe.querySelectorAll('input[id], select[id], textarea[id]')].map((e) => e.id),
      ...[...groupe.querySelectorAll('[data-field-anchor]')].map((e) => e.dataset.fieldAnchor),
    ].filter((id) => id.startsWith('lf-'))
    const champs = [...new Set(ids)]
      .filter((id) => !/-\d+$/.test(id) || !ids.includes(id.replace(/-\d+$/, '')))
    return [groupe.dataset.navId, champs.map((id) => id.slice(3)).sort()]
  })
}

describe('Inventaire des champs montrés par type d’installation', () => {
  it.each(Object.keys(INVENTAIRE))('lead %s : chaque groupe montre exactement ses champs', (type) => {
    const attendu = INVENTAIRE[type].map(([groupe, champs]) => [groupe, [...champs].sort()])
    expect(champsParGroupe({ ...LEAD_INVENTAIRE, type_installation: type })).toEqual(attendu)
  })
})
