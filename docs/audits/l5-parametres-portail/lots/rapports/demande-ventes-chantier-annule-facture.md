# Demande à la session Ventes / Facturation : prévenir le bureau quand un chantier est annulé avec une facture non réglée

Origine : session Portail client, 02/01/2027. Décision du fondateur (question L) : la facture **reste due jusqu'à l'avoir**, et le bureau **est prévenu**.

**Déjà vrai, avec un test** (`apps/portail/tests/test_lo_annulation_et_suivi.py::test_l_…`) : après `POST installations/chantiers/<id>/annuler/`, « Votre dossier » et l'espace client montrent toujours la facture à régler ; un avoir du total l'éteint.

**Constat joué** (base locale, devis accepté, facture émise de 20 400,00 non réglée, commercial auteur des deux) : annuler le chantier crée **0 notification et 0 tâche**. Il ne reste qu'une note sur le devis : « Chantier … annulé — vérifier un éventuel avoir/retenue sur l'acompte encaissé. » Elle parle de l'argent reçu, jamais de la facture encore due.

**À faire**, dans l'abonné existant `apps/ventes/receivers.py:136` (`_alert_devis_on_chantier_annule`) :
1. Lire les factures non annulées de la vente avec un reste dû (`facturation.selectors.factures_non_annulees_des_devis`, puis `montant_du`).
2. S'il y en a : UNE tâche du jour sur la facture, confiée à son auteur s'il peut se connecter (`authentication.selectors.peut_se_connecter`), et une notification. Texte proposé : « Chantier CHT-… annulé, facture FAC-… encore due (20 400,00 DH) : la garder, ou faire un avoir ? »
3. Aucun statut changé, aucun avoir automatique. Une seconde annulation après réactivation ne double pas une tâche encore ouverte.

**À trancher par vous** : les relances automatiques de cette facture continuent-elles après l'annulation ? Je ne l'ai pas vérifié.

**Essai** : annuler avec facture due → 1 tâche ; facture réglée, avoir total ou aucune facture → 0.
