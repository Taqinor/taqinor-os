import api from './axios'
import { LECTURE_LENTE } from './calepinage/simulation'
// QJR214 — validation client-side des chemins d'overrides, DÉRIVÉE du même
// contrat que le serveur (`apps/ventes/contract_samples/devis_overrides.json`,
// recopié une seule fois dans `overrides.js` et vérifié là-bas contre le JSON
// sur disque) : jamais une seconde liste blanche écrite en dur ici.
import { cheminsRefuses } from '../features/ventes/quote/overrides'

// R46-2 / ACAL2133 — un APERÇU (POST sans écriture) dont la réponse tarde n'est pas une action qui « a peut-être
// abouti » : l'écran dit lui-même « aperçu indisponible ». Sans cette option, un aperçu en vol pendant la reprise
// des valeurs du lead (serveur occupé) expirait et affichait l'alerte d'écriture expirée après la reprise réussie.
const APERCU_SANS_ECRITURE = { silencieuxExpiration: true }

const ventesApi = {
  // XSAL3 — résolution de prix (liste client / palier de quantité), lecture
  // seule, company-scoped (backend `prix_applicable_view`, XSAL1 `ListePrix`
  // + XSAL2 `RegleListePrix` en place). Renvoie { prix, source, liste_nom } —
  // le fallback `prix_vente` standard reste calculé côté serveur, jamais
  // deviné ici.
  getPrixApplicable: ({ produit, client, quantite } = {}) =>
    api.get('/ventes/prix-applicable/', { params: { produit, client, quantite } }),

  // XSAL1-2 — administration des listes de prix (CRUD + lignes/règles).
  getListesPrix: (params) => api.get('/ventes/listes-prix/', { params }),
  getListePrix: (id) => api.get(`/ventes/listes-prix/${id}/`),
  createListePrix: (data) => api.post('/ventes/listes-prix/', data),
  patchListePrix: (id, data) => api.patch(`/ventes/listes-prix/${id}/`, data),
  deleteListePrix: (id) => api.delete(`/ventes/listes-prix/${id}/`),
  // Upsert (crée ou met à jour) le prix d'un produit dans une liste.
  setLignePrixListe: (listeId, { produit, prix_unitaire }) =>
    api.post(`/ventes/listes-prix/${listeId}/lignes/`, { produit, prix_unitaire }),
  // Ajoute une règle de prix / palier de quantité à une liste.
  addRegleListePrix: (listeId, data) =>
    api.post(`/ventes/listes-prix/${listeId}/regles/`, data),

  // WIR281/WIR282 (XSAL6) — plans de commission. Le modèle et le résolveur
  // existaient depuis XSAL6 sans aucune route ; WIR281 les a exposés.
  // Contrat partagé : `apps/ventes/contract_samples/plan_commission.json` —
  // les mocks de test en DÉRIVENT, ils ne l'inventent pas (PACT10).
  // GARDE MARGE : l'endpoint est gaté `prix_achat_voir` côté serveur et ne
  // sert NI prix d'achat NI montant de marge (seulement une étiquette de base,
  // un pourcentage de règle et un barème MAD/kWc).
  getPlansCommission: (params) =>
    api.get('/ventes/plans-commission/', { params }),
  createPlanCommission: (data) => api.post('/ventes/plans-commission/', data),
  updatePlanCommission: (id, data) =>
    api.patch(`/ventes/plans-commission/${id}/`, data),
  deletePlanCommission: (id) => api.delete(`/ventes/plans-commission/${id}/`),
  // `resoudre` renvoie {owner, source, plan} : quel plan s'applique VRAIMENT
  // à ce commercial (plan dédié → plan par défaut société → mode société).
  resoudrePlanCommission: (owner) =>
    api.get('/ventes/plans-commission/resoudre/', {
      params: owner ? { owner } : {},
    }),

  // Devis
  // VX55 — `config` optionnel (ex. { signal }) pour l'annulation
  // AbortController câblée depuis fetchDevis (createAsyncThunk {signal}).
  // T4-X4-005 — la liste sert une forme LÉGÈRE par ligne (sans étude, lignes
  // ni calepinage : `detail_partiel`) ; `{ forme: 'complete' }` la demande
  // complète (dialogue « Signé » seulement). Filtres serveur : `q`,
  // `statut_effectif`, `actifs`, `auteurs`, `lead`, `statut`, `concevable`,
  // lot 7 : `onglet`, `brouillons`, `client`, `corriges_non_relus`, `tri`.
  getDevis: (params, config) => api.get('/ventes/devis/', { params, ...config }),
  // T4-X4-005 — l'en-tête de l'écran Devis sur toute la portée du rôle
  // (contrat `apps/ventes/contract_samples/devis_synthese.json`).
  // À froid, ≈ 11 s sur 583 devis : limite propre de 60 s (la liste est déjà à l'écran).
  // Revue de la liste : un échec de la synthèse est DIT par l'en-tête (« Réessayer ») —
  // aucun toast, sinon « La connexion a expiré » paraît deux fois (page + synthèse).
  getDevisSynthese: (config) => api.get('/ventes/devis/synthese/', { suppressErrorToast: true, timeout: 60000, ...config }),
  // Lot 7 — onglets de la liste avec leur nombre, total TTC de la vue demandée et nombre de vieux brouillons
  // cachés, comptés par le serveur sur toute la société (mêmes filtres que `getDevis`). Un échec n'affiche pas
  // de toast : la liste est à l'écran, les nombres manquent simplement.
  getDevisOnglets: (params, config) => api.get('/ventes/devis/onglets/', {
    params, suppressErrorToast: true, timeout: 60000, ...config,
  }),
  // Lot 7 — range (`ranger: true`) ou remet dans la liste (`false`) des brouillons. Rien n'est supprimé.
  rangerBrouillons: (ids, ranger = true) => api.post('/ventes/devis/ranger-brouillons/', { ids, ranger }),
  getDevisById: (id) => api.get(`/ventes/devis/${id}/`),
  createDevis: (data) => api.post('/ventes/devis/', data),
  // QX21 — création ATOMIQUE (devis + lignes en un seul commit serveur) : plus
  // de brouillons orphelins/partiels si la connexion est coupée en cours de
  // sauvegarde. `data` porte le devis + une clé `lignes: [...]`.
  // AGNR40 — `idempotencyKey` (une par session de création de l'écran) part
  // en en-tête `Idempotency-Key` : un 2ᵉ envoi après une coupure rejoue le
  // premier devis côté serveur au lieu d'en créer un second.
  createDevisAtomic: (data, { idempotencyKey } = {}) => api.post('/ventes/devis/atomic/', data,
    { timeout: 120000, ...(idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : {}) }),
  // QX21 — remplacement ATOMIQUE des lignes d'un devis (édition) : les
  // anciennes lignes sont remplacées par les nouvelles en une transaction ; un
  // échec préserve les lignes existantes (jamais un devis à zéro ligne).
  // QJR544 (contrat QJR504) — `extra` optionnel `{ entete, etude_params }` :
  // l'en-tête et les choix d'écran partent dans la MÊME transaction serveur
  // que les lignes (plus de PATCH d'en-tête séparé en édition).
  replaceLignesDevis: (id, lignes, extra = {}) =>
    // ERR-AGNR61-REPLACE-LINES-20S — le serveur recalcule les études comme `atomic` : le plafond de 20 s de l'instance
    // coupait l'écran (« L'enregistrement a échoué ») alors que le serveur finissait d'enregistrer.
    api.post(`/ventes/devis/${id}/replace-lines/`, { lignes, ...extra }, { timeout: 120000 }),
  patchDevis: (id, data) => api.patch(`/ventes/devis/${id}/`, data),
  // QJR62/QJR66 — PATCH **FUSIONNANT** d'`etude_params` : seules les clés
  // ENVOYÉES bougent, les autres restent intouchées bit à bit (une valeur
  // `null` RETIRE la clé — règle Z2). C'est LE chemin d'écriture de l'étude
  // depuis l'écran : le corps du devis reconstruisait le bloc entier et
  // effaçait en silence tout ce que l'écran ne recompose pas lui-même
  // (`factures_mensuelles_reelles`, `gamme`, et les quatre blocs des
  // rafraîchisseurs serveur). Le schéma serveur
  // (`apps/ventes/domain/etude_schema.py`) est la seule porte : une clé
  // inconnue ou une clé DÉRIVÉE dont l'écran n'est pas propriétaire ressort en
  // 400 français, jamais en silence.
  patchEtudeParams: (id, cles, config) =>
    api.patch(`/ventes/devis/${id}/etude-params/`, cles, config),
  // QJR214 — client HTTP du REGISTRE de surcharges (`domain.overrides`,
  // QJR58/QJR216) : GET/PATCH `/ventes/devis/<pk>/overrides/`, DELETE `…/<chemin>/` (contrat
  // `apps/ventes/contract_samples/devis_overrides.json`). PATCH = FUSION du
  // sous-ensemble envoyé (`notes.fusion`) — jamais un remplacement intégral
  // du registre. DELETE `?chemin=<chemin>` = `regenerer` (retour à
  // l'automatique) ; la réponse porte alors le chemin régénéré avec sa
  // valeur moteur (QJR216).
  lireOverrides: (id) => api.get(`/ventes/devis/${id}/overrides/`),
  // Refus CLIENT-SIDE d'un chemin hors liste blanche, AVANT le réseau —
  // miroir du 400 serveur, jamais un round-trip pour découvrir un chemin
  // qu'`overrides.js` sait déjà refuser.
  poserOverrides: (id, patch, config) => {
    const refuses = cheminsRefuses(patch)
    if (refuses.length) {
      return Promise.reject(new TypeError('ventesApi.poserOverrides : chemin(s) '
        + `hors liste blanche du contrat QJR1 — ${refuses.join(', ')}.`))
    }
    return api.patch(`/ventes/devis/${id}/overrides/`, patch, config)
  },
  regenererOverride: (id, chemin, config) =>
    api.delete(`/ventes/devis/${id}/overrides/${encodeURIComponent(chemin)}/`, config),
  deleteDevis: (id) => api.delete(`/ventes/devis/${id}/`),
  // VNT45 (D-VNT-3) — « Facturer la vente » : aperçu (plan, prochaine tranche,
  // acompte proposé, état de la vente) puis création de la facture d'une nature
  // donnée. Contrat : apps/ventes/contract_samples/devis_facturer.json.
  apercuFacturerVente: (devisId) => api.get(`/ventes/devis/${devisId}/facturer/`),
  facturerVente: (devisId, body) => api.post(`/ventes/devis/${devisId}/facturer/`, body),
  // ADOC131 (D-ADOC-4) — « Révoquer le lien client » : coupe immédiatement le
  // lien public (proposition ET suivi, même jeton). → { revoques, revoque_le }.
  revoquerLienPublic: (devisId) =>
    api.post(`/ventes/devis/${devisId}/revoquer-lien-public/`),
  genererPdfDevis: (id, options = {}) => api.post(`/ventes/devis/${id}/generer-pdf/`, options),
  // WIR217 — état du rendu PDF : `pret` | `en_cours` | `echec` (+ `erreur`).
  // Le sondage lisait `fichier_pdf` SEUL : un échec définitif de la tâche
  // Celery (retries épuisés) était invisible et la boucle tournait sans fin.
  // Contrat : apps/ventes/contract_samples/devis_etat_pdf.json.
  // R1-02/R1-03 — `demande` (rendu par generer-pdf) : l'état et le fichier de
  // CETTE demande, jamais ceux d'un autre format demandé avant ou après.
  // R44-7 — le sondage gère seul ses échecs (toast au 5e) : jamais « Erreur serveur » de l'intercepteur sur un 502 passager.
  etatPdfDevis: (id, demande) => api.get(`/ventes/devis/${id}/etat-pdf/`, { params: demande ? { demande } : {}, timeout: 15000, suppressErrorToast: true }),
  telechargerPdfDevis: (id, demande) => api.get(`/ventes/devis/${id}/telecharger-pdf/`, {
    responseType: 'blob', params: demande ? { demande } : {},
  }),
  // Proposition client (chemin canonique /proposal) — rendue à la volée selon
  // le format (pdf_mode/onepage/full, include_etude…), récupérée en blob pour
  // l'aperçu inline (iframe) ET le téléchargement, sans quitter la fiche lead.
  // APXTMO (19/08/2026) — le rendu premium prend ~26 s À FROID en prod
  // (mesuré ; <1 s une fois le cache moteur chaud) : le timeout global 20 s
  // (VX55) avortait chaque premier aperçu (nginx 499 → « Aperçu
  // indisponible »). Budget dédié 90 s pour CE flux d'octets uniquement ;
  // `config` laisse passer un AbortSignal pour annuler un rendu devenu inutile.
  getProposalPdf: (id, params = {}, config = {}) =>
    api.get(`/ventes/devis/${id}/proposal/`, {
      params, responseType: 'blob', timeout: 90000, ...config,
    }),
  convertirDevisEnBC: (id) => api.post(`/ventes/devis/${id}/convertir-bc/`),
  // B2/WR2 — (re)mint le lien public de proposition sans passer par l'envoi
  // email/WhatsApp (ex. pour le copier manuellement). L-NIV-UI — `opts` porte
  // en plus `{ niveau, otp_lecture }` (contrat L-NIV) : changer le niveau
  // re-poste sur la MÊME route sans faire tourner le token (lien inchangé).
  // `opts` reste optionnel pour les appelants existants (body vide = défauts
  // serveur : niveau 'standard').
  shareLinkDevis: (id, opts) => api.post(`/ventes/devis/${id}/share-link/`, opts),
  // Révision : crée une nouvelle version (v2, v3…) d'un devis.
  // R5A-N1 — la révision recompose les lignes de la V2 : plus de 20 s sous charge ; avec le délai par défaut le navigateur
  // coupait la requête (« La révision a échoué ») alors que le serveur créait la version. Même borne que replace-lines.
  // ACAL1439 — `suppressErrorToast` : son seul appelant (`reviserEtOuvrir`) dit chaque refus lui-même, sans second toast.
  // Lot 93 (P5) — `idempotencyKey` : la même demande renvoyée rend la réponse déjà faite, avec ce qui a changé.
  reviserDevis: (id, corps, { idempotencyKey } = {}) => api.post(`/ventes/devis/${id}/reviser/`, corps, { timeout: 120000,
    suppressErrorToast: true, ...(idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : {}) }),
  // PV20 — TOUT ce que l'écran de conception 3D doit savoir d'un devis, en UN
  // SEUL appel : identité + statut, géométrie déjà enregistrée (roof_layout /
  // pin / contour), cible vendue (panneaux, kWc, scénario), disponibilité de la
  // carte, et `modifiable` + `raison_lecture_seule` — le motif de la lecture
  // seule vient TOUJOURS du serveur, jamais rédigé côté écran. Forme figée par
  // le contrat partagé `apps/ventes/contract_samples/devis_design_context.json`.
  getDevisDesignContext: (id) => api.get(`/ventes/devis/${id}/design-context/`),
  // PV21 — resynchronise les LIGNES du devis sur un nouveau calepinage. Mise à
  // jour CHIRURGICALE d'un brouillon (quantité de panneaux + présence batterie,
  // rien d'autre : prix négociés, remises, notes et groupes restent intacts) ;
  // le STATUT n'est jamais écrit. Corps : `{layout}`. Renvoyer le MÊME layout
  // ne fait aucune écriture (`inchange: true`). 409 `revision_possible: true` =
  // le client a déjà cette version sous les yeux, le bon geste est « Réviser » ;
  // 409 `revision_possible: false` = document clos (lecture seule).
  syncDevisLayout: (id, body) => api.post(`/ventes/devis/${id}/sync-layout/`, body),
  // PV22 — Copilote : crée un devis RÉSIDENTIEL automatiquement dimensionné
  // depuis la fiche lead (jamais un brouillon vide). Corps `{lead}` (ou
  // `{client}`). 422 + `detail` FR quand les données de dimensionnement
  // manquent ou que le marché n'est pas résidentiel : le message vient du
  // serveur et oriente vers le générateur complet.
  // ADEV80 — 4 études à calculer : budget de 120 s comme accepterDevis (le
  // timeout global de 20 s avortait → nginx 499 → re-clic → 2e brouillon) ;
  // le serveur est idempotent (rejeu < 120 s, verrou par lead).
  // AGQ22 / AGQ23 — options ADDITIVES (sans option : appel inchangé, C&I
  // compris) : `suppressErrorToast` quand l'écran affiche lui-même le refus
  // (un seul message, jamais le toast global en double) ; `idempotencyKey`
  // (une par ouverture du panneau lead) part en en-tête `Idempotency-Key`,
  // même contrat que `createDevisAtomic` : un 2ᵉ envoi rejoue le 1ᵉʳ devis.
  creerDevisAuto: (data, { suppressErrorToast, idempotencyKey } = {}) => api.post('/ventes/devis/auto/', data, {
    timeout: 120000,
    ...(suppressErrorToast ? { suppressErrorToast: true } : {}),
    ...(idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : {}),
  }),
  // U3COMPOSE (26/08/2026) — DRY-RUN de la composition résidentielle : compose
  // le kit et rend les lignes SANS RIEN CRÉER (aucun devis, aucun statut,
  // règle #4). Même catalogue, même fonction pure, mêmes règles de gamme que
  // creerDevisAuto/ci-dessus — la source de vérité unique que l'écran
  // générateur utilise pour PRÉREMPLIR ses lignes éditables au lieu de
  // recomposer le kit en JavaScript de son côté (solar.js::autoFillLines).
  // Corps : `{kwc | nb_panneaux, panel_watt?, scenario?, structure_type?,
  // taux_tva?, mppt_paires?, dimensionnement_avec?}`. Forme de la réponse :
  // `apps/ventes/contract_samples/devis_composition.json`.
  composerDevis: (data) => api.post('/ventes/devis/composition/', data),
  // QJ14 — Envoyer par email : PDF premium + lien tokenisé → client, consigne EmailLog, marque envoyé.
  envoyerEmailDevis: (id, payload = {}) => api.post(`/ventes/devis/${id}/envoyer-email/`, payload),
  // QG8 — « Envoyer » = flux WhatsApp : lien wa.me + lien tokenisé, marque envoyé.
  whatsappDevis: (id, payload = {}) => api.post(`/ventes/devis/${id}/whatsapp/`, payload),
  // QJR659 — le PDF a été partagé par la feuille native (share résolu) : vaut
  // envoi (garde de remise T17 + mark_devis_sent côté serveur, aucun lien minté).
  partagePdfDevis: (id) => api.post(`/ventes/devis/${id}/pdf-partage/`, {}),
  // ADVS14 — le PDF à partager : porte le lien et le QR de signature (GET sans effet de statut).
  pdfAPartagerDevis: (id) => api.get(`/ventes/devis/${id}/pdf-partage/`, { responseType: 'blob' }),
  // QX22 — aperçu LECTURE SEULE du message WhatsApp (aucune mutation de statut) :
  // peuple la modale d'aperçu ; seul le clic-through sur wa.me (whatsappDevis
  // ci-dessus) marque réellement le devis « Envoyé ».
  // T4-X4-009 — le seul appelant (`handleEnvoyer`) dit lui-même chaque refus ; le toast générique de l'intercepteur
  // (« Numéro de téléphone invalide. ») s'empilait sinon sur son message juste.
  whatsappPreviewDevis: (id, payload = {}) => api.post(`/ventes/devis/${id}/whatsapp-preview/`, payload, { suppressErrorToast: true }),
  // Envoi À BLANC du devis d'une fiche d'exemple : le serveur ne fait partir aucun message.
  envoyerExempleDevis: (id) => api.post(`/ventes/devis/${id}/envoyer-exemple/`, {}),
  // QJ28 — « Contacter mon supérieur » : notifie le supérieur du vendeur sur ce devis.
  contacterSuperieur: (id, payload = {}) => api.post(`/ventes/devis/${id}/contacter-superieur/`, payload),
  // VX215 — boucle de retour « pris en charge » : l'émetteur voit si sa
  // demande d'avis a été VUE par le(s) supérieur(s) notifié(s) ci-dessus.
  superiorContactStatus: (id) => api.get(`/ventes/devis/${id}/superior-contact-status/`),
  // QJ15 — Variantes : créer 2–3 copies dimensionnées pour comparaison côte-à-côte.
  // L92K-4 — trois devis composés d'un coup : 37 à 98 s mesurés. L'écran attend autant que le serveur (gunicorn
  // `--timeout 120`) ; à 20 s il abandonnait, l'utilisateur recliquait et obtenait deux jeux de variantes.
  dupliquerVariante: (id, payload = {}) =>
    api.post(`/ventes/devis/${id}/dupliquer-variante/`, payload, { timeout: 120000 }),
  // QJ15 — Lister les variantes liées à ce devis (même version_parent).
  getVariantes: (id) => api.get(`/ventes/devis/${id}/variantes/`),
  // GAMMES — crée la SŒUR « gamme » de ce devis (même mécanique de variantes :
  // devis frère complet, composition et prix propres). Corps : `nom`,
  // `nom_source`, `recommandee`. Le libellé est une DONNÉE, jamais une marque
  // codée en dur.
  dupliquerVarianteGamme: (id, payload = {}) =>
    api.post(`/ventes/devis/${id}/dupliquer-variante-gamme/`, payload),
  // PV41/PV43 — étude ÉLECTRIQUE agrégée du devis, en UN SEUL appel. GET la lit
  // (et la calcule si absente) ; POST la RECALCULE avec des surcharges
  // (`dc_m`/`ac_m`/`phases`/`regime`…). Les deux rendent EXACTEMENT la forme du
  // contrat partagé `apps/ventes/contract_samples/conception_electrique.json` —
  // jamais de prix/marge (règle du dépôt).
  getConceptionElectrique: (id) => api.get(`/ventes/devis/${id}/conception-electrique/`),
  recalculerConceptionElectrique: (id, overrides = {}) =>
    api.post(`/ventes/devis/${id}/conception-electrique/`, overrides),
  // QJR667 (PV47) — reporte le bordereau électrique en lignes du devis, sur
  // clic. Corps vide ; réponse : contrat partagé
  // `apps/ventes/contract_samples/devis_boq_electrique.json`.
  ajouterBoqElectrique: (id) => api.post(`/ventes/devis/${id}/ajouter-boq-electrique/`, {}),
  // QJR667 (NTCPQ18) — lots multi-sites d'un devis : GET les sous-totaux par
  // lot + total consolidé ; POST crée un lot `{nom_lot, adresse_site?,
  // ordre?, lignes?}` et rend la même forme. Contrat partagé
  // `apps/ventes/contract_samples/devis_lots.json`.
  getLotsDevis: (id) => api.get(`/ventes/devis/${id}/lots/`),
  creerLotDevis: (id, payload) => api.post(`/ventes/devis/${id}/lots/`, payload),
  // PV40/PV43 — planche « schéma unifilaire » déduite du devis : `?format=json`
  // renvoie `{params, svg}` (aperçu inline), `?format=pdf` la même planche en
  // PDF (blob, jamais un document client — rule #4).
  getSchemaUnifilaireDevis: (id) =>
    api.get(`/ventes/devis/${id}/schema-unifilaire/`, { params: { format: 'json' } }),
  getSchemaUnifilairePdf: (id) =>
    api.get(`/ventes/devis/${id}/schema-unifilaire/`, {
      params: { format: 'pdf' }, responseType: 'blob',
    }),
  // Fondateur 03/12/2026 — le schéma électrique que la PAGE du devis montre
  // au client (mêmes options, même niveau de détail que son lien), en PDF à
  // lui envoyer. Aucun montant ; ce n'est pas un PDF de devis (règle #4).
  // 404 + `detail` quand la page n'en montre aucun.
  getSchemaElectriqueClientPdf: (id) =>
    api.get(`/ventes/devis/${id}/schema-unifilaire/`, {
      params: { format: 'pdf', destinataire: 'client' }, responseType: 'blob',
    }),
  // PV74/PV76 — étude BANCABLE : lance le calcul (PVGIS par pan) en tâche de
  // fond → 202 + jeton, puis sonder `simulation-status` jusqu'à
  // `{status:'ready', simulation}`. La charge lue reste TOUJOURS
  // `Devis.etude_params.simulation` (jamais recopiée depuis le cache du job).
  simulerEtudeDevis: (id, payload = {}) => api.post(`/ventes/devis/${id}/simuler/`, payload),
  getSimulationStatus: (id, token) =>
    api.get(`/ventes/devis/${id}/simulation-status/${token}/`),
  // QG9/QG10 — lit (GET) ou règle (PUT, Directeur/Commercial responsable) le
  // pourcentage par défaut des variantes de devis.
  getVarianteConfig: () => api.get('/ventes/devis/variante-config/'),
  setVarianteConfig: (variante_pct) => api.put('/ventes/devis/variante-config/', { variante_pct }),
  // PVMRQ (fondateur 18/08/2026) — réglages « offre à deux gammes » de la
  // société (`ventes.ParametresGammes`, singleton get-or-create, comme
  // `variante-config` ci-dessus) : bascule une/deux gammes, libellés
  // renommables, marques préférées par gamme ET par rôle de composition
  // automatique (`marques`, contrat `contract_samples/parametres_gammes.json`).
  // Endpoint SANS id dans l'URL (`get_object` résout le singleton côté serveur,
  // même patron que compta `ParametresTresorerieView`) — le PATCH ne prend
  // donc jamais d'id, contrairement à `updateAchatsParametres`.
  getParametresGammes: () => api.get('/ventes/parametres-gammes/'),
  updateParametresGammes: (data) => api.patch('/ventes/parametres-gammes/', data),
  // Approbation admin de la remise (T17) — débloque l'envoi.
  approuverRemise: (id) => api.post(`/ventes/devis/${id}/approuver-remise/`),
  // N25 — acceptation explicite (date + nom), déclencheur de chantier + chatter.
  // L'acceptation crée chantier, contrat, PDF scellé… et dépasse souvent les
  // 20 s du timeout global (08/10/2026 : 499 nginx, fête jamais lancée alors
  // que le devis ÉTAIT accepté). On lui laisse 2 min ; les appelants gèrent
  // eux-mêmes l'erreur (pas de second toast global).
  accepterDevis: (id, payload = {}) => api.post(`/ventes/devis/${id}/accepter/`, payload,
    { timeout: 120000, suppressErrorToast: true }),
  // WR1 — FG44 : refus explicite (motif/date/chatter), fait avancer le funnel
  // (devis_refused) — chemin canonique, à la place d'un PATCH statut direct.
  refuserDevis: (id, payload = {}, config = undefined) => api.post(`/ventes/devis/${id}/refuser/`, payload, config),
  // ── WIR104 — Cluster réglementaire / mise en service (FG245, FG268-287) ──
  // Décision consignée en tête de `apps/ventes/models_regulatory.py` : ces
  // données RESTENT dans `ventes` (dossier réglementaire de l'affaire), face à
  // `installations` (exécution physique). Elles étaient toutes complètes côté
  // serveur et sans aucun consommateur : cette lecture générique alimente
  // l'écran `/ventes/dossiers-reglementaires`. `resource` vient TOUJOURS d'une
  // liste blanche côté écran, jamais d'une saisie utilisateur.
  getReglementaire: (resource, params) =>
    api.get(`/ventes/${resource}/`, { params }),
  getCalendrierReglementaire: (params) =>
    api.get('/ventes/calendrier-reglementaire/', { params }),
  // CIQ638 — écriture des champs saisis d'un dossier (étude, capacité,
  // convention, exploitation). Même liste blanche de ressources que ci-dessus.
  patchReglementaire: (resource, id, data) =>
    api.patch(`/ventes/${resource}/${id}/`, data),

  // ── WIR103 — Palier avancé facturation : note de débit + proforma ──
  // Les deux étaient complets et testés côté serveur mais n'avaient AUCUN
  // wrapper client (zéro UI). Le reste du palier (pénalités, encaissement
  // groupé, promesses, mandats, remises d'encaissement) reste en attente.
  // ZFAC4 — note de débit : créée DEPUIS une facture émise, puis lisible et
  // téléchargeable en PDF. Sans `lignes`, le serveur recopie la facture.
  creerNoteDebit: (factureId, data) =>
    api.post(`/ventes/factures/${factureId}/creer-note-debit/`, data || {}),
  // AFAC33 — annulation d'une ND émise (par avoir de ND, admin, idempotente).
  annulerNoteDebit: (id) => api.post(`/ventes/notes-debit/${id}/annuler/`),
  getNotesDebit: (params) => api.get('/ventes/notes-debit/', { params }),
  telechargerNoteDebitPdf: (id) =>
    api.get(`/ventes/notes-debit/${id}/telecharger-pdf/`,
      { responseType: 'blob' }),
  // XFAC10 — proforma d'un devis : document sans impact comptable (jamais une
  // facture). Le POST renvoie directement le PDF.
  getProformaPdf: (devisId) =>
    api.post(`/ventes/devis/${devisId}/proforma-pdf/`, {},
      { responseType: 'blob' }),

  // WIR99/DC12 — pré-remplissage du générateur pour un devis SANS lead, depuis
  // le `crm.SiteProfile` du client (profil énergie/toiture/pompage réutilisable).
  getPrefillSite: (clientId) =>
    api.get('/ventes/devis/prefill-site/', { params: { client: clientId } }),
  // CJ2a/CJ2b — aperçu du moteur horaire résidentiel (intégration PVGIS réelle
  // × consommation réelle, mois par mois) + dimensionnement (`dimensionner:
  // true`), SANS AUCUNE écriture. LA source unique des chiffres d'économie
  // résidentiels : l'écran générateur l'appelle au lieu de recalculer de son
  // côté (fin du miroir JS/Python pour ces chiffres-là). Forme exacte de la
  // réponse : `apps/ventes/contract_samples/etude_horaire.json`. `config` (ex.
  // `{signal}`) transmis pour l'annulation en vol — même patron que
  // getProposalPdf/getDevis ci-dessus : l'instance axios partagée ne relaie
  // pas un AbortSignal toute seule.
  postEtudeHorairePreview: (body, config = {}) =>
    api.post('/ventes/etude-horaire/preview/', body, config),
  // CIQ124 — aperçu serveur C&I (CIQ118) : LA source des chiffres commercial /
  // industriel, aucune écriture. Forme : `contract_samples/etude_ci_preview.json`.
  // CAD177 (nocturne 41188540195) — sur un cache froid, la série PVGIS 8 760 h
  // (`seriescalc`, délai serveur 30 s) se télécharge DANS l'aperçu : le délai
  // global de 20 s (VX55) coupait une réponse arrivée à 21,5 s (écran resté vide).
  // Budget dédié de 60 s (patron APXTMO / ADEV80) ; `config` (signal d'annulation)
  // passe après. Le verrou PVGIS côté serveur évite le double téléchargement.
  etudeCiPreview: (body, config = {}) =>
    api.post('/ventes/etude-ci/preview/', body, { ...APERCU_SANS_ECRITURE, timeout: 60000, ...config }),
  // 17/11/2026 — choisir le nombre de batteries au départ : le serveur réécrit
  // les LIGNES de l'option batterie d'un brouillon (panneaux redimensionnés,
  // onduleur conservé). 409 {detail} non brouillon ; 400 {nb_batteries:[…]} ;
  // 404 devis invisible. Corps {devis, nb_batteries}.
  recomposerBatteriesCi: (devis, nbBatteries) =>
    api.post('/ventes/etude-ci/recomposer-batteries/', { devis, nb_batteries: nbBatteries }),
  // CIQ223 — aperçu de l'économie C&I (CIQ205-CIQ210), aucune écriture.
  // Corps {sortie_etude_ci, saisies, lignes} ; forme : `contract_samples/economie_ci.json`.
  economieCiPreview: (body, config = {}) =>
    api.post('/ventes/economie-ci/preview/', body, { ...APERCU_SANS_ECRITURE, ...config }),
  // AGR213 — aperçu de l'économie DÉCLARÉE de pompage (AGR206), aucune
  // écriture. Forme : `contract_samples/economie_pompage.json`.
  economiePompagePreview: (body, config = {}) =>
    api.post('/ventes/economie-pompage/preview/', body, { ...APERCU_SANS_ECRITURE, ...config }),
  // ANALYT1 (audit item 64) — « Lecture par le client » : visites distinctes
  // par section de la proposition web + alerte de friction (relecture
  // répétée). Réservé responsable/admin côté serveur (IsResponsableOrAdmin) —
  // le front ne l'appelle QUE si le rôle courant le permet (voir DevisList).
  getLectureClientDevis: (id) => api.get(`/ventes/devis/${id}/lecture-client/`),
  historiqueDevis: (id) => api.get(`/ventes/devis/${id}/historique/`),
  // QJR553 (contrat QJR513) — historique de CONFIGURATION (instantanés) ;
  // `params` optionnel `{ a, b }` → le diff entre deux instantanés.
  // QJR589 (contrat QJR505) — résoudre la dérive lead → devis : « reprendre
  // les valeurs du lead » ou « garder celles du devis ». Corps vide, ou `{ total_confirme }` (`totalAConfirmer.js`).
  // R45-5 / ACAL1228 — la reprise recalcule le devis (lignes, totaux) : lente par nature, comme replace-lines ;
  // le timeout global de 20 s l'avortait (toast « la réponse n'est pas arrivée », bandeau maintenu).
  reappliquerLeadDevis: (id, corps = {}) =>
    api.post(`/ventes/devis/${id}/reappliquer-lead/`, corps, { timeout: 120000 }),
  acquitterDeriveDevis: (id) => api.post(`/ventes/devis/${id}/acquitter-derive/`, {}),
  getHistoriqueConfigurationDevis: (id, params) =>
    api.get(`/ventes/devis/${id}/historique-configuration/`, params ? { params } : undefined),
  noterDevis: (id, body, config = undefined) => api.post(`/ventes/devis/${id}/noter/`, { body }, config),
  // TAILLES (fondateur 26/08/2026) — écran vendeur des trois tailles
  // Éco/Recommandé/Max (DevisOffresTailles.jsx). Contrat :
  // apps/ventes/contract_samples/offres_tailles.json. `patchOffreTailleConfig`
  // n'écrit QUE la CONFIGURATION (nb_panneaux/batterie_nb_modules/equipements) —
  // tout nombre dérivé est refusé en 400 par le serveur, jamais ignoré.
  getOffresTaillesDevis: (id) => api.get(`/ventes/devis/${id}/offres-tailles/`),
  patchOffreTailleConfig: (id, cle, config) =>
    api.patch(`/ventes/devis/${id}/offres-tailles/config/`, { cle, config }),
  regenererOffreTaille: (id, cle) =>
    api.post(`/ventes/devis/${id}/offres-tailles/regenerer/`, { cle }),
  // `appliquerOffreTailleAuDevis` est l'INVERSE de `patchOffreTailleConfig` :
  // il RECOMPOSE le devis officiel (lignes, totaux, études, donc PDF et page
  // client) sur la configuration ajustée de « Recommandé ». Réservé à cette
  // taille — Éco et Max restent des explorations montrées au client.
  appliquerOffreTailleAuDevis: (id, cle, corps = {}) =>
    api.post(`/ventes/devis/${id}/offres-tailles/appliquer/`, { cle, ...corps }),
  // Export comptable : journal des ventes + résumé TVA (.xlsx) sur une période.
  journalVentes: (params) =>
    api.get('/ventes/journal-ventes/', { params, responseType: 'blob' }),
  // FE-SCA41 — statut d'un export xlsx volumineux parti en tâche de fond
  // (réponse 202 initiale de journalVentes / export-comptable) : poller
  // jusqu'à {status:'ready', download_url, filename} ou {status:'error'}.
  exportStatus: (jobId) => api.get(`/ventes/export/status/${jobId}/`),
  // Ventes L5 — la page « À faire », ses trois groupes en un appel (contrat : ventes_a_faire.json).
  // `groupe` : « Voir la liste » de ce groupe, toutes ses lignes.
  getAFaire: (groupe) => api.get('/ventes/a-faire/', {
    params: groupe ? { groupe } : undefined, suppressErrorToast: true,
  }),

  // Lignes de devis
  createLigneDevis: (data) => api.post('/ventes/devis-lignes/', data),

  // Bons de commande
  getBonsCommande: (params) => api.get('/ventes/bons-commande/', { params }),
  createBonCommande: (data) => api.post('/ventes/bons-commande/', data),
  updateBonCommande: (id, data) => api.put(`/ventes/bons-commande/${id}/`, data),
  patchBonCommande: (id, data) => api.patch(`/ventes/bons-commande/${id}/`, data),
  confirmerBC: (id) => api.post(`/ventes/bons-commande/${id}/confirmer/`),
  // AUD119 (FG51) — LA PREUVE DE LIVRAISON PART ENFIN. Le backend lisait
  // `signataire`, `note_pv` et le fichier `pv` depuis `marquer-livre` depuis le
  // debut, mais AUCUN ecran ne les envoyait : `pv_livraison` restait toujours
  // vide, `has_proof_of_delivery` toujours faux, et l'avertissement « vous
  // facturez sans BL signe » etait permanent et donc ignore de tous. `payload`
  // est optionnel : sans lui, le POST est exactement celui d'hier.
  marquerLivreBC: (id, payload) => {
    if (!payload) return api.post(`/ventes/bons-commande/${id}/marquer-livre/`)
    const form = new FormData()
    if (payload.signataire) form.append('signataire', payload.signataire)
    if (payload.note_pv) form.append('note_pv', payload.note_pv)
    if (payload.pv) form.append('pv', payload.pv)
    return api.post(`/ventes/bons-commande/${id}/marquer-livre/`, form)
  },
  // XSAL12 — livraison partielle : { lignes: [{ligne_devis, quantite}], date_livraison?, note? }.
  livrerPartielBC: (id, data) => api.post(`/ventes/bons-commande/${id}/livrer-partiel/`, data),
  annulerBC: (id) => api.post(`/ventes/bons-commande/${id}/annuler/`),
  // Passe-outre du directeur (03/12/2026) — DELETE ouvert au Directeur seul
  // (405 pour tout autre compte) ; refus marqué → dialogue « Passer outre ».
  deleteBonCommande: (id) => api.delete(`/ventes/bons-commande/${id}/`),
  creerFactureBC: (id) => api.post(`/ventes/bons-commande/${id}/creer-facture/`),
  // ZSAL8 — PDF imprimable du bon de commande (blob, aperçu/téléchargement inline).
  getBonCommandePdf: (id) => api.get(`/ventes/bons-commande/${id}/pdf/`, { responseType: 'blob' }),

  // Factures
  // VX163 — `config` (ex. `{signal}`) transmis pour l'annulation en vol.
  getFactures: (params, config) => api.get('/ventes/factures/', { params, ...config }),
  // AUD157 (FAC-13) — KPI monétaires AGRÉGÉS PAR LE SERVEUR. « Encaissé ce
  // mois » était sommé ici même, dans l'écran, sur `p.montant` sans filtrer
  // `p.statut` : des chèques revenus impayés étaient comptés comme encaissés.
  // Un seul propriétaire désormais (`selectors.kpis_factures`). Contrat PACT10 :
  // backend/django_core/apps/ventes/contract_samples/factures_kpis.json
  getFacturesKpis: (config) => api.get('/ventes/factures/kpis/', { ...config }),
  getFacture: (id) => api.get(`/ventes/factures/${id}/`),
  createFacture: (data) => api.post('/ventes/factures/', data),
  updateFacture: (id, data) => api.put(`/ventes/factures/${id}/`, data),
  // CIQ226 — libère la retenue de garantie (CIQ214) à la date SAISIE de la
  // réception définitive ; rend la facture (montant_exigible à jour).
  libererRetenueFacture: (id, date) => api.post(`/ventes/factures/${id}/liberer-retenue/`, { date }),
  patchFacture: (id, data) => api.patch(`/ventes/factures/${id}/`, data),
  genererPdfFacture: (id) => api.post(`/ventes/factures/${id}/generer-pdf/`),
  telechargerPdfFacture: (id) => api.get(`/ventes/factures/${id}/telecharger-pdf/`, { responseType: 'blob' }),
  envoyerEmailFacture: (id, email) => api.post(`/ventes/factures/${id}/envoyer-email/`, email ? { to_email: email } : {}),  // AMSG34 — la clé que le serveur lit
  // Envoyer par WhatsApp : lien wa.me prêt à envoyer (modele 'facture'/'relance').
  whatsappFacture: (id, payload = {}, config = undefined) => api.post(`/ventes/factures/${id}/whatsapp/`, payload, config),
  // N38 — export structuré UBL 2.1 (aperçu BROUILLON, jamais transmis) en XML.
  telechargerUbl: (id) => api.get(`/ventes/factures/${id}/ubl/`, { responseType: 'blob' }),
  // N31 — audit admin de la numérotation séquentielle (trous/doublons).
  auditNumerotation: () => api.get('/ventes/numerotation-audit/'),
  // R5A-N7 — `config` : le thunk de la liste passe `suppressErrorToast` (il toaste lui-même le refus ; sans cela le même
  // message s'affichait deux fois : intercepteur + doAction).
  // Sans `config`, l'appel HTTP est exactement celui d'avant (`api.post(url)`, aucun argument `undefined` en plus).
  emettreFacture: (id, config) => {
    const url = `/ventes/factures/${id}/emettre/`
    return config ? api.post(url, undefined, config) : api.post(url)
  },
  // AUD124 — motif OBLIGATOIRE : marquer une facture payée sans encaissement
  // la sort de la balance âgée et des relances ; le serveur refuse (400) sans
  // justification, et trace l'auteur + le motif dans le chatter.
  marquerPayeeFacture: (id, motif) => api.post(
    `/ventes/factures/${id}/marquer-payee/`, { motif }),
  // AFAC13 — corps optionnel `{acompte: {action, facture_cible?}}` (contrat
  // facture_annulation.json) : où va l'argent rattaché à la facture annulée.
  annulerFacture: (id, body) => api.post(`/ventes/factures/${id}/annuler/`, body),
  // VNT46 (D-VNT-1) — suppression d'un brouillon `BROUILLON-<id>` SEUL (le serveur
  // répond 409 `reference_legale` pour tout autre numéro : on annule, on ne supprime pas).
  supprimerFacture: (id) => api.delete(`/ventes/factures/${id}/`),
  // VNT43/VNT46 — quittance PDF d'UN paiement (fichier Quittance_<numero_recu>.pdf).
  recuPdfPaiement: (id) => api.get(`/ventes/paiements/${id}/recu-pdf/`, { responseType: 'blob' }),
  // Paiements : enregistrement manuel + liste par facture.
  enregistrerPaiement: (id, data) => api.post(`/ventes/factures/${id}/enregistrer-paiement/`, data),
  // ZFAC11 — reste à payer arrondi au pas de caisse société pour un règlement
  // espèces (applicable=false + montant_du inchangé si arrondi désactivé).
  arrondiCaisseFacture: (id, mode = 'especes') =>
    api.get(`/ventes/factures/${id}/arrondi-caisse/`, { params: { mode } }),
  // FG53/WR2 — lien « Payer en ligne » (fournisseur NoOp par défaut, gated).
  lienPaiementFacture: (id, payload = {}) => api.post(`/ventes/factures/${id}/lien-paiement/`, payload),
  // N105/WR2 — export + contrôle de conformité DGI (404 tant que le flag
  // société `dgi_export_actif` est OFF — comportement invisible par défaut).
  dgiExportFacture: (id) => api.get(`/ventes/factures/${id}/dgi-export/`, { responseType: 'blob' }),
  dgiConformiteFacture: (id) => api.get(`/ventes/factures/${id}/dgi-conformite/`),
  // FG43/WR2 — actions en masse (émettre/relancer/email/pdf) sur une sélection.
  bulkFactures: (action, ids) => api.post('/ventes/factures/bulk/', { action, ids }),

  // ── WIR183 — six actions Facture COMPLÈTES côté serveur, sans aucune UI ──
  // Elles existaient toutes dans `apps/ventes/views/facture.py` (ZFAC1,
  // XFAC13, XPOS7, XFAC6, XFAC11, ZFAC6) et n'étaient appelables par personne.
  // Toutes réservées au palier responsable/admin (`IsResponsableOrAdmin`
  // côté serveur) ; les messages d'erreur serveur sont affichés TELS QUELS.

  // ZFAC1 — repasse une facture ÉMISE en brouillon (aucun paiement ni avoir,
  // période comptable ouverte). La référence est CONSERVÉE.
  remettreBrouillonFacture: (id) =>
    api.post(`/ventes/factures/${id}/remettre-brouillon/`),
  // XFAC13 — abandon manuel du résiduel (write-off). `motif` OBLIGATOIRE :
  // irrecouvrable | geste_commercial | ecart_reglement | liquidation.
  abandonnerSoldeFacture: (id, motif) =>
    api.post(`/ventes/factures/${id}/abandonner-solde/`, { motif }),
  // XPOS7 — retour client contre la facture d'origine : crée l'avoir, avec
  // option de re-stockage. `{ motif, restocker, lignes: [{ligne, quantite}] }`.
  retourClientFacture: (id, data) =>
    api.post(`/ventes/factures/${id}/retour-client/`, data),
  // XFAC6 — matérialise la pénalité de retard du niveau de relance courant
  // en une facture de frais SÉPARÉE (la facture d'origine n'est pas modifiée).
  facturerPenalitesFacture: (id) =>
    api.post(`/ventes/factures/${id}/facturer-penalites/`),
  // XFAC11 — UNE facture consolidée à partir de plusieurs devis acceptés du
  // MÊME client.
  consoliderFactures: (devisIds) =>
    api.post('/ventes/factures/consolider/', { devis_ids: devisIds }),
  // ZFAC6 — un seul règlement client réparti sur PLUSIEURS factures (FIFO par
  // échéance, ou `repartition: {facture_id: montant}` pour forcer).
  encaissementGroupeFactures: (data) =>
    api.post('/ventes/factures/encaissement-groupe/', data),
  // Encaissements : liste lecture seule de TOUS les paiements de la société
  // (PaiementViewSet), bornée serveur. ?ordering= pour le tri.
  getPaiements: (params) => api.get('/ventes/paiements/', { params }),
  // AUD132 (PAY-10) — « Chèque impayé ». L'action serveur `rejeter` (YLEDG5)
  // existait depuis sa livraison SANS aucun appelant côté écran : un chèque
  // revenu impayé était donc INGÉRABLE depuis le produit. `motif` est
  // OBLIGATOIRE (400 sinon) ; `frais` et `date_rejet` sont optionnels. Le
  // paiement n'est jamais supprimé (piste d'audit) : il passe REJETÉ, la
  // facture rouvre et les relances se ré-arment. Rôle responsable/admin.
  rejeterPaiement: (id, payload) =>
    api.post(`/ventes/paiements/${id}/rejeter/`, payload),
  // Passe-outre du directeur (03/12/2026) — supprimer un paiement seul : 405
  // pour l'équipe, refus marqué pour le Directeur (dialogue commun d'axios).
  deletePaiement: (id) => api.delete(`/ventes/paiements/${id}/`),

  // ── WIR265/FG42 — Import d'un relevé bancaire (dry-run puis commit) ──────
  // Le couple d'endpoints multipart existait et testé depuis FG42, SANS aucun
  // consommateur. `file` est le nom de champ RÉELLEMENT lu par le serveur
  // (`request.FILES.get('file')`), XLSX ou CSV, 5 Mo max.
  // FormData NU, sans `Content-Type` manuel : c'est le navigateur qui pose
  // l'en-tête AVEC son boundary multipart — le forcer à la main produit un
  // corps illisible côté serveur.
  importReleveDryRun: (file) => {
    const form = new FormData()
    form.append('file', file)
    return api.post('/ventes/paiements/import-releve/dry-run/', form)
  },
  // AUD121 — le commit ne prend PLUS de fichier : il rejoue les décisions du
  // dry-run, identifiées par son `token`. C'est ce qui garantit que l'import
  // écrit exactement ce que l'opérateur a vu, une seule fois.
  importReleveCommit: (token, lignes) => api.post(
    '/ventes/paiements/import-releve/commit/',
    lignes === undefined ? { token } : { token, lignes },
  ),

  // Avoirs (notes de crédit)
  creerAvoir: (factureId, data) => api.post(`/ventes/factures/${factureId}/creer-avoir/`, data),
  getAvoirs: (params) => api.get('/ventes/avoirs/', { params }),
  annulerAvoir: (id) => api.post(`/ventes/avoirs/${id}/annuler/`),
  // Passe-outre du directeur (03/12/2026) — supprimer un avoir seul (même patron).
  deleteAvoir: (id) => api.delete(`/ventes/avoirs/${id}/`),
  telechargerAvoirPdf: (id) => api.get(`/ventes/avoirs/${id}/telecharger-pdf/`, { responseType: 'blob' }),

  // Recouvrement (vue/consigne/impression — jamais d'envoi)
  getRelances: () => api.get('/ventes/relances/'),
  // Aperçu de la fenêtre « Relancer » : niveau suivant + objet/message exacts.
  // Contrat : apps/ventes/contract_samples/facture_relance_apercu.json.
  getRelanceApercu: (factureId) => api.get(`/ventes/factures/${factureId}/relance-apercu/`),
  relancerFacture: (id, data, config = undefined) => api.post(`/ventes/factures/${id}/relancer/`, data, config),
  exclureRelance: (id, exclu) => api.post(`/ventes/factures/${id}/exclure-relance/`, { exclu }),
  getRelancesFacture: (id) => api.get(`/ventes/factures/${id}/relances/`),
  // N87 — état du compte d'envoi des emails de facture.
  getEmailConfig: () => api.get('/ventes/email-config/'),
  getBalanceAgee: () => api.get('/ventes/balance-agee/'),
  // WIR84 — agrégateurs Quote-to-Cash de ventes (FG45 / FG47 / ZFAC10),
  // complets côté serveur mais sans aucun consommateur jusqu'ici. Ils sont
  // désormais lus par l'écran `/reporting/quote-to-cash` (QuoteToCashPage) —
  // aucun agrégateur mort ne reste dans `apps/ventes`.
  getDashboardQuoteToCash: (params) => api.get('/ventes/dashboard/', { params }),
  getCashFlowForecast: (params) => api.get('/ventes/insights/cash-flow/', { params }),
  getAnalyseFacturation: (params) =>
    api.get('/ventes/etats/analyse-facturation/', { params }),
  getClientRelevePdf: (clientId) => api.get(`/ventes/clients/${clientId}/releve-pdf/`, { responseType: 'blob' }),
  getLettreRelancePdf: (factureId) => api.get(`/ventes/factures/${factureId}/lettre-relance-pdf/`, { responseType: 'blob' }),
  // Lettre de relance PREMIUM (langage visuel du devis) — niveau 1/2/3.
  getLettreRelancePremiumPdf: (factureId, niveau = 1) =>
    api.get(`/ventes/factures/${factureId}/lettre-relance-premium/`, {
      params: { niveau }, responseType: 'blob',
    }),
  // Fiche de remise / garantie après-vente PREMIUM pour un chantier.
  getFicheRemisePremiumPdf: (chantierId) =>
    api.get(`/ventes/chantiers/${chantierId}/fiche-remise-premium/`, { responseType: 'blob' }),
  getNiveauxRelance: (params) => api.get('/ventes/niveaux-relance/', { params }),
  saveNiveauRelance: (id, data) => id
    ? api.patch(`/ventes/niveaux-relance/${id}/`, data)
    : api.post('/ventes/niveaux-relance/', data),
  deleteNiveauRelance: (id) => api.delete(`/ventes/niveaux-relance/${id}/`),
  // L768 — crée les niveaux par défaut (J+7 / J+15 / J+30) si aucun n'existe.
  seedNiveauxRelance: () => api.post('/ventes/niveaux-relance/seed-defaults/'),
  // L770/L786 — aperçu du prochain numéro RÉEL par type de pièce.
  numerotationPreview: () => api.get('/ventes/numerotation-preview/'),

  // Lignes de facture
  createLigneFacture: (data) => api.post('/ventes/factures-lignes/', data),
  updateLigneFacture: (id, data) => api.put(`/ventes/factures-lignes/${id}/`, data),
  deleteLigneFacture: (id) => api.delete(`/ventes/factures-lignes/${id}/`),

  // QJ16 — Modèles de devis (presets)
  getPresets: (params) => api.get('/ventes/presets/', { params }),
  savePreset: (devisId, data) => api.post(`/ventes/devis/${devisId}/save-preset/`, data),
  deletePreset: (id) => api.delete(`/ventes/presets/${id}/`),

  // CALX289 — le bloc ÉCONOMIE en LECTURE SEULE d'un devis (`apps/ventes/economie.py`,
  // CALX281-290), consommé par l'atelier de calepinage (`PanneauEconomie.jsx`,
  // D5 : le calepinage ne calcule jamais d'argent) : flux annuel, VAN, TRI,
  // LCOE, retours simple/actualisé, hypothèses sourcées et omissions motivées.
  // Contrat partagé : `apps/ventes/contract_samples/ventes_economie.json`
  // (CALX280, servi par l'action CALX288).
  getEconomieDevis: (id) => api.get(`/ventes/devis/${id}/economie/`),

  // VNT73 — « Prix négocié » (contrat `apps/ventes/contract_samples/devis_prix_negocie.json`).
  // `data` = exactement UN de `prix_ttc` / `remise_pct`, plus `mode`
  // ('apercu' = simulation sans effet, 'appliquer' = crée la V2).
  prixNegocie: (id, data) => api.post(`/ventes/devis/${id}/prix-negocie/`, data),
  // Pose le lien de signature de l'avenant ET la tâche unique (idempotent).
  demanderSignatureAvenant: (id) => api.post(`/ventes/devis/${id}/avenant/demander-signature/`, {}),
  // ATOT62 — émet l'avoir de révision en attente (contrat
  // `apps/ventes/contract_samples/devis_confirmer_avoir_revision.json`).
  confirmerAvoirRevision: (id) => api.post(`/ventes/devis/${id}/confirmer-avoir-revision/`, {}),

  // VNT77 — « Modifier le montant » d'un BROUILLON de tranche (VNT67) : le TTC
  // tapé part tel quel, le serveur réécrit HT / TVA et l'échéancier (409 sur une émise).
  montantTrancheFacture: (id, montantTtc) =>
    api.post(`/ventes/factures/${id}/montant-tranche/`, { montant_ttc: montantTtc }),

  // AGEN11 (D-ACAL-97) — LE moteur unique : la conception RANGÉE du lead et
  // l'aperçu SANS écriture d'une saisie (ADEV137/ADEV152). Forme :
  // `apps/ventes/contract_samples/conception_lead.json`.
  getConceptionLead: (leadId, config = {}) => api.get(`/ventes/conception/${leadId}/`, config),
  apercuConception: (corps, config = {}) =>
    // Calcul lourd (40 à 60 s sur une pile chargée) : le délai des lectures lourdes, jamais les 20 s globaux.
    api.post('/ventes/conception/apercu/', corps, { ...APERCU_SANS_ECRITURE, timeout: LECTURE_LENTE.timeout, ...config }),
  // AGEN12 — « Mettre à jour » un brouillon retouché (ADEV148) ; corps vide, ou `{ total_confirme }`.
  mettreAJourConception: (devisId, corps = {}) =>
    api.post(`/ventes/devis/${devisId}/mettre-a-jour-conception/`, corps),
}

// 409 « déjà accepté » sur un POST d'acceptation : le devis EST accepté (clic
// répété, ou réponse précédente perdue) — l'appelant le traite comme un succès.
export function acceptationDejaFaite(err) {
  return err?.response?.status === 409
    && /d[ée]j[àa] accept/i.test(String(err?.response?.data?.detail ?? ''))
}

export default ventesApi
