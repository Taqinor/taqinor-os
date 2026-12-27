# Rejuge 12 — dix tâches jouées sur la pile chl5 (commit ad76ebd8e9, 26/12/2026)

Preuves brutes : `cap/<script>-o.json` ; captures : `cap/`. « Comptable » = rôle créé pour l'essai (Voir le journal : oui, passe-outre : non), porté un temps par rev_admin.

## Verdicts

### APOD1 — PASS
- Administrateur coche le droit sur « Comptable » (écran Rôles) : 400, « Erreur : Seul le Directeur octroie le passe-outre. » affiché (`p2-role-refus.png`), rôle relu inchangé.
- Administrateur retire le droit d'un rôle qui le porte : 400, inchangé (`p4-o.json`). Création d'un rôle avec le droit par l'API : 400, rien créé.
- Package de configuration avec le droit : aperçu 200, « Appliquer » 400 (`roles_custom`), rien écrit ; raison affichée « Roles custom : Seul le Directeur… ». Sans le droit : 200.
- Directeur : coche 200, décoche 200, package 200.
- Sur 16 rôles système, seul « Directeur » porte le droit.

### APOD79 — PASS
- Paramètres > Export / Sauvegarde, écraser « Comptable » avec le droit, par l'Administrateur : 400, raison affichée, rôle inchangé. Rôle neuf avec le droit : 400, non créé. Retrait par import : 400. Sans le droit : 200.
- Directeur, même import : 200, droit relu présent, puis retiré.

### APOD2 — PASS
- Comptable, facture émise FAC-DEMO-0001 : pas de « Supprimer la facture » ; facture payée FAC-202612-0024 : ni « Supprimer la facture » ni « Remettre en brouillon ».
- Directeur : « Supprimer la facture » sur les deux, « Remettre en brouillon » sur la payée (`p8admin-…`, `p8direc-menu-FAC-DEMO-0001.png`).

### APOD10 — PASS sur la clause, deux défauts d'écran (D1, D4)
- Comptable et Administrateur natif : ajout d'une étape 403 « Configuration réservée au Directeur. », liste relue vide. Directeur : 201.
- Comptable, réouverture du chantier clôturé 102 : 403, inchangé, même avec l'en-tête de passe-outre.
- Directeur, mon chantier 121 clôturé : sans en-tête 409 avec `passe_outre: directeur` et l'effet annoncé, statut inchangé ; avec en-tête et motif 200, relu « receptionne ». Réouverture jouée par l'API, pas par l'écran.

### APOD20 — PASS sur la preuve en direct ; un point non joué
- Comptable : `peut_enregistrer_modele` faux sur les 5 actes du chantier 117, bouton absent de l'éditeur, POST modèle 403 « Réservé au Directeur. ».
- Directeur : vrai sur les 5, bouton « Enregistrer comme modèle de la société » présent (`p9direc-editeur.png`).
- Non joué : l'enregistrement 200 par le Directeur (il écraserait le modèle de la société avec l'acte d'un autre relecteur), un acte au statut « émis » (les cinq sont en brouillon), et la relecture du modèle après le refus.

### ACHT1924 — PARTIEL
- Mise en service saisie en retard au 21/12 : PASS, page publique « Mise en service · 21 déc. » (`p10-public.png`).
- Passage terminé sans jour connu : PASS, ni la page ni le PDF ne donnent de date fausse.
- Passage daté du lundi 21/12 : page du compte rendu « Réalisée le 21/12/2026 » PASS ; PDF FAIL (D2).
- Visite : PASS, terminée avec sa date ; sans date, avant sa date ou planifiée dans le passé : 409 expliqué.
- Portail « Mes chantiers » : NON JOUABLE (aucune session de client) ; la vue bureau des jalons montre le jour du clic (D3).

### ACHT1932 — PARTIEL
- Onglet du lien de suivi : « Suivi de votre installation · TAQINOR Démo » PASS. Onglet du compte rendu : « Compte rendu d'intervention », sans « ERP » et sans nom de société.
- Aperçu d'un lien partagé : NON JOUABLE. La correction vit dans nginx et la pile ne passe pas par nginx : le HTML brut y dit encore « TAQINOR — ERP Agentique ». À vérifier sur une adresse servie par nginx avant de cocher.

### ACHT1940 — NON JOUABLE
- Trois semaines ouvertes : « Prévision pas encore disponible », `meteo: null` ; aucune prévision n'est lue sur cette pile. Rien d'inventé. Ciel, température et ville inconnue restent non vus.

### ACHT2018 — PASS
- Ma facture FAC-202612-0027 : les 9 entrées du menu, puis pénalités, WhatsApp et remise en brouillon une fois en retard : 0 menu ouvert après chaque geste ; ainsi que « Supprimer le brouillon » et « Annuler » sur le brouillon.
- Devis (DEV-DEMO-0001 et mon DEV-202612-0004) : aperçu, liens, proforma, historique, lecture client, e-mail, variante, réviser, suppression : 0 menu ouvert.
- Non joués : export DGI (interrupteur éteint), entrées qui quittent l'écran (Éditer, 3D, conception, étude bancable) et « Contacter mon supérieur ». Les envois WhatsApp sont coupés par la garde du relecteur ; la fermeture du menu est vue, pas la suite.

### ACHT2025 — PARTIEL
- Six onglets ouverts : aucun « #numéro ». Comptes d'accès et Jalons nomment le client (« Youssef Bennani (CHT-202612-0002) »).
- Acceptations, Paiements, Documents, Demandes : vides ; nom des devis et factures et tiret d'un enregistrement disparu NON JOUABLES sans client du portail.

## Défauts

**D1 — moyen. « Ajouter » une étape enregistre aussi tout le profil de la société et annonce un succès.**
Écran : Paramètres > Étapes chantier. Geste : saisir « ZX Étape — test », « Ajouter ». Attendu : une seule écriture, l'étape. Lu : deux écritures, `POST /installations/etapes-chantier/` puis `PATCH /parametres/update/` 200. Pour l'Administrateur, l'étape est refusée (403) alors qu'un bandeau vert dit « Profil enregistré avec succès. ». Absent à l'ouverture, à l'onglet et à la saisie ; présent 0,5 s après le clic, pour les deux rôles (`p16admin-banniere.png`, `p16*-o.json`).

**D2 — moyen. Le PDF du compte rendu ne dit jamais le jour réalisé.**
Écran : lien public du compte rendu, « Télécharger le compte rendu (PDF) », intervention 27 datée du 21/12. Attendu : lundi 21/12, comme la page. Lu : « DATE PRÉVUE 22/12/2026 | ARRIVÉE — | RETOUR — » (`p10-cr-lundi.pdf`, `p12-cr.pdf`, deux fois).

**D3 — moyen. Les jalons « vus par le client » portent le jour du clic.**
Écran : Portail client — Administration > Jalons de chantier, chantier 121. Attendu : pas de date, ou la vraie. Lu : « Matériel commandé 26/12/2026 », « Installation 26/12/2026 », inchangé après avoir daté la pose au 21/12 ; la page publique du même chantier n'affiche aucune date (`p11-onglet-4.png`). Effet chez le client connecté : à vérifier. Le commit 81c61de21a de la branche porte ce sujet dans son titre ; non jugé ici.

**D4 — mineur. Bouton offert puis refusé.**
Paramètres > Étapes chantier : champ et bouton « Ajouter » actifs pour l'Administrateur, sans mention « réservé au Directeur », puis 403.

## Laissé sur la pile
- Rôle « Comptable » (id 3343, 150 droits, sans passe-outre), sans utilisateur. rev_admin remis à « Administrateur » (relu).
- Mon erreur : rev_adminventes passé quelques minutes à « Comptable » par un filtre trop large, remis à « Admin Ventes » (relu).
- Mon autre écart : deux navigateurs à moi ont tourné en même temps environ une minute.
- Le défaut D1 a réenregistré le profil de la société à chaque « Ajouter » (quatre comptes rendus d'essai environ), valeurs du formulaire inchangées par moi ; profil non comparé avant et après.
- Clients et pistes « ZX Retard — test » (2688/2411) et « ZX Retard Visite — test » (2689/2412) ; chantiers 121 (CHT-202612-0054, réceptionné) et 122 ; interventions 27, 28, 29 ; visites 49, 50 ; facture FAC-202612-0027 (1 200 MAD, échue, elle compte dans « En retard » et « Total dû ») ; devis DEV-202612-0004 (envoyé) et sa révision 2334.
- Étapes d'essai supprimées (liste relue vide). Aucun acte signé, aucun envoi, aucun chantier supprimé.
