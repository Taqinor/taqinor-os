# Tri des tâches ouvertes de la FICHE du lead (lecture seule)

Code jugé : `main` 47fd109476 (worktree vigorous-mcnulty-cd4ece). Aucun test lancé : les preuves A/B sont des tests lus, non exécutés.
Lettres : A prouvée par test · B à voir à l'écran · C test à écrire · D travail à faire · E texte périmé · G parapluie (F, H, I, J : aucune).
Hors tri : liste des leads ; L5F-147/150/151/162-181/249-256/274/298/299/303-312 ; L5F-300, 301, 302 (dans liste-fin-serveur) ; serveur seul (264-267, 277, 288, 289, 292, 293, 295) ; menu (270, 291).

| Tâche | Lot | Lettre | Preuve ou manque | Fichiers touchés |
|---|---|---|---|---|
| L5F-191 | E35 GEL | E | Les 3 tests workspace et CrmIdentity ont disparu ; CRM_ALLOWLIST garde seulement VX95 (liste, L5F-095). Sabotage non vérifié. | scripts/check_tests_source_regex.py:178 |
| L5F-129 | E17 DÉFAUT | A | LeadsPage.retourTelephone.test.jsx:104 (Retour, même ligne), :122, :138 ; téléphone simulé, lecture des titres, tests non lancés. | leads/LeadsPage.jsx, useRetourCouche.js |
| L5F-130 | E17 DÉFAUT | A | retourTelephone.test.jsx:154 (filtres, menu, express, doublons), :122 croix. Contenu des cas non relu. | leads/LeadsPage.jsx |
| L5F-136 | E20 DÉFAUT | E | Absorbé par L5F-280 (« remplace E20 à E23 »). Non fait : aucune liste de champs groupés dans draftCore. | workspace/draftCore.js |
| L5F-137 | E20 DÉFAUT | E | Absorbé par L5F-280 ; le défaut reste (un refus retient toute la charge : erreur400.test.jsx:242). À reporter dans 280. | useLeadDraft.js |
| L5F-138 | E21 DÉFAUT | E | Absorbé par L5F-280. Défaut présent : messageChampErreur n'écarte que detail/non_field_errors, pas error. | useLeadDraft.js:95-107 |
| L5F-139 | E21 DÉFAUT | E | Absorbé par L5F-280. « Nom requis » absent de useLeadDraft. | useLeadDraft.js |
| L5F-140 | E22 DÉFAUT | E | Absorbé par L5F-280. Défaut présent et figé : erreur400.test.jsx:250 (renvoi toutes les 1,5 s). | useLeadDraft.js:546 |
| L5F-141 | E22 DÉFAUT | E | Absorbé par L5F-280. Ni écoute online ni cas 403. | useLeadDraft.js |
| L5F-142 | E23 DÉFAUT | D | LeadDetailPage.jsx:46 lit getLead, le moteur relit ensuite. Test 2 lectures contre 1 absent. | LeadDetailPage.jsx, useLeadDraft.js |
| L5F-143 | E23 DÉFAUT | B | Mesure avant/après sur ERP d'essai, après 142. | aucun |
| L5F-182 | E33 ÉCRAN | D | Pas de preuve « nom + moyen de contact » : LeadExpressModal sans ce contrôle repéré ; à confirmer au code. | LeadExpressModal.jsx |
| L5F-183 | E33 ÉCRAN | D | walk_in d'office : draftCore.js:15 et LeadExpressModal.jsx:38-43. | LeadExpressModal.jsx, draftCore.js |
| L5F-184 | E33 ÉCRAN | D | LeadsPage.jsx:610-613 : la saisie express crée et relit, n'ouvre pas la fiche. | LeadsPage.jsx |
| L5F-185 | E33 ÉCRAN | D | Seuil 8 chiffres dans Express, pas de « Ouvrir » ; fiche : useDuplicateCheck sans seuil. | LeadExpressModal.jsx, SectionContact.jsx |
| L5F-194 | E36 DÉFAUT | A | ContextRail.test.jsx:301 (note avant la carte) ; 0 px bureau prouvé sur ERP d'après TACHES.md l.1074. | ContextRail.jsx |
| L5F-197 | E37 DÉFAUT | B | SectionsPane.leadChange.test.jsx:161,172,179,188 ; reste le clic sur chaque repère, trois leads, ERP. | SectionsPane.jsx |
| L5F-198 | E37 DÉFAUT | D | fieldLabels.js:71 fixe « Facture mensuelle » ; activity.py:40 « Facture hiver ». Décision : libellé selon la case. | fieldLabels.js, crm/activity.py |
| L5F-199 | E37 DÉFAUT | B | LeadWorkspace.skeleton.test.jsx:56 ; reste la mesure 0,3 s ordinateur et téléphone. | LeadWorkspace.jsx |
| L5F-200 | E38 RANGEMENT | D | useActionsFiche.js absent. | LeadWorkspace.jsx |
| L5F-201 | E38 RANGEMENT | D | regleEtape.js et validationCreation.js non créés (LeadWorkspace 1255 lignes). | LeadWorkspace.jsx |
| L5F-202 | E38 RANGEMENT | D | IdentityRail.jsx : 1128 lignes ; fichiers neufs absents. | IdentityRail.jsx |
| L5F-203 | E39 RANGEMENT | D | SectionEnergie.jsx : 992 lignes, non coupé. | sections/SectionEnergie.jsx |
| L5F-204 | E39 RANGEMENT | D | reglesSections.js absent ; draftCore 846 lignes. | draftCore.js |
| L5F-205 | E39 RANGEMENT | D | Les cinq composants sont encore dans pages/crm/leads. | pages/crm/leads/* |
| L5F-206 | E39 RANGEMENT | D | choixPipeline.js absent ; SectionPipeline 743 lignes. | sections/SectionPipeline.jsx |
| L5F-207 | E40 NETTOYAGE | D | case toiture-3d à LeadWorkspace.jsx:494 ; LeadWorkspace.toiture3d.test.jsx teste PV22 par elle : migrer le test, ne pas l'affaiblir. | LeadWorkspace.jsx |
| L5F-208 | E40 NETTOYAGE | D | BILL_*/SET_SAVE_STATE draftCore.js:721-730 ; sectionCoeurKeys (l.371) lu seulement par deux tests .mjs à réécrire. | draftCore.js |
| L5F-209 | E40 NETTOYAGE | D | patchServer useLeadDraft.js:479 ; localComposer/localWa ContextRail.jsx:187-214. | useLeadDraft.js, ContextRail.jsx |
| L5F-210 | E41 NETTOYAGE (change le comportement) | D | TimelineTab.jsx:27-36 : liste de canaux en dur. | TimelineTab.jsx, useCanaux.js |
| L5F-211 | E41 NETTOYAGE | D | SEGMENTS_PRO redéfini IdentityRail.jsx:270 (draftCore.js:247). | IdentityRail.jsx, draftCore.js |
| L5F-212 | E41 NETTOYAGE | D | useDuplicateCheck appelé IdentityRail:169 et SectionContact:50 ; numéro normalisé deux fois. | IdentityRail.jsx, SectionContact.jsx |
| L5F-213 | E41 (FRONTIÈRE suivi) | D | Menu : LeadWorkspace.jsx:557-566 toast d'échec générique, pas la question du 409 (SectionPipeline:82). | LeadWorkspace.jsx, SectionPipeline.jsx |
| L5F-214 | E41 NETTOYAGE | D | Écritures hors moteur IdentityRail:290, useEnvoiDevis:101 (sans relecture vue) ; aucun test « saisie survit ». | IdentityRail.jsx, useEnvoiDevis.js |
| L5F-215 | E42 ÉCRAN | D | Bandeau de la maquette à faire. | IdentityRail.jsx, LeadWorkspace.jsx |
| L5F-216 | E42 ÉCRAN | D | Responsable et relance du rail (IdentityRail:125-130, 698) ; unicité et date en clair à faire. | IdentityRail.jsx, SectionPipeline.jsx |
| L5F-217 | E42 ÉCRAN | D | WhatsApp déjà retiré : IdentityRail.test.jsx:1245, :1302, LeadWorkspace.test.jsx:411. Manque le bandeau visible. | IdentityRail.jsx |
| L5F-218 | E42 ÉCRAN | D | Flèches LeadWorkspace.jsx:821-830 ; LeadDetailPage ne reçoit pas de liste. | LeadDetailPage.jsx |
| L5F-219 | E42 ÉCRAN | D | Redistribution des gestes à faire ; tableau « geste, place ». | IdentityRail.jsx |
| L5F-258 | E53 ÉCRAN | D | Non posé. Suivi a livré relances/ProchaineAction.jsx : le poser, « PanneauAction.jsx (neuf) » est périmé. | workspace/LeadWorkspace.jsx |
| L5F-259 | E53 ÉCRAN | D | Idem : gestes à brancher sur ProchaineAction. | IdentityRail.jsx |
| L5F-260 | E53 ÉCRAN | D | ChiffresDossier.jsx absent. | LeadWorkspace.jsx |
| L5F-261 | E53 ÉCRAN | D | Signes livrés (features/crm/signes) mais pas posés (non vérifié à l'écran). | IdentityRail.jsx |
| L5F-220 | E43 ÉCRAN | D | Note encore dans l'onglet Historique du rail. | ContextRail.jsx, TimelineTab.jsx |
| L5F-221 | E43 ÉCRAN | D | Mise en page note + 10 champs à faire. | SectionsPane.jsx |
| L5F-222 | E43 ÉCRAN | D | Filtres actuels (timelineFiltres) ; pas de regroupement des événements automatiques vu. | TimelineTab.jsx |
| L5F-223 | E43 ÉCRAN | D | Épinglée remontée (TimelineTab:105 ; test :210) ; pas sa double place à date ni visibilité prouvée. | TimelineTab.jsx |
| L5F-224 | E43 ÉCRAN | D | Aucun dir="auto" dans workspace. | TimelineTab.jsx |
| L5F-225 | E44 ÉCRAN | D | Bloc « 7 sur 10 » absent ; attend E39. | SectionEnergie.jsx |
| L5F-226 | E44 ÉCRAN | D | Groupes rares à faire ; liste figée par E35 disponible. | SectionsPane.jsx |
| L5F-227 | E44 ÉCRAN | D | Bandeau actuel missingFields.chipsAComplete ; forme et égalité avec l'onglet Devis non testées. | SectionsPane.jsx, missingFields.js |
| L5F-228 | E44 ÉCRAN | D | Aspect unique du vide à faire. | sections/* |
| L5F-229 | E44 ÉCRAN | D | Relevé des chiffres à faire (IdentityRail, CarteConception, DevisTab). | CarteConception.jsx |
| L5F-262 | E54 ÉCRAN | D | RondCanal.jsx absent. | TimelineTab.jsx |
| L5F-263 | E54 ÉCRAN | D | TableFiche.jsx absent. | SectionsPane.jsx |
| L5F-230 | E45 ÉCRAN | D | StageControl.jsx = pilule + menu, pas de cinq barres. | StageControl.jsx |
| L5F-231 | E45 ÉCRAN | D | 2 gestes et « Signé » existent ; feuille du bas au téléphone absente. | StageControl.jsx |
| L5F-232 | E45 ÉCRAN | D | Aucun réglage « Raccourcis clavier ». | focusedRecordShortcuts.jsx |
| L5F-233 | E46 ÉCRAN | D | Page d'analyse à écrire ; réponse de la session suivi attendue. | PanneauScriptAppel.jsx (lecture) |
| L5F-234 | E46 ÉCRAN | D | Flux « journal ouvert à l'appel, un envoi » à faire après 233. | CallLogPopover.jsx |
| L5F-235 | E46 ÉCRAN | D | Aucun getMessageTemplates dans workspace. | LeadWorkspace.jsx |
| L5F-236 | E47 ÉCRAN | D | LeadWorkspace.jsx:112-115 : saving/saved seulement, pas « Modifié ». | LeadWorkspace.jsx |
| L5F-237 | E47 ÉCRAN | D | Envoi par délai seul (useLeadDraft.js:546), pas à la sortie du champ (grep onBlur vide). | useLeadDraft.js |
| L5F-238 | E47 ÉCRAN | D | Puce nomme le premier champ et saute (FieldErrorChip.test.jsx:51,76) ; pas tous les noms. | LeadWorkspace.jsx |
| L5F-239 | E47 ÉCRAN | E | Remplacé par la version envoyée et le 409 de L5F-279 (fait) + L5F-280. | useLeadDraft.js |
| L5F-240 | E48 ÉCRAN | D | Carte « La fiche » absente ; attend E54. | LeadWorkspace.jsx |
| L5F-241 | E48 ÉCRAN | D | Barre du pouce existe (LeadWorkspace.jsx:1053, test :411) ; ordre, or, 52 px, clavier à faire. | LeadWorkspace.jsx |
| L5F-242 | E48 ÉCRAN | B | Des règles 44 px existent ; compter les cibles par script à 390 et 1024. | styles/lead/29-workspace-lw.css |
| L5F-243 | E49 ÉCRAN | D | Tailles de la maquette à appliquer. | styles/lead/29-workspace-lw.css |
| L5F-244 | E49 ÉCRAN | D | Contrastes à vérifier après les jetons ; 3 hex en dur restants. | styles/lead/29-workspace-lw.css |
| L5F-245 | E49 ÉCRAN | D | Squelette et mouvements à reprendre sur la forme finale. | LeadWorkspace.jsx |
| L5F-246 | E49 ÉCRAN | B | Mesure d'ouverture sur la fiche finie. | aucun |
| L5F-268 | E56 ÉCRAN | D | useDeepLinkedLead ne lit pas file/etape ; attend suivi SE18, SS22. | useDeepLinkedLead.js |
| L5F-269 | E56 ÉCRAN | D | Ordre de la file non donné par le suivi. | LeadWorkspace.jsx |
| L5F-115 | E11 DÉFAUT | E | Règle remplacée par L5F-284 (accepté d'abord) puis L5F-294 (écran lit retenu). | features/crm/stages.js |
| L5F-280 | fin DÉFAUT | D | Aucun lock_version/If-Match envoyé par workspace ni crmApi (grep) ; serveur L5F-279 fait. | useLeadDraft.js, crmApi.js |
| L5F-284 | fin | G | Se ferme avec L5F-294 (écran). Serveur en place : devis_retenu.py, tests_lead_devis_versions.py:232-257. | crm/devis_retenu.py |
| L5F-285 | fin DÉFAUT | B | Feuille fixée : LeadWorkspace.noteTelephone.test.jsx:68-160 ; reste 0 px à 390x844, 9 ouvertures. | NoteFeuille.jsx |
| L5F-286 | fin DÉFAUT | D | Non reproduit ni localisé ici ; à tracer (manquants servis par devis_auto). | missingFields.js |
| L5F-287 | fin À VÉRIFIER | B | « Aucune activité » couvert (TimelineTab.test.jsx:443) ; recherche et plantage liste à rejouer. | aucun |
| L5F-294 | fin | D | stages.js:190 choisit encore sans lire retenu (servi : lead_devis_payload.py:136). | features/crm/stages.js |
| L5F-297 | fin DÉFAUT | D | crmApi.js:180-183 jette note. | api/crmApi.js |

## Compte

A 3, B 7, D 62, E 9, G 1 ; total 82.

## Lots

| Lot | Nature | Dépend d'un lot serveur non fait ? |
|---|---|---|
| E35 | GEL (reste 191, à fermer par texte) | non |
| E17 | DÉFAUT (prouvé, à cocher après passage des tests) | non |
| E20, E21, E22 | DÉFAUT, absorbés par L5F-280 | non (279 fait) |
| E23 | DÉFAUT sans changement d'apparence | non |
| E33 | ÉCRAN (création) | non |
| E36 | DÉFAUT (prouvé) | non |
| E37 | DÉFAUT : 197, 199 à voir ; 198 à faire | 198 : une ligne de `crm/activity.py`, à faire avec |
| E38, E39 | RANGEMENT | non ; 205 déplace des fichiers de pages/crm/leads : après liste-fin |
| E40 | RANGEMENT (nettoyage) | non |
| E41 | RANGEMENT, mais 210 et 213 changent le comportement (DÉFAUT) | 213 : accord suivi |
| E42, E43, E44, E45, E48, E49, E54 | ÉCRAN | non |
| E53 | ÉCRAN | attente de SE31 levée (ProchaineAction.jsx présent) |
| E46 | ÉCRAN | réponse de la session suivi (233) |
| E47 | ÉCRAN | non (279 fait) |
| E56 | ÉCRAN | suivi : SE18, SS22 non vérifiés ici |

## À régler par l'orchestrateur

- L5F-280 absorbe E20 à E22 mais son « Fini quand » ne couvre que les deux onglets : y reporter les clauses de 136-141, sinon les défauts (enveloppe `error`, « Nom requis », rafale après panne) disparaissent du cahier.
- L5F-285 : encore ouverte au cahier alors que des commits la citent (feuille en bas) : mesurer avant de cocher.
