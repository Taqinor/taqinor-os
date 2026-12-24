"""P45-01 (rejeu des droits, tour 5) — « aucun montant visible sans le droit ».

Le texte LIBRE d'une réserve (description, résolution, motif de retrait) et sa
trace (fil du chantier, historique du chantier et de l'intervention) passent
par UNE fonction, ``sans_montant`` : pour un compte qui ne voit pas les
montants de vente (``prochaine_action.voit_montants_vente``, la règle du lot),
toute ligne qui porte un montant écrit est remplacée EN ENTIER par la mention
neutre — jamais le seul mot « DH », qui laisserait le chiffre.

La DÉTECTION n'est pas recopiée ici : c'est celle des actes
(``apps.documents.contrats.services.texte_sans_montant``, motif
``MONTANT_ECRIT``). Le texte enregistré n'est jamais modifié : le Directeur
et le Responsable le lisent entier."""
MENTION = '[montant réservé au bureau]'

#: Les clés de texte libre masquées dans une réponse sérialisée.
CLES = ('description', 'resolution', 'body', 'old_value', 'new_value')


def lecteur(user=None):
    """Le compte qui lit : celui qu'on passe, à défaut celui de la requête
    en cours (posée par le journal d'activité) ; ``None`` hors requête."""
    if user is not None:
        return user
    from core import audit_registry
    return getattr(audit_registry.current_request(), 'user', None)


def masque(user=None):
    """Faut-il masquer pour ce lecteur ? Oui pour un compte CONNECTÉ qui ne
    voit pas les montants de vente. Hors requête (tâche, commande) et pour une
    lecture publique sans compte (le client, par son lien), rien n'est touché :
    ces voies ont leurs propres règles."""
    from .prochaine_action import voit_montants_vente
    user = lecteur(user)
    return bool(user is not None and getattr(user, 'is_authenticated', False)
                and not voit_montants_vente(user))


def sans_montant(texte, user=None):
    """``texte`` tel que ``user`` (défaut : le lecteur de la requête) le lit."""
    if not texte or not isinstance(texte, str) or not masque(user):
        return texte
    from apps.documents.contrats.services import texte_sans_montant
    return texte_sans_montant(texte, mention=MENTION)


class SansMontantMixin:
    """Sérialiseur DRF — masque ``CLES`` (et le motif du ``retrait``) pour le
    lecteur de la requête (celle du contexte, à défaut la requête en cours)."""

    def to_representation(self, instance):
        donnees = super().to_representation(instance)
        user = getattr(self.context.get('request'), 'user', None)
        if not masque(user):
            return donnees
        for cle in CLES:
            if donnees.get(cle):
                donnees[cle] = sans_montant(donnees[cle], user)
        retrait = donnees.get('retrait')
        if isinstance(retrait, dict) and retrait.get('motif'):
            donnees['retrait'] = dict(
                retrait, motif=sans_montant(retrait['motif'], user))
        return donnees
