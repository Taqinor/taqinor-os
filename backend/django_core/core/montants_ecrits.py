"""LA détection d'un montant écrit dans un texte libre (contrat de sortie
« aucun montant visible sans le droit »).

Module PUR (ni modèle ni base) et source UNIQUE : la version sans montant des
actes, le refus d'émission d'un montant figé (``contenu.montants_du_texte``)
et le masquage du texte libre (``core.texte_libre``) lisent ``portees`` —
jamais une expression à part. Deux MODES, ici aussi (``sans_montant``) :
LECTURE (seule l'expression part) et ACTE (la ligne entière part).
Une détection PLUS LARGE, à part (D-CHL5-92) : ``portees_pour_lecteur_sans_droit``
y ajoute le nombre NU qui ressemble à un prix (« Karim 12K », « 18 500 »,
« 20 % ») sauf si un des ``CONTEXTES_TECHNIQUES`` le touche. Elle sert
le texte libre LU par un compte interne sans le droit (``core.texte_libre``) et
les gardes d'écriture de ce même texte (``apps.visites.textes_reserves``), qui
doivent reconnaître ce que la lecture a masqué : jamais un document, un nom de
fichier, un export ni un refus d'émission.

Ce qui est un montant :
- un nombre et une devise, dans un sens ou dans l'autre (« 900 DH »,
  « DH 900 », « MAD 900 »), collés, avec tiret, points, saut de ligne, préfixe
  K, suffixe HT / TTC (« 5 KDH », « 900 D.H. », « 900-DH », « 900DHTTC »),
  devise entre parenthèses, « ,- » et graphies courantes de dirham
  (« 12 000 (DH) », « 1 200,- DH », « drahem 500 ») ;
- les DEUX bornes d'une fourchette que la devise ferme (« 500 à 600 dhs ») ;
- une somme en lettres (« cinq mille dirhams ») ou le mot de devise seul ;
- un nombre NU qu'un VERBE d'argent gouverne directement (« paie 12 000 en
  espèces », « doit encore 3 200 ») ;
- un nombre NU que le mot d'argent INTRODUIT, à trois mots au plus et sans
  virgule entre eux (« retenue de 900 », « solde : 4 500 », « chèque de
  12 000 », « facture F-2026-0042 de 4 500 » : le numéro de facture reste) ;
- un multiplicateur (« 12 mille DH », « 1.2M DH », « acompte de 12k ») ;
- un nombre nu suivi d'un verbe d'argent (« reste 4 500 à encaisser »), de
  « cash », « en espèces », « TTC » ou « HT » ;
- un nombre que le mot d'argent annonce plus loin par deux-points, entre
  parenthèses ou par « , soit » (« Coût des travaux du mur : 4 800 ») ;
- des milliers que « il manque » laisse sans objet (« Il manque 1 800 »).
Ce qui n'en est pas un : un mot d'argent SANS nombre introduit (« Prix du
câble à revoir, rangée 3 panneau 12 ») ; « remise en état » (pas une remise
d'argent) ; un nombre suivi d'un nom d'objet ou d'un mois (« avoir 3 câbles »,
« doit poser 4 chevrons », « le 15 janvier », « Il manque 1 800 vis »,
« Vis : il manque 1 800 ») ; « doit revenir le 15 » ; un
téléphone, même après « prix convenu » ; un CALIBRE de matériel : tout nombre
en K qu'aucun mot d'argent ne gouverne directement (« Huawei 10K et batterie
5K », « Solde payé. Onduleur Deye 12K posé »), « Coffret DH 63 »,
« Coffret DH 40 et DH 63 », « DH 125 A » ; une heure (« acompte reçu à 14:30 ») ; la RÉFÉRENCE collée
devant un montant (« B51 900 DH » : 900 DH) ; « montant » pièce de structure
(« Montant 45 tordu ») ; un rang ou une référence (« Tranche 2
du chantier », « semaine 12 », « Facture ONEE 45872 ») ; un nombre nu ailleurs
(« 96 panneaux », « 3 jours », « 10 mm² », une date, « 15 % du solde ») ; un
mot qui commence comme une devise (« européenne », « Eurotherm »)."""
import re
from bisect import bisect_left, bisect_right
from collections import namedtuple
from decimal import Decimal

_ESP = ' \u00a0\u202f'
#: Un nombre écrit : chiffres, un seul séparateur entre deux groupes.
_NOMBRE = rf"\d+(?:[{_ESP}.,'’]\d+)*"
#: Le mot « dirham » et ses graphies courantes : « drahem », « derham », « drhm », « dhm », « dhrs ».
_MOT_DIRHAM = r"d[iea]?r[aei]?h[aei]?ms?|d[ae]rahim|dhi?r[ae]?ms?|dhms?|dhrs?|drhs?"
_DIRHAM = rf"[km]?dhs?|k?d\.\s?h\.?|k?mad|{_MOT_DIRHAM}|د\s?\.\s?م|درهما?|دراهم"
_DEVISE = rf"(?:{_DIRHAM}|euros?|[km]?eur|[km]?€|\$|usd|dollars?|r[iy]y?als?|centimes)"
_TAXE = r"(?:\s?(?:ht|ttc))?"
_FIN = r"(?![^\W\d_])"          # la devise finit le mot (pas « Eurotherm »)
_DEBUT = r"(?<![^\W_])"         # la devise commence le mot
_LETTRES = (r"z[ée]ro|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize"
            r"|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cents?|mille"
            r"|millions?|milliards?|et|demie?|briques?")

#: Le début d'une FOURCHETTE : « entre 900 et », « de 900 à », « 900 - ».
_FOURCHETTE = (rf"(?:(?:\bentre\s+{_NOMBRE}\s+et\s+|\bde\s+{_NOMBRE}\s+[àa]\s+|(?<![\w/.,-])\d+[-–](?=\d))\s*)?")

#: Ce qui sépare le nombre de sa devise : rien, un tiret, ou « ,- » (« 1 200,- DH »).
_JUSQU_A_DEVISE = rf"[\s{_ESP}]*(?:[.,/]\s?[-–—]+|[-–])?[\s{_ESP}]*"
#: Le multiplicateur écrit avant la devise : « 12 mille DH », « 1.2M DH ». « M »
#: est un mètre quand un autre nombre suit la devise (« 10 m DH 63 »).
_MULTIPLIE = (rf"(?:(?P<k>mille|millions?|milliards?|k|m(?=[\s{_ESP}]*{_DEVISE}{_FIN}(?!\s*\d)))"
              rf"[\s{_ESP}]+(?:d[e'’]\s*)?)?")
_MILLIERS = rf"(?:\d{{3}}|\d{{1,3}}[{_ESP}.]\d{{3}})"
#: Ce qui sépare une devise du nombre qui la SUIT. Un point, un tiret détaché ou un
#: saut de ligne n'annoncent qu'un grand nombre (« réglé en DH. 3 panneaux »).
_APRES_DEVISE = (rf"(?:[{_ESP}]*(?:[:=.]|(?<=[hs])[-–—](?=\d))?(?<!\.(?=[{_ESP}]\d))[{_ESP}]*"
                 rf"|[\s{_ESP}]*[:=.–—-]?[\s{_ESP}]*(?={_MILLIERS}))")
#: « un DH 63 », « deux DH 63 » : une quantité devant une devise qui a son nombre.
_PETIT_COMPTE = r"(?:un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix)[\s-]+(?:dhs?|mad)\s*\d"

#: Nombre puis devise (entre parenthèses ou crochets aussi), devise puis nombre,
#: somme en lettres, devise seule.
AVEC_DEVISE = re.compile(
    rf"{_FOURCHETTE}(?P<p>[(\[]\s*)?(?P<n>{_NOMBRE})(?(p)\s*[)\]]){_JUSQU_A_DEVISE}{_MULTIPLIE}"
    rf"(?P<o>[(\[]\s*)?(?:en\s+)?(?P<d>{_DEVISE}){_TAXE}{_FIN}(?(o)\s*[)\]])"
    rf"|(?<!\d)(?<!\d[{_ESP}])(?P<seul>{_NOMBRE})(?=\s*[(\[]\s*(?:en\s+)?(?P<ds>{_DEVISE}){_TAXE}{_FIN}(?!\s*:?\s*\d))"
    rf"|(?P<o2>[(\[]\s*)?{_DEBUT}(?P<d2>{_DEVISE}){_TAXE}{_FIN}(?(o2)\s*[)\]]){_APRES_DEVISE}"
    rf"(?:(?P<p2>[(\[]\s*)(?={_NOMBRE}\s*[)\]])|[(\[]\s*(?={_MILLIERS}))?(?P<n2>{_NOMBRE})(?:,[-–—]+(?!\d))?"
    rf"(?:[{_ESP}]?(?P<k2>mille|millions?|milliards?|k|(?-i:M))(?![^\W_]))?(?(p2)\s*[)\]])"
    rf"|(?!et\b)(?:\b(?:{_LETTRES})\b[\s-]+)*(?:de\s+|d['’])?\b(?:{_MOT_DIRHAM}|euros?)\b"
    rf"|(?!et\b)(?!{_PETIT_COMPTE})(?:\b(?:{_LETTRES})\b[\s-]+)+(?:dhs?|mad)\b"
    rf"|(?<![\w/.,-])\d{{3,}}(?:[{_ESP}]\d{{3}})*\s+balles\b"      # argot : « 900 balles »
    rf"|(?<![\w/.,-])\d+(?:[.,]\d+)?\s+(?:millions?|milliards?)\b(?:\s+d[e'’]\s*(?:dirhams?|dhs?|euros?))?"
    rf"|(?<![\w/.,-])(?:\d{{1,3}}(?:[{_ESP}.]\d{{3}})+|\d{{3,}}),[-–—]+(?![\w-])"      # « 1 200,- »
    rf"|درهم|دراهم",
    re.IGNORECASE)

#: « Montant 1 250 » : des milliers séparés ou des centimes sont une somme, sauf
#: si la suite décrit une PIÈCE de structure (cote, défaut, côté, matière, geste
#: de pose). « Montant 45 tordu », « Montant 1250 » restent un repère de pièce.
_SUITE_DE_PIECE = (
    r"\s*,?\s*(?:(?:x|×)(?![^\W\d_])|tord|pli[ée]|perc|cass|ray|rouill|fiss|fendu|ab[îi]m|desserr|d[ée]form|mal\s"
    r"|gauche|droit|c[ôo]t[ée]|en\s+(?:alu|acier|inox)|(?:du|de\s+la|de\s+l['’]|des)\s*"
    r"(?:portique|rail|toit|support|structure|fa[çc]ade|ch[âa]ssis|cadre|porte)"
    r"|[àa]\s+(?!(?:payer|r[ée]gler|encaisser|verser|voir|confirmer|v[ée]rifier|demander|r[ée]cup[ée]rer)\b)"
    r"[^\W\d_]+(?:er|ir|re)\b)")
_APRES_MONTANT = (
    rf"[{_ESP}]+(?:\d{{1,3}}(?:[{_ESP}.]\d{{3}})+(?:,\d{{2}})?|\d{{3,}},\d{{2}})(?![\w/-]|[,.]\d)"
    rf"(?!{_SUITE_DE_PIECE})")
#: Les NOMS d'argent : un nombre NU qu'ils introduisent est un montant.
_MOT_D_ARGENT = re.compile(
    r"\b(?:retenues?|factures?|prix|acomptes?|soldes?|avoirs?\s+d[e'’]|totaux|total"
    r"|montants?(?=\s*(?:[:=]|d[eu]\b|d['’]|des\b|total|ttc|ht|convenu|restant|pay|vers)"
    r"|\s+(?:est|[ée]tait|sera|fait)\s+(?:de\b|d['’]|\d)"
    rf"|{_APRES_MONTANT})"
    r"|p[ée]nalit[ée]s?|marges?|tarifs?|cautions?|primes?|avances?|budgets?|suppl[ée]ments?|gestes?\s+commercia\w+"
    r"|remises?(?!\s+en\s+(?:[ée]tat|place|service|conformit[ée]|route|main|peinture))"
    r"|co[uû]ts?|tranches?|devis\s+(?:de\b|d['’]|[àa]\b)|ch[èe]ques?|virements?|esp[èe]ces"
    r"|r[èe]glements?|encaissements?|paiements?|reste\s+[àa]\s+(?:payer|r[ée]gler|verser|encaisser))",
    re.IGNORECASE)
#: Les VERBES d'argent (payer, devoir, encaisser, verser, régler, rembourser,
#: facturer) : ils gouvernent DIRECTEMENT le nombre (« paie 12 000 », « doit
#: encore 3 200 ») — jamais « doit revenir le 15 ».
_VERBE_D_ARGENT = re.compile(
    r"\b(?:pa(?:ie(?:nt|ra|s)?|y(?:e|é|ée|és|ées|er|ez|ons|ait|aient|ant|era|eront))|r[ée]cup[éè]r\w+"
    r"|doi(?:t|s|vent)|d(?:oi)?ve\w*|devoir|devait|d[uû]e?s|dûe?|due|encaiss\w+|vers(?:e|é|er)\w*"
    r"|ret(?:ien(?:t|s|nent|dra)|en(?:u|ue|us|ir|ait|ons|ez))|co[uû]t(?:e|ent|ait|era|[ée]|er)|r[ée]clam\w+"
    r"|r[èeé]gl(?:e|é|er)\w*|rembours\w*|factur(?:e|é|er)\w*|n[ée]goci\w+|vend(?:u|ue|us|ues|re|s)?"
    r"|donn(?:e|é|ée|er|ait|ons)"
    # « Laisser 300 au gardien » : trois chiffres au moins, remis à une personne (jamais « laisser 300 au bord »).
    rf"|laiss(?:e|é|er|ez|ons)(?=\s+(?:encore\s+|environ\s+)?(?:\d{{1,3}}(?:[{_ESP}]\d{{3}})+|\d{{3,}})\s+"
    r"(?:(?:au|chez\s+le|pour\s+les?)\s+|(?:[àa]|chez|pour)\s+(?:la\s+|l['’]))"
    r"(?:gardien|concierge|voisin|client|ouvrier|[ée]quipe|chauffeur|livreur|ma[çc]on|syndic|locataire"
    r"|propri[ée]taire|technicien)(?:ne|e)?s?\b))(?![^\W\d_])", re.IGNORECASE)
#: Un nombre nu SUIVI d'un verbe d'argent (« reste 4 500 à encaisser »).
_A_PAYER = re.compile(
    r"[\s\u00a0\u202f]+(?:[àa]\s+(?:encaisser|payer|r[ée]gler|verser|facturer|rembourser)"
    r"|cash|comptant|(?:en\s+)?(?:esp[èe]ces|liquide)|en\s+ch[èe]que|par\s+(?:ch[èe]que|virement)|ttc|ht"
    r"|(?:de\s+|d['’])(?:retenue|solde|acompte|remise|p[ée]nalit[ée]|caution|avoir|frais)s?"
    r"|sur\s+l(?:e\s+|a\s+|['’])(?:r[èe]glement|solde|paiement|acompte|facture|prix|devis|total))\b", re.IGNORECASE)
#: « Reste 7 500 à la livraison » : trois chiffres au moins, jamais « reste 2 à poser ».
_RESTE = re.compile(rf"\breste(?:nt)?\s+(?:encore\s+)?(?=\d{{3}}|\d{{1,3}}[{_ESP}]\d{{3}})", re.IGNORECASE)
#: « Payé 40 000 sur 81 000 » : le second nombre est une somme aussi.
_SUR_TOTAL = re.compile(r"\s+sur\s+")
#: « Payé 1200/2400 » : deux sommes, pas une date (trois chiffres au moins).
_GROS = rf"(?:\d{{1,3}}(?:[{_ESP}]\d{{3}})+|\d{{3,}})"
_SUR = re.compile(rf"\s*:?\s*({_GROS}\s*/\s*{_GROS})(?!\d)")
#: Un mot de MESURE dans la proposition : le nombre nu est un relevé
#: (« Compteur total : 45872 », « Pression réglée : 3 »), jamais une somme.
_MESURE = re.compile(
    r"\b(?:compteurs?|pression|tension|index|relev[ée]s?|production|puissance|temp[ée]rature|intensit[ée]"
    r"|courant|couple|serrage|r[ée]sistance|isolement|d[ée]bit|niveau|longueur|hauteur|largeur|distance"
    r"|nombre|quantit[ée]|modules?|panneaux?|onduleurs?|batteries|coffrets?|crochets?|rails?|pi[èe]ces?"
    r"|strings?|cha[îi]nes?|fr[ée]quence|inclinaison|azimut"
    r"|irradiance|rendement|capacit[ée]|section|calibre)\b", re.IGNORECASE)
_DEBUT_DE_PROPOSITION = re.compile(r"[,;!?\n]|\.(?:\s|$)")
#: Avant le nombre, ce qui en fait un RANG ou une RÉFÉRENCE (« semaine 12 »,
#: « Pays 212 », « Facture ONEE 45872 » : un sigle, pas une devise).
_RANG = re.compile(
    r"(?:\b(?:semaine|rang[ée]e|panneau|[ée]tage|lot|phase|ligne|string|page|zone|num[ée]ro|pan|poste|pays|code"
    r"|r[ée]f[ée]rence|r[ée]f|bon|dossier)|n[°o]\.?)\s*$", re.IGNORECASE)
_SIGLE = re.compile(r"\b(?!(?:DHS?|MAD|TTC|HT|EUR|USD|TVA|DE|DU|DES|LE|LA|UN|MANQUE)\b)([A-ZÀ-Ý]{2,})\s$")
#: Un petit nombre suivi de « du / de la / des » est un rang (« Tranche 2 du
#: chantier », « Montant 3 du portique »).
_RANG_DU = re.compile(r"\s+(?:du|des|de\s+la|de\s+l['’])\b", re.IGNORECASE)
#: Ce qui sépare le NOM d'argent du nombre qu'il introduit : trois mots au
#: plus, ni virgule ni parenthèse (« Prix du câble à revoir, rangée 3… » :
#: rien n'est introduit).
_INTRODUIT = re.compile(
    r"[\s:=]*(?:[^\s,()]+\s+){0,3}[:=]?\s*"     # « prix convenu 4500 »
    r"|[^,;()\n]*[:=]\s*"                        # « Coût des travaux de reprise du mur : 4 800 »
    r"|\s*\(\s*|\s*,\s*soit\s+"                 # « Solde (4 500) », « Solde, soit 4 500 »
    # « retenue, après discussion avec le client, de 900 » : une incise entre deux virgules.
    r"|(?:(?<=retenue)|(?<=retenues)|(?<=acompte))\s*,[^,;()\n]*,\s*d[e'’]\s*", re.IGNORECASE)
#: Ce qui sépare le VERBE d'argent du nombre : rien, ou de petits mots.
_GOUVERNE = re.compile(
    r"[\s:=]*(?:(?:encore|toujours|d[ée]j[àa]|nous|vous|lui|leur|en|que|environ|bien|au\s+total|plus\s+de"
    r"|de|d['’]|un|le|les|seulement|ici|[àa]|client|clients)\s+){0,3}", re.IGNORECASE)
#: Après le nombre, un NOM D'OBJET en fait une quantité, jamais un montant
#: (« 3 câbles », « 4 chevrons ») : un mot au pluriel qui n'est ni un petit
#: mot ni un participe d'argent, ou un mois (« le 15 janvier »).
_QUANTITE = re.compile(
    r"[\s\u00a0\u202f]+(?!(?:sans|dans|mais|puis|vers|sous|plus|moins|alors|apr[èe]s|hors|toujours|jamais|nous|vous"
    r"|tous|toutes|depuis|pr[èe]s|tr[èe]s|parfois|vers[ée]s|pay[ée]e?s|remis|re[çc]ue?s|dus|dues|encaiss[ée]e?s"
    r"|r[ée]gl[ée]e?s|restante?s|nets|bruts|dirhams|euros|factur[ée]e?s|rembours[ée]e?s|convenue?s|pr[ée]vue?s"
    r"|promise?s|comptants?|esp[èe]ces|des|les|ces|ses|mes|tes|nos|vos|d[èe]s|pas|ils|cas|bas|ttc)\b)"
    r"(?:[^\W\d_]{2,}[sx]\b|janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre"
    r"|novembre|d[ée]cembre|c[âa]ble|chevron|tuile|rail|crochet|panneau|module|onduleur|batterie|coffret"
    r"|disjoncteur|rang[ée]e|[ée]tage)\b",
    re.IGNORECASE)
#: « retenue de 900 appliqués » : le participe parle de la somme, là seulement
#: (« Total 120 appliqués » compte des pièces).
_SOMME_DE = re.compile(r"\b(?:retenue|remise|p[ée]nalit[ée]|acompte)s?\s+d[e'’]\s*$", re.IGNORECASE)
_APPLIQUES = re.compile(r"\s+(?:appliqu[ée]e?s|d[ée]duite?s|accord[ée]e?s)\b", re.IGNORECASE)
#: « Reste 1 800 boulon à poser » : la petite fourniture écrite au singulier,
#: lue après « reste » SEULEMENT (« Payé 4 500 goulotte » est une somme).
_FOURNITURE = re.compile(
    rf"[{_ESP}]+(?:boulon|[ée]crou|rondelle|cheville|cosse|connecteur|collier|tige|profil[ée]"
    r"|goulotte|m[èe]tre|rouleau|touret|carton|fusible)\b", re.IGNORECASE)
#: ACHT1922 — « Il manque 1 800 » : des milliers séparés qui FINISSENT la
#: proposition, sans objet, sont une somme (décision du fondateur, 26/12/2026).
#: Un matériel nommé avant, ou dans la suite de la phrase, en fait une quantité
#: (« Vis : il manque 1 800 », « Il manque 1 800, des vis ») ; « Il manque 300 » aussi.
_MANQUE = re.compile(
    rf"(?:^|[.;!?,\n])\s*(?:mais\s+|et\s+)?il\s+(?:nous\s+|me\s+|lui\s+)?manque\s+(?:encore\s+|toujours\s+)?"
    rf"(?=\d{{1,3}}[{_ESP}]\d{{3}})", re.IGNORECASE)
_SANS_SUITE = re.compile(r"\s*(?:$|[.,;!?)\n])")
_MATERIEL = re.compile(
    r"\b(?:vis|boulon|[ée]crou|rondelle|cheville|cosse|connecteur|collier|tige|profil[ée]|goulotte|m[èe]tre|rouleau"
    r"|touret|carton|fusible|c[âa]ble|fil|tuile|rail|crochet|panneau|module|onduleur|batterie|coffret|disjoncteur"
    r"|chevron|brique|parpaing|agrafe|clip|bride|gaine|tube|pi[èe]ce|mat[ée]riel|visserie|fixation|patte|[ée]querre"
    r"|clou|joint|serre|embout|attache|lests?|plot|dalle|sac|ciment|quantit[ée]|stock)(?:s|x)?\b", re.IGNORECASE)
#: Un téléphone n'est jamais un montant.
_TELEPHONE = re.compile(r"(?:\+|00)?(?:212)?0?[5-8]\d{8}(?!\d)|0\d(?:[ .]\d\d){4}")
_FIN_DE_PROPOSITION = re.compile(r"[;!?\n]|\.(?:\s|$)")
#: Un nombre nu : ni morceau de référence, de date ou d'heure, ni
#: pourcentage, ni quantité d'une unité qui n'est pas de l'argent.
_NU = re.compile(
    rf"(?<![\w/.,\-°'+])(?<!\d[{_ESP}])(?<!\d:)(?:\d{{1,3}}(?:[{_ESP}]\d{{3}})+|\d+)(?:[.,]\d{{1,2}})?"
    rf"(?:[{_ESP}]?(?:mille|k)\b)?"
    rf"(?![\w/°]|[.,:]\d|-\d|[{_ESP}]\d|[{_ESP}]?%"
    rf"|[{_ESP}]?(?:jours?|j|h|heures?|min|mois|ans?|semaines?|fois|panneaux?|modules?"
    rf"|onduleurs?|batteries?|mm|cm|m|ml|m²|m2|m3|km|kg|g|l|litres?|kw|kwc|kwh|kva|v|a|ah|w|wc|°|e|er|[eè]me"
    rf"|pouces?|bars?|ohms?|hz|pi[eè]ces?"
    rf"|unit[ée]s?|personnes?|r[ée]serves?|photos?)\b)",
    re.IGNORECASE)


#: Après un PETIT nombre (un ou deux chiffres), un nom commun en fait une
#: quantité (« Récupérer 1 échelle ») — sauf un mot d'argent.
_OBJET = re.compile(
    rf"[{_ESP}]+(?!(?:mille|millions?|milliards?|mdh|kdh|dhs?|mad|dirhams?|euros?|balles|briques?|cash|comptant|ttc|ht"
    rf"|sur|pour|par|en|de|du|des|au|aux|et|ou|le|la|les|un|une|avant|apr[èe]s|maximum|minimum|max|min|environ"
    rf"|net|nets|brut)\b)[^\W\d_]{{3,}}", re.IGNORECASE)
#: Une ANNÉE après « de / en / depuis / fin / début » ou un mois.
_ANNEE = re.compile(
    r"(?:\b(?:de|d['’]|en|depuis|fin|d[ée]but|ann[ée]e|janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t"
    r"|septembre|octobre|novembre|d[ée]cembre)\s*)$", re.IGNORECASE)


def _est_une_somme(texte, nombre):
    """Le nombre nu n'est ni un téléphone ni une quantité d'objets."""
    avant = texte[:nombre.start()]
    sigle = _SIGLE.search(avant)
    if sigle and (_MOT_D_ARGENT.fullmatch(sigle.group(1)) or _VERBE_D_ARGENT.fullmatch(sigle.group(1))):
        sigle = None                     # « SOLDE 4 500 » : un mot d'argent crié, pas un sigle
    depart = max((m.end() for m in _DEBUT_DE_PROPOSITION.finditer(avant)), default=0)
    chiffres = nombre.group().strip()
    if chiffres.isdigit() and ((len(chiffres) <= 2 and _OBJET.match(texte, nombre.end()))
                               or (len(chiffres) == 4 and chiffres[:2] in ('19', '20')
                                   and _ANNEE.search(avant))):
        return False
    return not (_TELEPHONE.match(texte, nombre.start())
                or (_QUANTITE.match(texte, nombre.end())
                    and not (_APPLIQUES.match(texte, nombre.end()) and _SOMME_DE.search(avant)))
                or _MESURE.search(avant, depart)
                or _RANG.search(avant) or sigle
                or (len(nombre.group()) <= 2 and _RANG_DU.match(texte, nombre.end())))


#: Une DATE n'est jamais un montant : un nombre suivi d'un mois (entier ou
#: abrégé) ou précédé de « le / du / au / jusqu'au » — « Pose du 24 déc. ».
_MOIS = re.compile(
    r"\s*(?:janv(?:ier|\.)?|f[ée]vr(?:ier|\.)?|mars|avr(?:il|\.)?|mai|juin|juil(?:let|\.)?|ao[uû]t"
    r"|sept(?:embre|\.)?|oct(?:obre|\.)?|nov(?:embre|\.)?|d[ée]c(?:embre|\.)?)(?![^\W\d_])", re.IGNORECASE)
_AVANT_UN_JOUR = re.compile(
    r"(?:\b(?:le|du|au|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)|\bjusqu['’]au)\s+$", re.IGNORECASE)


def _est_une_date(texte, debut, fin):
    """Le nombre nu ``texte[debut:fin]`` (sans mot de monnaie) est un jour."""
    morceau = texte[debut:fin]
    if not morceau.strip().isdigit() or len(morceau.strip()) > 2:
        return False
    return bool(_MOIS.match(texte, fin) or _AVANT_UN_JOUR.search(texte, max(0, debut - 12), debut))


#: Un nombre écrit en K (« 10K », « 12 k ») est le calibre d'un appareil. Il
#: n'est une somme que si un mot d'argent le touche ou le gouverne directement
#: (fondateur, 27/12/2026 : « il faut just cacher les prix rien dautre »).
_EN_K = re.compile(
    rf"(?<![\w/.,\-°+])(?<!\d[{_ESP}])\d+(?:[.,]\d+)?[{_ESP}]?k\b(?!-?\w)(?!\s?(?:ohms?|Ω|va|w|wc|wh|g|m|v|a|hz)\b)",
    re.IGNORECASE)
_NOMS_D_APPAREIL = (
    r"(?:onduleurs?|variateurs?|batteries?|hybrides?|micro-?onduleurs?|pompes?|coffrets?|disjoncteurs?|panneaux?"
    r"|modules?|chargeurs?|bornes?|r[ée]gulateurs?|groupes?|moteurs?|stockage|installations?|centrales?"
    r"|deye|huawei|veichi|growatt|sungrow|solis|goodwe|sma|fronius|victron|sofar|solax|schneider|ingeteam|kstar"
    r"|dyness|pylontech|byd|felicity|sigenergy|enphase|solaredge|abb|invt|must)")
_APPAREIL = re.compile(rf"\b{_NOMS_D_APPAREIL}\b", re.IGNORECASE)
#: Un geste de chantier : ce que la phrase pose, règle ou remplace est un appareil.
_GESTE = re.compile(
    r"\b(?:install|pos(?:e|é|er)|mont(?:e|é|er)|mett|mis|remplac|raccord|livr|branch|pass(?:e|é|er)|limit|brid|r[ée]gl"
    r"|configur|param[ée]tr|chang|pr[ée]v|test|v[ée]rifi|d[ée]pos|d[ée]mont|command|charg|apport)\w*", re.IGNORECASE)
#: « un 12K », « du 12K » : l'appareil, jamais une somme.
_ARTICLE_D_APPAREIL = re.compile(r"\b(?:une?|le|la|du|au|ce|cet|cette|notre|votre|son|mon|leur)\s+$", re.IGNORECASE)
#: Ce qui, juste APRÈS « 45K », en fait un prix.
_PRIX_APRES_K = re.compile(
    r"\s+(?:(?:la|par)\s+pi[èe]ce|(?:l['’]|par\s+|[àa]\s+l['’])unit[ée]|unitaires?|chacune?s?|nets?|bruts?"
    r"|hors\s+taxes?|tva)(?![^\W\d_])", re.IGNORECASE)
_A_REGLER = re.compile(r"\s+[àa]\s+(?:r[ée]gler|facturer)\b", re.IGNORECASE)
#: « 12K payés hier », en tête de proposition seulement : la somme payée
#: (« Onduleur Deye 12K payé » parle de l'onduleur).
_PAYES = re.compile(r"\s+(?:pay|vers|encaiss|factur|rembours|n[ée]goci)[ée]e?s?\b", re.IGNORECASE)
#: Les tournures d'un prix qui touchent « 45K » : seules, ou suivies de « à ».
_PRIX_AVANT_K = re.compile(
    r"\b(?:px|p\.?\s?u|vaut|val(?:oir|eurs?)|sommes?|achats?|achet[ée]e?s?|achète|moyennant|rabais|promo\w*)\.?"
    r"\s*:?\s+(?:(?:de|d['’]|[àa]|pour|environ)\s+)?$", re.IGNORECASE)
_ACCORD_AVANT_K = re.compile(
    r"\b(?:offres?|offert|propos\w+|(?P<ok>accord\w*|ok)|concurren\w+|march[ée])\s+(?P<lien>[àa]|de|pour)\s+"
    r"(?:environ\s+)?$", re.IGNORECASE)
#: « OK pour 10K hybride », « Prix 10K hybride » : le matériel nommé juste après
#: le nombre en K en fait un calibre, pas la somme convenue.
_PHASES = r"hybrides?|tri(?:phas[ée]e?s?)?|mono(?:phas[ée]e?s?)?"
_HYBRIDE_APRES_K = re.compile(rf"\s+(?:{_PHASES})(?![^\W\d_])", re.IGNORECASE)
_CALIBRE_NOMME = re.compile(
    rf"\s+(?:en\s+)?(?:{_PHASES}|kwc?|kva|{_NOMS_D_APPAREIL})(?![^\W\d_])(?!\s+(?:compris|inclus))",
    re.IGNORECASE)
_NOM_DE_PRIX = re.compile(r"\b(?:prix|tarifs?|devis|factures?|co[uû]ts?|budgets?)\s+(?:d[eu]\s+)?$", re.IGNORECASE)
_ENTRE = r"(?:entre\s+|de\s+)?"
#: « Prix onduleurs : Deye 12K, Huawei 15K » : la liste de prix annoncée par
#: deux-points, tant que chaque ligne porte un nombre et ne dit aucun geste.
_LISTE_DE_PRIX = re.compile(
    r"\b(?:prix|px|tarifs?|co[uû]ts?|budgets?|n[ée]goci\w+)(?![^\W\d_])[^.:,;!?\n\d]*:(?!\s*\d)", re.IGNORECASE)
_LIGNE_DE_LISTE = re.compile(r"\s*([^,;.!?\n]+)(?:[,;\n]|$|\.|[!?])")
_SUR_K = re.compile(r"\s*(?:sur|au\s+lieu\s+de|contre|[àa]|ou|et|/|-)\s*$", re.IGNORECASE)
_RESTE_K = re.compile(r"\breste(?:nt)?\s+(?:encore\s+)?$", re.IGNORECASE)


def _convenu_en_k(texte, depart, proche, debut, fin):
    """« Offre à 45K », « OK pour 45K » : la somme convenue — jamais le calibre
    d'un matériel nommé (« OK pour 10K hybride », « Onduleur OK pour 10K »)."""
    accord = _ACCORD_AVANT_K.search(texte, depart, debut)
    if not accord:
        return False
    if accord.group('lien').lower() in ('à', 'a'):
        return True
    return not (_CALIBRE_NOMME.match(texte, fin)
                or (accord.group('ok') and _APPAREIL.search(texte, proche, debut)))


def _liste_de_prix(texte):
    """Les bornes des lignes de liste qui FINISSENT par un nombre en K."""
    for tete in _LISTE_DE_PRIX.finditer(texte):
        ligne = _LIGNE_DE_LISTE.match(texte, tete.end())
        while ligne and re.search(r"\d", ligne.group(1)) and not _GESTE.search(ligne.group(1)):
            yield ligne.start(1), ligne.start(1) + len(ligne.group(1).rstrip())
            ligne = _LIGNE_DE_LISTE.match(texte, ligne.end()) if ligne.end() > ligne.start() else None


def _gouverne_en_k(texte, depart, debut):
    """Un mot d'argent introduit DIRECTEMENT le « 12K » qui commence à
    ``debut`` : ni appareil ni geste de chantier entre les deux, sauf quand
    deux-points ou une parenthèse l'annoncent (« Prix onduleur : 12K »)."""
    if _ARTICLE_D_APPAREIL.search(texte, depart, debut):
        return False
    if _NOM_DE_PRIX.search(texte, depart, debut) and _HYBRIDE_APRES_K.match(texte, _EN_K.match(texte, debut).end()):
        return False                     # « Prix 10K hybride » : le prix de l'appareil, non écrit
    for mots, lien in ((_MOT_D_ARGENT, _INTRODUIT), (_VERBE_D_ARGENT, _GOUVERNE)):
        for mot in mots.finditer(texte, depart, debut):
            entre = re.sub(rf"\b{_ENTRE[:-1]}$", '', texte[mot.end():debut])
            if not lien.fullmatch(entre):
                continue
            annonce = re.search(r"(?:[:=(]|\bsoit)\s*$", entre)
            if annonce or not (_APPAREIL.search(entre) or _GESTE.search(entre)
                               or (_GESTE.match(mot.group()) and _APPAREIL.search(texte, depart, debut))):
                return True
    return False


def _sommes_en_k(texte):
    """Les ``(début, fin)`` des nombres en K qui sont des SOMMES. Sans marque
    d'argent directe, « 10K » est un calibre et reste lisible."""
    listes, precedente = [], None
    for m in _EN_K.finditer(texte):
        debut, fin = m.span()
        if not listes:
            listes = list(_liste_de_prix(texte)) or [(-1, -1)]
        depart = max((b.end() for b in _FIN_DE_PROPOSITION.finditer(texte, 0, debut)), default=0)
        proche = max((b.end() for b in _DEBUT_DE_PROPOSITION.finditer(texte, 0, debut)), default=0)
        appareil = _APPAREIL.search(texte, proche, debut)
        suite = _A_PAYER.match(texte, fin) and not (appareil and _A_REGLER.match(texte, fin))
        if (suite or _PRIX_APRES_K.match(texte, fin)
                or (not texte[proche:debut].strip() and _PAYES.match(texte, fin))
                or any(a <= debut and fin == b for a, b in listes)
                or (precedente and _SUR_K.fullmatch(texte, precedente, debut))
                or _PRIX_AVANT_K.search(texte, depart, debut)
                or _convenu_en_k(texte, depart, proche, debut, fin)
                or (_RESTE_K.search(texte, depart, debut) and _SANS_SUITE.match(texte, fin))
                or _gouverne_en_k(texte, depart, debut)):
            precedente = fin
            yield debut, fin
        else:
            precedente = None


#: « DH 125 A », « DH 63 4P » : la gamme DH d'un disjoncteur et son calibre. Une
#: grandeur électrique suit le nombre : ce n'est jamais un prix. « A » reste la
#: préposition d'une phrase criée (« DH 900 A PAYER », « DH 900 A KARIM »).
_GRANDEUR_DH = re.compile(
    rf"[{_ESP}]?(?:(?P<a>A)\b(?!['’])(?!\s+(?:PAYER|R[EÉ]GLER|ENCAISSER|VERSER|FACTURER|REMBOURSER|VOIR)\b)"
    rf"|(?:(?i:amp[èe]res?|k[aAvVwW]|m[aA])|[VW]|[1-4]\s?[Pp](?:\+N)?)\b)")
#: « DH » puis un nombre entier : la forme commune d'une référence (« Coffret DH 63 »)
#: et d'un prix (« DH 900 »). Des milliers ou des centimes ne sont jamais une référence.
_DH_ET_NOMBRE = re.compile(
    rf"{_DEBUT}(?P<dh>dhs?)[{_ESP}-]?(?P<c>\d+)(?!\d|[.,'’]\d|[{_ESP}]\d{{3}}(?!\d))", re.IGNORECASE)
_CALIBRES = frozenset(('16', '20', '25', '32', '40', '50', '63', '80', '100', '125', '160', '200', '250'))
_APPAREILLAGE = (r"(?:coffrets?|armoires?|disjoncteurs?|disj|diff[ée]rentiels?|interrupteurs?|sectionneurs?"
                 r"|calibres?|parafoudres?|parasurtenseurs?)")
#: L'appareillage nommé AVANT (« Coffret AC DH 63 »), quatre mots au plus : ni
#: destinataire ni dépense entre les deux (« Coffret remis au gardien DH 50 »).
_APPAREILLAGE_AVANT = re.compile(
    rf"\b{_APPAREILLAGE}\b\.?(?:\s+(?!(?:[àa]|au|aux|chez|pour|par|avec|sans|remis\w*|donn\w+|gardien\w*|nacelle"
    r"|location|transport|taxi|gasoil|carburant|p[ée]age|main|repas|pourboire)\b)[^\s:=]+){0,4}\s+$", re.IGNORECASE)
_APPAREILLAGE_APRES = re.compile(
    rf"\s+(?:diff[ée]rentiel|(?:du|des|de\s+l['’]|dans\s+(?:le|l['’]))\s*{_APPAREILLAGE})\b", re.IGNORECASE)
#: « Poser DH 63 » : l'ordre de pose nomme un appareil (jamais « Pose DH 63 »).
_ORDRE_DE_POSE = re.compile(
    r"\b(?:poser|posez|installer|installez|remplacer|remplacez|raccorder|raccordez|brancher|branchez)\s+"
    r"(?:(?:le|les|un|deux|trois)\s+)?$", re.IGNORECASE)
#: Une QUANTITÉ d'appareils devant la référence (« 2 DH 63 »).
_QUANTITE_AVANT = re.compile(
    rf"(?:^|[,;(\n/+]|\b(?:et|puis|ou|poser|posez|installer|installez|{_APPAREILLAGE}))\s*"
    r"(?:[1-9]|1[0-2])\s?x?\s+$", re.IGNORECASE)
_NOMBRE_AVANT = re.compile(rf"\d[{_ESP}]?x?[{_ESP}]*[-–]?[{_ESP}]*$", re.IGNORECASE)
_ANNONCE_UN_PRIX = re.compile(r"(?:[:=]|\b(?:[àa]|pour|soit))\s*$", re.IGNORECASE)
#: « Coffret DH 40 et DH 63 » : la liste prolonge la référence, dans les deux sens.
_LIEN_DE_REFERENCES = re.compile(
    r"\s*(?:,|/|\+|\b(?:et|puis|ou|par|ainsi\s+que)\b|,\s*(?:et|puis|ou)\b)\s*"
    r"(?:(?:une?|le|la|les|du|deux|trois|[1-9]|1[0-2])\s?x?\s+)?", re.IGNORECASE)
#: Les bornes de la proposition où se juge une gamme : un montant écrit
#: ailleurs dans le compte rendu ne change rien à « Coffret DH 63 ».
_BORNE_DE_GAMME = re.compile(r"[,;!?()\n]|\.(?:\s|$)|\s(?:et|mais|puis|-|–)\s", re.IGNORECASE)
_TOURNURE_DE_PRIX = re.compile(
    r"\b(?:ach(?:at|et|èt)\w*|devis|offre\w*|propos\w+|px|p\.?\s?u|(?:la|par)\s+pi[èe]ce|unitaires?|chacune?s?|nets?"
    r"|bruts?|hors\s+taxes?|ht|ttc|tva|rabais|promo\w*|ch(?:er|ère)s?|vaut|val(?:oir|eur)\w*|sommes?|cash|comptant"
    r"|liquide)(?![^\W\d_])", re.IGNORECASE)


def _unite_apres(texte, dh):
    """La fin de l'unité électrique qui suit « DH 125 » (« A », « 4P »), ou None."""
    unite = _GRANDEUR_DH.match(texte, dh.end())
    if unite and not (unite.group('a') and re.match(r"\s+[A-ZÀ-Ý]", texte[unite.end():])
                      and not _APPAREIL.search(texte, 0, dh.start())):
        return unite.end()
    return None


def _parle_d_argent(texte, dh):
    """La proposition de « DH 63 » dit un prix : mot ou verbe d'argent, tournure
    de prix, ou une autre devise qui ne porte pas son propre nombre."""
    gauche = max((m.end() for m in _BORNE_DE_GAMME.finditer(texte, 0, dh.start())), default=0)
    borne = _BORNE_DE_GAMME.search(texte, dh.end())
    droite = borne.start() if borne else len(texte)
    ici = texte[gauche:droite]
    if any(m.search(ici) for m in (_MOT_D_ARGENT, _VERBE_D_ARGENT, _TOURNURE_DE_PRIX)):
        return True
    reste = _DH_ET_NOMBRE.sub(' ', texte[gauche:dh.start()]) + ' ; ' + _DH_ET_NOMBRE.sub(' ', texte[dh.end():droite])
    reste = re.sub(rf"{_NOMBRE}[{_ESP}]*{_DEVISE}{_FIN}", ' ', reste, flags=re.IGNORECASE)
    return bool(re.search(_DEBUT + _DEVISE + _FIN, reste, re.IGNORECASE))


def _references_dh(texte):
    """Les ``(début, fin)`` des « DH n » qui nomment un APPAREIL : une unité
    électrique suit (« DH 125 A »), l'appareillage est nommé dans la même
    proposition (« Coffret DH 63 à refixer »), ou la référence prolonge une liste
    (« Coffret DH 40 et DH 63 »). Sans unité, le doute fait une somme."""
    tous = list(_DH_ET_NOMBRE.finditer(texte))
    fins = {i: fin for i, fin in ((i, _unite_apres(texte, dh)) for i, dh in enumerate(tous)) if fin}
    certaines = set(fins)
    possibles = {i: dh for i, dh in enumerate(tous)
                 if i not in fins and dh.group('dh') == 'DH' and dh.group('c') in _CALIBRES
                 and not _parle_d_argent(texte, dh)}
    ancrables = {i for i, dh in possibles.items()
                 if not _ANNONCE_UN_PRIX.search(texte, 0, dh.start())
                 and (not _NOMBRE_AVANT.search(texte, 0, dh.start()) or _QUANTITE_AVANT.search(texte, 0, dh.start()))}
    for i in ancrables:
        dh = tous[i]
        gauche = max((m.end() for m in _BORNE_DE_GAMME.finditer(texte, 0, dh.start())), default=0)
        if (_APPAREILLAGE_AVANT.search(texte, gauche, dh.start()) or _APPAREILLAGE_APRES.match(texte, dh.end())
                or _ORDRE_DE_POSE.search(texte, gauche, dh.start())):
            fins[i] = dh.end()
    for sens in (range(1, len(tous)), range(len(tous) - 1, 0, -1)):
        for j in sens:
            un, deux = (j - 1, j) if sens.step > 0 else (j, j - 1)
            if (un in fins and deux in ancrables and deux not in fins and _LIEN_DE_REFERENCES.fullmatch(
                    texte, fins.get(j - 1, tous[j - 1].end()), tous[j].start())):
                fins[deux] = tous[deux].end()
    # Un « DH n » de la même phrase, hors de toute gamme, rend le doute à tous
    # (« Coffret DH 63, vis DH 40 » : une liste de prix).
    for i in set(possibles) - set(fins):
        fin = _FIN_DE_PROPOSITION.search(texte, tous[i].end())
        debut = max((m.end() for m in _FIN_DE_PROPOSITION.finditer(texte, 0, tous[i].start())), default=0)
        for j in set(fins) - certaines:
            if debut <= tous[j].start() and (not fin or tous[j].end() <= fin.start()):
                del fins[j]
    return [(tous[i].start(), fins[i]) for i in sorted(fins)]


#: Une RÉFÉRENCE collée au premier groupe d'un nombre. Listes FERMÉES : une
#: capitale seule autre que A (« B51 900 DH », « C16 900 DH ») ou un préfixe de
#: produit connu (« MC4 900 DH »). Tout autre mot collé (« CHQ20 000 DH »,
#: « PAR51 900 DH », « C'EST7 500 DH ») laisse le nombre entier.
_REFERENCE = re.compile(r"(?<![^\s(:;,])(?:[B-Z]|MC|JKM|JAM|LR|TSM)$")
#: « F-2026-0042 900 DH » : le numéro d'une pièce, reconnu à son dernier groupe,
#: qu'aucun millier ne commence (zéro en tête, ou quatre chiffres).
_NUMERO_DE_PIECE = re.compile(r"(?<![^\W_])[A-Z]{1,3}-(?:\d+-)+$")
_GROUPE_DE_PIECE = re.compile(rf"(?:0\d+|\d{{4,}})[{_ESP}]+(?=[1-9])")
_PREMIER_GROUPE = re.compile(rf"\d+[{_ESP}]+(?=[1-9])")


#: « le 12/11 900 DH », « le 12/11/2026 900 DH » : la fin de la date n'est pas un millier.
_JOUR_AVANT = re.compile(r"\b(?:le|du|au)\s+\d{1,2}/(?:\d{1,2}/)?$", re.IGNORECASE)
_BIEN_GROUPE = re.compile(rf"\d{{1,3}}(?:[{_ESP}.]\d{{3}})*(?:,\d+)?")
_APRES_TELEPHONE = re.compile(rf"(?:{_TELEPHONE.pattern})[{_ESP}]+(?=[1-9])")
_NOMBRE_APRES = re.compile(rf"[{_ESP}]*:?[{_ESP}]*(?P<s>{_NOMBRE})")


def _voisin_avant(texte, debut, fin):
    """La fin de ce qui, dans ``texte[debut:fin]``, n'est PAS le montant : une
    référence, un numéro de pièce, un rang (« lot 4 1 200 DH »), un téléphone,
    une date. ``debut`` quand tout le nombre est le montant."""
    if _REFERENCE.search(texte, 0, debut) or _JOUR_AVANT.search(texte, 0, debut):
        voisin = _PREMIER_GROUPE.match(texte, debut, fin)
    elif _NUMERO_DE_PIECE.search(texte, 0, debut):
        voisin = _GROUPE_DE_PIECE.match(texte, debut, fin)
    elif _TELEPHONE.match(texte, debut):
        voisin = _APRES_TELEPHONE.match(texte, debut, fin)
    elif _RANG.search(texte, 0, debut) and not _BIEN_GROUPE.fullmatch(texte, debut, fin):
        voisin = _PREMIER_GROUPE.match(texte, debut, fin)
    else:
        voisin = None
    return voisin.end() if voisin else debut


def _devise_du_suivant(texte, m):
    """« Rangée 3 - DH 900 » : la devise porte le nombre qui la SUIT, « 3 » reste."""
    if not m.group('n') or m.group('o') or m.group('k'):
        return False
    suivant = _NOMBRE_APRES.match(texte, m.end('d'))
    if not suivant or not re.fullmatch(r"\d{1,2}", m.group('n')):
        return False
    return bool(re.match(_MILLIERS, suivant.group('s')) or _RANG.search(texte, 0, m.start('n'))
                or _A_PAYER.match(texte, suivant.end()) or _PAYES.match(texte, suivant.end()))


def _fin_du_montant(texte, m):
    """La fin de l'expression : ni un bout du mot suivant (« DH 63 4P »,
    « DH 900 3 panneaux »), ni un reste oublié (« 12 DH 50 »)."""
    fin = m.end()
    if m.group('n2'):
        coupe = re.search(rf"[{_ESP}]\d+$", m.group('n2'))
        if coupe and fin == m.end('n2') and (
                re.match(r"[^\W\d_]", texte[fin:])
                or (len(coupe.group()) < 4 and (_QUANTITE.match(texte, fin) or re.match(r"/\d", texte[fin:])))):
            return fin - len(coupe.group())
        en_k = _EN_K.match(texte, m.start('n2'))
        return max(fin, en_k.end()) if en_k else fin     # « DH 12K »
    if m.group('n') and fin == m.end('d'):
        suivant = _NOMBRE_APRES.match(texte, fin)
        if suivant and _SANS_SUITE.match(texte, suivant.end()):
            return suivant.end()
    return fin


def _avec_devise(texte):
    """``(début, fin, nombre, correspondance)`` de chaque somme écrite avec sa
    devise — la référence collée au premier groupe n'en fait pas partie, un
    calibre de matériel n'en est pas une."""
    references = _references_dh(texte)
    m = AVEC_DEVISE.search(texte)
    while m:
        debut, fin = m.span()
        reference = next(((a, b) for a, b in references if a < fin and b > debut), None)
        if reference:
            # « 2 DH 63 » est une quantité ; « 900 DH 125 A » porte une somme avant la référence.
            if m.group('n') and m.start('n') < reference[0] and not re.fullmatch(r"[1-9]|1[0-2]", m.group('n')):
                yield m.start('n'), m.end('n'), m.group('n'), m
            suite = reference[1]
        elif _devise_du_suivant(texte, m):
            suite = m.start('d')
        else:
            fin = _fin_du_montant(texte, m)
            nombre = m.group('n') or m.group('seul') or m.group('n2')
            if m.group('n') and debut == m.start('n'):
                debut = _voisin_avant(texte, debut, m.end('n'))
                nombre = texte[debut:m.end('n')]
            elif m.group('n2'):
                nombre = texte[m.start('n2'):min(fin, m.end('n2'))]
            yield debut, fin, nombre, m
            suite = fin
        m = AVEC_DEVISE.search(texte, max(suite, m.start() + 1))


#: La borne BASSE d'une fourchette, juste avant la somme qui porte la devise :
#: « 500 à », « entre 500 et », « 500- », « 500 ou ». Un tiret détaché ne lie que
#: deux nombres du même ordre (« Onduleur 5 - 900 DH » : 5 reste).
_BORNE_BASSE = re.compile(
    rf"(?:(?P<entre>\bentre\s+)|(?<![\w/°])(?<!\d[.,])(?<!\w-))"
    rf"(?P<n>\d{{1,3}}(?:[{_ESP}.]\d{{3}})+(?:,\d+)?|\d+(?:[.,]\d+)?)(?:[{_ESP}]?(?:mille|millions?|k)\b)?"
    rf"(?:\s+(?:(?P<a>[àa])|ou|jusqu['’][àa])\s+|[-–—]|(?P<detache>[{_ESP}]+[-–—][{_ESP}]*|[-–—][{_ESP}]+)"
    rf"|(?(entre)\s+et\s+|(?!)))$", re.IGNORECASE)


#: « 2 ou 3 DH 63 » : des quantités devant une référence, jugées ailleurs.
_DES_DH = re.compile(rf"(?:[1-9]|1[0-2])[{_ESP}]DH[{_ESP}](?:{'|'.join(sorted(_CALIBRES))})(?!\d)")


def _debut_de_fourchette(texte, debut):
    """Le début de la fourchette dont la borne haute commence à ``debut`` (ou
    ``debut``). Un rang, un jour, un téléphone ou un calibre (« 125 A ») n'en
    est pas une."""
    while True:
        basse = _BORNE_BASSE.search(texte, max(0, debut - 60), debut)
        haute = re.match(_NOMBRE, texte[debut:debut + 60])
        if not basse or not haute or _DES_DH.match(texte, debut):
            return debut
        ici, fin = basse.span('n')
        petit = len(basse.group('n')) <= 2
        telephone = any(t.end() > ici for t in _TELEPHONE.finditer(texte, max(0, ici - 20), fin))
        if (telephone or _est_une_date(texte, ici, fin)
                or (basse.group('a') == 'A' and basse.group('n') in _CALIBRES)
                or (petit and (_RANG.search(texte, 0, ici) or (
                    basse.group('detache') and _valeur(basse.group('n')) * 10 < _valeur(haute.group()))))):
            return debut
        debut = basse.start()


def portees(texte):
    """Les portées ``(début, fin)`` de chaque montant écrit de ``texte``,
    dans l'ordre, sans chevauchement."""
    if not isinstance(texte, str) or not texte:
        return []
    trouvees = list(_sommes_en_k(texte))
    for debut, fin, _nombre, m in _avec_devise(texte):
        trouvees.append((min(debut, _debut_de_fourchette(texte, max(debut, m.start('n')))), fin))
    for mots, lien in ((_MOT_D_ARGENT, _INTRODUIT), (_VERBE_D_ARGENT, _GOUVERNE)):
        for mot in mots.finditer(texte):
            fin = _FIN_DE_PROPOSITION.search(texte, mot.end())
            borne = fin.start() if fin else len(texte)
            sur = _SUR.match(texte, mot.end())
            if sur:
                trouvees.append(sur.span(1))
            for m in _NU.finditer(texte, mot.end(), borne):
                if (lien.fullmatch(texte, mot.end(), m.start()) and not _EN_K.match(texte, m.start())
                        and _est_une_somme(texte, m)):
                    trouvees.append(m.span())
    trouvees += [m.span() for m in _NU.finditer(texte)
                 if _A_PAYER.match(texte, m.end()) and not _EN_K.match(texte, m.start())
                 and _est_une_somme(texte, m)]
    for reste in _RESTE.finditer(texte):
        m = _NU.match(texte, reste.end())
        if m and not _FOURNITURE.match(texte, m.end()) and _est_une_somme(texte, m):
            trouvees.append(m.span())
    for manque in _MANQUE.finditer(texte):
        m = _NU.match(texte, manque.end())
        if m and _SANS_SUITE.match(texte, m.end()) and _est_une_somme(texte, m):
            fin = _FIN_DE_PROPOSITION.search(texte, m.end())
            if not (_MATERIEL.search(texte, 0, m.start())
                    or _MATERIEL.search(texte, m.end(), fin.start() if fin else len(texte))):
                trouvees.append(m.span())
    for _debut, fin in list(trouvees):
        sur = _SUR_TOTAL.match(texte, fin)
        m = sur and _NU.match(texte, sur.end())
        if m and _est_une_somme(texte, m):
            trouvees.append(m.span())
    sortie = []
    for debut, fin in sorted(set(trouvees)):
        if _est_une_date(texte, debut, fin):
            continue
        if sortie and debut < sortie[-1][1]:
            sortie[-1] = (sortie[-1][0], max(fin, sortie[-1][1]))
        else:
            sortie.append((debut, fin))
    return sortie


# --- D-CHL5-92 : le nombre NU qui ressemble à un prix --------------------------
#: Des milliers écrits avec un séparateur : « 18 500 », « 18.500 », « 18'500 ».
_GROUPES = rf"\d{{1,3}}(?:[{_ESP}.,'’]\d{{3}})+"
_COLLE_A_RIEN = r"(?<![\w/°#@&])(?<!\d[.,])(?<!\w-)"
_AVANT_NU = rf"{_COLLE_A_RIEN}(?<!\d[{_ESP}])"
#: Les FORMES d'un prix nu : « 12K » (k), « 2M » (m), quatre chiffres ou plus
#: (long), un pourcentage (pct). Un nombre collé à une lettre, une date ou une
#: référence (« SUN2000 », « 15/01/2027 », « 2026-0412 ») n'a aucune de ces formes.
#: « 12K » n'a qu'un contexte technique, la marque de matériel listée juste devant
#: (« Huawei 10K »), « 2M » aucun ; sinon, seule une unité écrite juste derrière
#: (« 10 k W », « 2 MΩ ») en fait autre chose qu'un prix.
_FORMES_DE_PRIX = {
    'k': re.compile(
        rf"{_COLLE_A_RIEN}(?:{_GROUPES}|\d+(?:[.,]\d+)?)(?:[{_ESP}]?k?[{_ESP}]?[/–-][{_ESP}]?\d+(?:[.,]\d+)?)?"
        rf"[{_ESP}]?k\b(?!\w|-[A-Z]*\d|[{_ESP}](?:ohms?|Ω|(?-i:VA|W|Wc|Wh|V|Hz|BTU))(?![\w'’]))", re.IGNORECASE),
    'm': re.compile(rf"{_COLLE_A_RIEN}\d+(?:[.,]\d+)?[{_ESP}]?M\b(?!-?\w|['’]|\.\s+[A-ZÀ-Ý])(?!\s?(?:[Oo]hms?|Ω)\b)"),
    'long': re.compile(
        rf"(?:(?<=\+)\d{{1,3}}(?:[{_ESP}]\d{{2,4}}){{3,}}"
        rf"|{_AVANT_NU}(?:{_GROUPES}(?:[.,]\d{{1,2}})?[{_ESP}]?[-–/][{_ESP}]?{_GROUPES}|\d{{2,}}00[-–]\d{{2,}}00"
        rf"|{_GROUPES}|\d{{1,3}}(?:[.,]\d{{1,2}})?[{_ESP}]mille\b)(?:[.,]\d{{1,2}})?"
        rf"|{_COLLE_A_RIEN}\d{{4,}}(?:[{_ESP}]\d{{4}}(?!\d))*(?:[.,]\d{{1,2}})?)"
        rf"(?!\w|/\d|[.,:]\d|-\w|[{_ESP}]?(?:%|k\b))", re.IGNORECASE),
    'pct': re.compile(
        rf"(?<![\w/])(?<!\d[.,])(?<!\w-)(?:{_GROUPES}|\d+)(?:[.,]\d+)?[{_ESP}]?"
        r"(?:%(?!\w)|pour\s?cents?\b|pct\b)", re.IGNORECASE),
}

#: Une unité ÉCRITE DERRIÈRE le nombre. Celles qui sont aussi un mot (« va », « ma »,
#: « pas », « a ») gardent leurs majuscules ; ni « min » (« 4500 min » : au moins), ni
#: « fois », ni « mois » (« 4500 mois ») n'en sont une ici.
_UNITES = (
    rf"[{_ESP}]?(?:(?-i:A(?=\s*(?:$|[^\w\s'’]|\d|(?:max|en|et|ou|sur|par|cr[êe]te|AC|DC)\b))|[VWNJhjmgl]|L|[KMG]o"
    r"|VA|M[AW]|m[AV]|Pa|Wc)|v[ad]c|k(?:va|w|v|a)|kvar"
    r"|kwc|[km]?wh|m?ah|[km]?hz|tr\s?/\s?(?:min|mn)|rpm|mn|ms|mm[²2]?|cm[²2³3]?|dm|ml"
    r"|m[²³23]|km|kg|mg|litres?|m?bars?|kpa|psi|n\.?m|[kmg]?(?:Ω|ohms?)|°\s?[cf]?|degr[ée]s?|btu|lux|lumens?|lm|db"
    r"|ppm|watts?|volts?|amp[èe]res?|m[èe]tres?|heures?|jours?|cycles?|octets?|pouces?"
    r"|كغ|كلغ|سم|مم|متر|أمتار|واط|فولت|أمبير|لوح|ألواح)(?![\w'’])")
#: Ce qui se compte par milliers, au PLURIEL et juste derrière le nombre.
_FOURNITURES_COMPTEES = (
    r"(?:vis|boulons|[ée]crous|rondelles|chevilles|cosses|connecteurs|colliers|tiges|profil[ée]s|goulottes|rouleaux"
    r"|tourets|cartons|fusibles|c[âa]bles|fils|tuiles|rails|crochets|chevrons|briques|parpaings|agrafes|clips|brides"
    r"|gaines|tubes|fixations|pattes|[ée]querres|clous|joints|serres|embouts|attaches|lests|plots|dalles|sacs|poteaux"
    r"|piquets|plaques)")
_GRANDEURS = (
    r"(?:pression|tension|index|relev[ée]e?s?|production|puissance|temp[ée]rature|intensit[ée]|courant|couple|serrage"
    r"|r[ée]sistance|isolement|d[ée]bit|niveau|longueur|hauteur|largeur|profondeur|[ée]paisseur|distance|port[ée]e"
    r"|entraxe|[ée]cart(?:ement)?|cote|surface|altitude|diam[èe]tre|nombre|quantit[ée]s?|qt[ée]|fr[ée]quence"
    r"|inclinaison|azimut|irradiance|rendement|capacit[ée]|section|calibre|vitesse|consommation)")
#: Le code postal d'une ville commence par les deux chiffres de sa préfecture.
_CODES_POSTAUX = (
    ('20', 'casa(?:blanca)?'), ('10', 'rabat'), ('11', 'sal[ée]'), ('12', 't[ée]mara|skhirat'), ('14', 'k[ée]nitra'),
    ('2[08]', 'mohammedia'), ('23', r'b[ée]ni\s+mellal'), ('24', r'el\s+jadida'), ('25', 'khouribga'),
    ('26', 'settat|berrechid'), ('30', 'f[èe]s'), ('40', 'marrakech'), ('44', 'essaouira'), ('45', 'ouarzazate'),
    ('46', 'safi'), ('50', 'mekn[èe]s'), ('60', 'oujda'), ('62', 'nador'), ('63', 'berkane'), ('70', 'la[âa]youne'),
    ('80', 'agadir'), ('90', 'tanger'), ('92', 'larache'), ('93', 't[ée]touan'))
#: Un mot d'argent de la PHRASE l'emporte sur tout contexte qui n'est pas ``fort`` :
#: « remise 5 % sur l'onduleur », « il demande puissance 4500 ».
_MOT_D_ARGENT_LARGE = re.compile(
    r"\b(?:remises?(?!\s+en\b)|marges?(?!\s+de\s+(?:tol|s[ée]cu|man))|acomptes?|soldes?|prix|px|tarifs?|factur\w+"
    r"|devis(?![^;!?\n]{0,60}\bombrage)"
    r"|co[uû]t\w*|budgets?|suppl[ée]ments?|p[ée]nalit[ée]s?|cautions?|primes?|avances?|r[èe]glements?"
    r"|(?<!consommation )(?<!production )(?<!puissance )(?<!pente )retenues?"
    r"|paiements?|virements?|ch[èe]ques?|commissions?|b[ée]n[ée]fices?|rabais|ristournes?|escomptes?|r[ée]ductions?"
    r"|tva|taxes?|int[ée]r[êe]ts?|pay[ée]\w*|pay(?:er|ez|ons)|paie\w*|vers(?:er|[ée]e?s?)|encaiss\w+|rembours\w+"
    r"|n[ée]goci\w+|vend(?:u|re|ue?s?)|ventes?|achats?|achet\w+|promo\w*|financ\w+|cr[ée]dits?|[ée]ch[ée]anc\w+|cher"
    r"|demand\w+|r[ée]clam\w+|revien(?:t|nent|s|dra\w*)|revenir\s+[àa]|(?:on|je|il|elle)\s+prends?|prennent|vaut|valent"
    r"|offres?|offert|propos\w+|concurren\w+|forfait\w*|sommes?|argent|esp[èe]ces|cash|dirhams?|euros?|ttc|loyers?"
    r"|salaires?|honoraires|main\s+d['’]\s?(?:œ|oe)uvre|mensualit[ée]s?|gagn\w+|[ée]conomi\w+)(?![^\W\d_])|€",
    re.IGNORECASE)

#: Les instruments de mesure et leurs marques : « Fluke 1664 », « pince 4210 ».
_INSTRUMENT = (
    r"(?:fluke|metrel|chauvin(?:[\s-]+arnoux)?|hioki|megger|kyoritsu|testo|flir|benning|gossen|metrawatt|seaward|sonel"
    r"|uni-?t|extech|amprobe|hikmicro|solmetric|multim[èe]tres?|pinces?|m[ée]g(?:a|ohm)?m[èe]tres?"
    r"|(?:tellur|lux|therm|solari|pyran|amp[èe]r|volt|watt|ohm|hygr|an[ée]m|tachy|t[ée]l[ée]|sono)o?m[èe]tres?"
    r"|contr[ôo]leurs?|testeurs?|analyseurs?|mesureurs?|traceurs?|oscilloscopes?|enregistreurs?"
    r"|cam[ée]ras?\s+thermiques?|v[ée]rificateurs?|d[ée]tecteurs?|localisateurs?)")
#: Ce que l'instrument mesure, entre son nom et son modèle.
_USAGE_D_INSTRUMENT = (
    r"(?:amp[èe]rem[ée]triques?|thermiques?|infrarouges?|num[ée]riques?|multifonctions?|digita(?:l|le|ux|les)"
    r"|(?:de\s+la|de|du|des)\s+(?:terre|boucle|courbes?|mesures?|r[ée]seau|tension|courant|installations?|prises?)"
    r"|d['’](?:isolement|[ée]nergie|installations?|irradiance)|mod[èe]le|type|ref|r[ée]f[ée]rence)")

#: Les marques de MATÉRIEL du métier (onduleurs, panneaux, batteries, variateurs,
#: pompes, câbles, protections), celles de ``seed_catalogue`` comprises : « Huawei 10K »,
#: « Growatt 5000 ». Ni « Gel » ni « Lithium » (des technologies), ni une marque qui est
#: aussi un mot courant ou une
#: abréviation (Must, Delta, REC : « rec 4500 »). Un sigle garde ses majuscules.
_MARQUE_DE_MATERIEL = (
    r"(?:huawei|deye|growatt|sungrow|fronius|good\s?we|solis|ginlong|victron(?:\s+energy)?|solar\s?edge|enphase"
    r"|sofar(?:\s?solar)?|solax|fox\s?ess|hoymiles|ap\s?systems|kstar|voltronic|axpert|kostal|ingeteam|atess"
    r"|pylon\s?tech|dyness|byd|narada|hoppecke|catl"
    r"|jinko(?:\s?solar)?|longi(?:\s?solar)?|canadian\s+solar|trina(?:\s?solar)?|ja\s?solar|risen|astronergy|tongwei"
    r"|q[\s.-]?cells|suntech|seraphim|talesun|znshine|yingli|sunpower|maxeon"
    r"|veichi|danfoss|siemens|yaskawa|grundfos|pedrollo|nexans|schneider(?:\s+electric)?|legrand|hager|eaton|chint"
    r"|(?-i:SMA|INVT|ABB|OSP|LG|AIKO))")

#: Les seuls mots admis ENTRE le mot technique et son nombre : « Tension max 1500 »,
#: « Compteur relevé à 45 872 ». Ni « pour », ni « à » seul, ni un nom d'objet.
_QUALIFIE = (
    r"(?:max(?:i|imum|imale?)?|min(?:i|imum|imale?)?|nominale?|cr[êe]te|entr[ée]e|sortie|dc|ac|totale?s?|moyenne?"
    r"|annuel(?:le)?|mensuel(?:le)?|active|install[ée]e|est|sont|de|du)")
_LONG_QUALIFIE = (
    rf"(?:\s+(?:{_QUALIFIE}|compteur|(?:relev|mesur|r[ée]gl)[ée]e?s?(?:\s+[àa])?)(?![^\W\d_])){{0,3}}\s*[:=(]?\s*$")
#: Un pourcentage se lit aussi après « à » : « charge à 50 % », « rendement panneaux de 21 % ».
_PCT_QUALIFIE = (
    rf"(?:[\s:=(<>≤≥≈~±+−-]+(?:{_QUALIFIE}|jusqu['’][àa]|[àa]|entre|et|environ|encore|global(?:es?)?|garantie?s?"
    r"|solaire|wifi|toit(?:ure)?|lin[ée]aire|cumul[ée]e?s?"
    r"|panneaux?|modules?|onduleurs?|batteries?|syst[èe]me|ce|calepinage"
    r"|(?:mesur|relev|r[ée]gl|limit|brid|estim|pr[ée]v|reten|r[ée]siduel|actuel|restant)[^\W\d_]*)(?![^\W\d_])"
    r"|\s*\d+(?:[.,]\d+)?\s?%\s+et(?=\s)){0,4}[\s:=(<>≤≥≈~±+−-]*$")

#: Un contexte qui rend un nombre nu TECHNIQUE, donc lisible. ``formes`` : celles de
#: ``_FORMES_DE_PRIX`` qu'il protège, ou une écriture plus étroite (``_ecritures``).
#: ``place`` : ``apres`` (collé derrière le nombre), ``avant`` (collé devant),
#: ``mot`` (le mot, sans espace, qui porte le nombre), ``nombre`` (l'écriture
#: du nombre elle-même), ``autour`` (le groupe ``n`` du motif est ce nombre), ``texte``
#: (la valeur entière). ``fort`` : un mot d'argent dans la phrase ne l'efface pas.
Contexte = namedtuple('Contexte', 'nom formes place motif fort')


def _contexte(nom, formes, place, motif, casse=False, fort=False):
    return Contexte(nom, formes.split(), place, re.compile(motif, 0 if casse else re.IGNORECASE), fort)


#: D-CHL5-92 — LA liste des contextes techniques (chacun a son exemple dans
#: ``core.tests.test_montants_ecrits``). Tous TOUCHENT le nombre : un mot de matériel
#: ailleurs dans la phrase (« 85000 pour les panneaux »), un lieu (« villa 85000 »), un
#: appareil (« onduleur 14000 », « batterie 5K ») ne protègent rien.
CONTEXTES_TECHNIQUES = (
    # L'écriture du nombre.
    _contexte('valeur de champ', 'long', 'texte', r"\s*-?\d+(?:\.\d+)?\s*", fort=True),
    _contexte('coordonnées GPS', 'long', 'texte',
              r"\s*(?:gps|position|coordonn[ée]es)?[\s:(]*-?\d{1,3}\.\d+\s*[,;]\s*-?\d{1,3}\.\d+[\s)]*", fort=True),
    _contexte('année', 'long', 'nombre', r"20[1-3]\d(?:\.(?:0\d|1[0-2]))?"),
    _contexte('code à zéro initial', 'long', 'nombre', r"0\d[\d\s.]*", fort=True),
    _contexte('identifiant long', 'long', 'nombre', rf"\d{{9,}}(?:[.,]\d+)?|\d{{1,3}}(?:[{_ESP}.]\d{{3}}){{3,}}"
              rf"|\d{{1,3}}(?:[{_ESP}]\d{{2,4}}){{3,}}|20[1-3]\d[01]\d[0-3]\d", fort=True),
    _contexte('décimale', 'long', 'nombre', r"0[.,]\d+|[1-9][.,]\d{3}(?<!0)"),
    _contexte('adresse web', 'long pct', 'mot', r"\w+://|^www\.|^\d+(?:\.\d+){3}:\d|^EPSG:|[?&]\w+=", fort=True),
    # Ce qui suit le nombre.
    _contexte('unité', 'long', 'apres', _UNITES, fort=True),
    _contexte('petite fourniture comptée', 'long', 'apres', rf"[{_ESP}]+{_FOURNITURES_COMPTEES}\b"),
    _contexte('objets comptés', 'millier', 'apres', rf"[{_ESP}]+(?:panneaux|modules|cellules|[ée]triers)\b"),
    _contexte('cote', 'millier', 'apres',
              r"\s*[x×]\s*\d{3,}|\s+de\s+(?:haut|long|large|profond|distance)\w*|\s+du\s+(?:bord|sol|fa[îi]tage)\b"),
    _contexte('photo', 'long', 'apres', r"\.(?:jpe?g|png|heic|webp|gif|mp4|mov)\b", fort=True),
    _contexte('adresse', 'compact', 'autour',
              r"\A\s*(?P<n>\d{4})\s*,?\s*(?:rue|avenue|av|boulevard|bd|route)\b(?!.*\bpour\b)"),
    _contexte('code postal', 'compact', 'autour',
              r"(?:\A|[,(–-])\s*(?=\d{5}\s)(?="
              + '|'.join(rf"{code}\d+\s+(?:{ville})\b" for code, ville in _CODES_POSTAUX) + r")(?P<n>\d{5})"),
    # Ce qui précède le nombre.
    _contexte('jour et mois', 'annee', 'avant',
              r"\b(?:en|depuis|fin|d[ée]but|ann[ée]e|janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t"
              r"|septembre|octobre|novembre|d[ée]cembre)\s+$", fort=True),
    _contexte('référence ou numéro', 'long', 'avant',
              r"(?:\bn(?:[°º]|o\.)|\b(?:num[ée]ros?|codes?|digicode|badges?|s[ée]ries?|s/?n|r[ée]f(?:[ée]rence)?s?"
              r"|matricule|immatricul\w*|version|firmware|normes?|mot\s+de\s+passe|mdp|pin|wi-?fi|cin|cnie|ice"
              r"|rib|t[ée]l(?:[ée]phone)?|gsm|fax|whatsapp|imei|identifiant|id|photos?|parcelle|titre\s+foncier"
              r"|bp|cp|erreur|(?-i:RC|IF))(?!\w))"
              r"(?:\s+(?:(?:de\s+la|de|du|la|le)\s+)?(?:(?:de\s+)?[ld]['’])?(?:porte|portail|client|compteur|entr[ée]e"
              r"|alarme|immeuble|acc[èe]s|parking|r[ée]sidence|s[ée]rie|mod[èe]le|produit|wi-?fi|chantier|contrat"
              r"|commande|facture|devis|bon|appareil|dossier|parcelle|t[ée]l[ée]phone|routeur|article|pi[èe]ce)\b){0,2}"
              rf"[\s:=.(#]*(?:est\s+|(?-i:[A-Z]{{1,3}})\d*[{_ESP}])?$", fort=True),
    _contexte('rang numéroté', 'quatre', 'avant',
              r"\b(?:rang[ée]e|string|ligne|page|mod[èe]le|type|bl|km|pk)\s*[:#]?\s*$"),
    _contexte('norme ou sigle', 'compact', 'autour',
              r"(?:\b(?:IEC|CEI|ISO|إيزو|NF|NM|UTE|VDE|UL|RAL|IMG|DSC|SUN|SN|GW|JKM|TSM|RSM|JAM)|\bEN(?=\s[56]\d{4}\b))"
              r"\s(?P<n>\d+)", casse=True),
    _contexte('seconde cote', 'compact', 'avant', r"\d{3,}\s*(?:mm)?\s*[x×]\s*$"),
    _contexte('grandeur mesurée', 'long', 'avant',
              rf"\b(?:{_GRANDEURS}|index\s+[àa]|compteurs?\s+(?:relev[ée](?:\s+[àa])?|total|index|jour|nuit))"
              rf"{_LONG_QUALIFIE}"),
    # Une marque ou un outil LISTÉ, jamais un nom propre quelconque : rien ne
    # distingue « Bennani 4500 » d'une marque et de son modèle.
    _contexte('instrument / modèle', 'quatre', 'avant',
              rf"\b(?i:{_INSTRUMENT})(?:\s+(?:(?i:{_INSTRUMENT}|{_USAGE_D_INSTRUMENT})\b"
              r"|(?!DH|HT|PX)[A-Z]{1,2}\b)){0,3}\s+$", casse=True),
    # Une marque de matériel LISTÉE, juste devant : « Huawei 10K », « onduleur Growatt 5000 ».
    _contexte('modèle de matériel', 'quatre calibre', 'avant', rf"(?<![\w-]){_MARQUE_DE_MATERIEL}[{_ESP}]+$"),
    _contexte('pièce « montant »', 'millier', 'avant', r"\bmontants?\s+(?:gauche|droit|central)\s+$"),
    _contexte('borne de saisie', 'long pct', 'avant',
              r"\bhors\s+bornes\s*\([^()\n]{0,20}$|\bentre\s+[01]\s+et\s+$"
              r"|\bdoi(?:t|vent)\s+[êe]tre\s+(?:comprise?s?\s+)?entre\s+(?:\d[\d ]*%?\s+et\s+)?$"),
    _contexte('facteur', 'long', 'avant', r"\b(?:divis|multipli)\w*\s+par\s+$"),
    _contexte('mise en page', 'pct long', 'avant',
              r"\brgba?\($|\b(?:width|height|margin|padding|radius|size|left|right|top|bottom)"
              r"[\w-]*\s*[:=]\s*[^:;]{0,20}$", fort=True),
    # Un pourcentage : la grandeur ou l'avancement qu'il mesure, juste à côté.
    _contexte('pourcentage de grandeur', 'pct', 'avant',
              rf"\b(?:{_GRANDEURS}|pentes?|ombr(?:age|[ée]e?)s?|so[ch]|dod"
              r"|(?<!à la )(?<!a la )(?:re|d[ée])?charg[ée]e?s?"
              r"|humidit[ée]|pr|ratio|performances?|autoconsommation|autonomie|couverture|d[ée]gradation|tol[ée]rance"
              r"|ensoleillement|remplissage|r[ée]servoir|signal|luminosit[ée]|soutirage|injection|brid[ée]e?s?"
              r"|d[ée]rives?|variabilit[ée]|fin\s+de\s+vie|dosage|chutes?"
              r"|acc[èe]s\s+solaire|η|eol|iam|disque|m[ée]moire"
              r"|pertes?\s+(?:totales?|syst[èe]me|thermiques?|ohmiques?|en\s+ligne|joule|d['’]ombrage))"
              rf"(?![^\W\d_]){_PCT_QUALIFIE}"),
    _contexte('batterie chargée', 'pct', 'avant',
              r"\bbatteries?\s+(?:(?:est|sont|encore|rest[ée]e?s?|(?:d[ée])?charg[ée]e?s?)\s+)*[àa]\s+$"),
    _contexte('part d\'une grandeur', 'pct', 'apres',
              r"\s*\(?\s*(?:(?:du|des|de\s+(?:vos|votre|la)|de)\s+|d['’]|de\s+l['’])?"
              r"(?:pertes?|ombrage|pentes?|rendement|humidit[ée]|(?:d[ée])?charge"
              r"|puissance|production|capacit[ée]|autoconsommation|variabilit[ée]|avancement|soc|dod|acc[èe]s\s+solaire"
              r"|besoins)(?![^\W\d_])|\s?/\s?°"),
    _contexte('avancement', 'pct', 'avant',
              r"\b(?:(?:avancement|avanc[ée]e?s?|progression|termin[ée]e?s?|finie?s?|achev[ée]e?s?|r[ée]alis[ée]e?s?)"
              r"(?:\s+(?:est|[àa]|de))*"
              r"|(?:chantier|travaux|pose|c[âa]blage|montage)\s+(?:(?:est|sont|en\s+cours)\s+)?[àa])"
              r"\s*[:=(]?\s*$"),
    _contexte('tolérance', 'pct', 'avant', r"(?:±|\+\s?/\s?-|\d\s?/\s?[+-])\s*$"),
    _contexte('garantie de puissance', 'pct', 'apres', r"\s*(?:[àa]|apr[èe]s)\s+\d\d\s+ans\b"),
    _contexte('rien ou tout', 'pct', 'nombre', r"(?:100|0(?:[.,]0+)?)\s?(?:%|pour\s?cents?|pct)"),
)
#: La phrase : « réf. 12345 » et « tél. 5005 » n'en font qu'une.
_FIN_DE_PHRASE = re.compile(r"[;!?\n]|(?<!\br[ée]f)(?<!\bt[ée]l)(?<!\bno)\.(?:\s|$)", re.IGNORECASE)
#: La portée du regard autour d'un nombre : un texte très long reste lu vite.
_REGARD = 120
#: « 1 500 à 2 000 W » : l'unité de la borne haute vaut pour la basse.
_LIEN_DE_BORNES = re.compile(r"[^\S\n]*(?:[àa]|ou|jusqu['’][àa]|[x×/–-])[^\S\n]*", re.IGNORECASE)

#: Un nombre nu de TROIS chiffres est presque toujours technique : il n'est un prix
#: que si l'argent le GOUVERNE — « l'unité » derrière lui, ou juste devant un mot
#: d'argent, un verbe qui en fait donner, ou « pour ». Il est alors masqué QUOI QUI
#: SUIVE, sauf une unité, un matériel compté ou une cote qui le touche.
_COURT = re.compile(
    rf"{_AVANT_NU}\d{{3}}(?:-\d{{3}}|[.,]\d\d)?(?!\w|[/.,:]\d|-\w|[{_ESP}]?(?:%|k\b)|[{_ESP}]\d{{3}}(?!\d)"
    rf"|(?:[{_ESP}]\d\d){{2}}|\s?[x×]\s?\d)", re.IGNORECASE)
#: Ni un appareil ni une grandeur entre le mot d'argent et ce nombre.
_MOT_TECHNIQUE = (
    r"(?:disjoncteurs?|diff[ée]rentiels?|coffrets?|c[âa]bles?|gaines?|tubes?|tuyaux?|onduleurs?|panneaux?|modules?"
    r"|batteries?|pompes?|rails?|fusibles?|vis|joints?|bords?|espaces?|jeu|rang[ée]es?|strings?|lignes?|chambres?"
    r"|bureaux?|appartements?|portes?|num[ée]ros?|codes?|mod[èe]les?|types?|pages?|dn|ral|ip|entre|tous|toutes"
    rf"|{_GRANDEURS})")
_VERBE_DE_REMISE = (
    r"(?:doi(?:t|vent|s)|dev(?:ait|aient|ra)|laiss(?:er|e|es|ez|[ée]s?)"
    r"|donn(?:er|e|es|ez|[ée]s?)|remet(?:tre|s|tez)?|remis|fil(?:er|e|ez)|gliss(?:er|e|ez)|rend(?:re|s|ez)"
    r"|r[ée]cup[ée]r(?:er|e|ez|[ée])|r[ée]gl(?:er|e|ez|[ée])|pr[êe]t(?:er|e|ez|[ée]))")
#: « il ME faut 700 », « Karim a pris 350 » : quelqu'un les demande ou les a eus.
_VERBE_DE_PRISE = (
    r"(?:pris|pren(?:d|ds|dre|ez|ne|nent|dra|drait)|(?:me|te|lui|nous|vous|leur)\s+(?:faut|faudra(?:it)?|fallait))")
_MOT_ENTRE = rf"\s+(?!{_MOT_TECHNIQUE}(?![^\W\d_]))[^\W\d_]+(?:['’-][^\W\d_]+)*"
_SANS_INFINITIF = rf"(?:(?!\s+(?!(?:encore|autre|notre|votre|hier)\b)[^\W\d_]+(?:er|ir|re)\b){_MOT_ENTRE}){{0,3}}"
_COURT_GOUVERNE = re.compile(
    rf"(?:(?!devis\b)(?P<argent>{_MOT_D_ARGENT_LARGE.pattern})(?:{_MOT_ENTRE}){{0,3}}"
    rf"|(?<![\w'’-])(?:(?P<personne>veu(?:t|lent|x)|voul\w+|voudr\w+|exig\w+|{_VERBE_DE_PRISE})|{_VERBE_DE_REMISE}"
    rf"|(?:il\s+)?(?:faut|faudra(?:it)?|fallait)|compt(?:er|ez)|pr[ée]voir|ajouter)(?![^\W\d_]){_SANS_INFINITIF}"
    r"(?<!\s[àa])(?<!\s(?:au|du|de|en|un))(?<!\s(?:les|des|sur|aux|une))(?<!\ssous)"
    r"|(?<![\w'’-])pour)(?P<borne>\s+\d{3}\s+(?:[àa]|ou|et|jusqu['’][àa]))?\s*[:=]?\s*$", re.IGNORECASE)
_A_L_UNITE = re.compile(
    r"\s*(?:/|(?:de\s+)?l['’]\s?|(?:la|le|par|chaque)\s+)(?:unit[ée]|pi[èe]ce|m[èe]tre|panneau)\b", re.IGNORECASE)
#: Ce qui se compte par centaines, juste derrière le nombre : « 250 vis », « 200 petits
#: boulons ». Une majuscule ouvre un autre texte (« veut 200 Panneaux posés »).
_COMPTES = re.compile(
    r"\s+(?!(?-i:[A-ZÀ-Ý][a-zà-ÿ]))(?:(?:petit|gros|grand|nouveau|nouvelle|autre|m[êe]me|vieux|vieille)[a-z]*\s+)?"
    rf"(?:{_FOURNITURES_COMPTEES}|panneaux?|modules?|cellules|[ée]triers?|tuiles?|rails?|crochets?|boulons?|[ée]crous?"
    r"|rondelles?|chevilles?|cosses?|connecteurs?|colliers?|tiges?|profil[ée]s?|goulottes?|rouleaux?|cartons?"
    r"|fusibles?|chevrons?|briques?|parpaings?|agrafes?|clips?|brides?|[ée]querres?|clous?|onduleurs|batteries"
    r"|disjoncteurs|coffrets|optimiseurs|parafoudres|tuyaux|pompes|bo[îi]tes|bo[îi]tiers|kits|supports|structures"
    r"|poutres|barres|pi[èe]ces|unit[ée]s|points|trous|percements|ancrages|soudures|carreaux|pierres|palettes|arbres"
    r"|piles|ampoules|lampes|prises|spires|tours|mesures|relev[ée]s|essais|photos|pages|feuilles|plans|[ée]tiquettes"
    r"|personnes|clients|logements|villas|appartements|chambres|kilos|tonnes|minutes|secondes|jours|heures|semaines"
    r"|mois|ans|caract[èe]res|px)(?![^\W\d_])", re.IGNORECASE)
#: « prend 120 A au démarrage » : l'ampère, jamais un « à » écrit en majuscule.
_AMPERES = re.compile(
    rf"[{_ESP}]?(?-i:A)\s+(?:au|aux|[àa]|du|de|des|pour|sous|pendant|par|mini|minimum|maxi|maximum|nominal|permanent"
    r"|mais|donc|puis)(?![^\W\d_])", re.IGNORECASE)
#: « Karim demande 1 250 vis », « on prend 1200 tuiles » : ce qu'il demande est l'objet.
_DEMANDE = re.compile(
    rf"(?<![\w'’-])(?:demand(?:e|ent|es|[ée]s?|er)|r[ée]clam(?:e|ent|[ée])|{_VERBE_DE_PRISE})(?![^\W\d_])"
    rf"(?:{_MOT_ENTRE}){{0,2}}\s*$", re.IGNORECASE)
_REPERE = (
    rf"(?:{_MOT_TECHNIQUE}|dilatation|a[ée]ration|ventilation|fa[îi]tage|rive|goutti[èe]re|murs?|sol|passage"
    r"|recouvrement|compteur|tableau|toit(?:ure)?|bornes|borniers?|phases?|neutre|terre|mm|cm|chaque\s+c[ôo]t[ée])"
    r"(?![^\W\d_])")
#: Une cote se dit par sa place : « 300 entre les rails », « 200 à droite du compteur ».
_PLACE = re.compile(
    rf"\s+(?:entre\s+(?:(?:les?|la|deux|chaque|\d)\s+){{0,2}}(?:l['’])?{_REPERE}"
    r"|[àa]\s+(?:droite|gauche|c[ôo]t[ée])|de\s+(?:chaque\s+c[ôo]t[ée]|haut|hauteur|long|longueur|large|largeur"
    r"|profond|profondeur|distance|recul|retrait|jeu|d[ée]bord|part\s+et\s+d['’]autre)|du\s+(?:bord|sol|mur|fa[îi]tage)"
    r"|au[\s-]+(?:dessus|dessous|stock|carr[ée]))(?![^\W\d_])", re.IGNORECASE)
#: « Laisser 300 » ou « il faut 300 » d'un rail ou d'un joint : la phrase dit alors
#: une distance, sauf si l'argent a son destinataire (« 300 à Karim »).
_SUITE_DE_COTE = re.compile(
    rf"\s+(?:(?:pour|sur|sous|dans|vers|de|du|des|au|aux|[àa])\s+)?(?:(?:les?|la)\s+|[ld]['’]\s?)?{_REPERE}",
    re.IGNORECASE)
_DISTANCE = re.compile(rf"\b{_REPERE}", re.IGNORECASE)
_DESTINATAIRE = re.compile(
    r"\s+(?:[àa]\s+(?:(?-i:[A-ZÀ-Ý])[^\W\d_]+|lui|son|sa|ses|leurs?|mon|notre|l['’]\s?(?:[ée]quipe|ouvrier"
    r"|[ée]lectricien|installateur|assistant)|la\s+(?:femme|dame|gardienne|concierge|voisine))"
    r"|(?:au|aux)\s+(?:gardiens?|clients?|concierges?|voisins?|ma[çc]ons?|chauffeurs?|livreurs?|fr[èe]res?|fils"
    r"|ouvriers?|[ée]lectriciens?|techniciens?|propri[ée]taires?|p[èe]re|chef|syndic|bureau)"
    r"|pour\s+(?:(?-i:[A-ZÀ-Ý])[^\W\d_]+|lui|le\s+(?:gardien|caf[ée]|transport|taxi|chauffeur|d[ée]placement)))"
    r"(?![^\W\d_])", re.IGNORECASE)
#: Le rail ou le joint d'AVANT le verbe : tout près, jamais une autre phrase recollée.
_VOISINAGE = 30


def _prix_court(texte, debut, fin, phrase):
    """Le nombre nu de trois chiffres ``texte[debut:fin]`` est-il une somme ?"""
    gauche, droite = phrase
    borne = max(fin, gauche + len(texte[gauche:droite].rstrip()))
    if contexte_technique(texte, debut, fin, 'long', phrase, True) or _AMPERES.match(texte, fin, borne):
        return False
    if _A_L_UNITE.match(texte, fin, borne):
        return True
    gouverne = _COURT_GOUVERNE.search(texte, max(gauche, debut - _REGARD), debut)
    if not gouverne or _COMPTES.match(texte, fin, borne) or _PLACE.match(texte, fin, borne):
        return False
    if gouverne['argent'] or gouverne['personne'] or _DESTINATAIRE.match(texte, fin, borne):
        return True
    depart = max(gauche, gouverne.start() - _VOISINAGE)
    return not (_SUITE_DE_COTE.match(texte, fin, borne) or _DISTANCE.search(texte, depart, gouverne.start()))


def _ecritures(nombre, forme):
    """La forme du nombre et, pour ``long``, ses écritures plus étroites :
    ``compact`` (sans séparateur), ``quatre`` (quatre chiffres sans séparateur),
    ``millier`` (« 1 200 » ou « 1200 »), ``annee`` ; pour ``k``, ``calibre``
    (« 10K » seul, ni « 12 000K » ni « 10K - 45K »)."""
    if forme == 'k' and re.fullmatch(rf"\d{{1,3}}(?:[.,]\d)?[{_ESP}]?k", nombre, re.IGNORECASE):
        return {'k', 'calibre'}
    if forme != 'long':
        return {forme}
    voulues = {'long': True, 'compact': nombre.isdigit(), 'quatre': nombre.isdigit() and len(nombre) == 4,
               'millier': re.fullmatch(rf"\d[{_ESP}.]?\d{{3}}", nombre),
               'annee': re.fullmatch(r"19[5-9]\d|20[0-4]\d", nombre)}
    return {nom for nom, vrai in voulues.items() if vrai}


def contexte_technique(texte, debut, fin, forme, phrase=None, argent=None):
    """Le nom du premier des ``CONTEXTES_TECHNIQUES`` qui TOUCHE le nombre nu
    ``texte[debut:fin]``, ou None : ce nombre ressemble alors à un prix.
    ``argent`` : un mot d'argent est dans la phrase, un contexte ``fort`` seul
    lui résiste."""
    gauche, droite = phrase or (0, len(texte))
    if argent is None:
        argent = bool(_MOT_D_ARGENT_LARGE.search(texte, gauche, droite))
    gauche, droite = max(gauche, debut - _REGARD), min(droite, fin + _REGARD)
    # Un saut de ligne ou une fin de phrase COUPE : la ligne suivante ne protège rien.
    borne = max(fin, gauche + len(texte[gauche:droite].rstrip()))
    ecritures = _ecritures(texte[debut:fin], forme)
    for contexte in CONTEXTES_TECHNIQUES:
        if ecritures.isdisjoint(contexte.formes) or (argent and not contexte.fort):
            continue
        motif = contexte.motif
        if contexte.place == 'apres':
            trouve = motif.match(texte, fin, borne)
        elif contexte.place == 'avant':
            trouve = motif.search(texte, gauche, debut)
        elif contexte.place == 'autour':
            trouve = any(m.span('n') == (debut, fin) for m in motif.finditer(texte, gauche, droite))
        elif contexte.place == 'nombre':
            trouve = motif.fullmatch(texte, debut, fin)
        elif contexte.place == 'mot':
            avant = re.search(r"\S*$", texte[max(0, debut - _REGARD):debut]).group()
            trouve = motif.search(avant + texte[debut:fin])
        else:
            trouve = motif.fullmatch(texte)
        if trouve:
            return contexte.nom
    return None


def _prix_nus(texte, marques):
    """Les portées des nombres nus qui ressemblent à un prix (D-CHL5-92), hors
    des montants déjà ``marques``."""
    fins = [m.end() for m in _FIN_DE_PHRASE.finditer(texte)]
    argents = [m.start() for m in _MOT_D_ARGENT_LARGE.finditer(texte)]
    debuts = [d for d, _ in marques]
    nus = []
    for forme, motif in _FORMES_DE_PRIX.items():
        for m in motif.finditer(texte):
            rang = bisect_right(debuts, m.end() - 1)
            if not rang or marques[rang - 1][1] <= m.start():
                nus.append((m.start(), m.end(), forme))
    for m in _COURT.finditer(texte):
        rang = bisect_right(debuts, m.end() - 1)
        if not rang or marques[rang - 1][1] <= m.start():
            nus.append((m.start(), m.end(), 'court'))
    nus.sort()
    caches, suivant = [], None
    for debut, fin, forme in reversed(nus):
        i = bisect_right(fins, debut)
        phrase = (fins[i - 1] if i else 0, fins[i] if i < len(fins) else len(texte))
        if forme == 'court':
            if _prix_court(texte, debut, fin, phrase):
                caches.append((debut, fin))
            continue
        argent = bisect_left(argents, phrase[0]) < bisect_left(argents, phrase[1])
        lisible = contexte_technique(texte, debut, fin, forme, phrase, argent) or (
            forme == 'long' and bool(_COMPTES.match(texte, fin, phrase[1]))
            and bool(_DEMANDE.search(texte, max(phrase[0], debut - _REGARD), debut)))
        if not lisible and suivant and suivant[1] == forme and _LIEN_DE_BORNES.fullmatch(texte, fin, suivant[0]):
            lisible = suivant[2]
        suivant = (debut, forme, lisible)
        if not lisible:
            caches.append((debut, fin))
    cache = None
    for debut, fin in reversed(caches):
        # La borne haute d'une fourchette déjà cachée : pas de nouvelle remontée.
        if cache and _LIEN_DE_BORNES.fullmatch(texte, cache[1], debut):
            cache = (cache[0], fin)
        else:
            if cache:
                yield cache
            cache = (_debut_de_fourchette(texte, debut), fin)
    if cache:
        yield cache


def portees_pour_lecteur_sans_droit(texte):
    """D-CHL5-92 — les portées ``(début, fin)`` de tout ce qu'un lecteur sans le droit ne
    lit pas, dans l'ordre, sans chevauchement : les montants écrits
    (``portees``) et les nombres nus qui ressemblent à un prix. Appelée par
    ``core.texte_libre`` (lecture) et par les gardes d'écriture du texte libre
    (``apps.visites.textes_reserves``) : un document et un nom de fichier
    gardent ``portees``."""
    marques = portees(texte)
    if not isinstance(texte, str) or not re.search(r"\d", texte):
        return marques
    sortie = []
    for debut, fin in sorted(marques + list(_prix_nus(texte, marques))):
        if sortie and debut < sortie[-1][1]:
            sortie[-1] = (sortie[-1][0], max(fin, sortie[-1][1]))
        else:
            sortie.append((debut, fin))
    return sortie


def _valeur(nombre):
    brut = re.sub(rf"[{_ESP}'’]", '', nombre)
    decimales = re.search(r'[.,](\d{1,2})$', brut)
    entier = re.sub(r'[.,]', '', brut[:decimales.start()] if decimales else brut)
    return Decimal(f'{entier}.{decimales.group(1) if decimales else "0"}')


def montants_en_dirhams(texte):
    """Les montants en DIRHAMS écrits en chiffres dans ``texte`` (Decimal),
    par la même détection (« 5 KDH » = 5 000)."""
    sortie = []
    for _debut, _fin, nombre, m in _avec_devise(str(texte or '')):
        devise = (m.group('d') or m.group('d2') or m.group('ds') or '').lower()
        if nombre and not devise.startswith(('eu', '€', 'keu', 'k€', 'meu', 'm€')):
            echelle = (m.group('k') or m.group('k2') or '').lower()
            if devise.startswith('k') or echelle in ('k', 'mille'):
                facteur = 1000
            elif devise.startswith('mdh') or echelle in ('m', 'million', 'millions'):
                facteur = 10 ** 6
            else:
                facteur = 10 ** 9 if echelle.startswith('milliard') else 1
            sortie.append(_valeur(nombre) * facteur)
    return sortie


#: Ce qui remplace, sur un DOCUMENT remis au client, la ligne qui porte un
#: montant — jamais une mention interne.
MENTION_ACTE = {
    'fr': 'Mention portant un montant : non reproduite dans cette version.',
    'ar': 'عبارة تتضمن مبلغاً: غير مدرجة في هذه النسخة.'}


def _expressions_remplacees(texte, trouvees, mention):
    sortie, curseur = [], 0
    for debut, fin in trouvees:
        sortie += [texte[curseur:debut], mention]
        curseur = fin
    return ''.join(sortie) + texte[curseur:]


def sans_montant_pour_lecteur_sans_droit(texte, mention):
    """D-CHL5-92 — ``texte`` tel qu'un compte interne sans le droit le lit :
    chaque montant écrit et chaque nombre nu qui ressemble à un prix est
    remplacé par ``mention`` (``portees_pour_lecteur_sans_droit``)."""
    trouvees = portees_pour_lecteur_sans_droit(texte)
    return _expressions_remplacees(texte, trouvees, mention) if trouvees else texte


def sans_montant(texte, mention, expression=False):
    """``texte`` sans ses montants écrits — deux modes, UNE détection.

    Mode ACTE (défaut, document remis au client) : toute LIGNE qui porte un
    montant est remplacée EN ENTIER par ``mention`` — jamais le seul mot
    « DH », qui laisserait le chiffre.
    Mode LECTURE (``expression=True``, profil interne sans le droit) : seule
    l'EXPRESSION du montant est remplacée ; le reste de la phrase reste."""
    trouvees = portees(texte)
    if not trouvees:
        return texte
    if expression:
        return _expressions_remplacees(texte, trouvees, mention)
    sortie, debut_ligne = [], 0
    for ligne in texte.split('\n'):
        fin_ligne = debut_ligne + len(ligne)
        # Une portée qui touche la ligne (même à cheval sur un saut de ligne).
        touchee = any(d < fin_ligne and f > debut_ligne for d, f in trouvees)
        sortie.append(mention if touchee else ligne)
        debut_ligne = fin_ligne + 1
    return '\n'.join(sortie)


#: Les BORNES d'une proposition dans un document du client : virgule, point,
#: point-virgule, saut de ligne, parenthèse, « et », « mais », « puis ».
_BORNE = re.compile(r"\s*[,;\n()]\s*|\s*[.!?](?:\s+|$)|\s+(?:et|mais|puis)\s+", re.IGNORECASE)
#: Un mot de DÉFAUT : la proposition qui en porte un n'est jamais coupée.
_DEFAUT = re.compile(
    r"\b[àa]\s+(?!(?:payer|encaisser|r[ée]gler|verser|facturer|rembourser)\b)[^\W\d_]+(?:er|ir|re)\b"
    r"|\b(?:manqu|ab[îi]m|tordu|cass|fendu|ray[ée]|fissur|fuit|d[ée]fectu|desserr|d[ée]coll|rouill|absent|perc"
    r"|tach|d[ée]chir|[ée]caill|mal\s+(?:pos|fix|serr))",
    re.IGNORECASE)
_ARTICLE = re.compile(r"(?:\b(?:une?|la|le|les|des|du|de|avec|soit|dont)\s+|\bd['’]\s*)$", re.IGNORECASE)
_PENDANT = re.compile(r"\s+(?:avec|et|mais|puis|de|pour|soit|sans|dont|ou)(?=\s*(?:[,;.!?()\n]|$))", re.IGNORECASE)


def _groupe(texte, debut, fin):
    """La portée du GROUPE du montant : le mot ou le verbe d'argent qui
    l'introduit, son article, le montant, et « à encaisser » / « cash »."""
    depart = max((m.end() for m in _BORNE.finditer(texte, 0, debut)), default=0)
    for mots, lien in ((_MOT_D_ARGENT, _INTRODUIT), (_VERBE_D_ARGENT, _GOUVERNE)):
        for mot in mots.finditer(texte, depart, debut):
            if lien.fullmatch(texte, mot.end(), debut):
                debut = min(debut, mot.start())
    while True:
        article = _ARTICLE.search(texte, depart, debut)
        if not article:
            break
        debut = article.start()
    suite = _A_PAYER.match(texte, fin)
    return debut, (suite.end() if suite else fin)


def _propre(texte):
    """Ponctuation et espaces remis d'aplomb après un retrait."""
    for _ in range(4):
        texte = _PENDANT.sub('', texte)
        texte = re.sub(r"[ \t]{2,}", ' ', texte)
        texte = re.sub(r"[ \t]+([,.)])", r"\1", texte)
        texte = re.sub(r"\n\s*\n", '\n', texte)
        texte = re.sub(r"\(\s+", '(', texte)
        texte = re.sub(r"([,;])(?:\s*[,;])+", r"\1", texte)
        texte = re.sub(r"[,;]\s*([.!?])", r"\1", texte)
        texte = re.sub(r"([.!?])(?:\s*[.!?,;])+", r"\1", texte)
        texte = re.sub(r"(\s[-–—])(?:\s+[-–—])+(?=\s|$)", r"\1", texte)
        texte = re.sub(r"\s+(?:et|mais|puis)\s+(?=(?:et|mais|puis)\s)", ' ', texte, flags=re.IGNORECASE)
        texte = re.sub(r"\(\s*\)", '', texte)
        texte = re.sub(r"[ \t]+\n|\n[ \t]+", '\n', texte)
    texte = re.sub(r"^(?:[\s,;:.!?–—-]|(?:et|mais|puis)\s)+", '', texte, flags=re.IGNORECASE)
    texte = re.sub(r"[\s,;–—-]+$", '', texte)
    texte = re.sub(r"[\s,;–—-]+(?=\s\()", '', texte)
    return texte[:1].upper() + texte[1:]


#: Les mots qui PORTENT une retenue : ils partent avec le montant qu'ils
#: introduisent ou qualifient, jamais sans lui.
_RETENUE = re.compile(
    r"\b(?:(?:on|nous)\s+)?(?:(?:[àa]|de|en)\s+)?(?:reten\w+|retien\w+|d[ée]dui\w+|d[ée]duction|retranch\w+)\b",
    re.IGNORECASE)
#: Ce qui explique la retenue (« car le coffret est bruyant ») dit le défaut.
_RAISON = re.compile(r"\b(?:car|parce\s+qu(?:e\s+|['’]\s*)|puisqu(?:e\s+|['’]\s*))\s*", re.IGNORECASE)
#: RC10-1 — « retenue de 900 DH tant que le coffret n'est pas fermé » : sans la
#: retenue, « tant que » ne porte plus rien ; le défaut se lit seul.
_TANT_QUE = re.compile(r"^\s*tant\s+qu(?:e\s+|['’]\s*)", re.IGNORECASE)
_VIDE = re.compile(
    r"\b(?:on|nous|sur|pour|le|la|les|du|de|des|au|aux|solde|facture|prix|total|[àa]|est|sera|seront|a|[ée]t[ée]"
    r"|et|mais|puis|car)\b", re.IGNORECASE)
_TROU = '\x00'


def _sans_mots(texte):
    return not any(c.isalpha() for c in _VIDE.sub('', texte))


def _sans_orphelins(texte):
    """Après le retrait d'un groupe de montant (marqué ``_TROU``) : dans SA
    proposition, le mot de retenue qui le portait part aussi, avec son
    connecteur ; la raison donnée (« car … ») reste, elle dit le défaut ; ce
    qui ne dit plus rien (« On », « sur le solde ») part. Jamais un fragment."""
    while _TROU in texte:
        ici = texte.index(_TROU)
        debut = max((m.end() for m in _BORNE.finditer(texte, 0, ici)), default=0)
        borne = _BORNE.search(texte, ici)
        fin = borne.start() if borne else len(texte)
        raison = _RAISON.search(texte, ici, fin)
        coupe = raison.start() if raison else fin
        en_tete = not texte[debut:ici].strip()
        partie = _RETENUE.sub(' ', texte[debut:coupe].replace(_TROU, ' '))
        if en_tete:
            # Le montant ouvrait la proposition : son complément (« sur le
            # coffret ») ne garde que l'objet nommé.
            partie = re.sub(r"^\s*(?:(?:sur|pour)\s+)+", ' ', partie, flags=re.IGNORECASE)
        if not _RETENUE.sub('', texte[debut:ici]).strip():
            partie = _TANT_QUE.sub(' ', partie)
        if not _DEFAUT.search(partie) and _sans_mots(partie):
            partie = ''
        suite = texte[raison.end():fin] if raison else ''
        if raison and partie.strip():
            suite = f' {raison.group()}{suite}'
        texte = texte[:debut] + partie + suite + texte[fin:]
    return texte


def sans_proposition(texte):
    """Mode DOCUMENT DU CLIENT d'une RÉSERVE (gelé n° 40) — ``texte`` sans la
    SEULE proposition qui porte un montant, bornée DES DEUX CÔTÉS (virgule,
    point, point-virgule, saut de ligne, parenthèse, « et », « mais »,
    « puis ») ; tout le reste demeure, dans l'ordre, sans mention de
    remplacement. Dans le doute — une borne manque d'un côté, ou la
    proposition porte un mot de défaut (« à refixer », « abîmé », « manque »…)
    — le défaut n'est JAMAIS coupé : seul le groupe du montant part
    (« retenue de 900 DH »). Un second défaut ne disparaît donc jamais.
    Peut rendre un texte sans aucun mot : l'appelant le dit alors."""
    for _ in range(20):
        trouvees = portees(texte)
        if not trouvees:
            break
        debut, fin = _groupe(texte, *trouvees[0])
        gauche = [m for m in _BORNE.finditer(texte, 0, debut)]
        droite = _BORNE.search(texte, fin)
        if gauche and droite and not _DEFAUT.search(texte, gauche[-1].end(), droite.start()):
            # Proposition bornée, sans défaut : elle part avec la borne de gauche.
            debut, fin = gauche[-1].start(), droite.start()
            if gauche[-1].group().strip() in ('(', '.', '!', '?', ''):
                debut, fin = gauche[-1].end(), droite.end() if droite.group().strip() in tuple(',;.!?') else fin
        texte = texte[:debut] + f' {_TROU} ' + texte[fin:]
    return _propre(_sans_orphelins(texte))


#: Une réserve dont il ne reste aucun mot du défaut une fois le montant
#: retiré : elle reste imprimée (autant de lignes que de réserves ouvertes).
RESERVE_SANS_DETAIL = {'fr': 'Réserve n° {n} — détail au dossier du chantier',
                       'ar': 'تحفظ رقم {n} — التفاصيل في ملف الورش'}


def reserve_sans_montant(ligne, numero, langue='fr'):
    """Gelé n° 40 (règle précisée) — une RÉSERVE dans la version sans montant
    d'un acte : elle reste imprimée (défaut, date limite, responsable) ; seule
    la proposition qui porte le montant est retirée, sans mention. S'il ne
    reste aucun mot du défaut : « Réserve n° N — détail au dossier du
    chantier », suivie de sa date et de son responsable."""
    if not isinstance(ligne, str) or not portees(ligne):
        return ligne
    reste = sans_proposition(ligne).strip()
    defaut, parenthese, suite = reste.partition('(')
    if not _sans_mots(defaut):
        return reste
    libelle = (RESERVE_SANS_DETAIL.get(langue) or RESERVE_SANS_DETAIL['fr']).format(n=numero)
    return f'{libelle} {parenthese}{suite}'.strip() if parenthese else libelle
