import { describe, it, expect, vi, afterEach } from 'vitest'
import { createElement } from 'react'
import { render, cleanup, fireEvent } from '@testing-library/react'
import fieldLabels from './fieldLabels'
import { SECTION_FIELDS, TRACKED_KEYS, initState } from './draftCore'
import { sectionsPaneBase } from '../../../test/sectionsPaneSetup'
import { documentContrat } from '../../../test/fixtures/contractSamples'
import SectionContact from './sections/SectionContact'
import SectionPipeline from './sections/SectionPipeline'
import SectionEnergie, { SectionPompage, SectionEquipements } from './sections/SectionEnergie'
import SectionSite from './sections/SectionSite'
import SectionVisite from './sections/SectionVisite'
import SectionDivers from './sections/SectionDivers'
import SectionPro from './sections/SectionPro'
import { COLD_STAGE } from '../stages'

// RÈGLE FONDATEUR 08/09/2026 — garde-fou anti-dérive de fieldLabels.js : les
// sections sont RENDUES (leads de chaque type d'installation, en édition et en
// création) et chaque champ trouvé à l'écran doit avoir son libellé, sinon une
// erreur serveur ne peut pas le nommer (SaveChip, useLeadDraft). Un champ
// orphelin rend le test rouge et il est NOMMÉ ; un libellé sans champ à
// l'écran aussi. Un champ montré sous une condition nouvelle demande un lead
// qui la remplit dans `LEADS` ci-dessous.

vi.mock('../../../hooks/useDuplicateCheck', () => ({ useDuplicateCheck: () => [] }))
vi.mock('../useCanaux', () => ({ default: () => ({ labels: { walk_in: 'Visite/Walk-in' } }) }))
vi.mock('../../../components/AssigneePicker', () => ({ default: () => <div data-testid="assignee" /> }))
vi.mock('../../../components/CustomFieldsInput', () => ({ default: () => null }))
vi.mock('./AppointmentBooker', () => ({ default: () => null }))
vi.mock('../relances/PlanifierVisiteModal', () => ({ default: () => null }))
// Le catalogue de structures vient du serveur : le sélecteur rend son champ
// avec l'identifiant reçu, comme avec un catalogue rempli.
vi.mock('../../stock/StructureSelector', () => ({ default: ({ id, fallback }) => <><select id={id} />{fallback}</> }))

afterEach(cleanup)

const SECTIONS = {
  Contact: SectionContact,
  Pipeline: SectionPipeline,
  Pro: SectionPro,
  Energie: SectionEnergie,
  Equipements: SectionEquipements,
  Pompage: SectionPompage,
  Site: SectionSite,
  Visite: SectionVisite,
  Divers: SectionDivers,
}

const REGISTRY_SECTIONS = [
  'contact', 'pipeline', 'pro', 'energie', 'equipements', 'pompage', 'toiture', 'visite', 'divers',
]

const REMPLI = {
  id: 1, nom: 'Exemple', societe: 'Société exemple', stage: COLD_STAGE, perdu: true,
  motif_perte: 'prix', contact_preference: 'phone_ok', ville: 'Marrakech',
  gps_lat: '31.6', gps_lng: '-8.0', facture_hiver: 800, facture_ete: 900,
  ete_differente: true, raccordement: 'triphase',
  equip_piscine: true, equip_voiture_electrique: true, equip_clim: true,
  equip_chauffe_eau_electrique: true, visite_effectuee: true,
  contact_secondaire_nom: 'Contact exemple', canal: 'walk_in',
}

const LEADS = ['residentiel', 'agricole', 'commercial', 'industriel']
  .map((type) => ({ ...REMPLI, type_installation: type }))

const etats = () => [
  ...LEADS.map((lead) => initState({ lead, mode: 'edit' })),
  initState({ mode: 'create', currentUserId: 1 }),
]

// Les identifiants des champs présents à l'écran.
function champsRendus(racine) {
  const ids = [
    ...[...racine.querySelectorAll('label[for]')].map((e) => e.htmlFor),
    ...[...racine.querySelectorAll('input[id], select[id], textarea[id]')].map((e) => e.id),
    ...[...racine.querySelectorAll('[data-field-anchor]')].map((e) => e.dataset.fieldAnchor),
  ]
  // Les cases d'un même groupe (« x », « x-2 », « x-3 »…) partagent le libellé de la première.
  return ids.filter((id) => id.startsWith('lf-') && !ids.includes(id.replace(/-\d+$/, '') === id
    ? '' : id.replace(/-\d+$/, '')))
}

function rendreSection(Section) {
  const ids = new Set()
  for (const state of etats()) {
    const { container } = render(createElement(Section, { state, ...sectionsPaneBase(state.mode) }))
    // Les blocs repliés (boutons « aria-expanded=false ») s'ouvrent aussi.
    for (const bouton of container.querySelectorAll('button[aria-expanded="false"]')) {
      fireEvent.click(bouton)
    }
    champsRendus(container).forEach((id) => ids.add(id))
    cleanup()
  }
  return ids
}

const idsParSection = Object.fromEntries(
  Object.entries(SECTIONS).map(([nom, Section]) => [nom, rendreSection(Section)]),
)
const allKnownIds = new Set(Object.values(idsParSection).flatMap((s) => [...s]))
const mappedInputIds = new Set(Object.values(fieldLabels).map((f) => f.inputId))

const CAD149_SAISIS_PAR_SECTION_POMPAGE = [
  'decideur', 'pompage_heures_jour', 'pompe_alim_actuelle', 'carburant_litres_mois',
  // RGEN4 — saisi dans SectionEnergie (bloc véhicule électrique).
  'equip_ve_statut',
]

describe('fieldLabels — la carte ne dérive pas des sections réelles (règle fondateur 08/09/2026)', () => {
  for (const nom of Object.keys(SECTIONS)) {
    it(`chaque champ rendu par la section ${nom} a une entrée dans fieldLabels.js`, () => {
      expect(idsParSection[nom].size).toBeGreaterThan(0)
      const sansLibelle = [...idsParSection[nom]].filter((id) => !mappedInputIds.has(id))
      expect(sansLibelle, `champ(s) sans libellé : ${sansLibelle.join(', ')}`).toEqual([])
    })
  }

  it('aucune entrée de fieldLabels ne pointe un inputId absent des sections (pas de fantôme)', () => {
    // CAD174 — `pending` EXEMPTE un champ dont l'écran n'est pas encore
    // dans une des six sections classiques (vague 1 du script d'appel
    // guidé, saisie par `PanneauScriptAppel.jsx` — CAD152/153) : son
    // `inputId` est un nom RÉSERVÉ, pas encore un `htmlFor` réel. Retirer
    // `pending` dès que son `<FormField>` existe quelque part ci-dessus.
    const fantomes = Object.entries(fieldLabels)
      .filter(([, entry]) => !entry.pending && !allKnownIds.has(entry.inputId))
      .map(([key, entry]) => `${key} → ${entry.inputId}`)
    expect(fantomes).toEqual([])
  })

  // CADV26 — frein principal et déclencheur ont leurs vrais champs (plus `pending`).
  it('frein_principal et declencheur ont un inputId présent dans les sections, sans pending', () => {
    for (const cle of ['frein_principal', 'declencheur']) {
      expect(fieldLabels[cle].pending, cle).toBeUndefined()
      expect(allKnownIds.has(fieldLabels[cle].inputId), cle).toBe(true)
    }
  })

  it('chaque entrée porte un label non vide', () => {
    const sansLabel = Object.entries(fieldLabels)
      .filter(([, entry]) => typeof entry.label !== 'string' || !entry.label.trim())
      .map(([key]) => key)
    expect(sansLabel).toEqual([])
  })

  it('chaque entrée pointe une section du registre SectionsPane', () => {
    const inconnues = Object.entries(fieldLabels)
      .filter(([, entry]) => !REGISTRY_SECTIONS.includes(entry.section))
      .map(([key, entry]) => `${key} → ${entry.section}`)
    expect(inconnues).toEqual([])
  })

  // Incident déclencheur (08/09/2026) — vérifié nommément : la clé au cœur
  // de l'incident garde bien son entrée, avec le libellé exact du FormField.
  it('equip_clim_kw pointe « Puissance totale climatisation (kW) » (equipements, lf-equip-clim-kw)', () => {
    expect(fieldLabels.equip_clim_kw).toEqual({
      label: 'Puissance totale climatisation (kW)',
      section: 'equipements',
      inputId: 'lf-equip-clim-kw',
    })
  })

  // CAD174 — les huit champs de la vague 1 (CAD149) ont chacun une entrée,
  // avec le MÊME libellé que le `verbose_name` serveur (`apps/crm/models.py`)
  // — le garde-fou de la tâche (l'écran et le `help_text` disent la même
  // chose). `pending` est EXPLICITE : ces champs n'ont pas encore leur
  // `<FormField>` dans une des six sections classiques.
  it('les huit champs CAD149 (vague 1) ont une entrée fieldLabels, marquée pending (sauf celles saisies par SectionPompage)', () => {
    const attendus = {
      type_bien: 'Type de bien',
      objectif_projet: 'Objectif du projet',
      decideur: 'Qui décide',
      devis_concurrents: 'Autres devis en cours',
      equip_ve_statut: 'Véhicule électrique — déjà là ou prévu ?',
      pompage_heures_jour: 'Pompage — heures par jour',
      pompe_alim_actuelle: 'Pompe actuelle — alimentation',
      carburant_litres_mois: 'Carburant consommé (litres/mois)',
    }
    for (const [cle, label] of Object.entries(attendus)) {
      const entree = fieldLabels[cle]
      expect(entree, cle).toBeTruthy()
      expect(entree.label, cle).toBe(label)
      // AGR415 — decideur + les trois colonnes de pompage ont désormais leur
      // `<FormField>` (SectionPompage) : plus `pending`, un vrai inputId.
      if (CAD149_SAISIS_PAR_SECTION_POMPAGE.includes(cle)) {
        expect(entree.pending, cle).toBeUndefined()
        expect(allKnownIds.has(entree.inputId), cle).toBe(true)
      } else {
        expect(entree.pending, cle).toBeTruthy()
      }
    }
  })
})

// QJR656 (contrat QJR506 `lead_provenance_fields.json`) — chaque champ de
// provenance du lead (la bannière « valeurs du lead modifiées ») porte un
// `libelleCourt` non vide : un champ ajouté côté serveur ne s'affiche plus
// sous son nom technique. L'échantillon est égal à
// `crm.selectors.LEAD_PROVENANCE_FIELDS` (garde backend
// `apps/crm/tests_lead_provenance_fields_contract.py`).
describe('QJR656 — un libellé court pour chaque champ de provenance du lead', () => {
  const contrat = documentContrat('crm', 'lead_provenance_fields')
  const champs = contrat.exemple.champs

  it('l’échantillon n’est pas vide', () => {
    expect(champs.length).toBeGreaterThan(10)
  })

  it.each(champs)('%s porte un libelleCourt non vide', (champ) => {
    const court = fieldLabels[champ]?.libelleCourt
    expect(typeof court).toBe('string')
    expect(court.trim().length).toBeGreaterThan(0)
  })
})

// QJR593 — garde : chaque champ d'une section du centre est SUIVI (TRACKED_KEYS,
// donc dans le brouillon/diff) ET nommé (fieldLabels) — sinon une erreur ou un
// changement s'affiche sous sa clé technique. Aucune exception : owner,
// regularisation_8221, visite_effectuee et custom_data ont reçu leur libellé
// (décision fondateur 02/10/2026).
describe('QJR593 — SECTION_FIELDS ⊆ TRACKED_KEYS ∩ fieldLabels', () => {
  const champs = Object.values(SECTION_FIELDS).flat()

  it('chaque champ de section est dans TRACKED_KEYS', () => {
    expect(champs.filter((k) => !TRACKED_KEYS.includes(k))).toEqual([])
  })

  it('chaque champ de section a un libellé dans fieldLabels', () => {
    expect(champs.filter((k) => !fieldLabels[k])).toEqual([])
  })
})

// L5F-211 — les repères de section vivent dans quatre listes de contenu différent (registre, champs par section,
// groupes de la table, cibles de la palette). Elles sont comparées ici : une section ajoutée à l'une sans les autres
// rougit ce test.
describe('L5F-211 — les listes de repères de section disent les mêmes sections', async () => {
  const { default: registreSections } = await import('./registreSections')
  const { libelleSection } = await import('./fieldLabels')
  // Le texte des deux fichiers qui gardent leur liste pour eux (non exportée).
  const { default: texteGroupes } = await import('./SectionsFiche.jsx?raw')
  const { default: textePalette } = await import('./LeadWorkspace.jsx?raw')
  const entreQuotes = (texte) => [...texte.matchAll(/'([a-z_]+)'/g)].map((m) => m[1])

  const ids = (server) => registreSections(initState({ lead: { id: 1, ...server }, mode: 'edit' })).map((s) => s.id)
  const REGISTRE = [...new Set([
    ...ids({ type_installation: 'residentiel', utm_source: 'meta', bill_kwh: 400 }),
    ...ids({ type_installation: 'commercial' }),
    ...ids({ type_installation: 'agricole' }),
  ])].sort()
  const GROUPES = entreQuotes(texteGroupes.match(/const SECTIONS = \{([\s\S]*?)\n\}/)[1].replace(/^\s*[a-z]+:/gm, ''))
  const PALETTE = entreQuotes(textePalette.match(/const SECTION_JUMP_TARGETS = (\[[^\]]*\])/)[1])

  it('le registre compte onze sections, chacune avec son libellé', () => {
    expect(REGISTRE).toHaveLength(11)
    for (const id of REGISTRE) expect(libelleSection(id), id).toBeTruthy()
  })

  it('les groupes de la table rangent chaque section du registre une fois, et aucune autre', () => {
    expect([...GROUPES].sort()).toEqual(REGISTRE)
  })

  it('les champs par section : toutes les sections du registre sauf les deux en lecture seule venues du site', () => {
    expect(Object.keys(SECTION_FIELDS).sort()).toEqual(REGISTRE.filter((id) => !['origine', 'questionnaire'].includes(id)))
  })

  it('la palette ne cible que des sections toujours présentes', () => {
    const toujours = ids({ type_installation: 'residentiel' }).filter((id) => ids({ type_installation: 'commercial' }).includes(id) && ids({ type_installation: 'agricole' }).includes(id))
    expect(PALETTE).toEqual(toujours)
  })
})
