"""Textes libres d'une visite écrits ou lus hors sérialiseur
(``core.texte_libre``) : retour terrain hors ligne, qualification, mesures,
couche d'annotation d'une photo.

Un texte RÉSERVÉ (il porte un montant, le compte n'a pas le droit) garde ses
montants : la saisie du compte s'y AJOUTE (``core.texte_libre.completer``) ; ce
qu'il n'a pas pu effacer est dit dans ``champs_ignores``. Auteur : seul le commentaire d'une photo en porte la trace
(écrit une fois, avec la pièce jointe) ; ailleurs il est inconnu, donc masqué."""
import copy

# La détection de la LECTURE (``core.texte_libre.sans_montant``), jamais celle
# des documents : un texte masqué à l'écran que la garde ne reconnaîtrait pas
# reviendrait écraser l'original.
from core.montants_ecrits import (
    portees_pour_lecteur_sans_droit as portees, sans_montant_pour_lecteur_sans_droit as texte_masque,
)
from core.texte_libre import (
    MENTION, MOTIF_RESERVE, completer, declarer_auteur, ecrire, lecteur, lecture, masque, noter_ignore, reserve,
)

from . import visite_checklist as checklist
from .qualification import CHAMPS_LIBRES


def _auteur_media(media, champ):
    """Le commentaire naît avec la photo et ne se réécrit jamais."""
    return media.attachment.uploaded_by_id if champ == 'commentaire' else None


def declarer():
    declarer_auteur('visites.visitemedia', _auteur_media)


def sera_ignore(visite, champ, nouveau, user):
    """Le sérialiseur ignorera-t-il ``nouveau`` ? (lecture seule, rien noté)"""
    if reserve(visite, champ, user):
        ancien = getattr(visite, champ)
        return completer(ancien, nouveau if isinstance(nouveau, str) else '')[0] == ancien
    return ((masque(user) and isinstance(nouveau, str) and MENTION in nouveau))


def retour_a_ecrire(visite, texte, user):
    """Hors ligne : le retour terrain à poser, ou ``None`` quand rien ne
    s'écrit (l'original reste, la perte est notée)."""
    if reserve(visite, 'retour_terrain', user):
        texte, perdue = completer(visite.retour_terrain, texte)
        if perdue:
            noter_ignore('retour_terrain', visite, user=lecteur(user))
        return None if perdue else texte
    return texte if ecrire(visite, 'retour_terrain', texte, user) else None


def lu_hors_ligne(valeur, user):
    """Une valeur rendue par la synchro, telle que ``user`` la lit."""
    return lecture(copy.deepcopy(valeur), user)


# ── Une valeur JSON (mesure, forme) face à celle en base ────────────────────

def _textes(valeur):
    if isinstance(valeur, str):
        yield valeur
    elif isinstance(valeur, dict):
        for v in valeur.values():
            yield from _textes(v)
    elif isinstance(valeur, (list, tuple)):
        for v in valeur:
            yield from _textes(v)


def valeur_reservee(valeur, user):
    """Une valeur en base porte-t-elle un texte réservé pour ``user`` ?"""
    return masque(user) and any(portees(t) for t in _textes(valeur))


def _porte_mention(valeur):
    return any(MENTION in t for t in _textes(valeur))


def _masquee(valeur):
    if isinstance(valeur, str):
        return texte_masque(valeur, MENTION)
    if isinstance(valeur, dict):
        return {cle: _masquee(v) for cle, v in valeur.items()}
    return [_masquee(v) for v in valeur] if isinstance(valeur, list) else valeur


def _renvoyee(ancienne, nouvelle):
    """``nouvelle`` porte-t-elle, masqués, les textes à montant d'``ancienne`` ?"""
    if isinstance(ancienne, dict) and isinstance(nouvelle, dict):
        chiffres = [c for c, v in ancienne.items() if any(portees(t) for t in _textes(v))]
        return bool(chiffres) and all(
            nouvelle.get(c) in (_masquee(ancienne[c]), ancienne[c]) for c in chiffres)
    return nouvelle == _masquee(ancienne)


def _fusion_liste(ancienne, nouvelle, user):
    """Une ligne se retrouve par son ``id``, sinon par son texte masqué. Une
    ligne réservée introuvable dans la saisie : la liste en base reste."""
    par_id = {v['id']: v for v in ancienne if isinstance(v, dict) and v.get('id')}
    restantes, sortie, gardee = list(ancienne), [], False
    for ligne in nouvelle:
        ident = ligne.get('id') if isinstance(ligne, dict) else None
        vieille = par_id.get(ident) if isinstance(ident, str) else None
        if vieille is None:
            vieille = next((v for v in restantes if _renvoyee(v, ligne)), None)
        if vieille is None:
            if _porte_mention(ligne):
                return ancienne, True
            sortie.append(ligne)
            continue
        if vieille in restantes:
            restantes.remove(vieille)
        valeur, garde = fusionner(vieille, ligne, user)
        sortie.append(valeur)
        gardee = gardee or garde
    if any(valeur_reservee(v, user) for v in restantes):
        return ancienne, True
    return sortie, gardee


def fusionner(ancienne, nouvelle, user):
    """``(valeur à écrire, une saisie a-t-elle été ignorée ?)``."""
    if nouvelle == ancienne:
        return nouvelle, False
    if isinstance(ancienne, dict) and isinstance(nouvelle, dict):
        sortie, gardee = dict(nouvelle), False
        for cle in {**nouvelle, **ancienne}:
            if cle in nouvelle:
                sortie[cle], garde = fusionner(ancienne.get(cle), nouvelle[cle], user)
            else:
                garde = valeur_reservee(ancienne[cle], user)
                if garde:
                    sortie[cle] = ancienne[cle]
            gardee = gardee or garde
        return sortie, gardee
    if isinstance(ancienne, list) and isinstance(nouvelle, list):
        return _fusion_liste(ancienne, nouvelle, user)
    if (isinstance(ancienne, str) and isinstance(nouvelle, str)
            and valeur_reservee(ancienne, user)):
        return completer(ancienne, nouvelle)
    if valeur_reservee(ancienne, user) or _porte_mention(nouvelle):
        return ancienne, True
    return nouvelle, False


def _ignorer(champ, objet, user, ignores):
    noter_ignore(champ, objet, user=lecteur(user))
    if ignores is not None:
        ignores.append({'champ': champ, 'motif': MOTIF_RESERVE})


# ── Les trois saisies, AVANT leur validation ────────────────────────────────

def proteger_mesures(visite, categorie, valeurs, user=None, ignores=None):
    """Les mesures à écrire : un texte réservé n'y figure plus."""
    if not isinstance(valeurs, dict) or not isinstance(categorie, str):
        return valeurs
    stockees = visite.mesures if isinstance(visite.mesures, dict) else {}
    bloc = stockees.get(categorie) or {}
    sortie = {}
    for code, nouvelle in valeurs.items():
        ancienne = bloc.get(code)
        # « Non relevé » : vocabulaire fermé, aucun texte libre.
        valeur, garde = ((nouvelle, False) if code == checklist.CLE_NON_RELEVES
                         else fusionner(ancienne, nouvelle, user))
        if garde:
            _ignorer(f'mesures.{categorie}.{code}', visite, user, ignores)
            if valeur == ancienne:
                continue
        sortie[code] = valeur
    return sortie


def proteger_qualification(visite, valeurs, user=None, ignores=None):
    """La qualification à valider : elle est POSÉE entière, donc un texte
    réservé absent, vidé ou renvoyé masqué y reprend sa valeur en base, et une
    saisie nouvelle s'y ajoute."""
    if not isinstance(valeurs, dict):
        return valeurs
    stockee = visite.qualification if isinstance(visite.qualification, dict) else {}
    sortie = dict(valeurs)
    for champ in CHAMPS_LIBRES:
        ancien = stockee.get(champ) or ''
        saisi = valeurs.get(champ) or ''
        valeur, garde = fusionner(ancien, saisi, user)
        if valeur != saisi:
            sortie[champ] = valeur
        if garde:
            _ignorer(f'qualification.{champ}', visite, user, ignores)
    return sortie


def proteger_annotation(media, formes, user=None):
    """Les formes à valider : un texte réservé renvoyé masqué (même déplacé)
    reprend son original ; réécrit ou retiré, sa forme en base est remise."""
    if not isinstance(formes, list):
        return formes
    couche = media.annotation if isinstance(media.annotation, dict) else {}
    restantes = [f for f in couche.get('formes') or []
                 if isinstance(f, dict) and any(portees(t) for t in _textes(f))]
    sortie, gardee = [], False
    for forme in formes:
        texte = forme.get('texte') if isinstance(forme, dict) else None
        if not isinstance(texte, str):
            sortie.append(forme)
            continue
        vieille = next((f for f in restantes
                        if texte in (f['texte'], _masquee(f['texte']))), None)
        if vieille is not None:
            restantes.remove(vieille)
            gardee = gardee or texte != vieille['texte']
            forme = dict(forme, texte=vieille['texte'])
        elif MENTION in texte:
            gardee = True
            continue
        sortie.append(forme)
    if restantes and masque(user):
        sortie, gardee = sortie + restantes, True
    if gardee:
        _ignorer('annotation', media, user, None)
    return sortie
