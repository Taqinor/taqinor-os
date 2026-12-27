# Critique adverse du diff serveur, lot 7 (origin/main...7a13e1940d, backend/)

Lecture seule. Exécutions en Python pur, hors base. Aucun test du projet lancé. Scripts et sorties dans ce dossier.

## BLOQUANT

### B1. Des montants en K et des parts en % restent lisibles au Technicien dès qu'un mot de matériel est dans la même phrase
- Où : `backend/django_core/core/montants_ecrits.py:836` (« matériel nommé », formes `k m`, place `segment`), `:858` (« pourcentage de matériel », `segment`), `:859` (« avancement », `segment`) et `:882-883` (`contexte_technique` : le mot d'argent ne l'emporte que si `forme == 'pct'`, jamais pour `k` et `m`).
- Décision : D-CHL5-92 (`docs/audits/decisions.yml:10417`) dit « sans mot de matériel À CÔTÉ ». Le code accepte le mot n'importe où dans le segment.
- Exécuté (`exp5.py`, `sans_montant_pour_lecteur_sans_droit`), phrases rendues ENTIÈRES :
  - « Karim demande 5K pour poser les panneaux »
  - « Le client a dit 45K pour l'onduleur et les panneaux »
  - « Le client propose 60K pour 12 panneaux »
  - « Les panneaux nous reviennent à 18K », « On a eu l'onduleur à 14K chez Sofia » (prix d'achat)
  - « facture onduleur 14K » (mot d'argent présent, ignoré), « Reste 20K sur le kit », « Le kit complet à 85K », « kit 5 kWc 65K »
  - « on prend 15 % sur l'onduleur », « 20 % sur les panneaux pour Karim », « Karim prend 10 % des travaux finis »
- Témoins bien masqués : « Karim 12K », « Payé 12K pour l'onduleur », « Prix onduleur : 45K », « Remise 5 % sur l'onduleur ».
- Portée : ce n'est PAS une régression (ces phrases étaient lisibles avant le lot) et je n'ai trouvé aucune limite déclarée pour ce cas dans `core/tests/test_montants_ecrits.py`. Classé bloquant par la règle « une fuite de montant est toujours un défaut de correction ». « Le kit complet à 85K » et « l'onduleur à 14K » peuvent se défendre à la lettre (mot voisin) ; « Karim demande 5K pour poser les panneaux » et « facture onduleur 14K » non.
- Pistes (non essayées) : mot d'argent prioritaire aussi pour `k` et `m` ; mot de matériel exigé au voisinage immédiat ; « à / pour / demande / propose / reste / revient » juste avant le nombre l'emporte. « Onduleur Deye 12K posé », « Huawei 10K » doivent rester lisibles.

## À DIRE (limites à écrire dans la PR)

1. Nombres longs lisibles à tort (`montants_ecrits.py:811`, `:815`, `:822`) : « puissance 6 kWc pour 72000 », « Chantier Casablanca 85000 », « le client de Tanger 45000 », « villa 85000 », « intervention 1500 ». Collés à un mot de matériel (exception admise par la décision) : « Onduleur 14500 », « Panneaux 21000 », « Kit 65000 ». Avec un séparateur (« Villa 145 000 », « Kit 65 000 », « Onduleur Deye 18 500 ») tout est masqué. Exécuté. À corriger avec B1 si le voisinage est resserré : même famille.
2. Noms de fichier : `records/selectors.py::nom_lu` garde la détection stricte ; « marge 20 %.pdf », « Karim 12K.pdf » restent lisibles. Choix écrit dans le code (`montants_ecrits.py:950-952`).
3. SCIM : `apps/identity/scim.py:282-284` renomme un Directeur ou un super-admin (`userName`) sans la garde que l'API applique, alors que l'e-mail est gardé juste au-dessus. SCIM peut aussi désactiver un Directeur qui n'est pas le dernier (voulu selon la docstring). Il faut un jeton `ScimToken` ; aucune vue API n'en crée (grep).
4. `supprimer-photo` détruit encore : `apps/installations/views/intervention_liens.py:460-461` efface le fichier et la ligne d'une photo libre d'intervention, alors que `apps/records/views.py:1314-1317` envoie désormais la même photo à la corbeille. Réel, antérieur au lot, documenté (« comme hier »), contraire à « rien n'est supprimé sur un chantier ». Les photos portées par un PV signé sont protégées sur cette route.
5. Photo d'une livraison signée : `records/views.py:1314` ne garde que les pièces attachées à un chantier ou une intervention. `PreuveLivraison.photo` accepte toute pièce de la même société ; attachée à un autre objet, elle est détruite par la route des pièces (`:1318-1319`) sans garde. Lu, non exécuté ; aucun écran n'appelle `createPreuveLivraison` (grep), donc par l'API seulement.
6. `supprimer-memo` (`views/intervention.py`, vers 1654) détruit l'audio d'un mémo. Antérieur au lot.
7. Formulation : l'échéancier d'un devis ACCEPTÉ se réécrit SANS passe-outre (`ventes/domain/modifiabilite.py:66`, D-VNT-3, inchangé). Le passe-outre concerne refusé et expiré. Ne pas écrire dans la PR « un échéancier différent d'un devis accepté demande toujours le passe-outre ».

## Verdict par point

| Point | Verdict | Méthode |
|---|---|---|
| 1. D-CHL5-95 | ok, sauf SCIM `userName` (À DIRE 3). Aucune élévation trouvée par `role` ni `is_superuser` ; 2FA et sessions ne portent que sur soi-même ; les cinq contrôles par nom de rôle (statuspage, export_registry, maintenance_windows, sla, core/views) acceptent le super-admin | lu |
| 2. Détection stricte | ok : 0 écart avec origin/main sur 735 textes ; aucun document client n'appelle la détection large | exécuté |
| 2. Détection large | partiel : B1, À DIRE 1. Texte technique : sur environ 75 phrases, seul « DH 63 » seul est masqué (D-CHL5-93) | exécuté |
| 3. D-CHL5-94 | ok : autre société 404 / refusé, clôturé sans passe-outre refusé, aperçu sans montant | lu |
| 4. D-CHL5-96 | partiel : À DIRE 4 et 5 | lu |
| 5. D-CHL5-97 | ok | lu |
| 6. Échéancier identique | ok : ordre, libellé, espace, casse, unité, date, payeur, délai, jalon, 30.001, +0,001 MAD donnent « différent » ; « 30.00 » en texte et une clé inconnue donnent « identique ». En MAD, la dernière tranche est recalculée au reste, donc une valeur envoyée fausse y est sans effet | exécuté (`exp4.py`, fonctions extraites du fichier) |
| 6. `trace_si_change` | rien trouvé : compare toutes les colonnes du devis et ses lignes | lu |
| 7. Champs JSON | ok : clé supprimée, vidée, retypée, `null`, clé avec NUL ou espace, plus de 10 clés, liste vidée ou réordonnée, listes imbriquées : le texte réservé est conservé à chaque fois | exécuté (`exp3.py`) + lu pour les vues |

## Coût sur texte hostile de 4 000 caractères (11 processus en parallèle, donc gonflé)
- « 9 » x 4000 : main 12,9 s ; stricte lot 7 6,7 s ; large 8,3 s.
- « DH 63 » x 666 : main 4,9 s ; stricte 6,6 s ; large 4,7 s.
- « 12,5 % » x 570 : 14 ms en strict, 338 à 411 ms en large. Texte réaliste : environ 0,1 s.
- Le coût de plusieurs secondes existe déjà sur origin/main ; le lot ne l'aggrave pas nettement.

## FACULTATIF
- Plusieurs secondes sur 4 000 chiffres d'affilée (déjà sur main).
- `_signatures` prend la date la plus récente : une réserve levée entre deux signatures libère sa photo.
- `caracteristiques` : une valeur purement numérique (`{'prix': '12000'}`) n'est pas reconnue comme réservée (contexte « valeur de champ »).
- Autres écritures lisibles : « marge vingt pour cent », « coef 1,35 », « 18 briques de marge ».
- La fiche de synthèse SAV interne suit le masque du lecteur, comme avant.
- `?client=<id>` laisse un responsable lire le nom d'un client de sa société.

## NON VÉRIFIÉ
- Aucun test du projet, aucune requête HTTP, aucune base : les points 1, 3, 4 et 5 sont lus, pas exécutés.
- Les autres écritures possibles de `Reserve.photo`.
- Les nouveaux tests du lot : seulement parcourus pour la couverture.
- Le comportement concurrent (deux désactivations simultanées des deux derniers Directeurs).
