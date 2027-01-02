# Lot 5 de Ventes, l'éditeur de devis — état et gestes à jouer à l'écran

Dernière écriture : 02/01/2027 (UTC), session cloud, branche `l5-ventes/lot5-editeur`, `origin/main` du 02/01/2027 fusionné
dedans. Aucune PR (choix de la campagne). Écran seul, sauf la portée de huit
portes serveur (voir « Constats côté serveur ») : aucun calcul solaire ni PDF changé.
Fichier à part de `../ETAT.md` (campagne), que le poste tient : pas de conflit entre les lots.

## Ce qui est prouvé, et comment
- Tests d'écran (vitest) et douze essais au navigateur (quatre gestes à 390, 1024 et 1440 px), **avec un serveur simulé**.
- **Vrai serveur, joué par le poste à `87c8ffcfee9`** : gestes 1, 2, 4 à 10 et 12 vus conformes. Le geste 3 a été
  vu aussi. **Restent à jouer : 11, 13, et la moitié du 14** (le PDF au nouveau prix).
- Les corrections de la relecture ci-dessous sont plus récentes : prouvées au serveur simulé, pas encore revues par le poste.

## Relecture du poste : ce qui a été fait
- **F1, téléphone (corrigé). Ne vient pas du lot 5** : `origin/main` construit et mesuré à 390 px donne les mêmes largeurs
  (contenu de 576 px dans un écran de 390, en édition comme en création). Après correction : 390 dans 390, aucune
  commande coupée, toute commande de l'éditeur fait au moins 44 px (un lien au milieu d'une phrase suit le texte).
  Essais « F1 » de `frontend/e2e/devis-edition-complete.spec.js`, rouges avant, verts après.
- **Reconnexion** : l'erreur devient « Vous êtes reconnecté. Rien n'est encore enregistré : cliquez à nouveau… ».
- **Textes de création en édition** : « puis enregistrez les modifications ». Le titre « Nouveau devis solaire » et le fil
  d'Ariane qui se chevauche à 1024 px sont dans la navigation, tenue par d'autres sessions : pas touchés.
- **« 11,5 » qui revient « 11.5 »** : pas touché, la valeur est la même et l'écran ne doit jamais réécrire une saisie.

## Constats côté serveur
- **404 sur `etude-ci/preview/` et `etude-pompage/preview/` (corrigé, à la demande du poste).** Un commercial ouvrait le devis
  d'un collègue posé sur SON lead mais l'aperçu répondait 404 : il ne regardait que l'auteur. Les deux aperçus passent
  maintenant par la règle de lecture des devis déjà partagée (`selectors_assistant.py::devis_ouvert_par` : garde de lecture
  du module Ventes, puis `_devis_visibles`). L'inverse est fermé aussi : un compte sans droit Ventes, à qui la fiche
  répond 403, recevait l'étude (200) ; il reçoit 404. Essais `test_adev21_portee_lignes.py`, rouges avant, verts après.
- **Les six autres portes qui ne regardaient que l'auteur (corrigées, à la demande du poste).** Une seule règle, jamais copiée :
  - lire (`etude-horaire/preview`, `economie-ci/preview`, schéma électrique, déclaration de raccordement, qui n'écrit rien) :
    qui peut ouvrir le devis (`devis_ouvert_par`) ;
  - modifier (« réviser après visite », « recomposer les batteries ») : les gardes de modification de `DevisViewSet`
    évaluées telles quelles, puis la même portée (`etude_ci_view.py::_devis_a_modifier`).
  Trouvé fermé à tort : le responsable du lead, aux six portes. Trouvé ouvert à tort : un compte sans droit Ventes lisait
  l'étude horaire, le niveau d'économie et le schéma ; un compte qui lit sans pouvoir modifier passait « réviser après visite ».
  `etude-horaire` et `economie-ci` n'ont pas de refus : sans devis lisible, ils calculent sans lui, comme avant.
- **Le lead et le client nommés dans un aperçu (corrigés, à la demande du poste ; le défaut existe aussi sur `main`).**
  `etude-ci` et `etude-horaire` lisaient tout lead de la société, `etude-pompage` tout client (ville et GPS), et aucun des
  trois ne demandait le droit de lire le CRM. Une seule règle maintenant, côté CRM (`lead_ouvert_par`, `client_ouvert_par`) :
  l'aperçu lit la fiche exactement quand elle répond 200 au même compte ; sinon il répond ce qu'il répond à un
  identifiant absent. Un client s'ouvre aussi par le droit SAV ou chantiers, comme sa fiche.
  Conséquence : sur un devis commercial ou industriel qu'on peut ouvrir mais dont le lead est à un collègue hors de sa
  portée, l'aperçu ne complète plus les données avec ce lead ; celles rangées dans le devis restent lues.
- **Portail (trouvé par les nouveaux essais, corrigé).** Un compte portail doté d'un rôle interne passait les deux portes
  d'écriture alors que la modification du devis lui répond 404 : elles lisent maintenant la portée de `DevisViewSet` même.
- **Identifiant `1e999`** : 400 pour un devis, comme un identifiant absent pour un lead ou un client (erreur 500 avant).
- **Laissé** : `_devis_visibles` et `lit_les_devis` restent des copies de la règle du viewset, tenues égales par les essais.
  Les réunir demande de toucher la requête de la liste des devis, tenue par d'autres sessions.
- **À faire, hors de ce lot** : `mettre_a_jour_conception` (`views/devis_etudes.py`) et `reviser`
  (`views/devis_cycle.py`) n'exigent pas `ventes_modifier`, alors que modifier le devis l'exige. Défaut ancien.
- **Statuts, laissés tels quels.** « Recomposer les batteries » reste au brouillon seul (D-HYB-4), plus étroit que la
  modification du devis (brouillon et envoyé, passe-outre du Directeur) : l'élargir serait une décision métier. « Réviser
  après visite » ne modifie sur place qu'un brouillon ; sinon il crée une nouvelle version, comme « Réviser ».
- **« Auto-remplir » environ 60 s.** En commercial et industriel, le bouton attend l'aperçu serveur, que l'écran abandonne à
  60 s exactement. À froid, cet aperçu télécharge la série météo PVGIS (environ 8 Mo). Son délai de 30 s n'est pas un
  plafond : il compte le silence, pas la durée (mesuré : délai de 3 s, réponse au compte-gouttes, 12 s d'attente). PVGIS
  muet, lui, coûte 6 s au premier appel puis plus rien. Une pile au cache vide et au réseau lent suffit donc à
  l'expliquer ; un second essai, cache rempli, le dira.

## Deuxième revue d'écran (02/01/2027)
- **D1, « Auto-remplir » bloqué sur « Dimensionnement en cours… » (corrigé ; `main` a le même code).** Après un délai
  dépassé, l'écran garde les derniers chiffres ; l'attente les prenait pour une réponse à venir et ne se fermait jamais.
  L'échec est maintenant dit avec « Réessayer », et un clic sur « Auto-remplir » relance. Rejoué appel muet : 60 s, puis la phrase.
- **D2, deux clics et deux totaux (corrigé ; `main` a le même code).** La taille conseillée venait de l'aperçu des LIGNES, qui
  simule le toit avec leur onduleur : elle bougeait d'un panneau après le premier clic. Elle vient désormais toujours de
  l'aperçu libre, comme pour le devis automatique. Rejoué sur cinq leads : les deux clics donnent le même total. Le défaut
  n'apparaît que si le toit supposé est vraiment simulé (mode météo choisi et fiche du panneau complète).
  Conséquence : le second clic ne change plus le montant ; les calculs du serveur et le PDF n'ont pas changé.
- **Première frappe perdue (trouvé par les rejeux, corrigé ; défaut DE CE LOT, absent de `main`).** Sur un nouveau devis,
  la première touche dans un champ pré-rempli était effacée : « 2600 » tapé sur 1700 donnait 1700,00600.
- **D3, format non dit dans l'aperçu du PDF (pas touché).** Le texte est dans `DevisList.jsx` et la demande dans
  `devisList/useDevisPdf.js`, fichiers que `l5-ventes/lot7-liste-devis` réécrit. À faire là : y écrire
  `libelleFormatComplet(...)`. L'aperçu demande toujours le document complet, même sur un devis sans onduleur, que la
  fenêtre PDF ouvre en une page.
- **D4, prix de vente servis au Technicien par l'aperçu horaire (corrigé ; `main` a le même code).** Aucun écran n'appelle
  plus cette adresse, mais elle répond à tout compte interne. Sans `prix_vente_voir`, le tableau des tailles n'est plus
  servi et c'est dit (D-ACAL-165) ; l'étude en kWh reste.
- **Raccordement de la fiche (décidé par Reda : D-VENTES-12 ; fait).** « Auto-remplir » ne lisait pas le raccordement du lead,
  alors que l'aperçu libre et le devis automatique le lisaient déjà. Il le lit maintenant par la même fonction
  (`phase_et_isolement_pour_composer`). Joué à l'écran, catalogue semé, deux clics chaque fois :

  | Fiche | Facture | Onduleurs proposés (sans / avec batterie) | Ce que l'écran dit |
  |---|---|---|---|
  | monophasé | 3 000 | 5 kW mono / 10 kW mono | rien à dire |
  | triphasé | 3 000 | 10 kW tri / 10 kW tri | rien sur le raccordement |
  | vide | 3 000 | 10 kW tri / 10 kW tri, comme avant | « Raccordement non renseigné, onduleur TRIPHASÉ retenu » |
  | triphasé | 900 | 10 kW tri / 10 kW tri | rien sur le raccordement |
  | vide | 900 | 5 kW mono / 5 kW mono, comme avant | « monophasé supposé » (phrase nouvelle) |

  Phase saisie au calepinage d'un lead muet : elle compte, comme ailleurs, et c'est dit. Corrigé au passage : connaître le
  raccordement faisait perdre le panneau par défaut de la société (déjà le cas sans lead, avec « Phases du compteur »).
  Essais : `test_composition_source_unique.py::LeDryRunSuitLeRaccordementDeLaFiche`.
- **Laissé, à savoir (défauts anciens, hors raccordement).**
  - Aucun onduleur monophasé au catalogue dans une famille : la composition garde un triphasé et le dit « à valider »
    (règle PVCOMPAT, partagée avec le devis automatique).
  - Deux batteries de 5 kWh quand le catalogue a aussi une 10 kWh : l'aperçu des lignes refuse (« précisez le produit ») et
    la carte du conseil s'efface. L'aperçu n'accepte qu'UNE batterie par produit.
  - Le devis automatique prend la taille calculée sur la table des villes ; la carte du conseil la recalcule sur le toit
    simulé. Vu avec une météo d'essai : 17 panneaux contre 15. Sans simulation du toit, les deux sont égaux.

## Avant de commencer
- Servir cette branche sur la pile de revue, compte commercial `anon_*`, même compte tout du long (sauf geste 9).
- Largeurs : 1440, 1024 et 390 px pour les gestes 1 et 2 ; 1440 et 390 pour 3 à 5 ; 1440 pour le reste.
- Les brouillons de saisie vivent dans le navigateur (`localStorage`, clés `taqinor:draft:devis…`). Garder le MÊME contexte
  de navigateur pendant un geste ; en ouvrir un neuf entre deux gestes.
- Écran : « Nouveau devis » = `/ventes/devis/nouveau` ; depuis un lead = `?lead=<id>` ; édition = `?edit=<id>`.
- Un avertissement connu peut demander un second clic (écart avec la facture du lead, lignes sans produit) : ce n'est
  pas un défaut du lot.

## Gestes

| # | Devis qu'il faut | Gestes | Ce qu'on doit voir |
|---|---|---|---|
| 1. Un bouton, total toujours là | Résidentiel, **brouillon, une option, 39 lignes** (sinon en ajouter : Entrée dans la quantité de la dernière ligne en crée une ; enregistrer) | Ouvrir en édition, défiler du haut au bas. Refaire sur un nouveau devis | Un seul bouton : « Enregistrer les modifications » (création : « Créer le devis »). Il reste à l'écran avec « Total TTC, N lignes », N = lignes comptées (quantité > 0, sans titre ni note). À 390 px, les deux sont dans une bande en bas, sans défilement horizontal |
| 2. Entrée sur toutes les lignes | Le même, 39 lignes | Cliquer la 1re quantité, appuyer sur Entrée 38 fois | Le champ actif passe à la ligne suivante, jamais caché sous la barre, l'en-tête ou la bande. Rien n'est enregistré |
| 3. Nom du total | Résidentiel, **brouillon, deux options** (sans et avec batterie) | Ouvrir ; changer l'option recommandée | « Total TTC sans batterie » ou « Total TTC avec batterie ». Le montant est celui de cette option dans la liste et le PDF |
| 4. Session expirée | Résidentiel, **brouillon** existant | Mettre 11,5 en quantité ; faire répondre 401 aux écritures (ou effacer les cookies de session) ; enregistrer ; se reconnecter ; rouvrir le devis | « Votre saisie de HH:MM a été retrouvée sur cet appareil et remise en place. » 11,5 est là, sans arrondi. Enregistrer, recharger : plus de bandeau, 11,5 gardé |
| 5. Création à moitié faite (le défaut grave) | **Aucun devis** : un lead résidentiel avec des factures, sans devis | Créer depuis `?lead=<id>` en faisant répondre 400 à `PATCH …/etude-params/` ; changer une quantité ; recharger la même adresse | Avant : message que l'étude n'est pas enregistrée. Après : « Le devis DEV-… est déjà créé : vous le continuez ici. », la quantité changée, bouton « Enregistrer les modifications ». Lever le 400, enregistrer. **Le lead porte UN seul devis** |
| 6. Réponse de création perdue | **Aucun devis** : un autre lead, même type | Laisser `POST …/devis/atomic/` arriver au serveur mais couper sa réponse (Playwright : `route.fetch()` puis `route.abort()`) ; recharger ; changer une quantité ; « Créer le devis » | **Un seul devis**, avec la quantité changée. C'est le geste qui dépend le plus du vrai serveur (même clé, même demande) |
| 7. Commencer un autre devis | La suite du geste 5, **avant** d'enregistrer (le rejouer sur un autre lead) | « Commencer un autre devis », confirmer | Écran de création neuf. Le premier devis reste dans la liste. Recharger : le bandeau ne revient pas |
| 8. Devis parti entre-temps | Le devis créé à moitié du geste 5, passé à **envoyé** depuis un autre navigateur | Revenir sur la même adresse `?lead=<id>` dans le premier navigateur | Écran de création neuf ; le devis envoyé n'est ni rouvert ni modifié |
| 9. Modifié par quelqu'un d'autre | **Brouillon**, ouvert par deux comptes | A tape sans enregistrer ; B change et enregistre ; A recharge | « Brouillon local ignoré : ce devis a été modifié depuis. » La version de B est affichée, rien n'est écrasé |
| 10. Repartir de zéro, annuler | **Brouillon** existant | a) Taper, attendre 2 s, recharger, « Repartir de zéro », confirmer. b) Taper, « Annuler », « Abandonner », rouvrir | a) La dernière version enregistrée. b) Aucune saisie ne revient |
| 11. Tout au clavier | **Aucun devis** : un client existant, deux produits avec prix | Sans souris : Tab jusqu'au client, Entrée, taper le nom, Entrée ; de même pour les produits ; quantités ; Ctrl+S (une seconde fois si des lignes sans produit sont annoncées) | Le repère de position se voit à chaque pas. Le devis est créé avec ces lignes |
| 12. Devis envoyé | **Envoyé** | Ouvrir en édition, changer un prix, Ctrl+S | Bandeau « Devis envoyé », statut toujours Envoyé, prix gardé au centime |
| 13. Du lead à WhatsApp | **Aucun devis** : un lead résidentiel prêt pour un devis automatique, avec téléphone | Fiche du lead : « Devis automatique », « Envoyer », « WhatsApp », puis l'envoi dans WhatsApp (ne pas envoyer) | 4 clics, aucun champ, adresse de la page inchangée |
| 14. Les autres marchés | **Commercial**, **industriel** et **agricole** : un brouillon chacun | Noter total et chiffres d'étude ; ouvrir, changer un prix, recharger avant d'enregistrer ; enregistrer | **Avant : le commercial et l'industriel ont besoin de la consommation du site, l'agricole d'une date de validité à venir ; sinon l'enregistrement est refusé.** La saisie revient. Le total suit le prix. Le PDF montre les mêmes chiffres que l'écran |

À relever pendant tout le parcours : erreurs de console, réponses 4xx/5xx non provoquées, toute valeur tapée qui change
seule, toute marge ou prix d'achat hors du générateur.

Les gestes 5 à 8 créent des devis : ERP d'essai seulement, jamais le vrai.

## Laissé aux autres lots
- Lot 11 : interrupteur des raccourcis globaux à une touche (`ShortcutsProvider`) ; encaisser au clavier (avec le lot 9).
- Pas attribué, à décider par le poste : l'en-tête dit la référence et non le nom du client ; « saisie gardée à HH:MM » n'est qu'au rail,
  replié sous 1 200 px ; une saisie locale n'a pas d'âge maximal ; les onglets et le bloc HT / TVA de la maquette ne
  sont pas ajoutés.

## « Rejeu 25 » (`DevisGeneratorPaybackMoteur.test.jsx`)
Le fichier passe (32 sur 32) sur cette branche après fusion ET sur `origin/main@778b48f9a10`, avec des paquets conformes au
`package-lock.json`. Le rouge du critique n'a pas été reproduit ici ; sa cause exacte n'est pas établie.
