/* ROUND 5 — « ce qui manque » : UNE source, deux surfaces.
   ---------------------------------------------------------------------------
   L'intuition fondateur — « voir d'abord ce qui manque selon l'étape » — se
   livre par un BANDEAU qui pointe, jamais par un réordonnancement des
   sections (verdict de la recherche design : Salesforce Path, HubSpot
   required-per-stage, et la littérature anti-réordonnancement d'Office 2000 à
   NN/g — un formulaire qui se réorganise détruit la mémoire spatiale).

   Ce module tient la logique PURE de ce bandeau, à part de tout composant,
   pour deux raisons : l'onglet Devis (rail contexte) et le centre
   (SectionsPane) doivent pointer les MÊMES champs — deux cartes divergentes
   seraient pires que pas de carte — et parce qu'une règle testable sans DOM
   se vérifie exhaustivement.

   Les manquants du DEVIS viennent du serveur (`devis_auto.manquants_detail`,
   produit par apps/crm/devis_auto.py `champs_manquants_detail`) : on ne recalcule JAMAIS la
   règle ici, on ne fait que la rendre cliquable. Les clés d'étape viennent de
   stages.js (miroir STAGES.py, règle #2) — aucune clé en dur. */
// Extensions explicites : ce module est PUR et se teste en `node --test`
// (résolution ESM stricte) — même convention que stages.js → lib/format.js.
import { FOLLOW_UP_STAGE, QUOTE_SENT_STAGE } from '../stages.js'
import { getField, SEGMENTS_PRO } from './draftCore.js'
import fieldLabels from './fieldLabels.js'

// QJR601 — la cible d'une puce se résout par le NOM DU CHAMP servi
// (`devis_auto.manquants_detail[].champ`, contrat devis_auto_pret.json) via
// la carte unique `fieldLabels` — plus jamais par le texte du libellé (la
// carte DEVIS_AUTO_FIELD_IDS indexée sur les libellés est supprimée :
// renommer un libellé cassait la puce sans rien signaler).
// ADEV89 × ALEA53 — pour un lead COMMERCIAL / INDUSTRIEL, la phase du site
// (`raccordement`) n'est montée que dans la section « pro » (la section énergie
// n'affiche qu'un renvoi) : « Compléter » doit ouvrir CETTE section, sinon il ne
// fait que défiler vers l'énergie quand « pro » est repliée.
const MARCHES_PRO = ['commercial', 'industriel']
const CHAMPS_SECTION_PRO = ['raccordement']

// L'ICE vit dans « Professionnel » pour un lead commercial/industriel, et sous
// « Société » (section contact) pour tout autre type : une seule section montée.
export function sectionDuChamp(champ, typeInstallation = null) {
  const entree = fieldLabels[champ]
  if (!entree) return null
  if (champ === 'ice' && !SEGMENTS_PRO.includes(typeInstallation)) return 'contact'
  return entree.section
}

export function missingFieldTarget(champ, typeInstallation = null) {
  const entree = fieldLabels[champ]
  if (!entree) return null
  const section = CHAMPS_SECTION_PRO.includes(champ) && MARCHES_PRO.includes(typeInstallation)
    ? 'pro'
    : sectionDuChamp(champ, typeInstallation)
  return { field: entree.inputId, section }
}

const vide = (v) => v === '' || v === null || v === undefined

// ALEA53 — la puce « Jours et heures d'ouverture (ou catégorie d'activité) » d'un
// lead COMMERCIAL sans activité mène à l'ACTIVITÉ (2 clics : une catégorie à
// archétype lève le manque), pas aux jours (6 clics + 2 champs). Activité déjà
// choisie, ou industriel (pas de catégorie) : le chemin des jours, inchangé. Une
// seule règle, partagée par la puce de l'onglet Devis et le bandeau du centre.
const CHAMPS_RYTHME = ['jours_ouverture', 'heure_debut']
export function missingChampPourLead(champ, state) {
  return CHAMPS_RYTHME.includes(champ)
    && getField(state, 'type_installation') === 'commercial'
    && vide(getField(state, 'categorie_commerciale'))
    ? 'categorie_commerciale'
    : champ
}

// Les étapes où une relance NON planifiée est une vraie lacune : un devis est
// parti (ou on est déjà en relance) et personne ne sait quand rappeler. Avant
// l'envoi du devis, ne rien avoir planifié est normal — on ne le signale pas.
const ETAPES_RELANCE_ATTENDUE = [QUOTE_SENT_STAGE, FOLLOW_UP_STAGE]

/* R11-30 — relevé du point d'eau requis (D-AGR-4) : le bloc SERVI que le moteur
   suit pour refuser (`devis_auto.visite_point_eau_avant_devis`). `null` sinon. */
export function releveEauRequis(devisAuto) {
  const bloc = devisAuto?.visite_point_eau_avant_devis
  if (!bloc?.requise) return null
  return {
    message: `Relevé du point d'eau à faire avant le devis : ${(bloc.motifs ?? []).join(', ')}`,
    champs: (bloc.motifs_detail ?? []).map(({ champ, libelle }) => ({ champ, label: libelle })),
  }
}

/* L5F-227 — LA liste de ce qui manque pour finir le devis : celle que montre
   l'onglet Devis (manquants servis, puis motifs du relevé du point d'eau).
   Devis prêt et aucun relevé requis : liste vide. */
export function manquantsDevis(state) {
  const devisAuto = state?.server?.devis_auto
  const visite = releveEauRequis(devisAuto)
  if (!devisAuto || (devisAuto.pret && !visite)) return []
  return [...(devisAuto.manquants_detail ?? []), ...(visite?.champs ?? [])]
}

/**
 * chipsAComplete — ce que le bandeau doit montrer, ou RIEN.
 *
 * Renvoie un tableau VIDE quand tout va bien, et l'appelant ne rend alors
 * aucun chrome : pas de boîte « tout est complet ✓ » qui occuperait de la
 * place en permanence pour ne rien dire (leçon fondateur de la « case grise »
 * des en-têtes de colonne, retirée au round 3).
 *
 * @param {object} state état du moteur (draft ∪ serveur)
 * @returns {Array<{id: string, label: string, section: string, field: string|null}>}
 */
export function chipsAComplete(state) {
  const chips = []

  // (1) Ce qui bloque le devis automatique — libellés FR tels que le serveur
  // les écrit, pour que l'écran et l'API disent exactement la même chose ;
  // cible résolue par le NOM DU CHAMP servi (QJR601).
  for (const { champ, label } of manquantsDevis(state)) {
    const cible = missingFieldTarget(missingChampPourLead(champ, state), getField(state, 'type_installation'))
    chips.push({
      id: `devis:${champ}`,
      label,
      section: cible?.section ?? null,
      field: cible?.field ?? null,
    })
  }

  // (2) Ce que l'ÉTAPE rend attendu. Une seule règle pour l'instant, et elle
  // est délibérément étroite : un signal qu'on apprend à ignorer ne vaut rien.
  const etape = getField(state, 'stage')
  if (ETAPES_RELANCE_ATTENDUE.includes(etape) && vide(getField(state, 'relance_date'))) {
    chips.push({
      id: 'relance',
      label: 'Relance non planifiée',
      section: 'pipeline',
      field: 'lf-relance-date',
    })
  }

  return chips
}

// Les sections pointées par le bandeau — elles ne doivent JAMAIS s'ouvrir
// repliées (SectionsPane), sous peine de se contredire dans le même écran.
export function sectionsPointees(chips) {
  return new Set((chips ?? []).map((c) => c.section).filter(Boolean))
}
