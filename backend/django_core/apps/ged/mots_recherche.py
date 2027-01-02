"""DT-39, CHE-1 — ce qu'une personne tape, lu comme elle l'entend : sans accents,
au pluriel ou non, avec « de » et des virgules, et une date sous n'importe
quelle écriture (« 02/01/2027 », « janvier 2027 »).
"""
import re
from calendar import monthrange
from datetime import date
from typing import NamedTuple

from django.db.models import Exists, OuterRef, Q

from core.recherche_fts import contient, sans_accents

from .models import DocumentLien, DocumentVersion

MOTS_MAX = 6
MOIS = ('janvier fevrier mars avril mai juin juillet aout septembre octobre novembre decembre').split()
# Les petits mots ne sont dans aucun nom de fichier à coup sûr.
VIDES = frozenset('a au aux d de des du en et l la le les pour sur'.split())
JOUR = r'(?P<j>\d{1,2})[/.-](?P<m>\d{1,2})[/.-](?P<a>20\d\d)|(?P<a2>20\d\d)-(?P<m2>\d{2})-(?P<j2>\d{2})'
DU_MOIS = rf'(?P<nom>{"|".join(MOIS)})\s+(?P<a3>20\d\d)'
DATE = re.compile(rf'(?<![\w/-])(?:{JOUR}|{DU_MOIS})(?![\w/-])', re.IGNORECASE)
# Un numéro marocain sous toutes ses écritures, ou un numéro étranger avec son « + ».
TELEPHONE = re.compile(
    r'(?<![\w-])(?:(?:\+|00)?212[ .-]?(?:\(?0\)?[ .-]?)?[5-8](?:[ .-]?\d){8}'
    r'|0[5-8](?:[ .-]?\d){8}|\+\d(?:[ .-]?\d){8,13})(?![\w-])')
# Une nature se lit aussi sur la pièce : « photo bennani » trouve IMG_4821.jpg.
MODELES = {'facture': 'facture', 'devis': 'devis', 'chantier': 'installation'}


class Terme(NamedTuple):
    """Une idée tapée : ses écritures, et ses dates ou son numéro si c'en est un."""
    ecritures: tuple
    jours: tuple = ()
    telephone: str = ''


def _terme_de_date(lue):
    """Le jour ou le mois écrit dans ``lue``, ou ``None`` (« 45/13/2027 »)."""
    g = lue.groupdict()
    if g['nom']:
        mois, an = MOIS.index(g['nom'].lower()) + 1, int(g['a3'])
        return Terme((f'{MOIS[mois - 1]} {an}', f'{MOIS[mois - 1]}_{an}', f'{MOIS[mois - 1]}-{an}',
                      f'{an}-{mois:02}', f'{mois:02}-{an}', f'{an}{mois:02}'),
                     (date(an, mois, 1), date(an, mois, monthrange(an, mois)[1])))
    try:
        jour = date(*(int(g[a] or g[b]) for a, b in (('a', 'a2'), ('m', 'm2'), ('j', 'j2'))))
    except ValueError:
        return None
    formes = ('%d/%m/%Y', '%d-%m-%Y', '%d.%m.%Y', '%Y-%m-%d', '%Y%m%d', '%d%m%Y')
    return Terme(tuple(jour.strftime(forme) for forme in formes), (jour, jour))


def _terme_de_numero(ecrit):
    """Les neuf derniers chiffres : « 0661… » et « +212 661… » sont le même."""
    numero = re.sub(r'\D', '', ecrit)[-9:]
    return Terme((numero,), telephone=numero)


def _singulier(mot):
    return mot[:-1] if len(mot) > 4 and mot[-1] in 'sx' and mot.isalpha() and mot != 'devis' else mot


def termes(q):
    """Les ``MOTS_MAX`` premières idées de ``q`` ; toutes doivent être trouvées."""
    texte, trouves = sans_accents(str(q)), []

    def retenir(lue):
        terme = _terme_de_date(lue) if lue.re is DATE else _terme_de_numero(lue[0])
        if terme is None:
            return lue[0]
        trouves.append(terme)
        return ' '

    reste = TELEPHONE.sub(retenir, DATE.sub(retenir, texte))
    mots = [m for m in (m.strip('.-/') for m in re.split(r'[\s,;:!?()"«»“”\'’]+', reste)) if m]
    utiles = [m for m in mots if m.lower() not in VIDES] or ([] if trouves else mots)
    return (trouves + [Terme((_singulier(m.lower()),)) for m in utiles])[:MOTS_MAX]


def _ecrit(champ, terme):
    critere = Q()
    for ecriture in terme.ecritures:
        critere |= contient(champ, ecriture, colle=not terme.jours)
    return critere


def dans_le_nom(terme):
    """Critère sur les documents : ``terme`` est dans leur nom ou celui du fichier."""
    return _ecrit('nom', terme) | Exists(
        DocumentVersion.objects.filter(_ecrit('filename', terme), document=OuterRef('pk')))


def document_dit(terme):
    """``dans_le_nom``, ou la date du dépôt, ou la nature du document."""
    critere = dans_le_nom(terme) | _depose(terme)
    nature = terme.ecritures[0]
    if nature == 'photo':
        critere |= Exists(DocumentVersion.objects.filter(document=OuterRef('pk'), mime__startswith='image/'))
    if nature in MODELES:
        critere |= Exists(DocumentLien.objects.filter(
            document=OuterRef('pk'), content_type__model=MODELES[nature]))
    return critere | Q(custom_data__has_key='routage_reference') if nature == 'facture' else critere


def piece_dit(terme):
    """La même lecture sur une pièce jointe d'une fiche."""
    critere = _ecrit('filename', terme) | _depose(terme)
    nature = terme.ecritures[0]
    if nature == 'photo':
        critere |= Q(mime__startswith='image/')
    return critere | Q(content_type__model=MODELES[nature]) if nature in MODELES else critere


def _depose(terme):
    return Q(created_at__date__range=terme.jours) if terme.jours else Q(pk__in=[])
