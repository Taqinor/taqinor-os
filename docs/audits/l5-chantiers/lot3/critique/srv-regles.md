# Critique adverse : lot serveur « règles d'étape » (ACHT1500, 1908, 1514, 1428)

Base lue : `dev-l5-chantiers-lot3` à `caa1c4979e`. Chemins relatifs à `backend/django_core/`.

Méthode : lecture du diff et du code réuni, `grep`, puis un script jetable hors dépôt (`weasyprint` remplacé par un
bouchon, car absent de ce poste) qui a servi à deux choses :

- lancer 24 tests **sans base** : 23 verts, 1 rouge à cause des fins de ligne Windows (voir « Gel K10 ») ;
- appeler les vraies fonctions des constats 1 et 2 avec des données simulées.

**Aucun test à base de données lancé, aucun écran ouvert.** Le saut réel, le recul et le PATCH sont jugés par lecture.

## Verdicts

| Tâche | Verdict | En un mot |
|---|---|---|
| ACHT1500 saut du Directeur | **partiel** | gardes, atomicité et en-tête corrects ; le motif demandé n'est ni reçu ni inscrit (constat 5) |
| ACHT1908 bon envoyé | **partiel** | un brouillon n'avance plus rien, mais un bon envoyé ne suffit pas à faire avancer (constat 1) |
| ACHT1514 tranche exigible | **partiel** | matériel : oui ; pose : jamais due une fois le matériel facturé (constats 2 et 3) |
| ACHT1428 PV avant « Installé » | **partiel** | la route des actes est gardée ; la signature du bon de livraison publie encore un PV avant « Installé » (constat 4) |

Aucun constat bloquant. Quatre sérieux, trois mineurs.

## Constats de correction

### 1. SÉRIEUX : envoyer un bon ne fait pas avancer le chantier s'il reste un manque (ACHT1908)

- Où : `apps/stock/views/bon_commande_fournisseur.py:159` (`_mark_bcf_envoye`) appelle
  `apps/installations/services.py:6158` (`avancer_materiel_commande_si_couvert`) avec `exiger_couverture=True` par défaut.
- Ce que fait le code : tant qu'un article manque, il rend « 1 article encore en manque. » et n'avance pas. La vue
  ignore cette raison : personne ne la voit.
- Attendu : ACHT1908, « l'envoi le passe à Matériel commandé », et « Hors périmètre : exiger que le bon couvre tout le
  besoin (option non retenue) ». D-CHL5-17 demande un bon envoyé, pas une couverture complète.
- Scénario : panneaux chez A, batterie chez B, deux brouillons. On envoie le bon A. Le chantier reste « Signé », alors
  que `regles_etape.py:12` (`RAISON_BON_AU_BROUILLON`) promet qu'il passera « quand un bon de commande fournisseur de ce
  chantier sera envoyé ».
- Preuve exécutée (`compute_besoin_materiel` simulé avec un manque) :
  `(False, '1 article encore en manque.')`, `changer_statut_chantier` non appelé.
- Incohérence interne : avec le même état (A envoyé, B au brouillon), `commander-besoin` fait avancer le chantier
  (`test_acht1908_bon_envoye_fait_avancer_brouillon_non`), l'envoi non.
- Pourquoi les tests ne le voient pas : `test_acht1908_envoi_du_bon_fait_avancer` envoie **tous** les bons avant de
  vérifier. Le constructeur ne le signale qu'en « note hors périmètre ».
- À trancher : la fiche de tâche dit aussi que la vue `stock` est « non modifiée ». Les deux phrases se contredisent
  dès qu'il y a deux fournisseurs.

### 2. SÉRIEUX : la tranche pose n'est jamais réclamée une fois la tranche matériel facturée (ACHT1514)

- Où : `apps/installations/jalon_reception.py:30` (`tranche_exigible`) pose la même valeur `intermediaire` pour les deux
  étapes ; `apps/ventes/selectors_facturation.py:646` et `:663` (`tranche_facturee`, `tranches_facturees`) jugent
  « facturée » par le type de facture, sur toute la vente.
- Attendu : le Given de la tâche, « un devis à tranches acompte, matériel, pose et solde », chaque tranche « due à son
  étape ». Et : « si deux tranches intermédiaires ne se distinguent pas sans migration, la lane s'arrête et le dit ».
- Scénario : « Matériel commandé », facture matériel émise (cas normal), puis « Installé ». La facture matériel suffit à
  déclarer la pose facturée : aucun rappel, et le chantier manque dans `services.py:6656` (`chantiers_a_facturer`).
  L'argent de la pose n'est pas réclamé.
- Preuve exécutée, avec une seule facture intermédiaire émise : `tranche_exigible(…, 'pose')` rend `intermediaire`,
  `tranche_facturee(…, 'intermediaire')` rend `True`, `notifier_jalon_a_facturer(jalon pose)` rend `False`.
- Autre cas, par lecture : rien n'est facturé à « Installé », la liste montre deux lignes `intermediaire` que seul le
  libellé du jalon distingue.
- Le constructeur a dit la limite, mais a livré la tâche comme faite. Aucun test à base ne couvre le Given complet.

### 3. SÉRIEUX : aucun échéancier du produit n'a de tranche « pose » (ACHT1514), question pour Reda

- Où : `jalon_reception.py:23` (`CLES_TRANCHE_PAR_PHASE`) attend `pose` ou `installation`. Ces clés ne sont ni dans
  `apps/ventes/utils/company_settings.py:46` (`JALONS_CONNUS`), ni dans les échéanciers par défaut
  (`quote_engine/conditions_commerciales.py:55-72`), ni parmi les jalons proposés à l'écran
  (`frontend/src/features/ventes/echeancierEdition.js`, `JALONS_PROPOSES`).
- Effet : la moitié « Installé » de D-CHL5-23 ne se déclenche pour aucun devis fait avec les choix du produit. Seul un
  `type` libre envoyé par l'API le permettrait.
- Cas concret : en industriel (30 / 40 / 20 / 10), la tranche `mise_en_service` de 20 % est intermédiaire et n'est liée
  à aucune étape. Preuve exécutée : `tranche_exigible` à « Installé » rend `None`.
- **Question** : la tranche « mise en service » est-elle la « tranche pose » de D-CHL5-23 ? Le constructeur ne parle que
  du 30/60/10 (rien d'inventé à « Installé », ce qui est juste).

### 4. SÉRIEUX : signer le bon de livraison publie un PV de réception avant « Installé » (ACHT1428)

- Où : `apps/installations/views/installation.py:1128` (`signer_client`), qui ne contrôle que le chantier annulé, puis
  `apps/documents/builders.py:1384` (`figer_documents_signes`).
- Ce que fait le code : il fige en GED un document nommé « PV de réception <réf> » et en donne la lecture au client dans
  « Mes documents » du portail (`builders.py::_partager_au_client_portail`), à n'importe quelle étape.
- Attendu : « le serveur refuse d'émettre le PV de réception avant Installé » (`DECISIONS-2312.md`, ligne ACHT1428). Le
  téléchargement interne du même PV est, lui, refusé avant « Installé » (`apps/documents/views.py::_refus_etat`).
- Scénario : livraison signée à « Matériel commandé ». Le client dont le portail est ouvert peut lire un PV de réception
  signé pour une pose qui n'a pas commencé.
- Le comportement est ancien, pas une régression du lot. Le constructeur l'a signalé et l'**orchestrateur** l'a laissé
  tel quel (« ce n'est pas le PV de réception »). Le motif ne tient qu'à moitié : signer une livraison avant « Installé »
  est légitime, publier le PV avec ne l'est pas. Ce choix revient à Reda.
- Piste : à la signature avant « Installé », ne figer que le bon de livraison.

### 5. MINEUR : le motif du saut n'existe pas (ACHT1500)

- Où : `regles_etape.py:88` (`_sauter`). Le journal porte le saut, les étapes et l'auteur, pas de motif.
- Attendu : la tâche demande un « passe-outre motivé » et « une ligne de journal (saut, auteur, motif) » ; le brief de
  la lane dit « avec son motif » ; `BRIEF-REJEU-LOT3.md` P7 fait valider « avec un motif ».
- Cause dite par le constructeur : le mécanisme commun `core/passe_outre.py` n'a pas de champ motif. Donc soit le
  mécanisme le gagne, soit la décision est relue (D-CHL5-21 ne parle que d'une « ligne au journal »).

### 6. MINEUR : le journal peut dire qu'un PV a été émis alors qu'il ne l'a pas été (ACHT1428)

- Où : `regles_etape.py:186` (`refus_emission_pv_reception`) écrit la ligne **avant** `services.emettre`
  (`apps/documents/views_contrats.py::ActeEmettreView`), sans transaction commune.
- Scénario : le Directeur passe outre sur un PV dont l'émission est refusée ensuite (acte déjà émis, paiement non
  enregistré). Réponse 409, mais le journal garde « Passe-outre du directeur : Émission du PV… ». Déclaré par le
  constructeur.

### 7. MINEUR : la raison « bon au brouillon » n'est affichée nulle part (ACHT1908)

- `statut_raison` est bien servi par `commander-besoin`, mais `grep` sur `frontend/src` ne le trouve que dans une donnée
  de test (`ChantierApprovisionnement.test.jsx:82`). `ChantierApprovisionnement.jsx` et `MaterielChantiers.jsx`
  affichent « brouillon, à envoyer au fournisseur », sans dire que le chantier reste « Signé » ni pourquoi.
- Attendu : « le brouillon laisse le chantier Signé avec une raison en clair ». La correction est côté écran.

## Ce que j'ai cherché et trouvé correct

| Question | Réponse | Établi par |
|---|---|---|
| Un saut contourne l'acompte, une étape bloquante ou la 82-21 | non, chaque étape passe par `changer_statut_chantier` | lecture, test sans base |
| Saut partiellement écrit | non, `transaction.atomic` autour du saut et du PATCH | lecture |
| En-tête accepté d'un non-Directeur | non | test sans base vert |
| Fausse alerte « à facturer » si le saut est annulé | non, e-mail, WhatsApp et push partent en `transaction.on_commit`, la ligne interne est annulée avec le reste | lecture de `notifications/services.py::notify` |
| Jalon ou rappel joué deux fois | non, même ligne et verrou `rappel_facturation_envoye` | lecture |
| Tranche encore due après un recul | non, jalon remis à non atteint | lecture |
| Tranche perdue après révision du devis | non : `_rattacher_chantier_de_revision` met le chantier sur la V2 acceptée. La réserve du constructeur ne gêne pas ce parcours | lecture |
| Avance automatique sur un bon au brouillon | non ; le PATCH manuel reste permis, figé par le gel | lecture |
| Autre route qui passe un acte PV de brouillon à émis | non, `emettre` seul ; `modifier` et `regenerer` partent d'un acte déjà émis | lecture |
| Société lue du corps, prix d'achat ou marge exposés, import interdit | rien trouvé dans ce lot | lecture |
| Test affaibli | non ; `tests_revue_chantier_appro.py` suit la nouvelle règle | diff |

### Gel K10

- `test_gel_l5_chantiers.py` et `test_regime.py` sont **non modifiés** (`git diff --stat origin/main...HEAD` vide).
- Aucun test du gel ne devrait tomber à cause de ce lot. Tous les corps liés aux étapes ont été lus, dont
  `MatriceTransitionsTests` et `EffetsDesPasTests`, mais ceux à base n'ont pas été exécutés.
- Sur ce poste, `EmpreintesContratsTests::test_sha256_des_cinq_contrats` est **rouge** (5 sous-cas). Cause : fins de
  ligne CRLF de la copie Windows. Les empreintes du contenu enregistré dans git (`git show HEAD:…`) sont les cinq
  attendues : ce n'est pas un défaut du lot. Le constructeur l'annonce vert, je ne l'ai pas reproduit ici.

## Pas regardé

- Aucun test à base : saut complet, recul, PATCH, envoi réel d'un bon, émission réelle d'un PV.
- `flake8`, `lint-imports` et les scripts de garde : déclarés verts par le constructeur, non relancés.
- Le contenu du PV figé trop tôt (constat 4), et s'il est refigé quand le chantier avance.
- Si des devis réels portent `type: 'intermediaire'` au lieu de `materiel` : leur tranche matériel ne deviendrait pas due.
- Le dialogue « Passer outre » à l'écran.

## OPTIONNEL

- `regles_etape.py:193` (`garder_emission_pv_reception`) n'a aucun appelant hors des tests, alors que le contrat JSON la
  présente comme « la garde complète ».
- La docstring de `avancer_materiel_commande_si_couvert` parle encore d'une « tentative au brouillon ».
- Pas de rattrapage des chantiers déjà au-delà de « Matériel commandé » : leur tranche matériel ne deviendra pas due.
- Réceptionner un bon resté au brouillon (`apps/stock/services.py:1729-1745`) ne tente pas l'avance du chantier (ancien).
