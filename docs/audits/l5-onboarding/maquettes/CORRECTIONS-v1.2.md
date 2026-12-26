# Maquettes « Prise en main » — v1.2 : les quatre décisions de Reda (26/12/2026)

Réponses de Reda, posées avec la maquette v1.1 sous les yeux :
1. Les cinq mécanismes d'accueil existants sont **remplacés** par la seule « Prise en main ».
2. Le nouveau commercial s'exerce d'abord sur **une fiche d'exemple** (fausse, marquée, hors statistiques).
3. C'est **le référent** qui valide « Prêt » (ni le Directeur, ni automatique).
4. **Texte et image d'abord** ; l'emplacement vidéo existe mais reste caché tant qu'aucune vidéo n'est posée.

Référence d'alignement : `Main.dc.html`. Format strict : `BRIEF-MAQUETTES.md`. Aucune nouvelle couleur, aucune taille
d'écran changée.

| # | Fichier(s) | Changement |
|---|---|---|
| A | Geste, Nouveaute, TelJournee, TelGeste | Retirer tout bouton « Voir en 30 secondes » et toute mention « Vidéo : à décider » / « Vidéo courte : à décider ». Ne rien mettre à la place (l'emplacement est caché sans vidéo) ; resserrer proprement l'espace libéré. |
| B | Bienvenue | Le bouton or devient « Essayer sur la fiche d'exemple → ». Sous le bouton, une ligne discrète : « Une fausse fiche, rien que pour vous. Elle n'entre dans aucun chiffre. » Le lien « Plus tard, je connais déjà » reste. |
| C | Main | En tête de la liste, AVANT M. Rachid Alaoui, une ligne d'exemple : avatar « EX », nom « Client d'exemple », ville « Fiche d'exemple », étiquette « Exemple » (pastille au trait pointillé, ton neutre), « Prochaine action : Appel d'ouverture », mêmes boutons Appeler / WhatsApp. Le sous-titre de la liste devient « 14 leads dans votre file, plus votre fiche d'exemple. » Retirer la 5e ligne réelle si la place manque. |
| D | TelCommercial | La ligne « S'exercer sur un lead d'exemple · à décider » devient une vraie ligne : « Ma fiche d'exemple » avec « Rouvrir » à droite (plus de « à décider », trait plein). |
| E | DirNouvelEmploye | Sous la liste des gestes, à côté de « Si le rôle change, la liste suit toute seule. », ajouter : « Une fiche d'exemple est créée pour Yasmine. Elle n'entre dans aucun chiffre. » Sous le menu Référent : « C'est Salma qui dira quand Yasmine est prête. » |
| F | DirFiche | Le bloc du bas « Valider : Anas est prêt » (bouton pâle) est remplacé par un bloc d'information : titre « Hamza dira quand Anas est prêt », texte « Possible quand Cette semaine est terminé. Anas en est à 4 sur 6. », et un lien discret « Valider moi-même » (le Directeur peut toujours). |
| G | Termine | Le bandeau de validation devient « Salma a validé : prête, le ven. 15 janv. à 16 h 10 », avatar « S », message « Beau démarrage, Yasmine. Si un cas vous bloque, je suis là. » |
| H | Nouveaute | « Validée par Reda le ven. 15 janv. » devient « Validée par Salma le ven. 15 janv. » |
| I | DirSuivi | Ligne Salma : « Référente de Yasmine » inchangé. Ajouter dans la ligne d'Anas, sous « Hamza » (colonne Référent) : « valide » en petit gris ; idem « valide » sous « Salma » pour Yasmine. |
| J | NOUVEAU `Referent.dc.html` (bureau, même taille que `DirFiche.dc.html`) | Écran de Salma, vendredi 15 janvier 2027, coque Commercial (rail Ma file · Leads · Devis · Agenda · Plus, en-tête « Commercial », avatar « S »). Titre « La prise en main de Yasmine El Fassi », sous-titre « Commerciale · arrivée lundi 4 janvier 2027 · vous êtes sa référente ». Trois colonnes de gestes datés reprises À L'IDENTIQUE de `Termine.dc.html` (Aujourd'hui 3 sur 3 + « Fixer un rappel · savait déjà », Cette semaine 5 sur 5, Ensuite 2 sur 2). À droite : carte « Un mot pour Yasmine » (champ une phrase courte, facultatif) et le bouton or ACTIF « Valider : Yasmine est prête ». Sous le bouton : « Tout est fait. Vous confirmez que le travail est bon. » Une seule action or sur l'écran. |
| K | NOUVEAU `TelReferent.dc.html` (téléphone, même taille que `TelJournee.dc.html`) | Écran de Hamza, lundi 4 janvier 2027. Titre « Anas, que vous accompagnez ». Carte d'alerte ton ambre (celui de DirSuivi) : « Bloqué depuis 3 jours sur Scanner les numéros de série · ouvert 4 fois, jamais terminé ». Bouton or « Lui montrer sur le chantier » (ouvre le geste). Paliers : Aujourd'hui 5 sur 5, Cette semaine 4 sur 6, Ensuite 0 sur 2. En bas, bloc neutre : « Vous direz quand Anas est prêt. Possible quand Cette semaine est terminé. » Boutons Appeler / WhatsApp Anas. Barre d'onglets identique à `TelJournee.dc.html`. |
| L | `canvas.json` | Ajouter les deux nouveaux écrans, dans le même format que les entrées existantes : « Référent · 1 · Valider (bureau) » placé à droite de la rangée Directeur, « Référent · 2 · Au téléphone » placé à droite de la rangée téléphone, sans chevauchement. |

Hors périmètre (noté) : pas de chantier d'exemple pour le Technicien (la question posée à Reda portait sur le
commercial ; le Technicien apprend sur son premier vrai chantier avec son référent).
