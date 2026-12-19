# Lot M — carte des rejeux (ACAL2028 et ACAL2029)

Rejeux de bureau (1440 × 900) des étapes Panneaux, Électrique et Résultats, puis de la même production à la fiche du lead, au devis, à l'atelier et dans « Montrer au client », dans trois états : lead SANS devis, devis BROUILLON, devis ENVOYÉ.
Aucun nom de client ici ; le compte passe par `COMPTE` / `MOT_DE_PASSE`. Rien n'a été lancé contre une pile : les repères viennent du code de `lot50/chiffres`.

**Prérequis : un devis déjà envoyé.** Aucun script n'envoie, n'accepte, ne signe : ils LISENT un devis déjà envoyé dont l'identifiant est passé par variable. Aucun script ne clique « Mettre à jour », « Recharger », « Réviser le devis » ni « Relancer ».

**Dossier commun.** `_commun.mjs` et le README du dossier viennent de la branche `lot49/rejeux` (absents de `lot50/chiffres`) : poser ces fichiers à côté des `lotM-*` avant de lancer. Les scripts importent `./_commun.mjs`.

Lancement, depuis `frontend/` : `BASE_FRONT=… COMPTE=… MOT_DE_PASSE=… SORTIE=../rejeux-sortie node e2e/rejeux/<script>.mjs`

## Scripts

| # | Script | Taille | Variables | Preuves |
|---|---|---|---|---|
| 1 | `lotM-panneaux-electrique-resultats-bureau.mjs` | bureau | `CALEPINAGE_*`, `LEAD_*` | 3 + 2 + 3 + 6 + 4 |
| 2 | `lotM-fiche-devis-atelier-bureau.mjs` | bureau | `CALEPINAGE_*`, `LEAD_*`, `DEVIS_*` | 3 par état et par clause |
| 3 | `lotM-sans-trace-bureau.mjs` | bureau | `LEAD_SANS_TRACE` | 1 |
| – | `lotM-outils.mjs` | outils locaux | | |

## Formes de cas à fournir (aucun défaut : variable absente = NON_PROUVE)

| Variable | Forme |
|---|---|
| `CALEPINAGE_SANS_DEVIS`, `LEAD_SANS_DEVIS` | calepinage et lead d'un lead SANS devis |
| `CALEPINAGE_BROUILLON`, `LEAD_BROUILLON`, `DEVIS_BROUILLON` | lead dont le devis est un brouillon |
| `CALEPINAGE_ENVOYE`, `LEAD_ENVOYE`, `DEVIS_ENVOYE` | lead dont le devis est DÉJÀ ENVOYÉ (le plan cite le lead 1742) |
| `LEAD_SANS_TRACE` | lead sans tracé de toit |
| `ETAPE_CONSOMMATION` | clé de l'étape consommation du rail (défaut `consommation`, non confirmée dans le code) |

## Gestes manuels entre deux lancements

- Changer la facture d'hiver du lead : on doit voir « Recalcul en cours » (`carte-conception-recalcul`) puis la phrase « pourquoi » (`carte-conception-historique`) ; relancer ensuite `lotM-fiche-devis-atelier-bureau.mjs` (ADEV153).
- Mettre à jour un brouillon dont la conception a changé (« Mettre à jour » du bandeau) : à faire à la main, jamais par script.
- Couper le réseau de l'atelier et lire « valeurs du dernier calcul, hors ligne » ; déplacer un panneau et enregistrer (ACAL2022, `apps/web/src/scripts/roofPro11/affichageErp.ts`).
- Cliquer « Relancer » du moteur (ACAL2019) : écrit, donc non scripté.

## Tâches, clauses et sources

Colonne Dossier : trois états sauf mention. Source = fichier de `lot50/chiffres`, sous `frontend/src/` sauf mention.

| Tâche | Script | Clause rejouée (source) | Statut |
|---|---|---|---|
| ACAL2012 | 1 | Panneaux : la carte « Couvrir la facture » dit le nombre de panneaux de la fiche (`features/calepinage/atelier/coque/etapes/EtapePanneaux.jsx`, `cal-panneaux-option-facture` ; fiche : `api/ventesApi.js` `getConceptionLead`) | automatisée |
| ACAL2013 | 1 | Panneaux : la mention du devis est « le devis annonce N % », jamais « le devis envoyé dit 35 » (même fichier, `mentionDevis`) | automatisée (devis seulement) ; la formule « dit 35 » du plan n'existe plus dans le code : constat périmé |
| ACAL2014 | 1 | Journal de longueur de chaîne sans « contre 16 » (`resultat/` ; `backend/django_core/apps/calepinage/services/electrique.py`) | automatisée |
| ACAL2015 | 1 | Électrique : ni « 1,50 » ni « contre 16 » (`#rp9-studio-inspecteur`, `cal-pret-a-envoyer`) | automatisée ; repère `#rp9-studio-inspecteur` incertain |
| ACAL2016 | 1 | Ligne « Puissance des panneaux face à l’onduleur » égale au ratio de la fiche (`apps/calepinage/services/pret_a_envoyer.py` `LIBELLE_RATIO`, `commun/PretAEnvoyer.jsx`) | automatisée ; le format du ratio peut demander un jugement sur capture |
| ACAL2017 | 1 | Résultats : production = fiche ; devis envoyé : zone `reviser-explique` nomme « Réviser le devis » (`EtapeResultats.jsx`, `production-conception`, `production-devis`, `reviser-explique`) | automatisée |
| ACAL2028 | 1 | Captures 1440 × 900 à poser à côté des maquettes v2, jugement FIDÈLE / PROCHE / ÉLOIGNÉ / ABSENT | capture à juger (jugement humain, non automatisable) |
| ALEA71, ACAL2021 | 2 | Fiche du lead : « Production : N kWh/an » et taille de la carte (`features/crm/workspace/CarteConception.jsx`, `carte-conception`) | automatisée ; la pastille kWc elle-même : capture à juger |
| ADEV152, AGEN11 | 2 | Écran devis : production = conception, ni « N/A » ni « calcul en cours… » figé (`pages/ventes/generator/hooks/useApercuEtude.js`) | automatisée (brouillon et envoyé) |
| AGEN12 | 2 | Bandeau de conception : variante selon l'état, aucun bouton cliqué (`pages/ventes/generator/BandeauConception.jsx`, `bandeau-conception*`) | automatisée si un lead a changé de conception ; sinon NON_PROUVE |
| ACAL2023 | 2 | « Montrer au client » : tuile de production = fiche (`features/calepinage/client/partiesClient.jsx`, `client-tuiles`, `client-tuile-kwh`) | automatisée |
| ACAL2022 (partie lecture) | 2 | Atelier Résultats : même production, pas de « hors ligne » (`apps/web/src/scripts/roofPro11/affichageErp.ts` pour le texte) | automatisée ; le mode hors ligne lui-même : non automatisable |
| ADEV153 | 2 | Phrase « pourquoi » lue sur la carte (`carte-conception-historique`) | automatisée en lecture ; le changement de facture d'hiver : geste manuel |
| ACAL2019 | – | « Relancer » le moteur : écrit | non automatisable (geste manuel) ; libellé du bouton non confirmé |
| ACAL2020 | 2 | Consommation : « Consommation lue sur la conception du lead (version N) … » (`apps/calepinage/services/consommation.py` `AVIS_CONSO_DU_RELEVE`) | automatisée ; clé d'étape non confirmée |
| ACAL2029 (sans tracé de toit) | 3 | Aucune « Taille reprise de la pose » sur un lead sans tracé (`CarteConception.jsx`) | automatisée |
| ACAL2029 (site public) | – | Le site public garde ses estimations | écartée (`apps/web/**`, hors périmètre de ce lot) |
| ACAL2029 (devis PDF) | – | Aucune lecture du PDF client | écartée (le moteur `/proposal` est le seul chemin) |

## Limites

Rien de ce lot n'a été exécuté : seule la syntaxe est vérifiée (`node --check`). Les verdicts naissent du premier lancement sur la pile de revue.
