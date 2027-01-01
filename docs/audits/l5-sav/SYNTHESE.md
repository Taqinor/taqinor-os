# L5 SAV : synthèse de la recherche (tours 1 et 2)

Écrite le 01/01/2027 à partir de `recherche/R1` à `R16`, `inventaire/I1`, `I2`, `I3`, `V1` et `tri.md`.

## 1. Ce qu'on sait et ce qu'on ne sait pas

**Aucune page web n'a pu être ouverte. Tout ce qui vient d'internet est un « (résumé) » de moteur de recherche.**
Un résumé ne fonde rien tout seul : une exigence qui n'a que cela est « proposée, à relire page ouverte », jamais acquise.

- Ce qui est solide : les défauts relus dans NOTRE code (V1 : 19 constats confirmés, 2 partiels, 1 faux, plus E1).
- Ce qui est bien recoupé entre résumés : le silence après la demande, le flou « matériel couvert, main-d'œuvre payante », la saisie perdue sur téléphone, le dossier en attente oublié, le contraste.
- Ce qui est mince : témoignages de clients du Maghreb ou en arabe : **zéro** après deux tours ; professionnels marocains : **rien**.
- Rien trouvé non plus sur : le prêt d'appareil, l'attente d'un dépannage à domicile de plusieurs jours, la saisie pendant un appel, la garantie suivie côté installateur (aucune voix).
- Les comptages d'I3 viennent de la lecture du code. Ils n'ont pas été rejoués à l'écran. La production n'a pas été lue.

| Tour | Lanes | Recherches | Sources | Points | Thèmes nouveaux | Pages lues |
|---|---|---|---|---|---|---|
| 1 (R1 à R9) | 9 | 198 | 408 | 704 | base de départ | 0 |
| 2 (R10 à R16) | 7 | 141 | 210 | 281 | 56 | 0 |
| Total | 16 | 339 | 618 (non dédoublonnées entre lanes) | 985 | | **0** (16 essais, 16 échecs) |

**Règle d'arrêt : NON atteinte.** Elle demande deux tours de suite à 5 % de thèmes nouveaux au plus, sur les trois axes. Calcul du tour 2, thèmes nouveaux sur points :
fonctions (R10 à R14, dont quelques thèmes de facilité) 37 sur 191, 19 % ; facilité (R15) 9 sur 37, 24 % ; beauté (R16) 10 sur 53, 19 %.

Zones d'un tour 3, dans l'ordre : (1) **ouvrir les pages** de la section 8 ; (2) demander les conditions de garantie aux distributeurs marocains ; (3) voix de clients et d'installateurs du Maghreb ; (4) écrans de téléphone de technicien, nommés ; (5) attente à domicile de plusieurs jours ; (6) saisie pendant un appel.

## 2. Notre usage aujourd'hui (compté dans le code, pas à l'écran)

| Geste | Compte (I3) | Défauts qui le touchent |
|---|---|---|
| G1. Ouvrir un ticket pendant l'appel | 3 champs, 4 clics, 1 fenêtre. La fenêtre se ferme, le ticket ne s'ouvre pas. Priorité et technicien : 6 clics de plus, au moins 9 lectures | V1 a : le chantier ne peut plus être rattaché, alors que la fenêtre promet « plus tard ». Recherche client par nom ou ICE seulement (`ComboboxClient`, `clients_views.py::search`), pas par téléphone. V1 2 : rien ne part au client. V1 9 : affectation automatique par une seule porte |
| G2. Trier le matin | 3 champs, 9 à 10 clics, au moins 3 écritures et 10 lectures | « Mettre à jour » tout en bas (`FormActions sticky={false}`). V1 b : date de tournée absente de la fiche. V1 1 : liens de notification morts |
| G3. Clôturer | 6 champs à remplir et 5 préremplis, 18 clics, 1 fenêtre, au moins 5 écritures | V1 c : la case « Envoyer l'enquête » n'envoie rien. ACSV53 : le devis de réparation oublie pièces et main-d'œuvre. I3 : champs modifiés non enregistrés quand l'assistant s'ouvre (non contre-vérifié) |

Manque, et c'est le geste du poste : lecture de la production (tickets par mois, part sans chantier, part en retard, réglage des messages client) et chronométrage sur l'ERP d'essai.

## 3. Par axe

### 3.1 FONCTIONS

| Produit (preuve) | Garder | Éviter |
|---|---|---|
| ServiceM8 (R14 p. 12-14) | Un travail en attente va dans une file avec une date ; à la date, il revient tout seul dans « action requise » | Multiplier les files |
| Enphase (R3 P35-P37) | Un tableau des retours fabricant : créer, envoyer, filtrer, suivre ; réclamation depuis le téléphone | Le lier à une seule marque |
| Odoo (R1 p. 10, 13, 16) | Créer l'intervention depuis le ticket ; une case « sous garantie » qui met les lignes à zéro | Les politiques de délai à plusieurs critères (R1 p. 8, 9) |
| Intercom (R2 p. 89) | Quatre états que le client comprend : soumis, en cours, attente client, résolu | Montrer nos statuts internes |

**Ce que nous faisons.** Bon socle : SLA avec pause « attente client », contrats, RMA, QR, suivi public, base de connaissances, actions groupées.
Trous vérifiés : aucun accusé à la création (`notifications_client.py`), chantier non rattachable (`TicketsPage.jsx`), alarme jamais « résolue » (`AlarmeOnduleurSerializer`), RMA sans pièces ni échéance (`models.py::WarrantyClaim`), devis de réparation incomplet (`creer_devis`).
**L'écart.** Nous avons les modèles ; il manque le lien entre eux et la parole donnée au client. La pause n'existe que pour « attente client », sans motif pièce ou fabricant.
**La proposition.** D'abord réparer ce qui ment ou casse (7 exigences de classe CI). Ensuite l'attente avec motif et date, la couverture en trois lignes, le dossier RMA.

### 3.2 FACILITÉ

| Produit (preuve) | Garder | Éviter |
|---|---|---|
| ServiceTitan (R1 p. 59, 62) | Le type préremplit ; la clôture bloquée dit ce qui manque | Les fiches longues : elles sont remplies après coup (R5 p. 26, un auteur) |
| Front (R2 p. 80) et Zendesk (R2 p. 8) | « À risque » puis « dépassé » ; temps restant dans la liste | La densité de Zendesk (R9 p. 42) |
| Jobber (R1 p. 42, 43 ; R5 p. 1-4) | Photos et notes gardées sur l'appareil | La saisie perdue sans le dire, son grief le plus net |
| Baymard (R15 P12) | Filtres actifs visibles, gardés au retour | |

**Ce que nous faisons.** Fenêtre de création courte, clavier (J, K, Entrée, Échap), panneau latéral, puces de délai (`TicketSlaEcheanceChip`).
**L'écart.** La fenêtre est courte parce qu'elle laisse le reste à faire. La décision du matin est au fond d'une fiche longue. La clôture est éclatée entre plusieurs boutons. La file d'envoi hors ligne existe côté chantiers (`features/installations/offline/fieldOutbox`) ; aucun écran SAV ne s'en sert.
**La proposition.** Trois gestes à raccourcir : G1 à 8 clics au plus ticket complet et ouvert ; G2 à 5 ; G3 à 10. **Ces cibles sont les nôtres, aucune source ne les donne.**

### 3.3 BEAUTÉ

Mots d'ambiance : **calme, net, franc, rassurant, rapide**.

| Écran de référence | Ce qu'on regarde | Garder / éviter |
|---|---|---|
| Linear, Triage : https://linear.app/docs/triage et https://linear.app/blog/behind-the-latest-design-refresh | Habillage atténué, la zone de travail domine | Garder la hiérarchie. Éviter le « trop doux » |
| Attio, fiche : https://attio.com/changelog/2026/record-page-redesign | Détails à gauche, cinq attributs, événements automatiques repliés | Garder |
| Front, boîte : https://front.com/blog/front-inbox-redesign | **Contre-exemple** : contraste critiqué par les utilisateurs (https://community.front.com/workflows-discussion-47/new-ui-inbox-is-two-steps-back-2906) | Éviter les zones sans séparation |
| Stripe, badge : https://edge-docs.stripe.com/stripe-apps/components/badge | Quatre tons d'état seulement | Garder |
| Uber Eats, suivi : https://www.uber.com/en-UG/newsroom/eatsredesign et Baymard : https://baymard.com/ecommerce-design-examples/63-order-tracking-page | Étapes nommées, la suite annoncée | Garder les étapes. Éviter la carte en direct |
| Domino's : https://www.npr.org/transcripts/nx-s1-5896338 | Barre d'étapes simple | Garder |

**Hiérarchie (règle interne, pas une source).** Trois tailles de texte au plus : titre de la fiche, texte, détail. Aujourd'hui `TicketsPage.jsx` en emploie quatre (`text-2xl`, `text-lg`, `text-sm`, `text-xs`).

**Couleur d'état.** Jetons de la maison (`docs/ui-redesign/tokens.md`), jamais la couleur seule :
nouveau = neutre, planifié = info, en cours = info plein, en attente = warning, résolu = success, clôturé = neutre. **Rouge (`destructive`) = en retard, rien d'autre.** L'or (`primary`) reste à l'action principale.
Aujourd'hui : « résolu » et « clôturé » sont deux verts proches (`TICKET_STATUS_COLORS`), et la priorité « urgente » est rouge comme le retard (`PRIORITE_TONES`).

**L'écart.** Toutes les sections de la fiche sont ouvertes d'office (I2). La page publique est un texte nu sur 480 px, sans marque ni contact, avec un « Chargement… » et pas de réessai (`TicketSuiviPage.jsx`).
**Contre-argument à garder.** Environ 8 utilisateurs de Front disent que plus doux veut dire moins lisible (R9) : calme, mais contrasté.

## 4. Voix des utilisateurs

Auteurs distincts comptés par les lanes, sur des résumés. Le classement entre parenthèses suit la règle : moins de 3 auteurs = anecdote.

| Thème | Auteurs, langues, sources, période | Ce qui est demandé, réécrit en problème | Contre-argument |
|---|---|---|---|
| Silence après la demande | environ 15 FR en 8 fils (R6), 8 EN (R3 P75-P81) ; avis, forums, plaintes publiques ; 2022-2025 en partie | Le client ne sait pas si on l'a entendu ni ce qui vient ensuite | On n'entend que les mécontents ; des clients contents d'un délai tenu (R6 p. 81, 83, 84) |
| Garantie floue | environ 6 FR (R6), 5 dans R12 ; forums et avis ; 2013-2026 | Personne ne dit d'avance ce qui est couvert : matériel, main-d'œuvre, déplacement | SMA et Fronius versent un forfait (R12 p. 19, 20) |
| Saisie ou photos perdues sur téléphone | 16 EN ou plus (R5), 5 FR sur un seul produit (R6) ; magasins d'applis | Le technicien ne sait pas si son travail est parti | ServiceM8 est bien noté ; Kizeo jugé fiable hors réseau (R6 p. 39) |
| Trop d'étapes | 15 EN (R5), dont 10 avis incités | Saisir coûte plus que le travail lui-même | Les défauts d'une application lourde ne sont pas forcément les nôtres |
| Pièce en attente, relance oubliée | 10 EN (R5) ; communauté Jobber surtout | Le dossier en attente sort de la vue et personne n'y revient | Un seul produit domine l'échantillon |
| Contrat sans décompte ni échéance | 8 EN (R5), 4 à 5 FR (R6, 2013-2020) | On découvre trop tard qu'un contrat finit ou qu'une visite manque | **Déjà fait chez nous** : colonne « 1/2 visites » et échéance (`ContratsMaintenance.jsx`) |
| WhatsApp reste à côté de l'outil | 4 EN, un seul fil (R14 p. 19-22) | L'équipe ne veut pas d'une messagerie de plus | Rien de marocain ; 75 % de la population utilise WhatsApp (R10 p. 13), chiffre qui n'est pas celui des entreprises |
| Fabricant lent ou sans stock | 4 (R12 p. 52, 53, 57, 58) | On promet au client un délai qu'on ne maîtrise pas | SMA et Fronius envoient l'appareil d'avance |

Anecdotes (moins de 3 auteurs, elles ne fondent rien) : « encore un rendez-vous à prévoir » en rouge (R5 p. 57) ; recherche par numéro de série (R6 p. 15) ; notifications de tout le monde ignorées (R14 p. 24) ; âge dans l'étape (R14 p. 17) ; assureur qui exige une trace (R13 p. 16).
Aussi : Google Agenda suffit à plusieurs petites équipes (R5 p. 76, 78, 80, 81). Un outil plus riche n'est donc pas meilleur d'office.

## 5. Exigences retenues (39)

**Niveaux.** « code » : vérifié par V1, ou relu pour cette synthèse. « code I3 » : vu par la lane I3, non contre-vérifié. « convergent » : au moins 3 sources de 2 lanes. « isolé » : moins que cela, ou une seule lane.
**Classes.** CI : la CI suffit. ÉCRAN : construit mais pas fusionné avant preuve à l'écran par le poste. DÉCISION : attend le fondateur. MIGRATION : champ nouveau.
**Décision.** « Gardée » = le besoin est prouvé par notre code ou par des résumés convergents ; la FORME tirée d'un résumé reste à relire page ouverte (section 8). « Proposée » = seule preuve, un résumé : à relire avant de construire.

### Fonctions

| Id | Écran | Problème résolu | Preuve | Niveau | Référence | Exigence observable | Fait quand | Classe | Décision |
|---|---|---|---|---|---|---|---|---|---|
| XS-F1 | `/sav`, création | Le client ne sait pas si sa demande est arrivée | V1 2 ; R6 p. 64, 65, 88 ; R1 p. 83, 84 | code + convergent | Synchroteam | À la création, un message « demande reçue » avec le numéro est préparé ; à la réouverture, un autre texte | Test : 1 message à la création, 0 doublon, texte de réouverture distinct, rien si le client s'est opposé | DÉCISION, ÉCRAN | Gardée (D1) |
| XS-F2 | `/suivi/:token` | Le client rappelle faute de savoir où on en est | `TicketSuiviPage.jsx` ; R6 p. 85 ; R11 P5, P21, P22 ; R9 p. 71-73 ; R2 p. 89 | code + convergent | Uber Eats, Intercom | La page montre les étapes nommées, la dernière mise à jour, la prochaine date si elle existe, la raison d'une attente, un moyen de nous joindre | Test de page sur 5 statuts et 1 attente ; test d'API : aucun prix ni note interne dans la réponse | DÉCISION, ÉCRAN | Gardée (D2) |
| XS-F3 | Fiche, file | Un ticket en attente de pièce ou du fabricant disparaît de la vue | R14 p. 12-15 ; R5 p. 50, 51, 54 ; R2 p. 37, 38, 62, 87 | convergent pour le besoin (dossier en attente oublié) ; isolé pour la date de retour (ServiceM8) et pour la pause du délai (une lane, 3 produits) | ServiceM8, files | Mettre en attente demande un motif (client, pièce, fabricant, retour à prévoir) et propose une date ; à cette date le ticket revient dans « Action requise » | Test : à J le ticket est dans la file, à J-1 non ; le délai SLA ne change que pour les motifs décidés | MIGRATION, DÉCISION | Gardée (D5) |
| XS-F4 | Fiche, création | La fenêtre promet de rattacher le chantier plus tard, c'est impossible | V1 a ; `TicketQuickCreateModal.jsx` | code | aucune, c'est un défaut | Chantier et équipement du client se choisissent dans la fiche | Test : ticket sans chantier, chantier choisi, PATCH envoyé, « Planifier » accepté | ÉCRAN | Gardée |
| XS-F5 | Fiche | La date de tournée ne se pose pas depuis la fiche | V1 b (partiel) | code | aucune | Champ « Date de tournée » dans la fiche, même valeur dans le calendrier | Test : date posée, `replanifierTicket` appelé une fois, ticket hors du panier « À planifier » | ÉCRAN | Gardée |
| XS-F6 | Clôture | La case « Envoyer l'enquête » n'envoie rien | V1 c | code | aucune | La case dit ce qu'elle fait ; le lien est visible et se copie | `TicketClotureWizard.test.jsx` : lien affiché et copiable, aucun texte n'annonce un envoi | CI | Gardée |
| XS-F7 | Notifications, « Ma file » | Le lien reçu n'ouvre pas le ticket | V1 1 ; `selectors.py` (file commune : lien `/sav`, « en retard » dès le lendemain de l'ouverture) | code | aucune | Toute notification et toute ligne de « Ma file » ouvre LE ticket ; « en retard » y suit le SLA | Test : aucun `/sav/tickets/` émis ; un ticket d'hier dans les délais n'est pas « en retard » | CI | Gardée |
| XS-F8 | `/sav/alarmes` | Une alarme réglée reste ouverte pour toujours | V1 6 | code | aucune | Une alarme se marque « résolue » | Test d'API : acquittée puis résolue ; 403 sans le droit ; test de page du bouton | ÉCRAN | Gardée (D9) |
| XS-F9 | Fiche, `/equipements` | Client et bureau découvrent à la facture que la main-d'œuvre est à payer | R6 p. 60-62, 72, 77 ; R12 p. 54-56 ; R3 P42 | convergent | Enphase (matériel et main-d'œuvre séparés) | Trois lignes : matériel, main-d'œuvre, déplacement ; chacune « couvert », « payant » ou « à confirmer », avec sa date de fin et sa source, jugées à la date d'ouverture (ASAV95) | Test : pose sans décision écrite = « à confirmer », jamais « payant » d'office (ASAV91) ; remplacement = ASAV90 | DÉCISION, MIGRATION | Gardée, **différenciateur** (D3) |
| XS-F10 | `/sav/warranty-claims`, fiche | La demande est refusée faute de pièces, d'accord préalable ou hors délai | R3 P23 ; R4 p. 78, 80, 81 ; R12 p. 1, 12, 15, 17, 29, 33, 35 | convergent pour l'accord avant action ; isolé (une lane, plusieurs marques) pour pièces et échéances | Enphase, tableau RMA | Le dossier liste les pièces attendues (série, facture, photos), dit « accord du fabricant avant de remplacer », porte une échéance de déclaration et une de retour, modifiables par marque | Test : dossier sans série = « incomplet » ; échéance dépassée = dans « Action requise » ; aucun délai par défaut écrit en dur | MIGRATION, DÉCISION | Gardée (D4) |
| XS-F11 | `/sav/warranty-claims` | Un RMA rouvert garde sa date de fin ; le technicien reçoit le coût récupéré | V1 14 et E1 | code | aucune | Retour à un statut ouvert = date effacée ; coût absent pour un rôle sans droit | `tests_asav37_dates_rma`, `tests_montants_reserves` | CI | Gardée |
| XS-F12 | Fiche, « Devis de réparation » | Le devis oublie les pièces posées en intervention et la main-d'œuvre | ACSV53 | code | aucune | Le brouillon reprend les deux ; une ligne sans prix reste visible « à chiffrer » | `tests_xsav3` : total = pièces du ticket + pièces d'intervention + temps | DÉCISION, ÉCRAN (chiffre client) | Gardée (D10) |
| XS-F13 | Rapport d'intervention PDF | La mention de garantie change selon le jour où on imprime | ASAV4, D-ASAV-6 | code | aucune | La mention est jugée à la date d'ouverture du ticket | `tests_xsav13` : même texte à deux dates d'impression | ÉCRAN | Gardée |
| XS-F14 | Notifications | Un appareil prêté et jamais rendu n'est signalé à personne | V1 4 | code | aucune (rien trouvé sur le prêt) | Un prêt dépassé notifie une fois | `tests_xsav27` : 1 notification, 0 au second passage | CI | Gardée |
| XS-F15 | `/equipements`, fiche ticket | On revient sur un appareil sans savoir ce qui a déjà été fait | R5 p. 64-66 ; R4 p. 2, 47, 50 ; R6 p. 46, 47 ; `EquipementsPage.jsx` (seulement le compte des tickets ouverts) | code + convergent | MaintainX, onglet Historique | La fiche équipement liste tickets, pièces remplacées et RMA, du plus récent au plus ancien ; la fiche ticket y mène en un clic | Test : 2 tickets, 1 remplacement, 1 RMA = 4 lignes ordonnées, société respectée | ÉCRAN | Gardée |
| XS-F16 | Création, fusion | Deux tickets pour la même panne ; refus de fusion illisible | I3 G1 ; ACSV57 ; R3 P4, P71 ; R2 p. 44 | code (fusion) ; code I3 + isolé (doublon) | VCOM (un ticket par période) | Client ou équipement choisi = ses tickets ouverts s'affichent, avec lien ; le refus de fusion cite la référence de la facture ; fusionner n'écrit rien au client | Test de page : 1 ticket ouvert = 1 ligne ; `tests_xsav12` : référence et non id interne, 0 message client | ÉCRAN (le refus : CI) | Gardée |
| XS-F17 | Toutes les entrées | L'affectation automatique ne marche que pour le ticket saisi à la main | V1 9 | code | aucune | Même réglage pour QR, e-mail, WhatsApp, autres modules | `tests_xsav9` : un cas par porte | CI | Gardée |
| XS-F18 | `/e/:token` | La page ne dit pas de quel appareil il s'agit ; un lien mort se voit après l'envoi ; le ticket est noté « manuel » | V1 7 ; `EquipementSignalerPage.jsx` (aucune lecture avant l'envoi) ; R4 p. 10, 11 | code + isolé | MaintainX, demande rattachée d'office | À l'ouverture : type d'appareil, sans nom ni adresse ; lien invalide dit tout de suite ; canal « portail » | Test d'API : lecture publique sans donnée personnelle ni série complète ; test de page : lien mort = message, pas de formulaire | ÉCRAN (le canal : CI) | Gardée |
| XS-F19 | Fiche d'entretien | La visite ne laisse pas de trace comparable d'une année à l'autre | R13 p. 11, 13, 27, 28 ; R15 P19 | isolé | Arrivy, liste de contrôle | Chaque point : OK, anomalie ou sans objet ; une anomalie demande photo ou mesure ; en pompage, le débit est relevé. Réutiliser `WorksheetMaintenanceModele` | Test : anomalie sans photo ni mesure refusée avec le nom du point | DÉCISION, ÉCRAN | Proposée, à relire (D6) |
| XS-F20 | `/equipements` | Le technicien sur place ne peut pas saisir un compteur ou un arrêt | V1 13 | code | aucune | Selon D7, il saisit relevé et immobilisation | Test de droits : technicien 201, sans rôle 403 | DÉCISION | Gardée (D7) |
| XS-F21 | Contrats, RMA | Les pages s'ouvrent sans le menu : droit flou | V1 d | code | aucune | Le droit de lecture est le même au menu, à la route et au serveur | Test par rôle, trois niveaux égaux | DÉCISION | Gardée (D8) |

### Facilité

| Id | Écran | Problème résolu | Preuve | Niveau | Référence | Exigence observable | Fait quand | Classe | Décision |
|---|---|---|---|---|---|---|---|---|---|
| XS-S1 | Création | Il faut rouvrir le ticket pour le finir | I3 G1 ; `TicketQuickCreateModal.jsx` ; R1 p. 59 ; R15 P3 | code + isolé (valeurs supposées) | ServiceTitan, types | Priorité, chantier, équipement et technicien facultatifs dans la même fenêtre ; une valeur supposée porte « supposé » ; le ticket créé s'ouvre | 8 clics au plus (4 + 6 aujourd'hui) pour un ticket complet, 0 réouverture ; 2 champs obligatoires comme aujourd'hui | ÉCRAN | Gardée |
| XS-S2 | Création | Le client appelle : on a son numéro, pas son nom exact | `ComboboxClient.jsx` et `clients_views.py::search` (nom, ICE) | code | aucune | Taper le téléphone trouve le client ; client absent = création sans quitter la fenêtre | Test serveur : 06…, +212… et espaces donnent le même client, portée du rôle respectée ; test de page | ÉCRAN ; recherche = tâche chez CRM | Gardée |
| XS-S3 | `/sav` | Trouver les retards demande de filtrer et trier à la main | I3 G2 ; R1 p. 10 ; R2 p. 8, 80 ; R14 p. 12, 15 | code I3 + convergent | Front (à risque, dépassé) | Vues « En retard », « À risque », « Aujourd'hui », « En attente », avec nombre, en 1 clic | Test : chaque nombre = le compte serveur, `sla_breach` seule source du retard | ÉCRAN | Gardée |
| XS-S4 | Fiche | La décision du matin est au fond de la fiche | I3 G2 ; `sticky={false}` | code | Zendesk, Attio (panneau de détails) | En tête, toujours visibles : statut, priorité, technicien, date, enregistrer | 5 clics au plus pour ouvrir, affecter, dater, enregistrer (9 à 10 aujourd'hui) ; visible à 375 px | ÉCRAN | Gardée |
| XS-S5 | Clôture | Clôturer demande 18 clics dans plusieurs boutons | I3 G3 ; R1 p. 62, 87 ; R5 p. 19, 20, 26 | code I3 + isolé | ServiceTitan, clôture | Un seul écran : photo, pièce, cause et remède (les plus fréquents d'abord), compte rendu, message client ; il nomme ce qui manque | 10 clics au plus ; test : chaque manque cité par son nom, aucune saisie perdue | ÉCRAN | Gardée |
| XS-S6 | Fiche vers clôture | Des champs modifiés ne sont pas enregistrés quand l'assistant s'ouvre | I3 G3 | code I3 | aucune | Passer à « Résolu » garde les autres champs modifiés | Test rouge d'abord : priorité changée puis clôture = priorité enregistrée | CI | Gardée si le test est rouge |
| XS-S7 | Fiche, clôture | Le technicien ne sait pas si photos et notes sont parties | R5 p. 1, 4, 7 ; R6 p. 19, 43 ; R1 p. 42, 43 ; R15 P15-P17 | convergent | Jobber, hors ligne | Chaque envoi dit « envoyé », « en attente » ou « échec, réessayer » ; le texte survit à un rechargement. Réutiliser la file des chantiers | Test : réseau coupé = brouillon gardé, retour = 1 seul envoi | DÉCISION, ÉCRAN | Gardée (D11) |
| XS-S8 | `/sav` | On oublie un filtre actif et on croit la liste vide | R15 P12, P13 | isolé | Baymard, filtres | Filtres actifs en puces avec « tout effacer », gardés au retour de la fiche | Test : ouvrir puis fermer la fiche = mêmes filtres | ÉCRAN | Proposée, à relire |
| XS-S9 | Tous | Un doigt rate un petit bouton | R8 p. 27, 29, 59, 60 | isolé (une lane ; norme W3C) | W3C 2.5.8, Android 48 dp | 24 px au moins partout ; 44 px pour les actions de clôture et pages publiques | Mesure automatique à 375 px : 0 cible sous le seuil | ÉCRAN | Proposée, à relire |
| XS-S10 | `/sav/cockpit` | Les chiffres mènent à une page refusée au rôle normal | `SavCockpitPage.jsx`, `module.config.jsx` | code | aucune | Un chiffre mène à une page que ce rôle peut lire, ou n'est pas un lien | Test par rôle : aucun lien vers une route interdite | CI | Gardée |
| XS-S11 | `/sav`, lot | En lot on ne peut ni dater, ni choisir un technicien absent de la page | I3 G2 | code I3 | aucune | Le lot propose tous les techniciens actifs et une date | Test : 5 tickets datés et affectés, 1 confirmation | ÉCRAN | Gardée |

### Beauté

| Id | Écran | Problème résolu | Preuve | Niveau | Référence | Exigence observable | Fait quand | Classe | Décision |
|---|---|---|---|---|---|---|---|---|---|
| XS-B1 | `/sav` | L'habillage pèse autant que le ticket | `TicketsPage.jsx` (4 tailles) ; R9 p. 6, 7, 32 ; R16 p. 9, 46, 47 | code + convergent (moins chargé) ; isolé (chiffres) | Linear | 3 tailles de texte au plus ; filtres et bandeaux atténués ; chiffres de même largeur, à droite | Comptage des tailles calculées = 3 au plus ; capture à côté de la maquette | ÉCRAN | Gardée |
| XS-B2 | `/sav`, pages publiques | Zones fondues, texte pâle | R9 p. 18, 19, 78 ; R8 p. 54, 57 | convergent | Front, en contre-exemple | Texte 4,5:1, bordure et icône 3:1, focus visible, liste et fiche nettement séparées, en clair et en sombre | Mesure automatique : 0 écart dans les deux thèmes | ÉCRAN | Gardée |
| XS-B3 | `/sav` | Le rouge dit trois choses ; deux verts se confondent | `PRIORITE_TONES`, `TICKET_STATUS_COLORS` ; R16 p. 20, 24-27 ; R9 p. 64 | code + isolé (3 sources, une lane) | Stripe badge, Carbon | État = mot + icône + couleur ; rouge réservé au retard ; clôturé en neutre ; la priorité se lit par un signe, pas par du rouge | Test : aucun ton `danger` hors retard et erreur ; lisible en niveaux de gris | ÉCRAN | Gardée |
| XS-B4 | Fiche | Tout est ouvert, rien ne ressort | I2 (sections dépliées) ; R9 p. 28, 32, 40, 60-62 | code + isolé (plusieurs produits, une lane) | Attio, fiche | À côté du fil : client, équipement, garantie, 5 attributs ; sections secondaires repliées ; événements automatiques du fil repliés | À 1440 × 900, contexte et décision visibles sans défiler | ÉCRAN | Gardée |
| XS-B5 | `/suivi`, `/e` | La page client ressemble à une page en panne | `TicketSuiviPage.jsx` ; R9 p. 71, 73, 75 ; R16 p. 42 | code + convergent | Uber Eats, Domino's | Marque de la maison, étapes illustrées, une seule colonne, lisible sans zoom à 375 px | Captures à 375 et 1280 px ; aucune dépendance à un compte | ÉCRAN | Gardée |
| XS-B6 | Tous | Une page vide ou en erreur ne dit pas quoi faire | `TicketSuiviPage.jsx` (pas de réessai) ; R8 p. 52, 53 ; R16 p. 30, 31, 33 | code + convergent | Atlassian, Carbon | Vide, chargement, erreur : une phrase et une action ; « Réessayer » sur les pages publiques ; panne réseau distincte du lien invalide | Test : réseau coupé = réessai, 404 = « lien invalide » | ÉCRAN | Gardée |
| XS-B7 | Rapport d'intervention PDF | Cases vides et codes techniques sur le papier du client | R5 p. 70-72 (3 auteurs, un fil Odoo) | isolé | aucune | Aucun champ vide ni code interne imprimé | Regarder d'abord NOTRE PDF ; test sur un ticket presque vide | ÉCRAN | Proposée, à relire et à constater chez nous |

### Rejetées ou déjà faites, et pourquoi

| Idée | Raison |
|---|---|
| Décompte des visites et échéance du contrat | Déjà à l'écran (`ContratsMaintenance.jsx`, `droits_restants`) ; rien à construire |
| Planification optimisée, tableau de répartition, affectation par charge ou compétence | Grand compte ; quelques techniciens se répartissent à la voix |
| SLA à plusieurs critères, écran riche d'escalade | Grand compte ; parquer `EscaladeSlaNiveau` (D12) |
| Ticket créé et fermé tout seul par une alarme | Fatigue d'alerte (R3 P72, P73) ; une alarme Solarman disparaît au bout de 24 h hors ligne (R3 P60) |
| Messagerie interne | L'équipe garde WhatsApp (R14 p. 19-22) ; un lien qui ouvre le ticket suffit (XS-F7) |
| Client qui choisit son créneau, position en direct | Aucun besoin montré ; enquêtes d'éditeurs américains (R11 P17-P20) |
| Hors ligne complet maintenant | Lourd ; brouillon et état d'envoi d'abord (D11) |
| Relances d'avis Google, IA de triage de plus, palette de commandes, mode sombre comme chantier | Aucun problème de nos trois gestes derrière |
| Raccourcis clavier de plus | J, K, Entrée, Échap existent ; les gens passent peu au clavier (R15 P28) |
| Facturation récurrente des contrats | Décision ASAV92 : non |
| Disponibilité de grande flotte | Parc de petites installations |
| « 98 % des messages lus » | Non sourcé (R11 P29) : ne jamais l'écrire |

## 6. Écrans à redessiner (liste fermée, dans l'ordre)

1. **`/sav` : file et fiche.** XS-S1 à S4, S8, S11, XS-F3 à F5, F9, F16, XS-B1 à B4. Les trois gestes y passent, c'est là que les clics se perdent.
2. **Clôture sur téléphone.** XS-S5 à S7, S9, XS-F6. Le geste le plus long (18 clics), fait debout, parfois sans réseau.
3. **Page publique `/suivi/:token`** (et `/e/:token` en petit). XS-F1, F2, F18, XS-B5, B6. Le grief le plus répété est le silence ; c'est la seule page que le client voit.
4. **Fiche équipement, garantie et dossier RMA.** XS-F9, F10, F11, F15. C'est là que se joue « qui paie » et que nous pouvons être différents.

**Ne pas redessiner** : base de connaissances, problèmes, rapport SLA, paramètres, calendrier (sauf la date), cockpit (les liens seulement), alarmes (un bouton), contrats (déjà justes), surveillance, et `pages/interventions` (module Chantiers).

## 7. Décisions à poser au fondateur

Recommandation en premier. Les décisions ASAV90 à 95 ne sont pas reposées.

| N° | Question | Options | Coût si on se trompe |
|---|---|---|---|
| D1 | Écrire au client à la création du ticket ? | (1) Oui, brouillon WhatsApp à envoyer d'un clic, texte validé par vous ; (2) e-mail automatique en plus ; (3) rien, comme aujourd'hui | Un message mal réglé part à tous ; rien = le client rappelle |
| D2 | Que montre la page de suivi ? | (1) étapes, date, raison de l'attente, notre téléphone, lien éteint 90 jours après clôture ; sur `/e/`, le type d'appareil ; (2) en plus le prénom du technicien ; (3) le statut seul | Le lien se transmet : trop montrer expose un tiers. 90 jours est notre proposition, sans source |
| D3 | Couverture en trois lignes, qui la fixe ? | (1) calculée ; « à confirmer » levé par un responsable, avec motif ; (2) le technicien la fixe ; (3) garder oui/non | Facturer à tort, ou offrir la main-d'œuvre. La couverture cochée à la main (`tri.md`) se règle ici : un ticket sans équipement daté resterait « à confirmer » |
| D4 | Échéances de garantie par marque | (1) réglage vide, rempli avec les papiers de votre distributeur ; (2) préremplir avec les documents trouvés ; (3) pas d'échéance | Les documents trouvés ne sont pas marocains et se contredisent : un délai faux fait perdre une garantie |
| D5 | Attente d'une pièce ou du fabricant | (1) motif et date proposés ; le délai client continue de courir, sauf attente client ; (2) tout met le délai en pause ; (3) pas de motif | Option 2 : nos retards deviennent invisibles |
| D6 | Fiche d'entretien et points de contrôle | (1) courte, une par type (réseau, pompage), points écrits avec votre technicien ; (2) longue liste d'éditeur ; (3) texte libre | Une longue liste se coche sans geste (R15 P19) |
| D7 | Qui saisit relevés et immobilisations ? (Q1 de V1) | (1) tout compte qui gère équipements ou tickets, technicien compris ; (2) responsable et administrateur ; (3) administrateur seul | Données jamais saisies, ou saisies par trop de monde |
| D8 | Le technicien lit-il contrats et RMA ? (Q2 de V1) | (1) oui, sans prix, avec le menu ; (2) non, tout fermé ; (3) contrats oui, RMA non | Il part sans savoir ce qui est couvert |
| D9 | Alarme résolue | (1) à la main, et proposée à la clôture du ticket lié ; (2) automatique avec le ticket ; (3) à la main seulement | Option 2 : une alarme encore vraie disparaît |
| D10 | Main-d'œuvre du devis de réparation | (1) ligne « à chiffrer » avec le temps relevé, prix mis par le bureau ; (2) tarif horaire réglé ; (3) pas de ligne | Devis trop bas envoyé au client |
| D11 | Sans réseau | (1) brouillon gardé et état d'envoi ; (2) hors ligne complet ; (3) rien | Option 2 : plusieurs lots de travail et des écrasements possibles |
| D12 | Paliers d'escalade sans écran (V1 5) | (1) parquer ; (2) petit écran de réglage ; (3) supprimer | Une fonction morte qui fait croire à une surveillance |
| D13 | AGRM38 : commission liée à l'absence de ticket à J+90 | (1) non tant que les tickets ne sont pas complets ; (2) oui, tickets correctifs seulement ; (3) oui, tous | Le vendeur aurait intérêt à ne pas ouvrir de ticket |
| D14 | AGRM41 : engagement SAV affiché (délais, zones) | (1) mesurer trois mois puis décider ; (2) afficher tout de suite ; (3) ne rien afficher | Promettre trop court se paie ensuite (R11 P12, une seule étude) |
| D15 | ACSV50 : la pose compte comme « réparation d'origine » | (1) non : une réserve de pose se traite à part ; (2) oui, comme aujourd'hui | Un vrai payant devient gratuit, ou l'inverse |

À signaler au module Chantiers : la signature du client sur place dépend de ses interventions ; I3 n'en a pas relevé dans la fiche ticket.

## 8. Ce qui reste à faire pour fonder ces exigences

1. **Ouvrir ces pages** et corriger le tableau (liste complète et numérotée : `recherche/A-RECOUPER.md`) :
   - XS-F1, F2 : https://support.synchroteam.com/hc/en-us/articles/360018908071-Email-and-Text-Message-notifications ; https://www.intercom.com/help/en/articles/9730130-how-ticket-states-work ; https://www.nngroup.com/articles/status-tracker-progress-update/ ; https://baymard.com/research-articles/integrate-tracking-info
   - XS-F3 : https://support.servicem8.com/hc/en-us/articles/4415122014479-Queues-overview
   - XS-F9, F10 : https://www.enphase.com/en-gb/blog/professionals/getting-started-rma-dashboard ; https://solar.huawei.com/~/media/Solar/attachment/pdf/eu/service/warranty/EU_Warranty_conditions.pdf ; https://deyeinverter.com/deyeinverter/2025/04/16/generalwarrantyagreement-deye-v2.3-10.pdf ; https://solar.huawei.com/ma/products/sun5000-150k-mg0/support/
   - XS-F19 (isolé) : https://www.arrivy.com/wp-content/uploads/47-Point-Solar-Panel-Maintenance-Checklist-for-OM-Teams.pdf ; https://energypedia.info/wiki/SPIS_Toolbox_-_Implement_Maintenance_Routines
   - XS-S5 : https://help.servicetitan.com/v1/docs/complete-a-job-in-fma
   - XS-S8 (isolé) : https://baymard.com/research-articles/how-to-design-applied-filters
   - XS-S9 (isolé) : https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
   - XS-B7 (isolé) : https://www.odoo.com/forum/help-1/improve-task-report-print-worksheet-227345
   - Écrans de référence : les adresses de la section 3.3, avec une capture de chacun.
2. **Lire la production** (poste) : tickets par mois et par canal, part sans chantier, part en retard, tickets ouverts depuis plus de 30 jours, RMA, contrats, réglage `notifications_client_sav`.
3. **Écran réel** (poste) : chronométrer G1, G2, G3 et recompter les clics sur l'ERP d'essai, à 1440 et 375 px.
4. **Contre-vérifier I3** : les constats « code I3 » (XS-S3, S5, S6, S11, doublon de XS-F16).
5. **Demander au distributeur marocain** ses papiers de garantie et sa procédure de retour. Rien ne les remplace.

## 9. Contre-vérification des affirmations (ajout du 01/01/2027, après la synthèse)

Deux agents neufs ont repris les 94 affirmations de `recherche/A-RECOUPER.md`, 45 recherches chacun
(`recherche/CONTRE-VERIF-1.md`, `recherche/CONTRE-VERIF-2.md`). **Aucune page n'a pu être ouverte** : l'outil de
lecture est refusé par le réseau de cet environnement (« getaddrinfo ENOTFOUND »). C'est donc une deuxième recherche
indépendante, pas une lecture. La lecture page ouverte reste due par le poste (section 8).

| Verdict | Nombre |
|---|---|
| Confirmé par une deuxième recherche | 46 |
| Nuancé | 27 |
| Contredit | 1 |
| Non retrouvé | 20 |
| Confirmé page lue | 0 |

Ce que cela change dans le tableau des exigences :

| Exigence | Correction |
|---|---|
| XS-F1 | Un seul témoignage net « numéro reçu puis plus rien » (les n° 1 et 2 sont le même client). Le besoin reste porté par notre code (V1 n° 2) ; la preuve d'utilisateurs passe de « convergent » à « isolé ». D1 reste à poser |
| XS-F2 | Intercom : la vue du client n'est dite que pour « soumis » et « en cours ». Jobber : le lien peut redemander l'e-mail ou 4 chiffres du téléphone après 14 jours. Option à ajouter à D2 : redemander les 4 derniers chiffres du téléphone quand le lien est ancien |
| XS-F3 | L'échec du montage SMS « pièce arrivée » n'est pas retrouvé ; la demande existe. Sans effet sur l'exigence |
| XS-F9 | Les témoignages « main-d'œuvre payée » sont moins nets que dit (un auteur sans date, un devis de 300 EUR mal situé). Le besoin reste ; ne citer aucun montant |
| XS-F10 | Huawei : la pièce non renvoyée « peut être facturée », pas « réputée achetée ». Sungrow : 14 jours vient d'un formulaire australien de 2017, une autre version dit 4 semaines. Confirme l'option 1 de D4 : aucun délai prérempli |
| XS-F15 | MaintainX : l'onglet « History » est d'abord le journal des changements de la fiche. La référence nommée devient « à relire » |
| XS-F18 | MaintainX : demande par QR sans compte confirmée ; le rattachement d'office à l'appareil n'est pas retrouvé |
| XS-F19 | « 0 à 97 % » mesure les gestes réellement faits alors que tout était coché, pas la part de fausses coches. L'exigence reste « Proposée » |
| XS-S3 | Front dit aujourd'hui « at risk » puis « overdue ». Sans effet |
| XS-S7 | Jobber hors ligne : la perte d'une note en attente est retrouvée ; la conservation des photos ne l'est pas. Odoo : seule l'actualisation FORCÉE efface les données locales. Renforce l'option 1 de D11 |
| XS-S8 | Baymard : les 20 % portent sur des filtres actifs non visibles, pas sur leur conservation au retour de la fiche. La moitié « puces visibles » est fondée ; la moitié « gardés au retour » n'a plus de source |
| XS-B3 | **Contredit** : le badge Stripe a six types, pas quatre. Sans effet sur l'exigence (mot + icône + couleur, rouge réservé au retard), mais ne plus écrire « quatre » |
| XS-B4 | Zendesk : le panneau de contexte est fermé par défaut selon le résumé. Notre choix « contexte ouvert à côté du fil » est donc le nôtre, pas le leur |
| XS-B5 | L'idée « l'attente paraît plus courte » vient d'un article de presse, pas de la designer citée |
| XS-B7 | Le fil Odoo cité parle d'une grande image vide ; « 3 auteurs » n'est pas vérifiable. Reste « Proposée, à constater chez nous » |

Les 20 « non retrouvés » (n° 3, 5, 8, 16, 21, 22, 23, 34, 39, 53, 54, 56, 57, 69, 71, 75, 81, 84, 89, 90) ne fondent
plus rien tant que le poste n'a pas ouvert leur page. La plus touchée est XS-F9 : trois de ses six témoignages
(n° 21, 22, 23) ne sont pas retrouvés et les trois autres sont nuancés ; elle ne tient plus que par les documents de
garantie des fabricants et par notre propre code (couverture en oui/non). À relire en premier par le poste.

## 10. Lecture page ouverte (ajout du 01/01/2027, fin de session)

L'outil de lecture est devenu disponible en fin de session. Les 94 adresses ont été ouvertes une fois :
**36 vraies, 18 nuancées, 7 fausses ou non étayées, 29 non ouvertes (le site refuse), 4 sans adresse ou non demandées.**
Détail, citations et effet sur chaque exigence : `recherche/LECTURE-PAGES.md`. Ce tableau-là fait foi quand il
contredit les sections 5 et 9. À retenir :
- Chiffres à ne plus écrire : « 0 à 97 % » de fausses coches (XS-F19), Sungrow « 14 jours » (c'est 4 semaines),
  Dyness « 30 jours » (c'est 48 heures pour prévenir), Stripe « quatre types » (six).
- Exigences dont la preuve d'utilisateurs reste mince après lecture : XS-F1 et XS-F9 (forums fermés à la lecture).
- Exigences renforcées : XS-F2, XS-F3 (file « action requise » avec date de retour), XS-F10 (accord avant de
  remplacer ; aucun délai prérempli), XS-S1, XS-S7, XS-B1, XS-B3, XS-B4, XS-B6.
Le comptage des auteurs de forum et les voix en arabe restent à faire à la main par le poste.
