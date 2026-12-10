# Questionnaire client : décisions du 08/12/2026 (campagne L5)

Reda, 08/12/2026, en réponse au lot de quatre questions du tour 0 (dossier `docs/audits/l5-questionnaire/`) :

- **Direction visuelle : « Cinéma »** — la nuit du site public et du tunnel de devis (fond sombre, cartes
  sombres, accents or), pas la « salle blanche » claire. Référence : `docs/audits/l5-questionnaire/maquette.html`,
  direction B.
- **Facture : le montant d'abord**, avec « cette facture couvre 1 mois / 2 mois » ; la photo de la facture est
  proposée en second, juste en dessous.
- **Surface et âge du toit : retirés du parcours du particulier** (aucun calcul ne les lit, le toit est dessiné au
  calepinage). Type de toit, propriétaire ou locataire et position restent.
- **Question batterie ajoutée** : « voulez-vous de l'électricité pendant les coupures et le soir ? » (avec
  batterie / sans / conseillez-moi), écrite sur la fiche du lead.

Principes de la refonte, proposés par Claude et non contredits : une question par écran, grandes cartes à
pictogramme, « je ne sais pas » sur toute question technique, une phrase qui dit à quoi sert la question, aucun
chiffre promis sur la page, le commercial choisit toujours les sections.

Choix pris par Claude pendant la construction (08/12) — la règle assouplie (ICE facultatif, équipes pour l'usine
seulement) est CONFIRMÉE par Reda le 08/12 au soir ; les autres restent à confirmer :

- **Parcours des entreprises : 13 écrans au lieu de 33.** Les questions que le calcul ne lit pas (ICE, groupe
  électrogène, panneaux déjà posés…) sont regroupées dans un dernier écran facultatif.
- **Agricole :** une pompe diesel ou au butane gardée ne se voit plus demander tension ni phases ; la photo du
  compteur n'est demandée que pour une pompe électrique.
- **Serveur :** la page envoie écran par écran, donc une seule note et une seule notification par section
  (à la première réponse) ; limite portée à 60 envois par minute, côté serveur et côté relais du site.
- La page ne montre plus les coordonnées GPS au client : « Position partagée ✓ ».

Reda, 08/12/2026 au soir, après avoir essayé le parcours du particulier : « plus c'est court, plus le client est
content, tant qu'on recueille ce qu'il faut » — Claude doit relire et recouper lui-même, pas seulement exécuter.

- **La facture donne la quantité ; les équipements ne servent qu'à savoir à quelle heure.** Plus aucune précision
  d'équipement (pièces climatisées, puissance de la pompe de piscine, km par semaine, créneau du chauffe-eau) ; les
  cases restent (une touche), plus « voiture déjà là ou prévue ».
- **« Propriétaire ou locataire » retiré partout.**
- **Agricole : une seule question de débit** (celle de la pompe, avec ses heures) ; le débit du forage est une
  ligne facultative de l'écran des profondeurs.
- Longueurs après recoupe : particulier 6 écrans (15 avant), agricole 10 au plus (21 avant), entreprises 9 à 11
  (13 avant). Deux questions courtes par écran plutôt qu'un écran de plus.
- La règle « section à compléter » du serveur suit toujours la page : une colonne que la page ne demande plus ne
  peut pas rendre une section manquante (toiture du particulier = type de toit seulement).
- Manque connu, non corrigé : le devis automatique agricole exige la phase du site, que le parcours agricole ne
  demande pas.

Reda, 09/12/2026 : « why you ask if company pays VAT ? we are in morocco » et « price of one butane bottle is
fixed at 50 dh in all morocco » (PR 1649, fusionnée ; site en ligne, ERP à déployer par Reda — refusé « pas
maintenant » le 10/12).

- **La TVA n'est plus demandée à une entreprise.** Dès qu'une section entreprise est répondue et que la fiche n'a
  rien, le serveur pose « TVA récupérable : oui » (étude hors taxes). Une valeur déjà saisie n'est jamais écrasée.
- **Le prix de la bouteille de butane n'est plus demandé.** Le client au butane ne donne que ses bouteilles par
  jour ; le serveur pose le prix du repère société (`reperes_energie_agricole.butane_12kg_detail`), sinon 50 DH.
  Prix du litre et dépense par mois ne restent demandés qu'au gasoil.
- Tant que l'ERP n'est pas déployé, ces deux valeurs ne sont pas posées : un client au butane qui répond entre-temps
  n'a pas ses économies calculées.
