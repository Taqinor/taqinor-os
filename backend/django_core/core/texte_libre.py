"""« Aucun montant visible sans le droit » — LA règle du texte libre, partagée
par le chantier, le SAV et les actes (d'où sa place dans ``core``).

LECTURE : pour un compte INTERNE qui ne voit pas les montants de vente, seule
l'EXPRESSION du montant écrit est remplacée par la mention interne ; le reste
de la phrase (le défaut à réparer, l'échéance) reste. Le texte enregistré
n'est jamais modifié : le Directeur et le Responsable le lisent entier.
DOCUMENT du client : jamais la mention interne (``pour_document``).
ÉCRITURE : un texte masqué ne se réécrit jamais par-dessus l'original, sur
AUCUN chemin — sérialiseur masqué, vue, synchro hors ligne.

La DÉTECTION n'est pas ici : ``core.montants_ecrits`` (module unique)."""
MENTION = '[montant réservé au bureau]'

REFUS_REECRITURE = ("Ce texte contient un montant réservé au bureau : "
                    "demandez au bureau de le modifier.")


def lecteur(user=None):
    """Le compte qui lit : celui qu'on passe, à défaut celui de la requête
    en cours (posée par le journal d'activité) ; ``None`` hors requête."""
    if user is not None:
        return user
    from core import audit_registry
    return getattr(audit_registry.current_request(), 'user', None)


def voit_montants_vente(user):
    """``ventes_voir`` ET ``prix_vente_voir`` ; un compte hérité sans rôle fin
    garde l'accès historique (même repli que ``can_view_sale_prices``)."""
    if user is None or not getattr(user, 'is_authenticated', False):
        return False
    if getattr(user, 'is_superuser', False):
        return True
    if not getattr(user, 'role_id', None):
        return True
    codes = user.role.permissions or []
    return 'ventes_voir' in codes and 'prix_vente_voir' in codes


def masque(user=None):
    """Faut-il masquer pour ce lecteur ? Oui pour un compte INTERNE connecté
    qui ne voit pas les montants de vente. Rien n'est touché hors requête
    (tâche, commande), pour une lecture publique sans compte, ni pour le
    client connecté au portail, qui lit sa propre réserve en entier (décision
    de l'orchestrateur)."""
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
    from .montants_ecrits import sans_montant as _regle
    return _regle(texte, MENTION, expression=True)


def pour_document(texte, user=None, langue='fr'):
    """``texte`` tel qu'il s'imprime sur un DOCUMENT du client demandé par
    ``user`` : jamais la mention interne. Un profil sans le droit obtient la
    version sans montant du document (mode ACTE : la ligne qui porte un vrai
    montant est remplacée par la mention des actes) ; les autres, le texte
    entier. Un mot d'argent sans nombre ne retire rien."""
    if not texte or not isinstance(texte, str) or not masque(user):
        return texte
    from . import montants_ecrits as M
    return M.sans_montant(texte, M.MENTION_ACTE.get(langue) or M.MENTION_ACTE['fr'])


def _lecture(valeur, user, profondeur=0):
    """``valeur`` (réponse sérialisée) telle que ``user`` la lit : TOUTE chaîne,
    à toute profondeur (listes et objets imbriqués), passe par
    ``sans_montant``. Pas de liste de champs à tenir : un texte libre ajouté
    demain, ou servi sous un autre nom, est couvert d'office. Une chaîne sans
    montant écrit (référence, date, libellé, adresse) ressort identique."""
    if isinstance(valeur, str):
        return sans_montant(valeur, user)
    if profondeur > 8:
        return valeur
    if isinstance(valeur, dict):
        for cle in valeur:
            valeur[cle] = _lecture(valeur[cle], user, profondeur + 1)
    elif isinstance(valeur, list):
        valeur[:] = [_lecture(v, user, profondeur + 1) for v in valeur]
    return valeur


class SansMontantMixin:
    """Sérialiseur DRF — LE point de passage : en lecture, toute chaîne de la
    réponse (imbriquée comprise) est servie sans montant écrit au lecteur de
    la requête (celle du contexte, à défaut la requête en cours) ; en
    écriture, un corps qui porte la mention est refusé."""

    def to_internal_value(self, data):
        # Propriété du point de passage : qui masque en lecture refuse en
        # écriture le texte masqué (409, rien n'est écrit), quelle que soit
        # la vue qui porte ce sérialiseur.
        refuser_reecriture(data, getattr(self.context.get('request'), 'user', None))
        return super().to_internal_value(data)

    def to_representation(self, instance):
        donnees = super().to_representation(instance)
        user = getattr(self.context.get('request'), 'user', None)
        return _lecture(donnees, user) if masque(user) else donnees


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


def sans_reecriture(corps, user=None):
    """Synchro HORS LIGNE — pas de 409 qui bloquerait la file : ``(corps sans
    les champs qui portent la mention, [champs ignorés])``. L'élément est
    accepté, CES champs gardent leur valeur d'origine ; l'appelant trace."""
    if not isinstance(corps, dict) or not masque(user):
        return corps, []
    ignores = [cle for cle, valeur in corps.items() if _porte_la_mention(valeur)]
    return {c: v for c, v in corps.items() if c not in ignores}, ignores


class EcritureSansMentionMixin:
    """Vue DRF — toute écriture passe par ``refuser_reecriture`` (un seul
    point de passage, après les permissions de la vue)."""

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.method in ('POST', 'PUT', 'PATCH'):
            refuser_reecriture(request.data, request.user)
