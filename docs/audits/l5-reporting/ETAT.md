# ETAT — campagne L5 Reporting (session cloud du 01/01/2027)

## Reprendre ici

**Où en est-on.** Branche `l5-reporting/campagne`, poussée, lots 1 à 6 construits. PR Taqinor/taqinor-os#1824
(https://github.com/Taqinor/taqinor-os/pull/1824) FERMÉE par le bureau, sans merge, branche gardée : une seule PR à la
fois pour toute la campagne L5. Ne pas la rouvrir, ne pas en ouvrir une autre : le bureau la rouvre à son tour (ventes lot 1 = #1827,
ventes lot 2, SAV, PUIS Reporting, puis accueil). RIEN de ce code n'est sur `main`. Régime EXISTANT, lu sur
`origin/main@6376250d`. Tout ce qui ne dépend d'aucune décision du fondateur et que la session cloud sait prouver est construit ;
les réponses du fondateur sont arrivées par le bureau le 01/01/2027 (`decisions-a-poser.md`) : le lot 7 se construit.

**Lot 7 (01/01/2027, EN COURS, aucune preuve d'ensemble rejouée depuis la fusion de `main`).**
| Morceau | Branche | État |
|---|---|---|
| Onglet « Classement » et écran de réglage sans effet retirés (D10, D11) | campagne | fait, 34 tests écran verts |
| 7a serveur du regard du matin et de « Mes chiffres » (D1 à D9) | `l5-reporting/lot7a-serveur` | lane lancée |
| 7b chiffres déjà servis alignés (D1 à D6, D22) | `l5-reporting/lot7b-definitions` | lane lancée |
| 7d les deux écrans (D8, D9, D13) | `l5-reporting/lot7d-ecrans` | lane lancée |
| 7c paquet du comptable (D15) | `missions-lot7/M7c.md` | attend 7a (liste des paiements) |
| 7e envois, créances, rapports libres (D12, D16, D23) | `missions-lot7/M7e.md` | attend une place |

À savoir avant la fusion : 7e portera UNE migration additive (deux dates nullables sur l'historique des envois) : accord de Reda requis.
Hors périmètre, à faire par le propriétaire : `e2e/acceptation/alec4.spec.js` ouvre encore l'onglet « Classement » retiré (la
partie API du même scénario reste juste).

### Le dossier (tout sous `docs/audits/l5-reporting/`)
| Fichier | Contenu |
|---|---|
| `inventaire.md` + `inventaire/I1a…I4` | carte du module, 3 tâches analysées dans le code, parité avec Ventes (41 chiffres) |
| `tri.md`, `verdicts.jsonl` | 8 tâches ouvertes triées : A 2, B 0, C 0, D 1, E 0, F 0, G 0, H 2, I 3, J 0 |
| `recherche/T1-*`, `T2-*` | 17 lanes, 320 recherches, 573 points — TOUS « résumé seul » |
| `recherche/CONTRE-LECTURE-1..3.md` | 144 affirmations recoupées par 3 agents neufs : 8 déformées, 11 non recoupées |
| `recherche/SYNTHESE-RECHERCHE.md` | **fait foi** : 57 exigences sur pages lues (45 gardées, 2 différenciateurs, 10 rejetées) |
| `SYNTHESE.md` | ancien tableau (remplacé) ; § 7 écrans à refaire ; § 8 constats pour Ventes |
| `contrat-de-sortie.md` | K1 à K19 ; état mesuré de K10, K11, K13, K15, K19 au journal |
| `maquettes/01…05-*.html`, `LANGAGE.md`, `captures/` | les 5 écrans à refaire, fichiers autonomes, clair et sombre, 1440 et 390 |
| `maquettes/06-choix.html` | chaque décision ouverte DESSINÉE avec ses options |
| `parite-executee.md` | parité avec Ventes EXÉCUTÉE sur données de test |
| `decisions-a-poser.md` | D1 à D23 (D14 et D20 sans objet), recommandation en premier ; réponses du 01/01/2027 écrites sous chaque question |
| `critique-diff-serveur.md` | critiques adverses : lots 1 et 2, puis lots 3 à 6 |

### Ce qui est construit sur la branche (code)
Lot 1 — droits et calculs (serveur) : classeur partagé en lecture non modifiable ; rapports SAV et d'intégrité
réservés à qui lit le module ; visites, contrats et garanties du calendrier, de l'ICS et de la cloche réservés à qui
lit le SAV ; tri numérique de la rentabilité ; `comparison` nul sans `from` ; total des impayés compté avant la coupe.
Lot 2 — exports (serveur) : cellules numériques et dates, ICE en texte, période dans le nom et l'en-tête, coupure
annoncée ; balance âgée exportée avec date d'arrêté, tranche, feuille de détail. Écrans (défauts seulement) : export
raté annoncé, erreur avec « Réessayer », bouton d'export selon le droit, libellés vrais de « Encaissé » et « En
attente », libellés français et confirmation de suppression.
Aucune définition de chiffre servi n'a changé, sauf les trois corrections nommées au contrat (K11).
Lots 3 à 6 — envois : chaque compte interne reçoit un rendu borné par SES droits et ceux du propriétaire, refus avec motif,
compte désactivé écarté (F25) ; abonnement suspendu si son propriétaire est désactivé, comme le rapport sauvegardé ; un envoi interrompu reprend aux adresses suivantes, sans oubli ni double. Exports : deux
sorties, « à lire » et « données » sans ligne au-dessus des en-têtes (F27 : l'écart du lot 2 est fermé) ; chiffre et sa
définition, sa base HT/TTC et sa période écrits (F24). Écrans : période unique en haut, quatre états par bloc, tableau
derrière chaque graphique, une seule carte de chiffre, un seul en-tête, nombres à la française, « MAD » (S1 à S4, S7, S8, S16) ;
classeur en lecture seule sans « Enregistrer » ni « Supprimer » ; réponse d'une ancienne période jetée sur `/rapports`.
Un classeur partagé par nom n'est plus visible que de son destinataire.
NON construits, décision du fondateur attendue : F1, F5, F6, F7, F10, F11, F12, F16, F17.

### Preuves jouées EN LOCAL sur la tête (Postgres, Redis, Chromium)
| Quoi | Commande | Résultat |
|---|---|---|
| Serveur : tout `apps.reporting` + les tests des autres apps qui s'en servent | `manage.py test --parallel 3` | 2 009 joués, 1 échec : `adsengine test_backlog_drop_asset`, qui exige MinIO, absent ici |
| Écrans Reporting + Rapports | `npx vitest run src/pages/reporting src/features/reporting src/pages/rapports` | 172 verts |
| Construction de production | `npx vite build` | réussie |
| Style, couches | `eslint`, `flake8 --select F,E9`, `lint-imports` | propres ; 23 contrats tenus |
| Gardes `scripts/check_*.py` | les 110, comparées à `origin/main` | aucun rouge nouveau ; `forme_code`, `test_placement`, `cve_severite`, `lighthouse`, `mutation_score` sont rouges ici sur `origin/main` aussi (clone superficiel, outils ou réseau absents) |
| Accessibilité (axe, WCAG 2.2 AA) | 15 écrans × 2 largeurs × clair et sombre | 9 défauts trouvés, 8 corrigés ; reste `button-name` du bouton d'export partagé (L5F950). Les 5 petites cibles de `/reporting/cohortes` sont les en-têtes triables de cette même liste (16 px de haut) |
| Parcours e2e | `reporting`, `receivables`, `avoirs`, `fumee-ecrans-1` | 12 verts, 1 non écrit (`test.fixme` d'origine) |
| Écrans réels, données de démonstration, 1440 et 390 px | 17 routes | aucun défilement horizontal, aucune erreur d'API |

NON vérifié : la CI GitHub sur cette tête ; les autres specs e2e, dont `e2e/acceptation/` ; le fuzz d'API ; l'isolation RLS ; un envoi par un
vrai serveur de courrier ; le PDF réel des tableaux envoyés ; toute donnée réelle ; les relecteurs L5 sur le produit (K1 à K9).

### Constats non corrigés (à décider ou hors périmètre)
- Filtres globaux des tableaux de bord : sans effet (l'écran écrit `layout.globalFilters`, le serveur lit
  `layout.global_filters`). Les brancher change des chiffres : l'écran dit seulement qu'ils n'agissent pas encore.
- `core/dashboard_partage.py:266-298` : même motif que le classeur corrigé (partage nominatif, rôle vide) — tâche L5F951 (plan sécurité). Bouton d'export sans nom sur téléphone — L5F950 (plan deploy).
  Numéros pris loin de la série L5F pour éviter une collision : le bureau peut les renuméroter.
- Facturé de Quote-to-Cash brut d'avoirs (V3) ; taux à 200 % possible (V11) ; `factures_queryset` lève sur `total_ht` (V12).
- Balance âgée : la tranche 0-30 j mêle les factures non échues ; pas de téléphone client (propriétaire : facturation).
- Portée de rôle non appliquée à l'écran pour `crm.pipeline_pondere` et `reporting.taux_gain`.
- Coupes silencieuses antérieures : widgets des tableaux envoyés par e-mail ; stock bas à 200 lignes.
- Le taux d'attache SAV juge le contrat du client, pas celui du chantier. Base HT/TTC de la valeur du stock et du coût SAV non établie.

### Ce qui attend le BUREAU
1. **Rouvrir la PR #1824 à son tour**, puis lire la CI. Claims `app:reporting` et `PLAN_AUDIT_ANALYSE.md` : tenus par
   le bureau.
2. **Preuve sur écran avant ou après merge** : le lot 1 change ce que voient Magasinier, Commercial terrain et
   Admin RH (plus de visites / contrats / garanties dans la cloche et le calendrier) — décision D17.
3. **Mesure de la parité sur données réelles** (lecture seule) : les 28 divergences de `inventaire/I4` sont lues dans
   le code, pas mesurées.
4. **Constats pour la session Ventes** (non touchés, `SYNTHESE.md` § 8, V1 à V12) : reste dû et montant payé des jeux de
   données sans avoirs ni retenues ; paiements rejetés sommés ; facturation brute d'avoirs et sans portée de rôle
   dans Quote-to-Cash ; devis expirés gardés dans le pipeline ; vente en révision perdue de la synthèse ; deux
   « Encaissé » ; brouillons dans les jeux de données ; aucun export des paiements ; export Excel des factures sans
   montants ; accueil « 6 derniers mois ».
5. **Hors périmètre, à écrire dans le plan du propriétaire** : cloche `NotificationBell.jsx` onglet « Financier » et
   `AFaireAujourdhui.jsx` comptent encore la liste coupée à 20 (le serveur sert maintenant `total`) ;
   `apps/records/xlsx.coerce_cell` met les dates en texte ; ADNV38 (copilote : `ventes.devis.accepter` encore dans
   `ACTIONS_DIRECTES`).
6. **Cases à cocher proposées** (catégorie A, code présent, jamais cochées par cette session) : ADEV46, ADEV116.
7. **Écrans de référence** : les pages ont été lues (branche `l5-reporting/recherche`, fusionnée ici), mais aucune image
   n'a été vue. Ouvrir à l'œil les adresses de `recherche/SYNTHESE-RECHERCHE.md` § 4.3, et trancher son § 8.
8. **Tours de relecture L5** (relecteurs sur le produit réel, K1 à K9) : pas commencés.
9. **Maquettes** : à montrer à Reda avec les décisions D8 à D14 ; le verdict exigence par exigence est dans
   `maquettes/VERDICT.md` s'il existe, sinon il reste à faire par un agent qui n'a pas écrit les maquettes.

### Ce qui attend le FONDATEUR
Les 21 questions encore ouvertes de `decisions-a-poser.md`. Tant qu'elles n'ont pas de réponse, ne sont NI construits NI mergés :
le regard du matin, Mes chiffres, le paquet comptable, les envois programmés, et toute redéfinition d'un chiffre
(encaissé à la date du paiement, valeur d'un lead signé, définitions uniques, alerte d'encours, marge par chantier).

### Limites de cette session (voulues, non contournées)
Pas de claims posés d'ici ; pas de pile de revue du bureau (écrans vus sur une pile locale de démonstration) ; `check_forme_code.py` et
`check_test_placement.py` inopérants en local (clone superficiel) — la CI les joue.

### État de la PR
Voir la dernière ligne du journal ci-dessous.

## Journal
- 01/01/2027 — tour 0, tri, recherche, lot 1 poussés ; PR #1824 ouverte en brouillon.
- 01/01/2027 — contre-lecture, contrat, décisions, maquettes, lot 2 ajoutés ; critique du diff serveur : 3 bloquants corrigés
  (dont `scripts/check_exports_bornes.py`, seul fichier touché hors périmètre : la garde exige que le propriétaire des
  exports retire ses exceptions mortes). Un export de plus de 5 000 lignes répond maintenant 413.
- 01/01/2027 — CI : sur `4e17a313`, 1 contrôle rouge (`stage-names` : paramètre `bucket` absent du schéma OpenAPI),
  corrigé dans `bd05e1a1` ; les tests serveur des lots 1 + 2 n'avaient pas encore tourné. Le lot 2 n'a donc AUCUNE
  preuve de CI complète ; le lot 1 seul avait tout vert sauf le shard 3, jamais fini (run annulé par la poussée).
- 01/01/2027 — PR #1824 fermée par le bureau (une seule PR à la fois).
- 01/01/2027 — branche `l5-reporting/recherche` fusionnée (57 exigences sur pages lues) ; contrat, décisions et maquettes
  alignés.
- 01/01/2027 — tests joués en local, tous verts : 1 386 côté serveur (lots 1 et 2), 151 côté écran ; gardes des exports et du
  schéma OpenAPI vertes. La CI complète reste due à la réouverture de la PR.
- 01/01/2027 — lots 3 à 6 construits sans décision du fondateur ; parité exécutée ; choix dessinés (`06-choix.html`).
- 01/01/2027 — relecture adverse des lots 3 à 6 : 3 bloquants et 5 corrections, TOUS corrigés, avec tests (voir
  `critique-diff-serveur.md`). Écrans vus en vrai et finis. Carte CODEMAP : empreinte à jour.
