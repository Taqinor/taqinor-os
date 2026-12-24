# Heures affichées et imprimées — calepinage et devis (lot 69, 24/12/2026)

Recensement de tout endroit du calepinage et du devis qui affiche ou imprime une date, une heure ou une
date-heure : sa source, son formateur, son fuseau, avant et après ce lot. Règle appliquée : D-ACAL-120
(`docs/audits/decisions.yml`), telle qu'elle est écrite. Ce lot ne change pas la règle.

## Questions au fondateur (à lire avant le tableau)

### Q1 — 17:51 à l'écran, 18:51 à l'horloge du poste : lequel dit l'heure légale ?

Constat de la revue en direct : un écran affiche 17:51 quand l'horloge du poste dit 18:51.
D-ACAL-120 dit : « le serveur a raison (Maroc à UTC+0 depuis le 20/09/2026, `core/checks_tz.py`) », et
demande de regarder une heure sur un appareil réel avant tout correctif. Deux lectures :

| | Lecture A — l'écran a raison | Lecture B — le poste a raison |
|---|---|---|
| Ce qu'elle suppose | Le Maroc est à UTC+0 toute l'année depuis le 20/09/2026 (décret n° 2.26.530 cité par `core/checks_tz.py`) ; le poste est resté à UTC+1 parce que sa base de fuseaux (Windows) n'a pas reçu la mise à jour, ou parce qu'il est réglé sur un autre fuseau (Paris, par exemple) | L'heure légale réelle du pays est toujours UTC+1 ; la règle du dépôt serait alors fausse d'une heure sur TOUS les écrans et TOUS les documents |
| Ce qui la soutient | Exécuté dans cette session : la base IANA 2026e de Node rend `Africa/Casablanca` = UTC+0 le 24/12/2026 (17:51 UTC → 17:51) ; le dépôt épingle `tzdata==2026.6` et refuse de démarrer sinon | Seulement l'horloge du poste. Rien dans le dépôt |
| Ce qu'il faut faire | Rien dans le code. Mettre à jour le poste (Windows Update) ou vérifier son fuseau | Changer la règle elle-même (décision fondateur) : ce lot ne l'a pas fait |
| Comment trancher | Regarder l'heure d'un téléphone marocain réglé sur « automatique (réseau) », ou d'un site officiel, à côté de l'écran de l'ERP : c'est la vérification sur appareil réel que D-ACAL-120 demande, toujours pas faite | idem |

Ce lot applique la lecture A (c'est la règle écrite). La vérification sur appareil réel n'a PAS été faite
ici (session cloud, sans appareil).

### Q2 — le correctif P94-08 du lot 73 contredit-il la lettre de D-ACAL-120 ?

D-ACAL-120 a écarté l'option « les écrans corrigent eux-mêmes » (« contraire à la règle : l'ERP ne code
jamais un décalage en dur ») et retenu « aucun changement de code maintenant ». Or `frontend/src/lib/dateLocale.js::fuseauMaroc`
(lot 73, P94-08, déjà sur `main`) demande le fuseau `UTC` pour tout instant postérieur au 20/09/2026
01:00 UTC, pour qu'un navigateur à la base de fuseaux périmée affiche la même heure que le serveur.
C'est une date codée en dur côté écran. Deux lectures :

- **La garder** (ce que fait ce lot, sans y toucher) : tous les écrans disent la même heure que les
  documents, même sur un iPad ancien. Si un jour l'heure légale change de nouveau, il faudra changer cette
  constante en plus de la base de fuseaux.
- **La retirer** : retour au seul fuseau nommé `Africa/Casablanca` ; un navigateur périmé affichera une heure
  de plus que le PDF (le constat T4-X7-014 d'origine).

Ce lot n'a pas tranché : il a seulement ramené tous les écrans à cette source unique, de sorte que la
réponse, quelle qu'elle soit, se pose en UN endroit.

### Q3 — trois endroits laissés parce qu'ils changeraient un document déjà envoyé

- `apps/ventes/quote_engine/builder.py:1574` — la date du devis sur le PDF client est le jour UTC de
  `date_creation`. Passer au jour du Maroc ne change que les devis créés entre 23:00 et 00:00 UTC avant le
  20/09/2026 (date + 1 jour au ré-rendu). Le cartouche du schéma unifilaire du même devis est, lui, passé au
  jour du Maroc dans ce lot. Moteur de la règle n° 4 : non modifié, à décider.
- `apps/ventes/quote_engine/conditions_commerciales.py:484-488` + `utils/expiry.py:34` + `selectors.py` (et
  sa jumelle SQL) — « valable jusqu'au » part du jour UTC de la création. Même cas, mais l'échéance d'offres
  anciennes bougerait d'un jour : à changer ensemble ou pas du tout.
- `apps/calepinage/services/presentation.py:64` — la référence `CAL-AAMM-pk` prend le mois UTC de la création.
  La corriger renommerait des références existantes.

## La règle et les deux formateurs

Une heure montrée à quelqu'un est l'heure du Maroc : fuseau NOMMÉ `Africa/Casablanca` (UTC+0 depuis le
20/09/2026, UTC+1 avant). La base stocke en UTC. Jamais l'heure du poste, jamais l'UTC brut.

| Côté | Source unique du fuseau | Formateurs | Garde |
|---|---|---|---|
| Front | `frontend/src/lib/dateLocale.js::fuseauMaroc` | `heureMaroc` (HH:MM), `dateHeureMaroc` (jj/mm/aaaa HH:MM), `dateMaroc` (jj/mm/aaaa, ajouté par ce lot), `todayLocalIso(d, fuseauMaroc(d))` (AAAA-MM-JJ) | `features/calepinage/__tests__/heures_formateur_unique.test.mjs`, `pages/ventes/__tests__/heures_formateur_unique.test.mjs` : refusent `toLocaleDateString(`, `toLocaleTimeString(`, `formatDate(`, `formatDateTime(` hors liste blanche commentée. Elles ne voient pas `getHours`, `toLocaleString`, `Intl.DateTimeFormat` |
| Serveur | `core/dates.py::TZ_METIER` | `formater_local(instant, fmt)` et ses raccourcis `date_locale`, `heure_locale`, `date_heure_locale` (ajoutés par ce lot) ; `aujourd_hui_local`, `maintenant_local` (existants) | `core/tests/test_lot69_formateur_local.py` ; pas de garde de source côté serveur |

« poste » = fuseau du navigateur. « Maroc » = le formateur unique. « processus » = variable `TZ` du
conteneur (Django la règle sur Casablanca, donc sans effet en pratique). « date pure » = jour sans heure
(`AAAA-MM-JJ`), sans fuseau.

## Front — calepinage (`frontend/src/features/calepinage/`)

| fichier:ligne | affiché | source de l'instant | formateur AVANT | fuseau AVANT | APRÈS | test |
|---|---|---|---|---|---|---|
| economie/PanneauEconomie.jsx:235 | date de saisie d'une hypothèse | API `hypotheses[].saisie_le` (UTC) | formatDate | poste | dateMaroc | PanneauEconomie.test |
| DossiersReglementaires.jsx:420 | « Vérifié le » | API `gabarit.verifie_le` | formatDate | poste | dateMaroc | DossiersReglementaires.test |
| atelier/PanneauSeries.jsx:295, 499 | « déposé le » (source météo, fichier remplacé) | API `depose_le` | formatDate | poste | dateMaroc | PanneauSeries.test |
| atelier/coque/etapes/EtapeResultats.jsx:289 | « Devis … envoyé le » | API `envoye_le` | formatDate | poste | dateMaroc | EtapeResultats.test |
| production/BandeauProvenanceProduction.jsx:137, 592 | « chaîne de pertes du », date d'obtention météo | API `calcule_le`, `meteo.obtenue_le` | formatDate | poste | dateMaroc | BandeauProvenanceProduction.test |
| production/PanneauProduction.jsx:424 | « Simulation déjà à jour … depuis le » | API `calcule_le` | formatDate | poste | dateMaroc | lectureUnique.test |
| releve/releveTelephone.js:68 (usePhotosReleve:105, ReleveVisite:390) | date du relevé et de la prise de vue, envoyée au serveur | horloge du navigateur | getDate() | poste | todayLocalIso + fuseauMaroc | releve/dateDuJour.test |
| HeureLegale.jsx:48, 59, 152 ; CourseSoleil.jsx:221 | année de la scène, « année en cours » | horloge du navigateur | getFullYear() | poste | `anneeEnCours` (Maroc) | HeureLegale.test (CourseSoleil non testé sur ce point) |
| CalepinageList.helpers.js:54-103 (CalepinageList:215) | « Modifié … », « simulation du JJ/MM » | API `modifie_le`, `production_calculee_le` | heureMaroc, todayLocalIso + fuseauMaroc | Maroc | inchangé | existant |
| FicheCalepinage.jsx:724, 725, 824 | créé, modifié, pose enregistrée | API `cree_le`, `modifie_le`, `derniere_le` | dateHeureMaroc | Maroc | inchangé | — |
| DossiersReglementaires.jsx:103, 412, 506 | dépôts, dernière génération | API `depose_le`, `genere_le` | dateHeureMaroc | Maroc | inchangé | — |
| atelier/Approbation.jsx:143, 163 ; DiffVersions:76 ; PanneauVersions:62, 156 ; PanneauOptimiser:470 ; RepriseVisite:161, 263 | décision, versions, balayage, visite validée | API (`decide_le`, `cree_le`, `le`, `validee_le`) | dateHeureMaroc | Maroc | inchangé | — |
| documents/PanneauDocuments.jsx:93, 205, 524, 532 ; reglages/ReglagesGabarits.jsx:326 ; production/PanneauProduction.jsx:469 | versions, images, gabarit, échec | API | dateHeureMaroc | Maroc | inchangé | — |
| atelier/contexteAtelier.js:426-440 (BarreEnregistrement:19, CoqueAtelier:145, ColonneDocuments:230) | « Enregistré à », moment du calcul | API ; brouillon local | heureMaroc | Maroc | inchangé | — |
| brouillonServeur.js:253 (useAtelierAnnexes:120) | date-heure du brouillon | horodatage local (horloge du navigateur) | dateHeureSociete + fuseauMaroc | Maroc (format « à ») | inchangé | — |
| commun/PretAEnvoyer.jsx:118 | « lecture de HH:MM » | `new Date()` du navigateur | heureMaroc | Maroc | inchangé | — |
| atelier/RepriseVisite.jsx:178 ; DemarrageRapide:127 ; ChoixSurfaceAlbedo:9 ; PanneauReleve:669, 784, 837 ; FicheCalepinage:864 | jours calendaires (`releve_le`, `date_lecture`, `prise_le`, `source.date`) | API, date pure | découpe de chaîne ou AAAA-MM-JJ brut | aucun | inchangé (trois affichent AAAA-MM-JJ : question de format, pas de fuseau) | — |
| atelier/coque/etapes/panneaux/formats.js:28 (EtapeToit:512, EtapePanneaux:1101, HabillageClient:111) ; atelier/PanneauOptimiser.jsx:70 | « 21 décembre », nom de mois | jour abstrait | toLocaleDateString | UTC lu en UTC, ou abstrait | exception légitime, en liste blanche | garde |
| HorizonPanel.jsx:167 | date du relevé d'horizon | horloge du navigateur | todayLocalIso() | `Africa/Casablanca` nommé, sans `fuseauMaroc` | voir « Restes » | — |
| SchemaUnifilairePanel.helpers.js:322, 338 | cartouche Date et Version | API `derniere_le`, `modifie_le` | toLocaleDateString + fuseauMaroc, heureMaroc | Maroc | non modifié : fichier tenu par une autre session ; à faire : `dateMaroc` ligne 322 (même sortie) | — |
| electrique/VerdictElectrique.jsx:154 | « Passée outre … le » | API `horodatage` | dateHeureMaroc | Maroc | conforme ; fichier tenu par une autre session | — |

## Front — devis (`frontend/src/pages/ventes/`, `frontend/src/features/ventes/`)

| fichier:ligne | affiché | source de l'instant | formateur AVANT | fuseau AVANT | APRÈS | test |
|---|---|---|---|---|---|---|
| pages/ventes/BonCommandeList.jsx:337 | Livraison prévue | `date_livraison_prevue` (date pure) | toLocaleDateString | poste | dateMaroc | garde |
| pages/ventes/FactureKanbanBoard.jsx:62 | Échéance (carte) | `date_echeance` (date pure) | toLocaleDateString | poste | dateMaroc | heures_maroc, garde |
| pages/ventes/PaiementDialog.jsx:329 | date du paiement | `date_paiement` (date pure) | toLocaleDateString | poste | dateMaroc | garde |
| pages/ventes/PaiementDialog.jsx:349 | historique avoirs et paiements | `created_at` UTC | formatDateTime | poste | dateHeureMaroc | garde |
| pages/ventes/factureList/FactureRow.jsx:216, 238, 244, 266 | Émission, Échéance, libellé du reçu | `date_emission`, `date_echeance`, `date_paiement` (dates pures) | toLocaleDateString | poste | dateMaroc | garde |
| pages/ventes/devisList/DevisRow.jsx:166, 286 | signé « le … », Dernière ouverture | `signature_info.signed_at`, `derniere_consultation` UTC | formatDateTime | poste | dateHeureMaroc | garde |
| pages/ventes/devisList/DevisRow.jsx:396-397, 404 | Créé le, Validité | `date_creation` UTC, `date_expiration` | toLocaleDateString | poste | dateMaroc | garde |
| pages/ventes/devisList/DevisRow.jsx:396 | Créé le, mode hégirien | `date_creation` UTC | formatWithHijri (`lib/hijriDate.js`) | jour hégirien : poste ; partie ISO : `Africa/Casablanca` sans `fuseauMaroc` | non modifié (hors périmètre) ; voir « Restes » | — |
| pages/ventes/HistoriqueActivitesListe.jsx:11 | historique devis / facture | `created_at` UTC | formatDateTime | poste | dateHeureMaroc | heures_maroc, garde |
| pages/ventes/DossiersReglementairesPage.jsx:131 | valeurs date-heure d'un détail | champ API UTC | formatDateTime | poste | dateHeureMaroc | garde |
| pages/ventes/DevisActionBoardPage.jsx:170 | prochaine touche | `due_at` UTC, sinon `due_date` | formatDateTime / formatDate | poste | dateHeureMaroc / dateMaroc | garde |
| pages/ventes/RelancesPage.jsx:1106 | historique de relance | `h.date` (API) | formatDateTime | poste | dateHeureMaroc | garde |
| pages/ventes/RemisesEncaissementPage.jsx:178 | date de collecte | `date_collecte` | formatDate | poste | dateMaroc | garde |
| pages/ventes/generator/BandeauxEdition.jsx:60 | « Devis envoyé le » | `date_envoi` | formatDate | poste | dateMaroc | heures_maroc, garde |
| pages/ventes/generator/BandeauxEdition.jsx:136, 163 | brouillon non enregistré du…, « Brouillon enregistré à » | `savedAt` local (horloge du navigateur) | formatDateTime, toLocaleTimeString | poste | dateHeureMaroc, heureMaroc | heures_maroc, garde |
| features/ventes/ChoisirDevisPourDesign.jsx:60 | date du devis | `date_creation` UTC | formatDate | poste | dateMaroc | garde |
| features/ventes/FicheDevisParId.jsx:107-108 | Créé le / Valable jusqu'au | `date_creation`, `date_expiration` | formatDate | poste | dateMaroc | garde |
| features/ventes/HistoriqueConfiguration.jsx:144 | date de la version | `snap.date` UTC | formatDateTime | poste | dateHeureMaroc | garde |
| features/ventes/vente/LigneFactureVente.jsx:187, 191 | paiement, libellé du reçu | `date_paiement` (date pure) | formatDate | poste | dateMaroc | garde |
| features/ventes/quote/ecranDefauts.js:59 | date de validité préremplie au générateur | horloge du navigateur ou `date_creation` | getFullYear / getDate | poste | jour du Maroc + n jours | ecranDefauts.test, heures_maroc |
| pages/ventes/RelancesPage.jsx:564, 629 ; PaiementsPage.jsx:452, 641 ; DossiersReglementairesPage.jsx:390, 396, 675, 797 ; FactureForm.jsx:830 ; generator/PanneauAgricole.jsx:394 ; features/ventes/etudePreviewCommun.js:27 | échéances, promesses, paiements, limites, « relevé le », provenance | date pure ou texte (type de `retenue_liberee_le` et `releve_le` non vérifié) | aucun : texte AAAA-MM-JJ brut | aucun | non modifié (pas de fuseau ; les passer en jj/mm/aaaa changerait le texte) | — |
| pages/ventes/ToitureDesign.jsx:896, 1067, 1162, 1400 | aucune heure formatée ; fabrique `enregistreLe` et le passe aux composants du calepinage | en-tête HTTP `Date` ou horloge du navigateur | aucun | sans objet | non modifié : fichier mur | — |

## Serveur — calepinage (`backend/django_core/apps/calepinage/`)

| fichier:ligne | affiché / imprimé | source de l'instant | formateur AVANT | fuseau AVANT | APRÈS | test |
|---|---|---|---|---|---|---|
| services/electrique.py:1533 | « … depuis le calcul du JJ/MM/AAAA » | `calcule_le` ISO Z | découpe de chaîne | UTC (faux avant le 20/09/2026) | date_locale | test_lot69_heures_imprimees, rouge avant |
| services/planche_mentions.py:409 | « Émis le » | moment reçu, sinon now | strftime | celui du moment reçu (UTC possible) | date_locale | rouge avant |
| services/documents/gabarit_document.py:600 | date de production (garde) | moment reçu, sinon now | strftime | idem | date_locale | rouge avant |
| services/documents/gabarit_document.py:343, 641 | date du pied ; verrouillée / archivée / approbation périmée le | now ; `DateTimeField` | localtime + strftime | Maroc | date_locale (même sortie) | 641 : oui ; 343 : indirect |
| services/profils_types.py:509 | provenance « importé le AAAA-MM-JJ » | now | strftime | UTC | aujourd_hui_local | rouge avant |
| services/production_mesuree.py:42 | année maximale (message de refus) | date.today() | — | processus | aujourd_hui_local | rouge avant |
| services/reglementaire.py:391 | drapeau « vérification périmée » | date.today() | — | processus | aujourd_hui_local | rouge avant |
| services/production_parties.py:58 | âge des pans existants | now UTC | .year | UTC | aujourd_hui_local | rouge avant |
| management/commands/enregistrer_banc_validation.py:94 | date rangée dans banc_validation.json | date.today() | isoformat | processus | aujourd_hui_local | non |
| services/versions.py:132, 139 | « Version enregistrée le … à … », suffixe de fichier | `CalepinageVersion.created_at` | strftime sur TZ_METIER | Maroc | date_locale / heure_locale / formater_local (même sortie) | oui |
| services/sld.py:1003 | date du cartouche | now | localtime + strftime | Maroc | date_locale (même sortie) | indirect |
| services/note_calcul.py:619 | « calculé le … à … » | `calcule_le` ISO | ZoneInfo local | Maroc | formater_local (même sortie) | oui |
| services/rapport/pompage.py:62 | date-heure du dimensionnement | `enregistre_le` ISO | TZ_METIER + strftime | Maroc | date_heure_locale (même sortie) | oui |
| services/rapport/production.py:455 | « devis envoyé le » | `envoye_le` ISO | TZ_METIER + strftime | Maroc | date_locale (même sortie) | oui |
| services/rapport_ombrage.py:490 | « carte déposée le » | `Attachment.created_at` | localtime + strftime | Maroc | date_locale (même sortie) | oui |
| services/rapport/production.py:161 ; cables.py:443 ; photos.py:88 ; models.py:580, 686, 702, 1527 | dates de facteur CO2, coupure, photo, relevé | date pure | strftime jj/mm/aaaa | sans fuseau | inchangé | — |
| services/documents/document_asbuilt.py:210, 237 | « Relevé le » du plan as-built | date pure | AAAA-MM-JJ brut | sans fuseau | inchangé (format non français : à décider) | — |
| services/presentation.py:64 | référence `CAL-AAMM-pk` | `created_at` UTC | strftime | UTC | inchangé : voir Q3 | — |
| services/decomposition.py:76 ; transposition.py:268 ; nasa_power.py:254 | refus de série météo, heure étiquetée « UTC » | série météo | strftime | UTC annoncé comme tel | inchangé : l'heure est dite « UTC » en toutes lettres ; contredit « jamais l'UTC brut » à la lettre, à décider | — |
| services/etapes/indisponibilite.py:243 | fenêtre d'arrêt refusée | saisie de l'utilisateur | strftime | repère de la série, sans conversion | inchangé | — |
| views/*, export_projet, terrain_glo30, simulation*, releve, documents/versions_document.py (`produit_le`) | ISO d'API, horodatages de fichiers | now / `DateTimeField` | isoformat | UTC explicite | inchangé : le front reformate | — |
| commandes `lister_*` ; reprise_visite ; asbuilt.py:736 ; cables.py:680 | sortie de commande, dates rangées, comparaisons | `DateTimeField` / localdate | localtime | Maroc | inchangé | — |

Document imprimé changé : la phrase « depuis le calcul du … », « Émis le », la date de production. Version
de rendu passée de 7 à 13 (`services/empreinte_livrable.py::VERSION_RENDU`, 8 à 12 inutilisées), empreinte
refigée par `tests/garde_rendu.py`.

## Serveur — devis (`backend/django_core/apps/ventes/`)

| fichier:ligne | affiché / imprimé | source de l'instant | formateur AVANT | fuseau AVANT | APRÈS | test |
|---|---|---|---|---|---|---|
| electrical_service.py:1448 | date du cartouche du schéma unifilaire (PDF, page publique, calepinage) | `Devis.date_creation` | strftime | jour UTC | date_locale | CartoucheSchemaTests |
| domain/cycle_vie.py:958 | date de signature d'entreprise (PDF C&I, page signée) | `DevisSignature.signed_at` | .date() | jour UTC | aujourd_hui_local(instant) | SignatureEntrepriseTests |
| selectors.py:148 ; selectors_stock.py:191 ; selectors_assistant.py:264-265 | date du devis à l'écran (panneau visite, devis d'un produit, créé le / envoyé le) | `date_creation`, `date_envoi` | .date() | jour UTC | aujourd_hui_local(instant) | JourDuDevisALEcranTests |
| models_facturation.py:243 | départ et seuil « acompte non encaissable avant le … » | `BonCommande.date_creation` | .date() | jour UTC | aujourd_hui_local(instant) | CommandeAuDomicileTests |
| domain/cycle_vie.py:1861 ; domain/confirmation_acceptation.py:99 ; conception/service.py:553 ; scheduled.py:46 ; domain/recouvrement.py:720, 757 ; coherence/regles_documents.py:342 | « annulée le », confirmation, relances | `DateTimeField` / now | localtime, TZ_METIER, fuseau société (défaut Casablanca), localdate | Maroc | inchangé (déjà justes, pas encore passés par `formater_local`) | — |
| public/payload_visite.py:41 | heure de visite | heure saisie, sans fuseau | — | aucun | inchangé | — |
| views/devis_envoi.py:451 ; utils/pdf.py:586, 832-837 ; domain/demande_visite.py:70 ; domain/cycle_vie.py:1869, 1880 ; economie_ci.py:889 ; selectors_facturation.py:593, 1026 ; scheduled.py:706 | dates de documents | `DateField` | strftime jj/mm/aaaa | sans fuseau | inchangé | — |
| views/bon_commande.py:628, 775, 824 ; views/devis_cycle.py:802, 933 ; domain/annulation_facture.py:616 ; domain/recouvrement.py:203, 411 ; domain/encaissements.py:159 ; models.py:2096 ; calendrier_view.py:113 ; insights_view.py:89 ; dashboard_view.py:66, 85 ; activity.py:21 ; selectors_facturation.py:628 | « aujourd'hui » enregistré ou comparé | timezone.now() | .date() | jour UTC | NON corrigé : voir « Restes » | — |
| utils/expiry.py:34 ; selectors.py ≈1476 (et sa jumelle SQL) ; domain/envoi.py:805 ; scheduled.py:142 ; domain/recouvrement.py:689 ; domain/regles_calcul.py:278 ; selectors_calepinage.py:1135 ; selectors_publicite.py:252 ; dashboard_view.py:339 ; domain/etude_ci.py:250 ; domain/pompage.py:180 ; coherence/regles_securite.py:49 | jour tiré d'un instant passé (expiration, validité prolongée, provenance, dernière connexion) | `DateTimeField` | .date() | jour UTC | NON corrigé : voir « Restes » et Q3 | — |
| quote_engine/builder.py:1574 | date du devis sur le PDF client | `date_creation` | strftime | jour UTC | NON modifié : Q3 | — |
| quote_engine/conditions_commerciales.py:484-488 | « valable jusqu'au » + nombre de jours | `date_creation.date()` + expiration | — | jour UTC | NON modifié : Q3 | — |
| quote_engine/extra_docs.py:504, 744 | « Le … » de la lettre de relance ; date de la fiche de remise (repli) | date.today() | — | processus (= Casablanca) | non modifié ; `aujourd_hui_local()` donnerait la même sortie | — |
| quote_engine/builder.py:119 | « Document mis à jour le » | ISO UTC | localtime | Maroc | inchangé (juste) | — |
| quote_engine/builder.py:1872 ; extra_docs.py:455-456, 666-668, 838-839 ; facturx.py:132 ; residential/theme.py:701 | dates de documents | `DateField` / texte | strftime | sans fuseau | inchangé | — |

## Restes (non faits par ce lot)

1. **Serveur devis, « aujourd'hui » et jours tirés d'un instant** (deux lignes « NON corrigé » ci-dessus,
   ≈ 30 endroits) : `timezone.now().date()` et `.date()` sur un `DateTimeField` donnent le jour UTC. Depuis
   le 20/09/2026 jour UTC = jour du Maroc, donc sans effet aujourd'hui ; faux seulement pour un instant
   d'avant cette date entre 23:00 et 00:00 UTC, ou si l'heure légale change de nouveau.
2. **Moteur du PDF de devis** : Q3.
3. **`frontend/src/components/ChatterTimeline.jsx:74-105`** (historique affiché par `atelier/PanneauActivite.jsx`) :
   fuseau de la société sans `fuseauMaroc`, `toLocaleDateString` pour les dates nues. Hors périmètre.
4. **`frontend/src/lib/hijriDate.js`** : le jour hégirien suit le fuseau du poste.
5. **Société hors Maroc** : `useCompanyTimeZone` (`CompanyProfile.fuseau_horaire`, NTI18N10) existe ; le
   calepinage et le devis l'ignorent depuis le lot 73 (heure du Maroc partout, celle des documents). Cohérent
   tant que la société est marocaine.
6. **Heures des séries horaires** (`TapisHoraire`, `SemaineBatterie`) et heures contenues dans les messages
   du serveur : non recensées ligne à ligne.
7. `pages/ventes/devisList/devisListHelpers.js:68` (`daysUntil`) compte des jours d'après le jour du poste :
   pas une date affichée, non modifié.

## Exécuté / raisonné

- **Exécuté** (cette session, conteneur cloud) : tests des formateurs et des corrections sous `TZ=UTC`,
  `TZ=Africa/Casablanca`, `TZ=Europe/Paris` (et `America/New_York` côté front) ; rouge constaté avant chaque
  correction testée. Côté serveur, Django règle lui-même `TZ` sur Casablanca : la variable ne discrimine
  rien, le rouge venait du jour UTC.
- **Seulement raisonné** : aucun PDF réellement rendu ; aucun test avec base de données (pas de pgvector
  ici) ; aucun navigateur réel ni appareil réel ; les lignes « même sortie » et « inchangé ».
