# L5 visites — recherche (tour 0, 05/12/2026)

Trois lanes de recherche web (sonnet, ~85 recherches, ~25 pages lues). Légende : [V] page lue, [S] résumé de
recherche seulement, [U] déduction. Les avis G2 / Capterra (403), Reddit (domaine bloqué) et les fiches App Store
n'ont PAS pu être lus en direct : ils sont la première lane du tour 1 de recherche (navigateur réel).

## 1. Ce que font les meilleurs (solaire)

| Produit | Ce qui compte pour nous |
|---|---|
| Scanifly Mobile | gestionnaire de checklists : champs texte / liste / radio / cases / média / date / N/A / repère sur image satellite ; tout champ peut être obligatoire et **bloque l'export** ; logique conditionnelle ; albums photo triés par champ ; annotation ; checklists toit / sol |
| Aurora + SiteCapture | la visite démarre depuis le projet, **pré-remplie** avec ses données et photos, et renvoie données + photos + PDF à la fin ; API « visite » (photos, toit, électrique, « terminée ») |
| SiteCapture | formulaires pour « toutes les photos requises dès la première visite », PDF à la marque, photos géo-horodatées, visite faite par le client lui-même |
| Enerflo | la visite se planifie depuis le dossier signé (« prochaines étapes ») ou la fiche client |
| Arka 360 / Tesla / SunPower | pré-visite à distance : lien envoyé au client qui photographie compteur / tableau |
| ION Solar (procédure publique) | photos 360° de l'entrée de service, compteur en gros plan, mètre dans la photo pour chevrons, branches par type de toit, toiture incompatible = disqualification rapide, plan du site étiqueté que les photos reprennent, « photos lisibles » |

Chiffres du secteur (tous déclarés par des vendeurs, indicatifs) : 60 % des installateurs renvoient quelqu'un au
moins une fois par projet pour des photos manquantes, ≈ 475 $ le retour [S] ; Mpower : ordres de modification
40-50 % → < 10 %, visite de 2 h → 30-60 min, 3 → 6 visites par jour [S] ; erreurs trouvées tard = 2-3× plus chères [S].

## 2. Ce que font les meilleurs (terrain en général)

- **Jobber / Housecall Pro / Workiz** : « En route » en un toucher (minutes, lien client), ouvre l'itinéraire ;
  Jobber note 4,6 de facilité (1 456 avis Capterra) [S].
- **CompanyCam** : checklist photo qui exige les photos avant de terminer ; annotation (flèches, texte, voix) ;
  avant / après avec la photo précédente en transparence ; rapport photo PDF ; frise partageable.
- **SafetyCulture** : modèles à logique conditionnelle, actions de suivi (échéance, priorité), rapport instantané,
  hors ligne apprécié — plaintes : limites de la logique (pas de « ET »).
- **ServiceTitan** : formulaire d'arrivée obligatoire, options côte à côte devant le client, tableau du jour avec
  « zone d'attente » des visites non planifiées.
- **Salesforce / Odoo** : journée sur carte, Gantt glisser-déposer avec conflits en rouge, signature du client.

**Plaintes qui reviennent** (à ne jamais reproduire) : 1. le téléphone a moins de fonctions que le bureau (6+
produits) ; 2. lenteur (6) ; 3. hors ligne absent ou perte à la synchro (6) ; 4. plantages après mise à jour (5) ;
5. réglage lourd (6) ; 6. pas d'historique par adresse (Housecall Pro) ; 7. statuts différents entre téléphone et
bureau (Salesforce) ; 8. agenda illisible sur téléphone ; 9. trop de touchers ; 10. le technicien voit les prix.

## 3. Règles de conception (sources)

- Cibles ≥ 48 px (Android 48 dp [V], NN/g 1 cm [V], Apple 44 pt [S]), actions principales ≥ 56 px [U], 8 px d'écart.
- Contraste ≥ 4,5:1 (WCAG [V]), viser 7:1 sur les écrans terrain (soleil) [U] ; jamais la couleur seule.
- Formulaire : étiquette au-dessus, jamais de placeholder pour étiquette, contrôles segmentés au lieu de listes
  pour 2-4 choix, `inputmode="decimal"`, « Non applicable / Je ne sais pas » partout ; c'est le **nombre de champs**
  qui compte, pas le nombre d'étapes (Baymard [V]).
- Parcours par sections courtes + barre de progression + page « Vérifier » à la GOV.UK avec liens « Modifier »
  [V] ; enregistrement à chaque champ, reprise exacte après fermeture.
- Hors ligne : langage d'action, état par élément (enregistré sur l'appareil / envoyé / échec + réessayer), jamais de
  chargeur bloquant (web.dev [V]) ; iPhone : pas de synchro en arrière-plan → vider la file au retour au premier plan.
- Glisser-déposer toujours doublé d'un geste sans glisser (WCAG 2.5.7 [S]).
- Revue bureau : deux volets (photos à gauche, données à droite), complétude en tête, « Demander un complément ».
- Rappels client : un rappel réduit l'absence (méta-analyse BMJ Open 2016 : 21 % → 15 % [S]) ; WhatsApp = modèle
  « utilitaire ».

## 4. Fonctions classées (nombre de sources qui les citent)

1. Photos obligatoires par emplacement, qui bloquent l'envoi (≈ 8)
2. Hors ligne fiable + état de synchro visible (≈ 6 + palmarès)
3. Tableau électrique / compteur / terre documentés (≈ 7)
4. Toit : matériau, état, pente, azimut, obstacles ; structure avec mètre dans la photo (≈ 7)
5. Logique conditionnelle + N/A (≈ 4-5)
6. Pré-remplissage depuis le dossier (lead) et renvoi vers conception / devis (≈ 4)
7. « En route » / rappels client (≈ 3 vérifiés)
8. Rapport PDF à la marque + signature du client (≈ 5 ; signature absente des outils solaires = différenciation)
9. Planification depuis le dossier, tableau / carte, conflits (≈ 6)
10. Historique du client / de l'adresse sur la visite (≈ 2, plainte explicite quand absent)
11. Annotation photo, avant / après (≈ 4)
12. Complétude + tickets de manque avant d'accepter la visite (≈ 1, mais cohérent avec 1)

## 5. Ce que disent les vrais utilisateurs (tour 2 : avis App Store lus par le flux RSS d'Apple, Trustpilot)

Notes App Store : Jobber 4,81 (21 855 notes), Housecall Pro 4,65 (32 549), CompanyCam 4,79 (32 798),
SafetyCulture 4,71 (32 811), ServiceTitan Field 3,50 (5 933), Scanifly Mobile 3,69 (26), SiteCapture 3,88 (40).
Reddit, G2, Capterra : inaccessibles aux outils (403 / bloqué) — non couverts, dit tel quel.

Les 10 douleurs les plus répétées (≈ 50 avis lus) :
1. « hors ligne » faux ou absent (« me met hors ligne avec 5 barres de 5G » — ServiceTitan, 8+ avis) ;
2. photos qui échouent, se dupliquent ou disparaissent (ServiceTitan, CompanyCam, SafetyCulture, SiteCapture, Jobber) ;
3. photos écrasées en qualité, dans l'envoi et le PDF ; appareil photo pauvre (flash, oublie le chantier en cours) ;
4. refonte qui ralentit et cache les choses (« rendez-nous l'ancienne appli ») → ne jamais déplacer un geste existant ;
5. trop d'étapes (« plusieurs étapes répétées pour ce qui devrait en prendre une ou deux ») ; vœu d'un résumé du dossier ;
6. planning périmé (rechargement à chaque ouverture, pas de mise à jour en direct) ;
7. notifications : aucune à l'assignation, seulement le matin même ; vœu d'un avertissement la veille ;
8. texte tapé perdu au moindre accroc réseau ;
9. le technicien ne doit pas voir les prix, mais veut la liste du matériel ;
10. lenteur, batterie, reconnexions forcées.

Ce qu'ils aiment : « garde le terrain et le bureau synchronisés », « ça marche, tout simplement », rapport partageable
au client, reprise d'une inspection sans souci, communication client (« jamais été meilleure »).

Patron d'écran documenté (ServiceTitan Field, page d'aide lue) : en-tête qui se replie (n°, client, statut, créneau,
durée) ; quatre boutons rapides (discuter, contacter, itinéraire, assistant) ; sections masquées quand vides ; barre
d'actions basse pilotée par le statut (En route → Arrivé → Clôturer) ; « tirer pour rafraîchir » avec l'heure du
dernier rafraîchissement ; sur tablette, onglets en navigation latérale et formulaire en vue partagée.
Inspection (newly.app) : jamais un vide compté comme « conforme », « N/A » exige un motif, chaque photo attachée à sa
question, identifiants créés sur l'appareil, état de synchro par élément.

Sources : voir les rapports des trois lanes (URL complètes) recopiées dans `recherche-sources.md`.
