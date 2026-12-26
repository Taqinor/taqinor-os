"""Nom affiché d'un client dans le module Chantiers (ACHT1445).

Un seul ordre partout : prénom puis nom (« Omar Tazi »). Un client sans prénom
s'écrit avec son seul nom, sans espace parasite. Fonction pure : aucune lecture
de base, aucun accès à un modèle d'une autre app.
"""
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers


def nom_affiche_client(prenom, nom):
    """``« prénom nom »`` ; chaîne vide si ni l'un ni l'autre n'est saisi."""
    return ' '.join(p.strip() for p in (prenom, nom) if p and p.strip())


def libelle_chantier(installation):
    """« Client (référence) » d'un chantier ; la seule référence sans client."""
    client = installation.client
    nom = client and nom_affiche_client(client.prenom, client.nom)
    return f'{nom} ({installation.reference})' if nom else installation.reference


PERSONNE_SANS_NOM = "un membre de l'équipe"


def nom_personne(user):
    """ACHT1430 — une PERSONNE affichée par le module Chantiers : prénom et
    nom, à défaut l'adresse courriel, à défaut un libellé neutre décidé ici
    une fois. JAMAIS l'identifiant de connexion. ``None`` sans utilisateur."""
    if not user or getattr(user, 'pk', None) is None:
        return None
    return (user.get_full_name().strip() or (user.email or '').strip()
            or PERSONNE_SANS_NOM)


def nom_personne_sql(relation):
    """``nom_personne`` en expression SQL, pour un jeu de données que la base
    regroupe elle-même (explorateur). ``relation`` = nom de la clé vers le
    compte. ``NULL`` sans compte."""
    from django.db.models import Case, CharField, F, Value, When
    from django.db.models.functions import Cast, Coalesce, Concat, NullIf, Trim
    vide, texte = Value(''), CharField()
    nom = Trim(Concat(F(f'{relation}__first_name'), Value(' '), F(f'{relation}__last_name'),
                      output_field=texte))
    courriel = Trim(Cast(F(f'{relation}__email'), texte))
    return Case(
        When(**{f'{relation}__isnull': True}, then=Value(None, output_field=texte)),
        default=Coalesce(NullIf(nom, vide), NullIf(courriel, vide),
                         Value(PERSONNE_SANS_NOM), output_field=texte),
        output_field=texte)


def nom_personne_trace(user):
    """Une personne dans un journal ENREGISTRÉ (fil, trace d'intervention) :
    prénom et nom quand ils existent ; sinon l'identifiant de connexion, car
    une ligne de journal doit toujours dire QUI (un libellé neutre figé en
    base effacerait l'auteur). ``None`` sans utilisateur."""
    if not user or getattr(user, 'pk', None) is None:
        return None
    return (user.get_full_name().strip()
            or getattr(user, 'username', None) or str(user))


@extend_schema_field(serializers.CharField(allow_null=True))
class NomPersonneLu(serializers.ReadOnlyField):
    """Rejeu 2 R1 — une personne servie par un champ ``source=`` (``fait_par``
    d'une étape de check-list…) : ``nom_personne``, jamais l'identifiant."""

    def to_representation(self, value):
        return nom_personne(value)


class ClientNomChantierMixin:
    """``client_nom`` d'un chantier : ``obj.client`` (ACHT1445)."""

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_client_nom(self, obj):
        c = obj.client
        if not c:
            return None
        return nom_affiche_client(c.prenom, c.nom)


class ClientNomInterventionMixin:
    """``client_nom`` d'une intervention : client de son chantier."""

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_client_nom(self, obj):
        c = getattr(obj.installation, 'client', None)
        if not c:
            return None
        return nom_affiche_client(c.prenom, c.nom)
