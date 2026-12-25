# Lot 4, écrans : tâches ouvertes et écarts du verdict 1

Branche `lane/l5ch4c-ecrans`, partie de `42a4922390`, lot `dev-l5-chantiers-lot4-final` replié trois fois (la dernière à `d41cf21b61`). Aucune PR, aucune case cochée, aucune migration.

Mesures faites en rendu local avec des données d'essai, jamais sur la pile réelle. Les tests serveur qui demandent une base sont écrits mais **non joués** : `tests_journee_terrain`, `tests_prochaine_action`.

## Les trois ajouts du rejeu 1

| Point | État | SHA |
|---|---|---|
| Titre de la page client (rouge vitest, `SuiviClient.test.jsx`) | RÉGLÉ. La page publique pose seule le titre (`client/titreOnglet.js`) ; le composant du suivi n'y touche plus. Lien refusé, panne, chargement : titre neutre, sans marque (D-CHL5-16). Je n'ai pas reproduit le rouge de la CI ici : la cause (deux poseurs de titre) est supprimée, le vert de la CI reste à constater | `3b6d6c7a83` |
| Une heure d'écart entre écrans | RÉGLÉ. « Tout est à jour » : `c082029c27`. Tous les autres lecteurs d'un instant : `3b6d6c7a83` : historique de l'intervention, signature du client, page « en route », Suivi GPS, « demande de ce matin » du Matériel, bandeau hors ligne, préchargement du matin, historique du chantier, actes et leur page publique, fil commun (`ChatterTimeline`). Un navigateur dont la base de fuseaux est ancienne lit maintenant la même heure partout | `c082029c27`, `3b6d6c7a83` |
| « Il me manque du matériel » perdu au rechargement | RÉGLÉ. Le serveur ne servait rien. Clé ajoutée sur chaque arrêt de Ma journée : `demande_materiel` = {designation, quantite, autres}, la demande que CE compte a envoyée pour ce chantier et qui attend une décision. Une requête pour toute la journée, aucun prix. Elle disparaît quand la demande est approuvée, refusée ou archivée | `3b6d6c7a83` |

Le fil commun et `dateHeureSociete` servent aussi au CRM : même correction, visible seulement sur un navigateur à base ancienne. Les autres écrans du CRM qui nomment « Africa/Casablanca » en dur ne sont pas touchés.

## Verdicts du tour 1

| Point | État | SHA |
|---|---|---|
| L4-FIN-1 pied de Fin de journée | RÉGLÉ : ligne 44 → 26 px, page 861 → 844 px, le pied ne couvre plus rien | `0440fad283` |
| L4-PLA-1 cadre rouge couvert | RÉGLÉ : le cadre nomme les deux chantiers | `1da10ebe6c` |
| L4-PLA-2 « Proposé… » | RÉGLÉ : sous le nom de l'équipe | `1da10ebe6c` |
| L4-PLA-3, PLA6-M1 ville de la météo | RÉGLÉ : lue en entier, même à 7 colonnes | `1da10ebe6c` |
| Hauteurs des cartes du Planning | RÉGLÉ à 1440 × 900, 3 équipes : tout à 4 px au plus de la maquette | `5bce908ae9` |
| F1 « À placer » coupé | RÉGLÉ à 3 équipes. OUVERT à 5 équipes avec un conflit : la liste défile encore (3 cartes entières, contre 2 avant) ; la hauteur de l'écran n'y suffit pas | `1da10ebe6c` |
| L4-X-1 une seule heure | RÉGLÉ | `c082029c27`, `3b6d6c7a83` |
| L4-FIC-1 409 du client opposé | RÉGLÉ : l'écran lit le refus servi avant de proposer WhatsApp, sans message d'erreur en arrière-plan. Origine déduite du code (Aujourd'hui), à revoir au rejeu | `35c9062c14`, `acdf0fcfcc` |
| Phrase sous l'action de la fiche | RÉGLÉ (serveur : `prochaine_action.py`) | `a8ba185fed` |
| T12-AU-4 | RÉGLÉ : lignes entières, « 1 ligne plus bas » | `0b1ecfacdd` |
| PC5-05 titre de la page client avant le chargement | RÉGLÉ sur la page du suivi | `2d62397240` |
| Réception, 7 lignes au lieu de 6 | RÉGLÉ : 6 lignes de 57 px | `deb91c4e80`, `33ac3416d6` |
| Réception, « 12,000 Ω » et en-tête | RÉGLÉ, sauf « fini à HH:MM » : OUVERT, l'heure de fin n'est pas servie (clé à créer : `record.fini_le`) | `e9e2e2b6c8`, `10ce28e253` |
| Réception, sujets du contrôle | OUVERT : le serveur ne les sert pas (clé à créer : `record.controles_client`) | |
| Page du client, 360 px | RÉGLÉ : pastille entière à 390, 360 et 320 px pour les 7 étapes ; trait continu, date jamais coupée ; page type 755 → 740 px. Une page plus remplie défile encore | `148bb12057`, `1438f03699`, `823dcebaed`, `1247215582`, `cc329efe7b` |

Deux choix antérieurs du Planning changent à cause du verdict, à regarder au prochain tour : la carte étirée se coupe au jour du conflit, et le créneau proposé est passé sous le nom de l'équipe.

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
| ACHT1929 | RÉGLÉ : « Cette étape est bloquée ». Relevé sur mon départ : le mot « gate » reste dans `EtapesChantierSection.jsx:128` et `views/installation.py` (728, 1938, 1964) | `f724dcdf16` |
| ACHT1931 | RÉGLÉ. Raison du refus déjà construite ; titre dégagé. **Effet dans tout l'ERP** : 20 px de marge en haut des fenêtres et volets qui gardent la marge du kit | `dfeaece79a`, `38294da4bc` |
| ACHT1932 | Déjà construite | `ce2439c499`, `a5e0c80908` |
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
- Une réserve ouverte reste modifiable après la signature du PV et sur un chantier annulé (serveur).
- Contrôle « 5 sur 6 » affiché en vert même avec un essai non conforme.
- Journée finie : « prendre la photo » est encore proposé.
- Les autres liens publics (`/pre-visite`, `/suivi`, `/e`, `/rdv`, `/payer`, `/acte`, `/depot-tiers`) montrent « ERP Agentique » le temps du chargement.
- Aujourd'hui lit la fiche entière d'un chantier pour savoir si son client accepte le contact, une lecture par bouton « message ». Le servir dans la ligne serait plus léger.

## Contrôles

- `npx vitest run`, écran entier : 16 722 sur 16 723 (1 172 fichiers). Le seul rouge, dans `AujourdhuiChantiers.test.jsx`, attendait l'ancien appel ; test corrigé, le dossier `ecrans` rejoué ensuite : 208 sur 208, à l'heure de Tokyo et en UTC.
- `node --test` : 4 768 réussis sur 4 771, 0 échec, 3 non exécutés. `eslint src` : aucun refus.
- `lint-imports` 22 sur 22, `compileall`, `flake8` à 120, `check_forme_code` et 16 autres gardes : OK.
- `demandes_du_compte` : requête compilée et résultat vérifié sans base ; son test avec base reste à jouer en CI.

Rouges **du lot**, sans rapport avec cette branche (fichiers identiques à ceux du lot) :

- `test_gel_l5_chantiers.py` : l'empreinte de `acte_public.json` n'est plus celle du gel.
- `check_ancres_taches` : ACTR40 cite un test introuvable dans `test_contrats_api.py`.
- `check_test_placement` : treize fichiers de test neufs, les cinq ci-dessus et huit du serveur.
