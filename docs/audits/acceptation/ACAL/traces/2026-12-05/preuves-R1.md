# Preuves R1 — atelier /calepinage/:id (1 pan, Expert, 1440x900, thème clair)

Scripts, captures et sorties : `C:/dev/taqinor-pile-revue/tmp/preuves/R1/` (un script jN.mjs, sa sortie jN.out / jN.json, ses captures jN_*.png).
Cas construits par moi (les identifiants de la tâche n'existent pas sur la pile). Aucune simulation requise hors 498 (j7).

| id | verdict | clauses vues (texte lu) | capture / fichier | reproduction (DEFAUT) |
|---|---|---|---|---|
| ACAL492 | PROUVEE | Ctrl+D sans sélection n'invente rien ; l'aide des raccourcis le liste | j1_492_ctrlD_sans_selection.png, j1_492_aide_raccourcis.png (j1.mjs/j1.json, j2) | |
| ACAL493 | PROUVEE | duplication d'obstacle (citerne, cheminée) ; deviner un type ; hauteur reprise | j2_cheminee_h1.2.png, j2_devine.png, j2_devine_haut.png, j2_dup_citerne.png (j2.json) | |
| ACAL496 | DEFAUT | Sans date ni heure : « Renseignez la date et l'heure solaire de prise de vue de l'image avant de mesurer une ombre. » (OK). Date seule sans heure : même refus (OK). HEURE SEULE (10,5), champ date vide : l'ombre est ACCEPTÉE : « Obstacle ajouté : hauteur estimée ~11,1 m (déduite de l'ombre ; soleil à 47,8° le 15/03 à 10,5 h solaire) » — une date 15/03 apparaît sans avoir été saisie. Date + heure : accepté (normal). | j14_496_sans_date_ni_heure.png, j14_496_heure_sans_date.png, j14_496_date_sans_heure.png (j14.json, j14.out) ; ancien jeu j13_* | Calepinage ouvert en Expert > Toit, champ « Date de la photo » vide ; saisir « 10,5 » dans « Heure solaire de l'image » ; « Mesurer une hauteur par son ombre » (bouton armé) ; cliquer pied puis bout de l'ombre sur la carte : l'ombre est posée avec un 15/03 déduit. |
| ACAL497 | PROUVEE | Ombre tracée : liste « Ombre 1 : ombre 10,0 m → hauteur estimée ~11,1 m — à confirmer » ; la note d'ombrage passe de −7 % à −17 % de production annuelle ; « Effacer les ombres » vide la liste et ramène −7 %. | j14_497_ombre_tracee.png (lue), j14.json | |
| ACAL498 | NON JOUABLE (clause 1) / PROUVEE (clause 2) | Clause 2 vue (type enregistré cheminee/climatiseur/citerne, relu par GET layout, layout401.json, j4/j5). Clause 1 (type traduit à l'entrée moteur) : l'entrée moteur n'est pas exposée à l'écran ; j6/j10/j11 n'ont rien pu observer. Simulation lancée (j7, job 483) sans lien visible avec le type. | j5.out, j7.out, layout401.json | |
| ACAL504 | PROUVEE | Hauteur du bâtiment 6 sans provenance : « Provenance obligatoire : une hauteur de bâtiment n'est engageable que si l'on dit d'où elle vient (… ) » et le champ est vidé ; avec provenance « mesurée au télémètre » saisie d'abord : « Hauteur saisie : 6,0 m (mesurée au télémètre). », champ 6,0 conservé. | j13_504_6m_sans_provenance.png, j14_504_6m_telemetre.png (j14.json) | |
| ACAL506 | DEFAUT (clause 2) | Coordonnées collées : la ligne « Coordonnées collées » est proposée (j8_506_coordonnees_collees.png). Mais le collage déclenche 2 appels de géocodage inverse MapTiler (j8/j9 .out), alors que la tâche veut aucun appel au géocodeur. Le recentrage de la carte n'est pas observable (fond neutre, imagerie indisponible). | j8_506_coordonnees_collees.png, j8_506_apres_clic.png, j9_506_collage.png ; j8.out, j9.out | Champ Adresse : coller « 33.5731, -7.5898 » ; observer les requêtes réseau : 2 appels geocoding. |
| ACAL508 | NON JOUABLE | Aucune ligne « Image : … » sous la carte ; imagerie indisponible (clé factice). Il faudrait un jeton fournisseur réel = écriture des réglages société, interdite. | j8_508_sous_carte.png | |
| ACAL509 | PROUVEE | Date de l'image saisie, enregistrée, relue à la réouverture (rp9-image-date, source). | j3_509_date_saisie.png, j5_509_reouverture_date.png (j5.json) | |
| ACAL533 | PROUVEE | Tableau des objets du site (34 lignes avec doublons), filtres type et provenance, relevé par type, clic sur ligne sélectionne l'objet. | j12b_533_tableau_30.png, j12b_533_filtre_citerne_releve.png, j12b_533_clic_ligne.png (j12b.out) | |

## Autres observations
- Après tracé d'une ombre, l'« Accès solaire (année entière) » du pan reste à 78,6 % alors que la note d'ombrage passe à −17 % : deux chiffres qui ne bougent pas ensemble (j14.json, acces / acces_apres_effacer). Sans verdict.
- Après « Effacer les ombres », le message d'état garde « Obstacle ajouté : hauteur estimée ~11,1 m… » alors que la liste est vide (j14.json e_effacer.status).
- Bandeau « Brouillon d'un autre poste » présent à chaque ouverture (copie anonymisée), ignoré.
- Le bouton Enregistrer n'apparaît qu'après modification (voulu).

## Objets créés
- Lead d'essai 1674 ; calepinage dupliqué 401 (id dup 201). La tentative de seconde copie (objets2.json) n'a pas abouti ; j14 a rejoué sur 401 sans enregistrer. Aucun devis envoyé, rien touché au catalogue ni aux réglages société.
