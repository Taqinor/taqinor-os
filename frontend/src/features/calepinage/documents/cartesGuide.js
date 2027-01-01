/* ACAL1193 — les CINQ cartes de l'écran Documents guidé (maquette `Documents.dc.html`), choisies parmi
   les pièces SERVIES : l'inventaire `documents/` (CALX291) et l'inventaire `sorties/` (CALX19).
   Rien n'est inventé : une pièce que le serveur ne publie pas pour ce calepinage n'a pas de carte ;
   une pièce publiée mais indisponible garde sa carte, grisée, avec le motif servi. Les titres et
   descriptions sont ceux de la maquette (texte fixe, aucun chiffre). */

const CARTES = [
  { cle: 'plan_pose', vignette: 'plan_pose', source: 'sortie', code: 'plan_pose_pdf', titre: 'Plan de pose pour l’équipe',
    description: 'Place de chaque panneau, distances aux bords du toit, chaînes en couleur. PDF.',
    // ACAL1726 — le PDF ne peint les chaînes en couleur que si l'affectation publiée en donne (`planche_chaines`) ;
    // sans câblage, les modules restent en vert : la carte ne promet pas de couleurs.
    descriptionSansChaine: 'Place de chaque panneau, distances aux bords du toit. PDF.',
    // ACAL1834 — `sorties/` › `plan_pose_en_points` : le plan existe, mais ne peut pas dessiner l'emprise des panneaux.
    avisEnPoints: 'Des panneaux y sont dessinés par un simple point : leur orientation ou leurs dimensions ne sont pas enregistrées.' },
  // ACAL1723 — l'ÉTAT de la carte (prête / il manque) est celui de la pièce `plan_cablage` servie ; ce qu'elle LIVRE est
  // le schéma unifilaire dessiné (`schema-unifilaire.pdf/`, ACAL1507), plus le plan de câblage (modules teintés).
  { cle: 'schema', vignette: 'schema', source: 'document', code: 'plan_cablage', livre: 'schema_unifilaire', titre: 'Schéma électrique',
    // R52 — « avec la section de chaque câble » retiré : le PDF n'écrit une section que si le calepinage porte des
    // longueurs de câble, et `documents/` ne sert aucune clé qui le dise. Pour le promettre de nouveau, le serveur
    // devrait publier, sur la pièce `plan_cablage`, un booléen « sections présentes » (au vu de `liaisons`).
    description: 'Des panneaux au compteur, en un seul schéma. PDF.' },
  { cle: 'note_calcul', vignette: 'note_calcul', source: 'sortie', code: 'note_calcul_pdf', titre: 'Note de calcul',
    description: 'Tension par temps froid, câbles, protections : chaque chiffre avec sa règle. PDF.' },
  { cle: 'rapport_etude', vignette: 'rapport_etude', source: 'document', code: 'rapport_etude', titre: 'Rapport d’étude',
    description: 'Production mois par mois, pertes, ombres, et ce que le calcul ne prend pas en compte. PDF.' },
  { cle: 'dxf', vignette: 'dxf', source: 'sortie', code: 'dxf', titre: 'Plan au format DXF',
    description: 'Pour AutoCAD ou un autre logiciel de dessin : chaque panneau numéroté, avec son pan et sa chaîne.',
    // L93 : la carte garde la phrase de la maquette ; ceci se lit dans la colonne d'aperçu. Les numéros sont des ATTRIBUTS des panneaux du
    // fichier (`export_dxf`, calque NUMEROS) : l'image, fidèle au fichier, ne les écrit donc pas.
    precision: 'Numéro, pan et chaîne se lisent dans les attributs de chaque panneau, avec le logiciel de dessin. Au sol, les tables sont numérotées.',
    // ACAL1721 — le DXF porte N, PAN et CHAINE par module ; la chaîne n'y est écrite que si l'affectation publiée
    // (`resultat/` › `electrique.affectation`, lue par `export_dxf.affectation_pour_dxf`) en donne une au module.
    descriptionSansChaine: 'Pour AutoCAD ou un autre logiciel de dessin : chaque panneau numéroté, avec son pan.',
    // Lot 69 — dit en clair pourquoi le plan ne porte pas les chaînes (`export_dxf.dxf_porte_les_chaines` : faux sans
    // affectation publiée, ou tant que la conception est en recalcul) et ce qu'il y a à faire.
    avisSansChaine: 'Enregistrez le calepinage pour que le plan porte les chaînes.',
    // ACAL2154 — calepinage enregistré mais sans chaîne affectée : le geste utile est l'affectation, pas l'enregistrement.
    avisPlanRefuse: 'Le plan ne peut pas être produit : la raison est donnée plus bas.',
    avisSansAffectation: 'Affectez les chaînes à l’étape Électrique pour que le plan les porte.',
    avisSansChaineEnRecalcul: 'La conception se recalcule : le plan portera les chaînes une fois le calcul terminé.' },
]

/** D-ACAL-374 — où se saisit le facteur d’émission (la carte du réglage porte l’id `facteur-co2`). */
export const LIEN_REGLAGE_CO2 = { vers: '/calepinage/reglages#facteur-co2', texte: 'Renseigner le facteur d’émission' }

/** La carte ouverte dans la colonne d'aperçu à l'arrivée sur l'écran : celle de la maquette v2 (Plan de pose). */
export const CARTE_PAR_DEFAUT = 'plan_pose'

/** L'avis dont la carte ne garde que le geste ou la mention : sa phrase s'écrit dans la colonne d'aperçu. */
export const avisLuDansLApercu = (c) => Boolean(c?.avis && (c.avisLien || c.mention || c.enPoints || c.aAffecter || (c.reglage?.geste && c.reglage.onglet)))

/** Lot 69 — la mention que le serveur écrit sur les pièces tant que la conception est en recalcul
    (`services/equipements.py::MENTION_EN_RECALCUL`) ; l'écran la répète sur les cartes concernées. */
export const MENTION_EN_RECALCUL = 'Provisoire — conception en recalcul'
const CARTES_PROVISOIRES = new Set(['schema', 'dxf'])
const PEREMPTION = /périmée|Simulation à jour de la conception/i

/** ACAL1931 — le motif d'une pièce de `sorties/` quand l'inventaire entier n'a pas pu être lu : la carte
    reste à l'écran, grisée, au lieu de disparaître en silence (aucune donnée du serveur n'est inventée). */
export const MOTIF_SORTIES_ILLISIBLES = 'Liste non lue : rechargez la page.'

/** L62A ACAL1721 c2b — le DXF porte-t-il des chaînes ? Lu sur la MÊME donnée servie que l'export : `GET resultat/`
    › `electrique.affectation` (le DXF lit `resultat_calepinage(...)['electrique']['affectation']`). Vrai dès qu'un module
    y a une chaîne ; résultat absent ou illisible : faux (la carte ne promet pas ce qu'elle ne sait pas). */
export function chainesDansLeDxf(resultat) {
  // L66R-G1-02 (lot 67) — conception en recalcul : `export_dxf.affectation_pour_dxf` n'écrit aucune chaîne.
  if (resultat?.conception?.en_recalcul === true) return false
  const affectation = resultat?.electrique?.affectation
  return Array.isArray(affectation)
    && affectation.some((l) => typeof l?.module === 'string' && l.chaine != null && l.chaine !== '')
}

/** ACAL2154 — l'avis de la carte DXF sans chaîne : recalcul, sinon la cause servie (`sorties/` › `dxf_sans_chaines_cause`). */
function avisDeLaCarte(carte, enRecalcul, cause, motif) {
  if (enRecalcul || cause === 'en_recalcul') return carte.avisSansChaineEnRecalcul
  if (cause === 'planche_refusee' && carte.avisPlanRefuse) return carte.avisPlanRefuse
  // Lot 73 (E) — chaînes non calculables : la cause nommée, celle des lignes de chaîne de l'étape Électrique.
  if (cause === 'chaines_non_calculables' && motif?.cause) return `Le plan ne porte pas les chaînes : ${motif.cause}`
  return cause === 'sans_affectation' && carte.avisSansAffectation ? carte.avisSansAffectation : carte.avisSansChaine
}

/** Les cartes à montrer : `{cle, vignette, titre, description, source, code, entree, disponible, motif,
    apercu}` — `apercu` : 'html' (aperçu serveur de `documents/`), 'pdf' (la pièce PDF ouverte dans un
    onglet), 'dxf' (l'image servie du fichier) ou `null` (pas de bouton). `sortiesIllisibles` : l'inventaire
    `sorties/` a refusé de se lire — ses cartes restent, grisées avec MOTIF_SORTIES_ILLISIBLES. `chainesDansLeDxf` :
    `chainesDansLeDxf(resultat servi)` (ou la clé `dxf_porte_les_chaines` de `sorties/`, quand le serveur la sert) — la carte DXF ne promet la chaîne que si le fichier la porte. */
/** La pièce n'attend QUE le calcul (simulation jamais lancée ou périmée). */
export function attendLeCalcul(entree) {
  return Boolean(entree) && !entree.disponible && ['resultat', 'simulation'].includes(entree.manque?.[0]?.champ)
}

export function cartesGuide(documents, sorties, {
  sortiesIllisibles = false, chainesDansLeDxf: chaines = false, enRecalcul = false, causeSansChaine = null,
  motifSansChaine = null, simulationEnCours = false, schemaDessine = false, schemaUnifilaire = null, co2Omis = null, planEnPoints = false, sortiesEnLecture = false,
} = {}) {
  // UN seul signal « en recalcul » : le flag de `resultat/` OU la cause servie par `sorties/` (relue avec les cartes) ;
  // la mention « Provisoire » et l'avis du DXF ne peuvent plus diverger (ACAL2155).
  const recalcul = enRecalcul || causeSansChaine === 'en_recalcul'
  return CARTES.flatMap((carteBrute) => {
    let carte = carteBrute
    const liste = carte.source === 'document' ? documents : sorties
    if (carte.source !== 'document' && sortiesIllisibles && !Array.isArray(liste)) {
      return [{ ...carte, entree: null, disponible: false, motif: MOTIF_SORTIES_ILLISIBLES, apercu: null }]
    }
    // ACAL1726 — `sorties/` pas encore lu (`documents/` arrive environ 1 s avant) : ses cartes sont déjà là, en attente ; sans
    // elles, l'aperçu montrait le « Schéma électrique » avant le plan de pose.
    if (carte.source !== 'document' && sortiesEnLecture && !Array.isArray(liste)) {
      return [{ ...carte, entree: null, disponible: false, motif: '', apercu: null, enLecture: true }]
    }
    const entree = (liste || []).find((e) => e.code === carte.code)
    if (!entree) return []
    // ACAL1721 (L62A c2b) — sans chaîne dans l'affectation publiée, la carte ne promet pas de chaîne. La pièce
    // `plan_cablage` n'en décide plus : elle peut être indisponible alors que le DXF porte les chaînes.
    if (carte.descriptionSansChaine && !chaines) {
      carte = {
        ...carte,
        description: carte.descriptionSansChaine,
        // ACAL1726 — l'avis (« enregistrez… ») est celui du DXF ; le plan de pose se contente d'un texte juste.
        ...(carte.avisSansChaine ? { avis: avisDeLaCarte(carte, recalcul, causeSansChaine, motifSansChaine) } : {}),
      }
      // ACAL2154 — sans chaîne affectée, la carte n'est pas « Prête » en vert : elle dit le geste et y mène.
      // Lot 73 (E) — « Affecter les chaînes » sur le seul signal `sans_affectation` ; une autre cause mène à SON geste.
      if (carte.avis && carte.avis === carte.avisSansAffectation && !enRecalcul) carte = { ...carte, aAffecter: true }
      else if (carte.avisSansChaine && causeSansChaine === 'chaines_non_calculables' && !enRecalcul) {
        carte = { ...carte, reglage: { geste: motifSansChaine?.geste || '', onglet: motifSansChaine?.cible?.onglet || '' } }
      }
    }
    if (planEnPoints && carte.avisEnPoints) carte = { ...carte, enPoints: true, avis: carte.avisEnPoints }
    if (recalcul && CARTES_PROVISOIRES.has(carte.cle)) carte = { ...carte, mention: MENTION_EN_RECALCUL }
    // D-ACAL-374 — le rapport tait le CO₂ évité : la carte dit quel réglage renseigner (motif servi).
    if (carte.cle === 'rapport_etude' && co2Omis?.motif) {
      carte = { ...carte, avis: co2Omis.motif, avisLien: LIEN_REGLAGE_CO2 }
    }
    // ACAL2155 — une pièce que le serveur refuse pour « simulation périmée » (note de calcul, rapport d'étude : même règle
    // servie) dit où en est la simulation : en cours quand le serveur la dit en cours (`simulation_automatique.en_cours`, le signal de l'étape Résultats), à relancer sinon ; la conception du lead en recalcul est dite comme telle. Le plan de pose, qui ne
    // dépend que de la pose, n'est jamais touché.
    const peremption = !entree.disponible && PEREMPTION.test(`${entree.motif_indisponible || ''} ${entree.manque?.[0]?.libelle || ''}`)
    if (peremption) carte = { ...carte, simulation: simulationEnCours ? 'en_cours' : (recalcul ? 'conception_en_recalcul' : 'a_relancer') }
    let apercu = null
    if (carte.livre === 'schema_unifilaire') apercu = 'pdf'
    else if (carte.source === 'document' && entree.apercu) apercu = 'html'
    else if (entree.format === 'pdf') apercu = 'pdf'
    else if (entree.apercu) apercu = 'dxf' // ACAL1307 — l'image du fichier, servie
    // P94-06 — la carte qui livre le schéma lit la condition servie de SON export (`documents/` › `schema_unifilaire`) :
    // jamais « Prêt » au-dessus d'un clic que le serveur refuse. Sans la clé, l'état de la pièce suffit.
    if (carte.livre === 'schema_unifilaire' && entree.disponible && schemaUnifilaire?.disponible === false) {
      return [{ ...carte, entree, disponible: false, nonExportable: true, motif: schemaUnifilaire.motif_indisponible || '', apercu }]
    }
    // P93-04 — ce que la carte du schéma LIVRE ne demande aucune simulation : quand `schema-unifilaire/` (la source
    // d'Électrique > Voir) le dessine, la carte est prête, même si le plan de câblage, lui, attend encore le calcul.
    if (carte.livre === 'schema_unifilaire' && schemaDessine && attendLeCalcul(entree)) {
      return [{ ...carte, simulation: undefined, entree, disponible: true, motif: '', apercu }]
    }
    return [{ ...carte, entree, disponible: Boolean(entree.disponible), motif: entree.motif_indisponible || '', apercu }]
  })
}
