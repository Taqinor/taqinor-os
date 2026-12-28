# Critique adversariale du lot 92

**Verdict : PEUT FUSIONNER SAUF 1 correction.**

Le défaut 1 vient de ce lot : `main` ne l'a pas. Il touche l'écran du vendeur, pas le PDF ni le prix.

Code jugé : `git diff origin/main...4ab478cb1f`, plus `040507d6f6` et `bfb51e6703`, relus dans `068a4e2cfe`. Le commit suivant, `25c219a913`, n'ajoute que cinq fiches de preuve (`git diff --stat`). Django n'est pas installé ici : seules des fonctions pures ont été exécutées. Le reste est lu dans le code, ou pris dans les fiches `preuves/`, et c'est dit à chaque fois.

## Défaut à corriger

### 1. Pompage : sur un devis ouvert, « Auto-remplir » pose un kit et annonce le champ de l'ancien devis

Lieu : `frontend/src/pages/ventes/generator/hooks/useCompositionEcran.js:252` et `frontend/src/pages/ventes/generator/CarteParametresTechniques.jsx:335-336`.

Cause : depuis ce lot, `champ` dans la réponse de l'aperçu décrit les lignes ENREGISTRÉES du devis (`backend/django_core/apps/ventes/etude_pompage_view.py:138`, `domain/pompage.py:1163`, bloc `if facture is not None`). `kit` reste la PROPOSITION. « Auto-remplir » pose les lignes du `kit`, mais prend le nombre de panneaux dans `champ`. Avant le lot, les deux disaient la même chose.

Scénario, avec les nombres du test du lot lui-même (`test_lot91_n2_l_ecran_d_un_devis_ouvert_decrit_ses_lignes` : `champ.nb_panneaux` = 12, panneaux du kit = 20) :

| Geste sur le devis de 12 panneaux ouvert par `?edit=` | À l'écran |
|---|---|
| « Auto-remplir » | lignes posées : 20 panneaux |
| Message vert | « Auto-remplissage effectué […] champ PV 8,58 kWc (12 panneaux) » |
| Champ « nombre de panneaux » | 12 |
| Avis orange | « Les lignes portent 20 panneaux, la cible en vise 12 — recomposer ? (Auto-remplir) » |

Recliquer sur « Auto-remplir » redonne le même avis : il ne s'éteint pas.

Exécuté : `tailleAutoRemplirPompage({nb_panneaux: 12}, <ligne de 20 panneaux de 715 W>)` rend `{panneaux: 12, panel_watt: 715}`. La suite (message, avis) est lue dans le code, pas jouée à l'écran. Aucune fiche `L92K` ne parle d'« Auto-remplir ».

Portée : lignes, prix et PDF restent justes, et l'aperçu n'est pas envoyé à l'enregistrement. Le vendeur, lui, lit un nombre de panneaux et une puissance faux au moment où il compose.

Correction : prendre le nombre de panneaux et les kWc dans les lignes que l'on vient de poser (`kit.inclus`, clé `panneaux`), pour la taille et pour le message ; test avec `champ` ≠ `kit`.

## Défaut réel, non bloquant

### 2. Révision : une fixation nommée « … de montage » ou « … et pose » reste à côté de la nouvelle structure

Lieu : `backend/django_core/apps/ventes/domain/revision_lignes.py:67` (`MATERIEL`) et `:139` (`_genre_du_nom_seul`).

Cause : « montage » et « pose » valent main d'œuvre, et `MATERIEL` ne connaît ni rail, ni support, ni fixation, ni socle. La ligne n'est donc plus lue comme une structure.

Exécuté, `_contredite` de `origin/main` contre celui du lot (classe de l'article et rôle de marché fournis par l'essai) :

| Ligne vendue | Article | Avant | Lot 92 |
|---|---|---|---|
| Rails de montage | Structure acier galva | retirée | **gardée**, « peut faire double avec Installation » |
| Support de montage | Kit fixation toiture | retirée | **gardée**, même avis |
| Fixation et pose sur toiture | Structure acier galva | retirée | **gardée**, même avis |
| Structure de montage | Structure acier galva | retirée | retirée |
| Pose des panneaux | Panneau | retirée | retirée |

Résultat : la structure est facturée deux fois et l'avis nomme la mauvaise ligne.

Pourquoi ce n'est pas bloquant :
- D-ACAL-387 dit que, dans le doute, la ligne reste et se signale : elle est signalée, dans un brouillon.
- Ma recherche ciblée dans le catalogue semé et les règles de vente n'a trouvé aucune désignation de ce type ; il faut une ligne renommée à la main.

Correction : ajouter `rail|support|fixation|socle` à `MATERIEL`.

## Les sept points

**1. Défauts du lot 91 : fermés, avec une régression à côté pour chacun (défauts 1 et 2).**
- `etude_pompage_preview` étudie les lignes du devis. `L92K-3` le mesure : 36,5 à 12 panneaux, puis 63,8 à 16, à l'écran et sur le PDF agricole (la page unique arrondit à l'entier).
- « Main d'oeuvre et pose » sous l'article de suivi : l'avis nomme « Installation » (exécuté, et `L92K-2`).
- Cas inverses exécutés et tenus : « Structure de montage », « Pose des panneaux », « Nettoyage des panneaux ».

**2. Verdict « simulation périmée » : tient (lecture).** Rien n'affiche « à jour » sur la foi d'un verdict ancien : sans écart connu, la liste dit « simulation du JJ/MM ».

| Écriture | Le verdict suit-il ? |
|---|---|
| Pans, panneaux, pertes, réglages, raccordement, version des règles | oui, comparés par la liste elle-même |
| Lead (consommation, facture, position) | oui, signal sur `crm.Lead` |
| Article, fiche technique | oui, signal à l'écriture et au retrait |
| Devis, conception du lead, réglages de gammes | oui, signal |
| Ligne de devis seule, fichier météo déposé, changement de lien | non, rattrapé à l'ouverture du dossier ou par la passe de 3 h 40 |
| `update()` en masse | non ; ceux trouvés sur `Lead` ne touchent aucune entrée du calcul (WhatsApp, relance, propriétaire, étiquettes) |

- Conséquence du « non » : jusqu'à la passe de nuit, un dossier devenu périmé ne le dit pas, et un dossier redevenu bon peut encore dire « périmée ».
- Migration `0047` : colonne ajoutée, vide autorisé ; vide = « jamais jugé ». Défaut honnête.
- Reprise : `juger_simulations_rangees`, société obligatoire, essai à blanc par défaut. Elle n'écrit que `Calepinage.jugement_simulation`, jamais un devis.

**3. Verrou d'« Enregistrer » : tient (lecture).**
- La clé contient l'utilisateur et le devis (`views/devis_edition.py:141`) : deux personnes ne se bloquent pas par ce verrou.
- Il est rendu en fin de requête ; si le processus meurt, PostgreSQL le libère avec la connexion.
- Même envoi en double : 409 « en cours », ou la réponse déjà rendue. Deux personnes sur le même devis : le contrôle de version existant, inchangé.

**`040507d6f6` (variantes) : ni doublon, ni 200 vide (lecture).**
- Les copies et leur mémoire sont écrites dans une seule transaction (`domain/variantes_taille.py:297-303`) : une coupure laisse tout ou rien.
- Le même envoi reprend les copies faites, filtrées par société, et termine leurs études.
- La liste des tailles n'est jamais vide (0,8 / 1 / 1,25 par défaut) : pas de succès sans variante.

**4. Multi-société : tient.** Chaque lecture ajoutée passe par la société de l'utilisateur ou celle du devis déjà filtré. Aucune société lue dans le corps d'une requête. Dans l'aperçu de pompage, un devis d'une autre société rend 404.

**5. Chiffres client : tient, hors défaut 1 côté vendeur.** Aucun `prix_achat` ni marge de prix dans les lignes ajoutées, serveur et écran.

**6. Frontières : tient.** Aucun import nouveau entre `ventes` et `calepinage` hors tests ; les signaux désignent leurs modèles par leur nom.

**7. Écran : tient (lecture).**
- Variantes : une clé par devis et par taille, gardée après une erreur ou une fenêtre refermée ; double clic bloqué ; erreur affichée.
- Révision : une seule zone défile, les boutons restent visibles.
- Lecture par pages de 50 : toutes les pages sont lues, donc un lead au-delà de la première se retrouve. Une page en échec vide la liste avec un bandeau qui la nomme, comme avant.

**`bfb51e6703` : test seulement.** Aucun code produit ne lit ce fichier (recherche dans `frontend`, `scripts`, `.github`, `apps/calepinage`), aucune limite existante desserrée.

**Tests du lot.** Les assertions retirées suivent un texte ou une règle qui a changé ; aucun affaiblissement prouvé.

## Non couvert

- Aucun écran ouvert, aucun test Django, vitest ou e2e joué. État de la CI non relevé.
- Verrou, signaux, migration et transaction des variantes : lus, jamais exécutés sur PostgreSQL.
- Les 502 de `L92K-8` (générateur, PDF) : je n'ai pas cherché leur cause. Le passage à 50 lignes par page vise ce cas, sans mesure après coup vue par moi.
- Réécriture de `test_calx390` : non relue en entier.
- Devis agricole dont le nombre de panneaux est déjà forcé au registre : l'enregistrement après « Auto-remplir » pourrait y écrire l'ancien nombre (`usePersistanceDevis.js:644`). Non vérifié ; la correction du défaut 1 l'éteint.
- Les cinq fiches `L92L` et les fiches `L92J` : non jugées.

## OPTIONNEL

- `core/idempotency.py::_rendre_verrou` n'attrape que `DatabaseError`, alors que son texte dit « Ne lève jamais » : une connexion fermée peut lever une autre erreur.
- La création des variantes en une seule transaction garde plus longtemps la numérotation des devis.
- Au-delà de 10 000 leads ou clients (200 pages de 50, contre 40 000 avant), la fin de liste manque avec un simple avertissement en console.
- Les limites de fluidité à 2 000, 5 000 et 10 000 modules viennent d'un autre banc que la CI et y seront désormais jugées.
- Le tableau d'eau ne suit pas une ligne modifiée avant l'enregistrement, et ne le dit pas (déjà noté dans `L92K-3`). Après « Auto-remplir », il décrit donc aussi l'ancien devis.
- « Pompe proposée : … » désigne maintenant la pompe du devis : le mot « proposée » n'est plus juste.
