// ENF22 — helpers extraits de SchemaUnifilairePanel.jsx (react-refresh/only-export-components) : le fichier composant n'exporte plus que des composants.
import { telechargerBlob } from './exportImage'
import { motifDuRefusBlob } from './motifRefusBlob'
import { svgTexteEnPng } from './documents/deposerImage'
import { fuseauMaroc, heureMaroc } from '../../lib/dateLocale'
import { volts } from './electrique/tensionsChaines'
import { chainesServies } from './electrique/resumeRaccordement'
// La géométrie du schéma en blocs, sa table d'organes et ses coupes appartiennent au site (`apps/web/src/lib/schemaEnBlocs.ts`,
// alias `@rooflib`) : l'atelier, la fiche devis et la page client dessinent avec le MÊME code.
import {
  LIBELLES, completerPlan, couperTexte, designationAffichee, planEnBlocs,
} from '@rooflib/schemaEnBlocs'

export { couperTexte, designationAffichee }

/* ============================================================================
   CAL195 — LE SCHÉMA UNIFILAIRE, DANS LE MODULE.
   ----------------------------------------------------------------------------
   Le schéma existait déjà — mais seulement à l'intérieur du PDF de devis. Un
   calepinage sans devis n'en avait aucun, et personne ne pouvait le regarder
   avant d'avoir chiffré.

   CE PANNEAU NE DESSINE RIEN. Le SVG est composé PAR LE SERVEUR (le MÊME
   moteur `core.electrique` que le devis, à travers la porte
   `apps.ventes.selectors.schema_unifilaire_svg`) : deux surfaces ne peuvent
   donc pas montrer deux schémas qui se contredisent. L'écran l'insère tel
   quel et n'ajoute pas un trait.

   FICHE INCOMPLÈTE ⇒ PAS DE SCHÉMA, et on le DIT. `svg: null` n'est jamais
   affiché comme un cadre vide : les libellés français du serveur
   (`manquantes`, `bloquants`) sont rendus TELS QUELS — l'écran ne reformule
   aucun motif et n'en invente aucun. Même discipline que PVFCH-ANNEXE côté
   devis : un schéma d'aspect officiel bâti sur des caractéristiques devinées
   est un défaut invisible.

   CALX236 — EXPORTER LE SCHÉMA, DEPUIS LE NAVIGATEUR, JAMAIS DEPUIS LE
   SERVEUR (D1 : aucun rastériseur SVG côté serveur). Le SVG est DÉJÀ dans le
   DOM (inséré ci-dessus) : l'export PNG le sérialise dans un canvas hors
   écran (même patron que `features/ged/capture.js`) et télécharge l'image —
   AUCUN second appel à `schemaUnifilaire()`, aucune route neuve. Le lien SVG
   télécharge le TEXTE déjà reçu, tel quel. Les deux boutons n'existent QUE
   quand `balisage` est vrai (`svg` non nul) : un schéma absent n'a rien à
   exporter.

   CALX235/236 — LE TROISIÈME BOUTON : LE DXF. La route existe désormais
   (`views/schema.py`, `url_path='schema-unifilaire.dxf'`, service
   `services/sld_export.py::exporter_sld_dxf`) et
   `calepinageApi.calepinages.sldDxf(id)` a été ajoutée EN FIN de
   `calepinageApi.js` (`// CALX235`). Contrairement au PNG et au SVG, le DXF
   n'est PAS dans le DOM : il est produit par le serveur depuis le MÊME
   dessin (blocs, positions éditées, liaisons), donc un appel réseau est ici
   la seule façon de l'obtenir — et c'est le SEUL de ce panneau. Une
   conception incomplète ou bloquée ne produit aucun fichier : le serveur
   refuse en 400 en nommant le champ, et ce motif-là est affiché tel quel.
   ========================================================================== */

/** Le nom du fichier exporté : porte la RÉFÉRENCE du calepinage servie par
    CETTE réponse (`data.calepinage`, le seul identifiant que ce contrat
    publie — aucun titre n'y est servi, donc aucun titre n'est inventé ici). */
export function nomFichierSchema(referenceCalepinage, extension) {
  const base = referenceCalepinage === null || referenceCalepinage === undefined
    ? 'calepinage'
    : `calepinage-${referenceCalepinage}`
  return `${base}-schema-unifilaire.${extension}`
}

/**
 * Sérialise le SVG (déjà reçu, déjà affiché) dans un canvas hors écran et
 * télécharge le PNG obtenu. Aucun appel réseau : Blob/URL.createObjectURL
 * sont locaux au navigateur. Un échec de rastérisation (navigateur trop
 * ancien, contexte 2D indisponible) revient en REJET avec un motif
 * affichable — jamais une exception qui casserait l'écran.
 */
export function exporterSchemaPng(svgTexte, nomFichier, { telecharger = telechargerBlob } = {}) {
  // Le rastériseur est UN seul exemplaire (documents/deposerImage.js) : ici on
  // télécharge le Blob obtenu au lieu de l'envoyer au serveur.
  return svgTexteEnPng(svgTexte).then((blobPng) => {
    telecharger(blobPng, nomFichier)
    return { ok: true, nom: nomFichier }
  })
}

/** Télécharge le SVG texte tel quel — aucune conversion, aucun appel réseau. */
export function exporterSchemaSvg(svgTexte, nomFichier, { telecharger = telechargerBlob } = {}) {
  telecharger(new Blob([svgTexte], { type: 'image/svg+xml;charset=utf-8' }), nomFichier)
}

/**
 * CALX235 — le MOTIF d'un refus de DXF, lu sur la réponse du serveur.
 *
 * La réponse est demandée en `blob` : un refus 400 arrive donc lui aussi en
 * Blob, et son JSON (`{champ: motif}`) doit être relu pour qu'on affiche la
 * phrase du serveur — jamais une phrase reformulée ici. Un corps illisible
 * (panne réseau, HTML d'un proxy) rend un motif générique qui DIT qu'il est
 * générique, plutôt qu'un motif métier inventé.
 */
export async function motifDuRefusDxf(erreur) {
  return motifDuRefusBlob(erreur, 'Le DXF n’a pas pu être produit par le serveur.')
}

/** ACAL1301 — même lecture pour le PDF du schéma (`schema-unifilaire.pdf/`) : le motif du serveur, mot pour mot. */
export async function motifDuRefusPdf(erreur) {
  return motifDuRefusBlob(erreur, 'Le PDF n’a pas pu être produit par le serveur.')
}

/**
 * ACAL161 — l'ÉDITEUR du schéma : renommer le libellé ou le repère d'un bloc DESSINÉ. L'écran
 * ne crée ni ne supprime aucun organe et ne change aucune grandeur : il poste
 * `{libelles: {clef: texte}, reperes: {clef: texte}}` (les rubriques MODIFIÉES seulement ; un
 * champ vidé vaut `null`, qui efface l'édition de cette rubrique). Le refus du serveur
 * (`edition.libelles.<clef>`, `edition.reperes.<clef>`) se pose SOUS le champ nommé, mot pour mot.
 */
export function corpsEdition(blocs, saisie) {
  const corps = {}
  for (const [rubrique, cle] of [['libelles', 'titre'], ['reperes', 'repere']]) {
    for (const bloc of blocs) {
      const v = saisie[rubrique]?.[bloc.clef]
      if (v === undefined || v === (bloc[cle] ?? '')) continue
      corps[rubrique] = { ...(corps[rubrique] ?? {}), [bloc.clef]: v.trim() === '' ? null : v }
    }
  }
  return corps
}

/* ============================================================================
   ACAL1301 — LA LÉGENDE ET LE CARTOUCHE DU SOUS-ÉCRAN « SCHÉMA » (maquette `Schema.dc.html`).
   La légende ne nomme QUE les signes que le SVG SERVI dessine (`core/electrique/schema.py` : liaisons
   pleines fléchées, liaison de terre en pointillé, sections « mm² » du tableau) ; le cartouche ne
   montre QUE les champs servis par le détail du calepinage (un champ absent : sa ligne est omise).
   ========================================================================== */

/** `[{cle, trait, libelle}]` — `trait` ∈ 'plein' | 'pointille' | 'mm2'. Aucun SVG ⇒ aucune ligne. */
export function lignesLegende(svg) {
  if (typeof svg !== 'string' || !svg) return []
  const lignes = []
  if (/<line\b(?![^>]*stroke-dasharray)[^>]*>/.test(svg)) {
    lignes.push({ cle: 'liaison', trait: 'plein', libelle: 'Liaison entre deux organes' })
  }
  if (/stroke-dasharray/.test(svg)) lignes.push({ cle: 'terre', trait: 'pointille', libelle: 'Liaison à la terre' })
  if (/mm²/.test(svg)) lignes.push({ cle: 'section', trait: 'mm2', libelle: 'Section du câble, puis sa longueur' })
  return lignes
}

/* ============================================================================
   F3 (maquette `Schema.dc.html`, tour 2) — LE SCHÉMA EN BLOCS, À TAILLE LISIBLE.
   Le dessin de la maquette (bandes « courant continu / courant alternatif », chaînes colorées,
   coffrets, onduleur, compteur, réseau, terre) est composé ICI à partir de données SERVIES :
   `schema-unifilaire/` (`blocs[]` : les organes que le serveur RETIENT, avec titre / sous-titre /
   repère ; `edition.libelles` ; le SVG pour savoir s'il trace une terre) et `resultat/`
   (`electrique.affectation` : chaînes, couleur, entrée MPPT ; `electrique.onduleurs[0]` ;
   `electrique.chainage.puissance_module_wc` ; `troncons` : sections et longueurs). Un organe non
   servi n'est PAS dessiné ; une section n'est écrite que si TOUS les tronçons du côté la partagent ;
   une longueur seulement si le côté n'a qu'UN tronçon (aucune attribution devinée). Coordonnées en
   pixels CSS (échelle 1 : un texte de 12 px reste à 12 px) — géométrie de la maquette, resserrée
   pour tenir dans la planche de 1440 × 900 (~880 px utiles). La géométrie elle-même (`planEnBlocs`) vit dans
   `apps/web/src/lib/schemaEnBlocs.ts` : ce fichier ne fait que LIRE les réponses de l'atelier.
   ========================================================================== */

const fini = (v) => typeof v === 'number' && Number.isFinite(v)
/* Les libellés de l'atelier : ceux du site en français, sauf le rôle d'`organe_dc` (« décision société »), un mot
   INTERNE que l'ERP garde et que la page client n'affiche jamais (rôle vide chez elle). */
const TEXTES = {
  ...LIBELLES.fr,
  organes: { ...LIBELLES.fr.organes, organe_dc: { ...LIBELLES.fr.organes.organe_dc, role: 'décision société' } },
}
/* Ce qu'ouvre un clic sur un élément : la section de l'étape Électrique où SA valeur se règle. */
export const CIBLE_DU_BLOC = {
  chaine: 'controle-chaine',
  coffret: 'equipements-electriques',
  onduleur: 'materiel-electrique',
  reseau: 'raccordement',
  cable: 'cheminement-cables',
  batterie: 'materiel-electrique',
}

/** S2 (tablette) — l'échelle de DÉPART du schéma en blocs : tout le dessin tient dans la largeur du cadre (jamais
    coupé), sans jamais agrandir au-delà de 1 ; sans mesure exploitable (cadre pas encore mesuré), 1. */
export function echelleAjustee(largeurCadre, largeurDessin, hauteurCadre = null, hauteurDessin = null) {
  const cadre = Number(largeurCadre)
  const dessin = Number(largeurDessin)
  if (!Number.isFinite(cadre) || !Number.isFinite(dessin) || cadre <= 0 || dessin <= 0) return 1
  const enLargeur = Math.min(1, Math.floor((cadre / dessin) * 1000) / 1000)
  // Cadre ET dessin mesurés en hauteur : l'échelle est la plus petite des deux (le bas du dessin n'est jamais coupé).
  const h = Number(hauteurCadre)
  const hd = Number(hauteurDessin)
  if (!Number.isFinite(h) || !Number.isFinite(hd) || h <= 0 || hd <= 0) return enLargeur
  return Math.min(enLargeur, Math.floor((h / hd) * 1000) / 1000)
}

/** Le plus petit texte du schéma en blocs fait 12 px (`.csch-t12`) : sous 9 px réels il ne se lit plus ; le plancher
    de l'échelle de DÉPART est donc 9 / 12 = 0,75. En dessous (téléphone), le dessin s'ouvre à 0,75 et se fait défiler. */
export const ECHELLE_LISIBLE_MIN = 9 / 12

/** L'échelle de départ : celle qui fait tout tenir (`echelleAjustee`), jamais sous le plancher lisible. */
export function echelleDeDepart(echelleQuiFaitTenir) {
  return Math.max(Number(echelleQuiFaitTenir) || 1, ECHELLE_LISIBLE_MIN)
}

/** Site déclaré hors réseau : `resultat.hors_reseau` est un bloc chiffré (sans `motif_absence`, que le serveur
    pose quand le site n'est pas déclaré hors réseau — alors `null` tant qu'aucune simulation n'a eu lieu). */
export function estHorsReseau(resultat) {
  const h = resultat?.hors_reseau
  return Boolean(h) && typeof h === 'object' && !h.motif_absence
}

/** La phrase du côté réseau en creux : ce qui le dimensionne (la simulation, sinon la norme choisie). */
export function phraseCoteReseau(resultat) {
  return resultat?.simule === true
    ? 'Choisissez la norme électrique dans les réglages pour dimensionner le côté réseau'
    : 'Lancez la simulation pour dimensionner le côté réseau'
}

/** La section commune à TOUS les tronçons d'un côté (`dc` | `ac`), sinon `null`. */
function sectionDuCote(troncons, cote) {
  const duCote = troncons.filter((t) => t?.cote === cote)
  if (!duCote.length || !duCote.every((t) => fini(t.section_mm2))) return null
  const sections = new Set(duCote.map((t) => t.section_mm2))
  return sections.size === 1 ? duCote[0].section_mm2 : null
}

/**
 * Le modèle du schéma en blocs, ou `null` quand rien de servi ne permet de le dessiner (aucune
 * chaîne ni onduleur) — l'écran montre alors le schéma détaillé du serveur.
 */
export function planSchemaEnBlocs(schema, resultat) {
  const troncons = Array.isArray(resultat?.troncons?.troncons) ? resultat.troncons.troncons : []
  const ac = troncons.filter((t) => t?.cote === 'ac')
  return planEnBlocs({
    blocs: Array.isArray(schema?.blocs) ? schema.blocs : [],
    libelles: schema?.edition?.libelles ?? {},
    // Terre : seulement quand le schéma SERVI en trace une (liaison en pointillé du SVG du serveur).
    terre: /stroke-dasharray/.test(String(schema?.svg ?? '')),
    chaines: chainesServies(resultat),
    wc: resultat?.electrique?.chainage?.puissance_module_wc,
    onduleur: resultat?.electrique?.onduleurs?.[0] ?? null,
    secDc: sectionDuCote(troncons, 'dc'),
    secAc: sectionDuCote(troncons, 'ac'),
    longueurAc: ac.length === 1 && fini(ac[0].longueur_m) ? ac[0].longueur_m : null,
    horsReseau: estHorsReseau(resultat),
  }, TEXTES, 'fr')
}

/* ============================================================================
   LOT 6 (fondateur, 26/11/2026) — LE MÊME DESSIN, LU SUR LE DOCUMENT `schema_electrique`.
   Le serveur sert désormais UN document structuré (contrat `ventes/schema_electrique.json`, clé
   `schema_electrique`) : chaînes (couleur, entrée), organes, onduleurs, BATTERIE, côté réseau.
   `planDepuisDocument` le traduit vers les entrées que `planSchemaEnBlocs` sait déjà dessiner
   (UNE seule géométrie, aucune copie) puis `completerPlan` (site) ajoute batterie, groupes d'onduleurs,
   champ sans découpage et étage moyenne tension. Une grandeur `null` est omise.
   ========================================================================== */

const bloc = (clef, titre, sous_titre = '') => ({ clef, titre, sous_titre: sous_titre ?? '', repere: '' })

/** Les blocs « servis » que `planSchemaEnBlocs` lit, tirés du document. */
function blocsDuDocument(doc) {
  const organes = (c) => (c?.organes ?? []).map((o) => bloc(o.clef, o.titre, o.calibre))
  const simple = (clef, b) => (b ? [bloc(clef, b.titre, b.detail)] : [])
  // Un onduleur n'est dessiné que si le document en sert au moins un (rien d'inventé).
  return [
    ...(doc.onduleurs?.length ? [bloc('onduleur', doc.onduleurs[0].designation ?? 'Onduleur')] : []),
    ...organes(doc.coffret_dc),
    ...organes(doc.coffret_ac),
    ...simple('compteur_production', doc.compteur_production),
    ...simple('tgbt', doc.tgbt),
    ...simple('reseau', doc.reseau),
  ]
}

const avecChaines = (doc) => Boolean(doc.chaines_reparties) && doc.chaines.length > 0

/** Les chaînes du document (ou, SANS découpage servi, UN champ de panneaux au nombre réel). */
function affectationDuDocument(doc) {
  if (avecChaines(doc)) {
    return doc.chaines.flatMap((c) => Array.from({ length: c.nb_panneaux ?? 0 }, () => (
      { chaine: c.numero, mppt: c.entree, couleur_chaine: c.couleur })))
  }
  return Array.from({ length: doc.panneaux?.nombre ?? 0 }, () => ({ chaine: 1, mppt: null, couleur_chaine: null }))
}

/** Le document traduit vers les deux réponses (`schema-unifilaire/`, `resultat/`) que lit `planSchemaEnBlocs`. */
function entreesDuDocument(doc, libelles) {
  const o = doc.onduleurs?.[0] ?? null
  // Libellé ÉDITÉ (`edition.libelles`, servi avec le dessin) : il l'emporte sur le titre du document.
  const blocs = blocsDuDocument(doc).map((b) => (libelles[b.clef] ? { ...b, titre: libelles[b.clef] } : b))
  return {
    // `svg` ne sert à `planSchemaEnBlocs` qu'à savoir si une terre est tracée.
    schema: { blocs, edition: { libelles }, svg: doc.terre ? '<line stroke-dasharray="1"/>' : '' },
    resultat: {
      electrique: {
        affectation: affectationDuDocument(doc),
        onduleurs: o ? [{ taille_kw: o.puissance_kw, nombre: o.nombre, n_mppt: o.nb_entrees }] : [],
        chainage: { puissance_module_wc: doc.panneaux?.module?.puissance_wc },
      },
      troncons: {
        troncons: ['dc', 'ac'].map((cote) => ({
          cote, section_mm2: doc.liaisons?.[cote]?.section_mm2, longueur_m: doc.liaisons?.[cote]?.longueur_m,
        })),
      },
      hors_reseau: doc.cote_reseau?.etat === 'hors_reseau' ? { banque: null } : null,
      simule: false,
    },
  }
}

/**
 * Le modèle du schéma en blocs lu sur le document `schema_electrique`, ou `null` quand il n'y a ni
 * panneau ni onduleur à dessiner. `plan.batterie` n'existe que si le document porte une batterie.
 */
export function planDepuisDocument(doc, libelles = {}) {
  if (!doc || typeof doc !== 'object' || !Array.isArray(doc.chaines)) return null
  const { schema, resultat } = entreesDuDocument(doc, libelles ?? {})
  const plan = planSchemaEnBlocs(schema, resultat)
  if (!plan) return null
  const b = doc.batterie
  return completerPlan(plan, {
    onduleurs: (doc.onduleurs ?? []).map((g) => ({ designation: g.designation, puissanceKw: g.puissance_kw, nombre: g.nombre })),
    avecChaines: avecChaines(doc),
    batterie: b ? { designation: b.designation, unites: b.unites, capaciteKwh: b.capacite_kwh, tensionV: b.tension_v } : null,
    etageMt: doc.etage_mt ?? [],
  }, TEXTES, 'fr')
}

/** ACAL1806 — l'atelier écrit le RÔLE de chaque organe (« protège de la foudre »), comme la maquette ; le calibre servi reste
    porté par `calibre` (survol) et par le schéma détaillé. La fiche devis, elle, garde les calibres écrits. */
export function avecRoles(plan) {
  if (!plan) return plan
  const dire = (organes) => organes.map((o) => {
    const famille = String(o.clef ?? '').split('#')[0]
    const role = famille === 'organe_dc' ? '' : TEXTES.organes[famille]?.role // organe ajouté par la société : pas de rôle dans la maquette
    return role && o.detail !== role ? { ...o, detail: role, calibre: o.detail } : o
  })
  return {
    ...plan,
    coffretDc: plan.coffretDc?.organes ? { ...plan.coffretDc, organes: dire(plan.coffretDc.organes) } : plan.coffretDc,
    blocsAc: plan.blocsAc.map((b) => (b.organes ? { ...b, organes: dire(b.organes) } : b)),
  }
}

const date = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: fuseauMaroc(iso) })
const lisible = (iso) => typeof iso === 'string' && !Number.isNaN(Date.parse(iso))

/** `[{libelle, valeur}]` : Projet (nom servi + ville servie), Date et Version (dernière version
    enregistrée, empreinte courte du document), Auteur (responsable, sinon créateur) — servis seulement. */
export function lignesCartouche(detail) {
  if (!detail) return []
  // Même nom que le bandeau du projet (`atelier/coque/projet.js::titreProjet` : « Calepinage 5 ») —
  // le détail sert « Calepinage #5 » pour un calepinage sans titre.
  const nom = (String(detail.nom ?? '').trim() || String(detail.reference ?? '').trim()).replace(/^Calepinage #(\d+)\b/, 'Calepinage $1')
  const ville = String(detail.contexte_geographique?.ville ?? detail.lead?.ville ?? detail.client?.ville ?? '').trim()
  const projet = nom && ville && !nom.includes(ville) ? `${nom} — ${ville}` : nom
  const le = lisible(detail.versions?.derniere_le) ? detail.versions.derniere_le
    : (lisible(detail.modifie_le) ? detail.modifie_le : null)
  const empreinte = typeof detail.layout_hash === 'string' && detail.layout_hash ? detail.layout_hash.slice(0, 8) : ''
  // L'empreinte du document est une référence technique : elle ne sert que faute d'heure d'enregistrement.
  const version = lisible(detail.versions?.derniere_le) ? `Enregistrée à ${heureMaroc(detail.versions.derniere_le)}` : empreinte
  const auteur = String(detail.responsable?.nom_complet ?? detail.cree_par?.nom_complet ?? '').trim()
  return [
    { libelle: 'Projet', valeur: projet },
    { libelle: 'Date', valeur: le ? date(le) : '' },
    { libelle: 'Version', valeur: version },
    { libelle: 'Auteur', valeur: auteur },
  ].filter((l) => l.valeur)
}

/** ACAL1831 — « N × Wc · NNN V par temps froid » (`Schema.dc.html` l. 137) : la tension servie par `evaluer-electrique`
    (`chaines[]`). `cle` : le numéro que porte le plan (`chaine_affichee` sur le document, `chaine` sinon). Une chaîne
    sans tension, ou dont le compte de panneaux diffère, garde son texte : rien n'est inventé ni attribué à une autre. */
export function avecTensionsFroides(plan, evaluees, cle) {
  if (!plan || !Array.isArray(evaluees)) return plan
  return {
    ...plan,
    chaines: plan.chaines.map((c) => {
      const servie = evaluees.find((l) => (l?.[cle] ?? l?.chaine) === c.chaine && l.nombre_modules === c.nombre)
      return servie?.voc_froid_v > 0
        ? { ...c, detail: [c.detail, `${volts(servie.voc_froid_v)} par temps froid`].filter(Boolean).join(' · ') }
        : c
    }),
  }
}
