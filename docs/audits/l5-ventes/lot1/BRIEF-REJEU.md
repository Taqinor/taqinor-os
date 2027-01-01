# Rejeu à l'écran du lot 1 de Ventes

Tu joues le produit comme un commercial, sur l'ERP d'essai (copie anonymisée, société `taqinor-anon`).
Tu ne modifies aucun fichier du produit. Tu n'ouvres jamais le vrai ERP (`api.taqinor.ma`).

## Accès
- Tunnel : `bash scripts/erp-essai/tunnel.sh` (le laisser tourner en arrière-plan), puis `http://127.0.0.1:5260`.
- Comptes `anon_*` : mots de passe dans `C:/dev/taqinor-pile-revue/comptes.txt`. Ne les recopie nulle part.
- Le code servi doit être celui de `origin/l5-ventes/lot1` : vérifie-le d'abord
  (`ssh -i ~/.ssh/taqinor_hetzner root@178.105.192.116 'cat /opt/taqinor-essai/code-courant-sha'`, lecture seule).
- Navigateur : Playwright (`npx playwright`), outils d'écran dans `C:/dev/taqinor-pile-revue/outils-ecran`.
- Les écritures sur l'ERP d'essai sont permises (c'est son rôle). Aucun e-mail ne part (console).

## Ce qu'il faut voir, un par un (capture à l'appui, 1440 px et 390 px)
1. Listes devis, bons de commande, factures : chaque statut a sa couleur (brouillon neutre, envoyé/émise « info »,
   accepté/payée vert, refusé rouge, expiré/en retard ambre). Aucun statut gris quand il porte un sens.
2. Sur un devis accepté qui a un bon de commande ou une facture : la puce ouvre LA liste filtrée sur cette
   référence (`?q=<référence>`), filtre visible, un seul document.
3. Téléphone (390 px) : liste des bons de commande et page des relances, chaque valeur a son libellé.
4. Cockpit Ventes : le lien vers « Action requise » existe et y mène.
5. Accepter un devis (compte directeur) : UNE seule note « à facturer » dans l'historique, pas deux. Refaire
   l'ouverture de la fiche : toujours une.
6. Devis dont le client n'a pas d'adresse e-mail : le bouton d'envoi par e-mail est désactivé et dit pourquoi.
   Avec adresse : actif.
7. Devis accepté par l'équipe (sans signature du client) : l'écran le dit « saisi par l'équipe », pas « signé par
   le client ». Devis signé par le client (s'il en existe un dans la copie) : « signé par le client ».
8. Devis résidentiel, générateur : changer seulement un prix puis enregistrer. Mesurer le temps de
   l'enregistrement (onglet réseau) et vérifier que l'étude affichée n'a pas changé. Puis changer une quantité de
   panneaux : l'étude est recalculée.
9. Devis industriel/commercial ou agricole : changer seulement un prix, enregistrer : l'étude EST recalculée
   (retour d'investissement cohérent avec le nouveau prix).
10. Erreurs de console et réponses 4xx/5xx pendant tout le parcours : les lister.

## Rapport
Écris `docs/audits/l5-ventes/lot1/REJEU-ECRAN.md` : un tableau point → vu / pas vu / faux, avec le fichier de
capture (dans `docs/audits/l5-ventes/lot1/captures/`), et ce que tu n'as PAS pu jouer et pourquoi (donnée absente
de la copie, etc.). Un point sans capture regardée = « pas vu ». Aucun nom de client réel (la copie est anonymisée ;
ne recopie quand même aucun nom ni téléphone dans le rapport).

Before reporting progress, audit each claim against a tool result from this session. Only report work you can
point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.
