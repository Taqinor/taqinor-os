# Rejeu P4 (droits), tour 12 — cinq profils, tête finale du lot 3

Version servie : `85267443ff`. Écran http://127.0.0.1:5261, serveur http://127.0.0.1:8051. Jour : jeudi 24/12/2026. Captures dans ce dossier.

Un autre relecteur (« Rejeu final 2 ») a travaillé sur la même base jusqu'à 22:18 environ. Ses notes, sa réserve n° 5 sur le chantier 75 et sa « journée terminée » sur l'intervention 4 ne sont pas de moi.

## Verdict par profil

| Profil | Verdict | Raison |
|---|---|---|
| Responsable | **FAIL** | P49-01 (moyen) : il ne peut écouter aucun mémo vocal. Tous ses autres droits tiennent. |
| Technicien | **FAIL** | P49-01 (moyen) : il ne peut pas réécouter un mémo, même le sien. P49-05 (mineur, régression) : son planning annonce un faux « Aucun chantier prêt à poser ». P48-01 et P47-07 sont réglés. |
| Admin Ventes | **FAIL** | P49-03 (mineur) : l'écran Tickets SAV annonce « 0 ticket » et une panne à réessayer, alors que c'est un refus de droit. P47-05 est réglé. |
| Directeur | **PASS** | Toutes les cases tiennent, y compris les deux jamais essayées. |
| Commercial | **PASS** | Aucun montant, aucun chantier d'autrui, refus clairs. Sa vue d'un chantier à lui n'a pas pu être essayée (aucun dans la base). |

**Les trois corrections demandées (P48-01, P47-07, P47-05) et le PV du chantier 75 sont bons.** Les trois FAIL viennent de points vus pour la première fois à ce tour. Aucun ne montre un montant à quelqu'un qui n'y a pas droit. Si vous ne jugez que les corrections demandées et les fuites, les cinq profils sont PASS.

P46-01 (fiche commerciale du client opposé) est hors de ce rejeu, en attente du fondateur : ni rejoué, ni compté.

## 1. Les FAIL

| Profil | Écran | Geste | Obtenu | Attendu | Preuve |
|---|---|---|---|---|---|
| Responsable | Intervention 4, Mémos | Lecture d'un mémo vocal (bouton lire) | Lecteur bloqué à 0:00 / 0:00 ; le serveur répond 404 sur le fichier son | Le son, comme pour le Directeur (0:01, lu) | `p49-audio_responsable.png`, à comparer à `p49-audio_directeur.png` |
| Technicien | Intervention 4, Mémos | Lecture d'un mémo, y compris celui qu'il vient de poser | Idem, 404 | Entendre au moins le sien | `p49-01_technicien-son-memo.png`, `p49-audio_technicien.png` |
| Technicien | Planning, encadré « À placer » | Lecture | « Aucun chantier prêt à poser, avec ou sans date », alors que son tableau et Aujourd'hui disent « Prêts à poser 1 » (Youssef Bennani) | 1, comme ailleurs, ou aucun nombre | `p49-05_technicien-planning-a-placer.png`, `p1_technicien-tous.png` |
| Admin Ventes | Tickets SAV (menu Après-vente) | Ouvrir l'écran, puis « Réessayer » | « 0 ticket », « Chargement impossible. Les tickets n'ont pas pu être chargés. Réessayez. ». Le serveur répond 403 à chaque essai ; seul un message passager dit « Vous n'avez pas la permission » | « Réservé au SAV », sans « Réessayer » ni « 0 ticket » | `p2_adminventes-sav.png`, `p49-03_adminventes-sav-reessayer.png` |

## 2. Table profil × écran : 46 PASS, 4 FAIL, 0 non essayée

Captures : `p1_<profil>-<écran>.png`. Montants, contact du client opposé, refus et pages vides vérifiés à chaque case.

| Écran | Directeur | Responsable | Technicien | Commercial | Admin Ventes |
|---|---|---|---|---|---|
| Chantiers (tableau) | PASS | PASS | PASS | PASS | PASS |
| Aujourd'hui | PASS | PASS | PASS | PASS refus clair | PASS |
| Planning | PASS | PASS | **FAIL P49-05** | PASS refus clair | PASS |
| Matériel | PASS | PASS | PASS | PASS | PASS |
| Fiche (69, 73, 81, 82) | PASS | PASS | PASS | PASS refus clair | PASS |
| Détail, Interventions et mémos | PASS | **FAIL P49-01** | **FAIL P49-01** | PASS refus clair | PASS |
| Réception (75, 81) | PASS | PASS | PASS refus clair | PASS refus clair | PASS |
| Ma journée | PASS | PASS | PASS | PASS refus clair | PASS refus clair |
| Tickets SAV et recherche | PASS (nouveau) | PASS (nouveau) | PASS | PASS | **FAIL P49-03** |
| Compte rendu et PDF | PASS (nouveau) | PASS | PASS | PASS refus clair (nouveau) | PASS refus clair (nouveau) |

**Des 42 PASS du tour 11, 39 tiennent.** Les trois autres :

- Planning du Technicien : **régression**. Au tour 11 l'encadré disait « prêts à poser, sans date », sans nombre (`rejeu-p4-8/p1_technicien-planning.png`). La phrase fausse est arrivée depuis.
- Mémos du Responsable et Tickets SAV de l'Admin Ventes : défauts vus pour la première fois. Le tour 11 n'avait pas noté l'écoute des mémos ni cette phrase ; je ne peux pas dire depuis quand ils existent.

## 3. Les points vérifiés en premier

| Point | Verdict | Vu |
|---|---|---|
| P48-01 mémo du bureau | ok | Technicien : mémo avec montant en lecture seule, pas de corbeille, serveur 403 clair. Responsable et Directeur : confirmation qui cite le mémo. Le Technicien efface le sien après confirmation. `p48-01_*.png` |
| P47-07 boutons refusés | ok | Technicien : plus d'« Exporter Excel », plus de « Partager le compte-rendu signé ». Directeur et Responsable les gardent. `p47-07_*.png` |
| P47-05 « Aucun ticket SAV » | ok | Admin Ventes : « Tickets SAV : 1 ticket — réservé au SAV. », avec à qui demander le droit. `p47-05_adminventes-detail-interventions.png` |
| PV de réception, chantier 75 | ok | Réserve écrite « Goulotte fendue, retenue de 4 500 DH sur le sous-traitant » : l'aperçu (français et arabe) ne porte aucun montant. Il reste « PROJET — NON ÉMIS ». Technicien et Commercial n'y ont pas accès. `p7_*.png` |

### Montants par profil : tenu

| Profil | Ce qui est vu | Y a-t-il droit ? |
|---|---|---|
| Directeur | Ventes, encaissements, restes. Coût prévu et marge (« vous seul le voyez »). Le serveur lui envoie `prix_achat` (P43-05, inchangé) | Oui |
| Responsable, Admin Ventes | Mêmes montants de vente, aucun coût (serveur : 403) | Oui |
| Technicien | Aucun montant. Serveur : argent 404, coût et à-facturer 403, produits sans prix | Sans objet |
| Commercial | Aucun. Serveur : argent et coût 403 | Sans objet |

### Règle du fondateur : 9 phrases sur 10, aucun excès de masquage

« On a donné 300 », « 78k à encaisser », « Vendu à 81 000 » et « retenue de 4 500 DH » deviennent « [montant réservé au bureau] ». « 1 clé », « 1 échelle », « 150 ml », « 2025 » et « 28 déc. » restent intacts. Seul **« Il manque 1 800 » passe** (P46-03, partiel connu, non bloquant). Sur les phrases en plus : 12 montants masqués sur 12, 24 phrases sans montant intactes sur 24.

Après des réécritures du Technicien, les textes du bureau relus en Responsable sont intacts : consommation, mémo, légende de photo, réserve, accès, horaires, notes, compte rendu, ticket SAV. Sur le ticket, l'écran le dit : « Ce texte contient un montant réservé au bureau : il n'a pas été modifié. Le reste est enregistré. » (`p3_technicien-sav5-instructions.png`).

### Client opposé (81) et client sans nouvelle (82)

- 81 : « Appeler » et « WhatsApp » inactifs avec la raison, pour Directeur, Responsable et Admin Ventes. Absent d'Aujourd'hui.
- 82 : boutons actifs, voulu (D-CHL5-5).

### Étapes du chantier 80

Responsable refusé en clair. Directeur : « Passer outre en tant que directeur ? », motif obligatoire, aller et retour (`p5_*.png`).

## 4. Sort des points antérieurs

| Point | Sort |
|---|---|
| P47-01, P47-02, P47-03, P47-04, P46-06, P45-02 et P46-05, P43-02 | Tiennent |
| P46-03 « Il manque 1 800 » | Partiel, non bloquant |
| P48-02 lien d'une intervention non terminée | **Non fait** : le Responsable obtient toujours un lien mort sans avertissement (`p6_public-compte-rendu-4.png`) |
| P48-03 phrases coupées dans les PDF | **Non fait** : montant retiré sans mention |
| P48-04 refus à côté du sujet sur le compte rendu | **Non fait**, vu dans la réponse du serveur seulement |
| P43-05 `prix_achat` au Directeur | Inchangé, il y a droit |
| P49-02, reste de P48-01 : suppression par le Technicien d'une ligne de consommation du bureau qui porte un montant | **Partiel** : le serveur accepte (204). Aucun bouton ne le propose à l'écran |

## 5. Constats nouveaux

**P49-01, moyen. Les mémos vocaux ne s'écoutent qu'en Directeur.** Le lecteur s'affiche pour le Responsable et le Technicien mais reste à 0:00 / 0:00, sans explication. Un mot laissé à la voix sur le chantier n'est donc pas entendu par le bureau si personne n'en a tapé le texte. Essai fait avec des sons posés par mon script, pas avec le micro.

**P49-03, mineur. Une panne annoncée à la place d'un refus.** Voir la table des FAIL. L'onglet Interventions de la fiche 73 renvoie justement l'Admin Ventes vers cet écran.

**P49-05, mineur, régression. Le planning du Technicien contredit son tableau.** Le serveur lui envoie 0 chantier prêt, et 2 au Directeur, dont le tableau dit bien 2.

**P49-04, mineur. Onglet Trajet.** À 1280 px, la ligne du ticket déborde et se coupe dans « Infos client » (`p3_technicien-iv4-Trajet.png`).

## 6. À ne pas casser

- La mention « [montant réservé au bureau] », sans toucher aux dates ni aux quantités, et la protection du texte d'origine.
- « Tickets SAV : 1 ticket — réservé au SAV. », avec à qui demander le droit.
- Les confirmations qui citent ce qu'on efface, et le motif obligatoire du passe-outre.
- « Contact refusé : la personne a demandé à ne plus être contactée ».

## 7. À vérifier

- Mémo enregistré au micro depuis un téléphone : même silence attendu pour Responsable et Technicien, non essayé.
- Légende d'une photo : masquée dans les réponses du serveur, son affichage à l'écran n'a pas été retrouvé.

## 8. Pas essayé

Chantier appartenant au Commercial (aucun dans la base) ; confirmation finale d'une annulation ou suppression d'intervention ; signature et émission des actes ; « Générer le pack de remise » ; P47-06 (laisserait des notes définitives) ; P43-07.

## 9. Ce qui a changé dans la base

**Remis et relu :** les quatre textes du chantier 73 (vides), le compte rendu de l'intervention 4 (vide), la consommation (lignes 1 à 7), les mémos (aucun), les photos (145 à 150, celles du semis), le ticket SAV 5, le chantier 80 (matériel commandé, mêmes dates), la pose du 23/12 (terminée). Les liens publics des interventions 3 et 4 sont coupés : le semis n'en crée pas.

**Reste, impossible à effacer :**

- Réserve n° 4 sur l'intervention 4, levée, renommée « Essai de revue (à ignorer) ».
- Réserve n° 6 sur le chantier 75, retirée avec motif ; son texte garde « 4 500 DH ».
- Lignes de fil du chantier 73 (« Réserve levée », « Intervention modifiée ») et historiques de l'intervention 4 et du ticket 5.
- Deux passages d'étape dans l'historique du chantier 80, motif « Essai de revue (tour 12) ».
- Conditions de position peut-être acceptées par le compte `rev_technicien`.

Aucun acte signé ni émis, aucun message envoyé, aucun chantier supprimé.
