"""XS-F19 / D6 — points de la fiche d'entretien (champ de feuille ``point``).

La valeur d'un point : ``{etat: bon|anomalie|sans_objet, mesure?, photo?,
note?}`` ; ``photo`` est l'id d'une pièce jointe image du ticket. Terminer la
feuille exige un état par point et, sur une anomalie, une photo ou une mesure.
Aucun point n'est prérempli : la société écrit les siens.
"""
import math

from django.contrib.contenttypes.models import ContentType
from rest_framework import serializers
from rest_framework.exceptions import ParseError

from apps.records.models import Attachment
from core.parseurs import sans_nul
from core.texte_libre import sans_montant

from . import textes_reserves
from .champs_corps import sans_substituts

TYPE_POINT = 'point'
ETATS = {'bon': 'Bon', 'anomalie': 'Anomalie', 'sans_objet': 'Sans objet'}
_CLES = ('etat', 'mesure', 'photo', 'note')
_TEXTE_MAX = 1000
_ID_MAX = 2 ** 31 - 1


def _champs(feuille):
    """``[(clé, libellé, définition)]`` des champs utilisables du modèle."""
    return [(c['cle'], str(c.get('libelle') or c['cle']), c)
            for c in (feuille.modele.champs or [])
            if isinstance(c, dict) and isinstance(c.get('cle'), str) and c['cle']]


def _photos(feuille, ids):
    """Parmi ``ids``, les images jointes à CE ticket, dans SA société."""
    ids = [i for i in ids if type(i) is int and 0 < i <= _ID_MAX]
    if not ids:
        return set()
    ticket = feuille.ticket
    return set(Attachment.objects.filter(
        pk__in=ids, company_id=ticket.company_id, object_id=ticket.pk,
        content_type=ContentType.objects.get_for_model(ticket),
        mime__startswith='image/').values_list('pk', flat=True))


# ── Écriture ────────────────────────────────────────────────────────────────

def _scalaire(valeur):
    if isinstance(valeur, float):
        return math.isfinite(valeur)
    return valeur is None or isinstance(valeur, (str, int))


def _refus_point(valeur):
    """Pourquoi ``valeur`` n'est pas une valeur de point (``None`` : elle l'est)."""
    if not isinstance(valeur, dict) or set(valeur) - set(_CLES):
        return 'réponse illisible.'
    etat, mesure, photo, note = (valeur.get(c) for c in _CLES)
    if not isinstance(etat, str) or etat not in ETATS:
        return 'choisissez Bon, Anomalie ou Sans objet.'
    if isinstance(mesure, bool) or not _scalaire(mesure):
        return 'la mesure est un texte ou un nombre.'
    if photo is not None and (type(photo) is not int or not 0 < photo <= _ID_MAX):
        return 'photo inconnue.'
    if note is not None and not isinstance(note, str):
        return 'la note est un texte.'
    if any(isinstance(t, str) and len(t) > _TEXTE_MAX for t in (mesure, note)):
        return f'texte de {_TEXTE_MAX} caractères au plus.'
    return None


def _valider(feuille, valeurs):
    """``valeurs`` nettoyées, ou 400 qui nomme le champ par son libellé."""
    if not isinstance(valeurs, dict):
        raise ParseError('Valeurs illisibles : un objet est attendu.')
    valeurs = sans_nul(sans_substituts(valeurs))
    champs = {cle: (libelle, c) for cle, libelle, c in _champs(feuille)}
    avant = feuille.valeurs or {}
    for cle, valeur in valeurs.items():
        libelle, definition = champs.get(cle, (cle, {}))
        if definition.get('type') != TYPE_POINT:
            if not _scalaire(valeur):
                raise ParseError(f'{libelle} : valeur illisible.')
            continue
        refus = _refus_point(valeur)
        if refus:
            raise ParseError(f'{libelle} : {refus}')
        valeurs[cle] = {k: v for k, v in valeur.items() if v not in (None, '')}
        photo = valeur.get('photo')
        ancien = avant.get(cle)
        deja = ancien.get('photo') if isinstance(ancien, dict) else None
        if photo is not None and photo != deja and not _photos(feuille, [photo]):
            raise ParseError(
                f'{libelle} : la photo doit être une image jointe à ce ticket.')
    return valeurs


def ecrire(feuille, request):
    """PATCH d'une feuille : corps et valeurs validés, puis fusionnés."""
    if not isinstance(request.data, dict):
        raise ParseError('Corps illisible : un objet est attendu.')
    if request.data.get('valeurs') is not None:
        textes_reserves.ecrire_valeurs(
            feuille, _valider(feuille, request.data['valeurs']), request)


# ── Terminer la feuille ─────────────────────────────────────────────────────

def _bilan(feuille):
    """``[(libellé, motif)]`` de ce qui empêche de terminer la feuille ;
    ``motif`` : ``requis``, ``etat``, ``preuve`` ou ``photo`` (disparue)."""
    valeurs = feuille.valeurs if isinstance(feuille.valeurs, dict) else {}
    points = [(libelle, valeurs.get(cle)) for cle, libelle, c in _champs(feuille)
              if c.get('type') == TYPE_POINT]
    jointes = _photos(feuille, [v.get('photo') for _, v in points
                                if isinstance(v, dict)])
    bilan = []
    for cle, libelle, champ in _champs(feuille):
        valeur = valeurs.get(cle)
        if champ.get('type') != TYPE_POINT:
            if champ.get('requis') and valeur in (None, ''):
                bilan.append((libelle, 'requis'))
            continue
        etat = valeur.get('etat') if isinstance(valeur, dict) else None
        if etat not in tuple(ETATS):
            bilan.append((libelle, 'etat'))
        elif etat == 'anomalie':
            mesure, photo = valeur.get('mesure'), valeur.get('photo')
            if photo is not None and photo not in jointes:
                bilan.append((libelle, 'photo'))
            elif photo is None and not str('' if mesure is None else mesure).strip():
                bilan.append((libelle, 'preuve'))
    return bilan


def manquants(feuille):
    """Libellés de ce qui manque, dans l'ordre du modèle."""
    return [libelle for libelle, _ in _bilan(feuille)]


_PHRASES = {
    'etat': '{} : choisissez Bon, Anomalie ou Sans objet.',
    'preuve': '{} : ajoutez une photo ou une mesure.',
    'photo': "{} : la photo n'est plus jointe au ticket, ajoutez-en une autre.",
}


def refus_completion(feuille):
    """La phrase qui nomme tout ce qui manque, ou ``None``."""
    bilan = _bilan(feuille)
    phrases = [_PHRASES[m].format(libelle) for libelle, m in bilan if m in _PHRASES]
    requis = [libelle for libelle, m in bilan if m == 'requis']
    if requis:
        phrases.append('Champs requis manquants : ' + ', '.join(requis) + '.')
    return sans_montant(' '.join(phrases)) or None


# ── Lire : rapport PDF et comparaison ───────────────────────────────────────

def valeur_imprimee(champ, valeur, lire):
    """La valeur telle qu'imprimée : un point en clair, jamais un objet."""
    if champ.get('type') != TYPE_POINT and not isinstance(valeur, dict):
        return lire(valeur) if isinstance(valeur, str) else valeur
    if not isinstance(valeur, dict):
        return ''
    etat = valeur.get('etat')
    libelle = ETATS.get(etat, '') if isinstance(etat, str) else ''
    if etat != 'anomalie':
        return libelle
    details = [lire(str(valeur[k])) for k in ('mesure', 'note')
               if valeur.get(k) not in (None, '')]
    if valeur.get('photo'):
        details.append('photo jointe')
    return f'{libelle} : {", ".join(details)}' if details else libelle


def _comparable(valeur):
    """État et mesure seulement : la note et la photo d'une autre visite
    restent sur son ticket, que ``user`` n'ouvre peut-être pas."""
    if not isinstance(valeur, dict):
        return valeur
    return {k: v for k, v in valeur.items() if k in ('etat', 'mesure')}


def precedente(feuille, user=None):
    """Points et mesures de la dernière feuille complétée du même chantier et
    du même modèle (avant celle-ci), tels que ``user`` les lit ; ``None``
    sans chantier ou sans feuille."""
    chantier = feuille.ticket.installation_id
    if not chantier:
        return None
    feuilles = type(feuille).objects.filter(
        company_id=feuille.company_id, modele_id=feuille.modele_id,
        ticket__installation_id=chantier, complete=True,
        complete_le__isnull=False).exclude(pk=feuille.pk)
    if feuille.complete and feuille.complete_le:
        feuilles = feuilles.filter(complete_le__lt=feuille.complete_le)
    avant = feuilles.order_by('-complete_le', '-pk').first()
    if avant is None or not isinstance(avant.valeurs, dict):
        return None
    compares = {cle for cle, _, c in _champs(feuille)
                if c.get('type') in (TYPE_POINT, 'mesure')}
    return {
        'complete_le': serializers.DateTimeField().to_representation(avant.complete_le),
        'valeurs': textes_reserves.valeurs_lues(
            avant, {k: _comparable(v) for k, v in avant.valeurs.items() if k in compares}, user),
    }
