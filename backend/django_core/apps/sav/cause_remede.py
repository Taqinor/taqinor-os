"""Résoudre OU clôturer un ticket exige une cause ET un remède, par toutes les portes.

L'écran « Résoudre » le demandait, le serveur non : le menu « Statut » de la
liste ou un simple appel résolvait sans rien dire. La règle vit ici, lue par LE
service des transitions. Sortie honnête : un motif écrit, gardé au fil du ticket.

Les automatismes qui RÉSOLVENT (intervention terminée, réserve levée) ne passent pas
par elle : personne n'est là pour répondre. Ils reprennent ce que le compte rendu
écrit (``du_terrain``) ; ce qui manque est dit en liste et sur la fiche
(``a_renseigner``). La clôture, elle, n'a aucune exception
(Reda, 02/01/2027 : « Yes, require them »), balayage automatique compris.
"""
import re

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


#: Une ligne du compte rendu qui nomme la cause ou le remède, et rien d'autre : une
#: phrase libre n'est jamais interprétée.
_LIGNES = {
    'cause': re.compile(r'^\W*cause(?: de la panne)?\s*:\s*(.+)$', re.I),
    'remede': re.compile(r'^\W*rem[eè]de(?: appliqué)?\s*:\s*(.+)$', re.I),
}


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
    fil = list(TicketActivity.objects.filter(ticket=ticket).order_by('pk'))
    return _motif_dans(_depuis_resolution(fil), note)


def _depuis_resolution(fil):
    """Les lignes du fil écrites après le dernier passage à « Résolu »."""
    passages = [i for i, a in enumerate(fil) if a.field == 'statut'
                and a.new_value == Ticket.Statut.RESOLU.label]
    return fil[passages[-1] + 1:] if passages else fil


def _motif_dans(fil, note):
    return any(ligne.startswith(f'{note} : ') and ligne[len(note) + 3:].strip()
               for a in fil if a.kind == TicketActivity.Kind.NOTE
               for ligne in (a.body or '').splitlines())


def _manquants(ticket):
    return [c for c in _CHAMPS if not getattr(ticket, f'{c}_id')]


def a_renseigner(tickets):
    """``{id: ['cause', 'remede']}`` : ce qui manque aux tickets RÉSOLUS avant la
    clôture (un motif écrit compte). Une requête pour la page, aucune si rien ne manque."""
    vus = {t.pk: t for t in tickets if t.statut == Ticket.Statut.RESOLU
           and not t.annule and _manquants(t)}
    if not vus:
        return {}
    fils = {}
    for ligne in TicketActivity.objects.filter(ticket__in=list(vus)).order_by('pk').only(
            'ticket_id', 'kind', 'field', 'new_value', 'body'):
        fils.setdefault(ligne.ticket_id, []).append(ligne)
    manque = {pk: [c for c in _manquants(t)
                   if not _motif_dans(_depuis_resolution(fils.get(pk, [])), _CHAMPS[c][3])]
              for pk, t in vus.items()}
    return {pk: champs for pk, champs in manque.items() if champs}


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


def rapport_intervention(intervention):
    """Ce que le technicien a écrit : le compte rendu, puis la fiche à champs."""
    fiche = getattr(intervention, 'fiche_releve', None)
    lignes = [f'{v.champ.libelle} : {v.valeur}'
              for v in fiche.valeurs.select_related('champ')] if fiche else []
    return '\n'.join([intervention.compte_rendu or '', *lignes])


def _rapport_reserve(ticket):
    """Ce qui est écrit en levant la réserve dont le ticket est né."""
    reserve = ticket.reserves.filter(resolue_le__isnull=False).order_by('-resolue_le').first()
    return (reserve.resolution or '') if reserve else ''


def du_terrain(ticket, avant, rapport=None):
    """Résolution AUTOMATIQUE : reprend la cause et le remède nommés au compte rendu,
    sans jamais remplacer ceux du ticket. Un nom des listes de la société est posé ;
    un motif (« Cause non trouvée : … ») est gardé au fil ; tout autre texte est cité
    au fil et le champ reste à renseigner. Rend champs et notes, comme ``appliquer``."""
    texte = _rapport_reserve(avant) if rapport is None else rapport
    lignes = [ligne.strip() for ligne in texte.splitlines()]
    corps, notes = {}, []
    for champ in _manquants(avant):
        modele, motif, _nom, note = _CHAMPS[champ]
        ecrit = next((m[1].strip() for m in map(_LIGNES[champ].match, lignes) if m), '')
        sans = next((ligne[len(note) + 2:].strip(' :') for ligne in lignes
                     if ligne.lower().startswith(f'{note} :'.lower())), '')
        valeur = ecrit and modele.objects.filter(
            company=avant.company, archived=False, nom__iexact=ecrit).first()
        if valeur:
            corps[champ] = valeur
        elif sans:
            corps[motif] = sans
        elif ecrit:
            notes.append(f'{"Cause" if champ == "cause" else "Remède"} au compte rendu : '
                         f'{ecrit} (absent de vos listes, à choisir avant la clôture).')
    champs, motifs = appliquer(ticket, avant, corps)
    return champs, motifs + notes
