# Lot 4, lane B : restes de Ma journée et droits du Technicien

Branche `lane/l5ch4b-journee`, tirée de `137d610aa7`. Aucune PR, aucune fusion, aucun déploiement, aucune migration.

**Rien n'a été vu sur la pile de revue.** Deux points seulement ont été mesurés dans un navigateur, sur un banc à réponses simulées : l'onglet Trajet et la journée vide. Aucun PDF n'a été ouvert. Les tests avec base sont écrits, **non joués**.

## 1. Points mineurs des rejeux 11, 12 et 13

| Point | Sort | SHA |
|---|---|---|
| P48-02 lien mort envoyé au client | Corrigé. Le serveur refuse (409, avec le motif, aucun jeton créé) tant que la page publique ne s'ouvrirait pas : non terminée, annulée, close depuis plus de 90 jours. Une seule règle pour la page, le lien et la clé `rapport_partageable`. À l'écran, bouton inactif avec la vraie raison ; « Couper le lien » reste actif | `c8c89a6951`, `21764aea56`, `40a7af1eca` |
| P48-03 phrases coupées dans les PDF | Rien construit : question 1 | |
| P48-04 refus à côté du sujet | Corrigé. Le refus nomme le compte rendu et renvoie à la note. Droits inchangés | `2d906d2f7a` |
| P49-04 onglet Trajet qui déborde | Corrigé. Banc simulé, contenu / cadre : 924/405 px avant, 405/405 après à 1280 px ; de même à 390 et 320 px | `55a9d038fb` |
| P410-01 mémo muet pour l'Admin Ventes | Corrigé. Le serveur ne sert plus l'adresse d'un son que sa route refuse à ce compte ; l'écran dit « Votre compte ne peut pas écouter cet enregistrement ». Un son illisible pour une autre raison se dit aussi | `c7c383c78b`, `003471532c`, `5b44b702d1` |
| P410-03 mémos comptés comme photos | Corrigé dans la galerie, les photos obligatoires, le PDF et la page publique. Le compteur de Fin de journée et d'Aujourd'hui est corrigé par `34b1e9d651` (lane `l5ch4-reserve-conflit`), non refait ici | `6728cfe945`, `fab269edd8` |
| Suppression d'une photo sans confirmation (rejeu 13, « à vérifier ») | Corrigé : la question nomme la photo | `fab269edd8` |
| P410-02, P410-04, P49-01, P49-02, P49-03, P49-05 | Déjà corrigés dans la tête, relus dans le code | |
| P46-03 « Il manque 1 800 » | Inchangé : sans devise, déjà jugé partiel et non bloquant | |
| P43-05 | Inchangé : le Directeur y a droit | |

Défaut trouvé en plus, `1ea6262d3a` : la fin de journée ne regardait que le technicien désigné. Un simple membre de l'équipe gardait donc sa journée ouverte à l'écran après le retour au dépôt. Elle suit maintenant les mêmes arrêts que Ma journée.

## 2. Journée vide (`rev_technicien2`)

Compte non rejoué : lu dans le code, page d'accueil affichée sur le banc simulé.

| Endroit | Ce qui est dit | Geste offert |
|---|---|---|
| Ma journée sans arrêt | « Aucune intervention aujourd'hui. Si vous attendiez un chantier, prévenez votre responsable. » (`dd5abed1cc`) | Aucun geste de chantier |
| Demain | « Aucune intervention prévue demain » | Aucun |
| Carte et liste | « Aucun arrêt aujourd'hui : ni carte ni liste à afficher. » (`dd5abed1cc`) | Aucun |
| Fin de journée, Sur le toit | « Cette intervention n'est pas dans votre journée. » | Retour |
| Mes positions du jour | « Aucune position relevée aujourd'hui. » ; en échec, dit de fermer puis rouvrir le volet (`1a658e9ec4`) | Aucun |
| Hors ligne, jamais ouvert | « Tournée indisponible — vérifiez la connexion » | Réessayer |

Aucun de ces états n'offre un geste que le serveur refuserait : départ, arrivée, retour, position et note demandent tous une intervention.

## 3. Documents (garde de fusion)

| Relevé | Source et correction | SHA |
|---|---|---|
| « rev_solo » | Liste de réaffectation partagée (`kanbanAffectation.jsx`) : le nom servi, jamais l'identifiant | `5cd51091fa` |
| « 8.10 kWc », « 14.00 » | Format français commun (`core/affichage_chantier.py`) : bon de livraison, PV, dossier, attestation, compte rendu, matériel des actes | `ef906c6d5c` |
| « Rabat, Rabat » | La ville n'est plus répétée quand l'adresse finit par elle ; même règle sur la fiche chantier | `a9217c7e8d`, `1ea6262d3a` |
| « Chraibi Omar » | Prénom puis nom | `314f8a706b` |
| Garantie sur « Installation et mise en service » | Fiche de remise : une prestation n'a plus de garantie constructeur ; nombres, ville et nom corrigés aussi | `2d9aa1e547` |

Heure en avance au pied des PDF : prise par `31f60dd6e7` (autre lane). Reste ouvert : « Remis au client le » peut donner le lendemain entre 23 h et minuit.

## 4. Vérifications

- Écran, suite entière : 16 228 tests sur 16 228 (1 170 fichiers) et 4 747 sur 4 747 (`node --test`). Lancée avant `003471532c` ; le fichier de la Réception, seul changé depuis, rejoué après : 52 sur 52.
- Serveur, tests sans base : 16 sur 16. Rouge prouvé sans la correction pour P48-02, P410-01, P410-03 et la fiche de remise ; non prouvé pour P48-04 et l'adresse de la fiche.
- lint-imports 22 sur 22 ; propriété des fichiers, doublons et étapes OK. Forme du code : la garde refuse ce clone superficiel ; son analyse, lancée depuis `137d610aa7`, ne relève rien.
- **NON JOUÉS (avec base)** : `tests_rejeu_lot4b`, `tests_lien_whatsapp`, `tests_wir264_liens_page`, `tests_zfsm2_lien_rapport`, `tests_montants_reserves`, `tests_journee_terrain`, `tests_prochaine_action`, les tests de positions GPS, ceux de `apps.documents` et de contrats, `test_extra_docs`, `test_quote_engine`.

Attentes de tests changées, à relire :
- `tests_montants_reserves` exigeait le son d'un mémo dans la galerie ; il exige maintenant l'inverse (P410-03).
- `tests_lien_whatsapp`, `tests_wir264_liens_page` : intervention terminée avant de demander le lien ; `tests_zfsm2_lien_rapport` : 409 après 90 jours (P48-02).
- `test_documents`, `test_adoc_documents_signes_figes` : « 6,6 kWc », « 9,5 kWc ».
- `ReceptionChantier.test.jsx` : nouvelle phrase du son inaccessible.

## 5. Au pli

Conflits mesurés par `git merge-tree`, à la tête `1ea6262d3a` :
- `dev-l5-chantiers-lot3` (`cd45cec818`, posé après ma base) : `views/chantier_fiche.py`.
- `dev-l5-chantiers-lot4` : `docs/CODEMAP.md` seul, déjà en conflit sans cette branche (elle n'y touche pas).
- `lane/l5ch4b-chantiers` : `kanbanAffectation.jsx` (même correction, garder l'une des deux) et `views/commissioning.py`.
- `lane/l5ch4-reserve-conflit` : `views/commissioning.py` et `ReceptionChantier.jsx`.

Dans `chantier_fiche.py` et `commissioning.py`, garder `juge_des_sons(request)` passé à `reception_du_chantier` et `ligne_reserve` : sans lui, P410-01 revient.

Fichiers hors de Ma journée, touchés pour le point 3 : `extra_docs.py` (fiche de remise ; le PDF du devis n'est pas touché), `kanbanAffectation.jsx`, `apps/documents`, `core/affichage_chantier.py`.

## 6. Questions fermées pour le fondateur

1. Quand un montant est retiré du PDF du compte rendu, écrire « [montant retiré] » à sa place ? Oui / non (non = la phrase reste coupée, comme aujourd'hui).
2. Téléphone partagé : envoyer au nom du technicien précédent ses positions restées en attente ? Oui / non (non = elles sont effacées).
3. Garder la ligne « Suivi actif » dans Ma journée ? Oui / non.

## 7. Arrêt et reprise

Travail arrêté le 25/12/2026, repris par la session locale. Tout est commité ; aucun point n'est à moitié fait.

Reste à faire :
1. Plier la branche (conflits au §5), puis jouer les tests avec base du §4 : aucun n'a tourné.
2. Lancer `check_forme_code.py` sur un clone complet.
3. Rejouer sur la pile : `rev_technicien2` (journée vide), un membre d'équipe après le retour au dépôt, l'Admin Ventes en Réception (chantier 73), le lien du compte rendu avant et après la fin de l'intervention 4.
4. Ouvrir les PDF du chantier 75 : bon de livraison, PV, dossier, attestation, fiche de remise, compte rendu.
5. Corriger « Remis au client le », qui peut donner le lendemain entre 23 h et minuit.
6. Vérifier que l'Admin Ventes peut faire « Ajouter », « Générer le pack de remise » et « Faire signer la réception » (rejeu 13, « à vérifier ») : non regardé ici.
7. Obtenir les réponses aux trois questions du §6 : aucune n'a encore de réponse.
