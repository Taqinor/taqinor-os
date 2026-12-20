# Lot P1 — carte des rejeux (ACAL2034, ACAL2035, ACAL2038, ACAL2052)

Aucun nom de client, identifiant de connexion ni mot de passe dans ces fichiers. Compte et mot de passe : `COMPTE` / `MOT_DE_PASSE`. Tous les scripts : bureau 1440 × 900, chromium. Outils locaux : `lotP1-outils.mjs`.

| tâche | script | cas (variable) | écrit quoi | clauses rejouées |
|---|---|---|---|---|
| ACAL2034 | `lotP1-ombrage-proche-1931.mjs` (deux lancements `PHASE=centre` puis `PHASE=devant`, même `SORTIE`) | `CALEPINAGE_OMBRAGE` = 1931 | une simulation par phase, aucun devis | obstacles lus ; simulation lancée ; perte d'ombrage proche (API `perte_ombrage_pct`), note, « Année 1 », estimation d'Avancé relevées ; rechargement identique ; comparaison centre / devant |
| ACAL2035 | `lotP1-rapport-reviser-1742.mjs` | `CALEPINAGE_LEAD1742` (sans défaut), `CALEPINAGE_PRODUCTIONS_EGALES` (facultatif) | une révision V2 brouillon (listée, jamais supprimée) | rapport PDF lu (deux productions nommées), cas « un seul chiffre » (rapport et écran), clic « Réviser le devis », devis envoyé relu identique, PDF régénéré identique |
| ACAL2038 | `lotP1-entete-apres-enregistrer-neuf.mjs` | `LEAD_SANS_CALEPINAGE` (sans défaut) | un calepinage neuf (listé, jamais supprimé) | tracé du toit à la main, « Enregistrer », en-tête à 3 s et 16 s, réouverture sans « Brouillon d'un autre poste » |
| ACAL2052 | `lotP1-onduleur-main-copie.mjs` | `CALEPINAGE_ORIGINAL`, `CALEPINAGE_COPIE_CONVIENT`, `CALEPINAGE_COPIE_INADAPTEE` (sans défaut) | rien (lecture seule) | marqueur `onduleur_repris`, aperçu du devis de chaque copie, relecture après rechargement |

## Ce qui ne s'automatise pas

- ACAL2034 : poser l'obstacle (haut au centre loin des panneaux, puis devant) est un geste manuel de carte, à faire et ENREGISTRER avant chaque lancement ; « faible » et « dite » sont un jugement sur la capture. Les clés relues (`perte_ombrage_pct`, textes « Année 1 », « Avancé ») sont des repères non vérifiés sur une pile.
- ACAL2035 : la proposition (`/proposal`) n'est pas lue par le script (règle #4, hors périmètre du plan) ; la raison de l'écart se juge sur la page PNG du rapport.
- ACAL2038 : la fidélité du tracé dépend d'une carte chargée (fond de carte) ; sans elle, NON_PROUVE. Un FAIL est le défaut vu : la tâche de correctif et sa cause sont écrites par l'orchestrateur.
- ACAL2052 : la désignation à la main de l'onduleur et la COPIE (« Dupliquer », choix du lead dans un sélecteur) restent des gestes de l'orchestrateur ; le script lit les copies prêtes.
