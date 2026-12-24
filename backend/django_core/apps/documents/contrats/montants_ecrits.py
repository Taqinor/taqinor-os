"""LA détection d'un montant écrit dans un texte libre (contrat de sortie
« aucun montant visible sans le droit »).

Module PUR (ni modèle ni base) et source UNIQUE : la version sans montant des
actes, le refus d'émission d'un montant figé (``contenu.montants_du_texte``)
et le masquage du texte libre du chantier (``apps.installations.texte_libre``,
par ``contrats.services.texte_sans_montant``) lisent ``portees`` — jamais une
expression à part.

Ce qui est un montant :
- un nombre et une devise, dans un sens ou dans l'autre (« 900 DH »,
  « DH 900 », « MAD 900 »), collés, avec tiret, points, saut de ligne, préfixe
  K, suffixe HT / TTC (« 5 KDH », « 900 D.H. », « 900-DH », « 900DHTTC ») ;
- une somme en lettres (« cinq mille dirhams ») ou le mot de devise seul ;
- un nombre NU qui suit un mot d'argent dans la même proposition (« retenue
  de 900 », « facture F-2026-0042 de 4 500 » : le numéro de facture reste).
Ce qui n'en est pas un : un nombre nu ailleurs (« 96 panneaux », « 3 jours »,
« 10 mm² », une date, un téléphone, « 15 % du solde ») ; un mot qui commence
comme une devise (« européenne », « Eurotherm », « centimètres »)."""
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
    rf"(?P<n>{_NOMBRE})[\s{_ESP}]*-?[\s{_ESP}]*(?P<d>{_DEVISE}){_TAXE}{_FIN}"
    rf"|{_DEBUT}(?P<d2>{_DEVISE}){_TAXE}{_FIN}[\s{_ESP}]*[:.=]?[\s{_ESP}]*(?P<n2>{_NOMBRE})"
    rf"|(?:\b(?:{_LETTRES})\b[\s-]+)*(?:de\s+|d['’])?\b(?:dirhams?|euros?|centimes?)\b"
    rf"|درهم|دراهم",
    re.IGNORECASE)

#: Les mots d'argent : un nombre NU qui les suit dans la proposition est un montant.
_MOT_D_ARGENT = re.compile(
    r"\b(?:retenues?|factur\w*|prix|montants?|acomptes?|solde\s+d[e'’]|avoirs?|remises?"
    r"|co[uû]ts?|pay\w*|tranches?|devis\s+d[e'’])", re.IGNORECASE)
_FIN_DE_PROPOSITION = re.compile(r"[;!?\n]|\.(?:\s|$)")
#: Un nombre nu : ni morceau de référence, de date ou d'heure, ni
#: pourcentage, ni quantité d'une unité qui n'est pas de l'argent.
_NU = re.compile(
    rf"(?<![\w/.,\-°'])(?:\d{{1,3}}(?:[{_ESP}]\d{{3}})+|\d+)(?:[.,]\d{{1,2}})?"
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
        trouvees += [m.span() for m in _NU.finditer(texte, mot.end(), borne)]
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
            sortie.append(_valeur(nombre) * (1000 if devise.startswith('k') else 1))
    return sortie
