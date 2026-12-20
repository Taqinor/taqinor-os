# Rejeu rôles Chantiers — 6c7f2353de — 2026-12-19

Instrument : 127.0.0.1:5173 (vite preview E2E), Django 127.0.0.1:8000 (pid 614), base erp_revue. Pas de migration. Build servi vérifié (index identique à dist, chunk avec « Le détail est suivi par le bureau »).

## Verdicts
- R-TECH PASS : aucun geste de bureau visible ni possible (UI 390 + API 403 « Seul le bureau modifie la fiche du chantier. ») ; checklist, réserve, Ma journée, toit, fin de journée marchent ; 0 montant.
- R-COM PASS : tuile Chantiers présente ; 1 carte état (contre 3 pour demo_admin), fiche état = en-tête + frise + phrase ; tout le reste 403, chantier d'un autre 404, a-facturer 200.
- R-COMRESP PASS : 3 cartes état (toute la société), mêmes refus.
- R-ADV FAIL (oracles 2/3) : droits chantier intacts, mais 3x403 SAV + 3 erreurs console à chaque fiche (R-3, déjà présent).
- R-BUREAU PASS : Notes modifiées puis remises (admin et resp), argent visible, glisser avant/arrière 200.
- Aucun défaut bloquant : pas de droit trop large ni trop étroit sur chantiers, pas de montant sans droit, pas de donnée d'une autre société ou d'un autre commercial.

## Constats (détail dans constats.txt)
R-1 S2 Par étape illisible à 390 ; R-2 S3 légende de glisser montrée au technicien ; R-3 S3 ADV 403 SAV (déjà présent) ; N6-1 S3 toujours là.

## Données écrites
- Comptes CRÉÉS : demo_adv (pk 39, Admin Ventes), demo_comresp (pk 40, Commercial responsable), société TAQINOR Démo. Laissés en place (2 nouvelles alertes SEC_COMPTE_DEMO_ACTIF dans audit_coherence, rien d'autre de neuf : 16 contre 14).
- Lead 1 owner None -> demo_com et Installation 1 lead None -> 1 pour donner un chantier à demo_com ; DÉFAIT en fin de rejeu (owner None, lead None).
- Checklist « Matériel reçu » chantier 3 cochée puis décochée ; réserve 6 « Réserve rôles 23:50:14 » créée puis levée sur chantier 2.
- Notes chantier 1 modifiées puis restaurées 2 fois ; statut chantier 1 signe -> materiel_commande -> signe 2 fois (historique de statut alimenté).
- Traceurs d'usage et appareils-équipe (POST automatiques).
