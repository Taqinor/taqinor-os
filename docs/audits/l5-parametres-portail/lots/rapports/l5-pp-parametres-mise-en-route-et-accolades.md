# Première mise en route, accolades des modèles

Deux réponses du fondateur du 02/01/2027, construites et rejouées à 390 px sur la base de démonstration.

## D-PP-49 : première mise en route

Huit étapes sur l'accueil des réglages, à la place de « Il reste à régler », pour le Directeur seul (les autres : 403 au serveur, rien à l'écran).

| Règle | Test (`tests_mise_en_route.py`) |
|---|---|
| Huit étapes, dans l'ordre accepté | `test_societe_neuve_huit_etapes_dans_l_ordre` |
| Finie quand 1 à 6 sont remplies ou confirmées | `test_finie_quand_les_six_premieres…` |
| Un taux ou un préfixe choisi vaut réponse | `test_un_taux_ou_un_prefixe_choisi…` |
| Logo, RIB, téléphone et e-mail se passent | `test_logo_rib_telephone_et_email_se_passent` |
| Une mention exigée passée reste « À compléter », la liste n'est pas finie | `test_une_mention_exigee_passee_reste_a_completer` (huit champs) |
| Une mention effacée plus tard revient | `test_une_mention_effacee_plus_tard_revient` |
| Le capital n'est demandé qu'aux formes qui en ont un | `test_le_capital_n_est_demande_qu_aux_formes_qui_en_ont` |
| Directeur seul | `test_directeur_seul` |
| Rien ne bloque l'envoi | `test_ce_qui_manque_au_devis_est_dit_sans_bloquer` |

- Chaque étape ouvre son premier champ vide, curseur dedans (rejoué pour les étapes 1 à 6). Les étapes 7 et 8 ouvrent leur rubrique.
- Une confirmation est une ligne du journal des réglages, que la purge ne supprime jamais : pas de colonne neuve.
- Finie, la liste laisse la place à « Il reste à régler », qui cite encore l'ICE, l'IF ou le RC s'ils sont vides.
- TAQINOR et toute société déjà en service verront la liste tant que la TVA et la numérotation ne sont pas confirmées : deux clics, une fois.
- L'avertissement à l'envoi est demandé à Ventes : `demande-ventes-prevenir-a-l-envoi.md`.

### D-PP-51 : ce que « Continuer sans » permet

« Continuer sans » est gardé (décision du fondateur, 02/01/2027) : téléphone, e-mail, logo et RIB se passent ; nom, adresse et mentions légales, non. Un tiret, « N/A » ou un signe invisible ne remplit rien, et toute forme juridique doit dire son capital, sauf celles qui n'en ont pas (auto-entrepreneur, personne physique, entreprise individuelle, profession libérale, association, fondation, GIE). Devis et facture ci-dessous ont été réellement produits en PDF, champ par champ vidé, puis leur texte relu (devis résidentiel 3 pages, devis une page, devis commercial 3 pages, facture).

| Étape | Se passe ? | Si elle est passée, le devis | La facture |
|---|---|---|---|
| 1. Identité : téléphone, e-mail | oui, faite pour de bon | pied de page avec le nom seul ; aucun moyen de joindre la société | sans téléphone ni e-mail |
| 1. Identité : nom, adresse | reste « À compléter » | l'adresse ne paraît que sur le devis une page | sans adresse |
| 2. Mentions légales : ICE, IF, RC, patente, forme juridique, capital | reste « À compléter » | 3 pages : ni forme, ni capital, ni RC, ni ICE ; une page : en plus ni IF ni patente | aucune mention légale |
| 3. Logo | oui | la place du logo, en haut, reste vide : le nom n'est qu'en pied de page ; jamais le logo TAQINOR | nom en haut à droite |
| 4. TVA | « C'est bon » : accepte 20 % et 10 % | ces taux | ces taux |
| 5. RIB : RIB, banque | oui | rien ne change, le devis n'imprime pas le RIB | sans RIB ni banque |
| 6. Numérotation | « C'est bon » : accepte DEV et FAC | ces préfixes | ces préfixes |
| 7. Textes, 8. Envoi des e-mails | rien à passer : pour information | rien | rien |

- Aucune ligne vide, aucun « à compléter » n'est imprimé : le champ absent disparaît. L'avertissement existe seulement dans les réglages ; celui au moment de l'envoi est demandé à Ventes.
- Le devis 3 pages n'imprime jamais l'IF ni la patente, même remplis (le devis une page et la facture, oui). À trancher par Ventes si le devis doit les porter.
- Après « Continuer sans », l'étape 2 passe sous « À compléter », en rouge, avec ce qui manque et sans second bouton. Elle y reste, même après rechargement, jusqu'à ce que les champs soient remplis. Capture : `captures-mise-en-route/mentions-passees.webp`.
- Forme juridique vide : le capital est demandé. Auto-entrepreneur ou personne physique : non.
- Source de la liste : la demande du bureau. Une recherche a confirmé l'ICE (CGI art. 145) et, pour une SARL, le capital, le siège et le RC sur les factures (loi 5-96). Elle n'a pas permis de relire le texte officiel pour l'IF et la patente, et une source dit qu'aucune liste fixe n'existe pour les devis : l'écran dit donc « Obligatoire sur vos factures ».

## D-PP-50 : une accolade seule est refusée, le mot est nommé

Sous le champ : « Accolade seule ou mal fermée : « {nom ». Écrivez {nom}. » La même règle tient pour les messages WhatsApp, les modèles d'e-mail (traductions comprises), les messages des automatisations, les gabarits WhatsApp de Meta (`{{1}}` admis) et l'import de configuration. Une accolade doublée, `{{reference}}`, passait dans un e-mail et serait partie telle quelle : refusée aussi.

Les textes déjà enregistrés ne sont ni réécrits ni bloquants : on peut renommer la règle ou changer l'autre langue (`test_un_texte_deja_casse…`).

**Déjà cassés sur la base de démonstration : aucun.** Lus : 4 messages et 2 e-mails personnalisés, 6 automatisations, aucun gabarit Meta, et tous les textes d'origine. La production n'a pas été lue.

## Contrôles

- Serveur : 2 569 tests (Paramètres, Automatisations, Notifications). Restent rouges quatre tests connus, propres au poste sans migrations (`tests_ntadm41_webhook_plan` ×3, `test_makemigrations_notifications…`).
- Écran : 1 076 tests (Paramètres, Approbations), tous verts.
- Gardes rouges qui viennent de la base commune, à régler par leurs propriétaires :

| Garde | Fichier |
|---|---|
| propriété | `frontend/client.html`, `frontend/src/client.jsx` sans propriétaire |
| écrans atteignables | `features/lien/entree/HorsDuClient.jsx` et un autre écran de `lien` |
| regex sur code source | `features/lien/entree/AppliClient.test.jsx` |
| liste lue sur la page 1 | `features/portail/client/PortailClientDevis.jsx:135` |
| erreur avalée | `features/taches/horsligne/captureQueue.js` |
| attente fixe | `e2e/taches-agenda.spec.js:71` |
| « Nouveau fichier car » | huit tests neufs de `taches`, `lien`, `portail` |
| ligne de plus de 120 signes | `installations/photos_client.py:294`, `portail/tests/test_securite_liens.py:203` et `:225` |
