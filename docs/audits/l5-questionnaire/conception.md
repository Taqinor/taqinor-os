# Questionnaire client — conception (campagne L5, tour 0, 08/12/2026)

Sources : `recherche.md` (internet, chaque point avec son adresse et son statut lu / non lu),
`inventaire-calculateur.md` (ce que le moteur lit), `inventaire-questionnaire.md` (ce que la page pose
aujourd'hui). Ce fichier dit ce qu'on en tire. Rien ici n'est une décision de Reda tant que le § 6 n'est
pas répondu.

## 1. Ce que les sources disent (résumé)

- Les meilleurs (Tesla, Enpal, Octopus, Aurora, Otovo) posent 1 à 6 questions avant le premier résultat,
  jamais des kWh tapés : un montant de facture ou une photo, l'adresse donne le toit, les pièces lourdes
  viennent après.
- GOV.UK : une question par écran, « Question 3 sur 8 », « (facultatif) », une aide d'une phrase,
  « Je ne sais pas » quand c'est une réponse valable ; `inputmode` plutôt que `type=number`.
- NN/g : cibles d'au moins 1 cm, bouton principal d'environ 2 cm. Baymard : le nombre de champs compte
  plus que le nombre d'étapes ; expliquer pourquoi on demande une donnée qui surprend.
- Aucun chiffre mesuré trouvé pour : photo de facture contre saisie, « je ne sais pas », durée annoncée.
  Ces choix restent des choix de bon sens, à dire comme tels.

## 2. Ce que le calculateur lit vraiment (résidentiel)

| Rang | Donnée | Effet sur le nombre de panneaux | Posée aujourd'hui ? |
|---|---|---|---|
| 1 | Facture mensuelle (MAD) ou kWh | variable dominante ; sans elle, refus du devis | oui |
| 2 | Été différent + facture d'été | forme de l'année (mai à octobre) | oui |
| 3 | Présence en journée | 3 silhouettes ; défaut « présent » = le plus favorable au surdimensionnement | oui |
| 4 | Clim (pièces), piscine (kW pompe), chauffe-eau (kW + créneau), voiture (statut + km) | calques de charge dans ou hors fenêtre solaire | partiel : kW et créneau du chauffe-eau, statut de la voiture servis mais JAMAIS écrits |
| 5 | Ville / GPS | productible ; sans elle, refus | oui |
| 6 | Mono / triphasé | choix de l'onduleur | oui |
| 7 | Batterie souhaitée | options « avec / sans » | non |
| 8 | Pente du toit (hors terrasse) | production (20° supposés) | non (particulier) |
| — | Surface du toit, âge du toit | aucun (le toit est dessiné au calepinage) | oui, pour rien côté calcul |
| — | Période de la facture (1 mois / 2 mois) | une facture sur 2 mois lue comme mensuelle double la consommation | non |

## 3. Principes retenus

1. Une question par écran, réponse par grandes cartes à pictogramme ; un choix unique avance seul.
2. Demander ce que le client SAIT (montant de la facture, habitudes), jamais ce qu'il devrait mesurer.
   Toute question technique a « Je ne sais pas » ; une photo remplace une saisie quand c'est possible.
3. Chaque question dit en une phrase à quoi elle sert (« pour ne pas vous vendre un panneau de trop »).
4. Du plus facile au plus personnel : habitudes, facture, toit, position, contact à la fin.
5. Enregistré à chaque réponse ; le lien rouvre où l'on s'était arrêté ; récapitulatif modifiable avant la fin.
6. Le commercial garde la main : la page ne dessine que les sections qu'il a cochées (contrat inchangé).
7. Aucun chiffre promis au client sur cette page (règle maison : rien d'incertain côté client).
8. FR / AR (droite à gauche) / EN, même soin dans les trois.

## 4. Parcours résidentiel proposé (2 minutes annoncées, 8 questions + photos facultatives)

| # | Écran | Question | Réponse | Colonne(s) |
|---|---|---|---|---|
| 0 | Accueil | « Bonjour <prénom> — 8 questions, 2 minutes. Gardez votre dernière facture d'électricité à portée de main. » | Commencer ; langue | — |
| 1 | Présence | « En semaine, y a-t-il quelqu'un à la maison en journée ? » | 3 cartes : presque toujours / une partie de la journée / personne avant le soir | occupation_jour |
| 2 | Équipements | « Lesquels avez-vous à la maison ? » | cartes à cocher : climatisation, chauffe-eau électrique, piscine, voiture électrique, aucun | equip_* |
| 2a-d | Précisions (seulement pour ce qui est coché) | clim : nombre de pièces (compteur ±) ; chauffe-eau : « il chauffe plutôt le jour / la nuit / je ne sais pas » ; piscine : puissance de la pompe, lue sur sa plaque, ou « je ne sais pas » ; voiture : « je l'ai déjà / je vais l'acheter » + km par semaine | | equip_clim_pieces, equip_chauffe_eau_creneau ※, equip_piscine_pompe_kw, equip_ve_statut ※, equip_ve_km_semaine |
| 3 | Facture | « Combien payez-vous d'électricité ? » | montant en DH + « pour 1 mois / pour 2 mois » ; lien « je préfère envoyer une photo de ma facture » ; repli « je vois les kWh sur ma facture » | facture_hiver (ramenée au mois par la page), conso_mensuelle_kwh, photo_facture |
| 4 | Été | « Et en été ? » | pareil / plus élevée / plus basse → montant | ete_differente, facture_ete |
| 5 | Compteur | « Votre compteur est… » | monophasé / triphasé / je ne sais pas (+ « envoyer une photo du compteur ») | raccordement, photo_compteur |
| 6 | Toit | « Quel est votre toit ? » | cartes : terrasse en béton / tuiles / tôle / autre ; puis propriétaire ou locataire | type_toiture, ownership |
| 7 | Position | « Où poser les panneaux ? » | « Je suis à la maison : partager ma position » / coller un lien Google Maps / écrire la ville | gps_lat, gps_lng, ville, adresse |
| 8 | Batterie | « Voulez-vous de l'électricité pendant les coupures et le soir ? » | oui, avec batterie / non, sans / conseillez-moi | batterie_souhaitee ※ |
| 9 | Fin | récapitulatif modifiable, e-mail facultatif, « Envoyer » | | email |
| 10 | Merci | ce qui se passe ensuite, qui appelle, quand | | — |

※ = colonne que le serveur ne laisse pas encore écrire par le questionnaire : moitié serveur (propriétaire
`lead`), contrat d'abord (`questionnaire_lead.json`), à livrer avant la page.

Retirés du parcours particulier par défaut : surface du toit et âge du toit (aucun calcul ne les lit ; le
toit est dessiné au calepinage). Les colonnes restent écrivables si le commercial les demande.

Pro (commerce, usine) et agricole : même coque, mêmes principes (une question par écran, cartes,
« où le lire sur votre facture »), questions gardées telles que décidées le 27/10 et le 02/10 ; seul
l'ordre et le découpage en écrans changent. Détail au tour 1, après le choix visuel.

## 5. Direction visuelle

Deux maquettes à comparer sur trois écrans centraux (présence, équipements, facture), en 390 × 844 :
- A « Salle blanche » : fond clair, encre bleu nuit, bleu Majorelle pour l'état choisi, laiton réservé au
  bouton principal ; titres Archivo en grand, pictogrammes au trait ; lisible en plein soleil.
- B « Cinéma » : la nuit du site public et du tunnel de devis, cartes de verre, chiffres or.
Références à ouvrir dans un vrai navigateur avant le tour 1 (non lues par la recherche : 403) : Typeform,
Lemonade, Octopus, Tesla.

## 6. Décisions à poser à Reda (un seul lot, recommandation en premier)

1. Direction visuelle : A (recommandée : un formulaire se lit mieux en clair sur un téléphone dehors) ou B.
2. Photo de facture : proposée en second sous le montant (recommandé), ou en premier.
3. Surface et âge du toit retirés pour le particulier (recommandé) ou gardés.
4. Question batterie ajoutée (recommandé) ou laissée au commercial.
