// Étapes canoniques du pipeline CRM — MIROIR STRICT de STAGES.py (racine du
// repo). La CI (scripts/check_stages.py) échoue à la moindre divergence.
// Ne JAMAIS déclarer une autre liste d'étapes ailleurs : tout importe d'ici.
// Testable avec node --test (import limité au formateur monnaie partagé).
import { formatMAD as sharedFormatMAD } from '../../lib/format.js'
import { dateDuJourMaroc, fuseauMaroc, todayLocalIso } from '../../lib/dateLocale.js'

export const PIPELINE_STAGES = [
  'NEW',
  'CONTACTED',
  'QUOTE_SENT',
  'FOLLOW_UP',
  'SIGNED',
  'COLD',
]

// Étape de conversion (miroir de STAGES.py CONVERSION_STAGE) : ENTRER dans
// cette étape correspond à un devis accepté. Constante scalaire — pas une
// nouvelle liste d'étapes (check_stages.py ne contrôle que les listes).
export const CONVERSION_STAGE = 'SIGNED'

// Noms scalaires des 6 étapes — DÉRIVÉS de PIPELINE_STAGES, jamais réécrits :
// il n'y a donc pas une seconde liste (check_stages.py ne contrôle que les
// listes, et celle-ci n'en est pas une), et aucun littéral d'étape à maintenir.
// Le miroir serveur (`apps/crm/stages.py`) expose déjà ses étapes nommées de la
// même façon ; c'est ce qui permet à une règle métier d'écrire QUOTE_SENT_STAGE
// au lieu de 'QUOTE_SENT' en dur. CONVERSION_STAGE ci-dessus est le précédent.
export const [
  NEW_STAGE, CONTACTED_STAGE, QUOTE_SENT_STAGE,
  FOLLOW_UP_STAGE, SIGNED_STAGE, COLD_STAGE,
] = PIPELINE_STAGES

export const STAGE_LABELS = {
  NEW: 'Nouveau',
  CONTACTED: 'Contacté',
  QUOTE_SENT: 'Devis envoyé',
  FOLLOW_UP: 'Relance',
  SIGNED: 'Signé',
  COLD: 'Froid',
}

// Accent visuel par étape (entonnoir froid → chaud → signé, froid en gris).
// VX26 — couleurs dérivées des tokens de marque (frontend/src/design/tokens.css)
// plutôt que du hex local : les 6 CLÉS restent le miroir strict de STAGES.py,
// seule la source de couleur a changé.
export const STAGE_COLORS = {
  NEW: 'var(--stage-new)',
  CONTACTED: 'var(--stage-contacted)',
  QUOTE_SENT: 'var(--stage-quote-sent)',
  FOLLOW_UP: 'var(--stage-follow-up)',
  SIGNED: 'var(--stage-signed)',
  COLD: 'var(--stage-cold)',
}

// Libellés des choix du modèle Lead (apps/crm/models.py) — affichage seulement.
export const CANAL_LABELS = {
  meta_ads: 'Publicité Meta',
  whatsapp_ctwa: 'WhatsApp/CTWA',
  site_web: 'Site web',
  google_ads: 'Google Ads',
  reference: 'Référence',
  telephone: 'Téléphone',
  walk_in: 'Visite/Walk-in',
  autre: 'Autre',
}

export const PRIORITE_LABELS = {
  basse: 'Basse',
  normale: 'Normale',
  haute: 'Haute',
}

// Libellés du marché / type d'installation (miroir Lead.TypeInstallation).
export const TYPE_INSTALLATION_LABELS = {
  residentiel: 'Résidentiel',
  commercial: 'Commercial',
  industriel: 'Industriel',
  agricole: 'Agricole',
}

// Nombre d'étoiles pleines affichées sur la carte (sur 2).
export const PRIORITE_STARS = { basse: 0, normale: 1, haute: 2 }

// « Perdu » est un DRAPEAU booléen (champ `perdu`), jamais une colonne ni le
// texte du motif : un lead est perdu SSI perdu === true, à n'importe quelle
// étape. Le motif_perte n'est que l'explication, plus jamais le signal.
// Le lead reste dans son étape avec le style perdu.
export const isPerdu = (lead) => Boolean(lead && lead.perdu)

// Nom d'un lead à l'écran : « Nom Prénom » ; sans l'un ni l'autre, la société ;
// sinon '' (chaque écran écrit alors son propre repli).
export const nomLead = (lead) => (
  [lead?.nom, lead?.prenom].map((v) => String(v ?? '').trim()).filter(Boolean).join(' ')
  || String(lead?.societe ?? '').trim()
)

// Retard de la touche de cadence : le verdict du SERVEUR, en jours ouvrés.
// `jours_ouvres_retard` quand il est servi, sinon `touche_en_retard`. L'écran ne
// le recalcule jamais depuis une date.
export const toucheEnRetard = (lead) => (
  typeof lead?.jours_ouvres_retard === 'number'
    ? lead.jours_ouvres_retard > 0
    : !!lead?.touche_en_retard
)

/** LA règle « relance en retard » : la date `relance_date` dépassée, ou null.
    Jamais sur un lead perdu. « Aujourd'hui » est le jour du Maroc. Tombant le
    jour de la touche ouverte, la date est celle que le serveur recopie de cette
    touche : lui seul dit alors le retard (un jour non ouvré ne compte pas), et
    `rappelSeul` (seul un rappel posé à la main) l'écarte dans tous les cas. */
export function relanceEnRetard(lead, { rappelSeul = false } = {}) {
  const jour = lead?.relance_date
  if (isPerdu(lead) || !jour || jour >= todayLocalIso()) return null
  const touche = new Date(lead.prochaine_touche_at || NaN)
  const recopiee = !Number.isNaN(touche.getTime())
    && todayLocalIso(touche, fuseauMaroc(touche)) === jour
  return recopiee && (rappelSeul || !toucheEnRetard(lead)) ? null : jour
}

// « Ne plus contacter » : clé servie par le serveur (jamais redéfinie ici).
export const estOppose = (lead) => Boolean(lead && lead.ne_plus_contacter)

// D-CHL5-61 — dite à la place de chaque bouton WhatsApp d'un client opposé
// (« Appeler » reste : il peut avoir demandé à être rappelé).
export const RAISON_WHATSAPP_OPPOSE = 'Ce client ne veut plus être contacté : pas de message WhatsApp.'

// Tags libres, séparés par des virgules → liste propre.
export const tagList = (lead) =>
  String(lead?.tags ?? '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)

// Couleur stable d'une pastille de tag (palette fixe, déterministe).
// LB16 — les 10 paires de couleurs vivent désormais dans design/tokens.css
// (`--tag-1-bg/--tag-1-fg … --tag-10-bg/--tag-10-fg`, clair + sombre, AA) : plus
// aucun hex ici. `tagColor()` garde sa signature ({bg, color}) et renvoie des
// `var(--tag-N-…)` (LeadCard ET ListView en profitent sans changement). Le
// nombre de buckets (10) et le hash déterministe sont conservés : un tag donné
// tombe TOUJOURS sur le même bucket (donc la même couleur) qu'auparavant.
const TAG_BUCKETS = 10
export const tagColor = (tag) => {
  let h = 0
  for (const c of String(tag)) h = (h * 31 + c.charCodeAt(0)) % 997
  const i = (h % TAG_BUCKETS) + 1
  return { bg: `var(--tag-${i}-bg)`, color: `var(--tag-${i}-fg)` }
}

// Initiales du responsable (ex. « meryem » → ME, « Reda Kasri » → RK).
export const initials = (name) => {
  // Des lettres seulement : une parenthèse ou un chiffre ne fait pas une initiale.
  const parts = String(name ?? '').split(/[\s._-]+/).map((p) => p.replace(/[^\p{L}]/gu, '')).filter(Boolean)
  if (!parts.length) return ''
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

// LB4 — rang d'avancement dans l'entonnoir, MIROIR STRICT de
// apps/crm/services.py `_rang_funnel` : COLD est un état de PARKING, pas
// « plus avancé » — classé SOUS toute étape active (rang -1) pour qu'un lead
// froid soit RÉACTIVÉ par un déplacement vers n'importe quelle étape active.
// Bug recon2-03 #7 : `PIPELINE_STAGES.indexOf('COLD')` valait 5 (le plus haut
// rang) → tout drag COLD→actif était refusé comme un « recul ».
export function funnelRank(stage) {
  if (stage === 'COLD') return -1
  return PIPELINE_STAGES.indexOf(stage)
}

// LB4 — miroir BYTE-À-BYTE de apps/crm/services.py `_bulk_stage_allowed` :
//   - même étape → non (rien à faire) ;
//   - Froid → n'importe quelle étape active → oui (réactivation) ;
//   - vers Froid → oui (mise au parking, autorisée depuis n'importe où) ;
//   - sinon → uniquement vers une étape PLUS avancée (jamais de recul).
// Utilisé par le garde de drag (KanbanView) et l'InlineEdit stage de la liste —
// un SEUL garde, tous les chemins (souris, clavier, select) obtiennent la même
// réponse (bug #8 meurt avec ça).
export function isStageMoveAllowed(current, target) {
  if (current === target) return false
  if (current === 'COLD' || target === 'COLD') return true
  return funnelRank(target) > funnelRank(current)
}

// ORDRE FONDATEUR 2026-08-01 — « les leads doivent pouvoir REVENIR EN ARRIÈRE
// d'étape, avec une confirmation avant ».
// `isStageMoveAllowed` garde EXACTEMENT sa sémantique : « ce mouvement avance
// (ou parque au froid) ». On ne l'élargit pas — c'est le miroir byte-à-byte de
// `_bulk_stage_allowed`, et le bulk reste en avant seulement. On ajoute à côté
// la question complémentaire : « ce mouvement RECULE ? ». Les surfaces
// composent les deux — autorisé = avance OU recul-confirmé — et n'ont ainsi
// jamais à redériver un rang de funnel localement (c'est ce qui avait produit
// le bug #7, où COLD était classé au rang le plus haut).
//   isStageMoveAllowed(a, b) et isStageMoveBackward(a, b) sont MUTUELLEMENT
//   EXCLUSIFS et couvrent tout couple d'étapes distinctes.
// COLD est HORS recul dans les deux sens : y aller est un parking, en venir est
// une réactivation — `isStageMoveAllowed` les autorise déjà, ils n'ont donc
// jamais besoin d'une confirmation.
export function isStageMoveBackward(current, target) {
  if (current === target) return false
  if (current === 'COLD' || target === 'COLD') return false
  return funnelRank(target) < funnelRank(current)
}

// Décision fondateur (Reda, 08/10/2026) — QUITTER « Signé » (vers n'importe
// quelle autre étape, Froid compris) dés-accepte le devis côté serveur : le
// devis repasse « Envoyé » et le chantier créé à la signature est annulé. Les
// trois surfaces (board, liste, fenêtre lead) demandent donc confirmation
// AVANT le PATCH, même quand le mouvement n'est pas un recul (→ Froid).
export function isSortieSigne(current, target) {
  return current === CONVERSION_STAGE && target !== CONVERSION_STAGE
}

// Demande du suivi (01/01/2027) — une fiche signée ne passe pas au Froid : le
// serveur refuse (409). La liste et la carte ne la proposent donc pas (option
// grisée, qui dit pourquoi), et un dépôt sur « Froid » dit quoi faire sans rien
// envoyer. `REFUS_FROID_SIGNE` : la phrase du serveur (`fiche_funnel.py`).
export const isFroidRefuse = (current, target) => (
  current === CONVERSION_STAGE && target === COLD_STAGE)
export const REFUS_FROID_SIGNE = 'Cette fiche est signée : elle ne passe pas au Froid. '
  + "Revenez d'abord sur la signature en choisissant une autre étape."
export const libelleEtapeProposee = (current, target) => (
  isFroidRefuse(current, target) ? `${STAGE_LABELS[target]} (pas sur une fiche signée)` : STAGE_LABELS[target] ?? target)

// Référence du devis ACCEPTÉ d'un lead (lignes `lead.devis` du serializer),
// ou null — pour nommer le devis dans la question ci-dessus.
export const devisAccepteReference = (lead) => (
  (lead?.devis ?? []).find((d) => d?.statut === 'accepte')?.reference ?? null
)

// Devis dont le montant vaut pour le lead : la ligne que le SERVEUR marque
// `retenu` (L5F-284, `crm/devis_retenu.py`) — null si aucune. L5F-294 : aucune
// règle de choix à l'écran.
export const devisRetenu = (lead) => (
  (lead?.devis ?? []).find((d) => d?.retenu === true) ?? null
)

// Total TTC de ce devis, tel que le serveur le sert (à deux options : celui
// d'UNE option, jamais la somme) — 0 si aucun.
export const latestDevisTotal = (lead) => {
  const d = devisRetenu(lead)
  const n = d ? parseFloat(d.total_ttc) : NaN
  return Number.isFinite(n) ? n : 0
}

// L5F-115 — les montants à écrire pour ce devis. À deux options non encore choisies : les DEUX totaux (sans, avec
// batterie), comme la liste des devis, quand le serveur les sert sur la ligne (`nb_options`, `comparaison_options`) ;
// sinon le seul total servi. Un devis accepté n'a qu'un montant : celui de l'option acceptée.
export const montantsDevis = (lead) => {
  const d = devisRetenu(lead)
  if (!d) return []
  const sans = parseFloat(d.comparaison_options?.sans?.ttc)
  const avec = parseFloat(d.comparaison_options?.avec?.ttc)
  if (d.nb_options === 2 && d.statut !== 'accepte' && Number.isFinite(sans) && Number.isFinite(avec)) return [sans, avec]
  return [latestDevisTotal(lead)]
}

export const formatMAD = (n) => sharedFormatMAD(n, { decimals: 0 })

// Tri des leads — L5F-164 : la page s'ouvre sur « La plus urgente d'abord »
// (useFiltresLeads, à la première ouverture seulement). Un tri absent ou
// inconnu reste « Le plus récent », ordre des vues déjà enregistrées.
const PRIO_ORDER = { haute: 0, normale: 1, basse: 2 }
const byDateDesc = (a, b) =>
  new Date(b.date_creation ?? 0) - new Date(a.date_creation ?? 0)
// L5F-164 — rang de « Dernier contact » : null = « Jamais » (en tête), champ
// absent = inconnu (à la fin), sinon l'instant servi.
const rangContact = ({ dernier_contact_le: d }) => {
  if (d === null) return -Infinity
  return d === undefined ? Infinity : new Date(d).getTime()
}
export const LEAD_SORTERS = {
  // L'ordre d'urgence est posé en amont (pages/crm/leads/vuesLeads.js, par
  // grouperParUrgence) : ici on garde l'ordre reçu.
  urgence: () => 0,
  recent: byDateDesc,
  // Ceux à appeler d'abord ; trié ici, le serveur ne sait pas le faire.
  contact: (a, b) => {
    const [ra, rb] = [rangContact(a), rangContact(b)]
    return ra === rb ? byDateDesc(a, b) : ra < rb ? -1 : 1
  },
  // La plus grosse facture d'hiver d'abord ; sans facture, à la fin.
  facture: (a, b) =>
    (Number(b.facture_hiver) || 0) - (Number(a.facture_hiver) || 0) || byDateDesc(a, b),
  nom: (a, b) => nomLead(a).localeCompare(nomLead(b), 'fr') || byDateDesc(a, b),
  ancien: (a, b) => -byDateDesc(a, b),
  priorite: (a, b) =>
    (PRIO_ORDER[a.priorite] ?? 1) - (PRIO_ORDER[b.priorite] ?? 1) ||
    byDateDesc(a, b),
  // Score serveur (scoring.py) — chauds d'abord, récents à égalité.
  score: (a, b) => (b.score ?? 0) - (a.score ?? 0) || byDateDesc(a, b),
}
export const TRI_OPTIONS = [
  { value: 'urgence', label: 'La plus urgente d’abord' },
  { value: 'recent', label: 'Le plus récent d’abord' },
  { value: 'contact', label: 'Dernier contact (jamais d’abord)' },
  { value: 'facture', label: 'Facture d’hiver' },
  { value: 'nom', label: 'Nom' },
  { value: 'ancien', label: 'Plus ancien d’abord' },
  { value: 'priorite', label: 'Priorité haute d’abord' },
  { value: 'score', label: 'Score (chauds d’abord)' },
]
export const sortLeads = (leads, tri) =>
  [...(leads ?? [])].sort(LEAD_SORTERS[tri] ?? LEAD_SORTERS.recent)

// Regroupe les leads par étape — TOUJOURS les 6 colonnes, dans l'ordre de
// l'entonnoir, même vides. Ajoute le compteur et le total devis par colonne.
// `tri` : clé de LEAD_SORTERS (défaut « recent » — dernier lead en haut).
export function groupLeadsByStage(leads, tri = 'recent') {
  return PIPELINE_STAGES.map((key) => {
    const inStage = sortLeads((leads ?? []).filter((l) => l.stage === key), tri)
    return {
      key,
      label: STAGE_LABELS[key],
      color: STAGE_COLORS[key],
      leads: inStage,
      count: inStage.length,
      // Un lead PERDU compte 0 dans l'argent d'étape (0 % de chance de
      // conversion) — mêmes chiffres que la tuile Pipeline du bandeau KPI
      // (critique Fable LB #4 : deux sommes divergentes sur le même écran).
      totalDevis: inStage.reduce((s, l) => s + (isPerdu(l) ? 0 : latestDevisTotal(l)), 0),
    }
  })
}

// L5F-163 — valeur de `owner` pour « Sans responsable » (aucun nom ne la porte).
export const SANS_RESPONSABLE = '__sans__'

export const EMPTY_FILTERS = {
  // L5F-163 — vue d'urgence : '' (aucune) | 'a_traiter' | 'retard' | 'jour' | 'rien' | 'plus'.
  vue: '',
  q: '',
  canal: '',
  owner: '',
  priorite: '',
  tag: '',
  stage: '', // étape du funnel ('' = toutes)
  // L5F-166 — ville, comparée sans accent ni majuscule.
  ville: '',
  type_installation: '', // résidentiel/commercial/industriel/agricole ('' = tous)
  // LB24 — 'aujourdhui' (relance_date === aujourd'hui) ajouté au trio
  // existant (bandeau KPI « Dû aujourd'hui », blueprint D5) : jamais une 2e
  // dimension déclarée ailleurs, le Segmented relance de FilterBar.jsx gagne
  // la même option.
  relance: '', // '' | 'aujourdhui' | 'retard' (en retard) | 'semaine' (cette semaine)
  perdus: 'sans', // 'avec' | 'sans' | 'seuls' (CADV62 : perdus et opposés masqués par défaut)
  archived: 'actifs', // 'actifs' | 'tous' | 'seuls' — dimension serveur (refetch)
  // QW3 — préférence de contact explicite ('' = toutes | 'phone_ok' | 'whatsapp_only')
  contact_preference: '',
  // VX224 — toggle « Mes leads » (chip FilterBar.jsx) : distinct de `owner`
  // (qui filtre par N'IMPORTE QUEL responsable, usage manager) — celui-ci
  // épingle spécifiquement l'utilisateur COURANT, résolu par l'appelant
  // (LeadsPage.jsx passe `myUsername`, jamais codé en dur ici).
  mesLeads: false,
  // LB24 — tuile KPI « Chauds » (bandeau KPI = filtres, blueprint D5) :
  // filtre sur `score_label` (scoring.py, serializer) — '' | 'chaud' | 'froid'
  // (les deux se choisissent aussi dans le panneau « Filtres », L5F-276).
  score: '',
  // Ordre fondateur 2026-09-01 — clé de TRI (LEAD_SORTERS), pas un filtre :
  // filterLeads l'ignore ; portée par le même état pour hériter gratuitement
  // de la persistance session + URL. Défaut : dernier lead arrivé en haut.
  tri: 'recent',
  // MRY16 — moteur de relances (crm.RelanceEtape, MRY5/MRY20) : distinct de
  // `relance` ci-dessus (qui lit `Lead.relance_date`, le rappel manuel unique)
  // — ici on lit les champs de la CADENCE structurée, déjà posés sur le lead
  // par `LeadViewSet.get_queryset` (aucun appel réseau supplémentaire).
  // 'due' = une prochaine touche est programmée (`prochaine_touche_at` posé) ;
  // 'retard' = cette touche est en retard (`touche_en_retard`, drapeau serveur).
  touche: '', // '' | 'due' | 'retard'
  tentatives: '', // '' | '7plus' (nb_tentatives >= 7)
}

// L5F-312 — le jour est celui du MAROC (`lib/dateLocale`), quel que soit le
// fuseau du poste : « Aujourd'hui » et « Cette semaine » basculent à son minuit.
// Fin de la semaine courante (dimanche) en 'YYYY-MM-DD'.
function endOfWeekMarocISO() {
  const d = dateDuJourMaroc()
  const dow = (d.getDay() + 6) % 7 // lundi = 0
  d.setDate(d.getDate() + (6 - dow))
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const j = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${j}`
}

// Paramètre serveur ?archived=… déduit du filtre (vide = actifs uniquement).
export const archivedParam = (value) =>
  value === 'tous' ? { archived: 'all' }
    : value === 'seuls' ? { archived: 'only' }
      : {}

// Filtre partagé par les quatre vues (kanban, liste, calendrier, graphique).
// VX224 — `myUsername` (3e argument, optionnel) résout le toggle « Mes
// leads » (`filters.mesLeads`) sur `owner_nom` — le même champ déjà comparé
// par `filters.owner`, jamais un second champ dupliqué. Sans `myUsername`
// (repli), `mesLeads` n'a simplement aucun effet (jamais un filtre qui
// viderait la liste par accident).
// 12/11/2026 (Reda) — un numéro tapé dans n'importe quel format
// (« +212 661-826837 », « 06 61 82 68 37 ») retrouve le téléphone stocké
// (« 212661826837 ») par ses 9 derniers chiffres — même règle que la barre de
// recherche globale (apps/reporting/search.py::_neuf_chiffres_tel).
export function neufChiffresTel(q) {
  const brut = (q ?? '').trim()
  if (!/^[\d\s+().\-/]+$/.test(brut)) return ''
  const chiffres = brut.replace(/\D/g, '')
  return chiffres.length >= 9 ? chiffres.slice(-9) : ''
}

// Sans accents ni majuscules ; traits d'union, apostrophes et espaces répétés
// valent une espace (« Kénitra » = « kenitra », « Fatima-Zahra » = « fatima zahra »).
export const texteNormalise = (v) => (v ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[\s'’-]+/g, ' ')
  .trim()

// Numéro sans indicatif marocain ni 0 de tête.
const numeroNational = (tel) => (tel ?? '')
  .replace(/\D/g, '')
  .replace(/^(00212|212)/, '')
  .replace(/^0/, '')

// Numéro tapé en partie : ses chiffres (sans espaces ni ponctuation) et, s'il
// commence par 0, +212 ou 00212, le début du numéro national qu'il désigne.
function numeroTape(q) {
  const brut = (q ?? '').trim()
  if (!/^[\d\s+().\-/]+$/.test(brut)) return { chiffres: '', debut: '' }
  const compact = brut.replace(/[\s().\-/]/g, '')
  return {
    chiffres: brut.replace(/\D/g, ''),
    debut: /^(\+212|00212|0)/.test(compact)
      ? compact.replace(/^(\+212|00212)/, '').replace(/\D/g, '').replace(/^0/, '')
      : '',
  }
}

// Texte cherché d'un lead, préparé une seule fois par objet : un lead modifié
// est un nouvel objet, donc préparé à nouveau.
const textesCherches = new WeakMap()

function texteCherche(l) {
  let t = textesCherches.get(l)
  if (!t) {
    const nom = texteNormalise(l.nom)
    const prenom = texteNormalise(l.prenom)
    t = {
      // Un champ par ligne : une recherche ne recolle jamais deux champs.
      texte: [
        `${prenom} ${nom}`.trim(),
        `${nom} ${prenom}`.trim(),
        texteNormalise(l.societe),
        texteNormalise(l.email),
        texteNormalise(l.ville),
        // WREF (fondateur 21/08) — le code que le CLIENT reçoit sur l'écran de
        // succès du site (« Votre référence : TQ-XXXX ») doit retrouver le
        // lead — c'était tout son intérêt. (code_parrainage vit sur Client.)
        texteNormalise(l.client_ref),
        texteNormalise(l.client_ref_provisoire),
      ].join('\n'),
      numeros: [l.telephone, l.whatsapp].filter(Boolean).map((brut) => ({
        brut,
        chiffres: brut.replace(/\D/g, ''),
        national: numeroNational(brut),
      })),
    }
    textesCherches.set(l, t)
  }
  return t
}

// `groupeUrgence` : LA règle du retard et des vues d'urgence
// (pages/crm/leads/views/groupesUrgence.js), passée par la page. Ce fichier ne
// calcule aucun retard de son côté.
export function filterLeads(leads, filters, { myUsername, groupeUrgence } = {}) {
  const f = { ...EMPTY_FILTERS, ...(filters ?? {}) }
  const saisie = f.q.trim()
  const q = texteNormalise(saisie)
  const telQ = neufChiffresTel(saisie)
  const { chiffres, debut } = numeroTape(saisie)
  const today = todayLocalIso()
  const weekEnd = endOfWeekMarocISO()
  return (leads ?? []).filter((l) => {
    if (f.canal && l.canal !== f.canal) return false
    if (f.ville && texteNormalise(l.ville) !== texteNormalise(f.ville)) return false
    if (f.owner === SANS_RESPONSABLE) {
      if (l.owner_nom || l.owner) return false
    } else if (f.owner && (l.owner_nom ?? '') !== f.owner) return false
    if (f.mesLeads && myUsername && (l.owner_nom ?? '') !== myUsername) return false
    if (f.priorite && (l.priorite ?? 'normale') !== f.priorite) return false
    if (f.tag && !tagList(l).includes(f.tag)) return false
    if (f.stage && l.stage !== f.stage) return false
    if (f.type_installation && (l.type_installation ?? '') !== f.type_installation) {
      return false
    }
    // LB24 — « Dû aujourd'hui » (tuile KPI, blueprint D5) : relance_date
    // strictement égale à aujourd'hui (distinct de 'retard' — passé — et de
    // 'semaine' — aujourd'hui à dimanche inclus).
    if (f.relance === 'aujourdhui') {
      if (!l.relance_date || l.relance_date !== today) return false
    }
    if (f.relance === 'retard' && groupeUrgence(l) !== 'retard') return false
    if (f.vue) {
      const groupe = groupeUrgence(l)
      if (f.vue === 'a_traiter' ? !groupe : groupe !== f.vue) return false
    }
    if (f.relance === 'semaine') {
      if (!l.relance_date || l.relance_date < today || l.relance_date > weekEnd) {
        return false
      }
    }
    if (f.perdus === 'sans' && (isPerdu(l) || estOppose(l))) return false
    if (f.perdus === 'seuls' && !isPerdu(l)) return false
    if (f.contact_preference && l.contact_preference !== f.contact_preference) {
      return false
    }
    // LB24 — « Chauds » (tuile KPI) : `score_label` calculé serveur
    // (apps/crm/scoring.py) — 'Chaud' | 'Tiède' | 'Froid'.
    if (f.score === 'chaud' && (l.score_label ?? '') !== 'Chaud') return false
    if (f.score === 'froid' && (l.score_label ?? '') !== 'Froid') return false
    // MRY16 — touche de cadence due / en retard (distinct de `relance`
    // ci-dessus, qui lit `relance_date`).
    if (f.touche === 'due' && !l.prochaine_touche_at) return false
    if (f.touche === 'retard' && !l.touche_en_retard) return false
    // MRY16 — 7 tentatives = la cadence contact au complet sans contact
    // (Protocole de rappel v3, MRY4 : 6 appels + 5 WhatsApp au maximum).
    if (f.tentatives === '7plus' && (l.nb_tentatives ?? 0) < 7) return false
    if (!saisie) return true
    const { texte, numeros } = texteCherche(l)
    return texte.includes(q) || numeros.some((n) => (
      n.brut.includes(saisie) ||
      (chiffres !== '' && n.chiffres.includes(chiffres)) ||
      (debut !== '' && n.national.startsWith(debut)) ||
      (telQ !== '' && n.chiffres.endsWith(telQ))
    ))
  })
}
