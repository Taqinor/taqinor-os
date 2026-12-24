"""ACAL400 — le brouillon de l'atelier, AUSSI côté serveur, par utilisateur.

Le brouillon local (``frontend/src/features/calepinage/brouillon.js``) ne vit
que dans UN navigateur ; ce service le range sur le pivot, dans
``Calepinage.brouillons_atelier`` (``{"<id utilisateur>": {layout, horodatage,
base_empreinte, etape}}``), pour qu'un autre poste le propose à la reprise.

* PRIVÉ à l'auteur : la clé est ``user.pk``, jamais lue dans un corps ;
* JAMAIS CACHÉ quand le document a changé (R105-2) : la lecture le rend avec SA
  ``base_empreinte`` ; l'écran la compare à l'empreinte « document » servie et
  dit « le dossier a été modifié depuis » (avant, il était rendu ``None`` : le
  travail disparaissait sans un mot) — rien n'est écrit par
  ``enregistrer_layout`` (fichier mono-écrivain) ;
* SANS EFFET sur le document : écriture par ``update()`` (ni ``save()`` ni
  signaux) — aucune version, ``layout_hash``, empreinte, ``updated_at`` et
  journal inchangés (D-ACAL-4/21).

Contrat : ``contract_samples/calepinage_brouillon.json``.
"""
from __future__ import annotations

from django.db import transaction

from .bornes_saisie import saisie_hors_bornes
from .parametres import _chemin_caractere_interdit

__all__ = ['BrouillonRefuse', 'lire_brouillon', 'enregistrer_brouillon',
           'effacer_brouillon']


class BrouillonRefuse(Exception):
    """Refus nommant son ``champ`` ; ``conflit`` = 409 (sinon 400)."""

    def __init__(self, message, champ, conflit=False):
        super().__init__(message)
        self.champ = champ
        self.conflit = conflit


def _cle(user):
    return str(getattr(user, 'pk', '') or '')


def lire_brouillon(calepinage, user):
    """Le brouillon de ``user``, ou ``None`` s'il n'en a pas (R105-2 : rendu même
    si le document a changé depuis — sa ``base_empreinte`` le dit)."""
    entree = (calepinage.brouillons_atelier or {}).get(_cle(user))
    if not isinstance(entree, dict):
        return None
    lu = {cle: entree.get(cle)
          for cle in ('layout', 'horodatage', 'base_empreinte')}
    lu['etape'] = entree.get('etape') or ''  # R105-5 (absente d'un ancien brouillon)
    return lu


def _valider(corps):
    if not isinstance(corps, dict):
        raise BrouillonRefuse('Un objet est attendu en corps.', 'detail')
    layout = corps.get('layout')
    if not isinstance(layout, dict):
        raise BrouillonRefuse(
            'Le brouillon doit porter le document de conception (objet).',
            'layout')
    for champ, maxi in (('horodatage', 40), ('base_empreinte', 64)):
        valeur = corps.get(champ)
        if not isinstance(valeur, str) or len(valeur) > maxi:
            raise BrouillonRefuse(
                f'« {champ} » : un texte d\'au plus {maxi} caractères est '
                'attendu.', champ)
    for champ in ('layout', 'horodatage', 'base_empreinte', 'etape'):
        # Même refus que ``layout.enregistrer_layout`` : NUL / demi-substitut.
        chemin = _chemin_caractere_interdit(corps.get(champ), champ)
        if chemin:
            raise BrouillonRefuse(
                '« %s » contient un caractere interdit (caractere nul ou '
                'illisible) : corrigez la saisie.' % chemin, champ,
                conflit=True)
    # R105-5 — l'étape de l'atelier où le brouillon a été écrit : FACULTATIVE (le
    # bandeau de reprise la dit) ; un ancien client ne l'envoie pas ⇒ ``''``.
    etape = corps.get('etape', '')
    if not isinstance(etape, str) or len(etape) > 40:
        raise BrouillonRefuse(
            '« etape » : un texte d\'au plus 40 caractères est attendu.',
            'etape')
    return {'layout': layout, 'horodatage': corps['horodatage'],
            'base_empreinte': corps['base_empreinte'], 'etape': etape}


def _ecrire(calepinage, user, entree):
    from ..models import Calepinage

    with transaction.atomic():
        brouillons = dict(Calepinage.objects.select_for_update().filter(
            pk=calepinage.pk).values_list('brouillons_atelier',
                                          flat=True).first() or {})
        if entree is None:
            brouillons.pop(_cle(user), None)
        else:
            brouillons[_cle(user)] = entree
        # update() : ni save() ni signaux — updated_at et journal intacts.
        Calepinage.objects.filter(pk=calepinage.pk).update(
            brouillons_atelier=brouillons)
    calepinage.brouillons_atelier = brouillons


def enregistrer_brouillon(calepinage, user, corps):
    """Range le brouillon de ``user`` et le rend (forme du contrat)."""
    entree = _valider(corps)
    # Lot 50 (rejeu 18) — mêmes bornes que ``POST layout/`` (pente + schéma v2), au chemin ``layout.<…>``.
    hors_bornes = saisie_hors_bornes(entree['layout'], calepinage.roof_layout)
    if hors_bornes:
        raise BrouillonRefuse(hors_bornes[1], 'layout.' + hors_bornes[0])
    _ecrire(calepinage, user, entree)
    return dict(entree)


def effacer_brouillon(calepinage, user):
    """Efface le brouillon de ``user`` (idempotent)."""
    _ecrire(calepinage, user, None)
