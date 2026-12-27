"""LA détection d'un montant écrit dans un texte libre (contrat de sortie
« aucun montant visible sans le droit »).

Module PUR (ni modèle ni base) et source UNIQUE : la version sans montant des
actes, le refus d'émission d'un montant figé (``contenu.montants_du_texte``)
et le masquage du texte libre (``core.texte_libre``) lisent ``portees`` —
jamais une expression à part. Deux MODES, ici aussi (``sans_montant``) :
LECTURE (seule l'expression part) et ACTE (la ligne entière part).

Ce qui est un montant :
- un nombre et une devise, dans un sens ou dans l'autre (« 900 DH »,
  « DH 900 », « MAD 900 »), collés, avec tiret, points, saut de ligne, préfixe
  K, suffixe HT / TTC (« 5 KDH », « 900 D.H. », « 900-DH », « 900DHTTC ») ;
- une somme en lettres (« cinq mille dirhams ») ou le mot de devise seul ;
- un nombre NU qu'un VERBE d'argent gouverne directement (« paie 12 000 en
  espèces », « doit encore 3 200 ») ;
- un nombre NU que le mot d'argent INTRODUIT, à trois mots au plus et sans
  virgule entre eux (« retenue de 900 », « solde : 4 500 », « chèque de
  12 000 », « facture F-2026-0042 de 4 500 » : le numéro de facture reste) ;
- un multiplicateur (« 12 mille DH », « 12 k DH », « acompte de 12k ») ;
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
« DH 125 A » ; une heure (« acompte reçu à 14:30 ») ; la RÉFÉRENCE collée
devant un montant (« B51 900 DH » : 900 DH) ; « montant » pièce de structure
(« Montant 45 tordu ») ; un rang ou une référence (« Tranche 2
du chantier », « semaine 12 », « Facture ONEE 45872 ») ; un nombre nu ailleurs
(« 96 panneaux », « 3 jours », « 10 mm² », une date, « 15 % du solde ») ; un
mot qui commence comme une devise (« européenne », « Eurotherm »)."""
import re
from decimal import Decimal

_ESP = ' \u00a0\u202f'
#: Un nombre écrit : chiffres, un seul séparateur entre deux groupes.
_NOMBRE = rf"\d+(?:[{_ESP}.,']\d+)*"
_DIRHAM = r"[km]?dhs?|k?d\.\s?h\.?|k?mad|dirhams?|drh|درهم|دراهم"
_DEVISE = rf"(?:{_DIRHAM}|euros?|k?eur|k?€|\$|usd|dollars?|riyals?|centimes)"
_TAXE = r"(?:\s?(?:ht|ttc))?"
_FIN = r"(?![^\W\d_])"          # la devise finit le mot (pas « Eurotherm »)
_DEBUT = r"(?<![^\W_])"         # la devise commence le mot
_LETTRES = (r"z[ée]ro|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize"
            r"|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cents?|mille"
            r"|millions?|milliards?|et|demie?|briques?")

#: Le début d'une FOURCHETTE : « entre 900 et », « de 900 à », « 900 - ».
_FOURCHETTE = (rf"(?:(?:\bentre\s+{_NOMBRE}\s+et\s+|\bde\s+{_NOMBRE}\s+[àa]\s+|(?<![\w/.,-])\d+[-–](?=\d))\s*)?")

#: Nombre puis devise, devise puis nombre, somme en lettres, devise seule.
AVEC_DEVISE = re.compile(
    rf"{_FOURCHETTE}(?P<n>{_NOMBRE})[\s{_ESP}]*-?[\s{_ESP}]*(?:(?P<k>mille|k)[\s{_ESP}]+)?(?P<d>{_DEVISE}){_TAXE}{_FIN}"
    rf"|{_DEBUT}(?P<d2>{_DEVISE}){_TAXE}{_FIN}[\s{_ESP}]*[:.=]?[\s{_ESP}]*(?P<n2>{_NOMBRE})"
    rf"|(?:\b(?:{_LETTRES})\b[\s-]+)*(?:de\s+|d['’])?\b(?:dirhams?|euros?)\b"
    rf"|(?:\b(?:{_LETTRES})\b[\s-]+)+(?:dhs?|mad)\b"
    rf"|(?<![\w/.,-])\d{{3,}}(?:[{_ESP}]\d{{3}})*\s+balles\b"      # argot : « 900 balles »
    rf"|(?<![\w/.,-])\d+(?:[.,]\d+)?\s+(?:millions?|milliards?)\b(?:\s+d[e'’]\s*(?:dirhams?|dhs?|euros?))?"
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
_APPAREIL = re.compile(
    r"\b(?:onduleurs?|variateurs?|batteries?|hybrides?|micro-?onduleurs?|pompes?|coffrets?|disjoncteurs?|panneaux?"
    r"|modules?|chargeurs?|bornes?|r[ée]gulateurs?|groupes?|moteurs?|stockage|installations?|centrales?"
    r"|deye|huawei|veichi|growatt|sungrow|solis|goodwe|sma|fronius|victron|sofar|solax|schneider|ingeteam|kstar"
    r"|dyness|pylontech|byd|felicity|sigenergy|enphase|solaredge|abb|invt|must)\b", re.IGNORECASE)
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
    r"\b(?:(?:px|p\.?\s?u|vaut|val(?:oir|eurs?)|sommes?|achats?|achet[ée]e?s?|achète|moyennant|rabais|promo\w*)\.?"
    r"\s*:?\s+(?:(?:de|d['’]|[àa]|pour|environ)\s+)?"
    r"|(?:offres?|offert|propos\w+|accord\w*|concurren\w+|march[ée]|ok)\s+(?:[àa]|de|pour)\s+(?:environ\s+)?)$",
    re.IGNORECASE)
_ENTRE = r"(?:entre\s+|de\s+)?"
#: « Prix onduleurs : Deye 12K, Huawei 15K » : la liste de prix annoncée par
#: deux-points, tant que chaque ligne porte un nombre et ne dit aucun geste.
_LISTE_DE_PRIX = re.compile(
    r"\b(?:prix|px|tarifs?|co[uû]ts?|budgets?|n[ée]goci\w+)(?![^\W\d_])[^.:,;!?\n\d]*:(?!\s*\d)", re.IGNORECASE)
_LIGNE_DE_LISTE = re.compile(r"\s*([^,;.!?\n]+)(?:[,;\n]|$|\.|[!?])")
_SUR_K = re.compile(r"\s*(?:sur|au\s+lieu\s+de|contre|[àa]|ou|et|/|-)\s*$", re.IGNORECASE)
_RESTE_K = re.compile(r"\breste(?:nt)?\s+(?:encore\s+)?$", re.IGNORECASE)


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
_DH_PUIS_NOMBRE = re.compile(rf"dhs?[{_ESP}]?\d+", re.IGNORECASE)
#: « Coffret DH 63 » : une gamme de matériel et son calibre, pas un prix. Liste
#: FERMÉE d'appareils et de calibres, « DH » en capitales, rien d'autre en devise.
_GAMME_DH = re.compile(
    rf"\b(?:[Cc]offrets?|COFFRETS?|[Aa]rmoires?|ARMOIRES?|[Ss]ectionneurs?|SECTIONNEURS?"
    rf"|[Dd]isjoncteurs?|DISJONCTEURS?|[Ii]nterrupteurs?|INTERRUPTEURS?)[{_ESP}]+$")
_CALIBRE_DH = re.compile(rf"DH[{_ESP}]?(?:16|32|40|63|80|125|160)")
#: Les bornes de la proposition où se juge une gamme : un montant écrit
#: ailleurs dans le compte rendu ne change rien à « Coffret DH 63 ».
_BORNE_DE_GAMME = re.compile(r"[,;!?()\n]|\.(?:\s|$)|\s(?:et|mais|puis|-|–)\s", re.IGNORECASE)
_TOURNURE_DE_PRIX = re.compile(
    r"\b(?:ach(?:at|et|èt)\w*|devis|offre\w*|propos\w+|px|p\.?\s?u|(?:la|par)\s+pi[èe]ce|unitaires?|chacune?s?|nets?"
    r"|bruts?|hors\s+taxes?|ht|ttc|tva|rabais|promo\w*|ch(?:er|ère)s?|vaut|val(?:oir|eur)\w*|sommes?|cash|comptant"
    r"|liquide)(?![^\W\d_])", re.IGNORECASE)
_DH_NU = re.compile(rf"(?<!\d)(?<!\d[{_ESP}])\bDH[{_ESP}]?\d+(?!\d)")


def _est_une_gamme(texte, debut, fin):
    """« DH 63 » de « Coffret DH 63 à refixer », « DH 125 A » d'un disjoncteur.
    Pour un DH sans unité, le doute se juge dans SA proposition : un mot
    d'argent, une tournure de prix ou une autre devise en font une somme ; un
    autre « DH n » de la même phrase, hors de toute gamme, aussi."""
    grandeur = _DH_PUIS_NOMBRE.fullmatch(texte, debut, fin) and _GRANDEUR_DH.match(texte, fin)
    if grandeur:
        return not (grandeur.group('a') and re.match(r"\s+[A-ZÀ-Ý]", texte[grandeur.end():])
                    and not _APPAREIL.search(texte, 0, debut))
    if not (_CALIBRE_DH.fullmatch(texte, debut, fin) and _GAMME_DH.search(texte, 0, debut)):
        return False
    gauche = max((m.end() for m in _BORNE_DE_GAMME.finditer(texte, 0, debut)), default=0)
    borne = _BORNE_DE_GAMME.search(texte, fin)
    ici = texte[gauche:borne.start() if borne else len(texte)]
    point = _FIN_DE_PROPOSITION.search(texte, fin)
    phrase = max((m.end() for m in _FIN_DE_PROPOSITION.finditer(texte, 0, debut)), default=0)
    autres = [m for m in _DH_NU.finditer(texte, phrase, point.start() if point else len(texte))
              if not (_GAMME_DH.search(texte, 0, m.start()) or _GRANDEUR_DH.match(texte, m.end()))]
    return bool(
        not autres and len(re.findall(_DEBUT + _DEVISE + _FIN, ici, re.IGNORECASE)) == 1
        and not any(m.search(ici) for m in (_MOT_D_ARGENT, _VERBE_D_ARGENT, _TOURNURE_DE_PRIX)))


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


def _avec_devise(texte):
    """``(début, fin, nombre, correspondance)`` de chaque somme écrite avec sa
    devise — la référence collée au premier groupe n'en fait pas partie, un
    calibre de matériel n'en est pas une."""
    for m in AVEC_DEVISE.finditer(texte):
        debut, nombre = m.start(), m.group('n') or m.group('n2')
        if m.group('n') and debut == m.start('n'):
            groupe = ((_REFERENCE.search(texte, 0, debut) and _PREMIER_GROUPE.match(texte, debut, m.end('n')))
                      or (_NUMERO_DE_PIECE.search(texte, 0, debut)
                          and _GROUPE_DE_PIECE.match(texte, debut, m.end('n'))))
            if groupe:
                debut, nombre = groupe.end(), nombre[groupe.end() - debut:]
        fin = m.end()
        if m.group('n2'):
            coupe = re.search(rf"[{_ESP}]\d+$", nombre)
            if coupe and re.match(r"[^\W\d_]", texte[fin:]):
                fin -= len(coupe.group())     # « DH 63 4P » : le 4 est celui de « 4P »
                nombre = nombre[:coupe.start()]
            elif _EN_K.match(texte, m.start('n2')):
                fin = _EN_K.match(texte, m.start('n2')).end()     # « DH 12K »
        if not _est_une_gamme(texte, debut, fin):
            yield debut, fin, nombre, m


def portees(texte):
    """Les portées ``(début, fin)`` de chaque montant écrit de ``texte``,
    dans l'ordre, sans chevauchement."""
    if not isinstance(texte, str) or not texte:
        return []
    trouvees = [(debut, fin) for debut, fin, _nombre, _m in _avec_devise(texte)] + list(_sommes_en_k(texte))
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


def _valeur(nombre):
    brut = re.sub(rf"[{_ESP}']", '', nombre)
    decimales = re.search(r'[.,](\d{1,2})$', brut)
    entier = re.sub(r'[.,]', '', brut[:decimales.start()] if decimales else brut)
    return Decimal(f'{entier}.{decimales.group(1) if decimales else "0"}')


def montants_en_dirhams(texte):
    """Les montants en DIRHAMS écrits en chiffres dans ``texte`` (Decimal),
    par la même détection (« 5 KDH » = 5 000)."""
    sortie = []
    for _debut, _fin, nombre, m in _avec_devise(str(texte or '')):
        devise = (m.group('d') or m.group('d2') or '').lower()
        if nombre and not devise.startswith(('eu', '€', 'keu', 'k€')):
            mille = devise.startswith('k') or bool(m.group('k'))
            sortie.append(_valeur(nombre) * (1000 if mille else 1))
    return sortie


#: Ce qui remplace, sur un DOCUMENT remis au client, la ligne qui porte un
#: montant — jamais une mention interne.
MENTION_ACTE = {
    'fr': 'Mention portant un montant : non reproduite dans cette version.',
    'ar': 'عبارة تتضمن مبلغاً: غير مدرجة في هذه النسخة.'}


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
        sortie, curseur = [], 0
        for debut, fin in trouvees:
            sortie += [texte[curseur:debut], mention]
            curseur = fin
        return ''.join(sortie) + texte[curseur:]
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
