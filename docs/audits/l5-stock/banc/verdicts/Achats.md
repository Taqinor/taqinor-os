# Achats : verdict du relecteur

**PROCHE** pour la planche. **À reprendre avant fusion** pour le code : l'écran dit « Envoyée » quand rien n'est parti (B1).

Relu : `9b9ac65a9e` (code de l'écran : `04eb4c090c`). Banc : port 5308, 1440×900 et 1180×820, Playwright sur la planche et sur le réel.
`capturer.mjs Achats` : rien ne déborde, aucune erreur, aucune route non servie, un seul bouton doré.
Les scénarios passent par des réponses simulées, jamais par le vrai serveur.

## Défauts de code bloquants

Cause commune de B1, B2, B4 et D1 : `commun/fileEnvois.js::envoyer` ne lève pas sur coupure, 5xx, 401, 408, 425 ou 429. Il rend `{ etat: 'garde' }` sans `donnees`. Aucun appelant d'Achats ne lit `etat`.

| # | Où | Scénario joué | Ce qu'on voit | Correction |
|---|---|---|---|---|
| B1 | `achats/Envoi.jsx::partir` (l. 30) et `::confirmer` (l. 40) | Courriel : `envoyer-email` répond 502, ce que fait le vrai serveur quand le courriel n'est pas parti. WhatsApp : `confirmer-envoi` répond 502. | « Envoyée à 08:40 par courriel. » (ou « par WhatsApp. ») alors que rien n'est confirmé | Écrire « Envoyée » seulement si la réponse est reçue ; si `etat === 'garde'` : « Pas encore partie, elle partira toute seule. » |
| B2 | `Achats.jsx::creer` (l. 63-71), `::onGarder` (l. 108), `achats/APreparer.jsx::garder` | « Garder en brouillon » avec un 503, deux appuis, puis retour du serveur | Aucun message, bouton de nouveau actif. Au retour : deux créations acceptées (clés `cf0cf0` et `43f3db`), donc **deux bons** | Une clé stable par carte et par contenu ; lire `etat`, dire « gardé sur cet appareil » et bloquer le bouton |
| B3 | `Achats.jsx::avecAjout` (l. 26) | `?article=12&quantite=3` (pompe de Pompes du Sud) | Carte « Sans fournisseur », et le corps part avec `"fournisseur":{"id":4,"nom":...}` au lieu de `4`. `ProduitSerializer.fournisseur` est un objet | `fiche.fournisseur?.id ?? null` |
| B4 | `achats/Envoi.jsx::partir` | Création en 503 | « Pas partie : Pas partie. » sans raison. Par lecture : la création reste en file et crée le bon plus tard | Traiter `etat === 'garde'` avant de lire `donnees` |
| B5 | `achats/Envoi.jsx::partir` (l. 33-35), phrase l. 83 | Le serveur ignore `marquer: false` et répond `statut: envoye` | La question est posée quand même. « Pas partie » affiche « la commande reste en brouillon » : **faux**. « Oui, envoyée » donne « Pas trouvé. » (404), sans issue | Lire `donnees.statut` : si `envoye`, le dire et ne plus poser la question |
| B6 | `achats/APreparer.jsx::Ligne` (l. 29) | Coffret à découvert | Disponible « -2 » | `libre(article.disponible).disponible`, donc « 0 » |

**B5 est le cas d'aujourd'hui** : `views/bon_commande_fournisseur.py::whatsapp` marque toujours le bon envoyé ; `marquer` et `confirmer-envoi` n'existent que dans l'exemple de contrat. Le canal WhatsApp ne doit pas être livré avant ces routes.

## Autres défauts

- **D1** `achats/EnRoute.jsx::relancer` et `::noter`. Double clic sur Relancer : 2 envois et 2 fenêtres (ni clé ni verrou). En 503, « La relance n'a pas été préparée. » alors qu'elle reste en file ; Noter en 503 referme le champ sans rien dire.
- **D2** Deux bons pour une commande. « Garder en brouillon » puis « Relire et envoyer » crée CF-0091 et laisse CF-0090 en brouillon. Même chose après WhatsApp, « Pas partie », Fermer, Relire. Limite : les propositions du banc sont fixes ; le vrai serveur retire le brouillon de la quantité proposée, ce qui peut réduire le cas. Correction : réutiliser le bon déjà créé.
- **D3** `achats/donnees.js::phraseBesoin` oublie `en_brouillon`. Avec 1 disponible, 3 en brouillon, 2 proposés, on lit « on vise 3 » ; la cible est 6. Correction : ajouter `en_brouillon` à la somme (le serveur le retire, `ROUTES-SERVEUR.md` l. 29).
- **D4** `/stock/fournisseurs/` en panne : le panneau écrit « Courriel : non renseigné » et laisse « Envoyer par courriel » actif. On ne sait pas, il faut le dire.
- **D5** `/stock/aujourdhui/` en panne : CF-0028, en retard de 4 jours, devient « Envoyée », et Relancer disparaît.
- **D6** `?quantite=abc` : le champ montre « abc » et « 0 × 8 900 = 0 DH ».
- **D7** Trou de test : `Achats.test.jsx` simule l'échec du courriel par un `envoyer` rejeté sans statut. Le vrai 502 passe par `garde`, donc B1 reste vert.

## Écarts avec la planche (1440×900)

| Zone | Planche | Réel | Correction |
|---|---|---|---|
| Disponible, coffret | « 0 » | « -2 » | voir B6 |
| Disponible, 4 lignes | `rgb(12,19,53)` | `rgb(74,80,114)` | encre foncée |
| Phrase sous l'article | `rgb(101,107,140)` | `rgb(74,80,114)` | gris clair |
| « DH » des deux totaux | `rgb(101,107,140)`, graisse 500 | `rgb(12,19,53)` | gris clair |
| Unité « m » du câble | x 677, `rgb(101,107,140)` | x 679, `rgb(74,80,114)` | couleur seule |
| Délai d'Électro Casa | « jour de la pose du Riad Fassi » | « jour de la pose (Riad Fassi) » | reprendre la phrase |
| « Il a confirmé, pour le… » | x 1070, larg. 200 | x 1076, larg. 194 | +6 px |
| « Voir les factures », bouton de gauche | 14 px, rayon 12 | 13 px, rayon 11 | 14 px, rayon 12 |
| Brouillons, Fournisseurs, Commandes reçues | 14 px | 13 px | 14 px |
| « La plus proche : mardi 29 » | graisse 600 | 700 | 600 |

## Dû au serveur (pas à la lane)

- « Pas cette fois » absent des 4 lignes (planche : x 744, 72×44).
- Câble : « il manque 440 m » sans « vendu par rouleau de 500 m » ; le nom descend de 7 px (y 310, réel 317).
- « Commande du mardi 8, par Reda » au lieu de « Envoyée mardi 8 par courriel, par Reda » (3 cartes) : ni canal ni date d'envoi.
- « Retours · 1 à valider » et « Voir les retours » au lieu de « Réclamations · 1 ouverte », 2 photos, avoir attendu depuis 20 jours, Relancer.
- « pas encore relancée » ne changera pas après Relancer : la route WhatsApp ne compte pas la relance (lecture du code).

## États durs

- **1180×820, données normales** : « 10 livraisons sur 10 à l'heure » passe sur 2 lignes (y 137-173) et chevauche « prix visibles par vous seulement » (y 167-201). « 160 m » finit à x 385, là où « 300 m » commence : on lit « 160 m300 m ».
- **Noms longs, En route** : le nom recouvre la référence et l'état, à 1440 comme à 1180. Il faut couper le nom.
- **Quantité à 4 chiffres avec unité, 1180** : « 1250 » est rogné par « m ».
- **30 lignes** : la page ne déborde pas, les colonnes défilent.
- `a_commander: null` : « La liste à commander n'est pas ouverte à votre compte. » ; en erreur : « n'a pas pu se lire. » ; vide : « Rien à commander. » Corrects.

## Vérifié et juste

- Double clic, serveur sain : un seul bon et un seul envoi, par courriel comme par WhatsApp ; un seul brouillon.
- Après un 502, le courriel repart avec la même clé et le même bon.
- Sans `prix_achat_voir` : aucun montant, aucune lecture de factures ni de prix fournisseurs, aucun prix dans le corps.
- Un prix manquant donne « prix à demander », jamais un total partiel.
- `?article=2&quantite=9`, article sans fournisseur, `?commande=33`, date confirmée (un envoi), Nouvelle commande : corrects.

## Non vérifié

Vrai serveur, vrai courriel, vrai WhatsApp ; suite de tests non rejouée ; clavier et lecteur d'écran ; téléphone au-delà d'un contrôle de débordement à 360 px (aucun).

## Relecture 2

Relu : `3daf5cb40f` (corrections : `ca1217d263`), port 5328, par un œil neuf. Réponses du serveur simulées, jamais le vrai serveur.

**Planche : PROCHE**, à trois retouches de 3 px ou de graisse. **Code : tous les défauts bloquants de la première relecture sont corrigés ; un nouveau à corriger avant fusion (N1).**

### Défauts rejoués

| # | Scénario | Vu | Verdict |
|---|---|---|---|
| B1 | Courriel en 502, puis « Réessayer » | « Pas partie : L'e-mail n'est pas parti… Le bon CF-0090 est gardé en brouillon. » Puis « Envoyée » : même clé, 1 bon | ok |
| B1 | WhatsApp, `confirmer-envoi` en 502, puis nouvel appui | « Pas notée envoyée : le serveur est en panne (erreur 502). » Puis « Envoyée », même clé | ok |
| B5 | `marquer: false` ignoré (`statut: envoye`), double clic | « Marquée envoyée par le serveur. », question non posée, 1 fenêtre, 1 bon | ok |
| B2 | Brouillon en 503, second appui, retour du serveur, double clic | « Brouillon pas gardé : … » ; rien ne part tout seul ; 3 appels de même clé, 1 bon, puis bouton inactif | ok |
| B4 | Création en 503 depuis l'envoi, puis « Réessayer » | Raison dite, puis 1 bon envoyé | ok |
| B3 | `?article=12&quantite=3` | Carte « Pompes du Sud », quantité 3, corps `"fournisseur":4` | ok |
| B6 | Coffret à découvert | « 0 », et « il en manque 2 » | ok |
| D1 | Relancer : double clic, serveur lent ; puis 503 et reprise | 1 envoi, 1 fenêtre ; en 503 la raison est dite, la reprise garde la clé | ok |
| D1 | Noter la date en 503 | « Date gardée sur ce téléphone : elle n'est pas encore notée sur le serveur. » | ok |
| D2 | Brouillon puis envoi ; WhatsApp « Pas partie », Fermer, Relire, courriel | 1 seul bon dans les deux cas | ok |
| D2 | Brouillon de 10, quantité passée à 11, envoi | 2 bons : CF-0091 part, CF-0090 (10) reste en brouillon, sans un mot | partiel (N3) |
| D3 | 1 disponible, 3 en brouillon, 2 proposés | « on vise 6 » | ok |
| D4 | Fournisseurs en panne | « inconnu », « Réessayer », envoi inactif | ok |
| D5 | Aujourd'hui en panne | CF-0028 reste « En retard de 4 jours » ; l'absence de Relancer est expliquée | ok |

`Achats.test.jsx` : 14 tests sur 14.

### Défauts trouvés à cette relecture

- **N1, à corriger avant fusion.** `Achats.jsx` (`choisies`, `avecAjout`, `onFermer`). Avec `?articles=12:5` : envoyer, Fermer. La carte revient avec « 5 » et le bouton actif ; un second envoi crée CF-0091, soit **deux commandes de 5 pompes parties chez le fournisseur**. Rien ne prévient.
  Correction : après un envoi, retirer de l'adresse les articles envoyés et effacer leur quantité.
- **N2.** `Achats.jsx::figer`. Les quantités figées ne sont jamais libérées. Taper 4 au lieu de 10, envoyer, Fermer : le serveur propose alors 6, l'écran montre toujours 4. Même correction que N1 : effacer `quantites` des articles envoyés.
- **N3.** `Achats.jsx::creer`. Voir D2 : après un brouillon, une quantité changée laisse l'ancien brouillon sans le dire. Correction : le dire, avec le lien vers l'ancien bon. Limite : si le serveur retire la carte dès que le brouillon existe, le cas ne se présente pas.
- **N4.** `achats/APreparer.jsx` (`garde`). Si le serveur retire l'article une fois mis en brouillon, la carte disparaît et « Brouillon gardé : CF-0090 » avec elle : aucun message. Correction : garder ce message hors de la carte.

### Planche contre réel (1440 × 900)

`capturer.mjs Achats` : rien ne déborde, rien de trop petit ni trop bas, 1 bouton doré, aucune erreur, aucune route non servie. La capture reprise est identique à celle de la branche.
Textes comparés un à un (127 sur la planche, 126 sur le réel) et boîtes. Les boîtes tiennent à 2 px près, sauf « Pas cette fois », absent.

| Zone | Planche | Réel | Correction |
|---|---|---|---|
| Tuile des retours, « Pompes du Sud » | 13 px, graisse 700 | graisse 600 | 700 ici ; laisser 600 à « La plus proche ». **Régression** de `ca1217d263` (`.st-achats__tuile b`) |
| Unité « m » dans le champ du câble | x 677 | x 680 | 3 px à gauche |
| « DH » de la tuile Factures | x 1231 | x 1234 | 3 px à gauche |

Tous les autres écarts du premier tableau sont corrigés.
Dus au serveur : « Pas cette fois » ; « vendu par rouleau de 500 m » (le nom du câble descend de 7 px) ; canal et date d'envoi (3 cartes) ; réclamation (titre, photos, avoir, relance).

### Adresse, fenêtre étroite, sans prix

- `?articles=12:5,13:6` : une carte « Pompes du Sud », quantités 5 et 6, total 63 100 DH, un bon à 2 lignes. Le banc n'a que 12 articles : le 13 est simulé, chez le même fournisseur.
- `?articles=12:5,10:6` : le 10 va dans « Sans fournisseur », avec « Choisir un fournisseur ». `6:7,12:abc` : le 6 passe à 7, le champ du 12 reste vide. `12:5,99:6` : le 99, introuvable, est omis **sans un mot** (facultatif : le dire).
- 1180 × 820, données normales : aucun chevauchement ; « 160 m » finit à x 369, « 300 m » commence à x 379.
- 1180 × 820, noms longs et quantités à 4 chiffres : rien de superposé ni de rogné, « 1250 » entier. Mais « 1 234 m », « 1 300 m » et « 1 480 m » ne sont séparés que de 2 px et se lisent mal. À 1440, le « m » du seuil mord de 2 à 3 px sur « 1 480 ».
- Compte sans `prix_achat_voir` : ni « DH », ni « prix », ni montant ; aucune lecture de prix fournisseurs ni de factures ; aucun prix dans le bon envoyé. Le délai de livraison disparaît aussi, car il est lu avec les tarifs.

### Non vérifié

Vrai serveur, courriel et WhatsApp. `marquer`, `confirmer-envoi` et `en_brouillon` ne sont pas dans le serveur de cette branche, seulement dans ses documents. Clavier, lecteur d'écran, téléphone, liste de 30 lignes : non rejoués.
