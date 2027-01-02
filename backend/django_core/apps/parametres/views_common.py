"""Aides partagées par plusieurs vues de l'app Paramètres.

``_profile`` et ``_audit_company`` sont utilisés à la fois par les vues du
profil et par les vues d'upload/suppression d'images — regroupés ici pour
éviter une dépendance circulaire entre fichiers de domaine."""
from django.db import transaction
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter

from core.conflit_etat import ConflitEtat

from .models import CompanyProfile, SettingsAuditLog

#: ENF8 — paramètre de requête ``?actif=`` lu par les référentiels
#: (``true``/``1`` ne garde que les lignes actives ; toute autre valeur = tout).
ACTIF_VALEURS = ('true', '1')
ACTIF_PARAM = OpenApiParameter(
    'actif', OpenApiTypes.STR, OpenApiParameter.QUERY, required=False,
    enum=list(ACTIF_VALEURS),
    description='« true » ou « 1 » : ne garder que les lignes actives.')


def filtrer_actif(request, qs):
    """ENF11 — filtre ``?actif=`` d'un référentiel : ``true``/``1`` ne garde que
    les lignes actives ; toute AUTRE valeur est refusée (400 nommant le
    paramètre) — le schéma publie l'énumération, le serveur la tient (elle
    renvoyait toute la liste en 200 pour ``?actif=AAA``)."""
    from core.parametres_requete import choix_ou_400

    if choix_ou_400(request, 'actif', ACTIF_VALEURS) is not None:
        return qs.filter(actif=True)
    return qs


def _audit_company(request):
    return request.user.company if request.user.company_id else None


def societe_exigee(request):
    """La société de l'appelant. Sans elle, 409 : ``Modele.get(None)`` rend la
    ligne 1, donc les réglages d'une autre société."""
    if not request.user.company_id:
        raise ConflitEtat("Votre compte n'est rattaché à aucune société.")
    return request.user.company


def _profile(request):
    """Return the CompanyProfile for the current user's company."""
    return CompanyProfile.get(company=societe_exigee(request))


# ── APAR28 — journal d'audit UNIQUE des écritures de réglages ───────────────
#: Champs techniques jamais journalisés (société posée serveur, horodatages).
_CHAMPS_NON_AUDITES = frozenset({
    'id', 'company', 'date_creation', 'date_modification', 'created_at',
    'updated_at',
})


def _instantane(instance):
    """État AUDITABLE d'un réglage : ses champs concrets (valeur brute)."""
    return {
        f.name: getattr(instance, f.attname)
        for f in instance._meta.concrete_fields
        if f.name not in _CHAMPS_NON_AUDITES
    }


def _nom(etat):
    """« … » : de quel élément d'une liste parle la ligne (``''`` pour un
    réglage unique, qui n'a pas de nom)."""
    for champ in ('libelle', 'nom', 'name', 'titre', 'cle'):
        if etat.get(champ):
            return f' « {str(etat[champ])[:80]} »'
    return ''


def _texte(etat):
    return '; '.join(f'{k}={v}' for k, v in etat.items())


class SettingsAuditedMixin:
    """APAR28 — ``perform_create/update/destroy`` journalisés dans
    ``SettingsAuditLog`` (qui, quand, ancien → nouveau) pour TOUT ViewSet
    d'écriture de réglages. À placer AVANT le ViewSet de base dans la MRO.

    ``audit_section`` nomme la section du journal ; ``audit_libelle`` le
    réglage en clair. Une modification sans changement n'écrit rien ; les
    actions maison (``set_defaut``…) journalisent par :meth:`_journaliser`.

    Un réglage et sa ligne de journal s'écrivent ensemble ou pas du tout : toute
    écriture hors de ces trois méthodes porte ``transaction.atomic`` (sans
    fichier stocké ni e-mail à l'intérieur)."""

    audit_section = 'parametres'
    audit_libelle = 'Réglage'

    def _journaliser(self, instance_pk, action, old='', new='', nom=''):
        user = self.request.user
        SettingsAuditLog.log_change(
            company=user.company if user.company_id else None, user=user,
            section=self.audit_section,
            field=f'{self.audit_section}:{instance_pk}'[:100],
            field_label=f'{self.audit_libelle}{nom} {action}'[:150],
            old=old, new=new)

    @transaction.atomic
    def perform_create(self, serializer):
        super().perform_create(serializer)
        etat = _instantane(serializer.instance)
        self._journaliser(serializer.instance.pk, 'créé', new=_texte(etat),
                          nom=_nom(etat))

    @transaction.atomic
    def perform_update(self, serializer):
        avant = _instantane(serializer.instance)
        super().perform_update(serializer)
        apres = _instantane(serializer.instance)
        changes = [k for k in apres if apres[k] != avant.get(k)]
        if changes:
            self._journaliser(
                serializer.instance.pk, 'modifié',
                old=_texte({k: avant.get(k) for k in changes}),
                new=_texte({k: apres[k] for k in changes}), nom=_nom(avant))

    @transaction.atomic
    def perform_destroy(self, instance):
        pk, avant = instance.pk, _instantane(instance)  # delete() → pk None
        super().perform_destroy(instance)
        self._journaliser(pk, 'supprimé', old=_texte(avant), nom=_nom(avant))
