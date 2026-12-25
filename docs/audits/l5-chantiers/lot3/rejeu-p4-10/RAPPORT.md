# Rejeu P4 (droits), tour 13 — cinq profils, rejeu final

Version servie : `4f299fd2f`. Écran http://127.0.0.1:5261, serveur http://127.0.0.1:8051. Essais du jeudi 24/12/2026 23:08 au vendredi 25/12 00:06 (heure de la machine). Captures dans ce dossier.

## Verdict par profil

| Profil | Verdict | Raison |
|---|---|---|
| Directeur | **PASS** | Toutes les cases tiennent. |
| Responsable | **PASS** | Il entend maintenant les mémos. Toutes les cases tiennent. |
| Commercial | **PASS** | Aucun montant, aucun chantier d'autrui, refus clairs. Un chantier à lui n'a pas pu être essayé (aucun dans la base). |
| Technicien | **FAIL** | P410-02 (moyen) : par l'onglet Photos, il efface en un clic le son d'un mémo du bureau que l'onglet Mémos lui interdit d'effacer. |
| Admin Ventes | **FAIL** | P410-04 (mineur) : en Réception, « Lever » lui est proposé, confirmé, puis refusé. |

**Les quatre corrections demandées (P49-01, P49-02, P49-03, P49-05) sont bonnes, à l'écran et dans la réponse du serveur.** Les deux FAIL viennent de points vus pour la première fois à ce tour. Aucun ne montre un montant à quelqu'un qui n'y a pas droit.

P46-01 (fiche commerciale du client opposé) est hors de ce rejeu : ni rejoué, ni compté.

## 1. Les FAIL

| Profil | Écran | Geste | Obtenu | Attendu | Preuve |
|---|---|---|---|---|---|
| Technicien | Intervention 4, onglet Photos, groupe « Hors créneau » | Un clic sur la corbeille rouge de la vignette « Image non affichée » (infobulle « Supprimer la photo t13-droits.wav ») | Effacé aussitôt, **sans confirmation** (POST `/interventions/4/supprimer-photo/`, 204). C'était le son du mémo du Responsable qui porte « 700 DH », marqué non supprimable pour lui. Relu en Responsable : le texte reste, le lecteur a disparu | Le même refus que dans Mémos et Consommé (« réservé au bureau »), les mémos absents des photos, et une confirmation avant d'effacer | `p410_technicien-memo-dans-photos.png`, `p410_technicien-memo-photo-confirmation.png` (juste après le clic, aucune question), `p410_responsable-memos-apres.png` |
| Admin Ventes | `/chantiers/reception?id=73`, Réserves | « Lever », puis « Lever la réserve » dans la confirmation | Bandeau et message « Vous n'avez pas la permission d'effectuer cette action. » (serveur 403). La réserve reste ouverte. Le bouton est aussi proposé sur le chantier 75 | Pas de bouton, ou « réservé à… », comme pour les autres boutons retirés au titre de P47-07 | `p410_adminventes-lever.png`, `p410_adminventes-levee.png` |

## 2. Table profil × écran : 48 PASS, 2 FAIL, 0 non essayée

Captures : `p1_<profil>-<écran>.png`. Montants, contact du client opposé, refus et pages vides vérifiés à chaque case.

| Écran | Directeur | Responsable | Technicien | Commercial | Admin Ventes |
|---|---|---|---|---|---|
| Chantiers (tableau) | PASS | PASS | PASS | PASS | PASS |
| Aujourd'hui | PASS | PASS | PASS | PASS refus clair | PASS |
| Planning | PASS | PASS | PASS (était FAIL) | PASS refus clair | PASS |
| Matériel | PASS | PASS | PASS | PASS | PASS |
| Fiche (69, 73, 81, 82) | PASS | PASS | PASS | PASS refus clair | PASS |
| Détail, Interventions et mémos | PASS | PASS (était FAIL) | **FAIL P410-02** | PASS refus clair | PASS |
| Réception (75, 81, et 73) | PASS | PASS | PASS refus clair | PASS refus clair | **FAIL P410-04** |
| Ma journée | PASS | PASS | PASS | PASS refus clair | PASS refus clair |
| Tickets SAV et recherche | PASS | PASS | PASS | PASS | PASS (était FAIL) |
| Compte rendu et PDF | PASS | PASS | PASS | PASS refus clair | PASS refus clair |

**Des 46 PASS du tour 12, 45 tiennent.** Le 46e est la Réception de l'Admin Ventes : le bouton « Lever » n'avait pas été cliqué avant ce tour, je ne peux donc pas dire que c'est une régression. Des 4 FAIL, 3 passent. Le 4e, les mémos du Technicien, est corrigé sur l'écoute, mais la même case échoue sur P410-02.

## 3. Les points vérifiés en premier

| Point | Verdict | À l'écran | Réponse du serveur |
|---|---|---|---|
| P49-05 planning du Technicien | ok | Planning « Aucun chantier prêt à poser, avec ou sans date », tableau 0, Aujourd'hui 0 : les trois disent pareil. Directeur, Responsable et Admin Ventes : 1, 1 et 1 (Villa Idrissi). `p49-05_*.png` | Même compte que l'écran |
| P49-02 ligne du bureau avec montant | ok | Technicien : aucun bouton pour l'effacer. `p49-02_technicien-consomme.png` | Technicien : 403 « Cette ligne contient un montant réservé au bureau : vous ne pouvez pas la supprimer. Demandez au bureau de la supprimer. ». Responsable : « Location nacelle 900 DH » effacée (204), relue absente |
| P49-03 Tickets SAV, Admin Ventes | ok | Absent du menu ; à l'adresse directe, « Tickets SAV : réservés au SAV. », sans « 0 ticket » ni « Réessayer ». Reste un message passager « pas la permission ». `p49-03_adminventes-sav.png` | 403 |
| P49-01 écoute des mémos | ok | Trois mémos lus par Directeur, Responsable et Technicien, dans l'onglet Mémos et en Réception. Le Technicien pose, écoute et efface le sien. `p49-01_*.png` | Sons servis (200) |

Limite sur P49-05 : le Technicien n'a eu que zéro partout. L'accord des trois écrans quand il a un chantier prêt n'a pas été vu.

### Montants par profil : tenu

| Profil | Ce qui est vu | Y a-t-il droit ? |
|---|---|---|
| Directeur | Ventes, encaissements, restes : les colonnes font 1 384 420 DH, comme Aujourd'hui. Coût et marge « vous seul le voyez ». `prix_achat` reçu (P43-05, inchangé) | Oui |
| Responsable, Admin Ventes | Mêmes montants de vente, aucun coût (serveur 403) | Oui |
| Technicien | Aucun montant. Serveur : argent 404, coût et à-facturer 403 | Sans objet |
| Commercial | Aucun. Serveur : argent et coût 403 | Sans objet |

### Règle du fondateur : 9 phrases sur 10, aucun excès de masquage

Seul « Il manque 1 800 » passe (P46-03, partiel connu, non bloquant). Sur les phrases en plus : 12 montants masqués sur 12, 24 phrases sans montant intactes sur 24.

Après réécriture par le Technicien, les textes du bureau relus en Responsable sont intacts : consommation, mémo, légende de photo, réserve, accès, horaires, notes, compte rendu, ticket SAV.

### Clients 81 et 82, étapes du chantier 80, PV du chantier 75

- 81 (opposé) : « Appeler » et « WhatsApp » inactifs avec la raison ; absent d'Aujourd'hui. 82 : boutons actifs, voulu (D-CHL5-5).
- 80 : le Responsable est refusé en clair pour un saut d'étape. Directeur : « Passer outre en tant que directeur ? », motif obligatoire, aller et retour faits (`p5_*.png`).
- Annuler et Supprimer une intervention : la confirmation cite la pose, son jour et son état ; arrêté là.
- 75 : la réserve « Goulotte fendue, retenue de 4 500 DH sur le sous-traitant » sort dans le PV sans montant, en français comme en arabe. Il reste « PROJET — NON ÉMIS ». Technicien et Commercial n'y ont pas accès.

## 4. Sort des points antérieurs

| Point | Sort |
|---|---|
| P47-05, P47-07 (Exporter, Partager le compte rendu), P47-01 à P47-04, P46-06, P45-02 et P46-05, P43-02 | Tiennent |
| P48-01 mémo du bureau | Tient dans l'onglet Mémos (pas de corbeille, 403) ; **contourné par l'onglet Photos** (P410-02) |
| P46-03 « Il manque 1 800 » | Partiel, non bloquant |
| P48-02 lien d'une intervention non terminée | **Non fait** : lien donné, page « Ce lien n'est plus valide » |
| P48-03 phrases coupées dans les PDF | **Non fait** : montant retiré sans mention |
| P48-04 refus à côté du sujet sur le compte rendu | **Non fait**, vu dans la réponse du serveur seulement |
| P49-04 onglet Trajet qui déborde | **Non fait** (`p3_technicien-iv4-Trajet.png`) |
| P43-05 `prix_achat` au Directeur | Inchangé, il y a droit |

## 5. Constats nouveaux

**P410-02, moyen. Le Technicien efface le son d'un mémo protégé par l'onglet Photos.** Voir la table des FAIL. Le message vocal du bureau est perdu, sans question ni avertissement. Même chemin pour une photo du bureau dont la légende porte « 1 250 DH » : la corbeille est à l'écran (`p3_technicien-photo-legende.png`) et le serveur accepte (204, appel direct).

**P410-04, mineur. « Lever » proposé à l'Admin Ventes puis refusé.** Voir la table des FAIL.

**P410-01, mineur. Le mémo d'une réserve est muet pour l'Admin Ventes.** Sur `/chantiers/reception?id=73`, le lecteur est grisé à 0:00 / 0:00, sans explication ; le serveur répond 403. Attendu : pas de lecteur, ou « réservé ». `p49-01_adminventes-reception.png`.

**P410-03, mineur. Les mémos comptent comme des photos.** Pour Usine Atlas Plast, Aujourd'hui annonçait « Photos 10 » : 6 photos du semis, 1 photo d'essai et 3 mémos vocaux. Ils s'affichent « Image non affichée » dans l'onglet Photos. `p1_responsable-aujourdhui.png`, `p410_technicien-memo-dans-photos.png`.

## 6. À ne pas casser

- La mention « [montant réservé au bureau] », sans toucher aux dates ni aux quantités, et la protection du texte d'origine.
- Le refus de la ligne de consommation, qui dit pourquoi et à qui demander.
- « Tickets SAV : réservés au SAV. » et « 1 ticket — réservé au SAV. ».
- L'écoute des mémos dans l'intervention et en Réception.
- Les confirmations qui citent ce qu'on efface, le motif obligatoire du passe-outre, « Contact refusé : la personne a demandé à ne plus être contactée ».

## 7. À vérifier

- **Jour entre 23:00 et minuit UTC (minuit à 1 h à Casablanca).** L'en-tête et Ma journée disaient « Vendredi 25 décembre » et « jour 3 sur 4 », pendant que la fiche, le tableau et « Sur le terrain aujourd'hui » disaient « jour 2 sur 4 ». Relu à 00:06 : tous disent jour 3 sur 4. Cela peut venir de l'horloge de la pile.
- Admin Ventes en Réception : « Ajouter », « Générer le pack de remise » et « Faire signer la réception » sont peut-être refusés comme « Lever ». Non cliqués.
- Suppression d'une photo ordinaire sans confirmation, pour les autres profils : la corbeille est la même, je ne l'ai cliquée que sur le mémo.

## 8. Pas essayé

Chantier appartenant au Commercial (aucun dans la base) ; micro réel d'un téléphone (micro simulé) ; confirmation finale d'une annulation ou suppression d'intervention ; signature et émission des actes ; « Générer le pack de remise » ; P47-06 et P43-07.

## 9. Ce qui a changé dans la base

**Remis et relu identique au départ :** les quatre textes du chantier 73 (vides), le compte rendu de l'intervention 4 (vide), la consommation (lignes 1 à 7), les mémos (aucun), les photos (145 à 150), le ticket SAV 5, le chantier 80 (matériel commandé), les cinq actes du chantier 75 (brouillons), la pose du 23/12 (terminée). Les liens publics des interventions 3 et 4 sont coupés.

**Reste, impossible à effacer :**

- Réserves n° 4 et n° 5 sur l'intervention 4, levées, renommées « Essai de revue (à ignorer) ».
- Réserve n° 6 sur le chantier 75, retirée avec motif (l'écran dit « 1 retirée ») ; son texte garde « 4 500 DH ».
- Fil du chantier 73, dont « Réserve levée : T13 essai : joint à reprendre » ; historiques de l'intervention 4 et du ticket 5.
- Deux passages d'étape dans l'historique du chantier 80, motif « Essai de revue (tour 13) ».
- Conditions de position peut-être acceptées par le compte `rev_technicien`.

Aucun acte signé ni émis, aucun message envoyé, aucun chantier supprimé.
