# Rejeu lot 3, tour 3 : droits des cinq profils (P4)

Pile de revue `chl5` (front 5261, API 8051), version servie `ae2cef46ef`, horloge du navigateur figée au jeudi 24/12/2026 10:30, écran 1440 x 900. Captures dans ce dossier. Les captures `<profil>_<page>.png` du balayage sont en partie couvertes par la fenêtre « Bienvenue chez Taqinor » ; celles en `-net` ne le sont pas.

## Verdict par parcours

| Parcours | Verdict | Raison |
|---|---|---|
| (a) Pages et routes, cinq profils | **PASS** | aucune page refusée quand sa route répond 200, ni l'inverse ; restent des routes secondaires en 403 pour Admin Ventes (P43-03) |
| (b) Montants | **FAIL à la lettre** | le Directeur reçoit prix d'achat et marge dans une réponse chargée par la fiche (P43-05) ; tout le reste est conforme |
| (d) Directeur, saut de deux étapes en avant | **PASS** | dialogue, motif obligatoire, 200, motif au fil |
| (d) Directeur, recul de deux étapes par la vue par étape | **FAIL** | refusé par l'écran, sans « Passer outre » (P43-01) |
| (d) Responsable, mêmes gestes | **PASS** | un seul refus, sans « Passer outre » |
| (e) Technicien, écritures de bureau | **FAIL** | créer et modifier une équipe ne sont pas refusés par le serveur (P43-02) ; tout le reste : 403 |
| (e) Technicien, acte sans montant | **PASS** | bouton présent, aperçus sans montant |

## (a) Profil x page

« Ouvre 200 » : la page s'affiche et sa route répond 200. « Refuse 403/404 » : la page le dit et sa route aussi.

| Page | Directeur | Responsable | Technicien | Commercial | Admin Ventes |
|---|---|---|---|---|---|
| Aujourd'hui | ouvre 200 | ouvre 200 | ouvre 200 | refuse 403 | ouvre 200 |
| Tous les chantiers | ouvre 200 (13) | ouvre 200 (13) | ouvre 200 (1 : Atlas) | ouvre 200 (0 : « Aucun chantier issu de vos devis ») | ouvre 200 (13) |
| Planning | ouvre 200 | ouvre 200 | ouvre 200 (« Non visible » pour les autres équipes) | refuse 403 | ouvre 200, mais `equipes/` 403 |
| Matériel | ouvre 200 | ouvre 200 | ouvre 200 (« À charger » seul) | ouvre 200 (« À charger » seul) | ouvre 200 |
| Fiche 80 et 75 | ouvre 200 | ouvre 200 | refuse 404 (pas ses chantiers) ; sa fiche 73 ouvre 200 | refuse 404 | ouvre 200, mais `confirmation-date-pose/` 403 |
| Réception 80 et 75 | ouvre 200 | ouvre 200 | refuse 404 ; Réception 73 ouvre 200 | refuse 403 | ouvre 200 |
| Ma journée | ouvre 200 | ouvre 200 | ouvre 200 | refuse 403 | refuse 403 |

## (b) Montants, coûts, prix d'achat, marges

| Profil | À l'écran | Dans le JSON lu |
|---|---|---|
| Directeur | à encaisser, vendu, encaissé, reste ; « Coût prévu 39 780 DH · dépensé à ce jour à renseigner (vous seul le voyez) » (`fiche80_final.png`) | mêmes montants ; `cout` dans `chantiers/<id>/argent/` ; **`prix_achat` et `marge_pct` remplis dans `stock/produits/`, chargé par la fiche** |
| Responsable | montants de vente seulement, aucun coût | montants de vente ; ni coût, ni prix d'achat, ni marge ; `chantiers/75/cout/` 403 |
| Technicien | aucun montant (sept pages, fiche 73 avec ses sept onglets, Réception 73) | champs de montant vides ou absents ; `cout/` et `a-facturer/` 403 |
| Commercial | aucun montant | `prix_vente` dans `stock/produits/` seulement |
| Admin Ventes | montants de vente, comme le Responsable ; aucun coût (`adminventes_fiche80-net.png`) | ni coût, ni prix d'achat, ni marge |

`GET /installations/chantiers/75/cout/` sert aussi au Directeur prix d'achat, marge et taux de marge ; aucune page parcourue ne l'appelle.

## (c) Sort des défauts du rejeu précédent

| Id | Sort | Preuve |
|---|---|---|
| P42-01 Commercial, Matériel | **RÉGLÉ** | page ouverte, route 200, `commercial_materiel-net.png` |
| P42-02 Commercial, rail et en-tête | **RÉGLÉ** | `commercial_chantiers-net.png` ; reste une pastille « 0 » seule au-dessus de la phrase |
| P42-03 Admin Ventes renvoyé sur /403 | **RÉGLÉ** | Aujourd'hui, Planning, Matériel ouvrent ; Ma journée refusée des deux côtés. Suite : P43-03 |
| P42-04 Directeur, recul de plus d'une étape | **PARTIEL** | le serveur le permet avec motif ; la vue par étape le refuse encore. Voir P43-01 |
| P42-05 Motif du passe-outre | **RÉGLÉ** | « Motif (obligatoire) », bouton inactif si vide ou espaces, motif au fil et à l'historique, `directeur_saut-avant_2-motif.png` |
| P42-06 Prix d'achat et coût du Directeur | **PARTIEL** | coût réservé au Directeur : tenu. Prix d'achat et marge encore servis : P43-05 |

## (d) Sauts et reculs (chantier 80)

- **Directeur, Matériel commandé vers En cours, glissé.** Dialogue « Passer outre en tant que directeur ? », motif obligatoire, 409 puis 200, étape En cours, « passé à « En cours ». Annuler ». Au fil : « Passe-outre du directeur : Saut du chantier ... — motif : Essai rejeu P4-3 : saut en avant. » Joué trois fois, même résultat.
- **Directeur, En cours vers Matériel commandé, glissé.** Refusé, sans requête. Joué deux fois. `directeur_recul_1-depot.png`, `directeur_recul-rejeu_1-depot.png`.
- **Le même recul par le bouton « Annuler » du message** qui suit le saut : le dialogue s'ouvre avec son motif obligatoire, 200, étape Matériel commandé, motif au fil. `directeur_annuler-apres.png`, `directeur_annuler-2-motif.png`, `fiche80_final.png`.
- **Responsable, les deux gestes.** Un seul bandeau « Mouvement impossible : un chantier ne peut avancer ou reculer que d'une étape à la fois. » et « Fermer » ; pas de second message, pas de « Passer outre », étape inchangée. Par l'API : 409 sans `passe_outre`. `responsable_saut-avant_1-depot.png`, `responsable_recul_1-depot.png`.

## (e) Technicien, écritures de bureau

Les corps envoyés étaient invalides ou sans effet, pour que rien ne puisse s'écrire : un refus de droit rend 403 avant toute lecture du corps.

| Geste | Réponse |
|---|---|
| Créer une intervention (80) | 403 `droit_manquant` |
| Créer une récurrence (80) | 403 `droit_manquant`, « Créer ou planifier une intervention est réservé au bureau » |
| Redater une intervention (16 et 2), replanifier en masse | 403 `droit_manquant` |
| Changer la date de pose, planifier la pose (80 et 73) | 403 `droit_manquant`, « Seul le bureau modifie la fiche du chantier. » |
| Déclarer ou retirer une absence d'équipe | 403 `droit_manquant` |
| **Créer une équipe** | **400 « Ce champ ne peut être vide. » : pas de refus de droit** |
| **Modifier une équipe** | **400 « Ce champ ne peut être vide. » : pas de refus de droit** |

À l'écran : planning sans « Indisponibilité » ni carte à placer ; dans « Tout le détail », tous les champs de la fiche sont inactifs.

Actes du chantier 73 : contrat et quitus « Ce document porte des montants : il n'est pas visible avec votre profil. » ; livraison et réception « Version sans montant », avec « Aperçu (PDF) », « Émettre », « Télécharger ». Les deux aperçus ouverts et leur texte relu ne portent aucun montant. Rien émis : les actes sont restés en brouillon. `technicien_contrats73.png`, `technicien_acte-apercu-1.png`, `technicien_acte-apercu-2.png`.

## Défauts, du plus grave au moins grave

**P43-01, majeur. Directeur, recul de deux étapes (reste de P42-04).** `/chantiers`, « Par étape », glisser Ferme Aït Lahcen d'En cours à Matériel commandé : « Mouvement impossible : un chantier ne peut avancer ou reculer que d'une étape à la fois. », « Fermer » seul, aucune requête. La phrase est fausse pour lui : le serveur accepte ce recul avec un motif, et le bouton « Annuler » du message y arrive. Même absence dans « Tout le détail » : le champ Statut n'offre, en arrière, que Planifié (`directeur_champ-statut.png`). Attendu : le même dialogue que pour le saut en avant.

**P43-02, majeur. Technicien, équipes.** `POST /installations/equipes/` et `PATCH /installations/equipes/1/` lui répondent 400 sur le nom vide, pas 403 : le droit est accordé, seule la valeur est refusée. Un nom valable créerait ou modifierait une équipe (membres, chef). Attendu : 403 comme pour l'absence de cette même équipe. Aucun écran ne lui offre ce geste (`/parametres` lui est refusé) : le trou est au serveur. Écriture valable non tentée, elle sortait de mon périmètre.

**P43-03, majeur. Admin Ventes, gestes offerts puis refusés.** Planning : « Indisponibilité » ouvre le formulaire ; Équipe Youssef, 20/01/2027, « Enregistrer l'indisponibilité » : 403, et l'écran affiche « **error : [object Object]** » (`adminventes_indisponibilite-refus.png`). Vue par étape : la carte se laisse glisser d'une étape, sous la phrase « Glisser une carte ... fait avancer le chantier », puis « Vous n'avez pas la permission d'effectuer cette action. » (`adminventes_glisse-1.png`). Le Planning lit `equipes/` (403) et affiche « Accès réservé aux rôles du module. » ; la fiche lit `confirmation-date-pose/` (403). Attendu : pas de bouton ni de carte déplaçable sans le droit, et jamais de message technique. Si « Admin Ventes garde tout » vaut aussi pour écrire, c'est le serveur qui est à corriger : à trancher.

**P43-04, moyen. Date de pose fausse sur un document client.** Aperçu du procès-verbal de livraison du chantier 73 : « Étape suivante : Pose le 24 décembre 2026 ». La pose a commencé le 23 (fiche « pose depuis le 23 déc. », base 23 au 26/12) et la Réception dit « pose le mercredi 23 déc. ». `technicien_acte-apercu-1.png`, `technicien_reception73.png`.

**P43-05, à trancher. Directeur, prix d'achat et marge.** La fiche charge `GET /stock/produits/` avec `prix_achat` et `marge_pct` remplis. Rien n'est affiché. Contraire à « jamais de prix d'achat ni de marge dans le module Chantiers » ; aucun autre profil ne les reçoit.

**P43-06, mineur. Date future dite au passé.** Chantier 80 passé En cours par le saut : « pose depuis le 28 déc. » alors que nous sommes le 24. `directeur_fil-motif.png`.

**P43-07, mineur. Prestation dans le matériel livré.** Le même procès-verbal de livraison liste « Installation et mise en service, 1 » sous « Le matériel livré » (relu dans le texte du PDF).

## À vérifier (non prouvé)

- Après un saut ou un recul, les totaux des colonnes restent anciens au moins une à deux secondes (« Matériel commandé 0 » au-dessus d'une carte, `directeur_annuler-3-resultat.png`) ; justes après rechargement. Délai réel non mesuré.
- Chantier 80 : la fiche dit « pose le lundi 28 décembre », `date_pose_prevue` vaut 29/12. Déjà ainsi avant mes gestes.
- « Le serveur met plus de temps que prévu » vu une fois (Directeur, Chantiers), pile chargée par plusieurs relecteurs.

## Non essayé

- Commercial : fiche, onglets et réception d'un chantier à lui. Il n'en possède aucun dans ces données.
- Émission et signature d'un acte, envoi externe, suppression : interdits par la consigne. Téléphone (390) : non rejoué ici.

## Laissé changé sur la pile

- Chantier 80 : revenu à Matériel commandé. Seul écart de la fiche avec le départ : `date_modification`. Restent à son fil et à son historique les passages d'étape et quatre lignes « Passe-outre du directeur » (motifs « Essai rejeu P4-3 ... ») ; le journal d'activité les porte probablement aussi (non relu).
- Rien d'autre : aucune équipe, absence, intervention ni acte créé ou modifié ; intervention 4 non touchée.
