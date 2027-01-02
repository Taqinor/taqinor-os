"""Résoudre un ticket exige une cause ET un remède, par toutes les portes.

L'écran « Résoudre » le demandait, le serveur non : le menu « Statut » de la
liste ou un simple appel résolvait sans rien dire. La règle vit ici, lue par LE
service des transitions. Sortie honnête : un motif écrit, gardé au fil du ticket.

Les automatismes (intervention terminée, réserve levée) ne passent pas par elle :
personne n'est là pour répondre, et l'intervention porte son compte rendu.
"""
from rest_framework import serializers
from rest_framework.exceptions import NotFound

from core.champs_stricts import ChaineStricte

from .models import CauseDefaillance, RemedeDefaillance, Ticket
from .query_params import ID_MAX

CODE = 'cause_remede_manquants'
#: champ du ticket → (référentiel, clé du motif, ce qui manque, début de la note)
_CHAMPS = {
    'cause': (CauseDefaillance, 'motif_cause', 'la cause', 'Cause non trouvée'),
    'remede': (RemedeDefaillance, 'motif_remede', 'le remède', 'Sans remède'),
}


class SavResoudreRequete(serializers.Serializer):
    """Corps de ``resoudre`` et de ``regler-a-distance`` : tout est facultatif
    (cause et remède peuvent déjà être sur le ticket), le manque répond 409."""
    canal_resolution = serializers.ChoiceField(
        choices=Ticket.CanalResolution.choices, required=False,
        allow_null=True, allow_blank=True)
    cause = serializers.IntegerField(
        required=False, allow_null=True, min_value=1, max_value=ID_MAX)
    remede = serializers.IntegerField(
        required=False, allow_null=True, min_value=1, max_value=ID_MAX)
    motif_cause = ChaineStricte(required=False, allow_blank=True, max_length=200)
    motif_remede = ChaineStricte(required=False, allow_blank=True, max_length=200)


def lire(ticket, donnees):
    """Le corps validé ; une cause ou un remède d'une autre société : 404."""
    entree = SavResoudreRequete(data=donnees)
    entree.is_valid(raise_exception=True)
    corps = dict(entree.validated_data)
    for champ, (modele, _motif, _nom, _note) in _CHAMPS.items():
        if corps.get(champ) is not None:
            corps[champ] = modele.objects.filter(
                pk=corps[champ], company=ticket.company).first()
            if corps[champ] is None:
                raise NotFound('Cause ou remède introuvable.')
    return corps


def refus(ticket, corps=None):
    """Le détail du refus, ou ``None`` : chaque champ a sa valeur (envoyée ou
    déjà sur le ticket) ou son motif."""
    corps = corps or {}
    manque = [nom for champ, (_m, motif, nom, _note) in _CHAMPS.items()
              if not (corps.get(champ) or (corps.get(motif) or '').strip()
                      or getattr(ticket, f'{champ}_id'))]
    if not manque:
        return None
    return {
        'statut': (f'Impossible de résoudre : il manque {" et ".join(manque)}. '
                   'Ouvrez le ticket et choisissez « Résoudre ».'),
        'code': CODE}


def appliquer(ticket, avant, corps=None):
    """Pose cause et remède sur ``ticket`` (relu sous verrou dans ``avant``).
    Rend les champs à enregistrer et les notes à écrire au fil du ticket."""
    corps, notes = corps or {}, []
    for champ, (_m, motif, _nom, note) in _CHAMPS.items():
        texte = (corps.get(motif) or '').strip()
        valeur = corps.get(champ)
        if valeur is None and not texte:
            valeur = getattr(avant, champ)
        elif valeur is None:
            notes.append(f'{note} : {texte}')
        setattr(ticket, champ, valeur)
    return list(_CHAMPS), notes
