# Ventes : ce que coûte l'usage, lu dans le code

Méthode : lecture du code seule (`frontend/src`). Rien n'a été exécuté, ni test ni application. Les durées et le rendu réel ne sont donc pas mesurés. « supposition » marque ce qui est déduit et non lu. Les comptes de clics supposent le cas simple (données complètes, aucun refus du serveur), un utilisateur déjà connecté, et comptent le dernier clic « envoyer » dans WhatsApp.

## 1. Les trois travaux du commercial

### Travail 1 : faire un devis résidentiel depuis un lead et l'envoyer

**Chemin A : depuis la fiche lead (le plus court)**

| # | Geste | Ce que l'écran montre | Attente serveur |
|---|---|---|---|
| 1 | Clic « Devis automatique » (`features/crm/workspace/DevisTab.jsx::DevisTab`, aussi `IdentityRail.jsx`) | Panneau sur la fiche, étapes de création (`LeadDevisPanel::doCreateAuto`) | création du devis |
| 2 | rien | Aperçu du PDF (le texte dit que la première génération prend environ 30 s) | PDF |
| 3 | Clic « Envoyer au client » | `EnvoiDevisDialog` : WhatsApp, e-mail ou lien ; réglages sous « Avancé » | non |
| 4 | Clic « WhatsApp », puis envoi dans WhatsApp | message prêt | préparation |

Coût : **4 clics, 0 champ, 1 panneau et 1 dialogue, 0 changement de page**. Condition : la fiche doit être prête (`devisAuto.pret`). La correspondance entre l'intention « auto » et le mode du panneau est une supposition.

**Chemin B : liste des devis puis générateur**

| # | Geste | Coût |
|---|---|---|
| 1 | « Nouveau devis » | 1 clic, 1 page |
| 2 | Choisir le lead (`generator/CarteLeadClient.jsx`, recherche serveur, obligatoire) | 2 clics et une saisie ; rien si `?lead=` (`DevisGenerator.jsx::applyLead`) |
| 3 | Marché, factures hiver et été, nombre de panneaux (obligatoire) ou « Auto-remplir » | 0 à 4 saisies |
| 4 | « Créer le devis » | 1 clic, attente |
| 5 | Panneau de succès : « Envoyer par WhatsApp » (`generator/PanneauSucces.jsx`) | 1 clic, retour à la liste `?envoyer=1`, attente de l'aperçu |
| 6 | « Ouvrir WhatsApp » (`devisList/EnvoiDialogs.jsx`), puis envoi | 2 clics |

Coût : **environ 7 clics, 1 à 5 saisies, 2 changements de page, 3 attentes**. Le fichier PDF ajoute 2 clics et un dialogue à réglages (`devisList/DevisPdfDialog.jsx`, puis attente). L'e-mail est caché dans le menu « ⋯ » de la ligne (3 clics).

Le générateur est un long formulaire d'une dizaine de cartes, avec jusqu'à trois boutons « Créer » (barre collante, rail, carte du bas). Le rail des totaux disparaît sous 1 200 px de large (`styles/generateur/44-edition-complete-edc.css`).

### Travail 2 : devis accepté, commande, acompte, paiement

| Étape | Gestes | Coût |
|---|---|---|
| Accepter (`DevisList.jsx::submitAccept`) | « Accepter » ; nom libre ; date déjà remplie ; option à choisir si deux options sans recommandation ; « Confirmer l'acceptation » | 2 à 3 clics, 1 dialogue. Un commentaire du code dit que le serveur peut dépasser 20 s |
| Acompte déjà payé (`features/ventes/vente/FacturerVenteDialog.jsx`) | « Facturer… » sur la ligne ; onglet Acompte et montant proposés ; interrupteur « Déjà payé » ; « Créer la facture » | **3 clics, 1 dialogue, 0 page**. C'est le meilleur geste du module |
| Paiement reçu plus tard | puce facture (ouvre la liste **sans filtre**) ; retrouver la ligne ; « Encaisser » ; « Enregistrer » (montant, date, mode préremplis : `PaiementDialog.jsx`) | 3 clics et une recherche à l'œil |
| Bon de commande (`DevisList.jsx::handleConvertBC`) | « ⋯ », « Convertir en bon de commande », confirmer ; puce BC (liste **sans filtre**) ; « Confirmer » ; « Livrer » ; « Marquer livré » | **7 clics, 2 dialogues, 1 page** |

Total sans bon de commande : 5 à 6 clics. Avec : 12 à 13. La facturation part du devis ; le bon de commande est un second circuit, avec son propre bouton « Facture » (`BonCommandeList.jsx::handleCreerFacture`) et un troisième chemin dans `FactureForm.jsx::creerDepuisBc`.

### Travail 3 : la relance du matin

Le cockpit (`VentesCockpit.jsx::VentesCockpit`) montre 3 chiffres (devis en cours, devis acceptés, factures impayées) et 3 boutons. Aucune liste « à faire aujourd'hui », aucun lien vers « Action requise ». Les chiffres ouvrent des listes non filtrées. Pour les calculer, il charge **toutes les pages** des devis et des factures (`ventesSlice.js::fetchDevis`, `fetchFactures`).

Il faut ensuite visiter deux écrans différents, tous deux appelés « relances » :

| File | Chemin par élément | Coût |
|---|---|---|
| Devis (`DevisActionBoardPage.jsx`, titre « Relances du jour ») | clic sur la référence (va à la liste des devis), « Relancer », « Ouvrir WhatsApp », envoyer, revenir au tableau | 5 clics, 2 pages |
| Devis, raccourci | icône WhatsApp ou téléphone sur la carte | 1 clic, mais simple lien : l'écran n'appelle pas le serveur, donc la relance n'est pas notée par ce geste |
| Factures (`RelancesPage.jsx`) | « Relancer » puis « Consigner » (2), puis « WhatsApp », « Ouvrir », envoyer (3) | 5 clics, 2 dialogues |

Sur les factures, « Consigner » et « WhatsApp » sont deux gestes séparés. Le code de l'écran n'enregistre rien à l'ouverture de WhatsApp (`RelancesPage.jsx::ouvrirWhatsApp`) ; ce que fait le serveur à la préparation du message n'a pas été vérifié.

Le tableau des devis a 5 paniers (sans réponse, acceptés non facturés, refusés sans motif, expirant, engagement) et une carte « Chantiers à facturer » (20 lignes au plus). La liste des devis n'a aucun filtre par date, validité ou dernier contact.

## 2. Écran par écran

| | Devis | Bons de commande | Factures | Encaissements | Relances | Avoirs |
|---|---|---|---|---|---|---|
| Colonnes (hors case) | Référence, Client, Créé le, Validité, Total TTC, Statut, Actions | Référence, Client, Devis, Total TTC, Livraison prévue, Statut, Reliquat, Facture, Actions | Référence, Client, Émission, Échéance, Total TTC, Statut, Actions | Facture, Client, Montant, Date, Mode, Statut, Par qui, Actions | Facture, Client, Échéance, Dû, Retard, Âge, Niveau, Relances, Promesse, Mode, Actions | Référence, Facture, Client, Total TTC, Motif, Statut, Actions |
| Filtres | statut | 5 onglets avec compte | 7 onglets, type | mode, du, au, client | file, niveau, client par l'adresse | 3 onglets |
| Recherche | référence, client (serveur) | référence, client | référence, client | **aucune** | **aucune** | référence, facture, client |
| Tri | **aucun** | **aucun** | **aucun** | aucun (date décroissante fixe) | colonne « Dû » seule | **aucun** |
| Vues enregistrées | oui (`window.prompt`, statut et recherche) | non | oui (`window.prompt`) | non | non | non |
| Actions en lot | « Générer les PDF » seul | non | Émettre, Relancer, E-mail, PDF, Encaissement groupé | non | consigner, consigner + WhatsApp | non |
| Saisie dans la ligne | non | non | échéance | non | non | non |
| Pagination | 25 par page, Précédent/Suivant | aucune, tout chargé | aucune, tout chargé | aucune, tout chargé | aucune | aucune, tout chargé |
| Autre vue | Kanban | non | Kanban | non | non | non |
| Raccourci | « a » sur un devis ouvert par lien | aucun | « a » quand le formulaire est ouvert | aucun | aucun | aucun |
| Vide | oui, avec bouton | oui, sans bouton | oui, avec bouton | oui | oui (2 textes) | oui, avec bouton |
| Chargement | squelette | roue seule | squelette | squelette | roue seule | roue seule |
| Erreur | message et Réessayer | message **sans Réessayer** | message et Réessayer | message et Réessayer | message et Réessayer | message sans Réessayer |
| Actions par ligne | 3 à 6 boutons, menu d'environ 25 entrées | jusqu'à 7 boutons, pas de menu | environ 5 boutons et un menu d'environ 13 entrées | jusqu'à 4 | 3 boutons et un menu de 9 | 1 à 3 |

Autre saisie : « Nouveau BC » (`BonCommandeList.jsx::BCForm`) ne demande que client, date et note.

### Sur téléphone

Sous le point de rupture mobile, les tables `.data-table` deviennent des cartes, sans en-têtes ; le libellé vient de l'attribut `data-label` (`styles/deploy/12-progression-mobile.css`).

- **Bons de commande : aucune cellule n'a `data-label`** (`BonCommandeList.jsx::BonCommandeList`). Les cartes empilent des valeurs sans nom : total, date de livraison, « Partiel », « Oui ».
- Devis et factures ont des libellés (`DevisRow`, `FactureRow`).
- Relances : l'en-tête « Dû » est un bouton, et le tableau partagé ne pose le libellé que sur un en-tête texte (`pages/reporting/Table.jsx::Table`). **Le montant dû n'a donc pas de libellé.** La colonne « Âge » est masquée (`m-hide`).
- Les boutons font au moins 44 px pour les classes `.btn`. Le menu du devis et ses nombreux boutons passent à la ligne (rendu non vu : supposition).

### Tailles de texte et couleurs de statut

Comptage par recherche des classes `text-*` et `tone=` dans les seuls fichiers de l'écran. Les composants partagés et les feuilles CSS ne sont pas comptés.

| Écran | Tailles de texte distinctes | Couleurs de pastille de statut |
|---|---|---|
| Devis (liste, ligne, chrome) | 2 (`sm`, `xs`) | 5 pour 5 statuts |
| Générateur | 2 | sans objet |
| Bons de commande | 1 (`sm`) | **2 pour 4 statuts** |
| Factures (liste, ligne) | 2 | **3 pour 5 statuts** |
| Encaissements | 2 | 3 (encaissé, rejeté, annulé) |
| Relances | 2 | pas de pastille ; 3 tons de badge |
| Avoirs | 1 | **1 pour 2 statuts** |
| Cockpit | 0 (héritées) | aucune |
| Action requise | 3 (dont `11px`) | 3 tons de panier |

Cause, lue dans `ui/StatusPill.jsx::STATUS_TONES` : les clés `en_attente`, `confirme`, `livre`, `emise`, `annulee` n'existent pas (seule `annule` existe). Elles tombent toutes en gris. Donc **En attente, Confirmé et Livré sont identiques**, et **Brouillon, Émise et Annulée** aussi.

## 3. Frictions les plus marquantes

1. Statuts gris identiques sur les bons de commande, factures et avoirs (`StatusPill::STATUS_TONES`).
2. La relance du matin est éclatée : cockpit sans liste d'actions, deux écrans « relances », des sauts de page pour agir.
3. Aucun tri sur les listes (sauf « Dû ») ; aucune recherche sur Encaissements et Relances.
4. Les puces BC et facture d'un devis ouvrent la liste entière, pas le document (`devisList/DevisRow.jsx::DevisRow`).
5. Menu « ⋯ » du devis d'environ 25 entrées, qui cache l'e-mail et la conversion en commande ; « Générer facture » désactivé avec une phrase d'explication sur chaque ligne non acceptée.
6. Deux chemins de devis très inégaux : 4 clics depuis la fiche lead, environ 7 clics et un long formulaire depuis la liste.
7. Bons de commande sur téléphone : valeurs sans libellé.
8. Encaissements, factures, BC, avoirs et cockpit chargent tout à chaque visite.

Autres constats :
- **Lien mort** : `pages/crm/ClientList.jsx` et `pages/crm/comptes/PlanComptePage.jsx` ouvrent `/ventes/devis?client=<id>`, mais `DevisList.jsx` ne lit pas `client`. L'utilisateur voit tous les devis au lieu de ceux du client.
- Les 5 cartes de chiffres en tête de la liste des devis ne filtrent rien au clic, et le bandeau d'expiration cite des références non cliquables (`devisList/DevisListChrome.jsx::DevisListChrome`).
- La référence d'une facture dans Relances et dans Avoirs n'est pas un lien.
- Enregistrer une vue passe par la boîte du navigateur `window.prompt`.
- Une facture en retard affiche « à relancer », mais la relance WhatsApp est dans le menu (`factureList/FactureRow.jsx::FactureRow`).

## 4. Non vérifié

Application non lancée : aucun rendu vu, aucun temps mesuré, aucun test. La fin de `DevisRow.jsx` (panneaux sous la ligne) n'a pas été lue. `FactureForm`, `PaiementsPage` et `RelancesPage` ont été lus par extraits. Les droits par rôle changent les boutons visibles ; les comptes supposent un responsable ou directeur.
