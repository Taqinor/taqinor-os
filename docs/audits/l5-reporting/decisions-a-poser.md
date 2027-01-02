# Décisions du fondateur — campagne L5 Reporting

Écrit le 01/01/2027 par la session cloud. **Posé à Reda par le bureau le 01/01/2027 (outil de question, maquettes 01, 02
et 06 montrées) : toutes les lignes sont répondues**, sauf D14 et D20 (sans objet) et D19 (non posée, tâches parquées).
La session cloud n'a pas vu ces réponses de Reda elle-même : elle les tient du bureau. Chaque réponse est écrite sous sa
question. Ce qui change un chiffre servi se construit sur la branche ; le merge attend la preuve à l'écran par le bureau.

Rappel : aucun chiffre ci-dessous n'a été mesuré sur les vraies données ; les exemples viennent de la lecture du code.

## Le tour de questions, prêt à poser (recommandation partout = option 1)

Chaque choix est DESSINÉ dans `maquettes/06-choix.html`. Ordre conseillé : les 6 premières lignes sont de vrais choix du
fondateur ; les suivantes ont une réponse de la maison, à confirmer d'un seul « oui pour tout ».

| Ordre | Question en une phrase | Décisions | Recommandation |
|---|---|---|---|
| 1 | Un seul sens par mot dans tout le logiciel (encaissé, CA, signé, taux, délai) ? | D1, D3, D6, D22 | Oui : argent reçu à la date du paiement ; CA = factures moins avoirs, HT ; signé = devis accepté, à sa date ; pose = fin du chantier |
| 2 | La page du matin montre ces 7 chiffres, puis « À traiter » ? | D8 | Oui, même page pour tous, selon les droits |
| 3 | La commerciale voit son objectif ; voit-elle sa commission ? | D9 | Objectif oui, commission non |
| 4 | Peux-tu transmettre ce que ton comptable reçoit chaque mois, et ton régime de TVA ? | D15 | Oui : un exemple suffit |
| 5 | Un seul système d'envois programmés, créé à l'écran ? | D16 | Oui |
| 6 | Un endroit par sujet : créances sur la balance âgée, rapports libres sous une entrée ? | D12 | Oui |
| « Oui pour tout » | Valeur d'un lead signé = devis signé en vigueur | D2 | déjà ta règle D-ADEV-1 |
| « Oui pour tout » | Retirer l'onglet « Classement » | D10 | déjà dit pour le suivi : « pas de classement » |
| « Oui pour tout » | Nouvel écran à côté de l'ancien jusqu'à ton accord écrit | D13 | rien ne disparaît sans toi |
| « Oui pour tout » | Un retard compte dès le premier jour | D4 | comme l'écran Factures |
| « Oui pour tout » | Marge : annulés exclus, « coût manquant » écrit | D5 | après vérification que les coûts sont saisis |
| « Oui pour tout » | Mois entamé comparé aux mêmes jours du mois d'avant | D7 | sur la page du matin et « Mes chiffres » |
| « Oui pour tout » | Retirer l'écran de réglage qui n'agit sur rien | D11 | il n'a aucun effet aujourd'hui |
| « Oui pour tout » | « MAD », milliers séparés par une espace | D21 | l'espace est déjà là ; « DH » et « MAD » sont encore mêlés sur `main` |
| « Oui pour tout » | Visites, contrats, garanties vus par qui lit le SAV ; archive = droits du chantier | D17, D18 | déjà construit |
| « Oui pour tout » | Qui voit un rapport sans pouvoir l'exporter ne le reçoit pas non plus en fichier par e-mail | D23 | comme le stock (D-ADRG-15) |
| Hors Reporting | NTMKT46 et NTMKT47 restent parquées | D19 | ne pas poser ici |

Sans objet : D14, D20.

## A. Ce que les chiffres veulent dire (change un chiffre servi)

**D1 — « Encaissé du mois » (F5).** Aujourd'hui Reporting affiche le hors-taxes des factures ÉMISES dans le mois et
payées ; Ventes affiche le TTC reçu à la DATE du paiement. Une facture de décembre payée en janvier compte en décembre
d'un côté, en janvier de l'autre.
1. Argent reçu dans le mois, à la date du paiement, en TTC, lu chez Ventes (une seule définition partout).
2. Même chose mais affiché en HT.
3. Garder les deux, avec deux noms différents.
Coût si faux : le chiffre du matin ne recoupe pas la banque.
> **Répondu par Reda via le bureau, 01/01/2027 : choix 1. Encaissé = argent reçu, à la date du paiement, TTC.**

**D2 — Valeur d'un lead signé (F6).** Aujourd'hui « Gagnés » prend le DERNIER devis, même en brouillon (signé à
100 000, version 2 en brouillon à 120 000 → 120 000 affiché).
1. Le devis signé en vigueur (déjà la règle D-ADEV-1), HT ou TTC selon la carte, toujours écrit.
2. Garder le dernier devis.
> **Répondu par Reda via le bureau, 01/01/2027 : choix 1. Le devis signé en vigueur.**

**D3 — Un mot, une définition (F3, critère K12).** Reporting a 3 « CA », 4 « taux de conversion », 3 « délais lead →
signature », 2 « CA signé » (TTC et HT), et des créances qui diffèrent de la balance âgée.
1. CA = factures moins avoirs, HT (D-ASOC-5) ; CA signé = HT à la date de signature ; taux de signature (un seul nom) = devis signés
   / devis envoyés sur la période ; délai = du premier contact à la signature ; créances = celles de la balance âgée.
2. Me donner tes propres définitions, mot par mot.
> **Répondu par Reda via le bureau, 01/01/2027 : choix 1. CA = factures moins avoirs, HT ; signé = HT à la date d’acceptation ; taux de signature = signés / envoyés sur la période ; délai = du premier contact à la signature ; créances = balance âgée.**

**D4 — Alerte « encours échu ».** Elle oublie aujourd'hui les retards de 1 à 30 jours.
1. Tout retard compte dès le premier jour.
2. Garder le seuil de 30 jours, mais l'écrire dans le libellé.
> **Répondu par Reda via le bureau, 01/01/2027 : choix 1. Tout retard compte dès le premier jour.**

**D5 — Marge par chantier (F16).** Les chantiers annulés sont comptés, et un coût manquant vaut zéro sans le dire.
1. Exclure les annulés et écrire « coût manquant » ; le bureau regarde d'abord si nos coûts sont réellement saisis.
2. Retirer ce rapport tant que les coûts ne sont pas saisis.
> **Répondu par Reda via le bureau, 01/01/2027 : choix 1. Exclure les annulés et écrire « coût manquant ». Le bureau vérifie d’abord que les coûts sont réellement saisis.**

**D6 — « kWc signés » et « délai signature → pose » (F17).** Aucun produit étudié n'en publie une définition.
1. kWc signés = puissance des devis signés en vigueur dans la période ; délai = de la signature à la fin de pose.
2. Ne pas les afficher.
> **Répondu par Reda via le bureau, 01/01/2027 : choix 1. kWc signés = puissance des devis signés en vigueur ; délai = de la signature à la fin de pose.**

**D7 — Comparaison avec la période précédente (F12 et constat de la lane B).** Le serveur calcule une comparaison
qu'AUCUN écran n'affiche.
1. L'afficher sur le regard du matin, mois entamé comparé aux mêmes jours du mois précédent.
2. La retirer du serveur.
> **Répondu par Reda via le bureau, 01/01/2027 : choix 1. Comparaison affichée sur le regard du matin, mois entamé comparé aux mêmes jours du mois précédent.**

À savoir pour D3 : les maquettes montrent le nombre de devis signés avec leur montant TTC (01) et le signé HT de la
commerciale (02). Les deux existent ; chaque carte écrit le sien. Une seule base partout serait un choix de plus.

## B. Ce que montrent les écrans

**D8 — Contenu du regard du matin (F1).** Voir `maquettes/01-regard-du-matin.html`.
1. Sept chiffres (encaissé du mois, à encaisser dont en retard, CA facturé, devis envoyés, devis signés, pipeline,
   chantiers en cours) puis la liste « À traiter » ; même page pour tous, bornée à la portée du rôle.
2. Une autre liste de chiffres (à donner).
> **Répondu par Reda via le bureau, 01/01/2027 : choix 1. Les sept chiffres puis « À traiter », même page pour tous, bornée aux droits.**

**D9 — Mes chiffres de la commerciale (F10).** Période au choix, objectif, réalisé, reste.
1. Avec l'objectif, SANS la commission affichée.
2. Avec l'objectif et la commission.
3. Sans objectif.
> **Répondu par Reda via le bureau, 01/01/2027 : choix 1. Avec l’objectif, SANS la commission.**

**D10 — Onglet « Classement » du tableau commercial (F18).** Il existe déjà et classe les personnes, alors que ta
décision du 30/09/2026 dit « pas de classement ».
1. Le retirer.
2. Le garder pour le Directeur seul.
3. Le garder tel quel.
> **Répondu par Reda via le bureau, 01/01/2027 : choix 1. Retirer l’onglet « Classement ».**

**D11 — Écran « Configuration des tableaux de bord » (S6).** Son réglage n'a d'effet nulle part.
1. Le retirer du menu.
2. Le faire marcher.
> **Répondu par Reda via le bureau, 01/01/2027 : choix 1. Retirer l’écran du menu.**

**D12 — Écrans à fondre (S7).** Les créances se lisent à 4 endroits ; plusieurs écrans portent des noms proches.
1. Créances à un seul endroit (la balance âgée) ; « Rapports croisés » et « Mes rapports » sous une seule entrée.
2. Ne rien fondre, seulement renommer.
> **Répondu par Reda via le bureau, 01/01/2027 : choix 1. Créances à un seul endroit (la balance âgée) ; « Rapports croisés » et « Mes rapports » sous une entrée.**

**D13 — Écran refait à côté de l'ancien (S13).**
1. Le nouvel écran vit à côté de l'ancien, avec un lien « Ancien écran », jusqu'à ton accord écrit.
2. Remplacement direct.
> **Répondu par Reda via le bureau, 01/01/2027 : choix 1. Nouvel écran à côté de l’ancien, lien « Ancien écran », jusqu’à son accord ÉCRIT.**

**D14 — Bouton « masquer les montants » (S11)** : SANS OBJET, ne pas poser. La recherche « pages lues » n'a trouvé
qu'un seul demandeur ; rejeté pour l'instant, à rouvrir si tu montres l'écran à des clients.

## C. Comptable et envois

**D15 — Paquet du mois pour le comptable (F7).** J'ai besoin de ce que TON fiduciaire attend : le modèle de fichier,
les colonnes, et ton régime de TVA (débits ou encaissements). Sans cela le paquet serait deviné.
1. Tu me transmets un exemple de ce qu'il reçoit aujourd'hui ; le paquet le reproduit, avec les factures PDF en ZIP (les
   cabinets marocains lus demandent des pièces, pas un fichier) et une colonne « retenue » sur les encaissements.
2. Construire sur le format courant (journal + encaissements + balance + factures PDF) et le lui faire relire.
> **Répondu par Reda via le bureau, 01/01/2027 : choix 2. Construire le format courant (journal + encaissements + balance âgée + factures PDF), puis le faire relire par son comptable. Le régime de TVA (débits ou encaissements) reste INCONNU : le paquet écrit « régime à confirmer », jamais une valeur par défaut muette.**

**D16 — Envois programmés (F11).** Le serveur sait envoyer des rapports par e-mail, mais aucun écran ne permet de
créer un envoi, et le constructeur a un second système d'envoi à part.
1. Un seul système, créé depuis l'écran, qui écrit la période couverte et prévient en cas d'échec.
2. Retirer les envois programmés.
> **Répondu par Reda via le bureau, 01/01/2027 : choix 1. Un seul système, créé depuis l’écran, qui écrit la période couverte et prévient en cas d’échec.**

**D21 — Écriture des montants (B2).** « MAD » partout ; pour les milliers, les sources marocaines se contredisent.
1. Espace : « 1 720 000 MAD » (écriture des maquettes).
2. Point : « 1.720.000 MAD ».
> **Répondu par Reda via le bureau, 01/01/2027 : choix 1. « MAD », milliers séparés par une espace.**

**D22 — Quelle date fait foi (F17).** Une phrase par mot : « signé » = date d'acceptation du devis ; « pose terminée » =
date de fin du chantier ; un chantier sans date de pose est compté à part, jamais avec une durée inventée.
1. D'accord avec ces phrases.
2. Autres dates (à donner).
> **Répondu par Reda via le bureau, 01/01/2027 : choix 1. D’accord avec ces phrases.**

## D. Déjà construit sur la branche — à confirmer

**D17 — Droits resserrés (lot 1, dans la PR).** La cloche et le calendrier ne montrent plus les visites de maintenance,
contrats et garanties qu'à qui peut lire le SAV. Effet : Magasinier, Commercial terrain et Admin RH ne les voient plus ;
Commercial, Technicien, Responsable et Viewer les gardent.
1. D'accord.
2. Rendre ces informations à un de ces trois rôles (lequel).
> **Répondu par Reda via le bureau, 01/01/2027 : choix 1. D’accord : Magasinier, Commercial terrain et Admin RH ne voient plus visites, contrats et garanties dans la cloche et le calendrier.**

**D18 — Archive d'un chantier.** La lane a laissé l'archive suivre la portée de la fiche du chantier (test existant).
1. Garder.
2. La réserver au Responsable et au Directeur.
> **Répondu par Reda via le bureau, 01/01/2027 : choix 1. Garder.**

## E. Hors Reporting, pour mémoire

- **D19 — (non posé le 01/01/2027 : les tâches restent parquées)** NTMKT46 et NTMKT47** (module marketing parqué) : les garder parquées (recommandé) ou les retirer du plan.
- **D20 — Recherche « pages lues »** : SANS OBJET, ne pas poser. Une session à part lit les pages sur la branche
  `l5-reporting/recherche` (01/01/2027).

**D23 — Fichier reçu par e-mail sans le droit d'exporter.** Un compte qui peut voir les rapports mais pas les exporter est refusé
au bouton d'export, et reçoit pourtant le même fichier si on l'inscrit à un envoi.
1. Il ne reçoit rien, avec le motif dans l'historique (règle déjà posée pour le stock, D-ADRG-15).
2. L'inscription par un collègue vaut autorisation.

> **Répondu par Reda via le bureau, 01/01/2027 : choix 1. Il ne reçoit rien, avec le motif dans l’historique.**
## F. Réponses du 02/01/2027, rapportées par le bureau Ventes

**D24 — Compter « devis envoyés » dans un mois.** Novembre montrait 74 sur un écran et 86 sur un autre.
> **Répondu par Reda via le bureau, 02/01/2027 : « Once per file, in the month first sent ».** Un dossier (versions et renvois)
> compte une fois, au mois de son premier envoi, avec la même règle sur tous les écrans. Construit : `patchs/devis-envoyes.patch`, tâche L5F962.

**D25 — Objectifs du CRM avant taxe.** Question posée : « Reporting now reads sales targets before tax, as you decided, but the CRM screen where
targets are typed still takes them with tax. May a small CRM change make that screen take targets before tax (additive, existing targets converted
once)? »
> **Répondu par Reda via le bureau, 02/01/2027 : « Yes, convert existing ».** L'écran prend des cibles HT, celles déjà saisies sont converties une
> fois, rien n'est à ressaisir. REMPLACE la réponse du même jour « il ressaisit les cibles une fois, aucune conversion silencieuse ».
> Construit : `patchs/objectifs-hors-taxe.patch`, tâche L5F958, compte à blanc `patchs/compter_cibles_ca.py`. Pas encore appliqué.

**D26 — Lien d'un rapport envoyé par WhatsApp.** Question posée : « A scheduled report sent by WhatsApp carries a link that opens the report
without logging in, for 7 days. Is that acceptable? »
> **Répondu par Reda via le bureau, 02/01/2027 : « Require login ».** Le lien ouvre le rapport seulement après connexion à l'ERP ; un message transféré
> ne montre rien. Construit dans cette branche : plus aucune route à jeton pour ces rapports, un ancien lien répond 404. Hors périmètre : L5F963.
