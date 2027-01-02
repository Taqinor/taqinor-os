# Contre-vérification des affirmations fiscales et légales de R2-maroc sur le texte des PDF (01/01/2027)

Complète le tableau R2-maroc de `CONTRE-VERIFICATION.md` (les lignes « ILLISIBLE »). Ce n'est pas un avis fiscal.

## Méthode et limites

- Texte extrait avec pypdf (`python -I`), page par page, depuis les PDF déjà enregistrés. Aucun accès web, aucune installation.
- Pages : « PDF 270 (impr. 271) » = 270e page du fichier, numéro 271 imprimé. Dans le CGI, impr. = PDF + 1. R2-maroc cite
  les numéros **imprimés**, alors qu'il annonce « la page du PDF ».
- Une absence (« aucun texte ») vient d'une recherche par motif sur le texte extrait ; un tableau ou une image peut y échapper.
- Les PDF viennent du web : traités comme des données ; aucun n'a été suivi comme consigne.

## Qui a publié chaque copie

| PDF | Ce que montrent la première page et le pied | Réserve |
|---|---|---|
| CGI 2026, 765 pages (`…pgqwy8.pdf`) | Couverture aux logos du ministère de l'Économie et des Finances et de la Direction Générale des Impôts ; aucun cabinet nommé en couverture ni en dernière page ; pied = numéro de page. Métadonnées : auteur « SADELLAH Ouiam », 30/12/2025. | Selon R2-maroc, fichier téléchargé chez le cabinet Upsilon : c'est une **copie**, pas la publication prise chez la DGI. Conformité à l'original non vérifiée. Édition **antérieure à la LF 2027**. |
| Note de présentation du PLF 2027, 283 pages (`…9hvdy4.pdf`) | Couverture : Royaume du Maroc, ministère de l'Économie, des Finances et de la Performance Publique ; dernière page : finances.gov.ma. | C'est le **projet**, pas la loi votée. |
| Fiche « Prospection directe », 2 pages (`…icg82t.pdf`) | CNDP (logo, adresse à Rabat, cndp.ma). | Fiche de vulgarisation, pas le texte de la loi 09-08. PDF créé en juin 2017 (R2 parle d'une mise en ligne en 07/2025). |

Les trois autres PDF du dossier commencent par des articles universitaires d'ergonomie : sans rapport, non examinés.

## CGI 2026

| Affirmation (n° de R2-maroc) | Article | Verdict | Ce que dit le texte | Page |
|---|---|---|---|---|
| 1. Mentions obligatoires de la facture | 145-III | CONFIRME | Vendeur ; IF et article de taxe professionnelle ; date de l'opération ; nom, adresse et ICE de l'acheteur ; prix, quantité, nature ; TVA distincte ; références et mode de paiement ; autres renseignements légaux. | PDF 270-271 (impr. 271-272) |
| 1 (suite). Exonération : la mention remplace la TVA | 145-III-6° | CONFIRME | Pour les opérations des art. 91, 92 et 94, la mention de la taxe est remplacée par l'exonération ou le régime suspensif. | PDF 271 (impr. 272) |
| 2. Numérotation | 145-III | CONFIRME | « pré-numérotés et tirés d'une série continue ou édités par un système informatique selon une série continue » (R2 abrège la fin). | PDF 270 (impr. 271) |
| 3a. ICE sur les factures | 145-VIII | CONFIRME | Factures ou documents en tenant lieu délivrés aux clients, et déclarations fiscales. Vise l'ICE **de l'émetteur** ; celui du client relève du 145-III-4°. | PDF 273-274 (impr. 274-275) |
| 3b. Amende de 100 DH | 198 ter | CONFIRME | « cent (100) dirhams par omission ou inexactitude relevée », pour toute infraction au 145-VIII (seul paragraphe visé). | PDF 358 (impr. 359) |
| 4. RC, capital, forme, siège ; total en lettres | 145-III | CONFIRME | Aucun n'est listé. Réserve : le 8° renvoie à « tous autres renseignements prescrits par les dispositions légales » (autres textes non lus). | PDF 270-271 (impr. 271-272) |
| 5. Système de facturation informatique | 145-IX | CONFIRME | IS, IR (résultat net réel ou simplifié) et assujettis TVA ; critères fixés par l'administration, modalités par voie réglementaire. Les mots « facturation électronique » ne figurent pas dans le CGI. | PDF 274 (impr. 275) |
| 8. TVA à l'encaissement, acompte compris ; option débits | 95 | CONFIRME | « l'encaissement total ou partiel du prix ». Option débits sur déclaration ; les encaissements partiels et livraisons avant le débit restent taxables. Compensation et échange : règles à part. | PDF 174-175 (impr. 175-176) |
| 9. Panneaux et chauffe-eaux solaires à 10 % ; normal 20 % | 99 | CONFIRME | A : 20 %. B-1° : 10 % avec droit à déduction, liste contenant « les panneaux photovoltaïques » et « les chauffe-eaux solaires ». | PDF 178-180 (impr. 179-181) ; solaire PDF 179 |
| 10. Installation complète à prix global | 99 | INTROUVABLE | L'article 99 ne dit **rien** d'une installation complète, de la pose, d'un prix global ni de lignes séparées. « prix global » : 0 occurrence dans tout le CGI. La position de la DGI rapportée par la presse n'est pas dans ce PDF. | PDF 179 |
| 11. Pompes solaires agricoles | 91-I-C-6° | CONFIRME | Ventes exonérées sans droit à déduction : « les pompes à eau qui fonctionnent à l'énergie solaire ou à toute autre énergie renouvelable utilisée dans le secteur agricole ». Système complet : non précisé. | PDF 150 (impr. 151) |
| 12a. Retenue de TVA sans attestation de moins de six mois | 117-IV | CONFIRME | Fournisseurs de biens d'équipement et de travaux ; les clients assujettis retiennent la taxe. Dispensés : État, collectivités, établissements publics et autres personnes morales de droit public soumis aux marchés publics (omis par R2). | PDF 202-203 (impr. 203-204) |
| 12a'. « Seuil d'exclusion et autres cas » | 117 IV et V | PARTIEL | Le seuil 5 000 DH (plafond 50 000 DH par mois et fournisseur) ne vise que les **prestations de services**. Autres exclusions : eau, électricité, assainissement, télécoms, courtiers d'assurance. | PDF 203-204 (impr. 204-205) |
| 13. Pas d'article sur la facture d'acompte | (recherche) | CONFIRME | « facture d'acompte » : 0 occurrence. | tout le PDF |
| 14a. Pas de facture d'avoir ni rectificative | (recherche) | CONFIRME | « facture d'avoir » et « facture rectificative » : 0 occurrence. | tout le PDF |
| 15. Pas de mention légale propre au devis | (recherche) | CONFIRME (dans le CGI seulement) | « devis » n'apparaît que pour le timbre et les factures pro forma de dossiers d'exonération. Aucune règle de mentions du devis trouvée. | PDF 488, 614-640 |
| 19a. 20 000 DH ou plus : amende de 6 % au vendeur | 193 | PARTIEL | Vise aussi les ventes **aux particuliers**, pas seulement entre professionnels. Seuil sur le montant de la **transaction**. Dépôt bancaire admis (client particulier à déclarer). | PDF 353-354 (impr. 354-355) |
| 19b. Acheteur : seuils propres, non relus | 11-II | CONFIRME | Déductible seulement jusqu'à 5 000 DH par jour et par fournisseur, 50 000 DH par mois, si réglé autrement (même limite de TVA à l'art. 106-II). | PDF 41 (impr. 42) ; PDF 194 |
| 20. Timbre de 0,25 % | 252-I-B | CONFIRME | Quittances et acquits au pied des factures, tickets de caisse, reçus, « réglés en espèce ». Exclus : non-commerçants, professionnels hors résultat net réel, stations-service, débitants de tabac. | PDF 492-493 (impr. 493-494) |
| 20 (suite). Exonérations de l'art. 250 | 250 | CONFIRME (à lire avec le précédent) | L'art. 250 exonère notamment les quittances payées par chèque ou virement (avec date, références, banque). Aucune exonération propre à un installateur vue ; l'art. 129, auquel il renvoie, non lu. | PDF 487-492 (impr. 488-493) |
| Contre 1. L'ICE client est listé | 145-III-4° | CONFIRME | « leur identifiant commun de l'entreprise ». | PDF 270 (impr. 271) |
| 3 (à garder). « Particuliers : pas d'ICE » | 145-III | INTROUVABLE | Aucune dispense écrite d'ICE pour un particulier. Le texte permet seulement un ticket de caisse pour la vente de produits ou marchandises à des particuliers. | PDF 271-272 (impr. 272-273) |

## Note du PLF 2027

| Affirmation | Verdict | Ce que dit le texte | Page PDF |
|---|---|---|---|
| 7b. La note parle seulement de « Poursuite des travaux de mise en œuvre » | CONFIRME | « Poursuite des travaux de mise en œuvre d'un système de facturation électronique ». Aussi évoquée p. 208 (délais de paiement) et 234 (contrôle fiscal). Aucune mesure législative sur ce sujet dans les propositions fiscales parcourues par recherche (p. 243 et suivantes). | 232-233 |
| 7a. « Facultative au départ, puis paliers » (source : nexora) | INTROUVABLE | Rien de tel dans la note. Ne dit rien de la loi votée. | recherche |
| 12b. Attestation ramenée à moins de 90 jours (nexora) | INTROUVABLE | « 90 jours » et « quatre-vingt-dix » : 0 occurrence. | recherche |
| 21. Contribution de 1,5 % sur les chèques (nexora) | INTROUVABLE | Aucune mesure de ce type trouvée (« chèque » n'apparaît qu'à la p. 248, sur les modes de règlement). | recherche |

## Fiche CNDP (affirmation 15 de R2-installateurs-whatsapp ; R2-maroc n'en cite aucune)

| Affirmation | Verdict | Ce que dit la fiche | Page |
|---|---|---|---|
| Accord préalable et déclaration à la CNDP | PARTIEL | Les deux sont exigés ; l'exception « vente antérieure » ne lève que **l'accord**, si les coordonnées ont été recueillies directement auprès du destinataire. | 1 |
| Opposition possible sans frais, dans tous les cas | CONFIRME | Et l'annonceur doit offrir un moyen facile de l'exercer. | 2 |
| Art. 59 : peines pour traitement malgré une opposition « fondée » | PARTIEL | 3 mois à 1 an, 20 000 à 200 000 DH ou l'une des deux. En **prospection**, toute opposition suffit ; le motif légitime est l'autre branche. | 2 |
| La fiche ne traite ni relance de devis ni rappel de facture | CONFIRME | Aucun des deux n'est mentionné ; la définition vise la promotion « directement ou indirectement ». | 1-2 |

## À corriger avant de bâtir dessus

1. **R2-maroc 19, le plus important.** L'art. 193 couvre aussi les particuliers : un avertissement réservé au « client
   professionnel » raterait les ventes résidentielles de 20 000 DH ou plus réglées en espèces. Le seuil porte sur la
   transaction, pas sur chaque versement. Texte exact à faire lire par le comptable (début de la liste : « entre une société
   soumise à l'IS et des personnes assujetties […] ; soit avec des particuliers »).
2. **R2-maroc 12, omission.** L'art. 117-V retient aussi la TVA sur certaines **prestations de services**, même avec
   attestation, selon la qualité des deux parties : État, collectivités, établissements et entreprises publics (75 %) ;
   personnes morales privées et physiques au résultat net réel ou simplifié payant un prestataire **personne physique**, et
   banques, assurances, entreprises d'au moins 200 M DH payant un prestataire **personne morale** (75 % avec attestation,
   100 % sans). La liste B annexée au décret, reproduite dans le PDF, comprend « toutes autres opérations d'installation, de
   pose, de réparation ou de façon » (PDF 203 et 656). Qualification d'une fourniture-pose solaire (travaux, 117-IV, ou
   service, 117-V) : non tranchée par ce contrôle.
3. **R2-installateurs 15.** Retirer « fondée » pour la prospection ; préciser que l'exception ne supprime pas la déclaration.
4. Deux nouveautés du **projet** utiles : restitution de la retenue de TVA excédentaire (p. 246) ; dépôt bancaire admis aux
   art. 11-II et 106-II (p. 248-249). Vote non vérifié.

## Affirmations encore non vérifiées

- LF 2027 telle que votée (BO) : facture électronique (7a), attestation 90 jours (12b), contribution chèques, et tout
  changement des articles ci-dessus (le CGI lu est l'édition 2026).
- R2-maroc 6 (aucun décret sur la facture électronique), 10 (position DGI de 2022 ; sources de presse seulement).
- R2-maroc 16 et 17 (loi 69-21), 18 (statistique), 21 (loi 71-24), 22 (chèque de garantie), 23 (LCN, Code de commerce) : aucun
  de ces textes n'est parmi les PDF.
- Texte de la loi 09-08 elle-même (art. 9, 10, 59) : seule la fiche a été lue.
- Art. 129 du CGI (renvoi de l'exonération de timbre), non lu.
