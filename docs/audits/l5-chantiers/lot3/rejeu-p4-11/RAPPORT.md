# Rejeu P4 (droits), tour 14 — cinq profils, tête finale

- **Version servie : `137d610aa`** (journal de construction de la pile). La branche est depuis à `cd45cec818`, qui change justement la règle de « Lever » : **ce commit n'est pas couvert par ce rejeu.**
- Écran http://127.0.0.1:5261, serveur http://127.0.0.1:8051. Essais du 25/12/2026, de 00:55 à 01:35. Preuves dans ce dossier.

## Verdict par profil

| Profil | Verdict | Raison |
|---|---|---|
| Directeur | **PASS** | Toutes les cases tiennent. |
| Responsable | **PASS** | Toutes les cases tiennent. |
| Commercial | **PASS** | Aucun montant, aucun chantier d'autrui, refus clairs. |
| Technicien | **FAIL** (mineur) | P410-02 réglé. Nouveau : P411-01, une corbeille de photo proposée puis refusée. |
| Admin Ventes | **FAIL** (mineur) | P410-04 réglé. Nouveau : P411-02, « Ajouter une réserve » proposé puis refusé. |

Les deux FAIL précédents sont **RÉGLÉS**. Les deux nouveaux sont mineurs : un bouton offert, le serveur refuse, rien n'est perdu. Aucun montant n'est montré à un profil qui n'y a pas droit, sauf « Il manque 1 800 » (P46-03, partiel déjà connu).

## 1. Les deux FAIL précédents

### P410-02 — RÉGLÉ

| Profil | Geste | Attendu | Vu | Verdict |
|---|---|---|---|---|
| Technicien | Intervention 4 > Mémos, mémo du bureau « … les 700 DH arrivent lundi » | Ni écoute ni corbeille, texte lisible sans le montant | « Enregistrement réservé au bureau » ; « T14 : dire au gardien que les [montant réservé au bureau] arrivent lundi », non modifiable | PASS |
| Technicien | Même intervention > Photos | Le son n'y est plus | Absent | PASS |
| Technicien | Appels directs : écouter, `supprimer-memo`, `supprimer-photo` et suppression de la pièce jointe | Refus | 403 partout. « Ce mémo contient un montant réservé au bureau : vous ne pouvez ni le modifier ni le supprimer. Demandez au bureau de le supprimer. » | PASS |
| Technicien | Mémo sans montant | Écoute possible | Joue | PASS |
| Responsable, Directeur | Mêmes mémos | Écoute et suppression | Jouent, corbeilles présentes, la confirmation cite le mémo | PASS |
| Admin Ventes, Commercial | `/interventions?id=4` et routes | Refus | « Accès refusé (403) », routes 403 | PASS |

Preuves : `p410-02_*.png`, `p49-01_*.png`, `releve-m1.txt`, `releve-q1.txt`.

### P410-04 — RÉGLÉ sur la version servie

Lu dans `GET /installations/chantiers/<id>/reception/`, comparé au bouton à l'écran. « Lever » n'a été cliqué avec aucun profil.

| Profil | `peut_lever_reserve` | Bouton « Lever » | Verdict |
|---|---|---|---|
| Directeur | `true` (73, 75, 77) | Affiché | PASS |
| Responsable | `true` (73, 75, 77) | Affiché | PASS |
| Technicien | `true` sur 73 ; 75 et 77 : 404, pas ses chantiers | Affiché sur 73, rien sur 75 et 77 | PASS (acceptation par le serveur non essayée) |
| Commercial | Non servi : 403 « Vous voyez l'état du chantier. Le détail est suivi par le bureau. » | Absent, page 403 | PASS |
| Admin Ventes | `false` (73, 75, 77) | **Absent** | PASS |

Preuves : `p410-04_<profil>-reception<id>.png` et `.json`, `releve-n1.txt`.

## 2. PDF du compte rendu de l'intervention 4 — PASS

Ouvert par le bouton Outils > « Compte-rendu PDF ». Les textes extraits du Technicien et du Responsable sont identiques (`ecran-cr4-<profil>.txt`). Lignes hors devis :

```
T14 essai câble (hors devis)              0.00   2.00   T14 : câble acheté au souk
Location nacelle (hors devis)             0.00   1.00   —
Grue louée à (hors devis)                 0.00   1.00   —
Câble rouge 6 mm² de 25 m (hors devis)    0.00  25.00   —
T14 essai : joint à reprendre, au plombier            (réserve)
```

- « Location nacelle 900 DH », « Grue louée à 1 200 dirhams », « 640 DH » et « 850 DH » sortent sans montant. « 6 mm² » et « 25 m » sont gardés.
- Désignations du catalogue entières : Panneau mono 550W, Onduleur réseau 10kW, Kit fixation toiture, Crochets de toit inox, Structures acier, Tableau De Protection AC/DC, Installation et mise en service.
- Il reste « Il manque 1 800 » (P46-03) et des phrases coupées sans mention, comme « Grue louée à » (P48-03).

## 3. Table profil × écran : 48 PASS, 2 FAIL

Les 48 PASS du tour précédent tiennent, aucune régression. Les deux cases FAIL sont les mêmes qu'avant, pour une autre raison. Captures `p1_<profil>-<écran>.png`.

| Écran | Directeur | Responsable | Technicien | Commercial | Admin Ventes |
|---|---|---|---|---|---|
| Chantiers (tableau) | PASS | PASS | PASS | PASS | PASS |
| Aujourd'hui | PASS | PASS | PASS | PASS refus clair | PASS |
| Planning | PASS | PASS | PASS | PASS refus clair | PASS |
| Matériel | PASS | PASS | PASS | PASS | PASS |
| Fiche (69, 73, 81, 82) | PASS | PASS | PASS | PASS refus clair | PASS |
| Détail, Interventions, mémos | PASS | PASS | **FAIL P411-01** | PASS refus clair | PASS |
| Réception (75, 81, 73) | PASS | PASS | PASS | PASS refus clair | **FAIL P411-02** |
| Ma journée | PASS | PASS | PASS | PASS refus clair | PASS refus clair |
| Tickets SAV et recherche | PASS | PASS | PASS | PASS | PASS |
| Compte rendu et PDF | PASS | PASS | PASS | PASS refus clair | PASS refus clair |

| Règle | Vu | Verdict |
|---|---|---|
| Aucun montant sans le droit | Technicien et Commercial : aucun montant de vente. Coût : 403 pour tous sauf le Directeur (« vous seul le voyez ») | PASS |
| Règle du fondateur | 9 phrases sur 10, l'exception est « Il manque 1 800 ». Phrases en plus : aucun excès de masquage | PASS (P46-03 partiel connu) |
| Bouton offert = accepté | Deux écarts, P411-01 et P411-02 | **FAIL** |
| Refus en phrase lisible | Oui à l'écran | PASS |
| Le Directeur passe outre | Chantier 80 : « Passer outre en tant que directeur ? », motif obligatoire, aller et retour faits. Responsable : « Mouvement impossible : un chantier ne peut avancer ou reculer que d'une étape à la fois. » (`p5_*.png`) | PASS |
| PV de réception (73) | La réserve sort sans « 850 DH », en français et en arabe. Technicien : version sans montant. Mention « PROJET » (`releve-pv.txt`) | PASS |

## 4. Constats nouveaux

**P411-01, mineur. Technicien : la corbeille d'une photo du bureau est offerte, puis refusée.**
- Geste (fait deux fois) : Intervention 4 > Photos > « Structure de fixation posée », clic sur la corbeille d'une photo du bureau dont la légende porte « 1 250 DH ».
- Vu : le clic part sans question ; le serveur répond 403, « La légende de cette photo contient un montant réservé au bureau : vous ne pouvez pas supprimer la photo. Demandez au bureau de la supprimer. » La photo reste. Cette légende n'est affichée nulle part dans l'onglet.
- Attendu : pas de corbeille, comme pour les mémos et les lignes de consommation.
- Preuves : `p411-01_technicien-corbeille.png`, `p411-01_technicien-refus.png`.

**P411-02, mineur. Admin Ventes : « Ajouter une réserve » est offert, puis refusé.**
- Geste (fait deux fois) : `/chantiers/reception?id=73`, écrire une réserve, « Ajouter ».
- Vu : bandeau et message « Vous n'avez pas la permission d'effectuer cette action. » (POST `/chantiers/73/reserves/`, 403). Rien n'est enregistré. Même famille que P410-04, sur le bouton voisin.
- Attendu : pas de champ ni de bouton, ou « réservé à… ».
- Preuves : `ajout_adminventes-reception73.png`, `p411-02_adminventes-ajouter-refuse.png`.

## 5. Points antérieurs

| Point | Sort |
|---|---|
| P410-01 lecteur muet pour l'Admin Ventes (Réception 73) | **Non fait**, serveur 403 (`p49-01_adminventes-reception.png`) |
| P410-03 mémos comptés comme photos | **Non fait** : « Photos 9 » pour 6 photos, 1 essai et 2 mémos |
| P46-03 « Il manque 1 800 » | Partiel, non bloquant |
| P48-02 lien d'une intervention non terminée | **Non fait** : « Ce lien n'est plus valide » |
| P48-03 phrases coupées dans les PDF | **Non fait** |
| P48-04 refus à côté du sujet sur le compte rendu | **Non fait** (« Accès réservé aux rôles du module. », réponse du serveur) |
| P49-01, P49-02, P49-03, P49-05, P47-05, P47-07, P48-01 | Tiennent |

## 6. À ne pas casser

« Enregistrement réservé au bureau » ; la mention « [montant réservé au bureau] » sans toucher aux dates ni aux quantités ; les refus qui disent à qui demander ; les confirmations qui citent ce qu'on efface ; le motif obligatoire du passe-outre ; « Contact refusé : la personne a demandé à ne plus être contactée ».

## 7. NON rejoué

- Le commit `cd45cec818` (« Lever » selon les deux gardes de la route).
- Un clic sur « Lever », avec n'importe quel profil (consigne). L'accord du serveur pour le Technicien n'est donc pas prouvé.
- Technicien, intervention 4 : le parcours automatique des onglets s'est arrêté à « Préparation » (erreur de mon script). Préparation, Sécurité, Fiche, N° série, Réserves, Signature et Trajet n'ont pas été relus ; P49-04 (Trajet qui déborde) non plus. Vus par ailleurs : Détail, Photos, Consommé, Mémos, Outils.
- Même arrêt : la réécriture par le Technicien des textes masqués de réserve, accès, horaires, notes et compte rendu. Vérifiés, eux : consommation, ticket SAV, mémo et légende (texte du bureau intact).
- PV du chantier 75 (fait sur le 73) ; P43-05 et P43-07 ; P47-06 ; P46-01 (hors périmètre).
- Un chantier appartenant au Commercial (aucun dans la base) ; un Technicien ayant un chantier prêt à poser ; un micro réel.
- Signature, émission, « Générer le pack de remise », « Aucune autre réserve », confirmation finale d'une annulation ou suppression.

À vérifier : « Générer le pack de remise » et « Aucune autre réserve » sont offerts à l'Admin Ventes ; je ne sais pas si le serveur les accepte. Un appel direct du Technicien pour modifier le mémo ou la légende protégés répond 200 sans rien changer ni le dire.

## 8. Ce qui a changé dans la base

**Remis et relu identique :** textes du chantier 73, compte rendu, consommation, mémos et photos de l'intervention 4, contenu du ticket SAV 5, étape du chantier 80, réserves et actes du chantier 75. Liens publics des interventions 3 et 4 coupés.

**Reste :**
- réserve n° 4 (chantier 73), renommée « Essai de revue (à ignorer) » et retirée avec motif ;
- lignes d'historique : chantier 73, intervention 4, ticket 5, chantier 80 (deux passages, motif « Essai de revue (tour 14) ») ;
- cinq actes brouillons du chantier 73 (n° 6 à 10), peut-être créés quand j'ai ouvert l'aperçu du PV ; leur état de départ n'avait pas été relevé.

Aucune réserve levée, aucun acte signé ni émis, aucun message envoyé, aucun chantier supprimé.
