# Lot 4, écrans : tâches ouvertes et écarts du verdict 1

Branche `lane/l5ch4c-ecrans`, partie de `42a4922390`, lot `dev-l5-chantiers-lot4-final` replié cinq fois (la dernière à `443d980ed8`). Aucune PR, aucune case cochée, aucune migration.

Mesures faites en rendu local avec des données d'essai, jamais sur la pile réelle. Les tests serveur qui demandent une base sont écrits mais **non joués** : `tests_journee_terrain`, `tests_prochaine_action`.

## Les trois ajouts du rejeu 1

| Point | État | SHA |
|---|---|---|
| Titre de la page client (rouge vitest, `SuiviClient.test.jsx`) | RÉGLÉ. La page publique pose seule le titre (`client/titreOnglet.js`) ; le composant du suivi n'y touche plus. Lien refusé, panne, chargement : titre neutre, sans marque (D-CHL5-16). Je n'ai pas reproduit le rouge de la CI ici : la cause (deux poseurs de titre) est supprimée, le vert de la CI reste à constater | `3b6d6c7a83` |
| Une heure d'écart entre écrans | RÉGLÉ. « Tout est à jour » : `c082029c27`. Tous les autres lecteurs d'un instant : `3b6d6c7a83` : historique de l'intervention, signature du client, page « en route », Suivi GPS, « demande de ce matin » du Matériel, bandeau hors ligne, préchargement du matin, historique du chantier, actes et leur page publique, fil commun (`ChatterTimeline`). Un navigateur dont la base de fuseaux est ancienne lit maintenant la même heure partout | `c082029c27`, `3b6d6c7a83` |
| « Il me manque du matériel » perdu au rechargement | RÉGLÉ. Le serveur ne servait rien. Clé ajoutée sur chaque arrêt de Ma journée : `demande_materiel` = {designation, quantite, autres}, la demande que CE compte a envoyée pour ce chantier et qui attend une décision. Une requête pour toute la journée, aucun prix. Elle disparaît quand la demande est approuvée, refusée ou archivée | `3b6d6c7a83` |

Le fil commun et `dateHeureSociete` servent aussi au CRM : même correction, visible seulement sur un navigateur à base ancienne. Les autres écrans du CRM qui nomment « Africa/Casablanca » en dur ne sont pas touchés.

## Suite : tableau à jour

| Tâche ou point | CONSTRUIT (SHA, test) | OUVERT | ATTEND REDA |
|---|---|---|---|
| S1, réserve modifiée après le PV signé | `fac1ba6164`, `ReceptionChantier.test.jsx` avec le vrai intercepteur : « Modifier » au Directeur seul (clé servie `pv_signe`), refus lisible, texte tapé gardé, « Annuler » sans message. Le dialogue du Directeur dit la phrase du serveur : `395a42acaa`, `axiosRefreshRace.test.mjs` | | |
| M2, réserve bloquante après la réception définitive | Déjà construit ; tests `98b31ab831`. Un refus à la création n'est plus dit deux fois | | |
| M1, déplacement partiel refusé | `19eefbf12f`, `PlanificationPage.report.test.jsx` : la raison est dite, la fenêtre relit les jours, le second envoi les porte tous | | |
| F, « client opposé » dans l'historique d'un acte | Déjà lisible en entier dans l'historique et le fil ; le masque des montants laisse la phrase (48 variantes) | | |
| Contrôle « 5 sur 6 » vert avec un essai refusé | `3aee4846e3` : plus vert, l'essai refusé est nommé | | |
| « À placer » à 5 équipes | `1ea1a95a50`, `PlanificationPage.aPlacer.test.jsx` | | |
| Photo après « Fin de journée » | Gardée : le serveur l'accepte et le bilan s'en sert. Test `d88b5e2c7c` | | |
| Réception, « fini à HH:MM » | | | Aucune heure n'est enregistrée : il faut un champ, donc une migration |
| Réception, sujets du contrôle | | « Chantier nettoyé » servable depuis la photo de fin de journée | Étanchéité et production visible par le client : aucun champ, donc une migration |
| ACHT1932 | `59432ae003`, `9e2b04a6b0`, `InterventionPublicPages.test.jsx`, `test_nginx_cache_control.py` : aucun lien public ne montre « ERP » ; l'aperçu d'un suivi dit « Suivi de votre installation » | Le nom de la société dans l'aperçu WhatsApp : la page doit être produite par le serveur. Règle nginx lue par les tests, jamais jouée sur un vrai nginx | Question déjà posée, sans réponse |
| ACTR30, 45 à 49, 70 à 77 | Relues clause par clause, complètes : `f7834f7df2`, `ba9fa3a104`, `93d882e858`, `e96f5b6198`, `efe092301f`, `6b68d3c656`, `2774935c8c`, `6c72bcd4d7`, `01d834b589`, `8f17806f00`, `dea8bf5485`, `0ffaa58b29`, `d945eff4e2`, `58b9026537`. Ajout `9e2b04a6b0` : un acte modifié ailleurs se relit derrière la fenêtre de signature (`ContratsChantier.test.jsx`) | | |
| ACTR31 à 44, 60 à 66, 90 ; APOD14, 21, 22 | Serveur ; aucune donnée servie n'est ignorée par l'écran | | |
| APOD11, 12, 13 (écran), 77 | Complètes : `46b8da99f1`, `f27a01bcf0`, `46b4b0ade6`, `c06166e73c` | APOD76 (montrer « modifié le… » au client) est citée par D-APOD-3 mais n'a aucune ligne dans les plans | |
| APOD17 | Partiel `60486e976e` | Ne pas cocher : les bancs portent encore l'ancien droit, à retirer après APOD1 et APOD2 | |
| ACHT1508 | Complète `673e49e967` | Preuve en direct : signer puis rouvrir la Réception | |
| ACHT1980, 1981 | Complètes, rejeu à faire | | |

## Verdicts du tour 1

| Point | État | SHA |
|---|---|---|
| L4-FIN-1 pied de Fin de journée | RÉGLÉ : ligne 44 → 26 px, p
### Tour 2, fidélité : écart par écart

Numéros des fichiers `verdicts-2/`. Les SHA sont ceux de la branche.

| Écran, n° | Écart du tour 2 | État |
|---|---|---|
| Aujourd'hui 1 | « En route · attendue depuis » sur une 3e ligne | OUVERT : cas d'une équipe en retard, absent de la maquette ; la phrase est vraie |
| Aujourd'hui 2 | « 2 points à faire » au lieu du détail | OUVERT : l'heure et le nom de ces points ne sont pas servis à cet écran |
| Aujourd'hui 3 | « ↓ 3 lignes plus bas », puis une bande vide | OUVERT : vient du nombre de lignes des données d'essai |
| Aujourd'hui 4 | « 4 à régler » en plus | OUVERT, gardé : c'est lui qui rend le total du bandeau juste |
| Tous les chantiers 1 | « … DH à encaisser » dans chaque colonne | OUVERT : conséquence d'ACHT1530, la maquette l'écrit dès qu'un montant est dû |
| Tous les chantiers 2 | Types longs | ATTEND REDA (D-CHL5-49) |
| Tous les chantiers 3 | Lien « Tableau complet » | ATTEND REDA (D-CHL5-50) |
| Tous les chantiers 4 | Vert, graisse 600 | FERMÉ (`cc237f0c28`) |
| Fiche | Aucun écart | |
| Matériel 1 et 3 | Six tuiles de jours plus serrées ; pastille sur la liste | OUVERT : six jours et onze lignes dans les données, cinq et moins dans la maquette |
| Matériel 2 | Ligne « Dossier réseau (loi 82-21) » | OUVERT, gardé : avertissement voulu |
| Page du client 1 | Montant de l'acompte | ATTEND REDA (D-CHL5-47) |
| Page du client 2 | « Garanties et notices » | ATTEND REDA (D-CHL5-48) |
| Page du client 3 | Photos sur leur propre ligne | ATTEND REDA (D-CHL5-59) |
| Page du client 4 | « votre conseillère » | FERMÉ (`ef1f9f4d4d`). Le poste du commercial doit être rempli dans le semis |
| Page du client, chantier 70 | « Bonjour, » sans nom | FERMÉ (`78001b289a`) |
| Planning 1 | Ciel et température | ATTEND REDA (D-CHL5-40) |
| Planning 2 | Charge, lignes en retrait | FERMÉ (`64b4e2f3e4`) |
| Planning 3 | « À placer » coupé | FERMÉ (`4c9d8615b9`) sur la semaine du 21 : 4 cartes entières. Semaine plus chargée : « + 1 autre à voir plus bas » |
| Planning 4 | Sous-titre | FERMÉ (`6c06360310`) |
| Planning 5 | Raison de la proposition | FERMÉ pour le matériel (`4bf8fade3f`). OUVERT pour « Sec à Fès » : la prévision du jour proposé n'est pas servie |
| Planning 6 | Deux boutons en trop | FERMÉ (`6c06360310`) : l'indisponibilité est dans « Autres vues ». « Autres vues » reste : seul accès aux anciennes vues du Planning |
| Planning 7 | « Le client n'est pas prévenu automatiquement » | OUVERT, gardé : c'est exact |
| Planning 8 | Icône d'agenda, « Conflit », « * météo de la ville » | OUVERT, gardés : l'icône est le seul changement de date sans glisser ; la légende et l'astérisque expliquent ce qui est affiché |
| Planning, carte de conflit | 240 px pour 232 | FERMÉ (`6dd12a3af4`) : 232 avec un conflit, 230 avec deux |
| Planning, cartes Congé et Proposé | 76 et 96 px pour 86 | FERMÉ (`14843ac055`, `6dd12a3af4`) : 86 et 87. À 5 équipes avec un conflit, Congé reste à 76 pour garder la 5e équipe à l'écran |
| Planning, barre d'une pose coupée en quatre | Régression du tour 2 | FERMÉ (`db01080fe4`) |
| Réception 1 | Garanties « à renseigner » | FERMÉ (`29c5272e5c`) |
| Réception 2 | Liste coupée, bande vide | FERMÉ (`c87644fb37`) : « Encore 3 pièces plus bas » |
| Réception 3 | Deux comptes | FERMÉ (`3fa175a127`) |
| Réception 4 | Constats du client | FERMÉ pour quatre constats prouvés (`80e209ea6b`). ATTEND REDA pour étanchéité, alignement et production visible : aucun champ, donc une migration |
| Réception 5 | « fini à 11:52 » | ATTEND REDA : aucune heure de fin d'essai enregistrée, donc une migration |
| Réception 6 | Trois boutons par réserve | FERMÉ (`cb84919f98`) |
| Réception 7 | « Dicter » | ATTEND REDA (D-CHL5-42) |
| Réception 8 | « Le client est prévenu quand elle est levée » | ATTEND REDA (D-CHL5-43) |
| Réception 9 | « Créer maintenant » | ATTEND REDA (D-CHL5-46) |
| Réception 10 | Envoi du dossier par WhatsApp | ATTEND REDA (D-CHL5-44) |
| Réception 11 | Deux liens en trop | FERMÉ (`2d3338e06e`, `c87644fb37`) |
| Fin de journée 1, 3, 4 | Check-list, libellés, bandeau hors ligne | FERMÉ (`e15741c1b0`) |
| Fin de journée 2 | « 148 sur 216 posés » | FERMÉ autant que vrai (`e15741c1b0`) : « 148 séries relevées sur 216 », aucun total de panneaux posés n'est servi |
| Sur le toit | Aucun écart | |
| Ma journée 1 | Pastille d'envoi | FERMÉ (`0c80fa8692`) |
| Ma journée 2 | « Départ du dépôt » | ATTEND REDA (D-CHL5-51) |
| Ma journée 3 | « Suivi actif » | ATTEND REDA (D-CHL5-54) |

### Rejeu 2 et règles du serveur arrivées depuis

| Point | État |
|---|---|
| Nom technique dans un refus | FERMÉ (`fd5ef61f96`) : tout écran qui passe par l'aide commune écrit « Date de pose : … » ; clé inconnue, la phrase seule. Le Planning le faisait déjà. Le bouton reste actif sous l'avis jaune : l'avis prévient, le serveur juge |
| Codes dans l'historique d'intervention | FERMÉ à l'écran (`2a506ab6b0`), y compris les lignes déjà enregistrées : libellé servi par `photos/`, sinon la clé en mots. Une ligne déjà en clair n'est pas touchée : la correction du serveur s'ajoute sans conflit. Même règle dans la confirmation de suppression d'une photo |
| Aperçu « Aucun document » | FERMÉ (`5733b24dcc`) : clé additive `documents_sans_lien`, au bureau seul. Lien pas encore créé : pièces nommées, sans adresse. Compte sans les montants : une phrase, ni nom ni date. Lien éteint : rien n'est promis. La page du client ne change pas |
| Quitus redevenu brouillon | FERMÉ (`b92f767ed5`) : la carte dit que la version émise ne vaut plus ; la raison est la phrase du serveur (reste dû). Vaut aussi pour les autres actes rouverts |
| Acte signé qui demande un avenant | Déjà juste : prochaine action et raison lues, aucun bouton. Test ajouté (`b92f767ed5`) |
| Réserve d'un chantier annulé ou close | Déjà juste : « Modifier » n'existe que dans la Réception, absent pour l'équipe si le chantier est annulé, la réserve levée ou retirée, ou le PV signé ; le Directeur le garde, avec le passe-outre du serveur |

Mesures du Planning faites sur un banc local avec les chiffres du verdict, pas sur la vraie pile.
age 861 → 844 px, le pied ne couvre plus rien | `0440fad283` |
| L4-PLA-1 cadre rouge couvert | RÉGLÉ : le cadre nomme les deux chantiers | `1da10ebe6c` |
| L4-PLA-2 « Proposé… » | RÉGLÉ : sous le nom de l'équipe | `1da10ebe6c` |
| L4-PLA-3, PLA6-M1 ville de la météo | RÉGLÉ : lue en entier, même à 7 colonnes | `1da10ebe6c` |
| Hauteurs des cartes du Planning | RÉGLÉ à 1440 × 900, 3 équipes : tout à 4 px au plus de la maquette | `5bce908ae9` |
| F1 « À placer » coupé | RÉGLÉ à 3 équipes. RÉGLÉ à 5 équipes avec un conflit : 5 cartes entières. Avec deux conflits, 3 cartes et un bouton « + 2 autres à voir plus bas » ; tout montrer demanderait 74 px que l'écran n'a pas | `1da10ebe6c`, `1ea1a95a50` |
| L4-X-1 une seule heure | RÉGLÉ | `c082029c27`, `3b6d6c7a83` |
| L4-FIC-1 409 du client opposé | RÉGLÉ : l'écran lit le refus servi avant de proposer WhatsApp, sans message d'erreur en arrière-plan. Origine déduite du code (Aujourd'hui), à revoir au rejeu | `35c9062c14`, `acdf0fcfcc` |
| Phrase sous l'action de la fiche | RÉGLÉ (serveur : `prochaine_action.py`) | `a8ba185fed` |
| T12-AU-4 | RÉGLÉ : lignes entières, « 1 ligne plus bas » | `0b1ecfacdd` |
| PC5-05 titre de la page client avant le chargement | RÉGLÉ sur la page du suivi | `2d62397240` |
| Réception, 7 lignes au lieu de 6 | RÉGLÉ : 6 lignes de 57 px | `deb91c4e80`, `33ac3416d6` |
| Réception, « 12,000 Ω » et en-tête | RÉGLÉ, sauf « fini à HH:MM » : ATTEND REDA, aucune heure de fin n'est enregistrée (voir le tableau de suite) | `e9e2e2b6c8`, `10ce28e253` |
| Réception, sujets du contrôle | ATTEND REDA (voir le tableau de suite) | |
| Page du client, 360 px | RÉGLÉ : pastille entière à 390, 360 et 320 px pour les 7 étapes ; trait continu, date jamais coupée ; page type 755 → 740 px. Une page plus remplie défile encore | `148bb12057`, `1438f03699`, `823dcebaed`, `1247215582`, `cc329efe7b` |

Deux choix du Planning relus contre la maquette, gardés : la carte étirée se coupe au jour du conflit (la maquette isole ce jour dans son cadre rouge) ; « Proposé… » passe sous le nom de l'équipe seulement pour une date hors de la semaine, cas que la maquette ne dessine pas.

## Tâches du plan

| Tâche | État | SHA |
|---|---|---|
| ACHT1401, 1402, 1404, 1405, 1406, 1408 | Les écarts nommés sont traités ci-dessus et ci-dessous ; le verdict FIDÈLE ou PROCHE revient à un relecteur neuf | |
| ACHT1429 | RÉGLÉ : le guide attend la fermeture de l'accueil | `fa06cbc39c` |
| ACHT1508 | Déjà construite sur la branche | |
| ACHT1916 | RÉGLÉ pour C5-4, C10-2, C10-3. C10-1 livré par le lot (`97a2d2ab0f`) | `e9cb381fa0`, `96ab4913c8`, `08ac2efca6` |
| ACHT1917 | RÉGLÉ | `f35f0a420e`, `573be353e0`, `5a40f97b10` |
| ACHT1918 | RÉGLÉ, sauf : renvoi automatique (une saisie sortie de la file a pu être abandonnée, la dire faite serait faux) ; T5-TOIT-4 attend Reda | `37b19f1163`, `1e3c42abcc`, `c36b8faf4e`, `52a45a288e` |
| ACHT1925 | RÉGLÉ | `ed9d3cdd72`, `e95f8d3df8`, `7d32fc4640`, `47465032ab`, `fac140e0a2` |
| ACHT1926 | Écran déjà construit | |
| ACHT1929 | RÉGLÉ : « Cette étape est bloquée ». Les trois messages du serveur qui disaient encore « gate » aussi | `f724dcdf16`, `59432ae003` |
| ACHT1931 | RÉGLÉ. Raison du refus déjà construite ; titre dégagé. **Effet dans tout l'ERP** : 20 px de marge en haut des fenêtres et volets qui gardent la marge du kit | `dfeaece79a`, `38294da4bc` |
| ACHT1932 | Voir le tableau de suite | `ce2439c499`, `a5e0c80908` |
| ACHT1935 | RÉGLÉ : le lot a livré le déplacement en une fois (`3a047cad83`). Un jour refusé laisse tout en place et la raison se lit. Mon texte « jours restés » n'a plus d'objet, retiré à la fusion ; reste ce qui sert encore : si l'équipe ou le raccordement n'a pas suivi, le bandeau le redit une fois la fenêtre fermée | `dd961fc99f` |
| ACHT1964 | Déjà construite | `ac989b52f5`, `bf6c0e1146` |
| ACHT1968 | RÉGLÉ | `ea2b403d00`, `97f4e738bf`, `d4533b705a` |
| ACHT1970 | RÉGLÉ : l'écran lit `etapes_offertes` | `e62ba77d72` |
| ACHT1972 | RÉGLÉ : « Modifier » sur une réserve, texte et photo, chaîne prouvée | `2bac699f49` |
| ACHT1973 | Déjà construite, sans migration | `9b24ccaf66`, `6bafc87a1f` |
| ACHT1974 | RÉGLÉ | `dad3261237`, `d253cbb142`, `c61e2029ed`, `b0c23c6874`, `85fb168e5f`, `712365584f` |
| ACHT1977 | RÉGLÉ | `1943df97d9` |
| ACHT1978 | RÉGLÉ | `21764aea56`, `05f1e22aa5` |
| ACHT1980 | Déjà construite | `76f4d2e955`, `18d1d96c99`, `8347583938`, `20dc6c73b7` |
| ACHT1981 | Déjà construite | `e546980363`, `2bf78cb4e1` |
| ACHT1982 | RÉGLÉ à l'écran | `06d8e88ce9` |
| ACHT1959 | Aucune ligne ouverte à ce numéro dans les deux plans | |
| Refus dits deux fois sur le téléphone | RÉGLÉ : une seule phrase, sans nom de champ technique | `6f4b8e603c` |
| ACHT1910, 1911, 1923, 1924, 1927, 1961, 1966, 1967, 1971, 1976, 1979, 1983, 1533, 1908 | Côté serveur, hors de cette demande (plusieurs livrées par le lot depuis) | |
| ACHT1999 | Acceptation en direct, à jouer par l'orchestrateur | |
| ACHT1940 à 1955, 1962, 1963, 1965, 1975 | Attendent une décision de Reda, non touchées | |

## Trois incohérences de données : la cause, sans correction

- **Chantier 69, 6,6 ou 6,96 kWc.** Le PDF additionne les lignes du devis (12 × 550 W = 6,6). Le chantier garde la puissance écrite dans l'étude du devis à sa création (6,96 = 12 × 580 W). Très probablement le semis ; pour le confirmer, lire `etude_params` de ce devis dans la base de la pile. Risque réel vu au passage : sans puissance dans l'étude, `services._puissance_from` prend la puissance **souhaitée** du prospect et l'enregistre comme installée.
- **Chantier 75, posé le 25 ou le 17.** Passer à « Installé » sans date de pose inscrit la date du jour, et le fil la garde. La fiche écarte cette date automatique et montre le 17 saisi. Peut arriver sur un vrai chantier.
- **Chantier 74, « entre 9 h et 10 h » à 10 h 30.** Pas un défaut : l'horloge figée à 10 h 30 vaut 9 h 30 au Maroc.

## Les cinq fichiers de test neufs

| Fichier | Ce qui le justifie | Pourquoi un fichier séparé |
|---|---|---|
| `InterventionLecteurSon.test.jsx` | P410-01 du rejeu P4 (`5b44b702d1`). **Aucune tâche ACHT de ce nom dans les deux plans** : à rattacher | Composant neuf |
| `InterventionLiensPublicsPanel.test.jsx` | ACHT1978 (P48-02, `21764aea56`) | Le panneau n'avait aucun test ; il simule sa propre API |
| `InstallationDetail.passeOutreMotif.test.jsx` | Décision de Reda du 25/12, motif facultatif (`c68aca9adf`). Écrit par une autre session : tâche à confirmer par elle, APOD16 est la plus proche | Garde le vrai client HTTP et son intercepteur, que les autres tests de la fiche remplacent par un double |
| `nomsAffiches.test.jsx` | ACHT1503, décision D-CHL5-25 (`5cd51091fa`) | Teste la liste de choix commune, pas une page |
| `kanbanAffectation.test.jsx` | ACHT1503, décision D-CHL5-25 (`82b350b5fd`) | Composant commun de `ui/`, sans test avant |

`check_test_placement` les refuse tant qu'aucune tâche cochée ne cite leur chemin avec « Nouveau fichier car : ».

## Vu, laissé hors de cette demande

- Rejeu 1, défauts 1, 3 et 4 : traités par le lot (`7d340377c0`, `4336d07b54`), non refaits ici.
- Aujourd'hui lit la fiche entière d'un chantier pour savoir si son client accepte le contact, une lecture par bouton « message ». Le servir dans la ligne serait plus léger.

## Contrôles

- Dernière passe : `vitest` des écrans touchés 2 400 sur 2 400 ; les 4 tests d'écran neufs et celui de l'aide des refus échouent sur l'ancien code ; tests serveur sans base 220, dont une seule erreur de chargement déjà connue (`tests_xmfg18_revision_kit`, module absent du poste) ; `lint-imports` 22 sur 22 ; `eslint`, `check_forme_code`, `check_api_shapes`, `check_choices_declares`, `check_ownership` OK. Tests avec base non joués ici.

- `npx vitest run`, écran entier, après la dernière fusion : 16 768 sur 16 768 (1 172 fichiers). Le dossier des écrans rejoué à l'heure de Tokyo : 208 sur 208.
- `node --test` : 4 768 réussis sur 4 771, 0 échec, 3 non exécutés. `eslint src` : aucun refus.
- `lint-imports` 22 sur 22, `compileall`, `flake8` à 120, `check_forme_code` et 16 autres gardes : OK.
- `demandes_du_compte` : requête compilée et résultat vérifié sans base ; son test avec base reste à jouer en CI.

Les deux rouges du lot vus au premier passage (gel de `acte_public.json`, ancre d'ACTR40) ont disparu à la fusion. Reste `check_test_placement` : treize fichiers de test neufs, les cinq ci-dessus et huit du serveur, à citer au cochage.
