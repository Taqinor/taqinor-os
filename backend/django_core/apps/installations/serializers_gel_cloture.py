"""Gel des champs d'un chantier clôturé (CHT3) et passe-outre du Directeur
(règle fondateur du 03/12/2026).

Une fois ``cloture_verrouillee`` posé (situation soldée, garantie démarrée), la
nomenclature, la puissance contractuelle et le devis/client d'origine sont
gelés contre l'édition du CHANTIER. ``bom`` et ``devis`` sont de toute façon en
lecture seule du sérialiseur (ACHT4/ACHT6) : en pratique le gel porte sur
``puissance_installee_kwc`` et ``client``.

Ce gel est une règle de l'équipe :

* équipe : le 400 historique, inchangé (par champ) ;
* Directeur sans passe-outre : 409 marqué ``passe_outre`` (le dialogue commun
  lui propose de passer outre), avec en ``passe_outre_effet`` les valeurs
  avant → après ;
* Directeur avec passe-outre : la modification passe ; l'ancien → nouveau est
  gardé sur le sérialiseur (``passe_outre_gel_cloture``) et inscrit au journal
  par la vue APRÈS l'écriture, dans la même transaction (rien au journal si
  l'écriture échoue).
"""
from rest_framework import serializers

GELES = ('bom', 'puissance_installee_kwc', 'devis', 'client')
MESSAGE = "Chantier clôturé — champ gelé, non modifiable."
#: Libellés des champs gelés, lus au Directeur.
LIBELLES = {
    'bom': 'nomenclature', 'puissance_installee_kwc': 'puissance installée (kWc)',
    'devis': 'devis', 'client': 'client',
}


def _valeur_journal(valeur):
    """Valeur d'un champ pour ``AuditLog.changes`` (JSON) : l'id d'une clé
    étrangère, le texte d'un décimal."""
    valeur = getattr(valeur, 'pk', valeur)
    if valeur is None or isinstance(valeur, (bool, int, str)):
        return valeur
    return str(valeur)


def _valeur_lisible(valeur):
    """Valeur d'un champ lue au Directeur (le nom d'un client, « vide »)."""
    return 'vide' if valeur in (None, '') else str(valeur)


def verifier_gel_cloture(serializer, attrs):
    """Appelée par ``InstallationSerializer.validate``. Ne dit rien hors
    clôture verrouillée, ni quand aucun champ gelé ne CHANGE (ACHT58 : un
    client qui renvoie la fiche complète avec les mêmes valeurs est
    accepté)."""
    from apps.audit import passe_outre
    instance = serializer.instance
    if instance is None or not instance.cloture_verrouillee:
        return
    errors = {champ: MESSAGE for champ in GELES
              if champ in attrs and attrs[champ] != getattr(instance, champ)}
    if not errors:
        return
    request = serializer.context.get('request')
    if passe_outre.accorde(request):
        serializer.passe_outre_gel_cloture = [
            {'field': champ, 'old': _valeur_journal(getattr(instance, champ)),
             'new': _valeur_journal(attrs[champ])}
            for champ in errors]
        return
    if passe_outre.est_directeur(getattr(request, 'user', None)):
        changements = ' ; '.join(
            f"{LIBELLES.get(champ, champ)} : "
            f"{_valeur_lisible(getattr(instance, champ))} → "
            f"{_valeur_lisible(attrs[champ])}"
            for champ in errors)
        raise passe_outre.refus(
            errors, request,
            effet=(f"Le chantier clôturé {instance.reference} sera modifié — "
                   f"{changements}."))
    raise serializers.ValidationError(errors)
