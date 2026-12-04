# Preuves dues des lots précédents — plan de rejeu (tâches ACAL « code livré, preuve en direct due »)

Inventaire en lecture seule, produit par script (`python`) sur `docs/plans/*.md` à la date du 2026-12-04. La surface et le montage sont déduits du titre et du champ « Preuve en direct » de chaque ligne par mots-clés : classement heuristique, à relire avant de jouer un lot. Aucun montant ni nom de client.

## (a) Comptes

- Lignes `- [BLOCKED…] ACAL…` dans `docs/plans/*.md` : 596 ; dont motif « code livré » ou « déjà présent » : **587** (les 9 autres sont des BLOCKED de décision ou de cause non confirmée, hors périmètre).
- Par fichier de plan : CALEPINAGE 551, DEVIS 11, CHANTIERS 6, DEPLOY 4, MOTEUR 4, TRANSVERSE 4, STOCK 3, GENERATEUR 2, PARAMETRES 2
- Par date de livraison : 2026-11-26 96, 2026-11-25 23, 2026-11-24 24, 2026-11-23 154, 2026-11-22 176, 2026-11-21 111, 2026-11-20 3
- Par surface : atelier-resultats 160, atelier-panneaux 85, atelier-autre 64, pdf-calepinage 60, atelier-electrique 45, atelier-toit 41, atelier-expert 36, autre 30, atelier-documents 26, api 26, fiche-lead 6, site-public 2, page-publique 2, pdf-devis 2, generateur 2
- Par montage (une tâche peut en cumuler plusieurs) : calepinage-simule 47, telephone 26, sombre 22, ecriture-catalogue/societe 22, pompage 17, batterie 16, 2-pans 11, niveau-15 8, vrai-iphone 2, commerce-industrie 2, production-env 1
- Impossibles sur la pile (surface ou montage) : 13 tâches — vrai iPhone 2, site public 2, production 1, niveau 15 8
- Déjà rejouées (id dans un `couvre` ou verdict autre que NON-JOUEE dans une trace) : 2 ; dont `couvre` 0. Citées dans une trace sans verdict de tableau : 4. Rejouées en trace mais NON-JOUEE : 1. Déjà dans la liste du lot 10 `preuves-a-jouer.md` (prévues, non rejouées) : 28.
- Probablement périmées / doublons (une tâche plus récente dit « Reprise d'ACALxxx » ou « remplace ACALxxx » sur cet id) : 33. Exclues des lots, listées plus bas.
- À jouer : 539 tâches en **64 lots P1…P64** (hors pile, déjà rejouées et périmées retirées).

Avertissements : (1) « Reprise d'ACALn » prête à deux lectures (n est refaite parce que mal livrée, ou n est absorbée) : la liste est à confirmer par lecture, pas à supprimer. (2) `iPhone 13 WebKit` (émulation) reste jouable sur la pile ; seuls les textes disant « vrai iPhone » sont classés impossibles. (3) Quelques lots font 5 à 7 tâches (montages rares non fusionnables sans mélanger les surfaces). (4) Les ids notés `couvre` ont un verdict FAIL possible : lire le fichier d'acceptation avant de les compter comme prouvés.

## (b) Lots de rejeu (les livraisons les plus récentes d'abord)

**P1** — surface : atelier-resultats ; montage : standard ; livraisons 2026-11-26 ; 10 tâches
ACAL2048 ACAL1965 ACAL1930 ACAL1821 ACAL1742 ACAL1736 ACAL1728 ACAL1663 ACAL1654 ACAL1649

**P2** — surface : pdf-calepinage ; montage : standard ; livraisons 2026-11-26 ; 9 tâches
ACAL1935 ACAL1931 ACAL1928 ACAL1744 ACAL1723 ACAL1721 ACAL1718 ACAL1713 ACAL1660

**P3** — surface : api ; montage : standard ; livraisons 2026-11-26 ; 7 tâches
ACAL1969 ACAL1963 ACAL1962 ACAL1960 ACAL1947 ACAL1929 ACAL1927

**P4** — surface : atelier-electrique ; montage : standard ; livraisons 2026-11-26 ; 9 tâches
ACAL1938 ACAL1743 ACAL1662 ACAL1648 ACAL1639 ACAL1551 ACAL1317 ACAL1253 ACAL1251

**P5** — surface : atelier-autre ; montage : standard ; livraisons 2026-11-26 à 2026-11-25 ; 9 tâches
ACAL1948 ACAL1747 ACAL1741 ACAL1740 ACAL1733 ACAL1623 ACAL1548 ACAL1319 ACAL2047

**P6** — surface : surfaces diverses (même pile) ; montage : montages divers ; livraisons 2026-11-26 à 2026-11-25 ; 10 tâches
ACAL1816 ACAL1717 ACAL1624 ACAL1534 ACAL1318 ACAL1268 ACAL1222 ACAL1218 ACAL2024 ACAL2023

**P7** — surface : atelier-resultats ; montage : standard ; livraisons 2026-11-26 à 2026-11-25 ; 10 tâches
ACAL1637 ACAL1621 ACAL1613 ACAL1332 ACAL1252 ACAL2045 ACAL2044 ACAL2026 ACAL2018 ACAL2015

**P8** — surface : atelier-panneaux ; montage : standard ; livraisons 2026-11-26 à 2026-11-24 ; 9 tâches
ACAL1979 ACAL1749 ACAL1642 ACAL1531 ACAL1425 ACAL1415 ACAL1439 ACAL2032 ACAL2011

**P9** — surface : api ; montage : standard ; livraisons 2026-11-26 à 2026-11-23 ; 7 tâches
ACAL1750 ACAL1627 ACAL1625 ACAL1600 ACAL1507 ACAL1967 ACAL1955

**P10** — surface : atelier-autre ; montage : telephone ; livraisons 2026-11-26 à 2026-11-23 ; 6 tâches
ACAL1974 ACAL1949 ACAL1272 ACAL1837 ACAL1836 ACAL1812

**P11** — surface : atelier-expert ; montage : standard ; livraisons 2026-11-26 à 2026-11-23 ; 10 tâches
ACAL1754 ACAL1746 ACAL1518 ACAL1511 ACAL1509 ACAL1523 ACAL2030 ACAL1985 ACAL1612 ACAL1544

**P12** — surface : pdf-calepinage ; montage : standard ; livraisons 2026-11-26 à 2026-11-23 ; 9 tâches
ACAL1656 ACAL1636 ACAL1635 ACAL1626 ACAL1221 ACAL1726 ACAL1912 ACAL1755 ACAL1712

**P13** — surface : atelier-toit ; montage : standard ; livraisons 2026-11-26 à 2026-11-23 ; 8 tâches
ACAL1922 ACAL1729 ACAL1447 ACAL1446 ACAL1924 ACAL1817 ACAL1904 ACAL1827

**P14** — surface : atelier-documents ; montage : standard ; livraisons 2026-11-26 à 2026-11-23 ; 8 tâches
ACAL1983 ACAL1971 ACAL2016 ACAL1834 ACAL1725 ACAL1958 ACAL1954 ACAL1727

**P15** — surface : atelier-panneaux ; montage : montages divers: 2-pans/calepinage-simule/ecriture-catalogue/societe/pompage/sombre/telephone ; livraisons 2026-11-26 à 2026-11-22 ; 8 tâches
ACAL1970 ACAL1669 ACAL1839 ACAL1818 ACAL1807 ACAL1671 ACAL820 ACAL815

**P16** — surface : autre ; montage : standard ; livraisons 2026-11-26 à 2026-11-22 ; 9 tâches
ACAL1640 ACAL1434 ACAL2021 ACAL1275 ACAL1351 ACAL1287 ACAL962 ACAL903 ACAL828

**P17** — surface : atelier-resultats ; montage : sombre ; livraisons 2026-11-26 à 2026-11-22 ; 9 tâches
ACAL1941 ACAL2042 ACAL1977 ACAL1976 ACAL1801 ACAL1800 ACAL1445 ACAL1408 ACAL1305

**P18** — surface : autre ; montage : montages divers: batterie/calepinage-simule/ecriture-catalogue/societe/pompage/sombre/telephone ; livraisons 2026-11-26 à 2026-11-22 ; 6 tâches
ACAL1444 ACAL1353 ACAL1172 ACAL877 ACAL865 ACAL817

**P19** — surface : atelier-resultats ; montage : calepinage-simule ; livraisons 2026-11-26 à 2026-11-22 ; 7 tâches
ACAL1715 ACAL2043 ACAL987 ACAL840 ACAL835 ACAL764 ACAL754

**P20** — surface : atelier-resultats ; montage : ecriture-catalogue/societe ; livraisons 2026-11-26 à 2026-11-21 ; 9 tâches
ACAL1647 ACAL1968 ACAL1349 ACAL979 ACAL913 ACAL731 ACAL716 ACAL704 ACAL698

**P21** — surface : atelier-autre ; montage : standard ; livraisons 2026-11-25 à 2026-11-23 ; 9 tâches
ACAL2025 ACAL2012 ACAL1739 ACAL1838 ACAL1826 ACAL1806 ACAL1908 ACAL1833 ACAL1549

**P22** — surface : surfaces diverses (même pile) ; montage : montages divers ; livraisons 2026-11-25 à 2026-11-23 ; 10 tâches
ACAL2020 ACAL2019 ACAL2013 ACAL1216 ACAL1802 ACAL1622 ACAL1617 ACAL1527 ACAL1443 ACAL1442

**P23** — surface : atelier-electrique ; montage : standard ; livraisons 2026-11-25 à 2026-11-23 ; 9 tâches
ACAL2017 ACAL2014 ACAL1984 ACAL1944 ACAL1953 ACAL1830 ACAL1804 ACAL1704 ACAL1550

**P24** — surface : atelier-panneaux ; montage : standard ; livraisons 2026-11-24 à 2026-11-23 ; 9 tâches
ACAL1981 ACAL1920 ACAL1835 ACAL1986 ACAL1902 ACAL1901 ACAL1829 ACAL1607 ACAL1542

**P25** — surface : atelier-resultats ; montage : standard ; livraisons 2026-11-24 à 2026-11-23 ; 10 tâches
ACAL2033 ACAL1820 ACAL1987 ACAL1956 ACAL1952 ACAL1951 ACAL1913 ACAL1909 ACAL1905 ACAL1903

**P26** — surface : atelier-toit ; montage : montages divers: 2-pans/calepinage-simule/commerce-industrie/ecriture-catalogue/societe/pompage/sombre/telephone ; livraisons 2026-11-24 à 2026-11-21 ; 9 tâches
ACAL1814 ACAL1906 ACAL1441 ACAL1411 ACAL1345 ACAL807 ACAL744 ACAL895 ACAL499

**P27** — surface : pdf-calepinage ; montage : calepinage-simule ; livraisons 2026-11-24 à 2026-11-21 ; 7 tâches
ACAL2037 ACAL1910 ACAL1702 ACAL751 ACAL832 ACAL760 ACAL756

**P28** — surface : atelier-resultats ; montage : standard ; livraisons 2026-11-23 ; 10 tâches
ACAL1900 ACAL1840 ACAL1832 ACAL1803 ACAL1708 ACAL1672 ACAL1651 ACAL1619 ACAL1618 ACAL1611

**P29** — surface : atelier-resultats ; montage : standard ; livraisons 2026-11-23 ; 10 tâches
ACAL1610 ACAL1602 ACAL1514 ACAL1505 ACAL1501 ACAL1418 ACAL1417 ACAL1407 ACAL1321 ACAL746

**P30** — surface : atelier-panneaux ; montage : standard ; livraisons 2026-11-23 ; 9 tâches
ACAL1536 ACAL1533 ACAL1526 ACAL1520 ACAL1515 ACAL1504 ACAL1503 ACAL1432 ACAL1412

**P31** — surface : atelier-toit ; montage : standard ; livraisons 2026-11-23 ; 8 tâches
ACAL1431 ACAL1429 ACAL1428 ACAL1423 ACAL1422 ACAL1419 ACAL1410 ACAL1344

**P32** — surface : atelier-expert ; montage : standard ; livraisons 2026-11-23 ; 10 tâches
ACAL1530 ACAL1529 ACAL1528 ACAL1525 ACAL1519 ACAL1512 ACAL1438 ACAL1433 ACAL1421 ACAL1420

**P33** — surface : atelier-autre ; montage : telephone ; livraisons 2026-11-23 à 2026-11-22 ; 5 tâches
ACAL1811 ACAL1810 ACAL1809 ACAL1348 ACAL1314

**P34** — surface : atelier-documents ; montage : standard ; livraisons 2026-11-23 à 2026-11-22 ; 8 tâches
ACAL1705 ACAL1703 ACAL1543 ACAL1506 ACAL1342 ACAL1323 ACAL1306 ACAL1304

**P35** — surface : atelier-autre ; montage : standard ; livraisons 2026-11-23 à 2026-11-22 ; 9 tâches
ACAL1541 ACAL1535 ACAL1424 ACAL1343 ACAL1247 ACAL1246 ACAL1006 ACAL967 ACAL963

**P36** — surface : atelier-electrique ; montage : standard ; livraisons 2026-11-23 à 2026-11-22 ; 9 tâches
ACAL1547 ACAL1540 ACAL1538 ACAL1537 ACAL1516 ACAL1310 ACAL1188 ACAL1028 ACAL885

**P37** — surface : atelier-toit ; montage : standard ; livraisons 2026-11-23 à 2026-11-22 ; 8 tâches
ACAL1341 ACAL1336 ACAL1328 ACAL1249 ACAL1291 ACAL1290 ACAL981 ACAL863

**P38** — surface : atelier-panneaux ; montage : standard ; livraisons 2026-11-23 à 2026-11-22 ; 9 tâches
ACAL1409 ACAL1403 ACAL1280 ACAL1311 ACAL1292 ACAL1285 ACAL1282 ACAL1281 ACAL1032

**P39** — surface : pdf-calepinage ; montage : standard ; livraisons 2026-11-23 à 2026-11-22 ; 9 tâches
ACAL1606 ACAL1337 ACAL1322 ACAL1315 ACAL1307 ACAL1301 ACAL1008 ACAL912 ACAL889

**P40** — surface : api ; montage : standard ; livraisons 2026-11-23 à 2026-11-21 ; 7 tâches
ACAL1950 ACAL1553 ACAL1333 ACAL1309 ACAL1173 ACAL934 ACAL594

**P41** — surface : atelier-resultats ; montage : batterie ; livraisons 2026-11-23 à 2026-11-21 ; 8 tâches
ACAL1911 ACAL1604 ACAL970 ACAL875 ACAL796 ACAL788 ACAL761 ACAL447

**P42** — surface : surfaces diverses (même pile) ; montage : montages divers ; livraisons 2026-11-23 à 2026-11-21 ; 10 tâches
ACAL1430 ACAL1427 ACAL1312 ACAL1202 ACAL1196 ACAL906 ACAL792 ACAL790 ACAL780 ACAL1004

**P43** — surface : atelier-expert ; montage : standard ; livraisons 2026-11-23 à 2026-11-21 ; 9 tâches
ACAL1406 ACAL1405 ACAL1404 ACAL1284 ACAL1283 ACAL847 ACAL737 ACAL707 ACAL600

**P44** — surface : atelier-autre ; montage : montages divers: batterie/calepinage-simule/ecriture-catalogue/societe/pompage/sombre ; livraisons 2026-11-23 à 2026-11-20 ; 9 tâches
ACAL1267 ACAL969 ACAL821 ACAL802 ACAL800 ACAL755 ACAL702 ACAL699 ACAL404

**P45** — surface : atelier-resultats ; montage : standard ; livraisons 2026-11-22 ; 10 tâches
ACAL1303 ACAL1302 ACAL995 ACAL994 ACAL993 ACAL980 ACAL925 ACAL922 ACAL884 ACAL876

**P46** — surface : atelier-resultats ; montage : standard ; livraisons 2026-11-22 ; 10 tâches
ACAL873 ACAL861 ACAL853 ACAL852 ACAL851 ACAL837 ACAL781 ACAL774 ACAL752 ACAL738

**P47** — surface : atelier-panneaux ; montage : standard ; livraisons 2026-11-22 ; 9 tâches
ACAL972 ACAL968 ACAL956 ACAL938 ACAL918 ACAL916 ACAL891 ACAL869 ACAL864

**P48** — surface : atelier-autre ; montage : standard ; livraisons 2026-11-22 ; 9 tâches
ACAL949 ACAL946 ACAL893 ACAL879 ACAL872 ACAL871 ACAL813 ACAL730 ACAL719

**P49** — surface : atelier-documents ; montage : standard ; livraisons 2026-11-22 à 2026-11-21 ; 7 tâches
ACAL1171 ACAL878 ACAL868 ACAL867 ACAL859 ACAL858 ACAL942

**P50** — surface : atelier-resultats ; montage : standard ; livraisons 2026-11-22 à 2026-11-21 ; 10 tâches
ACAL729 ACAL723 ACAL722 ACAL721 ACAL578 ACAL504 ACAL497 ACAL496 ACAL964 ACAL890

**P51** — surface : atelier-electrique ; montage : standard ; livraisons 2026-11-22 à 2026-11-21 ; 8 tâches
ACAL874 ACAL725 ACAL724 ACAL678 ACAL664 ACAL642 ACAL959 ACAL593

**P52** — surface : atelier-panneaux ; montage : standard ; livraisons 2026-11-22 à 2026-11-21 ; 9 tâches
ACAL733 ACAL569 ACAL566 ACAL529 ACAL511 ACAL495 ACAL1194 ACAL961 ACAL709

**P53** — surface : pdf-calepinage ; montage : standard ; livraisons 2026-11-22 à 2026-11-21 ; 7 tâches
ACAL773 ACAL772 ACAL726 ACAL580 ACAL866 ACAL732 ACAL643

**P54** — surface : atelier-toit ; montage : standard ; livraisons 2026-11-22 à 2026-11-21 ; 8 tâches
ACAL860 ACAL767 ACAL577 ACAL492 ACAL533 ACAL527 ACAL508 ACAL498

**P55** — surface : autre ; montage : standard ; livraisons 2026-11-22 à 2026-11-21 ; 9 tâches
ACAL668 ACAL667 ACAL663 ACAL598 ACAL911 ACAL902 ACAL670 ACAL636 ACAL571

**P56** — surface : atelier-panneaux ; montage : montages divers: 2-pans/calepinage-simule/ecriture-catalogue/societe/pompage/sombre/telephone ; livraisons 2026-11-22 à 2026-11-21 ; 7 tâches
ACAL811 ACAL714 ACAL595 ACAL562 ACAL546 ACAL515 ACAL432

**P57** — surface : autre ; montage : montages divers: batterie/calepinage-simule/ecriture-catalogue/societe/pompage/sombre/telephone ; livraisons 2026-11-22 à 2026-11-21 ; 5 tâches
ACAL589 ACAL977 ACAL901 ACAL669 ACAL597

**P58** — surface : atelier-resultats ; montage : calepinage-simule ; livraisons 2026-11-22 à 2026-11-21 ; 7 tâches
ACAL735 ACAL710 ACAL703 ACAL696 ACAL693 ACAL692 ACAL547

**P59** — surface : atelier-resultats ; montage : standard ; livraisons 2026-11-21 ; 10 tâches
ACAL883 ACAL779 ACAL748 ACAL728 ACAL717 ACAL705 ACAL700 ACAL686 ACAL502 ACAL501

**P60** — surface : atelier-panneaux ; montage : standard ; livraisons 2026-11-21 ; 8 tâches
ACAL579 ACAL572 ACAL549 ACAL520 ACAL510 ACAL506 ACAL466 ACAL435

**P61** — surface : pdf-calepinage ; montage : calepinage-simule ; livraisons 2026-11-21 ; 6 tâches
ACAL708 ACAL706 ACAL697 ACAL694 ACAL591 ACAL590

**P62** — surface : atelier-autre ; montage : standard ; livraisons 2026-11-21 ; 5 tâches
ACAL948 ACAL736 ACAL701 ACAL561 ACAL509

**P63** — surface : surfaces diverses (même pile) ; montage : montages divers ; livraisons 2026-11-21 à 2026-11-20 ; 9 tâches
ACAL834 ACAL831 ACAL757 ACAL712 ACAL711 ACAL592 ACAL588 ACAL442 ACAL384

**P64** — surface : atelier-resultats ; montage : standard ; livraisons 2026-11-21 à 2026-11-20 ; 7 tâches
ACAL500 ACAL493 ACAL470 ACAL458 ACAL449 ACAL436 ACAL385

### Hors pile (non jouables ici)

ACAL521(vrai iPhone) ACAL1313(vrai iPhone) ACAL1340(site public) ACAL1751(production) ACAL2022(site public) ACAL927(niveau 15) ACAL999(niveau 15) ACAL1195(niveau 15) ACAL1000(niveau 15) ACAL1201(niveau 15) ACAL1203(niveau 15) ACAL1033(niveau 15) ACAL973(niveau 15)

### Déjà rejouées (non reprises dans les lots)

ACAL1331[oui:trace DEFAUT prévue lot10] ACAL1448[oui:trace DEFAUT prévue lot10]

### Probablement périmées (non reprises dans les lots)

ACAL423[reprise par ACAL1818] ACAL428[reprise par ACAL1823] ACAL429[reprise par ACAL1823] ACAL434[reprise par ACAL1820] ACAL437[reprise par ACAL1822] ACAL441[reprise par ACAL1821] ACAL607[reprise par ACAL1513] ACAL610[reprise par ACAL1511] ACAL935[reprise par ACAL1535] ACAL551[reprise par ACAL1529] ACAL552[reprise par ACAL1533] ACAL553[reprise par ACAL1528] ACAL554[reprise par ACAL1527] ACAL565[reprise par ACAL1534] ACAL568[reprise par ACAL1531] ACAL574[reprise par ACAL1524] ACAL584[reprise par ACAL1521] ACAL585[reprise par ACAL1523] ACAL619[reprise par ACAL1544] ACAL627[reprise par ACAL1545] ACAL628[reprise par ACAL1546] ACAL647[reprise par ACAL1509] ACAL675[reprise par ACAL1550,ACAL1551] ACAL687[reprise par ACAL1512] ACAL824[reprise par ACAL1548] ACAL957[reprise par ACAL1819] ACAL974[reprise par ACAL1549] ACAL1295[reprise par ACAL1514] ACAL1296[reprise par ACAL1532] ACAL1297[reprise par ACAL1515] ACAL1298[reprise par ACAL1532] ACAL1299[reprise par ACAL1516] ACAL1300[reprise par ACAL1543]

## (c) Tableau complet

| id | plan | date | surface | montage | déjà rejouée ? | périmée ? | lot |
|---|---|---|---|---|---|---|---|
| ACAL2048 | CALEPINAGE | 2026-11-26 | atelier-resultats | standard | non | non | P1 |
| ACAL1983 | CALEPINAGE | 2026-11-26 | atelier-documents | standard | non | non | P14 |
| ACAL1979 | CALEPINAGE | 2026-11-26 | atelier-panneaux | standard | non | non | P8 |
| ACAL1974 | CALEPINAGE | 2026-11-26 | atelier-autre | telephone | non | non | P10 |
| ACAL1971 | CALEPINAGE | 2026-11-26 | atelier-documents | standard | non | non | P14 |
| ACAL1970 | CALEPINAGE | 2026-11-26 | atelier-panneaux | 2-pans | non | non | P15 |
| ACAL1969 | CALEPINAGE | 2026-11-26 | api | standard | non | non | P3 |
| ACAL1965 | CALEPINAGE | 2026-11-26 | atelier-resultats | standard | non | non | P1 |
| ACAL1963 | CALEPINAGE | 2026-11-26 | api | standard | non | non | P3 |
| ACAL1962 | CALEPINAGE | 2026-11-26 | api | standard | non | non | P3 |
| ACAL1960 | CALEPINAGE | 2026-11-26 | api | standard | non | non | P3 |
| ACAL1949 | CALEPINAGE | 2026-11-26 | atelier-autre | telephone | non | non | P10 |
| ACAL1948 | CALEPINAGE | 2026-11-26 | atelier-autre | standard | non | non | P5 |
| ACAL1947 | CALEPINAGE | 2026-11-26 | api | standard | non | non | P3 |
| ACAL1941 | CALEPINAGE | 2026-11-26 | atelier-resultats | telephone, sombre | non | non | P17 |
| ACAL1938 | CALEPINAGE | 2026-11-26 | atelier-electrique | standard | non | non | P4 |
| ACAL1935 | CALEPINAGE | 2026-11-26 | pdf-calepinage | standard | non | non | P2 |
| ACAL1931 | CALEPINAGE | 2026-11-26 | pdf-calepinage | standard | non | non | P2 |
| ACAL1930 | CALEPINAGE | 2026-11-26 | atelier-resultats | standard | non | non | P1 |
| ACAL1929 | CALEPINAGE | 2026-11-26 | api | standard | non | non | P3 |
| ACAL1928 | CALEPINAGE | 2026-11-26 | pdf-calepinage | standard | non | non | P2 |
| ACAL1927 | CALEPINAGE | 2026-11-26 | api | standard | non | non | P3 |
| ACAL1922 | CALEPINAGE | 2026-11-26 | atelier-toit | standard | non | non | P13 |
| ACAL1821 | CALEPINAGE | 2026-11-26 | atelier-resultats | standard | non | non | P1 |
| ACAL1816 | CALEPINAGE | 2026-11-26 | atelier-resultats | telephone | non | non | P6 |
| ACAL1754 | CALEPINAGE | 2026-11-26 | atelier-expert | standard | non | non | P11 |
| ACAL1751 | CALEPINAGE | 2026-11-26 | atelier-resultats | production-env | non | non | hors pile |
| ACAL1750 | CALEPINAGE | 2026-11-26 | api | standard | non | non | P9 |
| ACAL1749 | CALEPINAGE | 2026-11-26 | atelier-panneaux | standard | non | non | P8 |
| ACAL1747 | CALEPINAGE | 2026-11-26 | atelier-autre | standard | non | non | P5 |
| ACAL1746 | CALEPINAGE | 2026-11-26 | atelier-expert | standard | non | non | P11 |
| ACAL1744 | CALEPINAGE | 2026-11-26 | pdf-calepinage | standard | non | non | P2 |
| ACAL1743 | CALEPINAGE | 2026-11-26 | atelier-electrique | standard | non | non | P4 |
| ACAL1742 | CALEPINAGE | 2026-11-26 | atelier-resultats | standard | non | non | P1 |
| ACAL1741 | CALEPINAGE | 2026-11-26 | atelier-autre | standard | non | non | P5 |
| ACAL1740 | CALEPINAGE | 2026-11-26 | atelier-autre | standard | non | non | P5 |
| ACAL1736 | CALEPINAGE | 2026-11-26 | atelier-resultats | standard | non | non | P1 |
| ACAL1733 | CALEPINAGE | 2026-11-26 | atelier-autre | standard | non | non | P5 |
| ACAL1729 | CALEPINAGE | 2026-11-26 | atelier-toit | standard | non | non | P13 |
| ACAL1728 | CALEPINAGE | 2026-11-26 | atelier-resultats | standard | non | non | P1 |
| ACAL1723 | CALEPINAGE | 2026-11-26 | pdf-calepinage | standard | non | non | P2 |
| ACAL1721 | CALEPINAGE | 2026-11-26 | pdf-calepinage | standard | non | non | P2 |
| ACAL1718 | CALEPINAGE | 2026-11-26 | pdf-calepinage | standard | non | non | P2 |
| ACAL1717 | CALEPINAGE | 2026-11-26 | pdf-calepinage | 2-pans | non | non | P6 |
| ACAL1715 | CALEPINAGE | 2026-11-26 | atelier-resultats | calepinage-simule | non | non | P19 |
| ACAL1713 | CALEPINAGE | 2026-11-26 | pdf-calepinage | standard | non | non | P2 |
| ACAL1669 | CALEPINAGE | 2026-11-26 | atelier-panneaux | pompage | non | non | P15 |
| ACAL1663 | CALEPINAGE | 2026-11-26 | atelier-resultats | standard | non | non | P1 |
| ACAL1662 | CALEPINAGE | 2026-11-26 | atelier-electrique | standard | non | non | P4 |
| ACAL1660 | CALEPINAGE | 2026-11-26 | pdf-calepinage | standard | non | non | P2 |
| ACAL1656 | CALEPINAGE | 2026-11-26 | pdf-calepinage | standard | non | non | P12 |
| ACAL1654 | CALEPINAGE | 2026-11-26 | atelier-resultats | standard | non | non | P1 |
| ACAL1649 | CALEPINAGE | 2026-11-26 | atelier-resultats | standard | non | non | P1 |
| ACAL1648 | CALEPINAGE | 2026-11-26 | atelier-electrique | standard | non | non | P4 |
| ACAL1647 | CALEPINAGE | 2026-11-26 | atelier-resultats | ecriture-catalogue/societe | non | non | P20 |
| ACAL1642 | CALEPINAGE | 2026-11-26 | atelier-panneaux | standard | non | non | P8 |
| ACAL1640 | CALEPINAGE | 2026-11-26 | autre | standard | non | non | P16 |
| ACAL1639 | CALEPINAGE | 2026-11-26 | atelier-electrique | standard | non | non | P4 |
| ACAL1637 | CALEPINAGE | 2026-11-26 | atelier-resultats | standard | non | non | P7 |
| ACAL1636 | CALEPINAGE | 2026-11-26 | pdf-calepinage | standard | non | non | P12 |
| ACAL1635 | CALEPINAGE | 2026-11-26 | pdf-calepinage | standard | non | non | P12 |
| ACAL1627 | CALEPINAGE | 2026-11-26 | api | standard | non | non | P9 |
| ACAL1626 | CALEPINAGE | 2026-11-26 | pdf-calepinage | standard | non | non | P12 |
| ACAL1625 | CALEPINAGE | 2026-11-26 | api | standard | non | non | P9 |
| ACAL1624 | CALEPINAGE | 2026-11-26 | api | ecriture-catalogue/societe | non | non | P6 |
| ACAL1623 | CALEPINAGE | 2026-11-26 | atelier-autre | standard | non | non | P5 |
| ACAL1621 | CALEPINAGE | 2026-11-26 | atelier-resultats | standard | non | non | P7 |
| ACAL1613 | CALEPINAGE | 2026-11-26 | atelier-resultats | standard | non | non | P7 |
| ACAL1600 | CALEPINAGE | 2026-11-26 | api | standard | non | non | P9 |
| ACAL1551 | CALEPINAGE | 2026-11-26 | atelier-electrique | standard | non | non | P4 |
| ACAL1548 | CALEPINAGE | 2026-11-26 | atelier-autre | standard | non | non | P5 |
| ACAL1534 | CALEPINAGE | 2026-11-26 | pdf-calepinage | ecriture-catalogue/societe | non | non | P6 |
| ACAL1531 | CALEPINAGE | 2026-11-26 | atelier-panneaux | standard | non | non | P8 |
| ACAL1518 | CALEPINAGE | 2026-11-26 | atelier-expert | standard | non | non | P11 |
| ACAL1511 | CALEPINAGE | 2026-11-26 | atelier-expert | standard | non | non | P11 |
| ACAL1509 | CALEPINAGE | 2026-11-26 | atelier-expert | standard | non | non | P11 |
| ACAL1507 | CALEPINAGE | 2026-11-26 | api | standard | non | non | P9 |
| ACAL1447 | CALEPINAGE | 2026-11-26 | atelier-toit | standard | non | non | P13 |
| ACAL1446 | CALEPINAGE | 2026-11-26 | atelier-toit | standard | non | non | P13 |
| ACAL1444 | CALEPINAGE | 2026-11-26 | autre | sombre | non | non | P18 |
| ACAL1434 | CALEPINAGE | 2026-11-26 | autre | standard | non | non | P16 |
| ACAL1425 | CALEPINAGE | 2026-11-26 | atelier-panneaux | standard | non | non | P8 |
| ACAL1415 | CALEPINAGE | 2026-11-26 | atelier-panneaux | standard | non | non | P8 |
| ACAL1353 | CALEPINAGE | 2026-11-26 | autre | telephone | non | non | P18 |
| ACAL1332 | CALEPINAGE | 2026-11-26 | atelier-resultats | standard | non | non | P7 |
| ACAL1319 | CALEPINAGE | 2026-11-26 | atelier-autre | standard | non | non | P5 |
| ACAL1318 | CALEPINAGE | 2026-11-26 | atelier-electrique | ecriture-catalogue/societe | non | non | P6 |
| ACAL1317 | CALEPINAGE | 2026-11-26 | atelier-electrique | standard | non | non | P4 |
| ACAL1272 | CALEPINAGE | 2026-11-26 | atelier-autre | telephone | non | non | P10 |
| ACAL1268 | CALEPINAGE | 2026-11-26 | atelier-resultats | pompage | non | non | P6 |
| ACAL1253 | CALEPINAGE | 2026-11-26 | atelier-electrique | standard | non | non | P4 |
| ACAL1252 | CALEPINAGE | 2026-11-26 | atelier-resultats | standard | non | non | P7 |
| ACAL1251 | CALEPINAGE | 2026-11-26 | atelier-electrique | standard | non | non | P4 |
| ACAL1222 | DEVIS | 2026-11-26 | pdf-devis | standard | non | non | P6 |
| ACAL1221 | MOTEUR | 2026-11-26 | pdf-calepinage | standard | non | non | P12 |
| ACAL1218 | MOTEUR | 2026-11-26 | pdf-devis | batterie | non | non | P6 |
| ACAL2047 | CALEPINAGE | 2026-11-25 | atelier-autre | standard | non | non | P5 |
| ACAL2045 | CALEPINAGE | 2026-11-25 | atelier-resultats | standard | non | non | P7 |
| ACAL2044 | CALEPINAGE | 2026-11-25 | atelier-resultats | standard | non | non | P7 |
| ACAL2043 | CALEPINAGE | 2026-11-25 | atelier-resultats | calepinage-simule | citée en trace | non | P19 |
| ACAL2026 | CALEPINAGE | 2026-11-25 | atelier-resultats | standard | non | non | P7 |
| ACAL2025 | CALEPINAGE | 2026-11-25 | atelier-autre | standard | non | non | P21 |
| ACAL2024 | CALEPINAGE | 2026-11-25 | fiche-lead | standard | non | non | P6 |
| ACAL2023 | CALEPINAGE | 2026-11-25 | fiche-lead | standard | non | non | P6 |
| ACAL2022 | CALEPINAGE | 2026-11-25 | site-public | standard | non | non | hors pile |
| ACAL2021 | TRANSVERSE | 2026-11-25 | autre | standard | citée en trace | non | P16 |
| ACAL2020 | CALEPINAGE | 2026-11-25 | fiche-lead | standard | non | non | P22 |
| ACAL2019 | CALEPINAGE | 2026-11-25 | fiche-lead | standard | non | non | P22 |
| ACAL2018 | CALEPINAGE | 2026-11-25 | atelier-resultats | standard | non | non | P7 |
| ACAL2017 | CALEPINAGE | 2026-11-25 | atelier-electrique | standard | non | non | P23 |
| ACAL2016 | CALEPINAGE | 2026-11-25 | atelier-documents | standard | non | non | P14 |
| ACAL2015 | CALEPINAGE | 2026-11-25 | atelier-resultats | standard | non | non | P7 |
| ACAL2014 | CALEPINAGE | 2026-11-25 | atelier-electrique | standard | non | non | P23 |
| ACAL2013 | CALEPINAGE | 2026-11-25 | fiche-lead | standard | non | non | P22 |
| ACAL2012 | CALEPINAGE | 2026-11-25 | atelier-autre | standard | non | non | P21 |
| ACAL1739 | CALEPINAGE | 2026-11-25 | atelier-autre | standard | non | non | P21 |
| ACAL1523 | CALEPINAGE | 2026-11-25 | atelier-expert | standard | non | non | P11 |
| ACAL1439 | CALEPINAGE | 2026-11-25 | atelier-panneaux | standard | non | non | P8 |
| ACAL1216 | GENERATEUR | 2026-11-25 | generateur | standard | non | non | P22 |
| ACAL2042 | CALEPINAGE | 2026-11-24 | atelier-resultats | sombre | non | non | P17 |
| ACAL2037 | CALEPINAGE | 2026-11-24 | pdf-calepinage | calepinage-simule | non | non | P27 |
| ACAL2033 | CALEPINAGE | 2026-11-24 | atelier-resultats | standard | non | non | P25 |
| ACAL2032 | CALEPINAGE | 2026-11-24 | atelier-panneaux | standard | non | non | P8 |
| ACAL2030 | CALEPINAGE | 2026-11-24 | atelier-expert | standard | non | non | P11 |
| ACAL2011 | CALEPINAGE | 2026-11-24 | atelier-panneaux | standard | non | non | P8 |
| ACAL1984 | CALEPINAGE | 2026-11-24 | atelier-electrique | standard | non | non | P23 |
| ACAL1981 | CALEPINAGE | 2026-11-24 | atelier-panneaux | standard | non | non | P24 |
| ACAL1944 | CALEPINAGE | 2026-11-24 | atelier-electrique | standard | non | non | P23 |
| ACAL1924 | CALEPINAGE | 2026-11-24 | atelier-toit | standard | non | non | P13 |
| ACAL1920 | CALEPINAGE | 2026-11-24 | atelier-panneaux | standard | non | non | P24 |
| ACAL1839 | CALEPINAGE | 2026-11-24 | atelier-panneaux | telephone | non | non | P15 |
| ACAL1838 | CALEPINAGE | 2026-11-24 | atelier-autre | standard | non | non | P21 |
| ACAL1837 | CALEPINAGE | 2026-11-24 | atelier-autre | telephone | non | non | P10 |
| ACAL1836 | CALEPINAGE | 2026-11-24 | atelier-autre | telephone | non | non | P10 |
| ACAL1835 | CALEPINAGE | 2026-11-24 | atelier-panneaux | standard | non | non | P24 |
| ACAL1834 | CALEPINAGE | 2026-11-24 | atelier-documents | standard | non | non | P14 |
| ACAL1826 | CALEPINAGE | 2026-11-24 | atelier-autre | standard | non | non | P21 |
| ACAL1820 | CALEPINAGE | 2026-11-24 | atelier-resultats | standard | non | non | P25 |
| ACAL1817 | CALEPINAGE | 2026-11-24 | atelier-toit | standard | non | non | P13 |
| ACAL1814 | CALEPINAGE | 2026-11-24 | atelier-toit | telephone | non | non | P26 |
| ACAL1806 | CALEPINAGE | 2026-11-24 | atelier-autre | standard | non | non | P21 |
| ACAL1726 | CALEPINAGE | 2026-11-24 | pdf-calepinage | standard | non | non | P12 |
| ACAL1725 | CALEPINAGE | 2026-11-24 | atelier-documents | standard | non | non | P14 |
| ACAL1987 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P25 |
| ACAL1986 | CALEPINAGE | 2026-11-23 | atelier-panneaux | standard | non | non | P24 |
| ACAL1985 | CALEPINAGE | 2026-11-23 | atelier-expert | standard | non | non | P11 |
| ACAL1977 | CALEPINAGE | 2026-11-23 | atelier-resultats | sombre | non | non | P17 |
| ACAL1976 | CALEPINAGE | 2026-11-23 | atelier-resultats | sombre | non | non | P17 |
| ACAL1968 | CALEPINAGE | 2026-11-23 | atelier-resultats | ecriture-catalogue/societe | non | non | P20 |
| ACAL1967 | CALEPINAGE | 2026-11-23 | api | standard | non | non | P9 |
| ACAL1958 | CALEPINAGE | 2026-11-23 | atelier-documents | standard | non | non | P14 |
| ACAL1956 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P25 |
| ACAL1955 | CALEPINAGE | 2026-11-23 | api | standard | non | non | P9 |
| ACAL1954 | CALEPINAGE | 2026-11-23 | atelier-documents | standard | non | non | P14 |
| ACAL1953 | CALEPINAGE | 2026-11-23 | atelier-electrique | standard | non | non | P23 |
| ACAL1952 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P25 |
| ACAL1951 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P25 |
| ACAL1950 | CALEPINAGE | 2026-11-23 | api | standard | non | non | P40 |
| ACAL1913 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P25 |
| ACAL1912 | CALEPINAGE | 2026-11-23 | pdf-calepinage | standard | non | non | P12 |
| ACAL1911 | CALEPINAGE | 2026-11-23 | atelier-resultats | batterie, calepinage-simule | non | non | P41 |
| ACAL1910 | CALEPINAGE | 2026-11-23 | pdf-calepinage | calepinage-simule | non | non | P27 |
| ACAL1909 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P25 |
| ACAL1908 | CALEPINAGE | 2026-11-23 | atelier-autre | standard | non | non | P21 |
| ACAL1906 | CALEPINAGE | 2026-11-23 | atelier-toit | telephone | non | non | P26 |
| ACAL1905 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P25 |
| ACAL1904 | CALEPINAGE | 2026-11-23 | atelier-toit | standard | non | non | P13 |
| ACAL1903 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P25 |
| ACAL1902 | CALEPINAGE | 2026-11-23 | atelier-panneaux | standard | non | non | P24 |
| ACAL1901 | CALEPINAGE | 2026-11-23 | atelier-panneaux | standard | non | non | P24 |
| ACAL1900 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P28 |
| ACAL1840 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P28 |
| ACAL1833 | CALEPINAGE | 2026-11-23 | atelier-autre | standard | non | non | P21 |
| ACAL1832 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P28 |
| ACAL1830 | CALEPINAGE | 2026-11-23 | atelier-electrique | standard | non | non | P23 |
| ACAL1829 | CALEPINAGE | 2026-11-23 | atelier-panneaux | standard | non | non | P24 |
| ACAL1827 | CALEPINAGE | 2026-11-23 | atelier-toit | standard | non | non | P13 |
| ACAL1818 | CALEPINAGE | 2026-11-23 | atelier-panneaux | telephone | non | non | P15 |
| ACAL1812 | CALEPINAGE | 2026-11-23 | atelier-autre | telephone | non | non | P10 |
| ACAL1811 | CALEPINAGE | 2026-11-23 | atelier-autre | telephone | non | non | P33 |
| ACAL1810 | CALEPINAGE | 2026-11-23 | atelier-autre | telephone | non | non | P33 |
| ACAL1809 | CALEPINAGE | 2026-11-23 | atelier-autre | telephone | non | non | P33 |
| ACAL1807 | CALEPINAGE | 2026-11-23 | atelier-panneaux | telephone | non | non | P15 |
| ACAL1804 | CALEPINAGE | 2026-11-23 | atelier-electrique | standard | non | non | P23 |
| ACAL1803 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P28 |
| ACAL1802 | CALEPINAGE | 2026-11-23 | atelier-expert | sombre | non | non | P22 |
| ACAL1801 | CALEPINAGE | 2026-11-23 | atelier-resultats | sombre | non | non | P17 |
| ACAL1800 | CALEPINAGE | 2026-11-23 | atelier-resultats | sombre | non | non | P17 |
| ACAL1755 | CALEPINAGE | 2026-11-23 | pdf-calepinage | standard | non | non | P12 |
| ACAL1727 | CALEPINAGE | 2026-11-23 | atelier-documents | standard | non | non | P14 |
| ACAL1712 | CALEPINAGE | 2026-11-23 | pdf-calepinage | standard | non | non | P12 |
| ACAL1708 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P28 |
| ACAL1705 | CALEPINAGE | 2026-11-23 | atelier-documents | standard | non | non | P34 |
| ACAL1704 | CALEPINAGE | 2026-11-23 | atelier-electrique | standard | non | non | P23 |
| ACAL1703 | CALEPINAGE | 2026-11-23 | atelier-documents | standard | non | non | P34 |
| ACAL1702 | CALEPINAGE | 2026-11-23 | pdf-calepinage | calepinage-simule | non | non | P27 |
| ACAL1672 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P28 |
| ACAL1671 | CALEPINAGE | 2026-11-23 | atelier-panneaux | ecriture-catalogue/societe | non | non | P15 |
| ACAL1651 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P28 |
| ACAL1622 | CALEPINAGE | 2026-11-23 | api | calepinage-simule | non | non | P22 |
| ACAL1619 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P28 |
| ACAL1618 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P28 |
| ACAL1617 | CALEPINAGE | 2026-11-23 | atelier-expert | batterie | non | non | P22 |
| ACAL1612 | CALEPINAGE | 2026-11-23 | atelier-expert | standard | non | non | P11 |
| ACAL1611 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P28 |
| ACAL1610 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P29 |
| ACAL1607 | CALEPINAGE | 2026-11-23 | atelier-panneaux | standard | non | non | P24 |
| ACAL1606 | CALEPINAGE | 2026-11-23 | pdf-calepinage | standard | trace NON-JOUEE prévue lot10 | non | P39 |
| ACAL1604 | CALEPINAGE | 2026-11-23 | atelier-resultats | batterie | non | non | P41 |
| ACAL1602 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P29 |
| ACAL1553 | CALEPINAGE | 2026-11-23 | api | standard | non | non | P40 |
| ACAL1550 | CALEPINAGE | 2026-11-23 | atelier-electrique | standard | non | non | P23 |
| ACAL1549 | CALEPINAGE | 2026-11-23 | atelier-autre | standard | non | non | P21 |
| ACAL1547 | CALEPINAGE | 2026-11-23 | atelier-electrique | standard | non | non | P36 |
| ACAL1544 | CALEPINAGE | 2026-11-23 | atelier-expert | standard | non | non | P11 |
| ACAL1543 | CALEPINAGE | 2026-11-23 | atelier-documents | standard | non | non | P34 |
| ACAL1542 | CALEPINAGE | 2026-11-23 | atelier-panneaux | standard | non | non | P24 |
| ACAL1541 | CALEPINAGE | 2026-11-23 | atelier-autre | standard | non | non | P35 |
| ACAL1540 | CALEPINAGE | 2026-11-23 | atelier-electrique | standard | non | non | P36 |
| ACAL1538 | CALEPINAGE | 2026-11-23 | atelier-electrique | standard | non | non | P36 |
| ACAL1537 | CALEPINAGE | 2026-11-23 | atelier-electrique | standard | non | non | P36 |
| ACAL1536 | CALEPINAGE | 2026-11-23 | atelier-panneaux | standard | non | non | P30 |
| ACAL1535 | CALEPINAGE | 2026-11-23 | atelier-autre | standard | non | non | P35 |
| ACAL1533 | CALEPINAGE | 2026-11-23 | atelier-panneaux | standard | non | non | P30 |
| ACAL1530 | CALEPINAGE | 2026-11-23 | atelier-expert | standard | non | non | P32 |
| ACAL1529 | CALEPINAGE | 2026-11-23 | atelier-expert | standard | non | non | P32 |
| ACAL1528 | CALEPINAGE | 2026-11-23 | atelier-expert | standard | non | non | P32 |
| ACAL1527 | CALEPINAGE | 2026-11-23 | atelier-expert | 2-pans | non | non | P22 |
| ACAL1526 | CALEPINAGE | 2026-11-23 | atelier-panneaux | standard | non | non | P30 |
| ACAL1525 | CALEPINAGE | 2026-11-23 | atelier-expert | standard | non | non | P32 |
| ACAL1520 | CALEPINAGE | 2026-11-23 | atelier-panneaux | standard | non | non | P30 |
| ACAL1519 | CALEPINAGE | 2026-11-23 | atelier-expert | standard | non | non | P32 |
| ACAL1516 | CALEPINAGE | 2026-11-23 | atelier-electrique | standard | non | non | P36 |
| ACAL1515 | CALEPINAGE | 2026-11-23 | atelier-panneaux | standard | non | non | P30 |
| ACAL1514 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P29 |
| ACAL1512 | CALEPINAGE | 2026-11-23 | atelier-expert | standard | non | non | P32 |
| ACAL1506 | CALEPINAGE | 2026-11-23 | atelier-documents | standard | non | non | P34 |
| ACAL1505 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P29 |
| ACAL1504 | CALEPINAGE | 2026-11-23 | atelier-panneaux | standard | non | non | P30 |
| ACAL1503 | CALEPINAGE | 2026-11-23 | atelier-panneaux | standard | non | non | P30 |
| ACAL1501 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P29 |
| ACAL1448 | CALEPINAGE | 2026-11-23 | atelier-panneaux | standard | oui:trace DEFAUT prévue lot10 | non | rejouée |
| ACAL1445 | CALEPINAGE | 2026-11-23 | atelier-resultats | sombre | non | non | P17 |
| ACAL1443 | CALEPINAGE | 2026-11-23 | atelier-expert | sombre | non | non | P22 |
| ACAL1442 | CALEPINAGE | 2026-11-23 | atelier-expert | sombre | non | non | P22 |
| ACAL1441 | CALEPINAGE | 2026-11-23 | atelier-toit | sombre | non | non | P26 |
| ACAL1438 | CALEPINAGE | 2026-11-23 | atelier-expert | standard | non | non | P32 |
| ACAL1433 | CALEPINAGE | 2026-11-23 | atelier-expert | standard | non | non | P32 |
| ACAL1432 | CALEPINAGE | 2026-11-23 | atelier-panneaux | standard | non | non | P30 |
| ACAL1431 | CALEPINAGE | 2026-11-23 | atelier-toit | standard | non | non | P31 |
| ACAL1430 | CALEPINAGE | 2026-11-23 | atelier-expert | 2-pans | non | non | P42 |
| ACAL1429 | CALEPINAGE | 2026-11-23 | atelier-toit | standard | non | non | P31 |
| ACAL1428 | CALEPINAGE | 2026-11-23 | atelier-toit | standard | non | non | P31 |
| ACAL1427 | CALEPINAGE | 2026-11-23 | atelier-electrique | sombre | non | non | P42 |
| ACAL1424 | CALEPINAGE | 2026-11-23 | atelier-autre | standard | non | non | P35 |
| ACAL1423 | CALEPINAGE | 2026-11-23 | atelier-toit | standard | non | non | P31 |
| ACAL1422 | CALEPINAGE | 2026-11-23 | atelier-toit | standard | non | non | P31 |
| ACAL1421 | CALEPINAGE | 2026-11-23 | atelier-expert | standard | non | non | P32 |
| ACAL1420 | CALEPINAGE | 2026-11-23 | atelier-expert | standard | non | non | P32 |
| ACAL1419 | CALEPINAGE | 2026-11-23 | atelier-toit | standard | non | non | P31 |
| ACAL1418 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P29 |
| ACAL1417 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P29 |
| ACAL1412 | CALEPINAGE | 2026-11-23 | atelier-panneaux | standard | non | non | P30 |
| ACAL1411 | CALEPINAGE | 2026-11-23 | atelier-toit | 2-pans | non | non | P26 |
| ACAL1410 | CALEPINAGE | 2026-11-23 | atelier-toit | standard | non | non | P31 |
| ACAL1409 | CALEPINAGE | 2026-11-23 | atelier-panneaux | standard | non | non | P38 |
| ACAL1408 | CALEPINAGE | 2026-11-23 | atelier-resultats | sombre | non | non | P17 |
| ACAL1407 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P29 |
| ACAL1406 | CALEPINAGE | 2026-11-23 | atelier-expert | standard | non | non | P43 |
| ACAL1405 | CALEPINAGE | 2026-11-23 | atelier-expert | standard | non | non | P43 |
| ACAL1404 | CALEPINAGE | 2026-11-23 | atelier-expert | standard | non | non | P43 |
| ACAL1403 | CALEPINAGE | 2026-11-23 | atelier-panneaux | standard | non | non | P38 |
| ACAL1349 | CALEPINAGE | 2026-11-23 | atelier-resultats | ecriture-catalogue/societe | non | non | P20 |
| ACAL1348 | CALEPINAGE | 2026-11-23 | atelier-autre | telephone | non | non | P33 |
| ACAL1345 | CALEPINAGE | 2026-11-23 | atelier-toit | 2-pans | non | non | P26 |
| ACAL1344 | CALEPINAGE | 2026-11-23 | atelier-toit | standard | non | non | P31 |
| ACAL1343 | CALEPINAGE | 2026-11-23 | atelier-autre | standard | non | non | P35 |
| ACAL1342 | CALEPINAGE | 2026-11-23 | atelier-documents | standard | non | non | P34 |
| ACAL1341 | CALEPINAGE | 2026-11-23 | atelier-toit | standard | non | non | P37 |
| ACAL1340 | CALEPINAGE | 2026-11-23 | site-public | standard | non | non | hors pile |
| ACAL1337 | CALEPINAGE | 2026-11-23 | pdf-calepinage | standard | non | non | P39 |
| ACAL1336 | CALEPINAGE | 2026-11-23 | atelier-toit | standard | non | non | P37 |
| ACAL1333 | CALEPINAGE | 2026-11-23 | api | standard | non | non | P40 |
| ACAL1331 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | oui:trace DEFAUT prévue lot10 | non | rejouée |
| ACAL1328 | CALEPINAGE | 2026-11-23 | atelier-toit | standard | non | non | P37 |
| ACAL1323 | CALEPINAGE | 2026-11-23 | atelier-documents | standard | non | non | P34 |
| ACAL1322 | CALEPINAGE | 2026-11-23 | pdf-calepinage | standard | non | non | P39 |
| ACAL1321 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | non | non | P29 |
| ACAL1310 | CALEPINAGE | 2026-11-23 | atelier-electrique | standard | non | non | P36 |
| ACAL1309 | CALEPINAGE | 2026-11-23 | api | standard | non | non | P40 |
| ACAL1280 | CALEPINAGE | 2026-11-23 | atelier-panneaux | standard | non | non | P38 |
| ACAL1275 | CALEPINAGE | 2026-11-23 | autre | standard | non | non | P16 |
| ACAL1267 | CALEPINAGE | 2026-11-23 | atelier-autre | pompage | non | non | P44 |
| ACAL1249 | CALEPINAGE | 2026-11-23 | atelier-toit | standard | non | non | P37 |
| ACAL1247 | CALEPINAGE | 2026-11-23 | atelier-autre | standard | non | non | P35 |
| ACAL1246 | CALEPINAGE | 2026-11-23 | atelier-autre | standard | non | non | P35 |
| ACAL746 | CALEPINAGE | 2026-11-23 | atelier-resultats | standard | citée en trace | non | P29 |
| ACAL1351 | DEPLOY | 2026-11-22 | autre | standard | non | non | P16 |
| ACAL1315 | CALEPINAGE | 2026-11-22 | pdf-calepinage | standard | non | non | P39 |
| ACAL1314 | CALEPINAGE | 2026-11-22 | atelier-autre | telephone | non | non | P33 |
| ACAL1313 | CALEPINAGE | 2026-11-22 | atelier-electrique | vrai-iphone, telephone | non | non | hors pile |
| ACAL1312 | CALEPINAGE | 2026-11-22 | atelier-electrique | telephone | non | non | P42 |
| ACAL1311 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | non | P38 |
| ACAL1307 | CALEPINAGE | 2026-11-22 | pdf-calepinage | standard | non | non | P39 |
| ACAL1306 | CALEPINAGE | 2026-11-22 | atelier-documents | standard | non | non | P34 |
| ACAL1305 | CALEPINAGE | 2026-11-22 | atelier-resultats | sombre | non | non | P17 |
| ACAL1304 | CALEPINAGE | 2026-11-22 | atelier-documents | standard | prévue lot10 | non | P34 |
| ACAL1303 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | prévue lot10 | non | P45 |
| ACAL1302 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | prévue lot10 | non | P45 |
| ACAL1301 | CALEPINAGE | 2026-11-22 | pdf-calepinage | standard | non | non | P39 |
| ACAL1300 | CALEPINAGE | 2026-11-22 | atelier-documents | standard | non | reprise par ACAL1543 | périmée |
| ACAL1299 | CALEPINAGE | 2026-11-22 | atelier-electrique | standard | non | reprise par ACAL1516 | périmée |
| ACAL1298 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | reprise par ACAL1532 | périmée |
| ACAL1297 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | reprise par ACAL1515 | périmée |
| ACAL1296 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | prévue lot10 | reprise par ACAL1532 | périmée |
| ACAL1295 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | reprise par ACAL1514 | périmée |
| ACAL1292 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | non | P38 |
| ACAL1291 | CALEPINAGE | 2026-11-22 | atelier-toit | standard | non | non | P37 |
| ACAL1290 | CALEPINAGE | 2026-11-22 | atelier-toit | standard | non | non | P37 |
| ACAL1287 | DEPLOY | 2026-11-22 | autre | standard | non | non | P16 |
| ACAL1285 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | non | P38 |
| ACAL1284 | CALEPINAGE | 2026-11-22 | atelier-expert | standard | non | non | P43 |
| ACAL1283 | CALEPINAGE | 2026-11-22 | atelier-expert | standard | non | non | P43 |
| ACAL1282 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | non | P38 |
| ACAL1281 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | non | P38 |
| ACAL1203 | DEVIS | 2026-11-22 | api | niveau-15, pompage | non | non | hors pile |
| ACAL1202 | GENERATEUR | 2026-11-22 | generateur | pompage, calepinage-simule | non | non | P42 |
| ACAL1201 | DEVIS | 2026-11-22 | pdf-calepinage | niveau-15, pompage, calepinage-simule | non | non | hors pile |
| ACAL1196 | DEVIS | 2026-11-22 | page-publique | standard | non | non | P42 |
| ACAL1195 | DEVIS | 2026-11-22 | pdf-calepinage | niveau-15, commerce-industrie, calepinage-simule | non | non | hors pile |
| ACAL1188 | CALEPINAGE | 2026-11-22 | atelier-electrique | standard | non | non | P36 |
| ACAL1173 | DEVIS | 2026-11-22 | api | standard | non | non | P40 |
| ACAL1172 | STOCK | 2026-11-22 | autre | ecriture-catalogue/societe | non | non | P18 |
| ACAL1171 | CALEPINAGE | 2026-11-22 | atelier-documents | standard | non | non | P49 |
| ACAL1032 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | non | P38 |
| ACAL1028 | CALEPINAGE | 2026-11-22 | atelier-electrique | standard | non | non | P36 |
| ACAL1008 | CALEPINAGE | 2026-11-22 | pdf-calepinage | standard | non | non | P39 |
| ACAL1006 | CALEPINAGE | 2026-11-22 | atelier-autre | standard | non | non | P35 |
| ACAL995 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | prévue lot10 | non | P45 |
| ACAL994 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | non | P45 |
| ACAL993 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | non | P45 |
| ACAL987 | CALEPINAGE | 2026-11-22 | atelier-resultats | calepinage-simule | non | non | P19 |
| ACAL981 | CALEPINAGE | 2026-11-22 | atelier-toit | standard | non | non | P37 |
| ACAL980 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | prévue lot10 | non | P45 |
| ACAL979 | CALEPINAGE | 2026-11-22 | atelier-resultats | ecriture-catalogue/societe | non | non | P20 |
| ACAL974 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | reprise par ACAL1549 | périmée |
| ACAL972 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | non | P47 |
| ACAL970 | CALEPINAGE | 2026-11-22 | atelier-resultats | batterie | non | non | P41 |
| ACAL969 | CALEPINAGE | 2026-11-22 | atelier-autre | sombre | non | non | P44 |
| ACAL968 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | non | P47 |
| ACAL967 | CALEPINAGE | 2026-11-22 | atelier-autre | standard | non | non | P35 |
| ACAL963 | CALEPINAGE | 2026-11-22 | atelier-autre | standard | non | non | P35 |
| ACAL962 | CALEPINAGE | 2026-11-22 | autre | standard | non | non | P16 |
| ACAL957 | CALEPINAGE | 2026-11-22 | atelier-autre | telephone | prévue lot10 | reprise par ACAL1819 | périmée |
| ACAL956 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | non | P47 |
| ACAL949 | CALEPINAGE | 2026-11-22 | atelier-autre | standard | non | non | P48 |
| ACAL946 | CALEPINAGE | 2026-11-22 | atelier-autre | standard | non | non | P48 |
| ACAL938 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | non | P47 |
| ACAL935 | CALEPINAGE | 2026-11-22 | atelier-autre | standard | non | reprise par ACAL1535 | périmée |
| ACAL927 | DEVIS | 2026-11-22 | pdf-calepinage | niveau-15 | non | non | hors pile |
| ACAL925 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | non | P45 |
| ACAL922 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | non | P45 |
| ACAL918 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | non | P47 |
| ACAL916 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | non | P47 |
| ACAL913 | CALEPINAGE | 2026-11-22 | atelier-resultats | ecriture-catalogue/societe | non | non | P20 |
| ACAL912 | DEVIS | 2026-11-22 | pdf-calepinage | standard | non | non | P39 |
| ACAL906 | CALEPINAGE | 2026-11-22 | atelier-documents | batterie | non | non | P42 |
| ACAL903 | CHANTIERS | 2026-11-22 | autre | standard | non | non | P16 |
| ACAL893 | CALEPINAGE | 2026-11-22 | atelier-autre | standard | non | non | P48 |
| ACAL891 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | non | P47 |
| ACAL889 | CALEPINAGE | 2026-11-22 | pdf-calepinage | standard | non | non | P39 |
| ACAL885 | CALEPINAGE | 2026-11-22 | atelier-electrique | standard | non | non | P36 |
| ACAL884 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | non | P45 |
| ACAL879 | CALEPINAGE | 2026-11-22 | atelier-autre | standard | non | non | P48 |
| ACAL878 | CALEPINAGE | 2026-11-22 | atelier-documents | standard | non | non | P49 |
| ACAL877 | CALEPINAGE | 2026-11-22 | autre | pompage | non | non | P18 |
| ACAL876 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | non | P45 |
| ACAL875 | CALEPINAGE | 2026-11-22 | atelier-resultats | batterie | non | non | P41 |
| ACAL874 | CALEPINAGE | 2026-11-22 | atelier-electrique | standard | non | non | P51 |
| ACAL873 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | non | P46 |
| ACAL872 | CALEPINAGE | 2026-11-22 | atelier-autre | standard | non | non | P48 |
| ACAL871 | CALEPINAGE | 2026-11-22 | atelier-autre | standard | non | non | P48 |
| ACAL869 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | non | P47 |
| ACAL868 | CALEPINAGE | 2026-11-22 | atelier-documents | standard | non | non | P49 |
| ACAL867 | CALEPINAGE | 2026-11-22 | atelier-documents | standard | non | non | P49 |
| ACAL865 | TRANSVERSE | 2026-11-22 | autre | calepinage-simule | non | non | P18 |
| ACAL864 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | non | P47 |
| ACAL863 | CALEPINAGE | 2026-11-22 | atelier-toit | standard | non | non | P37 |
| ACAL861 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | non | P46 |
| ACAL860 | CALEPINAGE | 2026-11-22 | atelier-toit | standard | non | non | P54 |
| ACAL859 | CALEPINAGE | 2026-11-22 | atelier-documents | standard | non | non | P49 |
| ACAL858 | CALEPINAGE | 2026-11-22 | atelier-documents | standard | non | non | P49 |
| ACAL853 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | non | P46 |
| ACAL852 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | non | P46 |
| ACAL851 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | non | P46 |
| ACAL847 | CALEPINAGE | 2026-11-22 | atelier-expert | standard | non | non | P43 |
| ACAL840 | CALEPINAGE | 2026-11-22 | atelier-resultats | calepinage-simule | non | non | P19 |
| ACAL837 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | prévue lot10 | non | P46 |
| ACAL835 | CALEPINAGE | 2026-11-22 | atelier-resultats | calepinage-simule | prévue lot10 | non | P19 |
| ACAL828 | CALEPINAGE | 2026-11-22 | autre | standard | non | non | P16 |
| ACAL824 | CALEPINAGE | 2026-11-22 | autre | standard | non | reprise par ACAL1548 | périmée |
| ACAL821 | CALEPINAGE | 2026-11-22 | atelier-autre | pompage | non | non | P44 |
| ACAL820 | CALEPINAGE | 2026-11-22 | atelier-panneaux | pompage | non | non | P15 |
| ACAL817 | STOCK | 2026-11-22 | autre | pompage, ecriture-catalogue/societe | non | non | P18 |
| ACAL815 | CALEPINAGE | 2026-11-22 | atelier-panneaux | pompage | non | non | P15 |
| ACAL813 | CALEPINAGE | 2026-11-22 | atelier-autre | standard | non | non | P48 |
| ACAL811 | CALEPINAGE | 2026-11-22 | atelier-panneaux | pompage | non | non | P56 |
| ACAL807 | CALEPINAGE | 2026-11-22 | atelier-toit | pompage | non | non | P26 |
| ACAL802 | CALEPINAGE | 2026-11-22 | atelier-autre | batterie | non | non | P44 |
| ACAL800 | CALEPINAGE | 2026-11-22 | atelier-autre | calepinage-simule | non | non | P44 |
| ACAL796 | CALEPINAGE | 2026-11-22 | atelier-resultats | batterie, calepinage-simule | non | non | P41 |
| ACAL792 | CALEPINAGE | 2026-11-22 | atelier-expert | batterie | prévue lot10 | non | P42 |
| ACAL790 | CALEPINAGE | 2026-11-22 | atelier-electrique | calepinage-simule | non | non | P42 |
| ACAL788 | CALEPINAGE | 2026-11-22 | atelier-resultats | batterie | prévue lot10 | non | P41 |
| ACAL781 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | non | P46 |
| ACAL780 | CALEPINAGE | 2026-11-22 | atelier-electrique | pompage | prévue lot10 | non | P42 |
| ACAL774 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | non | P46 |
| ACAL773 | CALEPINAGE | 2026-11-22 | pdf-calepinage | standard | non | non | P53 |
| ACAL772 | CALEPINAGE | 2026-11-22 | pdf-calepinage | standard | non | non | P53 |
| ACAL767 | CALEPINAGE | 2026-11-22 | atelier-toit | standard | non | non | P54 |
| ACAL764 | CALEPINAGE | 2026-11-22 | atelier-resultats | calepinage-simule | non | non | P19 |
| ACAL761 | CALEPINAGE | 2026-11-22 | atelier-resultats | batterie, calepinage-simule | non | non | P41 |
| ACAL755 | CALEPINAGE | 2026-11-22 | atelier-autre | calepinage-simule | non | non | P44 |
| ACAL754 | CALEPINAGE | 2026-11-22 | atelier-resultats | calepinage-simule | non | non | P19 |
| ACAL752 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | non | P46 |
| ACAL751 | CALEPINAGE | 2026-11-22 | pdf-calepinage | calepinage-simule | non | non | P27 |
| ACAL744 | CALEPINAGE | 2026-11-22 | atelier-toit | calepinage-simule | non | non | P26 |
| ACAL738 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | non | P46 |
| ACAL735 | CALEPINAGE | 2026-11-22 | atelier-resultats | calepinage-simule | non | non | P58 |
| ACAL733 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | non | P52 |
| ACAL731 | CALEPINAGE | 2026-11-22 | atelier-resultats | ecriture-catalogue/societe | non | non | P20 |
| ACAL730 | CALEPINAGE | 2026-11-22 | atelier-autre | standard | non | non | P48 |
| ACAL729 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | prévue lot10 | non | P50 |
| ACAL726 | CALEPINAGE | 2026-11-22 | pdf-calepinage | standard | non | non | P53 |
| ACAL725 | CALEPINAGE | 2026-11-22 | atelier-electrique | standard | non | non | P51 |
| ACAL724 | CALEPINAGE | 2026-11-22 | atelier-electrique | standard | non | non | P51 |
| ACAL723 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | non | P50 |
| ACAL722 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | prévue lot10 | non | P50 |
| ACAL721 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | non | P50 |
| ACAL719 | CALEPINAGE | 2026-11-22 | atelier-autre | standard | non | non | P48 |
| ACAL716 | CALEPINAGE | 2026-11-22 | atelier-resultats | ecriture-catalogue/societe | non | non | P20 |
| ACAL714 | CALEPINAGE | 2026-11-22 | atelier-panneaux | ecriture-catalogue/societe | non | non | P56 |
| ACAL687 | CALEPINAGE | 2026-11-22 | atelier-electrique | standard | non | reprise par ACAL1512 | périmée |
| ACAL678 | CALEPINAGE | 2026-11-22 | atelier-electrique | standard | non | non | P51 |
| ACAL675 | CALEPINAGE | 2026-11-22 | pdf-calepinage | standard | non | reprise par ACAL1550,ACAL1551 | périmée |
| ACAL668 | CHANTIERS | 2026-11-22 | autre | standard | non | non | P55 |
| ACAL667 | CHANTIERS | 2026-11-22 | autre | standard | non | non | P55 |
| ACAL664 | CALEPINAGE | 2026-11-22 | atelier-electrique | standard | non | non | P51 |
| ACAL663 | STOCK | 2026-11-22 | autre | standard | non | non | P55 |
| ACAL647 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | reprise par ACAL1509 | périmée |
| ACAL642 | CALEPINAGE | 2026-11-22 | atelier-electrique | standard | non | non | P51 |
| ACAL628 | CALEPINAGE | 2026-11-22 | atelier-electrique | standard | non | reprise par ACAL1546 | périmée |
| ACAL627 | CALEPINAGE | 2026-11-22 | atelier-electrique | ecriture-catalogue/societe | non | reprise par ACAL1545 | périmée |
| ACAL619 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | reprise par ACAL1544 | périmée |
| ACAL610 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | reprise par ACAL1511 | périmée |
| ACAL598 | CALEPINAGE | 2026-11-22 | autre | standard | non | non | P55 |
| ACAL589 | CHANTIERS | 2026-11-22 | autre | telephone | non | non | P57 |
| ACAL585 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | reprise par ACAL1523 | périmée |
| ACAL580 | CALEPINAGE | 2026-11-22 | pdf-calepinage | standard | non | non | P53 |
| ACAL578 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | non | P50 |
| ACAL577 | CALEPINAGE | 2026-11-22 | atelier-toit | standard | non | non | P54 |
| ACAL569 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | non | P52 |
| ACAL568 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | reprise par ACAL1531 | périmée |
| ACAL566 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | non | P52 |
| ACAL565 | CALEPINAGE | 2026-11-22 | pdf-calepinage | standard | non | reprise par ACAL1534 | périmée |
| ACAL529 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | non | P52 |
| ACAL521 | CALEPINAGE | 2026-11-22 | atelier-resultats | vrai-iphone, telephone, calepinage-simule | non | non | hors pile |
| ACAL511 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | non | P52 |
| ACAL504 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | non | P50 |
| ACAL497 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | non | P50 |
| ACAL496 | CALEPINAGE | 2026-11-22 | atelier-resultats | standard | non | non | P50 |
| ACAL495 | CALEPINAGE | 2026-11-22 | atelier-panneaux | standard | non | non | P52 |
| ACAL492 | CALEPINAGE | 2026-11-22 | atelier-toit | standard | non | non | P54 |
| ACAL1194 | CALEPINAGE | 2026-11-21 | atelier-panneaux | standard | non | non | P52 |
| ACAL1033 | MOTEUR | 2026-11-21 | pdf-calepinage | niveau-15 | non | non | hors pile |
| ACAL1004 | DEVIS | 2026-11-21 | fiche-lead | standard | non | non | P42 |
| ACAL1000 | DEVIS | 2026-11-21 | api | niveau-15 | citée en trace prévue lot10 | non | hors pile |
| ACAL999 | DEVIS | 2026-11-21 | page-publique | niveau-15 | prévue lot10 | non | hors pile |
| ACAL977 | DEPLOY | 2026-11-21 | autre | telephone, sombre | non | non | P57 |
| ACAL973 | MOTEUR | 2026-11-21 | pdf-calepinage | niveau-15 | non | non | hors pile |
| ACAL964 | CALEPINAGE | 2026-11-21 | atelier-resultats | standard | non | non | P50 |
| ACAL961 | CALEPINAGE | 2026-11-21 | atelier-panneaux | standard | non | non | P52 |
| ACAL959 | CALEPINAGE | 2026-11-21 | atelier-electrique | standard | non | non | P51 |
| ACAL948 | CALEPINAGE | 2026-11-21 | atelier-autre | standard | non | non | P62 |
| ACAL942 | CALEPINAGE | 2026-11-21 | atelier-documents | standard | prévue lot10 | non | P49 |
| ACAL934 | CALEPINAGE | 2026-11-21 | api | standard | non | non | P40 |
| ACAL911 | TRANSVERSE | 2026-11-21 | autre | standard | non | non | P55 |
| ACAL902 | DEPLOY | 2026-11-21 | autre | standard | non | non | P55 |
| ACAL901 | TRANSVERSE | 2026-11-21 | autre | batterie | non | non | P57 |
| ACAL895 | CALEPINAGE | 2026-11-21 | atelier-toit | commerce-industrie | non | non | P26 |
| ACAL890 | CALEPINAGE | 2026-11-21 | atelier-resultats | standard | non | non | P50 |
| ACAL883 | CALEPINAGE | 2026-11-21 | atelier-resultats | standard | non | non | P59 |
| ACAL866 | CALEPINAGE | 2026-11-21 | pdf-calepinage | standard | non | non | P53 |
| ACAL834 | CALEPINAGE | 2026-11-21 | pdf-calepinage | pompage | non | non | P63 |
| ACAL832 | CALEPINAGE | 2026-11-21 | pdf-calepinage | calepinage-simule | non | non | P27 |
| ACAL831 | CALEPINAGE | 2026-11-21 | pdf-calepinage | pompage | non | non | P63 |
| ACAL779 | CALEPINAGE | 2026-11-21 | atelier-resultats | standard | prévue lot10 | non | P59 |
| ACAL760 | CALEPINAGE | 2026-11-21 | pdf-calepinage | calepinage-simule | non | non | P27 |
| ACAL757 | CALEPINAGE | 2026-11-21 | pdf-calepinage | batterie | non | non | P63 |
| ACAL756 | CALEPINAGE | 2026-11-21 | pdf-calepinage | calepinage-simule | non | non | P27 |
| ACAL748 | CALEPINAGE | 2026-11-21 | atelier-resultats | standard | non | non | P59 |
| ACAL737 | CALEPINAGE | 2026-11-21 | atelier-expert | standard | non | non | P43 |
| ACAL736 | CALEPINAGE | 2026-11-21 | atelier-autre | standard | non | non | P62 |
| ACAL732 | CALEPINAGE | 2026-11-21 | pdf-calepinage | standard | non | non | P53 |
| ACAL728 | CALEPINAGE | 2026-11-21 | atelier-resultats | standard | non | non | P59 |
| ACAL717 | CALEPINAGE | 2026-11-21 | atelier-resultats | standard | non | non | P59 |
| ACAL712 | CALEPINAGE | 2026-11-21 | atelier-resultats | 2-pans, calepinage-simule | non | non | P63 |
| ACAL711 | CALEPINAGE | 2026-11-21 | atelier-resultats | 2-pans | non | non | P63 |
| ACAL710 | CALEPINAGE | 2026-11-21 | atelier-resultats | calepinage-simule | prévue lot10 | non | P58 |
| ACAL709 | CALEPINAGE | 2026-11-21 | atelier-panneaux | standard | prévue lot10 | non | P52 |
| ACAL708 | CALEPINAGE | 2026-11-21 | pdf-calepinage | calepinage-simule | non | non | P61 |
| ACAL707 | CALEPINAGE | 2026-11-21 | atelier-expert | standard | non | non | P43 |
| ACAL706 | CALEPINAGE | 2026-11-21 | pdf-calepinage | calepinage-simule | non | non | P61 |
| ACAL705 | CALEPINAGE | 2026-11-21 | atelier-resultats | standard | non | non | P59 |
| ACAL704 | CALEPINAGE | 2026-11-21 | atelier-resultats | ecriture-catalogue/societe | non | non | P20 |
| ACAL703 | CALEPINAGE | 2026-11-21 | atelier-resultats | calepinage-simule | non | non | P58 |
| ACAL702 | CALEPINAGE | 2026-11-21 | atelier-autre | calepinage-simule | non | non | P44 |
| ACAL701 | CALEPINAGE | 2026-11-21 | atelier-autre | standard | non | non | P62 |
| ACAL700 | CALEPINAGE | 2026-11-21 | atelier-resultats | standard | non | non | P59 |
| ACAL699 | CALEPINAGE | 2026-11-21 | atelier-autre | ecriture-catalogue/societe | non | non | P44 |
| ACAL698 | CALEPINAGE | 2026-11-21 | atelier-resultats | ecriture-catalogue/societe | prévue lot10 | non | P20 |
| ACAL697 | CALEPINAGE | 2026-11-21 | pdf-calepinage | calepinage-simule | non | non | P61 |
| ACAL696 | CALEPINAGE | 2026-11-21 | atelier-resultats | calepinage-simule | prévue lot10 | non | P58 |
| ACAL694 | CALEPINAGE | 2026-11-21 | pdf-calepinage | calepinage-simule | non | non | P61 |
| ACAL693 | CALEPINAGE | 2026-11-21 | atelier-resultats | calepinage-simule | non | non | P58 |
| ACAL692 | CALEPINAGE | 2026-11-21 | atelier-resultats | calepinage-simule | prévue lot10 | non | P58 |
| ACAL686 | CALEPINAGE | 2026-11-21 | atelier-resultats | standard | non | non | P59 |
| ACAL670 | CHANTIERS | 2026-11-21 | autre | standard | non | non | P55 |
| ACAL669 | PARAMETRES | 2026-11-21 | autre | ecriture-catalogue/societe | non | non | P57 |
| ACAL643 | CALEPINAGE | 2026-11-21 | pdf-calepinage | standard | non | non | P53 |
| ACAL636 | CALEPINAGE | 2026-11-21 | autre | standard | non | non | P55 |
| ACAL607 | CALEPINAGE | 2026-11-21 | atelier-resultats | standard | non | reprise par ACAL1513 | périmée |
| ACAL600 | CALEPINAGE | 2026-11-21 | atelier-expert | standard | non | non | P43 |
| ACAL597 | CHANTIERS | 2026-11-21 | autre | calepinage-simule | non | non | P57 |
| ACAL595 | CALEPINAGE | 2026-11-21 | atelier-panneaux | calepinage-simule | non | non | P56 |
| ACAL594 | CALEPINAGE | 2026-11-21 | api | standard | non | non | P40 |
| ACAL593 | CALEPINAGE | 2026-11-21 | atelier-electrique | standard | non | non | P51 |
| ACAL592 | CALEPINAGE | 2026-11-21 | pdf-calepinage | 2-pans | non | non | P63 |
| ACAL591 | CALEPINAGE | 2026-11-21 | pdf-calepinage | calepinage-simule | non | non | P61 |
| ACAL590 | CALEPINAGE | 2026-11-21 | pdf-calepinage | calepinage-simule | non | non | P61 |
| ACAL588 | CALEPINAGE | 2026-11-21 | api | calepinage-simule | non | non | P63 |
| ACAL584 | CALEPINAGE | 2026-11-21 | atelier-panneaux | standard | non | reprise par ACAL1521 | périmée |
| ACAL579 | CALEPINAGE | 2026-11-21 | atelier-panneaux | standard | non | non | P60 |
| ACAL574 | CALEPINAGE | 2026-11-21 | atelier-panneaux | standard | non | reprise par ACAL1524 | périmée |
| ACAL572 | CALEPINAGE | 2026-11-21 | atelier-panneaux | standard | non | non | P60 |
| ACAL571 | PARAMETRES | 2026-11-21 | autre | standard | non | non | P55 |
| ACAL562 | CALEPINAGE | 2026-11-21 | atelier-panneaux | ecriture-catalogue/societe | non | non | P56 |
| ACAL561 | CALEPINAGE | 2026-11-21 | atelier-autre | standard | non | non | P62 |
| ACAL554 | CALEPINAGE | 2026-11-21 | atelier-panneaux | standard | non | reprise par ACAL1527 | périmée |
| ACAL553 | CALEPINAGE | 2026-11-21 | atelier-panneaux | 2-pans | non | reprise par ACAL1528 | périmée |
| ACAL552 | CALEPINAGE | 2026-11-21 | atelier-resultats | standard | non | reprise par ACAL1533 | périmée |
| ACAL551 | CALEPINAGE | 2026-11-21 | atelier-panneaux | standard | non | reprise par ACAL1529 | périmée |
| ACAL549 | CALEPINAGE | 2026-11-21 | atelier-panneaux | standard | non | non | P60 |
| ACAL547 | CALEPINAGE | 2026-11-21 | atelier-resultats | calepinage-simule | non | non | P58 |
| ACAL546 | CALEPINAGE | 2026-11-21 | atelier-panneaux | calepinage-simule | non | non | P56 |
| ACAL533 | CALEPINAGE | 2026-11-21 | atelier-toit | standard | non | non | P54 |
| ACAL527 | CALEPINAGE | 2026-11-21 | atelier-toit | standard | non | non | P54 |
| ACAL520 | CALEPINAGE | 2026-11-21 | atelier-panneaux | standard | non | non | P60 |
| ACAL515 | CALEPINAGE | 2026-11-21 | atelier-panneaux | 2-pans | non | non | P56 |
| ACAL510 | CALEPINAGE | 2026-11-21 | atelier-panneaux | standard | non | non | P60 |
| ACAL509 | CALEPINAGE | 2026-11-21 | atelier-autre | standard | non | non | P62 |
| ACAL508 | CALEPINAGE | 2026-11-21 | atelier-toit | standard | non | non | P54 |
| ACAL506 | CALEPINAGE | 2026-11-21 | atelier-panneaux | standard | non | non | P60 |
| ACAL502 | CALEPINAGE | 2026-11-21 | atelier-resultats | standard | non | non | P59 |
| ACAL501 | CALEPINAGE | 2026-11-21 | atelier-resultats | standard | non | non | P59 |
| ACAL500 | CALEPINAGE | 2026-11-21 | atelier-resultats | standard | non | non | P64 |
| ACAL499 | CALEPINAGE | 2026-11-21 | atelier-toit | ecriture-catalogue/societe | non | non | P26 |
| ACAL498 | CALEPINAGE | 2026-11-21 | atelier-toit | standard | non | non | P54 |
| ACAL493 | CALEPINAGE | 2026-11-21 | atelier-resultats | standard | non | non | P64 |
| ACAL470 | CALEPINAGE | 2026-11-21 | atelier-resultats | standard | non | non | P64 |
| ACAL466 | CALEPINAGE | 2026-11-21 | atelier-panneaux | standard | non | non | P60 |
| ACAL458 | CALEPINAGE | 2026-11-21 | atelier-resultats | standard | non | non | P64 |
| ACAL449 | CALEPINAGE | 2026-11-21 | atelier-resultats | standard | non | non | P64 |
| ACAL447 | CALEPINAGE | 2026-11-21 | atelier-resultats | batterie, calepinage-simule | non | non | P41 |
| ACAL442 | CALEPINAGE | 2026-11-21 | atelier-resultats | pompage, sombre | non | non | P63 |
| ACAL441 | CALEPINAGE | 2026-11-21 | atelier-resultats | standard | non | reprise par ACAL1821 | périmée |
| ACAL437 | CALEPINAGE | 2026-11-21 | atelier-autre | standard | non | reprise par ACAL1822 | périmée |
| ACAL436 | CALEPINAGE | 2026-11-21 | atelier-resultats | standard | non | non | P64 |
| ACAL435 | CALEPINAGE | 2026-11-21 | atelier-panneaux | standard | non | non | P60 |
| ACAL434 | CALEPINAGE | 2026-11-21 | atelier-resultats | standard | non | reprise par ACAL1820 | périmée |
| ACAL432 | CALEPINAGE | 2026-11-21 | atelier-panneaux | sombre | non | non | P56 |
| ACAL429 | CALEPINAGE | 2026-11-21 | atelier-resultats | sombre | prévue lot10 | reprise par ACAL1823 | périmée |
| ACAL428 | CALEPINAGE | 2026-11-21 | atelier-resultats | batterie, sombre | prévue lot10 | reprise par ACAL1823 | périmée |
| ACAL423 | CALEPINAGE | 2026-11-21 | atelier-resultats | telephone | non | reprise par ACAL1818 | périmée |
| ACAL404 | CALEPINAGE | 2026-11-20 | atelier-autre | ecriture-catalogue/societe | non | non | P44 |
| ACAL385 | CALEPINAGE | 2026-11-20 | atelier-resultats | standard | non | non | P64 |
| ACAL384 | CALEPINAGE | 2026-11-20 | atelier-documents | sombre | non | non | P63 |
