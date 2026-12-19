# Rejeu direct 4 — Chantiers L5 — c62a5d1 — base erp_revue — 2026-12-19

Instrument : front http://127.0.0.1:5173, API http://127.0.0.1:8000/api/django/ (pile laissée en marche).
Détail : resultats.json, constats.txt, captures *.png, scripts p*.js / n1.js / api_*.py dans ce dossier.

## Verdict
Point 3 bloquant (R1) : le technicien ne lit aucun prix de vente par les chemins que j'ai pu essayer (écran, API en fr et ar, balayage DH/MAD).
Aucun défaut prouvé ne bloque la fusion. P2 et P3 sont en FAIL pour des défauts S3/S4 qui ne bloquent pas (R7, R3, F1).
Chemins non essayés : la GED du PDF figé et la page publique /acte/<token>. Il faut émettre un acte pour les tester, et c'est interdit.

## Étapes
| Étape | Verdict | Raison courte |
|---|---|---|
| P1 Directeur fiche v2 | PASS | fiche complète, note et Notes écrites puis relues, « Ce que voit le client » sans prix, 0 erreur |
| P2 rôles / point 3 | FAIL | écrans conformes ; console technicien 403/404 (R7 non corrigé) -> oracles 2 et 3 |
| P3 Aujourd'hui/Matériel/Planning | FAIL | R4/R6 tolérés mais pas seuls : flash de date fausse (R3) + « Pas de chantier aujourd'hui » (F1) |
| P4 technicien mobile | PASS | case cochée relue 2/8 ; Terminer refusé 409 et dit en clair ; feuille « manque » sans prix |
| P5 page publique | PASS | pose sam. 19 déc. identique à l'aperçu ; aucun montant ; jeton faux neutre |
| P6 réception | PASS | blocage expliqué avant Installé ; réserve ajoutée, levée via boîte de dialogue, relue |
| P7 kanban | PASS | saut refusé à l'écran et annoncé en aria-live ; PATCH 409 ; statut inchangé |

## Point 3, chemin par chemin (technicien demo_tech)
- Écran : onglet Contrats = liste d'états sans montant ni bouton ; 0 DH/MAD sur toutes les pages atteintes (n1.json, N1_*).
- API fr et ar : actes 1-15 en JSON, PDF et WhatsApp -> 403 (x30 chacun) ; modèle -> 403 ; contrats/ -> prix null (api/tech_probe.json).
- GED : ged/documents/ renvoie 200 vide au technicien. Aucun PDF figé n'existe -> À VÉRIFIER après émission.
- /acte/<token> : je n'ai pas de lien réel, car l'émission a été refusée par le garde-fou -> À VÉRIFIER.
- Contre-épreuve : le Directeur et demo_resp lisent 110 400,00 DH, et درهم en ar (api/contre_epreuve.json). demo_resp ne voit ni coût ni marge.

## Contre-vérification
ok : R1, V2 — partiel : R2, R5 — non-fait : R3, R4, R6, R7, V1 (V1 visible seulement dans l'API, pas encore à l'écran).

## Nouveaux constats
- F1 S3 : Aujourd'hui affiche « Youssef Technicien — Pas de chantier aujourd'hui » et « 0 équipe sur 1 ». Pourtant la pose Tazi d'aujourd'hui lui est affectée et figure dans « Les 7 prochains jours » (P3_01, N1_10).
- F2 S4 (déjà présent au rejeu 3) : sur Matériel, la pastille « jour à renseigner » de Karim Alaoui est rognée (P3_02).
- R2 S3 : l'API renvoie peut_modifier et peut_emettre = true au technicien pour 6 actes des chantiers 2 et 3. Aucun bouton n'apparaît à l'écran.
- C-b S4 : « Prochaine action : Envoyer et faire signer le contrat » est affichée au technicien.

## Bon, à ne pas casser
- Refus métier dits en clair : intervention 409, kanban, réception.
- Coût prévu « vous seul le voyez » réservé au Directeur.
- Page publique sobre et cohérente avec l'aperçu.
- Écritures relues après rechargement.
- Annonce aria-live du refus kanban.

## Données modifiées par ce rejeu
- Chantier 1 : une note, le champ Notes, la case « Structure posée » cochée.
- Chantier 2 : réserve 4 ajoutée puis levée.
- Chantier 3 : actes brouillons 11-15 créés par la lecture du Directeur.
- Intervention 1 : 2 PATCH refusés, sans changement.
- Aucun acte émis ni signé. Aucune base test_erp_db* touchée.

## Oracle 10
audit_coherence --no-persist : 14 violations, toutes sur des données de démonstration, aucune sur les chantiers ou les actes (audit_coherence.json).
