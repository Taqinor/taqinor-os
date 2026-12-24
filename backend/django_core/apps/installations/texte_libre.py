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

#: Les clés de texte LIBRE masquées dans une réponse sérialisée (réserve,
#: trace, chantier, intervention, note dictée, consommation, photo, retour
#: d'outil, re-vérification, ticket SAV né d'une réserve).
CLES = ('description', 'resolution', 'body', 'old_value', 'new_value',
        'notes', 'mes_pv_notes', 'acces_instructions', 'motif_annulation',
        'compte_rendu', 'transcript', 'transcription', 'justification',
        'caption', 'note', 'observations', 'commentaire', 'commentaire_ecart',
        'resume_resolution')

REFUS_REECRITURE = ("Ce texte contient un montant réservé au bureau : "
                    "demandez au bureau de le modifier.")


def lecteur(user=None):
    """Le compte qui lit : celui qu'on passe, à défaut celui de la requête
    en cours (posée par le journal d'activité) ; ``None`` hors requête."""
    if user is not None:
        return user
    from core import audit_registry
    return getattr(audit_registry.current_request(), 'user', None)


def masque(user=None):
    """Faut-il masquer pour ce lecteur ? Oui pour un compte INTERNE connecté
    qui ne voit pas les montants de vente. Rien n'est touché hors requête
    (tâche, commande), pour une lecture publique sans compte, ni pour le
    client connecté au portail, qui lit sa propre réserve en entier (décision
    de l'orchestrateur)."""
    from .prochaine_action import voit_montants_vente
    user = lecteur(user)
    if user is None or not getattr(user, 'is_authenticated', False):
        return False
    interne = getattr(type(user), 'PORTEE_INTERNE', 'interne')
    return (getattr(user, 'portee', interne) == interne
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


def _porte_la_mention(valeur, profondeur=0):
    if isinstance(valeur, str):
        return MENTION in valeur
    if isinstance(valeur, dict):
        valeur = list(valeur.values())
    if isinstance(valeur, (list, tuple)) and profondeur < 5:
        return any(_porte_la_mention(v, profondeur + 1) for v in valeur)
    return False


def refuser_reecriture(corps, user=None):
    """ÉCRITURE (décision de l'orchestrateur) — un texte masqué ne se réécrit
    jamais par-dessus l'original : quand le corps reçu d'un profil sans le
    droit porte la mention neutre, 409 en clair, rien n'est écrit."""
    if masque(user) and _porte_la_mention(corps):
        from core.conflit_etat import ConflitEtat
        raise ConflitEtat({'detail': REFUS_REECRITURE, 'code': 'montant_reserve_au_bureau'})


class EcritureSansMentionMixin:
    """Vue DRF — toute écriture passe par ``refuser_reecriture`` (un seul
    point de passage, après les permissions de la vue)."""

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.method in ('POST', 'PUT', 'PATCH'):
            refuser_reecriture(request.data, request.user)
