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
| Réception 11 | Deux liens en trop | GARDÉS, voir « Dernière passe » (`2d3338e06e`, `c87644fb37` les ont seulement rangés) |
| Fin de journée 1, 3, 4 | Check-list, libellés, bandeau hors ligne | FERMÉ (`e15741c1b0`) |
| Fin de journée 2 | « 148 sur 216 posés » | FERMÉ autant que vrai (`e15741c1b0`) : « 148 séries relevées sur 216 », aucun total de panneaux posés n'est servi |
| Sur le toit | Aucun écart | |
| Ma journée 1 | Pastille d'envoi | FERMÉ (`0c80fa8692`) |
| Ma journée 2 | « Départ du dépôt » | ATTEND REDA (D-CHL5-51) |
| Ma journée 3 | « Suivi actif » | ATTEND REDA (D-CHL5-54) |

### Rejeu 2 et règles du serveur arrivées depuis

| Point | État |
|---|---|
| Nom technique dans un refus | FERMÉ par la session serveur (`1e4c4b868b`) : une règle unique dans `apiError.js`. Ma version, faite en même temps, est retirée. Le bouton reste actif sous l'avis jaune : l'avis prévient, le serveur juge |
| Codes dans l'historique d'intervention | FERMÉ par la session serveur (`086307dd57`), lignes déjà enregistrées comprises ; ma version est retirée. Reste de moi (`2a506ab6b0`) : la confirmation de suppression d'une photo dit « Chantier nettoyé », jamais sa clé |
| Aperçu « Aucun document » | FERMÉ par la session serveur (`086307dd57`) : pièce nommée et datée, « Sur la page du client », sans lien. Ma version est retirée. À savoir : un compte sans les prix lit maintenant le nom et la date du reçu d'acompte, jamais le montant |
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

### Dernière passe, après le verdict final

`64cd43ba8b` et le commit qui porte cette page. Mesures au banc local (réponses simulées), jamais sur la pile réelle.

| Point | Avant | Après | Sort |
|---|---|---|---|
| Réception, compte | « 6 sur 6 » vert au-dessus de deux lignes « À renseigner » | « 4 constats sur 6, 2 à renseigner », ni vert ni « Fait » tant qu'il manque une ligne ; la signature n'est pas bloquée pour autant | FERMÉ |
| Réception, « essais du … » | à côté des constats du client | seulement dans « Voir les essais » | FERMÉ |
| Réception, liens en trop | « Voir le procès-verbal », « Générer le pack de remise », « Voir les essais » | inchangés : seul moyen de lire ce qu'on signe, de créer le pack, et de voir la feuille d'essais | GARDÉS |
| Aujourd'hui, bande vide | jusqu'à une ligne de vide sous la liste | la place se partage entre les lignes entières, la dernière finit au bas du cadre | FERMÉ |
| Ma journée, forme serrée | 55 px blancs | 9 px, l'écart ordinaire avant le bouton | FERMÉ |
| Ma journée, noms d'articles longs | 2e ligne « À charger » sous le bouton | l'écran se resserre de lui-même, les deux lignes se lisent (390×844) | FERMÉ |
| Ma journée, plus de lignes que d'écran | une ligne coupée par le bouton | la dernière ligne visible finit au bouton, et « ↓ 1 ligne plus bas » le dit | FERMÉ |
| Chantiers, « Matériel à commander » | 2 lignes, pied 41 px | 1 ligne, 33 px à 1440 | FERMÉ à 1440 ; encore 2 lignes à 1280, la colonne est plus étroite que le texte |
| Page du client, documents | lignes de 48 px | 44 px, comme la maquette | FERMÉ ; il reste 4 px dus au bloc « Dernières nouvelles » |
| Planning, carte de conflit | 230 px, semaine du 21 | 196 px ; 213 px avec le remède le plus long | FERMÉ |
| Planning, « À placer » semaine du 21 | aide hors de vue, 5e carte au ras du bord | cinq cartes entières et l'aide visible | FERMÉ ; avec le remède le plus long et cinq lignes de charge, la 5e carte passe à moitié sous l'aide, et le défilement la montre |

| ACHT1931, test du Calendrier | le refus d'absence portait un `code: 'absence'` et une phrase que le serveur n'envoie pas | corps recopiés de `calendar_reschedule` ; passe-outre joué par le Calendrier (« Annuler » et « Passer outre ») | FERMÉ côté écran |
| ACHT1931, tests du serveur | | existent : `tests_calendar.py::test_gel_de_statut_jamais_une_impasse_pour_le_directeur`, `tests_droits_par_profil.py::test_t5_6_agenda_par_sa_route` (acompte) | MANQUE : le passe-outre du Directeur sur une ABSENCE par le Calendrier ; `test_glisser_la_pose_sur_une_absence_refuse_et_annule_tout` ne joue que le refus |
| APOD12, « Marquer réceptionné » | le refus restait après « Annuler » | il s'efface | FERMÉ ; même correction au Calendrier |
| Rejeu final P3, clôture | aucun avertissement | « Il reste X DH à encaisser sur ce chantier. » dans la fenêtre (tableau et fiche), sans bloquer ; rien pour qui n'a pas droit aux montants | FERMÉ, lu sur la route `argent/` de la fiche : la clé de la transition n'était pas servie |
| ACTR76, bulle au survol | un bouton désactivé ignore la souris | la raison paraît au survol, sur les deux boutons voisins | FERMÉ |
| Trois fichiers de test rattachés à tort à ACHT1982 | `InterventionLecteurSon`, `nomsAffiches`, `kanbanAffectation` | repliés dans `InterventionCapturePanels.wir210` et `KanbanView.vx192`, fichiers supprimés | FERMÉ |

Tests ajoutés dans les fichiers existants : `ReceptionChantier`, `AujourdhuiChantiers`, `MaJourneePage.tour4`, `KanbanView.vx192`, `SuiviClient`, `PlanificationPage.grille`, `PlanificationPage.conflits`.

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

## Les fichiers de test neufs

| Fichier | Ce qui le justifie | Pourquoi un fichier séparé |
|---|---|---|
| `InterventionLiensPublicsPanel.test.jsx` | ACHT1978 (P48-02, `21764aea56`) | Le panneau n'avait aucun test ; il simule sa propre API |
| `InstallationDetail.passeOutreMotif.test.jsx` | Décision de Reda du 25/12, motif facultatif (`c68aca9adf`). Écrit par une autre session : tâche à confirmer par elle, APOD16 est la plus proche | Garde le vrai client HTTP et son intercepteur, que les autres tests de la fiche remplacent par un double |

`check_test_placement` les refuse tant qu'aucune tâche cochée ne cite leur chemin avec « Nouveau fichier car : ».

## Pour le cochage : fichiers de test neufs du front

Diff `origin/main` → `5a71bb799a` : six fichiers. `check_test_placement` n'accepte la phrase que sur une tâche **cochée par cette PR** : ACHT1503, nommée plus haut pour deux fichiers, est déjà cochée sur `main` et ne peut pas servir. Cochage simulé dans une copie jetable : les trois premiers passent, les trois autres restent refusés.

| Fichier | Tâche | À coller en fin de ligne de la tâche |
|---|---|---|
| `InterventionLiensPublicsPanel.test.jsx` | ACHT1978 | Nouveau fichier car : `frontend/src/features/installations/InterventionLiensPublicsPanel.test.jsx` : ce panneau du bureau n'avait aucun test et simule sa propre API ; `InterventionPublicPages.test.jsx` ne rend que les pages ouvertes par le client. |
| `ReplanifierTelephone.test.jsx` | ACHT1982 | Nouveau fichier car : `frontend/src/features/installations/fiche/ReplanifierTelephone.test.jsx` : la feuille « Replanifier » du téléphone n'avait aucun test ; il y vérifie qu'une date passée se refuse sans nom de champ. |
| `InstallationDetail.passeOutreMotif.test.jsx` | APOD16 | Nouveau fichier car : `frontend/src/pages/installations/InstallationDetail.passeOutreMotif.test.jsx` : il garde le vrai client HTTP, son intercepteur et le vrai dialogue commun, que les autres tests de la fiche remplacent par des doubles. |

Les trois replis (`InterventionLecteurSon`, `nomsAffiches`, `kanbanAffectation`) sont faits. Les dix autres fichiers refusés par la garde sont côté serveur.

## Pour le cochage : tâches d'écran construites sur la tête

Tous les SHA sont dans `5a71bb799a`. Les « preuves en direct » écrites dans les tâches ne sont pas faites ici : elles reviennent au rejeu final.

| Tâche | SHA | Test | Note |
|---|---|---|---|
| ACHT1429 | `fa06cbc39c` | `OnboardingCoachmarks.test.jsx` |  |
| ACHT1508 | `673e49e967` | `ReceptionChantier.test.jsx` |  |
| ACHT1916 | `e9cb381fa0`, `96ab4913c8`, `08ac2efca6`, `97a2d2ab0f` | `KanbanView.vx192.test.jsx`, `EcranHorsLigne.test.jsx`, `InstallationsPage.cht28.test.jsx` |  |
| ACHT1917 | `f35f0a420e`, `573be353e0`, `5a40f97b10` | `MaterielChantiers.test.jsx`, `PlanificationPage.grille.test.jsx` |  |
| ACHT1918 | `37b19f1163`, `1e3c42abcc`, `c36b8faf4e`, `52a45a288e` | `MaJourneePage.tour4.test.jsx`, `InterventionFieldExecution.horsLigne.test.jsx` | Les deux écarts nommés par la tâche sont fermés |
| ACHT1925 | `ed9d3cdd72`, `e95f8d3df8`, `7d32fc4640`, `47465032ab`, `fac140e0a2` | `SuiviGpsPage.test.jsx`, `ClientChantier.test.jsx`, `FicheChantier.test.jsx` |  |
| ACHT1929 | `f724dcdf16`, `59432ae003`, `ca0fda3eee` | `InstallationsPage.cht28.test.jsx` |  |
| ACHT1931 | `dfeaece79a`, `38294da4bc` | `CalendarPage.test.jsx` | Marge haute ajoutée à toutes les fenêtres de l'ERP |
| ACHT1935 | `3a047cad83`, `3adebafbb9`, `ed9d0483df`, `dd961fc99f` | `PlanificationPage.report.test.jsx` |  |
| ACHT1964 | `6210b42208`, `bf6c0e1146` | `FicheChantier.test.jsx`, `KanbanView.vx192.test.jsx` |  |
| ACHT1968 | `ea2b403d00`, `97f4e738bf`, `d4533b705a` | `InterventionFieldExecution.materiel.test.jsx`, `InstallationDetail.cht20.test.jsx` |  |
| ACHT1970 | `e62ba77d72` | `statuses.acht60.test.js`, `InstallationDetail.acht.test.jsx`, `KanbanView.vx192.test.jsx` | Le motif est facultatif depuis la décision du 25/12, le texte de la tâche dit encore « demande son motif » |
| ACHT1972 | `2bac699f49`, `e1c8c8feab`, `fac1ba6164` | `ReceptionChantier.test.jsx` |  |
| ACHT1973 | `9b24ccaf66`, `6bafc87a1f`, `699701156d` | `ReceptionChantier.test.jsx` |  |
| ACHT1974 | `dad3261237`, `d253cbb142`, `c61e2029ed`, `b0c23c6874`, `85fb168e5f`, `712365584f` | `ReceptionChantier.test.jsx` |  |
| ACHT1977 | `1943df97d9` | `ClientChantier.test.jsx` |  |
| ACHT1978 | `21764aea56`, `05f1e22aa5`, `c8c89a6951` | `InterventionLiensPublicsPanel.test.jsx`, `InterventionPublicPages.test.jsx` |  |
| ACHT1980 | `76f4d2e955`, `18d1d96c99`, `8347583938`, `20dc6c73b7` | `PretAPoser.test.jsx`, `InstallationDetail.cht22.test.jsx` |  |
| ACHT1981 | `e546980363`, `2bf78cb4e1`, `e4733bf0c4` | `InterventionPublicPages.test.jsx`, `tests_suivi_client.py` | « Dernières nouvelles » : côté serveur |
| ACHT1982 | `06d8e88ce9`, `abdf723165`, `861d6d6ee6`, `ac4d16636b` | `InterventionCapturePanels.serials.test.jsx`, `FinDeJourneePage.test.jsx`, `ChantierPhotos.test.jsx` |  |
| ACTR30 | `f7834f7df2` | `SignatureActe.test.jsx` |  |
| ACTR45 | `ba9fa3a104` | `SignatureActe.test.jsx` |  |
| ACTR46 | `93d882e858` | `ContratsChantier.test.jsx` |  |
| ACTR47 | `e96f5b6198` | `ContratsChantier.test.jsx` |  |
| ACTR48 | `efe092301f` | `SignatureActe.test.jsx` |  |
| ACTR49 | `6b68d3c656` | `SignatureActe.test.jsx` |  |
| ACTR70 | `2774935c8c` | `SignatureActe.test.jsx` |  |
| ACTR71 | `6c72bcd4d7` | `ContratsChantier.test.jsx` |  |
| ACTR72 | `01d834b589` | `ContratsChantier.test.jsx` |  |
| ACTR73 | `8f17806f00` | `ContratsChantier.test.jsx` |  |
| ACTR74 | `dea8bf5485` | `ContratsChantier.test.jsx` |  |
| ACTR75 | `0ffaa58b29` | `SignatureActe.test.jsx` |  |
| ACTR76 | `d945eff4e2` | `ActeEditeur.test.jsx` |  |
| ACTR77 | `58b9026537` | `ContratsChantier.test.jsx` |  |
| APOD11 | `46b8da99f1`, `953b5563cb` | `InstallationDetail.acht57.test.jsx` |  |
| APOD12 | `57f58617d0`, `f27a01bcf0` | `InstallationDetail.cht22.test.jsx`, `ContratsChantier.test.jsx`, `ActeEditeur.test.jsx` |  |
| APOD13 | `46b4b0ade6`, `3c2bcf25af` | `InstallationDetail.acht57.test.jsx` |  |

**À ne pas cocher**

| Tâche | Raison |
|---|---|
| ACHT1932 | La tâche veut le nom de la société dans l'aperçu WhatsApp : il n'y est pas, il faut une page produite par le serveur. `integration.md` la dit construite |
| APOD17 | La tâche veut le nouveau droit « à la place » de l'ancien ; les bancs portent les deux tant qu'APOD1 et APOD2 ne sont pas faites. `integration.md` la dit construite |
| ACHT1933 | Rien n'est fait : l'accueil mobile de l'équipe offre toujours la réaffectation à tous et ne dit pas le refus |
| ACHT1401, 1402, 1404, 1405, 1406, 1408 | Demandent le verdict d'un relecteur neuf |
| APOD2, 3, 41, 42, 70, 71 | Autres plans, hors de cette lane, non faites ici |

## Vu, laissé hors de cette demande

- Rejeu 1, défauts 1, 3 et 4 : traités par le lot (`7d340377c0`, `4336d07b54`), non refaits ici.
- Aujourd'hui lit la fiche entière d'un chantier pour savoir si son client accepte le contact, une lecture par bouton « message ». Le servir dans la ligne serait plus léger.

## Contrôles

- Dernière passe : `vitest` des écrans touchés 2 400 sur 2 400 ; les tests neufs des Contrats et de la galerie échouent sur l'ancien code ; tests serveur sans base 220, dont une seule erreur de chargement déjà connue (`tests_xmfg18_revision_kit`, module absent du poste) ; `lint-imports` 22 sur 22 ; `eslint`, `check_forme_code`, `check_api_shapes`, `check_choices_declares`, `check_ownership` OK. Tests avec base non joués ici.

- `npx vitest run`, écran entier, après la dernière fusion : 16 768 sur 16 768 (1 172 fichiers). Le dossier des écrans rejoué à l'heure de Tokyo : 208 sur 208.
- `node --test` : 4 768 réussis sur 4 771, 0 échec, 3 non exécutés. `eslint src` : aucun refus.
- `lint-imports` 22 sur 22, `compileall`, `flake8` à 120, `check_forme_code` et 16 autres gardes : OK.
- `demandes_du_compte` : requête compilée et résultat vérifié sans base ; son test avec base reste à jouer en CI.

Les deux rouges du lot vus au premier passage (gel de `acte_public.json`, ancre d'ACTR40) ont disparu à la fusion. Reste `check_test_placement` : treize fichiers de test neufs, les cinq ci-dessus et huit du serveur, à citer au cochage.

## Décisions du 25/12 (D-CHL5-63 à 66) : l'écran suit le serveur

| Décision | Lu | Résultat |
|---|---|---|
| D-CHL5-64 « Consommé » | `InterventionCapturePanels.jsx` : l'écran affiche `quantite_utilisee` servie, il ne préremplit rien lui-même | Phrase d'aide corrigée : panneaux et onduleurs se comptent, le reste est prérempli avec le prévu |
| D-CHL5-66 ancien client | `ActeEtape.jsx`, `ReceptionChantier.jsx` | Contrats : bouton d'envoi éteint, raison du serveur dans la carte et au survol. Réception : la même raison. Aucune clé dédiée n'est servie : la phrase est reconnue dans `avertissements`, un test la compare au code du serveur |
| D-CHL5-63 échéancier | `ActeEditeur.jsx`, `ArgentChantier.jsx`, `AujourdhuiChantiers.jsx`, `ReceptionChantier.jsx`, `ActePublicPage.jsx` | Aucun recalcul d'une tranche à l'écran. Phrase d'aide de l'éditeur complétée : une tranche facturée porte le montant de sa facture |
| D-CHL5-65 coût et marge | `PlanificationPage.jsx` (Outils chantier), `ArgentChantier.jsx` | La synthèse coût/marge s'affichait à tout compte admin, qui recevait un refus : elle suit maintenant `voit_le_cout` (Directeur et prix d'achat). « L'argent » était déjà juste |

Reste, non touché : « Reprendre N » n'est proposé que si moins de numéros sont relevés que d'appareils saisis. Les panneaux partant de zéro, deux numéros relevés et « Utilisé 0 » ne sont signalés ni dans la ligne ni à la validation.

## Décisions du 25/12 (D-CHL5-67 à 70), côté écran

Oui du fondateur du 25/12/2026, consigné dans `docs/audits/decisions.yml` (D-CHL5-67 à 70) et redonné dans cette session pour les quatre réglages.

| Point | Écran | État |
|---|---|---|
| 1. Client opposé (D-CHL5-69) | Fiche client du CRM (`ClientDetailPanel.jsx`) : « Appeler » et « WhatsApp » désactivés, raison écrite, plus aucun lien ; lit `ne_plus_contacter` servi. Ma journée : « Appeler le client » et « Appeler » désactivés avec le motif servi (avant : bouton absent). Matériel : « Donner des nouvelles » désactivé avec le motif, lu avant l'appui, et au refus 409 (avant : un message passager) | CONSTRUIT |
| 1. Client opposé, fiche du chantier et Aujourd'hui | Déjà désactivés avec le motif (`ClientChantier.jsx`, `AujourdhuiChantiers.jsx`) | RIEN À CHANGER |
| 1. Client opposé, fiche, liste et kanban des LEADS | D-CHL5-61 est toujours « ouverte » et ACHT1969 dit « ne pas auto-construire » | ATTEND REDA |
| 2 et 3. Montants des réglages (D-CHL5-69) | Une seule règle, `features/parametres/useAccesMontant.js` (miroir de `montants_reglages.py`) : le Technicien n'a pas la ligne, les autres profils sans le droit lisent « réservé ». Pourcentage des variantes (Paramètres et fenêtre « Variante » de la liste des devis), seuil d'approbation (devis et automatisations), escompte, remise conseillée, prestations et contrôle du prix commerce et industrie, récompense de parrainage. Une clé masquée n'est jamais renvoyée | CONSTRUIT |
| 4. Accords GPS (D-CHL5-68) | Suivi GPS, onglet « Consentements » : palier responsable ou administrateur ET un code du module Chantiers, comme le serveur ; sinon aucune requête et la règle est dite. Le technicien garde le sien dans Ma journée | CONSTRUIT |
| 5. Passe-outre du Directeur (D-CHL5-70) | `useEstDirecteur` lit déjà `passe_outre_directeur` (`259aa200cc`, « serveur fiche »). Recherche de `journal_activite_voir` : il ne reste que le journal lui-même et des fixtures | RIEN À CHANGER |
| 6. Prix cible (D-CHL5-67) | Paramètres : « réservé » pour tout non-administrateur, remise maximale et seuil gardés. Générateur de devis : une clé absente ne préremplit rien, aucun changement | CONSTRUIT |

Défaut corrigé au passage dans le même geste : la fenêtre « Variante » envoyait 20 % quand la valeur de la société n'était pas servie. Sans le droit, elle n'envoie plus de pourcentage : le serveur prend celui de la société.

Limites : la fiche d'intervention ne reçoit pas le motif d'opposition (le serveur retire seulement le numéro), donc aucun bouton et aucune raison n'y sont affichés. « Relancer » une facture en retard par WhatsApp, sur la fiche client, est laissé tel quel (messages contractuels, D-ACVI-10).

Essais : 13 rouges sur l'ancien code, verts après, dans des fichiers existants. Cinq jeux de données de tests complétés avec les vrais droits du rôle (`ventes_voir`, `prix_vente_voir`, `portee`). Aucun test Django joué ici.

## Gardes de la CI et défauts sortis de l'acceptation (25/12)

- ADEP13 : l'essai des contrats ne lit plus `identite_client.py`. Les deux phrases « ancien client » sont dans le contrat partagé `dossier_contractuel.json` (`phrases_autre_client`), lu par l'essai d'écran et affirmé par `test_contrats_client_oppose.py`.
- QJR239 / ATST53 : la lecture de texte fautive de `KanbanView.vx192.test.jsx` était celle de la feuille de style (écart de la carte de 153 px). Elle s'applique maintenant à l'écran rendu et se lit par `getComputedStyle`. Aucune liste d'exception.

| Point | Correction |
|---|---|
| P1 (ACHT1973) | « cochée le 23/12/2026 par Youssef Alami » sous chaque pièce cochée, lu de `remise.remis`, donc aussi après rechargement ; rien sous une case vide |
| P2 | « Motif de dérogation (Directeur) » seulement avec `passe_outre_directeur`, au refus d'une étape et à celui de la réception définitive |
| P3 | Journal central, historique d'un objet et journal des réglages : `dateHeureMaroc`. `formatDate` et `formatDateTime` passent le fuseau de la société par `fuseauSociete`. Écrans qui formataient l'heure à la main repris : relances, frise, journal et historique du CRM, carte lead, contrôle du suivi, placement, attribution, visites, mouvements de stock, brouillon et simulation du devis, conception électrique, veille publicitaire |
| P4 | L'avis jaune se retire quand le refus rouge dit la même absence (même date, même équipe ou personne) ; un autre refus le laisse |
| P5 | Une seule phrase était fausse, `garde_absence.EFFET` : « ce sera inscrit au journal ». Celles de `regles_etape.py` disent vrai (elles écrivent bien une note au fil du chantier) et restent |

Reste sur P3 : les écrans hors Chantiers qui appellent `formatDateTime` sans fuseau (GED, portail, paramètres, SAV, visiteurs…) suivent encore le fuseau du poste ; de même les créneaux de quai, l'agenda des tâches et la date de synchronisation publicitaire, où l'heure est aussi saisie ou annoncée comme locale. Non repris : le changement toucherait la saisie.

« Motif (facultatif) » du passe-outre (ACHT1970) : inchangé.

Essais des cinq points : quatre rouges sur l'ancien code, plus celui de `formatDateTime` avec une base de fuseaux en retard ; verts après. Suite complète : 16 887 verts sur 16 888 ; le dernier (`EtapeElectrique.carteOnduleur`) attendait l'heure du poste, il attend l'heure du Maroc et passe, rejoué seul. Essais node : 4 770 verts. Aucun essai Django joué ici (Django absent de cette machine) : celui ajouté à `test_contrats_client_oppose.py` reste à jouer en CI.

## Rejeu final 2 (25/12) : R2-14, R2-15, R2-07, R2-03, R2-09 et mineurs

| Point | Correction | État |
|---|---|---|
| R2-14 | « Consommé » : les saisies partent l'une après l'autre, la réponse d'une ligne ne touche qu'elle, aucun champ n'est grisé pendant un envoi. Un échec se dit sur la ligne avec « Réessayer ». La validation attend les envois et s'arrête si une quantité n'est pas enregistrée ou attend encore le réseau | CONSTRUIT |
| R2-15 | Le PDF du client dit « Matériel posé », désignation et quantité posée, comme sa page. Sa page ne reçoit plus non plus le prévu, l'écart ni la justification, qui y étaient servis sans être affichés. Le PDF du bureau garde tout | CONSTRUIT |
| R2-07 | `carte_chantier.etape_utile` : un clôturé d'un devis accepté avec un reste est « à surveiller », « Clôturé, 4 800 DH dus » pour qui voit les ventes, sinon « Clôturé, reste dû » ; carte, ligne, en-tête et « Prochaine action » de la fiche | CONSTRUIT |
| R2-03 | `chantiers_en_manque` compte aussi les poses en cours : carte, filtre, badge, « À commander maintenant » et « À régler » | CONSTRUIT |
| R2-09 | L'archive lit la règle de la route du PDF (`documents/selectors.motif_du_refus`) : aucun papier de pose avant « Installé » ni sur un chantier annulé. Dates JJ/MM/AAAA à l'écran et dans l'Excel. Même effet sur l'archive d'un client | CONSTRUIT |
| R2-08 | Recherche qui ne trouve qu'un clôturé : « 1 trouvé (clôturé) », sans « Aucun chantier », colonne dépliée | CONSTRUIT |
| R2-10 | L'onglet « Documents & historique » liste les pièces jointes et les documents de la page du client | CONSTRUIT |
| R2-11 | « Pack de remise généré : N pièces manquent encore, marquées dans la liste » | CONSTRUIT |
| R2-12 | « Levée le 24 déc. » | PARTIEL : l'auteur n'est pas servi (`reserve_contrat`), il faut étendre le contrat |
| R2-04, R2-05 | Refus de droit : le formulaire et la liste disparaissent, et la phrase parle de droit, plus de serveur | CONSTRUIT |
| R2-13, R2-16, R2-17 | Portés au fondateur | NON TOUCHÉ |

« À charger demain » garde sa règle : un article commandé mais pas arrivé y manque au camion, alors qu'il est « en route » ailleurs.

Essais rouges sur l'ancien code, verts après : 9 d'écran, 5 Django sans base. À jouer en CI, avec base : `tests_materiel_chantiers`, `tests_synthese_chantiers`, `tests_carte_chantier`, `tests_rejeu_lot4b`, `tests_zfsm2_lien_rapport`, `reporting.tests_archive`, `documents.tests`.
