# Corrections après la relecture n° 1 (19/12/2026) — décisions de l'orchestrateur

La relecture (`RELECTURE-1.md`) a trouvé des contradictions entre écrans. Voici la version qui fait foi. Chaque lane
corrige SES fichiers dans `/tmp/claude-0/s/758755601022/scratchpad/canvas/project/`, applique tous les S1 et S2 que la
relecture relève pour ses écrans (sauf ceux contredits ci-dessous), les S3 quand ils sont sans risque, puis rend ses
écrans avec `cd /tmp/claude-0/s/758755601022/scratchpad/canvas && node shot.cjs <Nom> [<Nom>…]` (noms sans
extension ; la sortie doit donner `dehors: []`, `coupe: []`, un seul bouton doré — zéro pour Chantiers —, `petits: 0`)
et REGARDE la capture `shots/<Nom>.png`. Modifications par l'outil Edit, ciblées ; pas de réécriture complète.

## 1. Le calendrier (cause : le brief disait « vendredi 19 », or le 19/12/2026 est un samedi)

Le jour affiché devient **vendredi 18 décembre 2026**. Les NOMS de jours ne changent pas ; chaque DATE recule d'un
jour. Table complète :

| Avant | Après |
|---|---|
| vendredi 19 (aujourd'hui) | vendredi 18 |
| sam. 20 | sam. 19 |
| lun. 22 | lun. 21 |
| mar. 23 | mar. 22 |
| mer. 24 | mer. 23 |
| jeu. 25 | jeu. 24 |
| ven. 26 | ven. 25 |
| sam. 27 | sam. 26 |
| Semaine du 22 décembre (lun. 22 au sam. 27) | Semaine du 21 décembre (lun. 21 au sam. 26) |
| passé : mar. 2, jeu. 4, 5 déc., lun. 8, ven. 12, mar. 16 (« reçu le 16 »), mer. 17 (« message du 17 ») | mar. 1er, jeu. 3, 4 déc., lun. 7, ven. 11, mar. 15 (« reçu le 15 »), mer. 16 (« message du 16 ») |

Attention : ne touchez PAS aux nombres qui ne sont pas des dates (kWc, DH, panneaux, références `CHT-202612-0101`,
`FAC-…`, `DEV-…`, heures).

## 2. Les faits, les mêmes partout

- **Villa Bennani — Casablanca** : Planifié ; pose mercredi 23 et jeudi 24 décembre, Équipe Hamza ; le client n'a pas
  encore confirmé ; matériel 14 / 14 (reçu le 15) ; acompte 18 600 DH sur 62 000 DH.
- **Riad Fassi — Fès** : Planifié ; prévu lundi 21 (pose) et mardi 22 (électricité) avec l'**Équipe Hamza** ; trois
  problèmes : 2 articles manquent (1 coffret AC, 20 m de câble 6 mm²), l'Équipe Hamza est déjà à l'Usine Atlas Plast
  lundi 21 (deux chantiers le même jour), pluie annoncée mardi 22 à Fès. **Remède proposé par le planning** : « Décaler
  le Riad Fassi à jeudi 24 et vendredi 25 avec l'Équipe Karim : après la pluie, et le matériel sera arrivé. Le client
  sera prévenu. »
- **Hôtel Al Kasbah — Marrakech** : En cours ; chantier de l'**Équipe Karim** ; en retard de 2 jours PARCE QUE le
  véhicule de l'équipe est au garage jusqu'à lundi 21 inclus ; reprise mardi 22 et mercredi 23 ; client pas prévenu.
  C'est le SEUL chantier en retard : partout « 1 en retard », « 11 à l'heure ».
- **Usine Atlas Plast — Mohammedia** : En cours ; pose sur 4 jours : jeu. 17 (jour 1), ven. 18 (jour 2, aujourd'hui),
  sam. 19 (jour 3), lun. 21 (jour 4) ; Équipe Hamza. Le matin (écrans Main, Materiel, TelJournee, TelIntervention) :
  96 panneaux posés et 96 numéros de série sur 216, check-list du jour 6 / 11, 14 photos. Le soir (TelPhotos) :
  **52 panneaux posés aujourd'hui, 148 sur 216 au total**, numéros de série 148 sur 216, check-list 11 sur 11,
  31 photos, 8 h 10 sur site.
- **Chargement** : « À charger demain matin » (samedi 19 : 60 panneaux, 4 rails) sur Materiel ET sur TelJournee.
- **Prêts à poser sans date** : UN seul, la Villa Idrissi — Mohammedia. Partout « Prêts à poser 1 ».
- **Équipe Youssef** : ven. 18 Coopérative Agdal (mise en service du pompage, essai de débit) ; mer. 23 réception de la
  Villa Chraibi (client à confirmer) ; ven. 25 congé. **Équipe Karim** : véhicule au garage jusqu'à lundi 21 inclus ;
  mar. 22 et mer. 23 Hôtel Al Kasbah ; jeu. 24 et ven. 25 : place proposée pour le Riad Fassi.
- **Comptes par étape** : Signé 2, Matériel commandé 1, Planifié 3, En cours 2, Installé 2, Réceptionné 2.
- **Les sept mots d'étape** s'écrivent en entier partout au bureau (« Matériel commandé », jamais « Commandé » ni
  « Cmd » ; sur deux lignes si la place manque). Exception voulue et gardée : la page du client (`TelClient`) dit les
  étapes avec les mots du client.
- `TelIntervention` : « Étape 3 sur 5 » se confond avec les sept étapes du chantier ; écrire « 3 sur 5 aujourd'hui ».

## 3. Par écran, en plus de la relecture

- **Main** : « dont 11 à l'heure et 1 en retard » ; carte « Prêts à poser » : 1 chantier, « Villa Idrissi : matériel
  complet, acompte reçu, date à fixer » ; ligne Riad Fassi de « À régler » : « 2 articles manquent, et l'Équipe Hamza
  est déjà prise lundi. » (bouton « Commander les manques » gardé) ; liste des jours : sam. 19 Usine jour 3 ; lun. 21
  Usine jour 4 · Riad Fassi (à déplacer) ; mar. 22 Hôtel Al Kasbah, reprise ; mer. 23 Villa Bennani, pose · Hôtel Al
  Kasbah · réception Villa Chraibi ; jeu. 24 Villa Bennani, jour 2. Le bouton doré passe à 52 px de haut.
- **Chantiers** : filtres « En retard 1 », « Prêts à poser 1 » ; pastille d'équipe du Riad Fassi = H (Équipe Hamza),
  son état : « 2 articles manquent pour lundi 21 ».
- **Planning** : semaine du 21 ; bloc Hôtel Al Kasbah sur la ligne Karim mar. 22 et mer. 23 (plein, mention « reprise,
  en retard de 2 jours ») ; le repère « Proposé ici : Riad Fassi » passe sur jeu. 24 et ven. 25 de la ligne Karim ; le
  texte du bandeau bleu nuit devient le remède du §2 ; la charge de la semaine est recomptée (Hamza 4 jours : lun. 21,
  mer. 23, jeu. 24 + le double de lundi ; Youssef 1 jour + congé ; Karim 2 jours, 4 si le remède est accepté).
- **TelPhotos** : chiffres du soir du §2.
- **TelClient** : « Votre pose est prévue mercredi 23 décembre » ; « reçu le 15 déc. » ; « Devis signé · 1er déc. » ;
  nouvelles : « 15 déc. » et « 3 déc. ».
- **Reception** : « à lever avant le 25 déc. ».

Règle d'ancrage : « Before reporting progress, audit each claim against a tool result from this session. Only report
work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with
the output. » Message final : 8 lignes au plus (ce qui a été corrigé, ce qui ne l'a pas été et pourquoi, sortie de
`shot.cjs`).
