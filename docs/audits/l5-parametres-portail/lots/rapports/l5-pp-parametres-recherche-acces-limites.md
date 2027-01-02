# Paramètres : recherche, accès, vitesse, limites (02/01/2027)

Branche `l5-pp/parametres-lot1`, à jour de `origin/l5-pp/pr4-lots`. Aucune PR, aucune migration, aucune dépendance. Mesures faites sur la société de démonstration, compte Directeur, serveur local.

## 1. Recherche des réglages

Avant, environ une phrase de tous les jours sur deux ne trouvait rien. Après : 40 sur 40, à 1440 px et sur téléphone, avec le bon champ en vue. Les 145 destinations du moteur ont aussi été ouvertes une par une. Un compte en lecture seule en ouvre 132 ; les 13 autres sont des réglages réservés.

« Horaires » donne six réponses : heures d'appel, pause du vendredi, Ramadan, tranches du tarif, heures de travail. Une heure se lit « 09:00 », sans ses secondes.

| Ce qu'on tape | Réponses | Première réponse | Section ouverte |
|---|---|---|---|
| relance | 4 | Niveaux de relance des impayés | Messages & relances |
| relances impayés | 3 | Niveaux de relance des impayés | Messages & relances |
| factures en retard | 1 | Niveaux de relance des impayés | Messages & relances |
| TVA | 5 | Taux standard (%) | Devis & Factures |
| logo | 1 | Logo de l’entreprise | Société & identité |
| changer le logo | 1 | Logo de l’entreprise | Société & identité |
| RIB | 1 | RIB / IBAN | Société & identité |
| compte bancaire | 1 | RIB / IBAN | Société & identité |
| mot de passe | 4 | Mot de passe | Sécurité du compte |
| changer mon mot de passe | 4 | Mot de passe | Sécurité du compte |
| horaires | 6 | Début des appels | Leads |
| heures d’appel | 4 | Début des appels | Leads |
| WhatsApp | 6 | Messages WhatsApp | Messages & relances |
| whats app | 6 | Messages WhatsApp | Messages & relances |
| message whatsapp | 4 | Messages WhatsApp | Messages & relances |
| numéro de devis | 1 | Numérotation des pièces | Devis & Factures |
| numero facture | 1 | Numérotation des pièces | Devis & Factures |
| remise maximum | 1 | Limite de remise conseillée (%) | Calculs, chantiers et champs |
| validité | 2 | Validité du devis | Devis & Factures |
| acompte | 1 | Échéancier de paiement | Devis & Factures |
| tampon | 2 | Signature électronique | Société & identité |
| e-mail | 6 | Email | Société & identité |
| smtp | 1 | Compte d’envoi | Email |
| créer un compte | 1 | Utilisateurs | Gestion des utilisateurs |
| droits | 3 | Rôles | Rôles |
| jours fériés | 1 | Jours fériés | Notifications |
| ramadhan | 4 | Ramadan : début | Leads |
| motif de perte | 1 | Étiquettes et motifs de perte | Leads |
| commission | 2 | Commission commerciale | Devis & Factures |
| corbeille | 1 | Corbeille | Corbeille |
| importer excel | 1 | Export & sauvegarde | Export & sauvegarde |
| retenue à la source | 1 | Retenue à la source sur la TVA (RAS-TVA) | Achats |
| tarif électricité | 3 | Barème ONEE résidentiel | Tarification & ROI |
| délai de paiement | 1 | Conditions de paiement | Référentiels |
| double facteur | 1 | Double vérification | Sécurité du compte |
| langue | 1 | Traductions | Traductions |
| qui a modifié | 1 | Journal des changements | Journal des changements |
| cgv | 2 | Conditions générales | Société & identité |
| rendez-vous | 2 | Message de rappel de rendez-vous | Messages & relances |
| forme juridique | 1 | Forme juridique | Société & identité |

## 2. Première mise en route d'une société

Ni maquette ni décision. Rien n'est construit : voir `l5-pp-parametres-premiere-mise-en-route.md`.

## 3. Accès et vitesse (42 écrans)

| Mesure | Avant | Après |
|---|---|---|
| Contrôles sans nom pour un lecteur d'écran | environ 108 | 0 |
| Cibles de moins de 44 px au doigt | plus de 1 300 | 0 |
| Écrans au texte coupé ou débordant à 200 % | environ 25 | 0 |
| Requêtes à l'ouverture d'une section | 33 à 42 | 19 à 28 |

- Sur ces requêtes, 17 viennent de la coquille de l'application (menu, cloche), hors de mon périmètre.
- Clavier : aucun contrôle utilisable seulement à la souris, aucun focus invisible.
- L'outil signale encore deux lignes de même nom au journal : deux changements identiques, faits à la même minute.
- Chaque section ne lit que ses listes, à sa première ouverture. Avant, chacune lisait les 14 listes de toutes les autres.
- Côté serveur, quatre listes coûtaient plus cher à chaque ligne : annonces (62 requêtes pour 12 lignes, maintenant 5), messages d'accueil (26, maintenant 2), approbations (26, maintenant 2), demandes d'approbation (14, maintenant 3).
- Essai : `tests_vitesse_reglages.py` joue 38 lectures avec 3 puis 12 lignes ; même compte exigé, 8 requêtes au plus.

La session Notifications a corrigé une partie de la liste des annonces sur sa branche ; la même ligne est reprise à l'identique pour éviter un conflit.

## 4. Unités et limites

- 56 réglages chiffrés disent leur limite sous le champ, avant tout refus. Le serveur tient la même ; un essai compare les deux tables.
- Une valeur refusée se lit sous son champ, une seule fois. Elle s'affichait deux fois dans « Société » et « Calculs, chantiers et champs ».
- « Tarification » comptait un champ de trop et l'appelait « error » : corrigé.
- Cadences : la limite (3 650 jours, 1 439 minutes) est écrite. Un délai négatif devenait 0 sans le dire ; il part tel quel et le refus se lit sous le champ.
- Un essai par famille : société, tarif, TVA, conditions de paiement, chantiers, cadences. Huit refus rejoués sur les vrais écrans.

## 5. Tâches décidées

Toutes les miennes sont faites. Restent : TP-29 (Ventes et Chantiers) ; TP-59, 60 et 66 (un geste réel) ; TP-71 à 73 (mises de côté).

## Demandes aux autres sessions

1. **Sécurité** : `GET /users/` fait 32 requêtes sur la société de démonstration (4 à 5 par personne) et `/roles/` 19 (une par rôle).
2. **Chantiers** : `/installations/types-intervention/` en fait 13 (2 par type).
3. **Analyse** : `/publicapi/monitoring` en fait 10. Les seuils d'alerte KPI et les réglages d'affichage n'ont pas de limite au serveur.
4. **Stock** : les tolérances d'achat et les montants des règles d'approbation acceptent des valeurs négatives ou absurdes.
5. **Ventes** : même chose pour les montants et taux des plans de commission.
6. **SAV** : même chose pour le seuil de surveillance.
7. **Coquille de l'application** : sur téléphone avec le texte à 200 %, les icônes de la barre du haut se chevauchent.

## Vérifications

- Écrans : 21 423 essais, tous verts.
- Serveur (paramètres, automatisations, notifications) : 2 462 essais. Cinq rouges : quatre connus, propres à ce poste (`tests_ntadm41_webhook_plan` ×3, `test_makemigrations_notifications_sans_changement`), et le nouvel essai de vitesse, corrigé puis vert.
- Gardes du dépôt : vertes, sauf deux connues, propres à ce poste (`test_nightly_qa_scripts`, `test_ci_guards`).
