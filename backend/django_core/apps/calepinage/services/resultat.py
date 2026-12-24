# -*- coding: utf-8 -*-
"""ACAL57 — L'ÉCRIVAIN UNIQUE de ``Calepinage.resultat``.

LE CONSTAT (C-ACAL-055)
-----------------------
Six écrivains (fin de simulation, entrée électrique, verdict rejoué après
dessin, journal d'écart de longueur, édition du schéma unifilaire, saisie de
raccordement) faisaient chacun ``dict(calepinage.resultat)`` → une clé →
``save()``. Chacun reportait donc l'INSTANTANÉ lu au début de sa requête : une
simulation de 30 s lancée avant que l'utilisateur ne saisisse ``dc_m`` effaçait
la saisie en se terminant, et deux onglets s'écrasaient l'un l'autre.

LA RÈGLE
--------
UNE fonction, :func:`modifier_resultat` : sous ``transaction.atomic`` + verrou
de LIGNE (``select_for_update``, patron ``services/variantes.py`` /
``services/asbuilt.py``), elle RELIT ``resultat`` en base AU MOMENT D'ÉCRIRE,
laisse l'appelant modifier ce dictionnaire FRAIS, puis l'enregistre. Une
écriture ne reporte donc jamais une copie périmée ; un ``modifier`` qui lève
n'écrit RIEN (la transaction est annulée).

Seule la colonne ``resultat`` (et ``updated_at``) est écrite — AUCUN statut
(règle #4). Le remplacement VOULU de ``resultat`` à la restauration d'une
version (``services/layout.py``) n'est pas un écrivain de clé : il reste à part.
"""
from __future__ import annotations

import hashlib
import json

__all__ = ['CLES_SAISIES', 'CLES_SORTIES', 'CLE_SAISIE_LE', 'appliquer_en_memoire',
           'ecrire_cle_sans_date', 'ecrire_resultat_variante', 'empreinte_entree',
           'modifier_resultat', 'modifier_saisie_electrique',
           'poser_resultat_variante']

#: Les clés de ``resultat`` qui portent une SAISIE (ou un geste) de
#: l'utilisateur — par opposition aux sorties du moteur, recalculables.
#: Consommée ensuite par la restauration de version et l'export projet.
CLES_SAISIES = (
    'entree_electrique',     # CAL125 — matériel, longueurs, températures…
    'sld_edition',           # CALX234 — édition du schéma unifilaire
    'raccordement_saisie',   # CALX205 — saisie du point de raccordement
    'journal_derogations',   # CALX215 — dérogations d'alerte (gestes)
)

#: Les clés écrites par les MOTEURS (jamais saisies) par ces écrivains.
#: ACAL325 — ``verdict_electrique`` n'en est plus : le verdict est servi à
#: la demande, jamais déposé (lot 2 critique #21).
CLES_SORTIES = (
    'journal_longueur_chaine',   # CAL170 — fil des écarts de longueur
    'simulation',                # CALX5 — en-tête de la simulation
)


#: ACAL2177 — instant SERVEUR de la dernière saisie électrique (ISO 8601), servi
#: par le détail. HORS de ``CLES_SAISIES`` : ce n'est pas une saisie, il ne doit
#: pas changer l'empreinte d'un livrable.
CLE_SAISIE_LE = 'saisie_electrique_le'


def _est_un_modele(calepinage):
    from django.db import models

    return isinstance(calepinage, models.Model)


def appliquer_en_memoire(calepinage, modifier):
    """``modifier`` appliqué à une COPIE de ``calepinage.resultat``, SANS base.

    La copie remplace ``calepinage.resultat`` EN MÉMOIRE (rien n'est lu en
    base, rien n'est enregistré) ; la valeur de ``modifier`` est rendue telle
    quelle. C'est le chemin « sans ``pk`` » de :func:`modifier_resultat`, et le
    repli d'un journal qui ne doit jamais casser un geste quand l'écriture sous
    verrou échoue (``electrique._journaliser_ecart_longueur``) : l'affectation
    de ``resultat`` reste ainsi dans le SEUL module écrivain (ACAL321).
    """
    resultat = getattr(calepinage, 'resultat', None)
    resultat = dict(resultat) if isinstance(resultat, dict) else {}
    valeur = modifier(resultat)
    calepinage.resultat = resultat
    return valeur


def modifier_resultat(calepinage, modifier):
    """Applique ``modifier`` au ``resultat`` FRAIS de ``calepinage``.

    Args:
        calepinage: l'instance (éventuellement lue il y a longtemps — son
            ``resultat`` en mémoire n'est JAMAIS la base de l'écriture).
        modifier: ``modifier(resultat) -> valeur``. ``resultat`` est un
            ``dict`` relu en base sous verrou ; ``modifier`` le modifie EN
            PLACE. Sa valeur de retour est rendue telle quelle.

    Après l'écriture, ``calepinage.resultat`` porte le document ÉCRIT (l'état
    de la base), pour que l'appelant relise ce qui est vraiment enregistré.

    Sans ``pk`` (calcul hors base), ``modifier`` s'applique à la copie en
    mémoire et rien n'est enregistré. Un double de test qui n'est pas un
    modèle Django garde le chemin historique ``save(update_fields=…)``.
    """
    pk = getattr(calepinage, 'pk', None)
    if not pk or not _est_un_modele(calepinage):
        valeur = appliquer_en_memoire(calepinage, modifier)
        if pk:
            calepinage.save(update_fields=['resultat', 'updated_at'])
        return valeur

    from django.db import transaction

    modele = type(calepinage)
    with transaction.atomic():
        frais = (modele._base_manager.select_for_update()
                 .get(pk=pk))
        resultat = frais.resultat
        resultat = dict(resultat) if isinstance(resultat, dict) else {}
        valeur = modifier(resultat)
        frais.resultat = resultat
        frais.save(update_fields=['resultat', 'updated_at'])
    calepinage.resultat = resultat
    if hasattr(calepinage, 'updated_at'):
        calepinage.updated_at = frais.updated_at
    return valeur


def empreinte_entree(entree):
    """R105-7 — le jeton de version des saisies électriques : l'empreinte de l'entrée STOCKÉE, et d'elle seule
    (une simulation ou une retouche du schéma ne périme pas l'écran des saisies)."""
    texte = json.dumps(entree or {}, sort_keys=True, ensure_ascii=False, default=str)
    return hashlib.sha256(texte.encode('utf-8')).hexdigest()


def exiger_empreinte(stockee, empreinte):
    """R105-7 — ``empreinte`` (le jeton lu avec l'écran) contre ce qui est STOCKÉ ; à appeler sous le verrou de ligne.
    Périmée ⇒ ``SaisiesModifiees`` ; ``None`` (client d'avant le jeton, appel interne) : aucune comparaison."""
    if empreinte is None:
        return
    courante = empreinte_entree(stockee)
    if empreinte != courante:
        from .layout import SaisiesModifiees

        raise SaisiesModifiees(courante)


def modifier_saisie_electrique(calepinage, modifier, *, empreinte=None):
    """:func:`modifier_resultat` pour une SAISIE électrique : la même
    écriture, datée par le SERVEUR sous ``CLE_SAISIE_LE`` (ACAL2177).

    R105-7 — ``empreinte`` (le jeton lu avec les saisies) est comparée à l'entrée RELUE sous le verrou de ligne :
    périmée ⇒ ``SaisiesModifiees``, rien n'est écrit. ``None`` (client d'avant le jeton, appels internes) : aucune
    comparaison, l'écriture reste acceptée."""
    from django.utils import timezone

    def _dater(resultat):
        exiger_empreinte(resultat.get('entree_electrique'), empreinte)
        valeur = modifier(resultat)
        resultat[CLE_SAISIE_LE] = timezone.now().isoformat()
        return valeur

    return modifier_resultat(calepinage, _dater)


def poser_resultat_variante(variante, valeur):
    """ENF15 (ACAL321) — pose ``valeur`` sur ``variante.resultat`` EN MÉMOIRE.

    ``CalepinageVariante.resultat`` est un sac distinct de ``Calepinage.resultat``
    mais suit la même règle : l'affectation reste dans le SEUL module écrivain.
    L'appelant enregistre (``save(update_fields=…)``) avec le reste de ses
    champs, comme avant."""
    variante.resultat = valeur


def ecrire_resultat_variante(variante, blocs):
    """ACAL112 — fusionne ``blocs`` dans ``variante.resultat`` relu SOUS
    VERROU de ligne ; seule la colonne ``resultat`` est écrite (déplacé ici
    depuis ``simulation`` : ENF15, écrivain unique)."""
    from django.db import transaction

    from ..models import CalepinageVariante

    with transaction.atomic():
        fraiche = (CalepinageVariante.objects.select_for_update()
                   .get(pk=variante.pk))
        resultat = (dict(fraiche.resultat)
                    if isinstance(fraiche.resultat, dict) else {})
        resultat.update(blocs)
        fraiche.resultat = resultat
        fraiche.save(update_fields=['resultat', 'updated_at'])
    variante.resultat = resultat


def ecrire_cle_sans_date(porteur, cle, calculer):
    """ACAL2070 (reprise 2) — réécrit UNE clé de ``porteur.resultat`` SANS
    avancer ``updated_at`` (calepinage OU variante).

    Pour une tenue de compte qui n'est pas un geste : renommer la pose simulée
    sur « déjà calculé » ne doit bouger ni la date de modification servie
    (``modifie_le``), ni le tri, ni le filtre de la liste. Même verrou que
    :func:`modifier_resultat` (``resultat`` RELU sous ``select_for_update``),
    puis ``update(resultat=…)`` ciblé : ni ``updated_at``, ni ``save()`` (les
    gardes de ``save`` et les ``post_save`` ne portent pas sur ``resultat`` :
    le webhook de variante n'écoute que ``retenue``), comme
    ``lecture_liste.ranger_verdict`` et ``services.brouillon``.

    ``calculer(valeur_fraiche)`` rend la nouvelle valeur, ou ``None`` pour ne
    rien écrire. Rend ``True`` quand la clé est écrite. Hors base (sans ``pk``
    ou double non-modèle) : la copie en mémoire seule."""
    def _poser(resultat):
        valeur = calculer(resultat.get(cle))
        if valeur is None:
            return False
        resultat[cle] = valeur
        return True

    pk = getattr(porteur, 'pk', None)
    if not pk or not _est_un_modele(porteur):
        return appliquer_en_memoire(porteur, _poser)

    from django.db import transaction

    modele = type(porteur)
    with transaction.atomic():
        frais = (modele._base_manager.select_for_update().only('pk', 'resultat')
                 .get(pk=pk))
        resultat = (dict(frais.resultat)
                    if isinstance(frais.resultat, dict) else {})
        if not _poser(resultat):
            return False
        modele._base_manager.filter(pk=pk).update(resultat=resultat)
    porteur.resultat = resultat
    return True
