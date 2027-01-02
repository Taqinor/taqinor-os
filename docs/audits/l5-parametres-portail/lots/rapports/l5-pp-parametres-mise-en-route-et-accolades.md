# Première mise en route, accolades des modèles

Deux réponses du fondateur du 02/01/2027, construites et rejouées à 390 px sur la base de démonstration.

## D-PP-49 : première mise en route

Huit étapes sur l'accueil des réglages, à la place de « Il reste à régler », pour le Directeur seul (les autres : 403 au serveur, rien à l'écran).

| Règle | Test (`tests_mise_en_route.py`) |
|---|---|
| Huit étapes, dans l'ordre accepté | `test_societe_neuve_huit_etapes_dans_l_ordre` |
| Finie quand 1 à 6 sont remplies ou confirmées | `test_finie_quand_les_six_premieres…` |
| Un taux ou un préfixe choisi vaut réponse | `test_un_taux_ou_un_prefixe_choisi…` |
| Une société sans capital, sans logo… n'est pas coincée : « Continuer sans » | `test_ce_que_la_societe_n_a_pas…` |
| Directeur seul | `test_directeur_seul` |
| Rien ne bloque l'envoi | `test_ce_qui_manque_au_devis_est_dit_sans_bloquer` |

- Chaque étape ouvre son premier champ vide, curseur dedans (rejoué pour les étapes 1 à 6). Les étapes 7 et 8 ouvrent leur rubrique.
- Une confirmation est une ligne du journal des réglages, que la purge ne supprime jamais : pas de colonne neuve.
- Finie, la liste laisse la place à « Il reste à régler », qui cite encore l'ICE, l'IF ou le RC s'ils sont vides.
- TAQINOR et toute société déjà en service verront la liste tant que la TVA et la numérotation ne sont pas confirmées : deux clics, une fois.
- L'avertissement à l'envoi est demandé à Ventes : `demande-ventes-prevenir-a-l-envoi.md`.

## D-PP-50 : une accolade seule est refusée, le mot est nommé

Sous le champ : « Accolade seule ou mal fermée : « {nom ». Écrivez {nom}. » La même règle tient pour les messages WhatsApp, les modèles d'e-mail (traductions comprises), les messages des automatisations, les gabarits WhatsApp de Meta (`{{1}}` admis) et l'import de configuration. Une accolade doublée, `{{reference}}`, passait dans un e-mail et serait partie telle quelle : refusée aussi.

Les textes déjà enregistrés ne sont ni réécrits ni bloquants : on peut renommer la règle ou changer l'autre langue (`test_un_texte_deja_casse…`).

**Déjà cassés sur la base de démonstration : aucun.** Lus : 4 messages et 2 e-mails personnalisés, 6 automatisations, aucun gabarit Meta, et tous les textes d'origine. La production n'a pas été lue.

## Contrôles

- Serveur : 2 566 tests (Paramètres, Automatisations, Notifications). Restent rouges quatre tests connus, propres au poste sans migrations (`tests_ntadm41_webhook_plan` ×3, `test_makemigrations_notifications…`).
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
