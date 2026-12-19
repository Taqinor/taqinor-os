# Rejeu direct L5 Chantiers - 9b1afa99d2 - 2026-12-19

Pile locale (Postgres 5433 / base erp_revue, Django 8000, vite preview 5173 avec proxy /api). L'environnement a redémarré vers 05:44 : j'ai relancé la pile selon la RECETTE ; aucune base n'a été supprimée.

## Verdicts
| Étape | Verdict | Résumé |
|---|---|---|
| P1 Directeur | PASS | Toutes les actions fonctionnent ; défauts d'affichage C1 à C6 |
| P2 Rôles | PASS (partiel) | Responsable : pas de coût ; Technicien : 403 et aucun DH ; Commercial non jouable (aucun chantier visible) |
| P3 Aujourd'hui, Matériel, Planification | FAIL | C9 : Aujourd'hui et Matériel contredisent le planning |
| P4 Technicien mobile | FAIL | C7 check-list en 404 (grave) ; C8 faux succès de « Terminer la journée » |
| P5 Page publique | PASS | Aucun prix ; jeton faux traité ; C12 et la suite de C1 |
| P6 Réception | PASS | Réserve ajoutée, confirmée puis levée ; état persistant |
| P7 Gel | PASS | Saut d'étape refusé par le navigateur ET par le serveur (409) ; base inchangée |

## Défauts sur le vrai serveur (du plus grave au moins grave)
- C7 [grave] Le technicien ne peut pas faire la check-list : GET chantiers/1/checklist/ répond 404 pour lui (200 pour l'admin). L'écran affiche « Check-list 0 / 8 » sans aucune case (P4_19). Historique, approvisionnement, etapes, recette et pack-remise répondent aussi 404 en technicien.
- C8 [moyen] « Terminer la journée » affiche une coche verte et « Journée terminée, envoyée. » alors que le PATCH statut répond 409 (« Confirmez Tout est chargé… »). L'API relit a_preparer (P4_15).
- C9 [moyen] « Aujourd'hui » affiche « 0 équipe sur 0 » et « Rien de prévu sur les 7 prochains jours » malgré la pose du 19 et le check-in ; le bandeau de « Matériel » dit « Aucune pose prévue » mais liste la pose du sam. 26 (P3_01, P3_02, P3_04).
- C1 [moyen] Dates de pose contradictoires : l'en-tête et le planning disent 19 déc. ; la frise, « Date et équipe », la vue client et la page publique disent 26 déc. La page publique affiche « Devis signé » après le check-in.
- C2 [moyen] « PROCHAINE ACTION - Demander l'acompte » n'a pas de bouton.
- C3, C4, C5, C6, C10, C11, C12 [faibles] : le rechargement ferme la fiche ; « Mettre à jour » ferme sans confirmation ; « 3 onduleurs » compte la batterie ; la pastille « Prêt à poser » contredit « 3 sur 4 » ; l'en-tête est écrasé à 390 px ; deux dialogues d'accueil s'empilent ; « Bonjour Tazi ».

## À vérifier (vu, mais pas prouvé de bout en bout)
Voir constats.txt : la 4e consigne de sécurité affichée décochée après des touchers rapides ; la réception est accessible à l'étape Signé ; le technicien voit « Annuler le chantier » et « Mettre à jour » ; l'onglet Contrats charge sans fin en technicien ; le technicien voit « 0 chantier » sur /chantiers ; le rôle Commercial n'a pas installation_voir.

## Non jouable
P2 Commercial (le rôle ne voit aucun chantier) ; P3 « Préparer la commande » (aucun manque) et « Planifier la pose » (aucun chantier sans date), faute de données.

## Comptes et écritures en base erp_revue
- Compte créé : demo_com (rôle registre Commercial, société de démonstration, Demo@2026!).
- Écritures : une note de fil, les notes du chantier 1, le consentement GPS de demo_tech, sur l'intervention 1 le check-in, la sécurité signée et le retour dépôt, la réserve 1 créée puis levée. Le chantier 1 est passé de signe à materiel_commande, puis remis à signe (relu par l'API).

Fichiers : resultats.json, constats.txt, p*.js / p*.json, P*_*.png dans ce dossier.
