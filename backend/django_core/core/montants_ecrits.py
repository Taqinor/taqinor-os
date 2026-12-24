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
- un nombre NU que le mot d'argent INTRODUIT, à trois mots au plus et sans
  virgule entre eux (« retenue de 900 », « solde : 4 500 », « chèque de
  12 000 », « facture F-2026-0042 de 4 500 » : le numéro de facture reste) ;
- un multiplicateur (« 12 mille DH », « 12 k DH », « acompte de 12k ») ;
- un nombre nu suivi d'un verbe d'argent (« reste 4 500 à encaisser »).
Ce qui n'en est pas un : un mot d'argent SANS nombre introduit (« Prix du
câble à revoir, rangée 3 panneau 12 ») ; « remise en état » (pas une remise
d'argent) ; un téléphone, même après « prix convenu » ; un nombre nu ailleurs
(« 96 panneaux », « 3 jours », « 10 mm² », une date, « 15 % du solde ») ; un
mot qui commence comme une devise (« européenne », « Eurotherm »)."""
import re
from decimal import Decimal

_ESP = ' \u00a0\u202f'
#: Un nombre écrit : chiffres, un seul séparateur entre deux groupes.
_NOMBRE = rf"\d+(?:[{_ESP}.,']\d+)*"
_DIRHAM = r"k?dhs?|k?d\.\s?h\.?|k?mad|dirhams?|درهم|دراهم"
_DEVISE = rf"(?:{_DIRHAM}|euros?|eur|€)"
_TAXE = r"(?:\s?(?:ht|ttc))?"
_FIN = r"(?![^\W\d_])"          # la devise finit le mot (pas « Eurotherm »)
_DEBUT = r"(?<![^\W_])"         # la devise commence le mot
_LETTRES = (r"z[ée]ro|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize"
            r"|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cents?|mille"
            r"|millions?|milliards?|et|demi")

#: Nombre puis devise, devise puis nombre, somme en lettres, devise seule.
AVEC_DEVISE = re.compile(
    rf"(?P<n>{_NOMBRE})[\s{_ESP}]*-?[\s{_ESP}]*(?:(?P<k>mille|k)[\s{_ESP}]+)?(?P<d>{_DEVISE}){_TAXE}{_FIN}"
    rf"|{_DEBUT}(?P<d2>{_DEVISE}){_TAXE}{_FIN}[\s{_ESP}]*[:.=]?[\s{_ESP}]*(?P<n2>{_NOMBRE})"
    rf"|(?:\b(?:{_LETTRES})\b[\s-]+)*(?:de\s+|d['’])?\b(?:dirhams?|euros?|centimes?)\b"
    rf"|درهم|دراهم",
    re.IGNORECASE)

#: Les mots d'argent : un nombre NU qui les suit dans la proposition est un montant.
_MOT_D_ARGENT = re.compile(
    r"\b(?:retenues?|factur\w*|prix|montants?|acomptes?|soldes?|avoirs?"
    r"|remises?(?!\s+en\s+(?:[ée]tat|place|service|conformit[ée]|route|main|peinture))"
    r"|co[uû]ts?|pay\w*|tranches?|devis\s+d[e'’]|ch[èe]ques?|virements?|esp[èe]ces"
    r"|r[èe]glements?|encaiss\w*|reste\s+[àa]\s+(?:payer|r[ée]gler|verser|encaisser))", re.IGNORECASE)
#: Un nombre nu SUIVI d'un verbe d'argent (« reste 4 500 à encaisser »).
_A_PAYER = re.compile(r"[\s\u00a0\u202f]+[àa]\s+(?:encaisser|payer|r[ée]gler|verser|facturer|rembourser)\b",
                      re.IGNORECASE)
#: Ce qui sépare le mot d'argent du nombre qu'il INTRODUIT : trois mots au
#: plus, ni virgule ni parenthèse (« Prix du câble à revoir, rangée 3… » :
#: rien n'est introduit).
_INTRODUIT = re.compile(r"[\s:=]*(?:[^\s,()]+\s+){0,3}[:=]?\s*")
#: Un téléphone n'est jamais un montant.
_TELEPHONE = re.compile(r"(?:\+|00)?(?:212)?0?[5-8]\d{8}(?!\d)|0\d(?:[ .]\d\d){4}")
_FIN_DE_PROPOSITION = re.compile(r"[;!?\n]|\.(?:\s|$)")
#: Un nombre nu : ni morceau de référence, de date ou d'heure, ni
#: pourcentage, ni quantité d'une unité qui n'est pas de l'argent.
_NU = re.compile(
    rf"(?<![\w/.,\-°'+])(?<!\d[{_ESP}])(?:\d{{1,3}}(?:[{_ESP}]\d{{3}})+|\d+)(?:[.,]\d{{1,2}})?"
    rf"(?:[{_ESP}]?(?:mille|k)\b)?"
    rf"(?![\w/°]|[.,]\d|-\d|[{_ESP}]\d|[{_ESP}]?%"
    rf"|[{_ESP}]?(?:jours?|j|h|heures?|min|mois|ans?|semaines?|fois|panneaux?|modules?"
    rf"|onduleurs?|batteries?|mm|cm|m|km|kg|kw|kwc|kwh|kva|v|a|w|wc|°|e|er|[eè]me|pi[eè]ces?"
    rf"|unit[ée]s?|personnes?|r[ée]serves?|photos?)\b)",
    re.IGNORECASE)


def portees(texte):
    """Les portées ``(début, fin)`` de chaque montant écrit de ``texte``,
    dans l'ordre, sans chevauchement."""
    if not isinstance(texte, str) or not texte:
        return []
    trouvees = [m.span() for m in AVEC_DEVISE.finditer(texte)]
    for mot in _MOT_D_ARGENT.finditer(texte):
        fin = _FIN_DE_PROPOSITION.search(texte, mot.end())
        borne = fin.start() if fin else len(texte)
        for m in _NU.finditer(texte, mot.end(), borne):
            if (_INTRODUIT.fullmatch(texte, mot.end(), m.start())
                    and not _TELEPHONE.match(texte, m.start())):
                trouvees.append(m.span())
    trouvees += [m.span() for m in _NU.finditer(texte)
                 if _A_PAYER.match(texte, m.end()) and not _TELEPHONE.match(texte, m.start())]
    sortie = []
    for debut, fin in sorted(set(trouvees)):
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
    for m in AVEC_DEVISE.finditer(str(texte or '')):
        nombre, devise = m.group('n') or m.group('n2'), (m.group('d') or m.group('d2') or '').lower()
        if nombre and not devise.startswith(('eu', '€')):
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


#: Ce qui ouvre la PROPOSITION qui porte un montant (retiré avec elle) …
_OUVRE = re.compile(r"\s*[,;]\s*|\s+[-–—]\s+|\s+(?:avec|et)\s+", re.IGNORECASE)
#: … et ce qui la borne sans partir avec elle (phrase, ligne, parenthèse).
_BORNE = re.compile(r"[.!?](?:\s+|$)|\n|[()]")
_FERME = re.compile(r"[,;()\n]|[.!?](?=\s|$)|\s[-–—]\s")


def sans_proposition(texte):
    """Mode ACTE d'une RÉSERVE (gelé n° 40, règle précisée) — ``texte`` sans
    la seule PROPOSITION qui porte un montant : du séparateur qui la précède
    (virgule, point-virgule, tiret, « avec », « et ») jusqu'à sa fin, sans
    mention de remplacement. Le défaut, la date et le responsable restent :
    « Onduleur à refixer, retenue de 900 DH jusqu'à la reprise (avant le
    15/01) » → « Onduleur à refixer (avant le 15/01) ». Peut rendre un texte
    sans aucun mot du défaut : l'appelant le dit alors (jamais une ligne qui
    disparaît)."""
    for _ in range(20):
        trouvees = portees(texte)
        if not trouvees:
            break
        debut_montant, fin_montant = trouvees[0]
        avant = texte[:debut_montant]
        borne = max((m.end() for m in _BORNE.finditer(avant)), default=0)
        ouvre = [m for m in _OUVRE.finditer(avant) if m.start() >= borne]
        debut = ouvre[-1].start() if ouvre else borne
        ferme = _FERME.search(texte, fin_montant)
        fin = ferme.start() if ferme else len(texte)
        if not ouvre and ferme and ferme.group() in tuple(',;.!?'):
            fin = ferme.end()        # proposition en tête : sa ponctuation part avec elle
        gauche, droite = texte[:debut].rstrip(), texte[fin:].lstrip(' \t')
        if not gauche or gauche.endswith(('\n', '(')) or gauche[-1] in '.!?':
            droite = droite[:1].upper() + droite[1:]
        colle = not gauche or not droite or droite[0] in ',.!?)\n' or gauche.endswith(('\n', '('))
        texte = gauche + ('' if colle else ' ') + droite
    return texte
