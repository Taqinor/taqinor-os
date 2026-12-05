# Preuves en direct — tour 2 du L5 visites (05/12/2026)

Pile locale privée, code `dev-visites-l5-t1@ac2ad6113b`, comptes `rv_t1acc` (technicien, 390×844 tactile) et `rv_b1acc` (responsable, 1440×900). Captures : `logs/nightly-qa/playwright/t2-AVIS<n>-*.png` (hors dépôt).

- **AVIS48** — PASS. `min-h-14` = 56 px (« Vérifier et terminer », « Reprendre »), `min-h-12` = 48 px (« Enregistrer la signature ») — tactile émulé.
- **AVIS52** — PASS. 0 puce présélectionnée ; refus « Réponses manquantes : … » ; focus sur le détail du devis (top 402 px) et alerte.
- **AVIS54** — PASS. fiche lead 2427, onglet Visite : 4 boutons de 48 px, chacun ouvre le dialogue et lit `…/visites/74/messages-client/`.
- **AVIS55** — PASS. barre basse 56 px, bas à 779 px, barre d'onglets à 791 px, `elementFromPoint` = le bouton.
- **AVIS56** — PASS. « En route » → « Prévenir le client » (56 px) ; WhatsApp ouvre confirmation (brouillon) et compte rendu (terminée).
- **AVIS57** — PASS. « 2 photos demandées — 1/2 » après envoi sans rechargement ; un seul « % » ; liens et champs 48 px.
- **AVIS59** — PASS. sous-titre « Visites du samedi 5 décembre ».
- **AVIS62** — PASS. `/apps` : « Reprendre la visite — Rachid Benali » 56 px → `/visites/60` ; un seul appel `ma-journee`.
- **AVIS330** — PASS. tuile « 2 — Mes visites du jour » ; pastille 18×18 hors du libellé ; pas de pastille de reprise avec la carte.
- **AVIS302** — PASS. `?taille=vignette` 200 jpeg 400 px ; `originale` 640 px ; `zzz` 400 ; média d'une autre visite 404 ; visionneuse charge l'original.
- **AVIS303** — PASS. PDF de la visite 61 (2 pages, texte lu) : Sud, Tuile, Bon, Monophasé, 8, 5, 20 ; aucun prix.
- **AVIS321** — PASS. « Lecture impossible … Réessayer » ; groupes À revoir (9) / Validées (3) ; Valider et Renvoyer à y=252, 48 px ; Valider désactivé avec motif.
- **AVIS332** — PASS. carte « 09:00–10:00 · client · ville », pastille à icône, `aria-current` sur le jour, en-têtes collants, « Déplacer » 48×48.
- **AVIS336** — PASS. vue Mois : heure en tête, 3 puis « +19 » ; sombre : cellule du jour sur fond de grille ; légendes ≥ 4,96:1.
- **AVIS339** — PASS. visite 76 déplacée 10:30 → 15:00 → 10:00 : deux notes « Visite technique déplacée du … au … », auteur = le compte agissant.
