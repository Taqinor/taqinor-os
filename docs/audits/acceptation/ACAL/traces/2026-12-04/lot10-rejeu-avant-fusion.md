# Lot 10 — rejeu en direct avant fusion (04/12/2026)

Rejeu sur la pile privée de revue (copie anonymisée de la production, jamais la production), d'abord sur le commit
`44a0a7cef` de `dev-lot10`, puis sur `aae6fdbb9` (fusion de `main` et correctif du rejeu). Trois relecteurs neufs
(un script de comparaison de PDF, deux parcours au navigateur avec le compte `anon_admin`), puis deux vérificateurs qui
ont trié chaque écart contre le code : causé par le lot, déjà présent avant le lot, ou erreur du relecteur.
Ce fichier est une trace : il ne couvre aucune tâche cochée à preuve en direct.

## 1. Les devis déjà envoyés ne bougent pas

13 devis de la copie, PDF client `/proposal` au format complet et au format une page, téléchargés AVANT le lot
(pile sur `474972840`) puis APRÈS, texte comparé ligne à ligne.

- 10 devis envoyés (4 résidentiels à deux options avec étude, 4 commerce / industrie, 2 pompage) : 20 PDF sur 20
  identiques, sur `44a0a7cef` et de nouveau sur `aae6fdbb9`.
- 3 brouillons : deux différences, de texte seulement.
  - Brouillon résidentiel, format une page : le téléphone est imprimé espacé (« +212 6 00 00 09 45 »).
  - Brouillon de pompage : « à confirmer par la visite » est porté sur chaque valeur déclarée au lieu d'une phrase
    en bas de liste.

## 2. Parcours rejoués à l'écran

| Parcours | Résultat |
|---|---|
| Brouillon d'avant le lot envoyé depuis la liste : PDF avant et après l'envoi | mêmes chiffres, mêmes noms ; seul le bloc du lien public s'ajoute |
| Pompe existante déclarée 10 CV | écran « puissance retenue 7,5 kW (10 CV) », PDF « 10 CV / 7,5 kW », une page « 10 CV (7,5 kW) » ; les lignes sans prix sont nommées |
| Point public du panneau par défaut, sans session | 200, deux clés (`pmax_wc`, `source`), ni prix ni société |
| Produit dont le rôle déclaré contredit le nom | le rôle gagne au résumé du générateur et au PDF |
| PDF commerce / industrie d'un devis envoyé | « Horizon » une fois, aucun code de décision |
| Lead neuf sans conception | fiche puis générateur sans erreur ni code brut |
| Filtre de l'historique du lead | « N éléments masqués par le filtre » |
| Étape Électrique de l'atelier | même compte sur le rail, la pastille et le Verdict (4 / 4 / 4, puis 3 / 3 / 3) |
| Plan de pose en PDF | « + » et « − » à chaque bout de chaîne, aucune clé brute |

Non joués : le site public (la pile ne le porte pas) ; le nom complet dans l'historique (les comptes anonymisés n'ont
pas de nom de famille) ; le rapport d'un calepinage de pompage (voir 4).

## 3. Causé par le lot, corrigé avant la fusion

- Calepinage de pompage : le rail affichait « Résultats 2 à régler » pour des points que l'écran ne demande pas.
  L'étape Résultats publiait les manques de la simulation automatique avant son retour propre au pompage. Corrigé
  (`aae6fdbb9`), test écrit rouge d'abord dans `EtapeResultats.test.jsx`.

## 4. Déjà présent avant le lot, laissé au lot suivant

- Générateur, devis commerce / industrie avec remise globale : la carte affiche un retour calculé sans la remise
  (4,4 ans à l'écran pour 4,2 ans au PDF sur le devis rejoué). Le PDF, lui, est juste et inchangé.
  Cause : `useApercuEconomieCi.js::lignesEconomieCi` envoie les lignes sans remise.
- Générateur : le contrôle « au moins un onduleur » à l'enregistrement classe encore par le nom
  (`usePersistanceDevis.js`), alors que le résumé et le PDF suivent le rôle déclaré. Un produit dont le nom contredit
  le rôle oblige à cocher « Composition libre ».
- Atelier, étape Électrique : le rail peut dire « fait » à côté de « 3 à régler »
  (`parcours_guide.py::_etapes_du_parcours`).
- Calepinage de pompage : le rapport ne se télécharge pas, il exige une simulation qu'un pompage ne peut pas produire
  (`documents/__init__.py::inventaire_des_documents`) ; et le parcours demande de régler un onduleur qu'un pompage
  n'a pas (`pret_a_envoyer.py::controles_electriques`). Le premier point demande une décision du fondateur.
- Plan de pose : des cotes chevauchent les lettres N / O / E ; le nom de l'onduleur répète la marque.

## 5. Erreurs du relecteur, écartées

- « Dessiner le toit » ouvre bien l'atelier, dans un nouvel onglet que le script ne suivait pas.
- « Régler » mène bien au réglage concerné ; il ne règle rien à lui seul.
- Le rôle sans effet avant d'être déclaré : la catégorie « Onduleurs » ne tranche pas entre réseau, hybride et
  autonome, c'est voulu ; sans rôle déclaré, le nom décide.
