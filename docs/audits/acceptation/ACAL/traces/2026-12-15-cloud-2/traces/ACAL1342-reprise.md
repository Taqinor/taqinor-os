# ACAL1342 — reprise : lead SANS facture
- Pile 2, 1440x900. Lead 39 (facture_hiver/ete NULL, type_installation '', taille_souhaitee vide : relu au shell Django), calepinage 40 (8 panneaux, 5,68 kWc, créé par API). Script zzPS-1342a ; JSON ACAL1342r.json.
- VU : Électrique -> clic Documents : « Prêt à envoyer ? » après 784 ms ; deux GET pret-a-envoyer 200 en 189 et 175 ms ; « 13 contrôles sur 17 sont bons », 4 points ; « prend plus de temps que prévu » : 0 ; capture ACAL1342r_3_documents.png ouverte (bandeau « Conception du lead pas encore calculée… »).
- Redémarrage de Django : POSTE (interdit ici) : relancer Django sur le poste, calepinage 5, Électrique puis Documents, chrono < 10 s, aucun toast. Volumes réels : POSTE.
- Détail visible : lignes « Dossier électrique », « ? » seul sur une ligne (info-bulle vide en capture).
