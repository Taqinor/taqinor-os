# CV-Q8 — contre-vérification de T3-Q8 (Maroc, textes officiels)

Fichier contrôlé : `T3-Q8-maroc-textes-officiels.md`. Date : 01/01/2027. Agent neuf.

- Points rouverts : **54** = 49 lignes des tableaux « Maroc — affirmations légales » + 5 autres points (« À lire avant tout » A1-A3,
  « Contre-argument » C1, export E1). Aucun échantillonnage : tout est rouvert.
- Par type : `chiffre` 48 (chaque ligne porte un numéro d'article, un seuil, une durée ou une date), `principal` 6.
- Non rouverte : la ligne 37 (UBL, plateforme, décret : « non établi », sans adresse).
- Les 5 puces « Écarts avec T1-R10 » répètent des lignes ci-dessous ; elles ne sont pas recomptées.

## Lecture des textes
Les quatre PDF ont été rouverts par `WebFetch`, puis le fichier enregistré lu en local (`pdftotext` ; code de commerce arabe, p. 24-30, en image).

| clé | URL rouverte | hôte | ce que le document dit de lui-même |
|---|---|---|---|
| P1 | https://casainvest.ma/sites/default/files/2026-02/Code%20impo%CC%82ts%202026.pdf | **non officiel** au sens du brief (centre régional d'investissement) | CGI « 2026 », 765 p. ; intègre « la loi de finances n° 50-25 » (BO 7465 bis du 16/12/2025) |
| P2 | https://adala.justice.gov.ma/api/uploads/2026/02/11/%D8%B8%D9%80%D9%80%D9%87%D9%80%D9%80%D9%8A%D9%80%D9%80%D8%B1%20%D8%B4%D9%80%D9%80%D8%B1%D9%8A%D9%80%D9%80%D9%81%20%D8%B1%D9%82%D9%80%D9%80%D9%85%201.96.83-1770806715042.pdf | officiel | code de commerce (arabe), version au 29/01/2026 |
| P3 | https://adala.justice.gov.ma/api/uploads/2024/03/01/Code%20de%20commerce_compressed-1709282723074.pdf | officiel | code de commerce (français), version au 19/12/2019 |
| P4 | https://rabat.eregulations.org/media/Maroc%20-%20Obligations%20comptables%20commercants.pdf | **non officiel** (pied de page d'un cabinet) | loi 9-88 avec les modifications 44-03 ; PDF de 2006 |
| P5 | https://www.maroc.ma/fr/actualites/la-dgi-publie-ledition-2026-du-code-general-des-impots | portail officiel | 31/12/2025 ; édition 2026 = LF n° 50-25 |
| P6 | https://fr.le360.ma/economie/lf-2027-ir-is-tva-ce-qui-change-dans-la-fiscalite-des-particuliers-et-des-entreprises_5VC3V4BFEJBYZNPODJPOIG6FDE/ | presse | 25/12/2026 |

**La lane dit-elle quelle loi de finances l'édition contient ?** Non : elle dit « édition 2026 » et que la LF 2027 n'a pas été lue, mais
ne nomme pas la LF n° 50-25. À ajouter.

**Règles qu'une loi de finances postérieure peut avoir changées :** toutes les lignes tirées du CGI (1-16, 23-34, 36, 38-42), car la
LF 2027 n'a été lue dans aucun texte officiel. La presse (P6) annonce déjà un changement sur 117-IV (ligne 38) et sur la facturation
électronique (lignes 34-35). Les lignes du code de commerce (17-18, 43-50) et de la loi 9-88 (19-22) valent à la date de leur version.

## Tableau

Dans la colonne « écart », « copie » = « texte lu identique sur la copie ; copie non officielle — à confirmer par un professionnel ».

| fichier | n° | type | verdict | ce que dit la page | URL | écart ou remarque |
|---|---|---|---|---|---|---|
| Q8 | 1 factures prénumérotées, 145-III | chiffre | PARTIEL | « pré-numérotés et tirés d'une série continue ou édités par un système informatique selon une série continue » | P1 | copie. La phrase commence par « Sous réserve des dispositions du paragraphe IX » (non repris). |
| Q8 | 2 vendeur, IF, TP, date, 145-III 1-3 | chiffre | PARTIEL | « le numéro d'identification fiscale […] ainsi que le numéro d'article d'imposition à la taxe professionnelle » | P1 | copie |
| Q8 | 3 acheteur et ICE, 145-III 4 | chiffre | PARTIEL | « adresse des acheteurs ou clients et leur identifiant commun de l'entreprise » | P1 | copie |
| Q8 | 4 prix, quantité, TVA, 145-III 5-6 | chiffre | PARTIEL | « d'une manière distincte le montant de la taxe sur la valeur ajoutée » | P1 | copie. Mention d'exonération ou de suspension : présente. |
| Q8 | 5 références et mode de paiement, 145-III 7-8 | chiffre | PARTIEL | « les références et le mode de paiement se rapportant à ces factures ou mémoires » | P1 | copie |
| Q8 | 6 ICE du vendeur, 145-VIII | chiffre | PARTIEL | « mentionner l'identifiant commun de l'entreprise sur les factures ou les documents en tenant lieu » | P1 | copie |
| Q8 | 7 ticket de caisse, 145-III | chiffre | PARTIEL | « Lorsqu'il s'agit de vente de produits ou de marchandises par les entreprises à des particuliers » | P1 | copie. **Portée tronquée** : produits et marchandises seulement, pas les travaux ni les services. Le ticket a des mentions minimales. |
| Q8 | 8 TVA facturée due, 119 | chiffre | PARTIEL | « en est personnellement redevable du seul fait de sa facturation » | P1 | copie |
| Q8 | 9 avoirs | principal | PARTIEL | aucune occurrence de « facture d'avoir », « note d'avoir », « facture rectificative » | P1 | copie ; absence constatée sur ces expressions seulement. |
| Q8 | 10 comptabilité électronique, 145-I | chiffre | PARTIEL | « sous format électronique conformément à la législation et à la réglementation en vigueur » | P1 | copie. Alinéa modifié par la LF 2026 (note 1054). |
| Q8 | 11 inventaires, 145-II | chiffre | PARTIEL | « des inventaires détaillés, en quantités et en valeurs » | P1 | copie |
| Q8 | 12 comptabilité TVA, 118-1 | chiffre | PARTIEL | « tenir une comptabilité régulière permettant de déterminer le chiffre d'affaires » | P1 | copie |
| Q8 | 13 conservation 10 ans, 211 | chiffre | PARTIEL | « conserver pendant dix (10) ans au lieu où ils sont imposés, les doubles des factures de vente » | P1 | copie |
| Q8 | 14 support électronique, 211 al. 2 | chiffre | PARTIEL | « doivent conserver les documents comptables précités sur support électronique » | P1 | copie |
| Q8 | 15 perte 15/30 jours, 211 al. 3 | chiffre | PARTIEL | « dans les quinze (15) jours suivant la date à laquelle ils ont constaté ladite perte » | P1 | copie. Lettre recommandée avec accusé de réception (non repris). |
| Q8 | 16 fichier des écritures, 210 | chiffre | PARTIEL | « doivent remettre une copie du fichier des écritures comptables établi selon un format électronique » | P1 | copie |
| Q8 | 17 courriers 10 ans, C. com. 26 | chiffre | CONFIRME | « doivent être classés et conservés pendant dix ans à compter de leur date » | P3 | même durée à l'article 26 de la version arabe 2026 (P2). |
| Q8 | 18 C. com. 19 | chiffre | CONFIRME | « Le commerçant tient une comptabilité conformément aux dispositions de la loi n° 9-88 » | P3 | même renvoi en P2. |
| Q8 | 19 écritures chronologiques, 9-88 art. 1 | chiffre | PARTIEL | « enregistrés chronologiquement, opération par opération et jour par jour » | P4 | copie |
| Q8 | 20 livre-journal, 9-88 art. 2-3 | chiffre | PARTIEL | « centralisées une fois par mois sur le livre-journal et le grand-livre » | P4 | copie |
| Q8 | 21 CA ≤ 2 MDH, 9-88 art. 1 | chiffre | PARTIEL | « les personnes physiques […] peuvent : - procéder à l'enregistrement chronologique et global » | P4 | copie. C'est une **faculté** (« peuvent ») ; les agents d'assurances sont exclus. |
| Q8 | 22 10 ans, 9-88 art. 22 | chiffre | PARTIEL | « Les documents comptables et les pièces justificatives sont conservés pendant dix ans. » | P4 | copie |
| Q8 | 23 encaissement, 95 | chiffre | PARTIEL | « constitué par l'encaissement total ou partiel du prix des marchandises, des travaux ou des services » | P1 | copie |
| Q8 | 24 option débits, 95 al. 2 | chiffre | PARTIEL | « les encaissements partiels et les livraisons effectuées avant l'établissement du débit sont taxables » | P1 | copie |
| Q8 | 25 passage aux débits, 95 al. 3 | chiffre | PARTIEL | « joindre à leur déclaration la liste des clients débiteurs éventuels » | P1 | copie. Les 30 jours courent de l'envoi de la déclaration. |
| Q8 | 26 périodicité, 108 | chiffre | PARTIEL | « atteint ou dépasse un million (1.000.000) de dirhams » | P1 | copie. « sinon trimestrielle » incomplet : saisonniers, activités périodiques ou occasionnelles et nouveaux contribuables sont aussi trimestriels. |
| Q8 | 27 échéance mensuelle, 110 | chiffre | PARTIEL | « celle-ci doit être souscrite avant l'expiration de chaque mois » | P1 | copie |
| Q8 | 28 échéance trimestrielle, 111 | chiffre | PARTIEL | « avant l'expiration du premier mois de chaque trimestre » | P1 | copie |
| Q8 | 29 télédéclaration, 155-I | chiffre | PARTIEL | « à compter du 1er janvier 2017 par toutes les entreprises, selon les modalités fixées par voie règlementaire » | P1 | copie |
| Q8 | 30 contenu déclaration, 112-I | chiffre | PARTIEL | « le montant du chiffre d'affaires taxable par nature d'activité et par taux » | P1 | copie |
| Q8 | 31 relevé de déductions, 112-II | chiffre | PARTIEL | « accompagnée d'un relevé détaillé de déductions […] le mode et les références de paiement » | P1 | copie |
| Q8 | 32 relevé de retenue, 112-II | chiffre | PARTIEL | « doit être accompagnée d'un relevé détaillé de la retenue à la source précitée » | P1 | copie |
| Q8 | 33 acomptes, 95 | chiffre | PARTIEL | « encaissement total ou partiel » ; aucune occurrence de « facture d'acompte » | P1 | copie |
| Q8 | 34 système de facturation, 145-IX | chiffre | PARTIEL | « doivent se doter d'un système informatique de facturation qui répond aux critères techniques » | P1 | copie ; aucune date dans l'article. La LF 2027 touche ce sujet (P6). |
| Q8 | 35 facture électronique LF 2027 | chiffre | PARTIEL | « Son application sera ensuite progressive, selon un seuil de chiffre d'affaires à fixer par voie réglementaire. » | P6 | presse — à confirmer par un professionnel. Manque : ouverture volontaire aux soumis à l'IS, à l'IR professionnel (réel ou simplifié) ou à la TVA ; « Ce critère ne s'applique pas aux fournisseurs de l'État » et collectivités, établissements publics. |
| Q8 | 36 format électronique, 145-I al. 2 | chiffre | PARTIEL | « conformément à la législation et à la réglementation en vigueur » | P1 | copie |
| Q8 | 38 retenue biens d'équipement et travaux, 117-IV | chiffre | PARTIEL | « La validité de l'attestation de régularité fiscale est ramenée de six mois à 90 jours. » | P1, P6 | **Périmé selon la presse que la lane cite.** Le texte 2026 dit bien « depuis moins de six (6) mois » (copie), mais P6 annonce 90 jours. La dispense vise les personnes publiques tenues d'appliquer la réglementation des marchés publics. |
| Q8 | 39 retenue services, 117-V | chiffre | PARTIEL | « retenue à la source, à hauteur de 75% du montant de cette taxe par : » | P1 | copie. **Portée trop large** : 3 catégories de payeurs. Le cas 100 % vaut pour b et c seulement ; entre sociétés, c ne vise que banques, assurances et CA HT ≥ 200 MDH. |
| Q8 | 40 seuils 5 000 / 50 000, 117 | chiffre | PARTIEL | « inférieur ou égal à cinq mille (5 000) dirhams, dans la limite de cinquante mille (50 000) dirhams » | P1 | copie |
| Q8 | 41 versement, 117 | chiffre | PARTIEL | « au cours du mois qui suit celui de chaque paiement » | P1 | copie |
| Q8 | 42 date d'effet 01/07/2024 | chiffre | PARTIEL | « 117 (IV et V) […] sont applicables aux opérations réalisées à compter du 1er juillet 2024 » | P1 | copie |
| Q8 | 43 seuil 2 MDH, 78-1 | chiffre | CONFIRME | « لا تسري أحكام هذا الباب … يقل أو يساوي مليوني (2.000.000) درهم دون احتساب الضريبة » | P2 | |
| Q8 | 44 délais 60/120, 78-2 | chiffre | PARTIEL | « لا يمكن أن يتجاوز مائة وعشرين (120) يوما » puis « مائة وثمانين (180) يوما » par décret | P2 | 60 et 120 exacts. **Dérogation omise** : jusqu'à 180 jours par décret pour certains secteurs. Autres règles omises : établissements publics (constat du service), opérations périodiques (1er du mois suivant). |
| Q8 | 45 date d'émission de la facture, 78-2 | chiffre | CONFIRME | « أقصاه اليوم الأخير من الشهر الذي سلمت فيه السلع أو نفذت فيه الأشغال » | P2 | |
| Q8 | 46 amende, 78-3 | chiffre | CONFIRME | « و في 0,85 % عن كل شهر أو جزء من الشهر الإضافي » | P2 | amende au profit du Trésor ; suspendue pour les factures en litige devant le tribunal. |
| Q8 | 47 déclaration trimestrielle, 78-4 | chiffre | CONFIRME | « قبل نهاية الشهر الموالي لانصرام كل ثلاثة (3) أشهر » | P2 | « لا يعفي عدم وجود فواتير غير مؤداة » : présent. |
| Q8 | 48 détail joint, 78-4 | chiffre | PARTIEL | « مرجع الفاتورة التي لا تتوافق آجال أدائها مع أحكام المادة 78-2 » | P2 | **Portée fausse par omission** : le détail ne liste que les factures hors délai, pas toutes. Les champs demandent l'identité de l'émetteur de la facture : ma lecture est que ce sont les factures **dues à des fournisseurs** (achats), pas les ventes. À confirmer par un professionnel. |
| Q8 | 49 visa, 78-4 | chiffre | CONFIRME | « خبير محاسبي أو محاسب معتمد … يقل عن خمسين مليون (50.000.000) درهم » | P2 | |
| Q8 | 50 dates d'entrée | chiffre | CONFIRME | « أن يقدموا سنويا للإدارة … برسم سنتي 2024 و2025 » (notes p. 27) | P2 | 50 / 10 / 2 MDH et 01/04/2025, 01/04/2026 : identiques. |
| Q8 | A1 CGI lu = édition 2026 | principal | CONFIRME | « tel que modifié et complété 2026 » | P1 | La partie « BO 7568 bis du 11/12/2026 » vient d'un extrait : non vérifiée. |
| Q8 | A2 copie casainvest, 765 p., 30/12/2025 ; annonce DGI 31/12/2025 | principal | CONFIRME | métadonnées : 765 pages, créé le 30/12/2025 ; maroc.ma daté du 31/12/2025 | P1, P5 | |
| Q8 | A3 loi 9-88 non officielle | principal | CONFIRME | « http://www.cabinetbassamat.com » en pied de page | P4 | |
| Q8 | C1 contre-argument | principal | PARTIEL | « doivent se doter d'un système informatique de facturation » (145-IX) | P1 | « un ERP […] n'a qu'à fournir des factures conformes et les données de paiement » oublie 145-IX : l'outil qui émet les factures est visé par des critères techniques. « Aucun format d'export imposé » : non contredit par les articles relus. |
| Q8 | E1 colonnes d'export | principal | PARTIEL | « le montant du chiffre d'affaires taxable par nature d'activité et par taux » | P1, P2 | Appuis sur copie du CGI. La retenue dépend de 117-IV/V (voir 38-39). Le relevé 112-II vise bien les achats. |

## Décompte

| fichier | type | CONFIRME | PARTIEL | FAUX | ILLISIBLE | SANS-SOURCE | total |
|---|---|---|---|---|---|---|---|
| T3-Q8 | chiffre | 8 | 40 | 0 | 0 | 0 | 48 |
| T3-Q8 | principal | 3 | 3 | 0 | 0 | 0 | 6 |
| **total** | | **11** | **43** | **0** | **0** | **0** | **54** |

La plupart des PARTIEL viennent de la règle du brief (texte lu sur une copie non officielle), la phrase étant bien présente.
Écarts de fond : lignes 7, 21, 26, 35, 38, 39, 44, 48, C1.

## Points à corriger dans la lane

1. **38 (117-IV)** : « Selon la presse (le360, 25/12/2026), la LF 2027 ramène la validité de l'attestation de régularité fiscale de six
   mois à 90 jours ; le texte 2026 disait six mois. À vérifier au BO. » La presse annonce aussi que l'excédent de TVA retenue sur la taxe due
   devient restituable au fournisseur.
2. **48 (78-4)** : « Le détail joint liste les factures dont le paiement ne respecte pas 78-2 (et signale les litiges). » Ajouter, comme
   lecture à confirmer : il porte sur les factures de fournisseurs. Ne pas en tirer des colonnes d'export de ventes, ni la phrase
   « Nouveau : … déclaration » sans cette précision.
3. **39 (117-V)** : « 75 % par l'État et les organismes publics ; 75 % ou 100 % par les personnes morales privées et les personnes au réel
   seulement quand le prestataire est une personne physique ; 75 % ou 100 % sur les prestataires personnes morales seulement par
   banques, assurances et entreprises au CA HT ≥ 200 MDH. » (texte 2026, copie)
4. **7 (ticket de caisse)** : « pour la vente de produits ou de marchandises par une entreprise à un particulier ; le texte ne le dit pas
   pour les travaux ou la pose ».
5. **44 (78-2)** : ajouter « sauf dérogation sectorielle par décret, jusqu'à 180 jours ».
6. **C1** : ajouter que 145-IX impose un système de facturation répondant à des critères techniques de l'administration, ce qui peut
   concerner l'ERP qui émet les factures.
7. **21, 26, 35** : « peuvent » (faculté) ; autres cas trimestriels ; publics visés par la facture électronique volontaire.
8. **En-tête et statuts** : nommer la LF n° 50-25 comme dernière loi intégrée ; remplacer « officiel » par « copie non officielle » sur
   toutes les lignes P1 ; harmoniser les pages (le numéro imprimé vaut la page du PDF + 1 : les lignes mélangent les deux).

## Échantillon
Pas d'échantillon de type 3 : tous les points ont été rouverts (consigne de mission). Règle « un sur cinq » sans objet.

## Sources refusées
- www.tax.gov.ma : HTTP 503, deux essais (aucun CGI lu sur un hôte officiel).
- www.finances.gov.ma (BO_7568-bis_Fr.pdf) : sans réponse en 30 s, un essai. La LF 2027 reste non lue au texte officiel.

## Textes adressés aux agents
Aucun relevé.
