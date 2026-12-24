# Contre-vérification du tour 4 (pile réelle, tête 5f8ff3793f, 24/12/2026)

Écran 127.0.0.1:5261, serveur 127.0.0.1:8051. Captures : `../preuve-4/Contre-*.png`.
Des corrections plus récentes existent dans la branche ; ce tableau ne dit que ce que la pile testée montre.

| Point | Verdict | Preuve |
|---|---|---|
| 1a. PV de réception 75 : réserves et case | TIENT | « Aperçu du procès-verbal (PDF) » télécharge REC-202612-0008.pdf. Texte lu : case « avec les réserves ci-dessous » cochée, encadré RÉSERVES avec « Goulotte du garage à refixer » et « Étiquetage du tableau AC à compléter ». `Contre-1-reception-75`, `Contre-1-pv-75-p1` |
| 1b. PV de réception 77 : réserves et case | TIENT | REC-202612-0010.pdf : case cochée, « Joint d'étanchéité de la souche de toit à reprendre » (la seule réserve ouverte). `Contre-1-reception-77`, `Contre-1-pv-77-p1` |
| 1c. Frise et solde, PV 75 | NE TIENT PAS | Frise : acompte 24 300 réglé, livraison 48 600 « À régler », solde 8 100 (10 %) « À venir », soit 56 700 encore dus. Encadré juste dessous et article 2 : solde 24 300. Or 56 700 sont déjà encaissés et l'écran annonce « Reste à régler 24 300 DH ». `argent/` dit « Solde 30 % = 24 300 », le PV « Solde 10 % = 8 100 ». Même frise sur l'acte de livraison de 75 (livraison 48 600 « À régler », encadré 16 200). `Contre-1-pv-75-p2` |
| 1d. Frise et solde, PV 77 | TIENT | 114 000 + 19 000 = 133 000 = solde du PV = reste de `argent/`. `Contre-1-pv-77-p2` |
| 2. Acte de livraison sans pose fixée (71, Idrissi) | NE TIENT PAS | LIV-202612-0004, français et arabe, deux variantes : « Étape suivante : Pose le 24 décembre 2026 », le jour du clic ; `date_pose_prevue` est vide. `Contre-2-livraison-71-p1` |
| 3a. Technicien : créer une intervention | TIENT | `POST interventions/` : 403 `droit_manquant` ; relu : toujours la seule intervention 16 |
| 3b. Technicien : récurrence d'intervention | NE TIENT PAS | `POST recurrences-intervention/` sur 80 : **201**, récurrence n° 1 créée, mensuelle, relue par le Directeur (0 avant, 1 après). La fiche de 80 lui répond pourtant 404. `POST …/1/desactiver/` : 200 aussi pour lui |
| 3c. Technicien : dates | TIENT | `POST reporting/calendar/reschedule/` pour pose, mise en service et intervention : 3 × 403 `droit_manquant`. `PATCH interventions/16/` et `PATCH chantiers/80/` (date) : 403 `droit_manquant`. Dates relues inchangées |
| 4a. Directeur : recul de 2 étapes par `PATCH` | TIENT | Sans en-tête : 409 avec `passe_outre: directeur` et `passe_outre_effet`. Avec en-tête sans motif : 409 `motif_requis`. Avec motif : 200, et ligne au fil « Passe-outre du directeur : Recul du chantier … — motif : … ». `Contre-4-directeur-fiche` |
| 4b. Directeur : le même recul par l'écran | NE TIENT PAS | Glisser Planifié vers Signé : « Mouvement impossible : un chantier ne peut avancer ou reculer que d'une étape à la fois. » Aucune requête envoyée, aucun dialogue. `Contre-4-directeur-recul-ecran` |
| 4c. Directeur : dialogue « Passer outre » et motif | NE TIENT PAS | Vu sur le saut en avant Signé vers Planifié : le dialogue s'ouvre sans champ de motif (0 champ). « Passer outre » envoie la demande sans motif, le serveur répond 409 « écrivez le motif », le dialogue se ferme, la carte reste à Signé et, 5 s après, aucun message n'est affiché. `Contre-4-directeur-saut-dialogue`, `Contre-4-directeur-saut-confirme` |
| 5. Responsable | TIENT | Écran : un seul bandeau de refus, pas de « Passer outre », aucune requête. `PATCH` : 409 sans marque de passe-outre. En-tête forgé avec motif : 409 aussi, étape inchangée. `Contre-5-responsable-recul` |
| 6a. Commercial : `/chantiers/materiel` | NE TIENT PAS | « Accès refusé (403) » (`/chantiers/aujourdhui` aussi). `Contre-6-commercial-materiel` |
| 6b. Commercial : rail et en-tête de `/chantiers` | NE TIENT PAS | Page nue : ni rail, ni en-tête, ni retour, contenu collé au bord. `Contre-6-commercial-chantiers` |
| 6c. Admin ventes : Aujourd'hui, Planning, Matériel | NE TIENT PAS | Les trois : « Accès refusé (403) ». `/chantiers` s'ouvre avec rail et en-tête, mais le rail n'a que Chantiers, Parc posé, Plus. `Contre-6-adminventes-*` |
| 7. Client opposé aux appels | NON VÉRIFIABLE ICI | 3 prospects, aucun avec `ne_plus_contacter` ; 17 clients, aucun marqueur d'opposition. Le semis n'a pas de cas ; je n'en ai pas fabriqué |
| 8. Prix d'achat | TIENT | Voir ci-dessous |

## Point 8, qui reçoit quoi (chantiers 80, 75, 73 ; clés `cout`, `prix_achat`, `marge`, `achat`)

| Profil (rôle) | `argent/` | Fiche |
|---|---|---|
| rev_directeur (Directeur) | 200, `cout` (80 : prévu 39 780) | 200, aucune clé |
| demo_admin (rôle Directeur aussi) | 200, `cout` | 200, aucune clé |
| rev_responsable | 200, aucune clé | 200, aucune clé |
| rev_adminventes | 200, aucune clé | 200, aucune clé |
| rev_technicien | 80 et 75 : 404 ; 73 (son chantier) : 403 | 80 et 75 : 404 ; 73 : 200, aucune clé |
| rev_commercial | 403 | 404 |

`marge` et `prix_achat` ne sont servis à personne sur ces routes, ni sur la liste ni sur la synthèse des chantiers.

## Vu en passant

- C4-1 (majeur) : la date de pose de Lahcen diffère selon l'endroit. Carte et fiche : lundi 28 décembre (intervention). Acte de livraison destiné au client : « Pose le 29 décembre 2026 » (date saisie du chantier). Attendu : la même date. Preuve : `Contre-4-directeur-fiche` et texte de LIV du chantier 80.
- C4-2 (moyen) : tableau par étape à 1440 × 900, colonne Planifié à 4 cartes : les cartes se chevauchent, le bas de chacune est mangé par la suivante. `Contre-5-responsable-recul`
- C4-3 (moyen) : Technicien, `/interventions` en kanban : sous chaque carte, le menu de statut est une case vide, sans texte. `Contre-3-technicien-interventions`
- C4-4 (moyen) : le PV promet de lever les réserves « dans le délai indiqué », mais aucun délai n'y figure, alors que l'écran les connaît (28 et 30 décembre). `Contre-1-pv-75-p1`, `Contre-1-reception-75`

## Ce que j'ai changé sur la pile

- Chantier 80 : passé à Planifié, reculé à Signé (passe-outre avec motif), remis à Matériel commandé, repassé à Planifié, puis **remis à Matériel commandé, son étape de départ** (relu). `date_signature`, écrite par le passage à Signé, remise à vide (relu). Pose 29/12 et intervention 16 du 28/12 inchangées (relu). Je n'ai pas comparé les réservations de stock avant et après.
- **Reste** : les lignes de fil et d'historique de 80 (6 changements d'étape et 1 note de passe-outre), sa date de modification.
- **Reste** : récurrence d'intervention n° 1 du chantier 80, désactivée, 0 intervention générée (la route n'a pas de suppression).
- **Reste** : brouillons d'actes préparés par la simple ouverture des dossiers de contrats des chantiers 69, 71, 75, 77 et 80 (n° 1 à 25). Rien émis, rien signé, rien envoyé.
