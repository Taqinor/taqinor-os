# Lot 5, lane écrans : rapport (25/12/2026)

Branche `lane/l5ch5-ecrans`, partie de `origin/main` c53c5a64fc. Aucune PR, aucune fusion, aucun déploiement, aucune case cochée, ni docker ni base de test.

Les sous-agents ont tourné en sonnet et non en opus : le garde du dépôt refuse `lane-legere` en opus sans justification. Chaque diff a été relu par la session principale.

## Par tâche

| Tâche | Commits | Fait | Reste |
|---|---|---|---|
| D1 « Consommé » | 3cc9b55be | Une quantité tapée est enregistrée par Entrée, sortie du champ, Échap, retour du navigateur, passage à une autre application ; au rechargement elle part et le navigateur demande confirmation | L'enregistrement au rechargement n'est pas garanti par le navigateur, d'où la confirmation |
| D2 archive | 3cc9b55be | Aperçu dans la fenêtre PDF partagée : 854×630 px à 1440×900, 334×506 à 390×844 (24 px avant) ; Échap ferme ; le refus du serveur se lit | À rejouer sur un vrai PDF |
| ACHT1401 Fiche | d2ba2410ad | Écart 3 | 1, 2, 4, 5, 6 gardés |
| ACHT1402 Aujourd'hui | 22a2e280f6 | Écarts 1 et 4 | 2, 3, 5 gardés |
| ACHT1404 Planning | 66f42d188f | Écarts 3 et 5 ; 2 en partie | 1, 4, 6, 7 gardés ; hauteur de la carte du conflit non mesurée |
| ACHT1405 Réception | 9573cdaabe | Écart 1 : « 6 essais sur 6 » | 2 à 9 gardés ; deux lignes sans donnée (migration) |
| ACHT1406 Page client | aucun | 3 déjà corrigé par 64cd43ba8b, remesuré (44 et 45 px) | 5 demande le serveur, voir plus bas |
| ACHT1408 Fin de journée | 7d912a6bb7 | Écarts 2 et 3 | 1, 4 et l'heure de retour gardés |
| CI de la PR #1743 | 3571c510e2 | Trois rouges corrigés, voir « Tests » | Rien |
| c21 / ACHT1908 | aab66df814 | Voir ci-dessous | Rejouer c21 en lisant le bon endroit |
| ACHT1933 | 7c0820dd2f | Réaffectation offerte seulement avec le droit `technicien_assign` et `peut_redater` servi ; le refus se lit | Preuve en direct |
| APOD71 | eab5b86cf2 | Le Directeur change le client d'un bon de commande confirmé depuis le formulaire | Preuve en direct |
| APOD70 | 708cfa06fe | Une seule question « Passer outre » par enregistrement d'un devis | Preuve en direct. Tests dans `DevisGenerator.agnrEnregistrementPartiel.test.jsx` et non `hooks.test.mjs`, qui ne sait pas exécuter le hook ; `patchEtudeParams` est testé, pas les deux appels du registre |
| APOD3 | 08cb5769f9 | Le rejeu « Passer outre » garde son droit au rafraîchissement de session | Preuve en direct |

Les raisons des écarts gardés sont sur les lignes des six tâches, dans `docs/plans/PLAN_AUDIT_CHANTIERS.md`.

## c21 : où se lit « Matériel commandé »

La fiche dit l'étape en toutes lettres : le titre de la frise (`.ch-frise__titre`, 24 px, « étape N sur 7 ») affiche « Matériel commandé » quand le statut est servi. Vérifié sur l'exemple de contrat, pas sur la pile. La trace c21 n'avait lu que le bandeau : c'est le script.

Un manque réel existait à côté : la raison pour laquelle le chantier reste à « Signé » était servie et affichée nulle part. Elle se lit maintenant après « Commander les manques » (Approvisionnement) et « Préparer la commande » (Matériel). Le texte de la ligne ACHT1908 qui dit « qu'aucun écran n'affiche encore » est donc périmé.

## Tests

- Suite vitest complète, avant les corrections de CI : 17 014 verts, 1 rouge (`ToitureDesign.acalResyncRefus`, le même que la CI). Elle n'a pas été rejouée en entier après.
- Après les corrections : ce test, `src/lib` et `src/features/offlinesync`, 207 sur 207 ; `axiosRefreshRace.test.mjs` 28 sur 28 ; eslint sans erreur sur les fichiers touchés.
- Rouge avant, vert après : D1 (3 tests), D2 (2), et les nouveaux tests des tâches ACHT1401, 1402, 1404, 1405, 1408, 1933, APOD70, 71 et 3. Les deux tests de la raison « reste à Signé » n'ont été joués que verts.
- Gardes vertes : `check_liste_page1` (et ses 29 tests), `check_frontend_query_params`, forme du code, erreurs d'écran, propriété, doublons, tests par regex, contrat d'API, CODEMAP. `check_stages` dépasse 90 s ici, sans verdict ; en CI il n'était pas parmi les rouges de `ea38ba669e`.

### Les trois rouges de CI de la PR #1743 (3571c510e2)

1. `ToitureDesign.acalResyncRefus` : c'était le produit. `avecPasseOutre` ajoutait `_retry: false` à toutes les configurations ; il ne remet le drapeau à faux que s'il était armé. `_passeOutre` n'a jamais disparu.
2. `check_liste_page1` : l'entrée du registre n'était pas morte. La lecture signalée est celle des conflits d'affectation, que le serveur sert sans pagination ; une petite fonction ajoutée au-dessus lui avait changé de nom. La fonction est descendue, l'entrée est gardée et sert de nouveau.
3. `check_frontend_query_params` : les trois appels portent `// parametres-requete:` (aucun paramètre, un en-tête seul).

## Point 5 : pourquoi quatre tâches et pas dix

Les autres tâches APOD et ACHT19xx ouvertes sont déjà construites (preuve en direct attendue), tiennent au serveur seul, demandent une migration (ACHT1984) ou attendent une autre tâche (APOD2 après APOD1).

## Non vérifié

- Rendu en Chromium du Planning, de la Réception et de la Fin de journée après ces corrections.
- Pile réelle et données du semis, pour toutes les tâches.

## Notes, rien de fait

- Consommé : la justification d'un écart se perd encore si l'on ferme avec Échap sans quitter le champ. Rouvrir le panneau aussitôt peut montrer l'ancienne quantité jusqu'à la fin de l'enregistrement.
- Page client d'une société : `_salutation` (`apps/installations/suivi_client.py`) ne rend que le nom du contact. Rendre le nom de la société quand il n'y a pas de contact, avec son test.
- Planning, « Attend le matériel » : le serveur devrait distinguer « pas encore commandé » de « en route ».
- `updateBonCommande` (`ventesSlice.js`) semble n'avoir plus d'appelant à l'écran après APOD71.

## Questions au fondateur : répondues

1. Les quatre ajouts en base : accord donné le 26/12/2026 (« Ajouter les champs »). Construits, voir « Défauts du relecteur, champs en base et décisions du 26/12/2026 ».
2. D-CHL5-47 : voir « Tranché sans le fondateur ».

D-CHL5-61 est répondue (d) et construite (ACHT1969).

## Tâches jamais construites, serveur compris (seconde partie du 25/12/2026)

Tests Django : écrits, **non joués** ici (aucune base de test permise), la CI les joue. Les seuls joués sont dits.

| Tâche | Commit | Ce qui change | Tests | Reste |
|---|---|---|---|---|
| APOD61 | d5b7e9d388 | Une facture dont un avoir a remis du matériel en stock ne se supprime plus, pour personne | 1 écrit | preuve en direct |
| APOD65 | 555f8b7e22 | Facture transmise à la DGI ou société aux factures immuables : suppression fermée à tous | 1 écrit | preuve en direct |
| APOD62 | de5d0598f4 | Paiement par lien en ligne ou débit de mandat : suppression de la facture fermée | 1 écrit | preuve en direct |
| APOD66 | 3231ee3dfc | L'annonce et le journal disent tout ce qui part avec la facture (68 lignes nettes, plafond 40) | 1 écrit | preuve en direct |
| APOD68 | 20e9d55776 | Remise clôturée : le refus dit ce qui reste possible | 1 écrit | preuve en direct |
| APOD63 | 301c0d1fd8 | « Émettre » refuse un total passé sous le déjà payé, avec les deux montants | 3 joués sans base, 1 écrit | preuve en direct |
| APOD64 | aeae748157 | Le stock d'une facture émise puis remise en brouillon est rendu | 2 écrits | preuve en direct |
| APOD67 | 8655453993 | Supprimer une facture gelée exige le droit d'encaissement | 2 écrits | preuve en direct |
| APOD69 | dbf7c4a4bc | Copie figée de la facture envoyée avant la remise en brouillon ; stockage en panne : 409, rien n'est modifié | 3 joués sans base, 2 écrits | aucun écran ne télécharge encore la copie |
| APOD31 | d9a00709f2, 93cc13f340 | Version acceptée gardée avant la première modification, modification datée ; la reprise du lead la date aussi, une copie n'en hérite pas | 2 écrits | golden `split_dm_hist` recapturé (Python 3.11), un seul symbole changé |
| APOD37 | e08dda37f6 | Trace du passe-outre d'échéancier dans la transaction du geste | 1 écrit | preuve en direct |
| APOD35 | d6adfe4a37 | Un passe-outre qui ne change rien ne laisse aucune trace | 1 écrit | preuve en direct |
| APOD34 | 8825d6c36b | L'effet nomme le bon de commande et les factures qui gardent l'ancien client | 1 écrit | preuve en direct |
| APOD40 | 73c9cd8781 | Supprimer un devis accepté annonce la commission restant due | 1 écrit | preuve en direct |
| APOD30 | 9105e354bc | Les livraisons partielles suivent leur ligne ; retirer une ligne livrée : 409 | 1 écrit | `resynchronisation.reconcilier` supprime des lignes sans ce contrôle |
| APOD33 | aca52d129a | Un PATCH d'en-tête ne change plus une tranche facturée | 1 écrit | `somme_invalide` rend 400 ici, 409 sur la route dédiée |
| APOD36 | d2c0e7e707 | Un numéro de facture supprimé n'est jamais redonné | 1 écrit | les numéros supprimés avant ne sont pas connus |
| APOD39 | de9d45b939 | /admin refuse la suppression que l'API refuse | 1 écrit | preuve en direct |
| APOD38 | 7d567a40b0 | `gel_par_statut` servi par le devis et lu par l'écran | 5 fichiers d'écran verts | **`docs/openapi-schema.yml` à régénérer** |
| APOD75 | 94866c37c0 | L'annonce dit « laissera un trou », plus jamais « repris », pour une facture | 1 réécrit | preuve en direct |
| ACHT1923 | 0a0e4e9f4c | L'opposition au contact suit la personne, pas la seule fiche du chantier ; une lecture par liste | 3 écrits | l'automatisation fait jusqu'à 2 lectures de plus par action |
| ACHT1928 | 43776cd86a | Export et recherche des tickets ne révèlent plus un montant | 2 joués sans base, 2 écrits | la recherche globale (`apps/reporting/search.py`) lit encore le texte brut |
| ACHT1934 | 5fe08fff85, 8dcfe7163e | La note du lead né d'un ticket ne porte plus de montant | 1 écrit | preuve en direct |
| ACHT1921 | 03b7743aee | Jetons des pages publiques de chantier masqués dans les journaux nginx | rouge puis vert, 36 joués | `backend/caddy/Caddyfile` et `frontend/nginx.conf` les écrivent encore en clair ; `nginx -t` non joué |

Décisions du 25/12 « inchangé » : ACHT1941, 1942, 1948, 1954, 1962 et 1975 sont sorties de GATED avec la réponse.

**ACHT1947 / D-CHL5-47, contradiction à trancher.** La réponse au registre est « Non : au portail avec compte (aujourd'hui) ». Or
le code sert déjà, depuis e9f6cc0b61 (25/12, 00 h 33, « Décision du fondateur : le lien suffit, sans code »), le devis
accepté et le reçu d'acompte sur le lien de suivi, sans compte (`tests_suivi_client.py::test_devis_signe_et_recu_ouverts_par_le_jeton_de_la_page`).
Rien n'est changé tant que Reda n'a pas dit laquelle des deux réponses vaut ; la tâche reste ouverte.

### Rôle Directeur (D-CHL5-73, APOD4, journal des réglages)

| Point | Commit | Ce qui change | Tests | Reste |
|---|---|---|---|---|
| D-CHL5-73 | 386ef66346, a899d11edd | Seul un Directeur réinitialise le mot de passe ou change l'e-mail d'un Directeur ; personne ne s'accorde l'accès d'urgence | 6 sans base et 27 d'écran joués, 5 écrits non joués | deux comptes peuvent encore se l'accorder l'un à l'autre ; un Administrateur peut désactiver ou rétrograder un Directeur non protégé |
| APOD4 | 07b0b171fe | Seul un Directeur consent à une session support sur un compte Directeur | 1 écrit non joué | un Directeur dont le rôle est suspendu par un accès d'urgence n'est pas couvert |
| Journal des réglages | f33999a36e | Commission, parrainage et prix cible : le changement se lit, les valeurs vont au Directeur seul | 1 joué sans base, 1 écrit non joué | /admin (superutilisateur) montre encore les valeurs brutes |

### Stock, trop-perçu, désignations, archive

| Tâche | Commit | Ce qui change | Tests | Reste |
|---|---|---|---|---|
| APOD72 | 2242814e51 | Le matériel déjà rendu par un retour de chantier n'est plus rendu deux fois au stock | 1 joué sans base, 2 écrits | preuve en direct |
| APOD73 | 7d07d0aaa9 | Le Directeur réémet une facture sous son payé : le trop-perçu devient une avance du client | 4 joués sans base, 3 écrits | 67 lignes nettes au lieu de 55 |
| ACHT1957 (D-CHL5-56) | d92dcfd613 | La désignation saisie au chantier sort sur la facture sans montant écrit | joués sans base, 1 écrit | une tournure peut rester maladroite après retrait |
| ACHT1958 (D-CHL5-57) | 9fda5db450, dbcdfec779 | Avant émission, l'acte nomme les textes où un montant est tapé à la main | 4 joués sans base | un montant dans un article, le quitus ou les réserves du PV reste REFUSÉ (règle `montant_fige` antérieure) |
| D3, D4, D5 | 8247022b92, 1b2b8de2a4 | Archive : même portée que la fiche ; « Aperçu » seulement si le compte peut ouvrir ; le pack compte ce que la liste marque | 112 d'écran et 3 sans base joués, 2 écrits | preuve en direct |
| ACHT1922 | 4d0894ac55, b6a9363b9b | Quatre tournures de plus masquées ; « Coffret DH 63 » reste lisible | 17 joués | « Il manque 1 800 » reste lisible : la règle P46-03 du dépôt (« une quantité n'est jamais réservée ») contredit la tâche ; rien n'est changé |

### Suites d'un devis accepté modifié par le Directeur

| Tâche | Commit | Ce qui change | Tests | Reste |
|---|---|---|---|---|
| APOD80 | 3fa414bc2b | La modification est annoncée aux autres modules (`devis_modifie_apres_acceptation`) | 1 écrit non joué | preuve en direct |
| APOD25 | 6b37a55f03 | La commission encore à payer suit le nouveau prix | 4 écrits non joués | l'état « PAYÉ » de la tâche n'existe pas dans le modèle |
| APOD41 | bb498e359e | L'avoir de correction se calcule depuis la version acceptée, par taux de TVA | 2 écrits non joués | 65 lignes au lieu de 45 |
| APOD60 | f1eed85e40 | La vente facturée au-delà du prix convenu nomme la facture à corriger | 1 écrit non joué | une lecture de plus par devis surfacturé dans les listes |
| Contrat à l'ancien prix | db418754f0 | Un acte émis redevient brouillon et son lien client ne vaut plus ; un acte signé ne bouge pas | 7 joués sans base | un matériel changé SANS changement de prix laisse l'acte émis signable avec l'ancien matériel |

### Client opposé au contact, visite déjà prévue

| Tâche | Commit | Ce qui change | Tests | Reste |
|---|---|---|---|---|
| ACHT1969 (D-CHL5-61) | 7dfd1fae74, 12a27c98ef | Côté CRM, WhatsApp disparaît pour un client opposé et l'écran dit pourquoi ; « Appeler » reste | 428 d'écran joués, 1 écrit non joué | l'écran Visites, « Mes activités » et la liste des factures de Ventes ne sont pas couverts ; la fiche client coupe aussi l'appel (plus strict) |
| D-CHL5-74 | abbda44c43 | Poser une visite alors qu'une autre est à venir avertit d'abord, puis remplace après confirmation | 6 sans base et 40 d'écran joués, 4 écrits non joués | le manuel de l'assistant ne dit pas encore la confirmation ; l'outil de rejeu `crm/parcours_suivi_outils.py` peut recevoir ce refus |

Schéma OpenAPI à régénérer : `replanifier`, refus 409, `lead_ne_plus_contacter`.

### Sécurité signée : photo et fin de journée

| Tâche | Commit | Ce qui change | Tests | Reste |
|---|---|---|---|---|
| D-CHL5-75 | 707f0097c8 | Aucune photo d'intervention avant la signature de la sécurité, une seule règle pour tous les écrans du terrain ; cocher un point et taper un numéro restent libres | 2463 d'écran joués (suites entières chantiers et interventions) | aucun refus du serveur : hors ligne, une fiche de sécurité jamais lue laisse encore prendre la photo ; Réception et photos du dossier ne sont pas concernées |
| D-CHL5-76 | c91ce7d0df | « Terminer la journée » nomme les clients dont la sécurité n'est pas signée et laisse terminer ; le bureau voit une ligne par chantier sur « Aujourd'hui », pendant 7 jours | mêmes suites, 1 écrit non joué | la durée de 7 jours est un choix de construction ; au premier affichage, des journées récentes jamais signées peuvent apparaître |

## Décisions du 25/12/2026 : Planning, cartes, Réception, PDF

Mêmes règles de test : base de test interdite, donc tests en base écrits et **non joués**.

| Tâche | Commits | Ce qui change | Joué | Reste |
|---|---|---|---|---|
| ACHT1940 | ed7f58a407, 878ddde4a0 | Ciel et température la plus haute au Planning, lus au chantier ou à sa ville | 4 sans base, 286 écran | visible après le balayage du jour ; seuls les jours avec une pose ou un travail électrique à venir ; aucune vraie réponse de la météo essayée |
| ACHT1952 | 772bd18829 | Tout report efface l'ancienne fin prévue | règle sans base, écran | déplacer un jour d'une pose de plusieurs jours efface aussi la fin |
| ACHT1955 | ebf6702f84 | Dater une pose ne change plus le responsable | 1 sans base | rappels, alerte météo et flux « Pose » de l'agenda restent adressés au responsable, pas au technicien de la pose |
| ACHT1949 | 5347bcd819 | Carte de pompage en CV, jamais en kWc | écran | cartes du Planning non couvertes |
| ACHT1950 | 5a01de9062 | « Tableau complet » dans « Plus » | écran | preuve en direct |
| ACHT1953 | 1e0ecadc7c | Positions GPS envoyées sous leur auteur | écran | une ancienne position sans auteur est effacée sans envoi |
| ACHT1963 | ff24e0dc06 | Photos acceptées visibles dans l'aperçu, adresse de dix minutes | écran | preuve en direct |
| ACHT1965 | ebd7622502 | Mémo supprimé par son auteur ou le bureau | écran | preuve en direct |
| ACHT1943 | cd7fe2d052 | Message au client prêt après une réserve levée | écran | preuve en direct |
| ACHT1944 | 64d6f9a16c, 95fb775cb4 | Message « dossier prêt » si aucune pièce ne manque | écran | preuve en direct |
| ACHT1946 | f2fe8d167c | Accès du client créé depuis la Réception, administrateur seul | écran | un accès retiré se rouvre dans « Portail client » |
| APOD32 | e3ae35bc4b | Le PDF d'un devis accepté modifié dit « Modifié le … après acceptation » | rendu sans base | voir le défaut de couverture ci-dessous |
| ACHT1959 | ce commit, après 0d90c7a075 | Le bon d'assemblage, document interne, dit « [montant réservé au bureau] » au lieu d'effacer le montant ; les deux phrases du constat ont leur test | sans base | preuve en direct |

Plans : chaque décision construite est sortie de sa section GATED, non cochée ; tâches créées ACHT2000 (D-CHL5-75), ACHT2001 (76), ACHT2002 (74), ACHT2003 (73). ACHT1944, 1946, 1949, 1957 et 1969 touchent plusieurs propriétaires : elles sont au plan transverse.

### Notes pour l'assemblage

- `docs/openapi-schema.yml` et `docs/api-contracts.md` à régénérer (routes `acces-client/`, `replanifier/` et son 409, clés `gel_par_statut`, `lead_ne_plus_contacter`, `pompe_cv`, `meteo.ciels` ; route `photos-client/<id>/fichier/` retirée).
- Couverture résidentielle : une ligne d'en-tête de plus (« Document mis à jour le … », « Modifié le … ») pousse la pastille « Validité » sur le nom du client (`quote_engine/residential/cover.py`). Défaut antérieur, non corrigé.
- `test_moteur_golden_legacy::test_render_html_for_identique_au_golden` était déjà rouge dans cet environnement avant APOD32 : à lire en CI.
- `Caddyfile` et `frontend/nginx.conf` écrivent les jetons des liens chantier dans les journaux.
- Deux comptes peuvent s'accorder l'un l'autre l'accès d'urgence ; un Administrateur peut encore désactiver un Directeur non protégé.
- `support_bundle_view` trie sur `created_at`, qui n'existe pas, et tait l'erreur.
- `resynchronisation.reconcilier` supprime des lignes sans le contrôle d'APOD30.
- D-CHL5-61 ne couvre pas Visites, « Mes activités » ni la liste des factures.
- `docs/audits/l5-chantiers/lot3/DECISIONS-2312.md` (l. 59-60) contredit D-CHL5-59 et 60 : le registre a été suivi.

## Rouges de la CI de la PR 1743 (tête 5c89c2a8da) : ce qui a été corrigé

Corrigé dans le code :

- Synthèse « Aujourd'hui » (42 requêtes au lieu de 40) : la liste d'opposition est lue une fois, d'avance, et partagée par toutes les sections. Le nombre attendu n'a pas été touché.
- Aperçu de la resynchronisation d'un calepinage : une simple lecture gardait une version du devis accepté. Elle n'en garde plus.
- Archive d'un chantier : « Aperçu » de l'attestation n'est plus offert à qui la route la refuse (même garde, même portée).
- Écart d'un accepté modifié (`_version_acceptee_modifiee`) : la copie de comparaison passe par `etude_schema.rendre_en_memoire`, aucune exemption ajoutée au registre.

Corrigé dans l'essai, le code étant juste :

- `tests_lien_whatsapp` : le technicien n'ouvre la Réception que d'un chantier où il intervient.
- `tests_ntcrm22_commission_deal` : les lignes d'essai portent un produit.
- `test_atot_revision_par_taux` : le devis modifié sur place est un accepté sans signature.
- `test_ydocf2_devis_freeze` : l'instantané est pris sur le devis relu en base.

Régénéré, parce que le changement est voulu :

- `split_dm_rev.json` : `rattacher_aval_financier_revision` (APOD41).
- `services_split_ast.json` : `book_appointment` (D-CHL5-74).
- `scission_crm` : `AppointmentSerializer` et son champ `replanifier` (D-CHL5-74), `__all__` des sélecteurs (deux lectures ajoutées), le récepteur `devis_modifie_apres_acceptation` (APOD25), donc 35 récepteurs au lieu de 34. Les autres écarts anciens de ces fichiers n'ont pas été recapturés.
- `PA4.json` : la source renommée `sortir_en_avance`.
- `docs/openapi-schema.yml`, `docs/api-contracts.md`, `carte_erp.md` : générés par leurs scripts.

Gel K10, laissé rouge : le contrat changé est `chantier_planifier_pose.json`, par le commit ebf6702f84 (ACHT1955), pour D-CHL5-55 = b (le responsable du chantier ne change plus quand on planifie la pose ; un technicien sans intervention reçoit 409). Une décision du fondateur le demande : le changement reste, l'empreinte est à relever par l'orchestrateur.

Constat, non corrigé : accepter un devis au bureau enregistre aussi une preuve de signature. Depuis a46e62892a, un devis qui en porte une est fermé à tous, Directeur compris. Les chemins « modifié après acceptation » (APOD25, APOD31, APOD41) ne servent donc qu'aux acceptés sans signature. L'ouvrir serait une décision du fondateur.

Rejoué ici sur une base créée depuis les modèles, sans rejouer les migrations. Non rejoué faute de stockage de fichiers : `apps.documents` (contrats) et trois essais de `test_alea_planification_unique`.

Gardes jouées ici : `ci_guards.py backend-lint-fast` tout vert ; `stage-names` vert sauf deux essais propres à ce poste, verts en CI sur le même code (`test_feuille_neuve_jugee_par_les_tests_de_logique_pure`, node:test interrompu ici ; `test_message_suit_le_journal_du_serveur`, PowerShell absent). `check_stages.py` a été joué sur une copie propre du dépôt.

## Défauts du relecteur, champs en base et décisions du 26/12/2026

Aucune case cochée : tout attend la CI et la preuve en direct.

### Défauts vus sur le produit réel

| Défaut | Tâche | Commit | Ce qui change |
|---|---|---|---|
| Raison de rester « Signé » perdue à la réouverture | ACHT1908 | 446591e9d0 | Elle se lit à chaque ouverture tant que le bon est au brouillon |
| « Lecture impossible » pour le Technicien | ACHT1933 | 446591e9d0 | La phrase prévue se lit, plus aucune lecture ne part en 403 |
| N1 acompte annoncé 48 000, facture à 60 000 | ACHT2004 | 7cee280a0b | Les deux montants sont montrés et le choix est demandé avant d'enregistrer (D-CHL5-81) ; sans droit sur les montants, aucun chiffre |
| N2 acompte impossible à compléter | ACHT2005 | 7cee280a0b | Date et conditions s'enregistrent sans produit ; le refus se lit près du bouton |
| N3 prix coupé | ACHT2006 | 7cee280a0b | Champ élargi |
| N4 fil « commandé » pour un brouillon | ACHT2007 | 446591e9d0, 220548321e | « Préparé » au brouillon ; « commandé », daté de l'envoi, une fois envoyé |
| N5 « Commander les manques » encore offert | ACHT2008 | 446591e9d0, 220548321e | Carte, fiche, Aujourd'hui et Matériel mènent au bon à envoyer |
| N6 conflits « — — 2026-12-25 » | ACHT2013 | 446591e9d0 | Ressource, chantiers et date en français |
| N7 numéro légal annoncé deux fois | ACHT2009 | 7cee280a0b | La question tient compte du numéro existant |
| N8 « 300000.00 MAD » | ACHT2010 | 7cee280a0b | Format maison, en DH |
| N9 « jamais supprimée » | ACHT2011 | 7cee280a0b | Phrase accordée au bouton |
| N10 titre de la fenêtre PDF | ACHT2012 | 7cee280a0b | Le titre nomme le document |

### Champs en base et décisions

| Tâche | Commit | Ce qui change | Migration |
|---|---|---|---|
| ACHT1960 | 8b802a50ea | Jour d'envoi gardé sur le bon ; le Planning dit pourquoi le matériel manque (pas commandé, préparé, en route) | achats 0012 |
| ACHT1951 (D-CHL5-51) | 6f399b6d99 | Heure de départ du dépôt, une par société, dans Paramètres | parametres 0151 |
| ACHT1984 (D-CHL5-64) | dfb95bbcfd | Panneaux et onduleurs posés : comptés sur les numéros de série relevés | installations 0149 |
| ACHT1945 (D-CHL5-45) | 55c2abf5a8 | Plus de notice dans la remise ; les numéros de série comptent | aucune |
| ACHT1405, ACHT2014 (D-CHL5-83) | 4aa60bc6d1 et le commit de ce rapport | « Étanchéité » et « Production visible » enregistrées à la Réception, reprises au procès-verbal (acte en français et en arabe, PV industriel) | installations 0150 |
| ACHT1406 point 5 (D-CHL5-77) | e655abe0d9 | La page du client salue l'entreprise par son nom | aucune |
| ACHT2015 (D-CHL5-79) | aucun | Déjà le comportement : six jours, sept si le dimanche porte un chantier ; un test serveur et un test d'écran le fixent | aucune |
| D-CHL5-78, D-CHL5-80 | aucun | Rien à construire | aucune |

Le jour d'envoi s'appelle `date_envoi` (d'abord `envoye_le`, refusé par la garde des dates : c'est un jour, pas un horodatage). La migration a changé de nom, `achats/0012_acht1960_date_envoi.py` : **une base de revue qui a déjà joué l'ancienne est à recréer, ou `migrate achats 0011` AVANT de prendre ce code**.

Aucun fichier de test neuf ne reste : ceux de la question d'émission, des constats et des messages au client sont rangés dans des modules existants (`FactureList.test.jsx`, `ChantierGateTimelineRecette.test.jsx`, `ReceptionChantier.test.jsx`, qui tient sous 2 000 lignes).

### Gel K10 (D-CHL5-82) : le changement ne vient PAS de la règle nommée

Fichier : `backend/django_core/apps/installations/contract_samples/chantier_planifier_pose.json`. Commit : ebf6702f84 (ACHT1955), pour D-CHL5-55 (dater une pose ne change plus le responsable). La règle « acte émis à l'ancien prix plus signable » (db418754f0) n'a touché à aucun des contrats gelés. Seul le texte `pourquoi` change, aucune clé :

- « qui pose la date et le technicien du chantier ET l'intervention de pose (création… » devient « qui pose la date du chantier ET l'intervention de pose avec son technicien (création… » ;
- « Le statut du chantier NE CHANGE PAS. » devient « Le statut et le technicien responsable du chantier NE CHANGENT PAS (D-CHL5-55). » ;
- ajouté : « technicien donné sans créer l'intervention → 409 ; ».

D-CHL5-82 dit d'annuler tout changement qui ne vient pas de cette règle ; mais ce texte décrit une autre décision du fondateur, déjà construite. L'annuler ferait mentir le contrat. Je n'ai touché ni au texte ni au test : à l'orchestrateur de trancher. Pour annuler le texte seul : `git checkout origin/main -- backend/django_core/apps/installations/contract_samples/chantier_planifier_pose.json`.

## Défauts lus en direct par trois relecteurs (pile 6054d5d5d2, 26/12/2026)

D1, D3, D4 et D10 du premier relecteur sont à la lane `lane/l5ch5-devis` : pas touchés ici, repris par la fusion de la branche du lot. Chaque ligne a son test, rouge sur le code d'avant. Rien n'est rejoué dans un navigateur.

| Lu en direct | Tâche | Commit | Ce qui change |
|---|---|---|---|
| Bon d'assemblage : « Câbler (retenue 750 DH) » lu par le Technicien | ACHT1959 | 457088606b | Noms d'étape, de kit et de pièce sans montant ; pareil sur la fiche SAV interne |
| « Le montant est de 1 250 », « Montant 1 250 à voir samedi » | ACHT1922 | 897e55988a | Masqués ; un repère de pièce (« Montant 1250 ») reste lisible |
| Chercher « 900 DH » confirme un montant masqué | ACHT2016 | b4c6770b92, 5c985b1c74, abd7e68a74, 03bb403acd | Liste des chantiers, SAV, recherche globale et autocomplétion ne rendent plus la ligne |
| Quantité d'un devis accepté sous le livré : reste de −2 | APOD30 | 756bcc897d | Refus qui dit le livré et quoi faire ; un reste n'est jamais négatif |
| La boîte dit que les actes émis ne changent pas | ACHT2017 | a0ebf9eaae, e4561589ab | Elle nomme ceux qui repassent en brouillon, et les signés, inchangés |
| Avoir annoncé sur la mauvaise facture, montant mal écrit | APOD41 | 36a4c8a597 | Même calcul pour l'annonce et l'avoir ; montants en DH |
| Menu « Actions » resté ouvert | ACHT2018 | 27ba6f9258, 1def1700ce | Fermé après le geste |
| k23 : stockage injoignable, l'écran dit « Réessayez » | ACHT2019 | 5a612bf91c | Les délais ne s'additionnent plus ; réponse perdue : le dossier est relu et l'écran le dit |
| Planning : « 4 positions à renseigner » avec la ville connue | ACHT1940 | f4e6f591bd | Une ville reconnue suffit |
| « Identifiants… Pas encore créés » après la création | ACHT1946 | 13e0bf91ac | La carte s'efface dès que l'accès existe |
| « Pose prévue le » verrouillé vers un onglet vide | ACHT1952 | 6f7910fac8 | Saisissable tant qu'aucune intervention de pose ne porte la date |
| « Acompte exigé » annoncé, pose enregistrée sans lui | ACHT2022 | 0ec645ed6e | Une règle partout, celle de la société ; le Directeur passe outre |
| « Planifiée par l'assistant » pour une pose à la main | ACHT2023 | bcda11c5e8 | Dit seulement quand c'est lui |
| « Prendre la photo » fermé mais d'aspect actif | ACHT2000 | ef92d73a4b | Gris quand il est fermé |
| « Autre rendez-vous » à 12:00 pour 11:00 | ACHT2026 | f1c9ce0d82 | Heure du Maroc sur tout poste ; les messages WhatsApp de visite n'écrivent que la date, rien à corriger |
| « #2672 » au Portail client | ACHT2025 | fe006d40c3 | Noms et références dans les six tableaux |
| « ×— » à l'Atelier | ACHT2021 | fe006d40c3 | Quantité requise ; la disponibilité, jamais affichée non plus, l'est |
| Z6-4 : le 29 est le raccordement et rien ne le dit | ACHT2024 | ce1ad88b1f, 67f01462f1 | « Raccordement prévu mardi 29 décembre » ; le bouton dit « Confirmer la pose du 28 déc. » ; le raccordement se lit aussi quand l'heure de la pose est promise |
| Z6-2 : motif du Directeur absent du journal du bon | (lane devis, D4) | 580c281161, fusionné avec 4f94d2cac1 | Même correctif des deux côtés, celui de la lane devis est gardé ; test sur le bon ajouté |
| Z6-1 : « son nouveau devis » sans devis | ACHT2020 | 8ae71f4fbd | La boîte dit ce qui se passera, avec ou sans devis |
| Z6-3 : « Client : 2689 → 2690 » | ACHT2020 | c7811cf461 | Noms ou références, lus à l'affichage ; les lignes du journal ne sont pas réécrites |

### Étapes de rejeu c07, c15, c18, et APOD37

Établi en lisant et en exécutant le code, sans les scripts de rejeu, absents du dépôt.

- **c07** (« Câble 30 m » invisible d'un coéquipier) : non reproduit. Deux techniciens de la même équipe voient tous deux l'arrêt et le matériel. Un technicien ajouté en renfort ponctuel, hors de l'équipe posée, ne le voit pas : règle existante de portée. À vérifier dans le rejeu : le second compte est-il bien membre de l'équipe ?
- **c15** (1er janvier jugé passé) : cause non établie. Aucun contrôle ne refuse 2027-01-01 le 26/12/2026. Piste non vérifiée : une année mal saisie par le rejeu (0027), le message ne disant pas l'année.
- **c18** (« Pose commencée ») : ce n'est pas le produit d'après le code. La phrase ne sort que d'une arrivée sur site pointée ou d'une date de pose réelle saisie, jamais d'une date prévue.
- **APOD37**, obtenir un devis expiré à l'écran : au générateur, « Date de validité » = aujourd'hui, enregistrer, envoyer le devis ; la tâche de 01:00 (heure de Casablanca) le passe « expiré » le lendemain. Un devis envoyé sans date expire après la validité de la société. L'autre moitié de la tâche (journal en panne sur l'échéancier) ne se joue pas à l'écran : aucun écran n'appelle cette route ; seul le test serveur la prouve.

### Régénéré, et pourquoi

- `docs/on-delete-financial-audit.md` : numéros de ligne seulement.
- `factureList.dialogues.html` (golden) : le menu refermé disparaît de la capture, rien d'autre.
- `split_dm_rev.json` (golden) : une empreinte, à cause des montants écrits en DH dans l'historique.
- Exemples de contrat, clés ajoutées seulement : `chantier_pret_a_poser.json` (`par_intervention`), `chantiers_planning_semaine.json` (`ville_reconnue`), `chantier_suivi_client.json` (`libelle`, `annonce`). Les cinq contrats gelés ne bougent pas ici.

## Relecteur neuf sur la pile e133d9e9fe (26/12/2026)

Commit 75ed87105d pour toutes les lignes, chacune avec son test. Rien n'est rejoué dans un navigateur.

| Lu en direct | Tâche | Ce qui change |
|---|---|---|
| R6B-1 : la tranche annoncée n'est pas facturable | ACHT2027 | L'écran cherchait une clé « intermediaire… », le devis dit « materiel ». Le serveur sert maintenant la nature de chaque tranche, l'écran la suit. « Totalité » se ferme dès qu'une facture est émise, avec la raison |
| « Votre devis est signé » sans signature (vrai) | ACHT2030 | « Accepté » partout sur la page du client (titre, étape, nouvelle) ; « signé » seulement s'il a signé en ligne |
| « La signature du client reste… » (vrai) | ACHT2017 | Phrase retirée de la boîte « Passer outre » : cette boîte ne s'ouvre jamais sur un devis que le client a signé, la phrase était donc toujours fausse. Elle n'existe nulle part ailleurs dans le code, ni dans les actes ni dans les contrats d'API |
| D2 : « Confirmer l'avoir » | APOD41 | La boîte dit le montant et la ou les factures créditées, par le calcul de l'avoir lui-même ; la réussite nomme l'avoir, son montant et sa facture |
| R6B-2 : révocation sans trace | ACHT2028 | Historique du devis et Journal, avec l'auteur |
| R6B-3 : code brut au Journal | ACHT2029 | Contenu structuré : « modifié », « renseigné » ou « vidé » ; dates à l'heure du Maroc, choix et oui / non en toutes lettres, noms de champ en français |
| Extrait coupé dans « [montant réservé » | ACHT2016 | La mention se lit entière |

Le contrat `devis_facturer.json` gagne `nature` (tranches et prochaine tranche) ; `vente_etat.json` écrit la phrase de l'avoir comme le serveur.

Trouvé par la suite serveur longue, corrigé dans la même poussée : l'auteur d'une note du SAV ne relisait plus le montant qu'il avait écrit lui-même. Le passage qui coupe les liens publics faisait perdre au texte sa marque « déjà relu pour ce lecteur », et le masque passait une seconde fois. Deux essais de la fiche chantier attendaient l'ancienne forme de la pose, sans `par_intervention` : mis à jour.

Rouges serveur de la tête 64f76d00f4 : 2 (`tests_prochaine_action`) et 4 (`tests_montants_reserves`) sont corrigés et poussés ici. 1, 3 et 5 sont laissés à `lane/l5ch5-serveur`, avec ce qui est déjà trouvé :
- 1 : `porter_quantite` (`ventes/domain/lignes.py`, D5) lit `lignes_livraison_bc` sur une ligne sans clé en base.
- 3 : deux lectures des livraisons et deux des bons de commande sur un devis qui vient d'être créé (gardes de livraison de D5 et APOD30) ; un devis sans bon de commande n'a rien de livré.
- 5 : seul `LeadActivitySerializer` a changé, voulu : il hérite de `SansJetonMixin` (D10, commit 65dd7d8daf).

Seconde liste du même relecteur :

| Lu en direct | Tâche | Ce qui change |
|---|---|---|
| Planning : « Attend l'acompte et le matériel » sans raison | ACHT2031 | La raison déjà servie s'écrit aussi quand l'acompte manque : « le matériel (commandé, en route) », « (pas encore commandé) » |
| Commercial : « Atelier » puis 403 | ACHT2032 | Menu et route suivent la garde du serveur ; rien n'est ouvert de plus |
| « Arrivée non déclarée » et « déclarée » ensemble | ACHT2033 | « Heure et position non enregistrées » sous « non déclarée » |
| « TVA % » coupé | ACHT2035 | Marges de la case réduites, au devis et à la facture ; largeur minimale de la colonne à la facture. Calculé, pas mesuré dans un navigateur |
| Clients du conflit d'un autre technicien | ACHT2034 | `conflits-affectation` suit la portée des interventions du compte |

Instantanés régénérés, changement voulu : les dix de l'écran de devis (`generator/__golden__`), pour la seule marge de la case « TVA % ».

## ACHT1983 fermé en entier (26/12/2026)

Construit, rien de coché. Plus aucun fichier du module Chantiers n'ouvre le modèle d'une autre app métier. Mesuré par la garde de `tests_carte_chantier.py`, étendue à tout le module (tests et migrations exclus) ; seul le socle reste permis (réglages, notifications, pièces jointes), comme avant.

| Endroit | Passe maintenant par | Test qui couvre le chemin |
|---|---|---|
| `views/approbation_bcf.py` | `achats.selectors.bon_commande_de` (nouveau) | `tests_fg312_approbation_bcf` |
| `views/gr_ir.py` | `achats.selectors.facture_fournisseur_de` | `tests_fg317_gr_ir` |
| `views/demande_achat.py`, fournisseur | `stock.selectors.get_fournisseur_by_id` | `tests_yproc5_da_generer_bcf` |
| `views/demande_achat.py`, SKU de l'import | `stock.selectors.produits_qs` | ajouté : `tests_acht_da_lignes`, `test_csv_sku_resolu_dans_la_seule_societe` |
| `field_services.py`, kit proposé et outil coché | `outillage/selectors.py` et `outillage/services.py` (nouveaux) | `tests_acht72_pret_outillage`, `tests_field_execution` ; ajouté : `outillage/tests.py`, `GestesDesChantiersTests` |

Au-delà des six endroits nommés, trouvés en balayant le module :

| Endroit | Passe maintenant par | Test qui couvre le chemin |
|---|---|---|
| `views/intervention.py` : choix du kit, outils déjà sortis, retour confirmé | `outillage/selectors.py`, `outillage/services.py` | `tests_acht72_pret_outillage`, `tests_field_capture` |
| `models_chantier.py`, `serializers_commissioning.py`, `services.py` : instruments de la recette | `outillage/selectors.py` | `tests_xfsm12_instrument_etalonnage`, `tests_acht44_instrument_recette_tenant`, `tests_ciq626_recette_ci`, `tests_acht73_referentiels_en_usage` |
| `services.py` : composants et séries d'un assemblage | `stock.selectors.produits_qs`, `get_produit_scoped` | `tests_xmfg2_reservation`, `tests_xmfg7_series` |
| `services.py` : emplacement « Camionnette », qui se crée s'il manque | `stock/services_emplacements.py` (nouveau, `stock/services.py` ne peut plus grossir) | `tests_ystck5_livraison_stock`, `tests_zstk8_retour_livraison` |
| `services.py` : société d'un ticket fusionné, lue par `related_model` | `sav.selectors_chantier.societe_du_ticket` (nouveau) | `tests_yserv6_annulation_interventions` |
| `views/program.py` : devis ou ticket à rattacher, lu par `related_model` | `ventes.selectors.get_devis_by_pk`, `sav.selectors.ticket_scoped` | `tests_program` ; ajouté : `CibleDuRattachementTests` |

Joués ici, sans base : `GestesDesChantiersTests`, `FrontiereDesLecturesTests`, `CibleDuRattachementTests`, 8 tests verts. **Non joués** : tous les tests avec base du tableau, l'ajout sur le SKU compris ; la CI les joue. L'égalité des réponses avant et après est lue dans le code, pas mesurée.

Régénérés par les gardes : `docs/money-fields-audit.md` et `docs/on-delete-financial-audit.md`, numéros de ligne seulement (`achats/models.py` avait bougé dans le lot).

Reste, hors du texte de la tâche : deux vues importent `BonCommandeFournisseurSerializer` de `apps.stock.serializers` (`views/installation.py`, `views/intervention.py`). C'est un format de réponse, pas un modèle.

## Tranché sans le fondateur

| Question | Option prise | Pourquoi | Revenir en arrière |
|---|---|---|---|
| D-CHL5-47 : le registre dit que le devis accepté et le reçu d'acompte restent au portail avec compte ; le code les sert, prix compris, sur le lien de suivi depuis e9f6cc0b61 | Comportement d'aujourd'hui gardé, contradiction consignée ; ACHT1947 reste ouverte | Retirer des documents déjà offerts à des clients est un changement visible ; le lien est celui de leur propre chantier | Annuler e9f6cc0b61 |
| Un devis accepté au bureau porte une preuve de signature, donc fermé à tous, Directeur compris, depuis a46e62892a | Laissé fermé | Rouvrir un devis signé est le choix le moins prudent | Exempter les preuves posées par le bureau |
| Quel mot pour un manque déjà sur un bon au brouillon | « Commande à envoyer », geste « Envoyer la commande », vers la liste des bons | Le mot dit ce qui reste à faire ; aucun envoi n'est fait d'office | Annuler 220548321e |
| Manques en partie seulement sur un brouillon | « Préparer la commande » reste offert pour le reste, avec un lien vers le bon | Sinon une partie du matériel ne serait jamais commandée | Même commit |
| Où régler l'heure du dépôt | Paramètres, section Avancé ; vide : aucune heure n'est dite | Aucune heure inventée | Vider le champ |
| Aucun numéro de série relevé | La saisie à la main du nombre posé reste possible | Sinon la consommation serait bloquée | Refuser la saisie dans `field_capture.py` |
| Chantier au sol : étanchéité du toit | Pas de « Sans objet » : on laisse vide, rien ne s'imprime au PV | Aucune donnée ne dit de façon sûre qu'un chantier est au sol | Ajouter la valeur |
| Constat fait mais non conforme | Imprimé, case vide sur l'acte, « Non » sur le PV industriel ; hors du résultat calculé | Le client lit la vérité ; le résultat des essais garde sa règle | `constats_de_la_recette` |
| « Montant du devis » d'un acompte | La tranche d'acompte de l'échéancier du devis, pas son total | C'est le montant que l'écran annonçait | `montant_devis_divergent` |
| Écart de montant gardé volontairement | La question revient à chaque enregistrement tant que les deux diffèrent | Prudent : aucun choix n'est caché | Garder le choix sur la facture (colonne) |
| Quantité sous le livré quand du matériel est revenu | Toujours refusée ; la phrase renvoie au « Retour client » de la facture, qui crédite sans changer le devis | Rien n'efface une livraison enregistrée | Annuler 756bcc897d |
| Première date de pose saisie sur la fiche, acompte exigé et non encaissé | Refusée, le Directeur passe outre avec trace ; sans effet si la société n'a pas activé la règle | C'est la règle déjà appliquée au Planning avec intervention | Annuler 0ec645ed6e |
| Anciennes lignes « planifiée par l'assistant » | Laissées telles quelles | Un journal ne se réécrit pas | — |
| Nom actuel ou nom de l'époque dans le journal | Nom actuel, « élément supprimé » si la fiche n'existe plus | Aucun nom recopié : l'effacement des données personnelles reste complet | Annuler c7811cf461 |
| Fiche disparue au Portail client | Un tiret | Un numéro n'apprend rien à l'équipe | Annuler le commit d'ACHT2025 |
| Relecture ratée après une réponse perdue | L'écran et la saisie restent, la phrase demande de recharger | Rien de saisi n'est perdu | Annuler 5a612bf91c |
| Client qui a signé sur papier au bureau | « Accepté » sur sa page : rien en base ne distingue cette signature d'un simple clic | Mieux vaut un mot en dessous que dire « signé » à tort | Annuler 75ed87105d |
| Contenu structuré au Journal | Dit « modifié », sans son contenu | Le contenu enregistré est tronqué et illisible | Annuler 75ed87105d |
| Conflit dont le Technicien n'ouvre qu'une des deux interventions | Dit, avec le nombre, sans nommer l'autre chantier | Même règle que la carte du chantier (« un autre chantier ») | Retirer `borner_conflits` de la vue |

## Notes, rien de fait (26/12/2026)

- Les textes du contrat et du PV parlent encore de « notices » (`apps/documents/contrats/textes.py`, `textes_ar.py`) alors que la remise n'en compte plus.
- « MAD » reste dans d'autres messages de paiement et de suppression, l'ancien PDF de facture et la page publique d'appel d'offres.
- `frontend/e2e/acceptation/atot4.spec.js` a été adapté et n'a pas été joué.
- Stockage injoignable à l'émission d'un acte : son contenu est figé sans logo, et le reste.
- Un stockage qui accepte la connexion puis se tait n'est pas borné (60 s) ; seul l'écran le couvre.
- « Se place dès que l'acompte est en règle » (À placer) s'affiche quel que soit le réglage de la société ; un chantier créé déjà daté n'est pas soumis à l'acompte.
- Devis modifié avec une facture au brouillon : l'excédent annoncé peut être inférieur à l'avoir émis.
- Journal, « État à une date » : cette vue montre encore les noms techniques des champs et leurs valeurs brutes.
