import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  documentContrat, exempleContrat, fichierContrat,
} from '../../../test/fixtures/contractSamples.js'
import * as guidance from './appelGuidance.js'
import {
  SEGMENT_RESIDENTIEL, segmentLivre, guidanceAppel, messageSegmentNonLivre,
  MESSAGE_SEGMENT_A_CONFIRMER, ORDRE_APPEL_1,
  CLES_TOUCHES_APPEL_1, estToucheDeRappel, questionsDeLAppel, texteQuestion,
  OBJECTION_LOI_8221, OBJECTIONS,
  OBJECTION_GENERATEUR, OBJECTION_SUBVENTIONS, INTERDITS_APPEL, ISSUES_APPEL,
  texteAccroche, decouperQuestion,
  SCRIPTS_TOUCHES, scriptTouche,
} from './appelGuidance.js'

// Les charges utiles viennent du contrat COMMITTÉ (PACT10/PACT13) — jamais
// d'un mock tapé à la main : `panneau_appel.json` (CAD147).
const CONTRAT = ['crm', 'panneau_appel']
const exemple = (variante = 'exemple') => exempleContrat(...CONTRAT, variante)

// ── CAD161 — le résidentiel d'abord ─────────────────────────────────────────

test('CAD161 — le contrat porte le champ `segment` dans chacun de ses exemples', () => {
  const doc = documentContrat(...CONTRAT)
  for (const variante of ['exemple', 'exemple_sans_cadence_active', 'exemple_tout_repondu']) {
    assert.ok('segment' in doc[variante], `« segment » absent de ${variante}`)
    assert.ok('segment_libelle' in doc[variante], `« segment_libelle » absent de ${variante}`)
  }
  assert.equal(doc.exemple.segment, SEGMENT_RESIDENTIEL)
})

test('CAD161 — un lead résidentiel reçoit le panneau guidé', () => {
  const g = guidanceAppel(exemple())
  assert.equal(g.livre, true)
  assert.equal(g.segmentAConfirmer, false)
  assert.equal(g.avertissement, null)
})

// CAD175 — la SECONDE livraison est faite : l'agricole et l'industriel/
// commercial reçoivent LEUR panneau ; seule une clé de segment inconnue est
// encore refusée — proprement.
test('CAD175 — un lead agricole reçoit le panneau AGRICOLE (jamais un script résidentiel déguisé)', () => {
  const panneau = exemple('exemple_sans_cadence_active')
  assert.equal(panneau.segment, 'agricole')
  const g = guidanceAppel(panneau)
  assert.equal(g.livre, true)
  assert.equal(g.famille, 'agricole')
  assert.deepEqual(g.questions.map((q) => q.champ), ['pompage_heures_jour'])
  assert.equal(g.enTete, null, 'la présence à la maison n\'est pas une question de pompage')
  assert.ok(g.gardeFous.includes(guidance.SANS_CHIFFRE_AU_TELEPHONE))
  assert.ok(g.gardeFous.includes(guidance.CARBURANT_DECLARE_SEUL))
})

test('CAD175 — industriel et commercial partagent le jeu PRO', () => {
  for (const segment of ['industriel', 'commercial']) {
    const g = guidanceAppel({ ...exemple(), segment, segment_libelle: segment })
    assert.equal(g.livre, true, segment)
    assert.equal(g.famille, 'pro', segment)
    assert.deepEqual(g.gardeFous, [guidance.SANS_CHIFFRE_AU_TELEPHONE], segment)
  }
})

test('CAD161 — un segment INCONNU est refusé PROPREMENT : message explicite, jamais une page vide', () => {
  const g = guidanceAppel({ ...exemple(), segment: 'hotellerie', segment_libelle: 'Hôtellerie' })
  assert.equal(g.livre, false)
  assert.ok(g.message.trim().length > 0)
  // CAD153 — `includes`, pas une assertion regex : ce fichier lit aussi
  // `messages_meryem.md` (une DOC, pas du code source), et la garde
  // `check_tests_source_regex.py` refuse l'association lecture + regex.
  assert.ok(g.message.includes('« Hôtellerie »'), g.message)
  assert.equal(g.questions, undefined, 'aucun script déguisé')
})

test('CAD161 — un segment non saisi reçoit le résidentiel, marqué « à confirmer »', () => {
  const g = guidanceAppel({ ...exemple(), segment: null, segment_libelle: null })
  assert.equal(g.livre, true)
  assert.equal(g.segmentAConfirmer, true)
  assert.equal(g.avertissement, MESSAGE_SEGMENT_A_CONFIRMER)
})

test('CAD161/CAD175 — segmentLivre : les quatre segments connus (et le vide) sont livrés', () => {
  assert.equal(segmentLivre('residentiel'), true)
  assert.equal(segmentLivre(null), true)
  assert.equal(segmentLivre(''), true)
  assert.equal(segmentLivre('agricole'), true)
  assert.equal(segmentLivre('industriel'), true)
  assert.equal(segmentLivre('commercial'), true)
  assert.equal(segmentLivre('hotellerie'), false)
})

test('CAD161 — les textes du refus ne portent ni crochet ni chiffre', () => {
  const textes = [
    MESSAGE_SEGMENT_A_CONFIRMER,
    messageSegmentNonLivre({ segment: 'hotellerie', segment_libelle: 'Hôtellerie' }),
  ]
  for (const texte of textes) {
    assert.doesNotMatch(texte, /[[\]]/)
    assert.doesNotMatch(texte, /[0-9]/)
  }
})

// ── CAD162 — l'ordre de l'appel 1 ───────────────────────────────────────────

// Un LEAD VIERGE, tel que le serveur le sert : toutes les colonnes des
// sections du questionnaire (dans l'ordre des sections, `tranche_onee`
// retirée — CAD148) puis les questions orales. La FORME de chaque entrée est
// celle du contrat (ses clés sont vérifiées ci-dessous) ; seul l'ÉTAT (quelles
// colonnes manquent) est posé par le test.
const CHAMPS_LEAD_VIERGE = [
  ['email', 'contact'], ['adresse', 'contact'], ['ville', 'contact'],
  ['gps_lat', 'gps'], ['gps_lng', 'gps'],
  ['facture_hiver', 'energie'], ['facture_ete', 'energie'],
  ['ete_differente', 'energie'], ['conso_mensuelle_kwh', 'energie'],
  ['raccordement', 'energie'], ['objectif_projet', 'energie'],
  ['type_toiture', 'toiture'], ['surface_toiture_m2', 'toiture'],
  ['roof_age', 'toiture'], ['ownership', 'toiture'], ['type_bien', 'toiture'],
  ['occupation_jour', 'occupation'], ['nb_personnes_foyer', 'occupation'],
  ['chauffage_electrique_hiver', 'occupation'],
  ['equip_piscine', 'equipements'], ['equip_voiture_electrique', 'equipements'],
  ['equip_clim', 'equipements'], ['equip_chauffe_eau_electrique', 'equipements'],
  ['decideur', null], ['devis_concurrents', null],
  ['frein_principal', null], ['declencheur', null],
]

function leadVierge(touche) {
  const base = exemple()
  const gabarit = base.champs_a_poser[0]
  const champs_a_poser = CHAMPS_LEAD_VIERGE.map(([champ, section]) => ({
    ...gabarit, champ, section, libelle: `libellé ${champ}`, question: '', choix: null,
  }))
  return { ...base, touche, script: touche ? base.script : null, champs_a_poser, prefill: {} }
}

const toucheCle = (template_cle) => ({ ...exemple().touche, template_cle })

const CINQ = ['facture_hiver', 'ete_differente', 'occupation_jour', 'type_bien', 'objectif_projet']

test('CAD162 — l\'entrée construite garde exactement la forme du contrat', () => {
  const contrat = Object.keys(exemple().champs_a_poser[0]).sort()
  for (const entree of leadVierge(null).champs_a_poser) {
    assert.deepEqual(Object.keys(entree).sort(), contrat)
  }
})

test('CAD162 — l\'appel 1 a cinq étapes, dans l\'ordre fondateur', () => {
  assert.equal(ORDRE_APPEL_1.length, 5)
  assert.deepEqual(ORDRE_APPEL_1.map((e) => e.etape),
    ['facture', 'ete', 'occupation', 'toit_type_bien', 'objectif'])
})

test('CAD162 — lead vierge, appel d\'ouverture : exactement ces cinq questions, dans cet ordre', () => {
  const g = guidanceAppel(leadVierge(toucheCle('appel_ouverture')))
  assert.equal(g.phase, 'appel_1')
  assert.deepEqual(g.questions.map((q) => q.champ), CINQ)
  assert.equal(g.questions.length, ORDRE_APPEL_1.length)
  assert.ok(!g.questions.some((q) => q.champ === 'ownership'))
  // Le montant de l'été n'est pas une sixième question : il complète la 2e.
  assert.deepEqual(g.questions[1].complements.map((q) => q.champ), ['facture_ete'])
})

test('CAD162 — « propriétaire ou locataire » absent de TOUTE touche de la prise de contact', () => {
  for (const cle of CLES_TOUCHES_APPEL_1) {
    const champs = questionsDeLAppel(leadVierge(toucheCle(cle))).map((q) => q.champ)
    assert.deepEqual(champs, CINQ, cle)
  }
  // Aucune cadence active : le budget de l'appel 1 tient.
  assert.deepEqual(questionsDeLAppel(leadVierge(null)).map((q) => q.champ), CINQ)
})

// Décision fondateur du 24/09/2026 : « propriétaire ou locataire » ne se pose
// plus nulle part — le rappel repose les MÊMES cinq étapes, rien de plus
// (remplace la règle Q8 « au rappel, après les cinq »).
test('24/09/2026 — au rappel aussi, les cinq seulement : jamais « propriétaire ou locataire »', () => {
  for (const cle of ['appel_suivi_j2', 'appel_suivi_j7', 'appel_suivi_j11', '']) {
    const g = guidanceAppel(leadVierge(toucheCle(cle)))
    assert.equal(g.phase, 'rappel', cle)
    assert.deepEqual(g.questions.map((q) => q.champ), CINQ, cle)
    assert.ok(!g.questions.some((q) => q.champ === 'ownership'), cle)
  }
  // Le module n'exporte plus ni la question du rappel, ni le flux locataire,
  // ni la question des lignes fixes de la facture.
  for (const cle of ['QUESTIONS_DU_RAPPEL', 'BUDGET_RAPPEL', 'FLUX_LOCATAIRE',
    'QUESTION_CHARGES_FIXES', 'CONSIGNE_CHARGES_FIXES']) {
    assert.ok(!(cle in guidance), `${cle} encore exporté`)
  }
  assert.ok(!('questionChargesFixes' in guidanceAppel(leadVierge(toucheCle('appel_ouverture')))))
})

// Décision fondateur du 24/09/2026 (revue des questions) : la question se lit
// SEULE ; les remarques internes du `help_text` deviennent une consigne en
// retrait. Rien n'est réécrit : les deux moitiés sont des morceaux du texte
// servi. Les textes ci-dessous reprennent des `help_text` réels de
// `apps/crm/models.py`.
test('24/09/2026 — decouperQuestion : la question entre « … », la consigne après, sans « vide = pas encore posée »', () => {
  const occupation = "Question à l'appel : « Y a-t-il quelqu'un à la maison en journée ? » "
    + '(Présent/Absent/Présence partielle — vide = pas encore posée). Renseigné : PILOTE la '
    + 'silhouette de consommation servie (apps/ventes/courbes_journalieres.py _occupation) — '
    + 'sinon repli sur le défaut fondateur actuel, inchangé.'
  let d = decouperQuestion(occupation)
  assert.equal(d.question, "« Y a-t-il quelqu'un à la maison en journée ? »")
  assert.equal(d.consigne, 'Renseigné : PILOTE la silhouette de consommation servie '
    + '(apps/ventes/courbes_journalieres.py _occupation) — sinon repli sur le défaut '
    + 'fondateur actuel, inchangé.')
  assert.ok(occupation.includes(d.question) && occupation.includes(d.consigne))

  const facture = "Question à l'appel : « Votre facture d'électricité, elle est de combien ? "
    + 'Elle couvre un mois ou deux mois ? » — le montant ENREGISTRÉ est toujours MENSUEL : '
    + 'une facture de deux mois est divisée par deux à la saisie.'
  d = decouperQuestion(facture)
  assert.equal(d.question, "« Votre facture d'électricité, elle est de combien ? Elle couvre un mois ou deux mois ? »")
  assert.equal(d.consigne, 'le montant ENREGISTRÉ est toujours MENSUEL : une facture de deux '
    + 'mois est divisée par deux à la saisie.')

  // Des guillemets IMBRIQUÉS dans la remarque : la question est le PREMIER passage.
  const decideur = "Question à l'appel : « Qui décide avec vous de ce projet ? » (vide = pas "
    + 'encore posée). Renseigné à « avec le conjoint / la famille » ou « avec un associé / la '
    + 'direction », il pose l’étiquette « Décision à plusieurs ».'
  d = decouperQuestion(decideur)
  assert.equal(d.question, '« Qui décide avec vous de ce projet ? »')
  assert.ok(d.consigne.startsWith('Renseigné à « avec le conjoint'))

  // Rien après la question (hors la mention « vide ») : aucune consigne.
  d = decouperQuestion("Question à l'appel, EN DERNIER RECOURS seulement : « Quelle puissance "
    + 'est inscrite sur votre compteur (kVA) ? » (vide = pas encore posée).')
  assert.equal(d.question, '« Quelle puissance est inscrite sur votre compteur (kVA) ? »')
  assert.equal(d.consigne, null)

  // Sans guillemets (libellé de fiche, colonne sans help_text) : tout est la question.
  assert.deepEqual(decouperQuestion('L’été est différent de l’hiver ?'),
    { question: 'L’été est différent de l’hiver ?', consigne: null })
  assert.deepEqual(decouperQuestion(''), { question: '', consigne: null })
  assert.deepEqual(decouperQuestion(null), { question: '', consigne: null })

  // La question servie par le contrat, telle quelle.
  const servie = exemple().champs_a_poser.find((q) => q.champ === 'occupation_jour')
  d = decouperQuestion(texteQuestion(servie))
  assert.ok(servie.question.includes(d.question))
  assert.doesNotMatch(d.question, /Question à l'appel/)
})

test('CAD162 — ce qui est déjà renseigné ne se repose pas, l\'ordre reste figé', () => {
  const panneau = leadVierge(toucheCle('appel_ouverture'))
  panneau.champs_a_poser = panneau.champs_a_poser.filter(
    (q) => !['occupation_jour', 'facture_hiver'].includes(q.champ))
  panneau.prefill = { occupation_jour: 'present', facture_hiver: 900 }
  assert.deepEqual(questionsDeLAppel(panneau).map((q) => q.champ),
    ['ete_differente', 'type_bien', 'objectif_projet'])
  // Garde défensive : une colonne présente dans `prefill` n'est jamais posée.
  const incoherent = leadVierge(toucheCle('appel_ouverture'))
  incoherent.prefill = { type_bien: 'villa' }
  assert.ok(!questionsDeLAppel(incoherent).some((q) => q.champ === 'type_bien'))
})

test('CAD162 — été déjà répondu « différent » : le montant d\'été devient la question', () => {
  const panneau = leadVierge(toucheCle('appel_ouverture'))
  panneau.champs_a_poser = panneau.champs_a_poser.filter((q) => q.champ !== 'ete_differente')
  panneau.prefill = { ete_differente: true }
  const ete = questionsDeLAppel(panneau).find((q) => q.etape === 'ete')
  assert.equal(ete.champ, 'facture_ete')
  assert.deepEqual(ete.complements, [])
})

test('CAD162 — exemples du contrat : rien d\'inventé, tout répondu = aucune question', () => {
  assert.deepEqual(questionsDeLAppel(exemple('exemple_tout_repondu')), [])
  // `exemple` : touche de suivi, occupation encore à obtenir ; la clim et le
  // décideur ne font pas partie des étapes de l'appel.
  assert.deepEqual(questionsDeLAppel(exemple()).map((q) => q.champ), ['occupation_jour'])
})

test('CAD162 — estToucheDeRappel / texteQuestion', () => {
  assert.equal(estToucheDeRappel(null), false)
  assert.equal(estToucheDeRappel(toucheCle('appel_ouverture')), false)
  assert.equal(estToucheDeRappel(toucheCle('appel_suivi_j2')), true)
  assert.equal(texteQuestion({ question: 'Q ?', libelle: 'L' }), 'Q ?')
  assert.equal(texteQuestion({ question: '', libelle: 'L' }), 'L')
})

// ── CAD163 — la loi 82-21 : rien de spontané ────────────────────────────────

// `docs/crm/messages_meryem.md`, localisé depuis la racine du dépôt que la
// fixture de contrat sait déjà trouver (…/backend/django_core/apps/crm/…).
const RACINE = join(fichierContrat('crm', 'panneau_appel'), '..', '..', '..', '..', '..', '..')
const MESSAGES = readFileSync(join(RACINE, 'docs', 'crm', 'messages_meryem.md'), 'utf8')
  .replace(/\r\n/g, '\n').split('\n')

/** Les lignes étiquetées d'une section `#### <cle>` du fichier source. */
function sectionObjection(cle) {
  const debut = MESSAGES.findIndex((l) => l.startsWith(`#### ${cle} — `))
  assert.ok(debut >= 0, `section « #### ${cle} » absente de messages_meryem.md`)
  const out = { titre: MESSAGES[debut].slice(`#### ${cle} — `.length).trim() }
  for (const ligne of MESSAGES.slice(debut + 1)) {
    if (ligne.startsWith('#')) break
    const m = /^(QUAND|RÉPONSE|JAMAIS|ENSUITE) : (.*)$/.exec(ligne)
    if (m) out[m[1]] = m[2].trim()
  }
  return out
}

/** `{cle: texte FR}` des gabarits (`### cle` + `FR : `), même lecture que
 *  les tests Python du catalogue (MRY12). */
function gabaritsFr() {
  const out = {}
  let cle = null
  for (const ligne of MESSAGES) {
    if (ligne.startsWith('### ')) cle = ligne.slice(4).split(' ')[0].trim()
    else if (cle && ligne.startsWith('FR : ')) out[cle] = ligne.slice(5).trim()
  }
  return out
}

const PHRASE_FONDATEUR = 'la loi permet de revendre une part du surplus ; je vous confirme les conditions par écrit'

test('CAD163 — la phrase est celle de la décision fondateur, mot pour mot', () => {
  const sansPonctuationFinale = OBJECTION_LOI_8221.reponse.replace(/[.\s]+$/, '')
  assert.equal(sansPonctuationFinale.toLowerCase(), PHRASE_FONDATEUR)
})

test('CAD163 — le module suit le fichier source messages_meryem.md (re-dérivé, jamais retapé)', () => {
  const source = sectionObjection(OBJECTION_LOI_8221.cle)
  assert.equal(OBJECTION_LOI_8221.titre, source.titre)
  assert.equal(OBJECTION_LOI_8221.quand, source.QUAND)
  assert.equal(OBJECTION_LOI_8221.reponse, source['RÉPONSE'])
  assert.equal(OBJECTION_LOI_8221.jamais, source.JAMAIS)
  assert.equal(OBJECTION_LOI_8221.ensuite, source.ENSUITE)
})

test('CAD163 — aucun chiffre dans la phrase : ni tarif, ni pourcentage, ni délai', () => {
  const { reponse } = OBJECTION_LOI_8221
  assert.doesNotMatch(reponse, /[0-9٠-٩۰-۹]/)
  assert.doesNotMatch(reponse, /%/)
  assert.doesNotMatch(reponse, /[[\]]/)
  assert.doesNotMatch(reponse, /centime|dirham|\bMAD\b|\bDH\b|kWh/i)
})

test('CAD163 — réponse d\'OBJECTION uniquement : nulle part ailleurs dans le module', () => {
  const trouvees = []
  const parcourir = (valeur, chemin) => {
    if (typeof valeur === 'string') {
      if (/revendre une part du surplus/i.test(valeur)) trouvees.push(chemin)
    } else if (valeur && typeof valeur === 'object') {
      for (const [k, v] of Object.entries(valeur)) parcourir(v, `${chemin}.${k}`)
    }
  }
  for (const [nom, valeur] of Object.entries(guidance)) {
    if (nom !== 'OBJECTIONS') parcourir(valeur, nom)
  }
  assert.deepEqual(trouvees, ['OBJECTION_LOI_8221.reponse'])
  assert.ok(OBJECTIONS.includes(OBJECTION_LOI_8221))
  // Le panneau la sert parmi les objections, jamais parmi les questions.
  const g = guidanceAppel(leadVierge(toucheCle('appel_ouverture')))
  assert.ok(g.objections.includes(OBJECTION_LOI_8221))
  assert.ok(!g.questions.some((q) => /surplus/i.test(texteQuestion(q))))
})

test('CAD163 — jamais dans un script d\'ouverture : aucun gabarit d\'appel ne parle de la loi', () => {
  const gabarits = gabaritsFr()
  const clesAppel = [...CLES_TOUCHES_APPEL_1, 'appel_suivi_j2', 'appel_suivi_j7', 'appel_suivi_j11']
  for (const cle of clesAppel) {
    assert.ok(cle in gabarits, `gabarit ${cle} introuvable dans messages_meryem.md`)
    assert.doesNotMatch(gabarits[cle], /82-21|surplus/i, cle)
  }
  // Et la phrase n'est le texte d'AUCUN gabarit de message.
  for (const [cle, texte] of Object.entries(gabarits)) {
    assert.doesNotMatch(texte, /revendre une part du surplus/i, cle)
  }
})

// ── CAD151 — les cinq touches vides + réveil + débrief, objections, ────────
// interdits et issue à saisir.

test('CAD151 — SCRIPTS_TOUCHES couvre les cinq touches vides, le réveil et le débrief', () => {
  const attendues = [
    'repondeur', 'appel_dernier', 'appel_suivi_j2', 'appel_suivi_j7',
    'appel_suivi_j11', 'reveil_a1', 'debrief_visite',
    // 17/11/2026 — un script par appel après devis (J28, J90), le réveil J30
    // en appel et les deux appels du moteur qui n'avaient rien à dire.
    'appel_validite', 'appel_dernier_suivi', 'appel_reveil_devis',
    'appel_reveil_sans_devis', 'appel_rappel_convenu',
    'appel_planifier_visite',
  ]
  assert.deepEqual(Object.keys(SCRIPTS_TOUCHES).sort(), [...attendues].sort())
  for (const cle of attendues) {
    const s = scriptTouche(cle)
    assert.ok(s, cle)
    assert.ok(s.titre.trim().length > 0, cle)
    assert.ok(['appel_1', 'rappel'].includes(s.phase), cle)
    assert.equal(typeof s.manuel, 'boolean', cle)
  }
  assert.equal(scriptTouche('touche_inconnue'), null)
  assert.equal(scriptTouche(null), null)
  assert.equal(scriptTouche(undefined), null)
})

test('CAD151 — seuls le débrief est manuel (hors cadence) ; les autres sont sur un barreau', () => {
  assert.equal(scriptTouche('debrief_visite').manuel, true)
  for (const cle of ['repondeur', 'appel_dernier', 'appel_suivi_j2',
    'appel_suivi_j7', 'appel_suivi_j11', 'reveil_a1', 'appel_validite',
    'appel_dernier_suivi', 'appel_reveil_devis', 'appel_reveil_sans_devis',
    'appel_rappel_convenu', 'appel_planifier_visite']) {
    assert.equal(scriptTouche(cle).manuel, false, cle)
  }
})

test('17/11/2026 — les titres du panneau d’appel (décision fondateur)', () => {
  const titres = {
    appel_dernier: 'Dernier appel avant clôture',
    appel_suivi_j11: 'Appel de décision',
    appel_validite: 'Appel de validité',
    appel_dernier_suivi: 'Dernier appel de suivi',
    appel_reveil_devis: 'Appel de réveil',
    appel_reveil_sans_devis: 'Appel de réveil',
    appel_rappel_convenu: 'Rappel convenu',
    appel_planifier_visite: 'Planifier la visite',
  }
  for (const [cle, titre] of Object.entries(titres)) {
    assert.equal(scriptTouche(cle).titre, titre, cle)
  }
})

test('17/11/2026 — l’appel d’ouverture par origine est un appel 1, comme `appel_ouverture`', () => {
  const ouvertures = [
    'appel_ouverture_reference', 'appel_ouverture_telephone',
    'appel_ouverture_whatsapp_entrant', 'appel_ouverture_ancien_dossier',
    'appel_ouverture_deuxieme_affaire',
  ]
  for (const cle of ouvertures) {
    assert.ok(CLES_TOUCHES_APPEL_1.includes(cle), cle)
    assert.equal(estToucheDeRappel({ template_cle: cle }), false, cle)
    // Même titre que `appel_ouverture` : aucun (la structure d'écran est celle de l'appel 1).
    assert.equal(scriptTouche(cle), scriptTouche('appel_ouverture'), cle)
  }
  assert.equal(scriptTouche('appel_ouverture'), null)
})

test('CAD151 — la phase déclarée par touche correspond exactement à estToucheDeRappel', () => {
  for (const [cle, { phase }] of Object.entries(SCRIPTS_TOUCHES)) {
    const attendu = estToucheDeRappel({ template_cle: cle }) ? 'rappel' : 'appel_1'
    assert.equal(phase, attendu, cle)
  }
})

test('CAD151 — texteAccroche lit panneau.script.message, jamais un texte réécrit ici', () => {
  assert.equal(texteAccroche({ script: { message: 'Bonjour, ceci est un test.' } }),
    'Bonjour, ceci est un test.')
  assert.equal(texteAccroche({ script: null }), null)
  assert.equal(texteAccroche({}), null)
  assert.equal(texteAccroche(null), null)
})

test('CAD151 — objection générateur : re-dérivée du fichier source, jamais seule « le solaire travaille tous les jours »', () => {
  const source = sectionObjection(OBJECTION_GENERATEUR.cle)
  assert.equal(OBJECTION_GENERATEUR.titre, source.titre)
  assert.equal(OBJECTION_GENERATEUR.quand, source.QUAND)
  assert.equal(OBJECTION_GENERATEUR.reponse, source['RÉPONSE'])
  assert.equal(OBJECTION_GENERATEUR.jamais, source.JAMAIS)
  assert.doesNotMatch(OBJECTION_GENERATEUR.reponse, /travaille tous les jours/i)
})

test('CAD151 — objection subventions : re-dérivée du fichier source, aucune promesse', () => {
  const source = sectionObjection(OBJECTION_SUBVENTIONS.cle)
  assert.equal(OBJECTION_SUBVENTIONS.titre, source.titre)
  assert.equal(OBJECTION_SUBVENTIONS.quand, source.QUAND)
  assert.equal(OBJECTION_SUBVENTIONS.reponse, source['RÉPONSE'])
  assert.equal(OBJECTION_SUBVENTIONS.jamais, source.JAMAIS)
})

test('CAD151 — OBJECTIONS porte les trois objections, sans doublon', () => {
  assert.equal(OBJECTIONS.length, 3)
  assert.equal(new Set(OBJECTIONS.map((o) => o.cle)).size, 3)
  assert.ok(OBJECTIONS.includes(OBJECTION_LOI_8221))
  assert.ok(OBJECTIONS.includes(OBJECTION_GENERATEUR))
  assert.ok(OBJECTIONS.includes(OBJECTION_SUBVENTIONS))
})

test('CAD151 — ISSUES_APPEL : les six issues réelles, vocabulaire existant (SCR-13)', () => {
  assert.deepEqual(ISSUES_APPEL,
    ['joint', 'non_joint', 'rappel', 'refuse', 'interesse', 'visite_acceptee'])
})

test('CAD151 — aucun chiffre ni crochet dans les nouvelles objections et les interdits', () => {
  const textes = [
    OBJECTION_GENERATEUR.titre, OBJECTION_GENERATEUR.quand,
    OBJECTION_GENERATEUR.reponse, OBJECTION_GENERATEUR.jamais,
    OBJECTION_SUBVENTIONS.titre, OBJECTION_SUBVENTIONS.quand,
    OBJECTION_SUBVENTIONS.reponse, OBJECTION_SUBVENTIONS.jamais,
    ...INTERDITS_APPEL,
  ]
  for (const texte of textes) {
    assert.doesNotMatch(texte, /[0-9٠-٩۰-۹]/, texte)
    assert.doesNotMatch(texte, /[[\]]/, texte)
  }
})

test('CAD151 — guidanceAppel sert l\'accroche, les interdits et les issues au panneau', () => {
  const panneau = leadVierge(toucheCle('appel_suivi_j2'))
  panneau.script = { message: 'Bonjour, accroche de test.', langue: 'fr', placeholders_manquants: [] }
  const g = guidanceAppel(panneau)
  assert.equal(g.accroche, 'Bonjour, accroche de test.')
  assert.deepEqual(g.interdits, INTERDITS_APPEL)
  assert.deepEqual(g.issues, ISSUES_APPEL)
  assert.deepEqual(g.objections, OBJECTIONS)
})

test('CAD151 — debrief_visite existe dans messages_meryem.md, sans aucun chiffre', () => {
  // Le crochet `[Prénom]`/`[Conseiller]`/`[Marque]` du fichier source EST le
  // format documenté (converti en placeholder au chargement Python, comme
  // `docs/crm/messages_meryem.md` l'explique en tête de fichier) — seul le
  // test Python (`tests_cad151_scripts_manquants.py`) vérifie l'ABSENCE de
  // crochet côté `MESSAGE_TEMPLATE_DEFAULTS`, déjà converti.
  const gabarits = gabaritsFr()
  assert.ok('debrief_visite' in gabarits)
  assert.doesNotMatch(gabarits.debrief_visite, /[0-9٠-٩۰-۹]/)
})

// ── CAD175 — l'ordre des questions agricoles et industrielles ──────────────

/** Un lead VIERGE du segment : tout ce que le serveur sert (sections du
 *  questionnaire + questions orales du segment), à la forme du contrat. */
function leadVierge175(segment, orauxSegment) {
  const base = leadVierge(null)
  const gabarit = base.champs_a_poser[0]
  const oraux = orauxSegment.map((champ) => ({
    ...gabarit, champ, section: null, libelle: `libellé ${champ}`, question: '', choix: null,
  }))
  return { ...base, segment, segment_libelle: segment, champs_a_poser: [...base.champs_a_poser, ...oraux] }
}

// AGR418 — les colonnes que le SERVEUR sert à un lead agricole (AGR407,
// `CHAMPS_ORAUX_AGRICOLE`), dans son ordre.
const ORAUX_AGRICOLE = [
  'pompe_alim_actuelle', 'butane_bouteilles_jour', 'carburant_litres_mois',
  'carburant_prix_unitaire_mad', 'depense_carburant_mad_mois',
  'depense_electricite_pompe_mad_mois', 'source_eau', 'niveau_statique_m', 'debit_forage_m3h', 'pompe_hmt_m',
  'besoin_eau_m3j', 'surface_irriguee_ha', 'culture',
  'pompe_actuelle_debit_m3h', 'pompage_heures_jour', 'distance_forage_champ_m',
  'irrigation_methode', 'mois_irrigation', 'electricite_sur_place', 'raccordement',
  'jours_irrigation_semaine',
]

test('AGR418 — agricole vierge : énergie → eau → besoin → heures/distance → irrigation/électricité', () => {
  const g = guidanceAppel(leadVierge175('agricole', ORAUX_AGRICOLE))
  assert.deepEqual(guidance.ORDRE_AGRICOLE.map((e) => e.etape),
    ['energie_actuelle', 'eau', 'besoin', 'heures_distance', 'irrigation_electricite'])
  assert.deepEqual(g.questions.map((q) => q.champ), [
    'pompe_alim_actuelle', 'source_eau', 'besoin_eau_m3j', 'pompe_actuelle_debit_m3h',
    'irrigation_methode',
  ])
  assert.equal(g.questions.length, 5)
  assert.ok(g.questions.length <= ORDRE_APPEL_1.length)
  // Énergie actuelle inconnue : la suite dépend de la réponse — rien d'autre.
  assert.deepEqual(g.questions[0].complements, [])
  // CSV5 — la ville (ni ville ni GPS sur la fiche) clôt l'étape de l'eau.
  assert.deepEqual(g.questions[1].complements.map((q) => q.champ),
    ['niveau_statique_m', 'debit_forage_m3h', 'pompe_hmt_m', 'ville'])
  assert.deepEqual(g.questions[2].complements.map((q) => q.champ),
    ['surface_irriguee_ha', 'culture'])
  assert.deepEqual(g.questions[4].complements.map((q) => q.champ),
    ['mois_irrigation', 'electricite_sur_place', 'raccordement'])
  // Plus jamais la CV de la pompe : elle se relève sur la plaque, en visite.
  assert.ok(!g.questions.some((q) => /^pompe_(cv|debit_m3h)$/.test(q.champ)))
  // Aucune question résidentielle ne se glisse (facture, présence, toit).
  assert.ok(!g.questions.some((q) => CINQ.includes(q.champ)))
  // Surface et culture ont leur colonne : il ne reste à noter que la force
  // motrice (+ le meilleur moment pour le joindre, AGR536).
  assert.deepEqual(g.aNoter, [guidance.A_NOTER_FORCE_MOTRICE, guidance.A_NOTER_MEILLEUR_MOMENT])
})

// ── AGR536 — fiche argumentaire interne : objections agricoles ─────────────

test('AGR536 — chaque objection agricole est re-dérivée du guide, mot pour mot', () => {
  assert.equal(guidance.OBJECTIONS_AGRICOLES.length, 5)
  for (const objection of guidance.OBJECTIONS_AGRICOLES) {
    const source = sectionObjection(objection.cle)
    assert.equal(objection.titre, source.titre, objection.cle)
    assert.equal(objection.quand, source.QUAND, objection.cle)
    assert.equal(objection.reponse, source['RÉPONSE'], objection.cle)
    assert.equal(objection.jamais, source.JAMAIS, objection.cle)
  }
})

test('AGR536 — aucun chiffre, aucun « % » ni crochet dans les objections agricoles', () => {
  for (const o of guidance.OBJECTIONS_AGRICOLES) {
    for (const texte of [o.titre, o.quand, o.reponse, o.jamais]) {
      assert.doesNotMatch(texte, /[0-9٠-٩۰-۹%]/, texte)
      assert.doesNotMatch(texte, /[[\]]/, texte)
    }
  }
  assert.doesNotMatch(guidance.A_NOTER_MEILLEUR_MOMENT, /[0-9٠-٩۰-۹%[\]]/)
})

test('AGR536 — la famille résidentielle garde EXACTEMENT les trois objections ; l\'agricole reçoit 3 + 5', () => {
  assert.deepEqual(guidanceAppel(exemple()).objections, OBJECTIONS)
  const agricole = guidanceAppel(exemple('exemple_agricole')).objections
  assert.equal(agricole.length, OBJECTIONS.length + 5)
  assert.deepEqual(agricole.slice(0, OBJECTIONS.length), [...OBJECTIONS])
  assert.deepEqual(agricole.slice(OBJECTIONS.length), [...guidance.OBJECTIONS_AGRICOLES])
  assert.equal(new Set(agricole.map((o) => o.cle)).size, agricole.length)
  const pro = guidanceAppel({ ...exemple(), segment: 'industriel', segment_libelle: 'Industriel' })
  assert.deepEqual(pro.objections, OBJECTIONS)
})

test('AGR418 — chaque colonne des cinq étapes est servie par le contrat (exemple_agricole)', () => {
  const servies = new Set([
    ...exemple('exemple_agricole').champs_a_poser.map((q) => q.champ),
    ...Object.keys(exemple('exemple_agricole').prefill),
  ])
  for (const { champs } of guidance.ORDRE_AGRICOLE) {
    for (const champ of champs) assert.ok(servies.has(champ), champ)
  }
})

test('AGR418 — énergie actuelle : la suite SELON la réponse (prix déclaré, Q17)', () => {
  const cas = {
    butane: ['butane_bouteilles_jour', 'carburant_prix_unitaire_mad', 'jours_irrigation_semaine'],
    diesel: ['carburant_litres_mois', 'carburant_prix_unitaire_mad'],
    electrique: ['depense_electricite_pompe_mad_mois'],
  }
  for (const [alim, attendus] of Object.entries(cas)) {
    const panneau = leadVierge175('agricole', ORAUX_AGRICOLE)
    panneau.champs_a_poser = panneau.champs_a_poser.filter((q) => q.champ !== 'pompe_alim_actuelle')
    panneau.prefill = { pompe_alim_actuelle: alim }
    const g = guidanceAppel(panneau)
    const energie = g.questions[0]
    assert.equal(energie.etape, 'energie_actuelle', alim)
    assert.deepEqual([energie.champ, ...energie.complements.map((q) => q.champ)], attendus, alim)
  }
})

test('CSV18 — heures et débit de la pompe actuelle seulement avec une pompe ; jours d’irrigation au butane', () => {
  const avec = (alim) => guidanceAppel({
    ...leadVierge175('agricole', ORAUX_AGRICOLE),
    prefill: { pompe_alim_actuelle: alim },
  })
  const champsHeures = (g) => {
    const e = g.questions.find((q) => q.etape === 'heures_distance')
    return [e.champ, ...e.complements.map((q) => q.champ)]
  }
  assert.deepEqual(champsHeures(avec('aucune')), ['distance_forage_champ_m'])
  assert.deepEqual(champsHeures(avec('diesel')),
    ['pompe_actuelle_debit_m3h', 'pompage_heures_jour', 'distance_forage_champ_m'])
  const energie = (alim) => avec(alim).questions.find((q) => q.etape === 'energie_actuelle')
  assert.ok(energie('butane').complements.some((q) => q.champ === 'jours_irrigation_semaine'))
  assert.ok(!energie('diesel').complements.some((q) => q.champ === 'jours_irrigation_semaine'))
})

test('AGR418 — besoin connu : ni surface ni culture ne se reposent ; exemple_agricole saute ce qui est répondu', () => {
  const g = guidanceAppel(exemple('exemple_agricole'))
  const etapes = g.questions.map((q) => q.etape)
  assert.ok(!etapes.includes('besoin'))
  assert.deepEqual(g.questions[0].champ, 'butane_bouteilles_jour')
  assert.deepEqual(g.questions[0].complements.map((q) => q.champ), ['carburant_prix_unitaire_mad', 'jours_irrigation_semaine'])
  assert.equal(g.questions[1].champ, 'debit_forage_m3h')
  const mois = g.questions.find((q) => q.etape === 'irrigation_electricite')
    .complements.find((q) => q.champ === 'mois_irrigation')
  assert.equal(mois.nature, 'choix_multiple')
  assert.equal(mois.choix.length, 12)
})

test('CSV17 — la HMT clôt l’étape de l’eau, la phase de la pompe clôt l’irrigation ; consigne sans chiffre', () => {
  const g = guidanceAppel(leadVierge175('agricole', ORAUX_AGRICOLE))
  const eau = g.questions.find((q) => q.etape === 'eau')
  assert.deepEqual(eau.complements.map((q) => q.champ),
    ['niveau_statique_m', 'debit_forage_m3h', 'pompe_hmt_m', 'ville'])
  const irrigation = g.questions.find((q) => q.etape === 'irrigation_electricite')
  assert.equal(irrigation.complements.at(-1).champ, 'raccordement')
  assert.ok(guidance.CONSIGNE_HMT_INCONNUE.includes('le technicien la calcule à la visite'))
  assert.doesNotMatch(guidance.CONSIGNE_HMT_INCONNUE, /[0-9٠-٩۰-۹%[\]]/)
})

test('AGR418 — segment vide + segment_suggere : « Segment probable : … — confirmez avec le client. »', () => {
  const suggestion = { valeur: 'agricole', raison: '1re page /pompage-solaire' }
  const g = guidanceAppel({ ...exemple(), segment: null, segment_libelle: null, segment_suggere: suggestion })
  assert.equal(g.segmentAConfirmer, true)
  assert.equal(g.avertissement,
    'Segment probable : agricole (1re page /pompage-solaire) — confirmez avec le client.')
  const sans = guidanceAppel({ ...exemple(), segment: null, segment_libelle: null, segment_suggere: null })
  assert.equal(sans.avertissement, MESSAGE_SEGMENT_A_CONFIRMER)
  // Un segment saisi n'affiche jamais la suggestion.
  assert.equal(guidanceAppel({ ...exemple(), segment_suggere: suggestion }).avertissement, null)
})

test('AGR418 — aucune clé d\'économie rendue par la guidance agricole', () => {
  const g = guidanceAppel(exemple('exemple_agricole'))
  const cles = JSON.stringify(Object.keys(g))
  assert.doesNotMatch(cles, /econom|payback|gain/i)
})

test('CIQ420 — l\'ordre pro tient en cinq étapes à l\'appel 1 : facture, raccordement, activité, surface, décideur', () => {
  const appel1 = guidance.ORDRE_PRO.filter((e) => !e.rappelSeulement)
  assert.deepEqual(appel1.map((e) => e.etape),
    ['facture', 'raccordement', 'activite_rythme', 'surface', 'decideur'])
  assert.equal(appel1.length, ORDRE_APPEL_1.length)
  // CIQ427 — la seule étape de plus est celle du RAPPEL (financement).
  assert.deepEqual(guidance.ORDRE_PRO.filter((e) => e.rappelSeulement).map((e) => e.etape),
    ['financement'])
})

test('CIQ420 — chaque colonne des cinq étapes pro est servie par le contrat (commercial ou industriel)', () => {
  const servies = new Set()
  for (const variante of [
    'exemple_commercial', 'exemple_industriel', 'exemple_industriel_fixe',
    'exemple_commercial_associe', 'exemple_commercial_force_motrice',
  ]) {
    for (const q of exemple(variante).champs_a_poser) servies.add(q.champ)
    for (const champ of Object.keys(exemple(variante).prefill)) servies.add(champ)
  }
  for (const { champs } of guidance.ORDRE_PRO) {
    for (const champ of champs) assert.ok(servies.has(champ), champ)
  }
})

test('CIQ420 — industriel (exemple du contrat) : la facture en kWh ouvre, puis le raccordement, le rythme, la surface, le décideur', () => {
  const g = guidanceAppel(exemple('exemple_industriel'))
  assert.equal(g.famille, 'pro')
  assert.deepEqual(g.questions.map((q) => q.etape),
    ['facture', 'raccordement', 'activite_rythme', 'surface', 'decideur'])
  assert.deepEqual(g.questions.map((q) => q.champ), [
    'conso_mensuelle_kwh', 'compteur_puissance_kva', 'secteur_industriel',
    'type_surface', 'decideur',
  ])
  const rythme = g.questions[2]
  assert.deepEqual(rythme.complements.map((q) => q.champ), [
    'regime_equipes', 'jours_ouverture', 'heure_debut', 'heure_fin',
    'equipements_hors_horaires', 'fermeture_mois',
  ])
  const jours = rythme.complements.find((q) => q.champ === 'jours_ouverture')
  assert.equal(jours.nature, 'choix_multiple')
  assert.equal(jours.choix.length, 7)
  const fermeture = rythme.complements.find((q) => q.champ === 'fermeture_mois')
  assert.equal(fermeture.choix.length, 12)
  assert.equal(g.enTete, null)
  assert.equal(g.profilSuppose, false)
  assert.deepEqual(g.aNoter, [guidance.A_NOTER_PROCESS])
})

test('CIQ420 — commercial (exemple du contrat) : une étape déjà répondue est sautée', () => {
  const g = guidanceAppel(exemple('exemple_commercial'))
  // `tension_raccordement` et `categorie_commerciale` sont déjà sur la fiche.
  assert.deepEqual(g.questions.map((q) => q.champ), [
    'facture_hiver', 'contrat_electricite', 'jours_ouverture',
    'type_surface', 'decideur',
  ])
  assert.equal(g.questions.length, 5)
  assert.ok(!g.questions.some((q) => q.champ === 'tension_raccordement'))
})

test('CSV1 — des réponses d’activité partielles restent posées (sous-questions), en dernier dans l’étape', () => {
  const panneau = exemple('exemple_commercial')
  const objet = panneau.champs_a_poser.find((q) => q.champ === 'reponses_categorie')
  assert.ok(objet.sous_questions.length > 0)
  const partiel = { ...panneau, prefill: { ...panneau.prefill, reponses_categorie: { chambres: 40 } } }
  const g = guidanceAppel(partiel)
  const activite = g.questions.find((q) => q.etape === 'activite_rythme')
  assert.equal(activite.champ, 'jours_ouverture')
  assert.ok(activite.complements.some((c) => c.champ === 'reponses_categorie'))
  // Sans sous-question restante, l'objet présent sur la fiche n'est pas reposé.
  const complet = {
    ...partiel,
    champs_a_poser: panneau.champs_a_poser.filter((q) => q.champ !== 'reponses_categorie'),
  }
  assert.ok(!JSON.stringify(guidanceAppel(complet).questions).includes('sous_questions'))
})

test('CSV2 — la facture sert deux colonnes : la principale selon le serveur, l’autre visible à côté', () => {
  const industriel = guidanceAppel(exemple('exemple_industriel')).questions[0]
  assert.equal(industriel.etape, 'facture')
  assert.equal(industriel.champ, 'conso_mensuelle_kwh')
  assert.deepEqual(industriel.complements.map((c) => c.champ), ['facture_hiver'])
  assert.equal(industriel.complementsVisibles, true)
  const commercial = guidanceAppel(exemple('exemple_commercial')).questions[0]
  assert.equal(commercial.champ, 'facture_hiver')
  assert.deepEqual(commercial.complements.map((c) => c.champ), ['conso_mensuelle_kwh'])
  // Facture en dirhams déjà sur la fiche mais qui ne compte pas (MT découvert) :
  // seuls les kWh restent à poser, et l’étape reste ouverte.
  const panneau = exemple('exemple_industriel')
  const mad = {
    ...panneau,
    champs_a_poser: panneau.champs_a_poser.filter((q) => q.champ !== 'facture_hiver'),
    prefill: { ...panneau.prefill, facture_hiver: 5000 },
  }
  const g = guidanceAppel(mad).questions[0]
  assert.equal(g.champ, 'conso_mensuelle_kwh')
  assert.equal(g.complementsVisibles, undefined)
})

test('CSV3 — contrat posé après la tension, option bi-horaire seulement en force motrice', () => {
  const commercial = guidanceAppel(exemple('exemple_commercial'))
  const raccordement = commercial.questions.find((q) => q.etape === 'raccordement')
  assert.equal(raccordement.champ, 'contrat_electricite')
  assert.ok(raccordement.complements.some((c) => c.champ === 'compteur_puissance_kva'))
  assert.ok(!raccordement.choix.some((c) => c.valeur === 'mt_general'))
  const force = guidanceAppel(exemple('exemple_commercial_force_motrice'))
    .questions.find((q) => q.etape === 'raccordement')
  assert.equal(force.champ, 'option_tarifaire_bt')
  // Un site MT n'a ni contrat ni option.
  const mt = guidanceAppel(exemple('exemple_industriel')).questions.find((q) => q.etape === 'raccordement')
  assert.equal(mt.champ, 'compteur_puissance_kva')
  assert.ok(guidance.CONSIGNE_CONTRAT_INCONNU.includes('photo de sa facture par WhatsApp'))
})

test('CSV4 — la phase est posée à un site MT (un seul choix, triphasé) et à un commercial BT (deux choix)', () => {
  const panneau = exemple('exemple_industriel')
  const phase = panneau.champs_a_poser.find((q) => q.champ === 'raccordement')
  assert.deepEqual(phase.choix.map((c) => c.valeur), ['triphase'])
  assert.ok(phase.question.includes('Site en moyenne tension'))
  const puissanceRepondue = {
    ...panneau,
    champs_a_poser: panneau.champs_a_poser.filter((q) => q.champ !== 'compteur_puissance_kva'),
    prefill: { ...panneau.prefill, compteur_puissance_kva: 400 },
  }
  const g = guidanceAppel(puissanceRepondue).questions.find((q) => q.etape === 'raccordement')
  assert.equal(g.champ, 'raccordement')
  const bt = exemple('exemple_commercial').champs_a_poser.find((q) => q.champ === 'raccordement')
  assert.deepEqual(bt.choix.map((c) => c.valeur), ['monophase', 'triphase'])
})

test('CSV5 — la ville accompagne l’étape du site (toit / surface / eau), jamais en tête', () => {
  const ville = (texte) => ({
    champ: 'ville', section: null, libelle: 'ville', question: texte, choix: null, nature: 'texte',
  })
  for (const [nom, etape, attendu] of [
    [undefined, 'toit_type_bien', '« Dans quelle ville se trouve votre maison ? »'],
    ['exemple_commercial', 'surface', '« Dans quelle ville se trouve le site ? »'],
    ['exemple_industriel', 'surface', '« Dans quelle ville se trouve le site ? »'],
    ['exemple_agricole', 'eau', '« Dans quelle ville se trouve le site ? »'],
  ]) {
    const panneau = exemple(nom)
    const servi = panneau.champs_a_poser.some((q) => q.champ === 'ville')
    const avec = servi ? panneau : {
      ...panneau, champs_a_poser: [...panneau.champs_a_poser, ville(`Question à l’appel : ${attendu}`)],
    }
    const questions = guidanceAppel(avec).questions
    const entree = questions.find((q) => q.champ === 'ville' || q.complements.some((c) => c.champ === 'ville'))
    assert.ok(entree, nom)
    assert.equal(entree.etape, etape, nom)
    assert.notEqual(questions[0].champ, 'ville', nom)
  }
  // Ville connue (non servie) : jamais posée.
  const connue = exemple('exemple_commercial')
  const sans = {
    ...connue,
    champs_a_poser: connue.champs_a_poser.filter((q) => q.champ !== 'ville'),
    prefill: { ...connue.prefill, ville: 'Rabat' },
  }
  assert.ok(!JSON.stringify(guidanceAppel(sans).questions).includes('"ville"'))
})

test('CIQ420 — « avec le conjoint / la famille » est absent pour un pro', () => {
  for (const variante of ['exemple_commercial', 'exemple_industriel']) {
    const decideur = guidanceAppel(exemple(variante)).questions.find((q) => q.champ === 'decideur')
    const libelles = decideur.choix.map((c) => c.libelle).join(' ')
    assert.ok(!libelles.toLowerCase().includes('conjoint'), libelles)
    assert.ok(!libelles.toLowerCase().includes('famille'), libelles)
    assert.ok(!decideur.question.toLowerCase().includes('conjoint'), decideur.question)
  }
})

test('CIQ420 — aucune clé d\'économie dans la guidance pro', () => {
  for (const variante of ['exemple_commercial', 'exemple_industriel']) {
    const g = guidanceAppel(exemple(variante))
    assert.doesNotMatch(JSON.stringify(Object.keys(g)), /econom|payback|gain/i)
    assert.deepEqual(g.gardeFous, [guidance.SANS_CHIFFRE_AU_TELEPHONE])
  }
})

test('CIQ420 — segment vide + segment probable pro : le bandeau le dit et demande de confirmer', () => {
  const suggestion = { valeur: 'industriel', raison: 'tension moyenne déclarée' }
  const g = guidanceAppel({
    ...exemple('exemple_industriel'), segment: null, segment_libelle: null, segment_suggere: suggestion,
  })
  assert.equal(g.avertissement,
    'Segment probable : industriel (tension moyenne déclarée) — confirmez avec le client.')
})

test('CIQ420 — pro : une réponse déjà sur la fiche ne se repose pas, l\'ordre reste figé', () => {
  const panneau = exemple('exemple_industriel')
  const sans = {
    ...panneau,
    champs_a_poser: panneau.champs_a_poser
      .filter((q) => !['conso_mensuelle_kwh', 'facture_hiver'].includes(q.champ)),
    prefill: { ...panneau.prefill, conso_mensuelle_kwh: 42000 },
  }
  assert.deepEqual(guidanceAppel(sans).questions.map((q) => q.etape),
    ['raccordement', 'activite_rythme', 'surface', 'decideur'])
})

test('CIQ420 — textes de la visite pro : sans chiffre ni crochet', () => {
  for (const texte of [guidance.VISITE_PRO_TITRE, guidance.VISITE_PRO_CONSIGNE, guidance.A_NOTER_PROCESS]) {
    assert.doesNotMatch(texte, /[0-9٠-٩۰-۹]/, texte)
    assert.doesNotMatch(texte, /[[\]]/, texte)
  }
})

test('CAD175 — consignes à noter et garde-fous : ni chiffre ni crochet', () => {
  const textes = [
    ...guidance.A_NOTER_PAR_FAMILLE.agricole, ...guidance.A_NOTER_PAR_FAMILLE.pro,
    guidance.SANS_CHIFFRE_AU_TELEPHONE, guidance.CARBURANT_DECLARE_SEUL,
  ]
  for (const texte of textes) {
    assert.doesNotMatch(texte, /[0-9٠-٩۰-۹]/, texte)
    assert.doesNotMatch(texte, /[[\]]/, texte)
  }
  assert.deepEqual(guidance.A_NOTER_PAR_FAMILLE.residentiel, [])
  assert.deepEqual(guidance.GARDE_FOUS_PAR_FAMILLE.residentiel, [])
})

// ── CAD172 — le drapeau « profil supposé » du serveur ───────────────────────

test('CAD172 — le drapeau servi décide ; sans lui, la présence encore à poser en tient lieu', () => {
  const avec = guidanceAppel(exemple())
  assert.equal(exemple().profil_suppose, true)
  assert.equal(avec.profilSuppose, true)
  assert.equal(avec.enTete.champ, 'occupation_jour')
  const faux = guidanceAppel({ ...exemple(), profil_suppose: false })
  assert.equal(faux.profilSuppose, false)
  assert.equal(faux.enTete, null)
  const { profil_suppose: _absent, ...ancien } = exemple()
  assert.equal(guidanceAppel(ancien).profilSuppose, true)
  assert.equal(guidanceAppel(exemple('exemple_tout_repondu')).profilSuppose, false)
})

// ── CAD155 — la fenêtre du jour, découpée, jamais inventée ─────────────────

test('CAD155 — Ramadan saisi : un seul créneau, celui de la fenêtre servie', () => {
  const f = guidance.fenetreAppel(exemple('exemple_ramadan'))
  assert.equal(f.ramadan, true)
  assert.equal(f.plage, '10:00–14:00')
  assert.deepEqual(f.creneaux, ['10:00–14:00'])
})

test('CAD155 — vendredi : la pause découpe la fenêtre, rien n\'est ajouté', () => {
  const f = guidance.fenetreAppel(exemple('exemple_sans_cadence_active'))
  assert.deepEqual(f.creneaux, ['09:00–11:30', '15:00–20:00'])
  assert.equal(f.pause, '11:30–15:00')
})

test('CAD155 — jour non ouvré : aucun créneau ; horaire illisible : null', () => {
  assert.deepEqual(guidance.fenetreAppel(exemple('exemple_tout_repondu')).creneaux, [])
  assert.equal(guidance.fenetreAppel({ ...exemple(), fenetre_du_jour: null }), null)
  assert.equal(guidanceAppel(exemple('exemple_ramadan')).fenetre.plage, '10:00–14:00')
})

// ── CIQ427 — décideur : mobile direct / contact secondaire ; financement au rappel ──

const toucheRappel = { id: 9, template_cle: 'appel_suivi_j2', canal: 'appel' }
const toucheAppel1 = { id: 8, template_cle: 'appel_ouverture', canal: 'appel' }

test('CIQ427 — fixe + décideur vide : « whatsapp » en COMPLÉMENT de « décideur » (même étape, même question)', () => {
  const g = guidanceAppel(exemple('exemple_industriel_fixe'))
  const decideur = g.questions.find((q) => q.etape === 'decideur')
  assert.equal(decideur.champ, 'decideur')
  assert.deepEqual(decideur.complements.map((q) => q.champ), ['whatsapp'])
  // Aucune sixième étape à l'appel 1.
  assert.equal(g.questions.length, 5)
  assert.ok(g.questions.length <= ORDRE_APPEL_1.length)
})

test('CIQ427 — décideur « direction / associé » : contact secondaire servi, jamais « whatsapp »', () => {
  const g = guidanceAppel(exemple('exemple_commercial_associe'))
  const etape = g.questions.find((q) => q.etape === 'decideur')
  assert.equal(etape.champ, 'contact_secondaire_nom')
  assert.deepEqual(etape.complements.map((q) => q.champ), ['contact_secondaire_telephone'])
  assert.ok(!g.questions.some((q) => q.champ === 'whatsapp'))
})

test('CIQ427 — sur mobile (exemple_industriel) : ni « whatsapp » ni contact secondaire', () => {
  const g = guidanceAppel(exemple('exemple_industriel'))
  const champs = g.questions.flatMap((q) => [q.champ, ...q.complements.map((c) => c.champ)])
  assert.ok(!champs.includes('whatsapp'))
  assert.ok(!champs.includes('contact_secondaire_nom'))
})

test('CIQ427 — le financement n\'est JAMAIS posé à l\'appel 1', () => {
  for (const touche of [toucheAppel1, null]) {
    const g = guidanceAppel(exemple('exemple_industriel_fixe'), { touche })
    assert.equal(g.phase, 'appel_1')
    assert.ok(!g.questions.some((q) => q.champ === 'financing_intent'), String(touche?.template_cle))
  }
})

test('CIQ427 — au rappel, « financing_intent » vient APRÈS les cinq étapes', () => {
  const g = guidanceAppel(exemple('exemple_industriel_fixe'), { touche: toucheRappel })
  assert.equal(g.phase, 'rappel')
  assert.deepEqual(g.questions.map((q) => q.etape),
    ['facture', 'raccordement', 'activite_rythme', 'surface', 'decideur', 'financement'])
  const financement = g.questions[g.questions.length - 1]
  assert.equal(financement.champ, 'financing_intent')
  assert.deepEqual(financement.choix.map((c) => c.valeur), ['cash', 'credit', 'indecis'])
})

test('CIQ427 — jamais « crédit-bail », aucune clé d\'économie', () => {
  for (const variante of ['exemple_industriel_fixe', 'exemple_commercial_associe']) {
    const g = guidanceAppel(exemple(variante), { touche: toucheRappel })
    const texte = JSON.stringify(g.questions).toLowerCase()
    assert.ok(!texte.includes('crédit-bail'), variante)
    assert.ok(!texte.includes('credit_bail'), variante)
    assert.doesNotMatch(JSON.stringify(Object.keys(g)), /econom|payback|gain/i)
  }
})

test('CIQ427 — chaque colonne ajoutée est servie par le contrat', () => {
  const servies = new Set()
  for (const variante of ['exemple_industriel_fixe', 'exemple_commercial_associe']) {
    for (const q of exemple(variante).champs_a_poser) servies.add(q.champ)
  }
  for (const champ of ['whatsapp', 'contact_secondaire_nom', 'contact_secondaire_telephone', 'financing_intent']) {
    assert.ok(servies.has(champ), champ)
  }
})
