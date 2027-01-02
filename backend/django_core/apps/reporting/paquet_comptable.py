"""L5 Reporting (F7, D15) — le paquet du mois pour le comptable.

``GET /reporting/paquet-comptable/?mois=AAAA-MM`` (aperçu) et
``…/fichier/`` (ZIP). L'aperçu relit les fichiers mêmes du paquet : ses totaux
sont ceux que le comptable recevra. Aucune définition n'est posée ici : journal
et TVA viennent de l'export des ventes, l'argent reçu de
``chiffres_periode.Lecture``, la balance de ``balance_export``.

Un GET n'écrit RIEN : un PDF absent est nommé, jamais généré. Le paquet est
celui de la société entière (portée restreinte : 403). Aucun prix d'achat."""
import io
import re
import tempfile
import zipfile
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal

from botocore.exceptions import BotoCoreError, ClientError
from django.db.models import prefetch_related_objects
from django.http import FileResponse
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema, inline_serializer
from rest_framework import serializers as s
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import APIException, PermissionDenied, ValidationError
from rest_framework.response import Response

from apps.records.storage import export_row_threshold, should_async_export
from apps.records.xlsx import neutralize_cell
from apps.roles.permissions import DroitDeLaGrille
from apps.ventes.domain.instantanes_facture import acheteur_de_la_facture
from apps.ventes.exports import ISSUED_STATUTS, build_export_xlsx_bytes
from apps.ventes.models import Facture, RetenueSubie
from apps.ventes.utils.pdf import download_pdf
from authentication.permissions import IsResponsableOrAdmin
from core.dates import aujourd_hui_local

from .balance_export import BALANCE_AGEE_HEADERS, DETAIL_HEADERS, _balance
from .chiffres_periode import ANNEE_MAX, ANNEE_MIN, Lecture, nom_client, texte
from .export_fichier import _classeur
from .gardes_lecture import lecture_source
from .paquet_remises import (
    NOTE_JOURNAL, calculer_remises, inserer_remises,
)
from .paquet_tva import (
    corriger_taux, nombres_du_journal, non_ventiles, resume_des_taux,
)
from .query_params import valeur_unique
from .schemas_chiffres import ERREURS, montant
from .services import portee_du_role

ZERO = Decimal('0')
CENTIME = Decimal('0.01')
REGIME = ('Régime de TVA (débits ou encaissements) : à confirmer avec votre '
          'comptable')
NOTE_BALANCE = ("Datée du jour de production : la balance d'une date passée "
                "n'est pas lisible")
NOTE_PDF = ('Dernière version enregistrée de chaque PDF : un paiement reçu '
            "depuis n'y figure pas")
A_FAIRE = ('Ouvrez la facture et générez son PDF, puis préparez de nouveau le '
           'paquet.')
ENTETES_ENCAISSEMENTS = [
    'Date', 'Client', 'ICE', 'Mode', 'Facture',
    'Montant TTC encaissé',
    'Escompte accordé sur ce paiement (hors montant encaissé)',
    'Retenue à la source constatée sur ce paiement (hors montant encaissé)',
]
DROITS = [IsResponsableOrAdmin, lecture_source('ventes'),
          DroitDeLaGrille('ventes_export'), DroitDeLaGrille('reporting_export')]


class MoisVide(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = ('Rien ce mois : aucune facture émise ni paiement reçu, '
                      'il n’y a pas de paquet à préparer.')
    default_code = 'mois_vide'


class MoisTropVolumineux(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_code = 'mois_trop_volumineux'


# ── Mois demandé ────────────────────────────────────────────────────────────

def lire_mois(request, aujourdhui):
    """(1er, dernier jour) du mois demandé ; défaut : le dernier mois clos."""
    brut = valeur_unique(request, 'mois')
    if not brut:
        fin = aujourdhui.replace(day=1) - timedelta(days=1)
        return fin.replace(day=1), fin
    if not re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])', brut):
        raise ValidationError({'mois': 'Mois attendu au format AAAA-MM.'})
    annee, mois = (int(x) for x in brut.split('-'))
    if not ANNEE_MIN <= annee <= ANNEE_MAX:
        raise ValidationError(
            {'mois': f'Année attendue entre {ANNEE_MIN} et {ANNEE_MAX}.'})
    debut = date(annee, mois, 1)
    if debut > aujourdhui:
        raise ValidationError({'mois': "Ce mois n'a pas encore commencé."})
    return debut, _suivant(debut) - timedelta(days=1)


def _suivant(debut):
    return (debut + timedelta(days=32)).replace(day=1)


def exiger_societe_entiere(user):
    if not user.company_id:
        raise PermissionDenied('Accès refusé.')
    if portee_du_role(user) is not None:
        raise PermissionDenied(
            'Ce paquet contient la société entière : votre rôle ne voit que '
            'ses propres dossiers. Demandez-le au directeur.')


# ── Lecture des fichiers ────────────────────────────────────────────────────

def _montant(valeur):
    return Decimal(str(valeur or 0)).quantize(CENTIME)


def mad(valeur):
    """« 9 360,00 MAD » : milliers à l'espace."""
    return f'{valeur:,.2f}'.replace(',', ' ').replace('.', ',') + ' MAD'


def _pluriel(nombre, mot):
    return f'{nombre} {mot}{"s" if nombre > 1 else ""}'


def _octets(classeur):
    tampon = io.BytesIO()
    classeur.save(tampon)
    return tampon.getvalue()


def _neutraliser(ws):
    """Un texte saisi (client, désignation) ne devient jamais une formule ; un
    nombre écrit en texte reste tel quel."""
    for cellule in (c for ligne in ws.iter_rows() for c in ligne):
        valeur = cellule.value
        if isinstance(valeur, str) and not re.fullmatch(r'-?\d+([.,]\d+)?', valeur):
            cellule.value = neutralize_cell(valeur)


def _lignes(ws):
    return [list(li) for li in ws.iter_rows(min_row=2, values_only=True)
            if any(v not in (None, '') for v in li)]


@dataclass
class Piece:
    cle: str
    titre: str
    fichier: str
    lignes: int
    ttc: Decimal
    note: str
    conforme: bool
    phrase: str
    ht: Decimal = None
    tva: Decimal = None
    octets: bytes = None

    def json(self):
        return {
            'cle': self.cle, 'titre': self.titre, 'fichier': self.fichier,
            'lignes': self.lignes, 'ht': texte(self.ht), 'tva': texte(self.tva),
            'ttc': texte(self.ttc), 'note': self.note,
            'controle': {'conforme': self.conforme, 'phrase': self.phrase},
        }


def _journal_et_tva(company, debut, fin, mois):
    """Le classeur de l'export des ventes, neutralisé puis relu, ses taux
    vérifiés (``paquet_tva``), et la feuille « Résumé TVA » refaite sur ces
    taux, reprise dans son propre fichier. Le total reste celui de l'export."""
    from openpyxl import Workbook, load_workbook

    factures = _factures(company, debut, fin).count()
    if should_async_export(factures):  # même plafond que les autres exports
        raise MoisTropVolumineux(
            f'Mois trop volumineux ({factures} factures, plafond '
            f'{export_row_threshold()}) : exportez le journal des ventes.')
    octets, _nom = build_export_xlsx_bytes(
        company.pk, 'journal', debut, fin + timedelta(days=1))
    classeur = load_workbook(io.BytesIO(octets))
    for ws in classeur:
        _neutraliser(ws)
    feuille = classeur['Journal des ventes']
    nombres_du_journal(feuille)
    corriger_taux(feuille, company)
    lignes = _lignes(feuille)
    journal = _piece_journal(lignes, mois)
    remises, ecarts = calculer_remises(
        feuille, _factures(company, debut, fin).prefetch_related('lignes'))
    inserer_remises(feuille, remises)
    if ecarts:
        journal.conforme = False
        journal.phrase += (' ; lignes qui ne retombent pas sur leur facture, à '
                           f'vérifier : {", ".join(ecarts)}')
    feuille = classeur['Résumé TVA']
    total = _lignes(feuille)[-1]
    feuille.delete_rows(2, feuille.max_row)
    for ligne in [*resume_des_taux(lignes), [], total]:
        feuille.append(ligne)
    for cellule in feuille[feuille.max_row]:
        cellule.font = cellule.font.copy(bold=True)
    journal.octets = _octets(classeur)
    resume = Workbook()
    resume.active.title = feuille.title
    for ligne in feuille.iter_rows(values_only=True):
        resume.active.append(list(ligne))
    for rang in (1, resume.active.max_row):
        for cellule in resume.active[rang]:
            cellule.font = cellule.font.copy(bold=True)
    tva = _piece_tva(_lignes(feuille), mois, non_ventiles(lignes))
    tva.octets = _octets(resume)
    return journal, tva


def _piece_journal(lignes, mois):
    ht = sum((_montant(li[8]) for li in lignes), ZERO)
    tva = sum((_montant(li[10]) for li in lignes), ZERO)
    ttc = sum((_montant(li[11]) for li in lignes), ZERO)
    juste = all(_montant(li[8]) + _montant(li[10]) == _montant(li[11])
                for li in lignes)
    refs = {genre: {li[0] for li in lignes if li[2] == genre}
            for genre in ('Avoir', 'Note de débit')}
    factures = {li[0] for li in lignes} - refs['Avoir'] - refs['Note de débit']
    phrase = (f'{"HT + TVA = TTC sur chaque ligne" if juste else "HT + TVA diffère du TTC"}'
              f' ; {_pluriel(len(factures), "facture")} et '
              f'{_pluriel(len(refs["Avoir"]), "avoir")}')
    if refs['Note de débit']:
        nombre = len(refs['Note de débit'])
        phrase += f', {nombre} note{"s" if nombre > 1 else ""} de débit'
    a_part = non_ventiles(lignes)
    if a_part:
        phrase += f' ; taux non ventilé, à vérifier : {", ".join(a_part)}'
    return Piece('journal', 'Journal des ventes', f'journal-ventes_{mois}.xlsx',
                 len(lignes), ttc, 'Factures, avoirs et notes de débit émis dans le mois',
                 juste and not a_part, phrase, ht=ht, tva=tva)


def _piece_tva(lignes, mois, a_part=()):
    *taux, total = lignes
    juste = not a_part and all(
        _montant(li[1]) + _montant(li[2]) == _montant(li[3]) for li in lignes
    ) and all(sum((_montant(li[c]) for li in taux), ZERO) == _montant(total[c])
              for c in (1, 2, 3))
    phrase = ' ; '.join(
        f'{li[0]} : {mad(_montant(li[2]))} de TVA' for li in taux)
    return Piece('resume_tva', 'Résumé de TVA', f'resume-tva_{mois}.xlsx',
                 len(taux), _montant(total[3]), 'Une ligne par taux', juste,
                 phrase or 'Aucune TVA ce mois', ht=_montant(total[1]),
                 tva=_montant(total[2]))


def _factures_du_paiement(paiement):
    """Sa facture, ou celles sur lesquelles l'avance a été répartie."""
    if paiement.facture_id:
        return [paiement.facture]
    return list({a.facture_id: a.facture for a in paiement.affectations.all()}.values())


def _retenues(paiement, factures):
    return sum((r.montant for f in factures for r in f.retenues_subies.all()
                if not r.annulee and r.paiement_id == paiement.pk), ZERO)


def _ligne_paiement(ligne):
    paiement = ligne.source
    factures = _factures_du_paiement(paiement)
    acheteur = (acheteur_de_la_facture(paiement.facture)
                if paiement.facture_id else paiement.client)
    return [
        ligne.date, ligne.client,
        (getattr(acheteur, 'ice', '') or '').strip() or 'sans ICE',
        paiement.get_mode_display(),
        ', '.join(f.reference for f in factures) or 'avance', ligne.montant,
        paiement.escompte_montant or ZERO, _retenues(paiement, factures),
    ]


def _retenues_sans_paiement(company, debut, fin):
    """« 1 retenue à la source sans paiement… » : saisie dans le mois et
    rattachée à aucun paiement, elle n'est dans aucune ligne ; elle se dit."""
    montants = list(RetenueSubie.objects.filter(
        company=company, annulee=False, paiement__isnull=True,
        date_creation__date__gte=debut, date_creation__date__lte=fin)
        .values_list('montant', flat=True))
    if not montants:
        return ''
    return (f' ; {_pluriel(len(montants), "retenue")} à la source sans paiement '
            f'rattaché, {mad(sum(montants, ZERO))}, absente du fichier')


def _encaissements(chiffre, mois, periode, retenues_a_part=''):
    from openpyxl import load_workbook

    prefetch_related_objects(
        [li.source for li in chiffre.lignes],
        'facture__retenues_subies', 'affectations__facture__retenues_subies')
    lignes = [_ligne_paiement(li) for li in chiffre.lignes]
    total = ['Total', '', '', '', ''] + [
        sum((li[i] for li in lignes), ZERO) for i in (5, 6, 7)]
    octets = _octets(_classeur(
        [('Encaissements', ENTETES_ENCAISSEMENTS, lignes + [total])],
        entete=[f'Encaissements reçus {periode}, à la date du paiement']))
    ws = load_workbook(io.BytesIO(octets)).active
    # Le total annoncé est relu dans les lignes ÉCRITES du fichier.
    ecrit = sum((_montant(li[5]) for li in ws.iter_rows(min_row=3, values_only=True)
                 if li[0] != 'Total'), ZERO)
    sans_ice = sum(1 for li in lignes if li[2] == 'sans ICE')
    avances = sum(1 for li in lignes if li[4] == 'avance')
    return Piece(
        'encaissements', 'Encaissements', f'encaissements_{mois}.xlsx',
        len(lignes), ecrit, 'Reçus sur le mois, au jour du paiement',
        ecrit == chiffre.montant,
        f'{_pluriel(len(lignes), "paiement")}, {sans_ice} sans ICE, '
        f'{_pluriel(avances, "avance")} sans facture{retenues_a_part}',
        octets=octets)


def _balance_agee(user):
    resume, detail = _balance(user)
    clients, detail = resume[:-1], detail[:-1]
    total = sum((_montant(li[5]) for li in clients), ZERO)
    au_detail = sum((_montant(li[7]) for li in detail), ZERO)
    retard = sum((_montant(li[7]) for li in detail if li[5] > 0), ZERO)
    # Même « aujourd'hui » que ``Facture.jours_retard``, qui classe les lignes.
    arrete = timezone.now().date()
    octets = _octets(_classeur(
        [('Balance âgée', BALANCE_AGEE_HEADERS, resume),
         ('Détail par facture', DETAIL_HEADERS, _balance(user)[1])],
        entete=[f'Balance âgée arrêtée au {arrete:%d/%m/%Y}, jour de production '
                "du paquet. La balance d'une date passée n'est pas lisible."]))
    return Piece(
        'balance_agee', f'Balance âgée au {arrete:%d/%m/%Y}',
        f'balance-agee_au-{arrete.isoformat()}.xlsx', len(clients), total,
        NOTE_BALANCE, total == au_detail,
        f'Total du détail = total par client ; en retard : {mad(retard)} TTC'
        if total == au_detail else
        f'Détail : {mad(au_detail)}, par client : {mad(total)}', octets=octets)


# ── Factures PDF ────────────────────────────────────────────────────────────

def _factures(company, debut, fin):
    """Les factures du journal : mêmes statuts, mêmes bornes."""
    return (Facture.objects.filter(
        company=company, statut__in=ISSUED_STATUTS,
        date_emission__gte=debut, date_emission__lte=fin)
        .select_related('client', 'company')
        .prefetch_related('lignes').order_by('date_emission', 'reference'))


def _pdf_enregistre(facture):
    """Les octets du PDF déjà enregistré, ``None`` sans. Rien n'est rendu."""
    if not facture.fichier_pdf:
        return None
    try:
        return download_pdf(facture.fichier_pdf)
    except (BotoCoreError, ClientError, OSError):
        return None


def _parcourir_factures(company, debut, fin, archive=None):
    """(pièce « factures PDF », manquantes). Un PDF à la fois en mémoire. Le
    montant est celui des PDF comptés ; celui des absents est dit à part."""
    nombre, total, absent, manquantes = 0, ZERO, ZERO, []
    for facture in _factures(company, debut, fin).iterator(chunk_size=100):
        nombre += 1
        pdf = _pdf_enregistre(facture)
        if pdf is None:
            absent += facture.total_ttc
            manquantes.append({
                'reference': facture.reference,
                'client': nom_client(facture.client),
                'a_faire': A_FAIRE})
            continue
        total += facture.total_ttc
        if archive is not None:
            nom = re.sub(r'[^\w.-]', '-', facture.reference)
            archive.writestr(f'factures/{nom}.pdf', pdf)
    presents = nombre - len(manquantes)
    return Piece(
        'factures_pdf', 'Factures du mois en PDF', 'factures/', presents,
        total.quantize(CENTIME), NOTE_PDF, not manquantes,
        f'{presents} PDF pour {_pluriel(nombre, "facture")}' + (
            f' ; {mad(absent)} TTC sans PDF' if manquantes else '')), manquantes


# ── Paquet ──────────────────────────────────────────────────────────────────

def _rapprochement(cle, titre, a, montant_a, b, montant_b):
    ecart = (montant_a - montant_b).quantize(CENTIME)
    return {
        'cle': cle, 'titre': titre, 'conforme': not ecart, 'ecart': texte(ecart),
        'libelle_a': a, 'montant_a': texte(montant_a),
        'libelle_b': b, 'montant_b': texte(montant_b),
        'phrase': 'Totaux égaux' if not ecart else (
            f'Écart de {mad(abs(ecart))} TTC. Ne pas envoyer avant d’avoir '
            'trouvé la ligne.'),
    }


def _statut(pieces, rapprochements):
    """L'état du paquet entier : juste seulement si TOUT est juste."""
    reste = ([p.titre for p in pieces if not p.conforme]
             + [r['titre'] for r in rapprochements if not r['conforme']])
    return {'conforme': not reste,
            'phrase': 'Tous les contrôles sont justes' if not reste else
            f'À vérifier avant envoi : {", ".join(reste)}'}


def construire(user, debut, fin, aujourdhui, archive=None):
    """(corps de l'aperçu, pièces) ; avec ``archive``, les PDF y sont écrits."""
    mois = f'{debut:%Y-%m}'
    lecture = Lecture(user, aujourdhui)
    journal, tva = _journal_et_tva(user.company, debut, fin, mois)
    chiffre = lecture.encaisse(debut, fin)
    encaisse = _encaissements(
        chiffre, mois, f'du {debut:%d/%m/%Y} au {fin:%d/%m/%Y}',
        _retenues_sans_paiement(user.company, debut, fin))
    pdf, manquantes = _parcourir_factures(user.company, debut, fin, archive)
    pieces = [journal, encaisse, tva, _balance_agee(user), pdf]
    rapprochements = [
        _rapprochement('journal_tva', 'Total du journal = résumé de TVA',
                       'Journal', journal.ttc, 'Résumé de TVA', tva.ttc)]
    corps = {
        'mois': mois, 'du': debut.isoformat(), 'au': fin.isoformat(),
        'clos': fin < aujourdhui,
        'vide': not journal.lignes and not encaisse.lignes,
        'produit_le': timezone.localtime().replace(microsecond=0).isoformat(),
        'fichier': f'paquet-comptable_{mois}.zip', 'regime_tva': REGIME,
        'pieces': [p.json() for p in pieces],
        'statut': _statut(pieces, rapprochements),
        'rapprochements': rapprochements,
        'factures_sans_pdf': manquantes,
    }
    return corps, pieces


def lisez_moi(societe, corps):
    lignes = [
        f'Paquet comptable de {societe}',
        f"Période : du {date.fromisoformat(corps['du']):%d/%m/%Y} au "
        f"{date.fromisoformat(corps['au']):%d/%m/%Y}"
        + ('' if corps['clos'] else ' (mois non clos)'),
        f"Produit le {date.fromisoformat(corps['produit_le'][:10]):%d/%m/%Y}",
        corps['statut']['phrase'], '', REGIME, '', 'Totaux']
    for piece in corps['pieces']:
        lignes.append(f"- {piece['titre']} ({piece['fichier']}) : "
                      f"{mad(Decimal(piece['ttc']))} TTC. "
                      f"{piece['controle']['phrase']}. {piece['note']}.")
    lignes += ['', f'Journal des ventes : {NOTE_JOURNAL}']
    lignes += ['', 'Rapprochements']
    lignes += [f"- {r['titre']} : {r['phrase']}" for r in corps['rapprochements']]
    lignes += ['', 'Factures sans PDF']
    lignes += [f"- {f['reference']} ({f['client']}) : {f['a_faire']}"
               for f in corps['factures_sans_pdf']] or ['- aucune']
    lignes += ['', 'Les avoirs et notes de débit figurent au journal ; leurs PDF '
                   'ne sont pas dans ce paquet.']
    return '\r\n'.join(lignes) + '\r\n'


# ── Endpoints ───────────────────────────────────────────────────────────────

PARAM_MOIS = OpenApiParameter(
    'mois', OpenApiTypes.STR, required=False,
    description='AAAA-MM ; défaut : le dernier mois clos.')

APERCU = inline_serializer('PaquetComptable', {
    'mois': s.CharField(), 'du': s.DateField(), 'au': s.DateField(),
    'clos': s.BooleanField(), 'vide': s.BooleanField(),
    'produit_le': s.DateTimeField(), 'fichier': s.CharField(),
    'regime_tva': s.CharField(),
    'pieces': inline_serializer('PaquetComptablePiece', {
        'cle': s.CharField(), 'titre': s.CharField(), 'fichier': s.CharField(),
        'lignes': s.IntegerField(), 'ht': montant(allow_null=True),
        'tva': montant(allow_null=True), 'ttc': montant(), 'note': s.CharField(),
        'controle': inline_serializer('PaquetComptableControle', {
            'conforme': s.BooleanField(), 'phrase': s.CharField()}),
    }, many=True),
    'statut': inline_serializer('PaquetComptableStatut', {
        'conforme': s.BooleanField(), 'phrase': s.CharField()}),
    'rapprochements': inline_serializer('PaquetComptableRapprochement', {
        'cle': s.CharField(), 'titre': s.CharField(),
        'conforme': s.BooleanField(), 'ecart': montant(),
        'libelle_a': s.CharField(), 'montant_a': montant(),
        'libelle_b': s.CharField(), 'montant_b': montant(),
        'phrase': s.CharField(),
    }, many=True),
    'factures_sans_pdf': inline_serializer('PaquetComptableSansPdf', {
        'reference': s.CharField(), 'client': s.CharField(),
        'a_faire': s.CharField()}, many=True),
})


def _demande(request):
    """(début, fin, aujourd'hui) après le refus des portées restreintes."""
    exiger_societe_entiere(request.user)
    aujourdhui = aujourd_hui_local()
    return (*lire_mois(request, aujourdhui), aujourdhui)


@extend_schema(parameters=[PARAM_MOIS], responses={
    200: APERCU, **ERREURS})
@api_view(['GET'])
@permission_classes(DROITS)
def paquet_comptable(request):
    """Aperçu du paquet du mois : pièces, totaux, contrôles, PDF manquants."""
    debut, fin, aujourdhui = _demande(request)
    return Response(construire(request.user, debut, fin, aujourdhui)[0])


@extend_schema(parameters=[PARAM_MOIS], responses={
    (200, 'application/zip'): OpenApiTypes.BINARY, **ERREURS})
@api_view(['GET'])
@permission_classes(DROITS)
def paquet_comptable_fichier(request):
    """Le ZIP du mois, construit sur disque (jamais tout en mémoire)."""
    debut, fin, aujourdhui = _demande(request)
    tampon = tempfile.TemporaryFile()
    with zipfile.ZipFile(tampon, 'w', zipfile.ZIP_DEFLATED) as archive:
        corps, pieces = construire(
            request.user, debut, fin, aujourdhui, archive)
        if not corps['vide']:
            for piece in pieces:
                if piece.octets is not None:
                    archive.writestr(piece.fichier, piece.octets)
            archive.writestr('LISEZ-MOI.txt',
                             lisez_moi(request.user.company.nom, corps))
    # Refus APRÈS la fermeture de l'archive : elle écrit encore son index.
    if corps['vide']:
        tampon.close()
        raise MoisVide()
    tampon.seek(0)
    return FileResponse(tampon, as_attachment=True, filename=corps['fichier'],
                        content_type='application/zip')
