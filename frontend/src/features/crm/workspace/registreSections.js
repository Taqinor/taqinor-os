import {
  User, TrendingUp, Zap, Droplet, Home, ClipboardList, Globe, FileText, ClipboardCheck, Phone,
  Building2,
} from 'lucide-react'
import { getField } from './draftCore'
import { SEGMENTS_PRO, WEB_ORIGIN_FIELDS, hasWebQuestionnaireData } from './reglesSections'
import SectionContact from './sections/SectionContact'
import SectionPipeline from './sections/SectionPipeline'
import SectionEnergie, { SectionPompage, SectionEquipements } from './sections/SectionEnergie'
import SectionSite from './sections/SectionSite'
import SectionVisite from './sections/SectionVisite'
import SectionDivers, { SectionOrigine, SectionWebQuestionnaire } from './sections/SectionDivers'
import SectionPro from './sections/SectionPro'
import { libelleSection } from './fieldLabels'

/* Le registre ORDONNÉ des sections de saisie du lead : une seule liste pour la création
   (SectionsPane) et pour la fiche ouverte (SectionsFiche). */
export default function registreSections(state) {
  const agricole = getField(state, 'type_installation') === 'agricole'
  const pro = SEGMENTS_PRO.includes(getField(state, 'type_installation'))
  const hasWebOrigin = WEB_ORIGIN_FIELDS.some((k) => {
    const v = state.server ? state.server[k] : undefined
    return v !== undefined && v !== null && v !== ''
  })
  // DÉCISION FONDATEUR 2026-08-18 — « toutes les questions et les détails
  // doivent atteindre l'ERP » : questionnaire web complet + estimation
  // montrée au visiteur + colonnes structurées QK1/QW2/QW3, invisibles avant
  // (grep frontend = 0). hasWebQuestionnaireData vit dans draftCore.js (pure,
  // testable) — même patron que hasWebOrigin ci-dessus.
  const hasWebQuestionnaire = hasWebQuestionnaireData(state.server)

  // Registre ORDONNÉ des sections du centre. Les zones de CONSULTATION
  // (Devis/Activités/Pièces/Doublons/Historique) ont quitté le centre pour le
  // rail contexte (blueprint D3) : ici, uniquement ce qui se SAISIT.
  return [
    { id: 'contact', label: libelleSection('contact'), Icon: User, Comp: SectionContact },
    { id: 'pipeline', label: libelleSection('pipeline'), Icon: TrendingUp, Comp: SectionPipeline },
    // CIQ418 — lead commercial / industriel : la section « Professionnel »
    // (contrat `lead_pro.json`), montée seulement pour ces segments.
    ...(pro ? [{ id: 'pro', label: libelleSection('pro'), Icon: Building2, Comp: SectionPro }] : []),
    { id: 'energie', label: libelleSection('energie'), Icon: Zap, Comp: SectionEnergie },
    // L4 (+ extension fondateur) — questionnaire d'appel : occupation en
    // journée + équipements (piscine/VE/clim/chauffe-eau), regroupés avec un
    // renvoi vers les autres questions du même appel (raccordement, factures)
    // déjà portées ailleurs. Compose la courbe de consommation journalière
    // montrée au client.
    // ALEA53 — le questionnaire d'appel RÉSIDENTIEL (présence en journée,
    // piscine / VE / clim / chauffe-eau) ne s'applique pas à un lead commercial
    // ou industriel : son rythme se pose dans « Professionnel ».
    ...(pro ? [] : [{ id: 'equipements', label: libelleSection('equipements'), Icon: Phone, Comp: SectionEquipements }]),
    ...(agricole ? [{ id: 'pompage', label: libelleSection('pompage'), Icon: Droplet, Comp: SectionPompage }] : []),
    { id: 'toiture', label: libelleSection('toiture'), Icon: Home, Comp: SectionSite },
    { id: 'visite', label: libelleSection('visite'), Icon: ClipboardList, Comp: SectionVisite },
    ...(hasWebOrigin ? [{ id: 'origine', label: libelleSection('origine'), Icon: Globe, Comp: SectionOrigine }] : []),
    ...(hasWebQuestionnaire
      ? [{
        id: 'questionnaire', label: libelleSection('questionnaire'),
        Icon: ClipboardCheck, Comp: SectionWebQuestionnaire,
      }]
      : []),
    { id: 'divers', label: libelleSection('divers'), Icon: FileText, Comp: SectionDivers },
  ]
}
