"""Résoudre OU clôturer un ticket exige une cause ET un remède, par toutes les portes.

L'écran « Résoudre » le demandait, le serveur non : le menu « Statut » de la
liste ou un simple appel résolvait sans rien dire. La règle vit ici, lue par LE
service des transitions. Sortie honnête : un motif écrit, gardé au fil du ticket.

Les automatismes qui RÉSOLVENT (intervention terminée, réserve levée) ne passent pas
par elle : personne n'est là pour répondre. La clôture, elle, n'a aucune exception
(Reda, 02/01/2027 : « Yes, require them »), balayage automatique compris.
"""
from rest_framework import serializers
from rest_framework.exceptions import NotFound

from core.champs_stricts import ChaineStricte

from .models import CauseDefaillance, RemedeDefaillance, Ticket, TicketActivity
from .query_params import ID_MAX

CODE = 'cause_remede_manquants'
#: champ du ticket → (référentiel, clé du motif, ce qui manque, début de la note)
_CHAMPS = {
    'cause': (CauseDefaillance, 'motif_cause', 'la cause', 'Cause non trouvée'),
    'remede': (RemedeDefaillance, 'motif_remede', 'le remède', 'Sans remède'),
}


class SavResoudreRequete(serializers.Serializer):
    """Corps de ``resoudre``, ``regler-a-distance`` et ``cloturer`` : tout est facultatif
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


def lire(ticket, donnees, forme=SavResoudreRequete):
    """Le corps validé ; une cause ou un remède d'une autre société : 404."""
    entree = forme(data=donnees)
    entree.is_valid(raise_exception=True)
    corps = dict(entree.validated_data)
    for champ, (modele, _motif, _nom, _note) in _CHAMPS.items():
        if corps.get(champ) is not None:
            corps[champ] = modele.objects.filter(
                pk=corps[champ], company=ticket.company).first()
            if corps[champ] is None:
                raise NotFound('Cause ou remède introuvable.')
    return corps


def _motif_deja_ecrit(ticket, note):
    """Le motif donné en résolvant n'est qu'au fil du ticket : il vaut encore à la
    clôture, sauf s'il date d'avant la dernière résolution (ticket rouvert depuis)."""
    fil = TicketActivity.objects.filter(ticket=ticket)
    resolu = (fil.filter(field='statut', new_value=Ticket.Statut.RESOLU.label)
              .order_by('-pk').values_list('pk', flat=True).first())
    textes = fil.filter(kind=TicketActivity.Kind.NOTE, pk__gt=resolu or 0,
                        body__contains=f'{note} : ').values_list('body', flat=True)
    return any(ligne.startswith(f'{note} : ') and ligne[len(note) + 3:].strip()
               for texte in textes for ligne in texte.splitlines())


def refus(ticket, corps=None, cible=Ticket.Statut.RESOLU):
    """Le détail du refus, ou ``None`` : chaque champ a sa valeur (envoyée ou
    déjà sur le ticket) ou son motif."""
    corps = corps or {}
    cloture = cible == Ticket.Statut.CLOTURE
    manque = [nom for champ, (_m, motif, nom, note) in _CHAMPS.items()
              if not (corps.get(champ) or (corps.get(motif) or '').strip()
                      or getattr(ticket, f'{champ}_id')
                      or (cloture and _motif_deja_ecrit(ticket, note)))]
    if not manque:
        return None
    verbe = 'clôturer' if cloture else 'résoudre'
    return {
        'statut': (f'Impossible de {verbe} : il manque {" et ".join(manque)}. '
                   f'Ouvrez le ticket et choisissez « {verbe.capitalize()} ».'),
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
    champs = list(_CHAMPS)
    if avant.statut == Ticket.Statut.RESOLU and corps.get('canal_resolution'):
        ticket.canal_resolution = corps['canal_resolution']  # à la clôture, avec le reste
        champs.append('canal_resolution')
    return champs, notes
