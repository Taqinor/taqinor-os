# ETAT — L5 accueil + boîte d'approbations

## Reprendre ici (02/01/2027, session cloud)

Branche `l5-accueil/campagne` (`main` du 02/01 fusionné dedans). Régime :
EXISTANT, niveau L5. PR unique : https://github.com/Taqinor/taqinor-os/pull/1822, **rouverte par le poste**,
seule PR ouverte de la campagne L5. **Rien n'est fusionné, rien n'est en ligne.**

**Revue d'écran du poste sur `4ce630374` : traitée le 02/01, détail dans `revue-ecran-0201.md`.** Les deux correctifs
(rôle exigé par une étape, **défaut présent aussi sur `main`** ; « Ma file ») sont APPLIQUÉS par le poste : `c0d681fc08`, ne pas les
réappliquer. **§ E RÉPONDUE (« Named role + Director », 02/01) : règle (`dd17d84afb`) et avis (`c21939fcd8`) APPLIQUÉS par le poste. Rejeu : R4-1 (la fiche dit l'objet) et R4-2 (refus en lot, route de la boîte) corrigés ici ; R4-2 sur la route du moteur : `refus-lot-moteur.patch`, `core`, à appliquer APRÈS la fusion de la PR**, puis rejouer.
**Rejeu du poste sur `325fbf18f`, trois points (détail : fin de `revue-ecran-0201.md`)** : total d'un lot, corrigé ; « Ma file », correctif
appliqué par le poste (`ma-file-retards-nommes.patch`) ; ≡ couvert au téléphone : **`main` fait pareil, pas corrigé ici**.

**H1 à H11 : RÉPONDUES par Reda le 01/01/2027** (`decisions-a-poser.md`, `docs/claude-memory/accueil-approbations-decisions-l5.md`).
**Le lot 5 est entier sur la branche** (`BRIEF-LOT5.md`, 5A à 5F ; migration additive `automation/0023`). Restent chez leurs propriétaires : achats, documents.

**Vu à l'écran ici** (Chromium, ordinateur et iPhone 13 émulé ; serveur local jetable, base construite depuis les modèles, comptes
de démonstration ; ce n'est PAS l'ERP d'essai et ne remplace pas la preuve du poste) : accueil et bande (pleine : réponse
simulée) ; file ; « Approuvé · Annuler » ; confirmation ; délégations ; suppléant ; et une boucle entière : type créé, demande
envoyée du téléphone, fiche, complément demandé, réponse, accord, « Décidées », « Mes demandes » ; la propre demande du Directeur.
Corrigé après coup : filtres qui cachaient la première demande au téléphone, cases étirées, dialogue du Directeur
contradictoire, bande trop haute, montant coupé en deux lignes, champs nommés par mots-clés.

**AVANT DE FUSIONNER, le poste doit prouver à l'écran** (ordinateur et téléphone) ce que les lots 3 et 4 changent :
1. Après une décision, la file se relit sur place, sans effacer la recherche ni revenir en haut.
2. La file s'ouvre triée « en retard d'abord, puis le plus ancien », avec une phrase qui dit à partir de combien de jours.
3. Chaque ligne dit « attend depuis N jours ouvrés » ou « En retard · … » ; le rouge ne sert plus qu'au retard et à l'urgent.
4. Au téléphone : la demande est le titre de la carte, le montant à côté, boutons de 48 px. À regarder : carte encore
   chargée de « — » (Priorité, Relance, Demandeur) ; ligne des demandes libres à trois boutons peut-être serrée.
5. Accueil : si les visites ne se chargent pas, « non chargé » et « Réessayer » au lieu d'un faux zéro.
6. Deux comptes sur le même navigateur : chacun garde ses favoris, ses récents et son ordre.
7. Accueil (5D) : bande « À traiter », mots sous les tuiles, tuile « Approbations ». À juger : la
   bande arrive après la grille et la pousse vers le bas (risque de toucher la mauvaise tuile) ; au téléphone, tient-elle
   avec la carte de prise en main au-dessus ; contraste. « Masquer » rend l'ancienne disposition, mais garde les nouveaux
   chiffres (H2) et la tuile (H9) : pas identique au pixel. Aucune date de fin n'est fixée pour l'ancien accueil.
8. Chaque ligne de la bande ouvre une liste de la même longueur (liens déduits du code) : relances en retard, relances du jour,
   visites (`/visites` montre aussi les visites closes du jour), tâches, approbations.
9. Boîte (5C, 5E) : quatre onglets, fiche, « Approuvé · Annuler » 8 s, envoi à la fermeture, dialogue du Directeur.
10. À jouer, ajoutés le 02/01 : un technicien et un compte « Utilisateur » devant un document sans approbateur ; une note de frais
    avec photo envoyée du téléphone, puis ouverte par le responsable avant de décider (le stockage de fichiers manque ici :
    jamais vu en vrai) ; « 1.250 » en montant ; le Directeur sur sa propre demande d'achat ; demande complétée ⇒ avis.
    « Commercial responsable » : bande « relances de l'équipe », tuile CRM « (équipe) » ; un « Commercial » : ni l'un ni l'autre.
11. Specs `adrg8`, `adrg13`, `aerr4`, `aerr5` et `apar` adaptées à la nouvelle source des chiffres, PAS jouées ici (elles veulent l'ERP d'essai).
12. La revue d'écran du 02/01, à rejouer : liste dans `revue-ecran-0201.md`.

**CI** : aucun contrôle n'a tourné sur `dd17d84afb` (conflit avec `main`) ; `main` est refusionné le 02/01, lire la CI sur la tête de la PR. Joué ici sur la fusion : 6 122 tests serveur, seuls les 5 échecs connus. À REVOIR À L'ÉCRAN : « Ma file » (écran de `main`, nos mots pour les retards). L'avis et la relance vont à qui peut décider, règle de la boîte. **Établi par exécution, branche ET `main` (`1fcefd3119`)** : un bon de commande fournisseur ou un dossier supprimé par l'API (204) laisse son étape dans la boîte, et l'approuver passe (200). NON corrigé (moteur, `core`) ; la fiche le dit désormais en alerte. Une approbation en boîte ne nomme pas l'objet sur la LIGNE, seulement sur la fiche.

### 1. Fait
| Étape | Fichier | État |
|---|---|---|
| Tour 0 | `inventaire.md`, `inventaire/I1-accueil.md`, `I2-approbations.md` | fait, par lecture du code (aucun écran vu) |
| Tri des tâches ouvertes | `tri.md`, `registre-verdicts.json` | 128 lignes candidates, 126 hors périmètre, **C 1** (ADEV116, plan devis), **D 1** (ATCH11, plan tâches), A B E F G H I J : 0 |
| Recherche | `recherche/SYNTHESE-RECHERCHE.md` (fait foi), R1 à R18, `CONTRE-VERIFICATION.md` | faite par une autre session et fusionnée ici : 596 points rouverts, 553 confirmés ; 38 exigences (28 retenues, 2 différenciateurs, 2 à poser, 6 rejetées). Critère d'arrêt NON atteint (plafond de deux tours) |
| Contrat de sortie | `contrat-de-sortie.md` | BROUILLON (K1-K17) ; ferme après H1-H11 et la ligne de base à l'écran |
| Maquettes | `maquettes/` | vingt-six vues, voir § 6 |
| Décisions à poser | `decisions-a-poser.md` | une seule série : six vraies questions, cinq points à confirmer d'un « oui », maquettes nommées pour chacun |
| Lots 1 à 4 | code, § 2 | sur la branche |

### 2. Le code sur la branche
Lots 1 à 4 : défauts corrigés et protégés par des tests (demandeurs affichés, liens des relances, erreurs avec « Réessayer »,
pastilles d'un compte à l'autre, écran d'arrivée interdit, file relue sur place, tri par retard, seuil servi). Critique du serveur
du lot 1 : `critique-serveur-lot1.md` ; les lots 3 et 4 n'ont été relus que par l'orchestrateur.
**Défaut trouvé et corrigé au lot 4 : une étape 2 d'un circuit était visible et décidable avant l'étape 1.** Le moteur crée
toutes les étapes en attente au démarrage et la boîte les montrait toutes ; approuver l'étape 2 passait. La boîte ne sert et
ne décide plus que l'étape dont c'est le tour (groupes parallèles gardés). Le moteur lui-même est
fermé depuis le 02/01 (ASEC98, commit du poste). Production jamais lue : on ne sait pas si c'est arrivé.

Tests serveur joués sur Postgres 16 et Python 3.11, base construite depuis les modèles SANS les migrations ni stockage de
fichiers. Échecs connus, hors de nos fichiers, jamais rejoués sur `main` (la CI tranchera) : `test_parquer_app` ×2,
`test_makemigrations_notifications…`, `test_mandatory_attachment_allows…`, `test_startapp_erp`.

**Lot 5, critique adverse des droits (01/01 au soir), par exécution :**
| Constat | État |
|---|---|
| Un responsable faisait approuver sa propre demande en nommant un complice suppléant d'un autre responsable | corrigé : seul l'absent ou un administrateur choisit, change ou retire un suppléant |
| Une approbation en attente était perdue à la déconnexion ou au changement de société | corrigé : elle part avant |
| Le Directeur approuvait sa propre demande sans motif par les routes directes | corrigé, même garde partout ; en lot dans le moteur : ASEC100 |
| Complément demandé sans droit ; motif de Paramètres perdu ; nombre du Directeur différent de sa liste ; 3 629 requêtes pour 70 vieilles lignes ; identifiants au lieu des noms | corrigé |
| Étape au formulaire incomplet | reste dans la file, avec ce qui manque (la cacher la perdait) ; un refus passe |
| Trouvé en fusionnant : un responsable retournait SA suppléance vers un autre absent | corrigé, test rouge d'abord |
| Trouvé à l'écran : un champ propre à la société (« motif ») n'arrivait jamais à celui qui décide | corrigé |
| Une demande complétée ne prévenait personne | corrigé |
| « Ma file » compte des approbations que le compte ne peut pas décider | ASEC101 ; la branche n'y ajoute plus les demandes libres |

**Relecture indépendante du 02/01 (poste Ventes), huit points vérifiés dans le code :**
| Point | État |
|---|---|
| Un document sans approbateur désigné était décidable par tout compte interne | corrigé : même droit que la route de la GED (écrire dans les documents, document visible). Un technicien y a droit, là-bas aussi |
| Montant « 1.250 » lu 1,25 MAD ; « 1 250 DH » non lu | corrigé : un montant incertain reste un texte |
| Pièce jointe fermée à celui qui décide | corrigé, et « Nouvelle demande » permet d'en joindre une |
| Achats et circuits décidés absents des onglets de suivi | l'écran le dit ; les servir : ACHT2038, ASEC102 |
| L'achat du Directeur lui-même passait sans motif | corrigé dans la boîte ; route directe et séparation stricte : ACHT2037 |
| Lot du moteur de circuits : ordre des étapes, propre demande du Directeur ; « Ma file » | corrigé : le poste a appliqué `circuits-et-ma-file.patch` tel quel (commit `c648adc06b`, même empreinte vérifiée). **Ne pas le réappliquer.** Coche : § 7 |
| Le suppléant et la demande de l'absent | le texte était faux, pas le code (§ 5) |
| Chiffres de relance de « Commercial responsable » | répondu « Whole team » (02/01, par le poste) ; l'écran écrit « équipe ». Écart sur trois autres rôles : `decisions-a-poser.md` § D |

| Contrôle joué ici le 02/01, lot 5 entier | Résultat |
|---|---|
| Suites `reporting`, `automation`, `notifications`, `records`, `core`, `main` avec Reporting (`28f51e02bf`) compris | 6 035 jouées, 5 échecs connus (§ 2) |
| `vitest run` approbations, accueil, menu, api, reporting | 704 sur 704 ; tout l'écran : arrêté deux fois avant la fin, non établi |
| Contrôle du schéma d'API en mode strict, migrations manquantes, toutes les gardes | sans erreur |

### 3. Attend le poste
1. Après la fusion : appliquer `refus-lot-moteur.patch`. Lire la CI de la PR 1822, prouver la file à l'écran (ordinateur, téléphone, WebKit).
2. Ligne de base de K6 (clics, écrans) et K7 (tailles, cibles) sur l'ERP d'essai, avec chaque rôle.
3. Production, lecture seule : approbations par semaine et par source, délai de décision, part au téléphone et en lot,
   demandes bloquées par une absence, avis envoyés par personne et par jour, premier écran ouvert après connexion.
4. Goldens K10 sur `6376250dd` avant toute refonte.
5. Captures des écrans de référence, puis jugement par paires (K8).
6. Fixer k et le budget du contrat (§ 2 du contrat) : le quota n'est pas lisible d'ici. Pas d'outil « Auto-fix » ici.
Réglé : les claims (`HomeMenu.jsx`, dossier des approbations) sont tenues par le poste.
7. Production, lecture seule : des circuits à plusieurs étapes existent-ils, et une étape a-t-elle été décidée avant la
   précédente ? (défaut du § 2)

### 4. Attend le fondateur
- § E est répondue. Restent ses références visuelles et ses mots d'ambiance (`decisions-a-poser.md` § C).

### 5. Choix pris seul (réversibles ; jamais des décisions de Reda)
- Délégation : la posent, la changent et la retirent l'absent lui-même ou un administrateur. Un responsable ne le fait plus pour
  un tiers (il le pouvait avant la campagne) : c'était le moyen d'approuver sa propre demande par un complice.
- Suppléance : le droit propre du suppléant passe d'abord ; pas de suppléant du suppléant ; il ne décide jamais, AU TITRE de la
  suppléance, la demande d'une personne qu'il remplace ; s'il a déjà lui-même le droit de la décider, il le garde. Sa propre demande depuis une notification de téléphone : refusée au Directeur, il l'ouvre dans la boîte.
- Étape de circuit lancée par le système : `demandeur` vide plutôt que la personne assignée.
- Route `/approbations/<source>/<id>` : ouvre la boîte filtrée sur la source, sans ouvrir la ligne (la fiche sur place
  dépend de H10).
- Chiffre calepinage : déplacé sous la clé `calepinage` ; le chiffre « uxviews » n'a pas été retiré (pas de liste
  serveur fiable des tuiles).
- « en retard » sur la pastille des visites : jugé sur la date servie, pas sur l'horloge du navigateur.

### 6. Maquettes
Vingt-six vues dans `maquettes/`, données fictives. Les vingt premières ont été jugées deux fois par des agents qui ne les
ont pas dessinées (`VERDICT-EXIGENCES.md`, `VERDICT-TOUR-2.md` : 17 exigences tenues, 8 en partie, 0 non tenue) ; défauts
corrigés DEPUIS, relus seulement par l'orchestrateur. Les six du tour 3 (H1 option 2, H5, H7, H9, H10, H11) n'ont été
regardées que par leur auteur et l'orchestrateur. Chaque question a maintenant au moins une vue.
Non vérifié dans le code : l'historique « un rappel vous a été envoyé » de la fiche ; qu'un technicien n'a pas « Mes relances ».

### 7. Reste à construire
**Tâches de plan, pour la coche du poste (rien n'est coché ici)**
| Tâche | Verdict sur cette branche |
|---|---|
| ASEC101 | **PROUVÉE** : `tests_ody10_badges.py::test_ma_file_dit_qui_et_combien_comme_la_boite` (mêmes lignes et même nombre, chaque rôle) |
| ASEC98 | construite, RESTE OUVERTE : `etapes_a_mi_sla` rend encore une étape dont ce n'est pas le tour (joué : étapes 1 et 2 rendues à mi-délai) ; manquent un test de `approuver_etape(step=étape 2)` et de `etape_courante` relue |
| ASEC100 | construite, RESTE OUVERTE : son test n'affirme ni l'AUTRE étape approuvée, ni la sienne relue `en_attente` |
| Au plan transverse : ASEC99, ACHT2036, ACHT2037, ADOC204, ADOC205. Chez leur propriétaire : ASEC102, ADEP110 (correctif prêt : `e8-bascule-societe.patch`), ADEP111, ADOC203, ACHT2038 | OUVERTES, non construites |
| ADEV116, ATCH11 | OUVERTES, hors de ce lot (`tri.md`) |
**Sans décision, pas fait** : A8 (garder cochées les lignes en échec d'un lot) demande une petite fonction dans le tableau
commun `frontend/src/ui` (`deselectKeys`), hors périmètre ; libellé périmé « contrats »
(`components/ApprobationsAttentionCard.jsx`) ; une connexion avec `?next=` laisse voir les favoris du compte précédent
jusqu'au premier passage par l'accueil (`Login.jsx`, `PortailMotDePasse.jsx`) ; écran d'arrivée et reprise d'application
encore communs aux comptes d'un même navigateur ; A13 (un seul rappel par jour) attend la mesure du volume par le poste.
**Après décision** : tout est construit, hors achats et documents (tableau ci-dessus).
