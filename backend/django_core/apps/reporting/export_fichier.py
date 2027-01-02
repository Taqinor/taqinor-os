"""Fidélité des fichiers exportés par le reporting (F8/F9).

Un montant part en NOMBRE, une date en DATE, un identifiant (ICE…) en TEXTE ;
les filtres appliqués sont écrits en tête de feuille et la période dans le nom ;
un plafond de lignes est annoncé. Mise en forme uniquement : aucun chiffre
n'est recalculé ici.

F27 — ``?sortie=donnees`` : une seule feuille, en-têtes en ligne 1, ni ligne
de filtre ni total ; période, filtres et plafond passent dans le NOM.
"""
import datetime
import functools
import io

from django.http import HttpResponse, JsonResponse
from django.utils.text import slugify
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter
from rest_framework.exceptions import ValidationError

from apps.records.storage import export_row_threshold, should_async_export
from apps.records.xlsx import XLSX_CONTENT_TYPE, coerce_cell, neutralize_cell
from core.dates import maintenant_local


def _jour(valeur):
    """Date reçue en ``date`` ou en texte ISO (``date_param``) ; None sinon."""
    if isinstance(valeur, datetime.datetime):
        return valeur.date()
    if isinstance(valeur, datetime.date):
        return valeur
    try:
        return datetime.date.fromisoformat(str(valeur)[:10])
    except (TypeError, ValueError):
        return None


def _jour_fr(jour):
    return jour.strftime('%d/%m/%Y')


def nom_periode(base, debut=None, fin=None, extension='xlsx'):
    """Nom de fichier portant la période reçue (``base`` seule sinon)."""
    debut, fin = _jour(debut), _jour(fin)
    if debut and fin:
        base = f'{base}_{debut.isoformat()}_{fin.isoformat()}'
    elif debut:
        base = f'{base}_depuis-{debut.isoformat()}'
    elif fin:
        base = f'{base}_jusqu-au-{fin.isoformat()}'
    return f'{base}.{extension}'


def entete_filtres(debut=None, fin=None, **filtres):
    """Lignes d'en-tête décrivant les filtres REÇUS (liste vide sans filtre).

    ``filtres`` : libellé -> valeur ; les valeurs vides sont ignorées.
    """
    parties = []
    debut, fin = _jour(debut), _jour(fin)
    if debut and fin:
        parties.append(f'Période : du {_jour_fr(debut)} au {_jour_fr(fin)}')
    elif debut:
        parties.append(f'Période : depuis le {_jour_fr(debut)}')
    elif fin:
        parties.append(f"Période : jusqu'au {_jour_fr(fin)}")
    parties.extend(f'{libelle} : {valeur}'
                   for libelle, valeur in filtres.items() if valeur)
    return [' — '.join(parties)] if parties else []


def ligne_coupure(limite, total=None):
    """Dernière ligne d'un export tronqué par un plafond."""
    suite = f' sur {total}' if total is not None else ''
    return [f'Export limité à {limite} lignes{suite}']


SORTIES = ('lire', 'donnees')

PARAM_SORTIE = OpenApiParameter(
    'sortie', OpenApiTypes.STR, required=False, enum=list(SORTIES),
    description='Avec export=xlsx : « lire » (présenté, défaut) ou '
                '« donnees » (une feuille à filtrer, sans total).')


def sortie_demandee(request):
    """``?sortie=`` lu (``lire`` par défaut) ; valeur inconnue = 400."""
    valeur = request.query_params.get('sortie') or 'lire'
    if valeur not in SORTIES:
        raise ValidationError({'detail': 'Sortie inconnue : lire ou donnees.'})
    return valeur


def valider_sortie(vue):
    """Refuse une ``sortie`` inconnue avant tout calcul (sous ``api_view``)."""
    @functools.wraps(vue)
    def enveloppe(request, *args, **kwargs):
        sortie_demandee(request)
        return vue(request, *args, **kwargs)
    return enveloppe


def nom_donnees(base, debut=None, fin=None, filtres=None, limite=None):
    """Nom d'un fichier « données » : période, filtres reçus, plafond atteint."""
    nom = nom_periode(base, debut, fin).removesuffix('.xlsx')
    for libelle, valeur in (filtres or {}).items():
        if valeur:
            nom += f'_{slugify(libelle)}-{slugify(str(valeur))[:40]}'
    if limite:
        nom += f'_limite-{limite}'
    return f'{nom}_donnees.xlsx'


def export_xlsx(filename, headers, rows, titre, debut=None, fin=None,
                filtres=None, *, request=None, coupure=None):
    """``reponse_xlsx`` dont le nom et l'en-tête portent les filtres reçus.

    ``coupure`` : ``(limite, total ou None)`` quand un plafond a écarté des
    lignes. ``request`` : sa ``sortie`` choisit le fichier à lire ou à filtrer.
    """
    base = filename.removesuffix('.xlsx')
    if request is not None and sortie_demandee(request) == 'donnees':
        nom = nom_donnees(base, debut, fin, filtres,
                          coupure[0] if coupure else None)
        return reponse_xlsx(nom, headers, rows, sheet_title=titre)
    if coupure:
        rows = [*rows, ligne_coupure(*coupure)]
    return reponse_xlsx(
        nom_periode(base, debut, fin), headers, rows, sheet_title=titre,
        entete=entete_filtres(debut, fin, **(filtres or {})))


def octets_xlsx(headers, rows, sheet_title='Export'):
    """Même classeur typé, en ``bytes`` (pièces jointes, liens publics)."""
    tampon = io.BytesIO()
    _classeur([(sheet_title, headers, rows)]).save(tampon)
    return tampon.getvalue()


def plafond_atteint(spec, nombre):
    """Plafond d'une requête ``core.data_explorer`` s'il est atteint, sinon None.

    Mêmes bornes que ``run_query`` : 1000 par défaut, 5000 au plus.
    """
    try:
        limite = int((spec or {}).get('limit', 1000))
    except (TypeError, ValueError):
        limite = 1000
    limite = max(1, min(limite, 5000))
    return limite if nombre >= limite else None


def _classeur(pages, entete=()):
    from openpyxl import Workbook

    wb = Workbook()
    wb.remove(wb.active)
    for titre, headers, rows in pages:
        _remplir(wb.create_sheet(str(titre)[:31] or 'Export'), headers, rows,
                 entete)
    return wb


def _valeur(value):
    if isinstance(value, datetime.datetime):
        if value.tzinfo is not None:
            value = maintenant_local(value).replace(tzinfo=None)
        return value
    if isinstance(value, datetime.date):
        return value
    return neutralize_cell(coerce_cell(value))


def _remplir(ws, headers, rows, entete):
    from openpyxl.styles import Font

    # Numéro de ligne tenu à la main : ``ws.max_row`` reparcourt toutes les
    # cellules (quadratique sur un gros export).
    numero = 0
    for texte in entete:
        numero += 1
        ws.cell(row=numero, column=1, value=_valeur(texte))
    numero += 1
    for idx, titre in enumerate(headers, start=1):
        ws.cell(row=numero, column=idx,
                value=neutralize_cell(coerce_cell(titre))).font = Font(bold=True)
    largeurs = [len(str(h)) for h in headers]
    for row in rows:
        numero += 1
        for idx, brut in enumerate(row):
            cell = ws.cell(row=numero, column=idx + 1, value=_valeur(brut))
            if isinstance(cell.value, datetime.datetime):
                cell.number_format = 'dd/mm/yyyy hh:mm'
            elif isinstance(cell.value, datetime.date):
                cell.number_format = 'dd/mm/yyyy'
            if idx < len(largeurs) and cell.value is not None:
                largeurs[idx] = max(largeurs[idx], len(str(cell.value)))
    for idx, largeur in enumerate(largeurs):
        col = ws.cell(row=1, column=idx + 1).column_letter
        ws.column_dimensions[col].width = min(max(largeur + 2, 10), 50)


def reponse_xlsx(filename, headers, rows, sheet_title='Export', entete=(),
                 feuilles=()):
    """Réponse .xlsx typée. ``feuilles`` : feuilles supplémentaires, chacune
    ``(titre, headers, rows)`` ; ``entete`` est répété sur chaque feuille."""
    pages = [(sheet_title, headers, list(rows))]
    pages.extend((titre, h, list(r)) for titre, h, r in feuilles)
    # Même plafond à la source que le constructeur partagé (ADCG46).
    volume = max(len(r) for _, _, r in pages)
    if should_async_export(volume):
        nombre, plafond = (f'{n:,}'.replace(',', ' ')
                           for n in (volume, export_row_threshold()))
        return JsonResponse(
            {'detail': f'Export trop volumineux ({nombre} lignes, plafond '
                       f'{plafond}) : filtrez la période'}, status=413)
    wb = _classeur(pages, entete)
    response = HttpResponse(content_type=XLSX_CONTENT_TYPE)
    response['Content-Disposition'] = f'attachment; filename="{filename}"'
    wb.save(response)
    return response
