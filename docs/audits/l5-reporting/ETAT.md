# ETAT — campagne L5 Reporting (session cloud du 01/01/2027)

## Reprendre ici

**Où en est-on.** Branche `l5-reporting/campagne`. PR Taqinor/taqinor-os#1824
(https://github.com/Taqinor/taqinor-os/pull/1824) FERMÉE par le bureau le 01/01/2027, sans merge, branche gardée :
une seule PR à la fois pour toute la campagne L5. Ne pas la rouvrir, ne pas en ouvrir une autre : le bureau la rouvre à
son tour (ventes lot 1 = #1827, ventes lot 2, SAV, PUIS Reporting, puis accueil). RIEN de ce code n'est sur `main`.
Régime EXISTANT, lu sur `origin/main@6376250d`.
Fait par la session cloud : inventaire, tri, recherche (2 tours) avec recoupement, synthèse, contrat de sortie,
5 maquettes, liste des décisions, et deux lots de corrections que la CI peut prouver seule. Aucun tour de relecture
sur écran n'a eu lieu : la session cloud n'a pas d'écran.

### Le dossier (tout sous `docs/audits/l5-reporting/`)
| Fichier | Contenu |
|---|---|
| `inventaire.md` + `inventaire/I1a…I4` | carte du module, 3 tâches analysées dans le code, parité avec Ventes (41 chiffres) |
| `tri.md`, `verdicts.jsonl` | 8 tâches ouvertes triées : A 2, B 0, C 0, D 1, E 0, F 0, G 0, H 2, I 3, J 0 |
| `recherche/T1-*`, `T2-*` | 17 lanes, 320 recherches, 573 points — TOUS « résumé seul » |
| `recherche/CONTRE-LECTURE-1..3.md` | 144 affirmations recoupées par 3 agents neufs : 8 déformées, 11 non recoupées |
| `recherche/SYNTHESE-RECHERCHE.md` | **fait foi** : 57 exigences sur pages lues (45 gardées, 2 différenciateurs, 10 rejetées) |
| `SYNTHESE.md` | ancien tableau (remplacé) ; § 7 écrans à refaire ; § 8 constats pour Ventes |
| `contrat-de-sortie.md` | K1 à K16 ; rien n'est encore mesuré |
| `maquettes/01…05-*.html`, `LANGAGE.md`, `captures/` | les 5 écrans à refaire, fichiers autonomes, clair et sombre, 1440 et 390 |
| `decisions-a-poser.md` | D1 à D22 (D14 et D20 sans objet), recommandation en premier ; RIEN n'a été demandé à Reda |
| `critique-diff-serveur.md` | critique adverse du diff serveur (lots 1 et 2) |

### Ce qui est construit sur la branche (code)
Lot 1 — droits et calculs (serveur) : classeur partagé en lecture non modifiable ; rapports SAV et d'intégrité
réservés à qui lit le module ; visites, contrats et garanties du calendrier, de l'ICS et de la cloche réservés à qui
lit le SAV ; tri numérique de la rentabilité ; `comparison` nul sans `from` ; total des impayés compté avant la coupe.
Lot 2 — exports (serveur) : cellules numériques et dates, ICE en texte, période dans le nom et l'en-tête, coupure
annoncée ; balance âgée exportée avec date d'arrêté, tranche, feuille de détail. Écrans (défauts seulement) : export
raté annoncé, erreur avec « Réessayer », bouton d'export selon le droit, libellés vrais de « Encaissé » et « En
attente », libellés français et confirmation de suppression.
Aucune définition de chiffre servi n'a changé, sauf les trois corrections nommées au contrat (K11).
Tests joués EN LOCAL sur la branche (Postgres, Redis) : tout `apps.reporting` et les 22 fichiers de test d'autres apps qui
s'en servent, verts ; 21 fichiers de test d'écran, 151 verts. Non joués : e2e, fuzz d'API, RLS, le reste du dépôt (CI).

### Écart connu entre le lot 2 et la recherche
F27 (nouvelle) veut une sortie « données » sans ligne au-dessus des en-têtes. Le lot 2 écrit les filtres reçus sur une
ligne AVANT les en-têtes. Utile à la lecture, gênant pour filtrer dans Excel : à scinder en deux sorties au lot suivant.

### Ce qui attend le BUREAU
1. **Rouvrir la PR #1824 à son tour**, puis lire la CI. Claims `app:reporting` et `PLAN_AUDIT_ANALYSE.md` : tenus par
   le bureau.
2. **Preuve sur écran avant ou après merge** : le lot 1 change ce que voient Magasinier, Commercial terrain et
   Admin RH (plus de visites / contrats / garanties dans la cloche et le calendrier) — décision D17. Les écrans
   `ClasseurPage.jsx` / `ClasseursListPage.jsx` montrent encore « Enregistrer » / « Supprimer » à un lecteur (le serveur
   refuse ; il faut un indicateur « éditable »).
3. **Mesure de la parité sur données réelles** (lecture seule) : les 28 divergences de `inventaire/I4` sont lues dans
   le code, pas mesurées.
4. **Constats pour la session Ventes** (non touchés, `SYNTHESE.md` § 8, V1 à V10) : reste dû et montant payé des jeux de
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
Les 20 questions encore ouvertes de `decisions-a-poser.md`. Tant qu'elles n'ont pas de réponse, ne sont NI construits NI mergés :
le regard du matin, Mes chiffres, le paquet comptable, les envois programmés, et toute redéfinition d'un chiffre
(encaissé à la date du paiement, valeur d'un lead signé, définitions uniques, alerte d'encours, marge par chantier).

### Limites de cette session (voulues, non contournées)
Pas de claims posés d'ici ; aucune page web lisible ; pas d'écran ni de pile de revue ; `check_forme_code.py` et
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
