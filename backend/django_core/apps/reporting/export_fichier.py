"""Fidélité des fichiers exportés par le reporting (F8/F9).

Un montant part en NOMBRE, une date en DATE, un identifiant (ICE…) en TEXTE ;
les filtres appliqués sont écrits en tête de feuille et la période dans le nom ;
un plafond de lignes est annoncé. Mise en forme uniquement : aucun chiffre
n'est recalculé ici.
"""
import datetime

from django.http import HttpResponse, JsonResponse

from apps.records.storage import export_row_threshold, should_async_export
from apps.records.xlsx import XLSX_CONTENT_TYPE, coerce_cell, neutralize_cell
from core.dates import maintenant_local


def _jour_fr(jour):
    return jour.strftime('%d/%m/%Y')


def nom_periode(base, debut=None, fin=None, extension='xlsx'):
    """Nom de fichier portant la période reçue (``base`` seule sinon)."""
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

    for texte in entete:
        ws.append([_valeur(texte)])
    ws.append(list(headers))
    for cell in ws[ws.max_row]:
        cell.font = Font(bold=True)
    largeurs = [len(str(h)) for h in headers]
    for row in rows:
        ws.append([_valeur(v) for v in row])
        for idx, cell in enumerate(ws[ws.max_row]):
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
    from openpyxl import Workbook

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
    wb = Workbook()
    wb.remove(wb.active)
    for titre, h, r in pages:
        _remplir(wb.create_sheet(str(titre)[:31] or 'Export'), h, r, entete)
    response = HttpResponse(content_type=XLSX_CONTENT_TYPE)
    response['Content-Disposition'] = f'attachment; filename="{filename}"'
    wb.save(response)
    return response
