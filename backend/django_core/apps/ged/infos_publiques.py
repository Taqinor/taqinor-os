"""Ce qu'une page publique de la GED dit AVANT le fichier : qui, quoi, jusqu'à quand.

Tout est lu DEPUIS le lien (jamais depuis la requête) ; rien n'est compté ni
servi ici : lire ces lignes n'use pas un téléchargement.
"""
from apps.parametres.selectors import company_identity, nom_intervenant
from apps.records.storage import regles_de_fichier

from .langue_client import langue_du_lien
from .models import DepotPublic, QuotaDepasseError
from .partage_plusieurs import documents_du_partage, liste_du_partage


def de_qui(lien):
    societe = company_identity(lien.company)
    return {
        'societe': societe['nom'] or lien.company.nom,
        'telephone': societe['telephone'],
        'envoye_par': nom_intervenant(lien.created_by, lien.company),
        'expires_at': lien.expires_at,
        'langue': langue_du_lien(lien),
    }


def infos_partage(partage):
    """DT-16 — le nom du document, et la langue de la personne (D-PP-34), restent
    cachés tant qu'un mot de passe les garde."""
    protege = partage.has_password
    lisibles = [] if protege else liste_du_partage(partage)
    return {
        **de_qui(partage),
        **({'langue': ''} if protege else {}),
        'mot_de_passe_requis': protege,
        'document_nom': '' if protege else partage.document.nom,
        'mime': lisibles[0]['mime'] if lisibles else '',
        'nombre': len(documents_du_partage(partage)),
        'documents': lisibles,
    }


def infos_depot(depot):
    """DT-19 — la taille annoncée tient compte de ce que le lien accepte encore."""
    regles = regles_de_fichier()
    if depot.quota_octets is not None:
        reste = max(0, depot.quota_octets - depot.octets_deposes)
        regles['taille_max_octets'] = min(regles['taille_max_octets'], reste)
    return {
        **de_qui(depot),
        **regles,
        'message': depot.message,
        **_compte(depot),
    }


def _compte(depot):
    return {'quota_fichiers_restant': _fichiers_restants(depot), 'deja_recus': depot.depots_effectues}


def lien_rempli(token):
    """Le lien encore ouvert mais qui a reçu tous les fichiers prévus, ou ``None`` : il n'a pas « expiré »."""
    depot = DepotPublic.objects.filter(token=token, actif=True).select_related('folder').first()
    rempli = depot and depot.quota_fichiers_exhausted and not depot.is_expired
    return depot if rempli and depot.folder.company_id == depot.company_id else None


def reponse_lien_ferme(token, file=None):
    """``(corps, code)`` d'un lien expiré ou rempli. Le dernier fichier renvoyé après une réponse perdue est bien là."""
    depot = lien_rempli(token)
    deja = depot and file and deja_recu_par_le_lien(depot, file)[0]
    if deja:
        return recu_par_le_lien(depot, deja), 200
    corps = {'detail': "Ce lien de dépôt a expiré ou n'accepte plus de fichiers."}
    return {**corps, **({'code': 'rempli', 'deja_recus': depot.depots_effectues} if depot else {})}, 410


def refus_quota(depot, file):
    """ADOC23 — quota du LIEN puis de la SOCIÉTÉ, AVANT tout stockage : le refus ``(corps, code)``, sinon ``None``."""
    from .services import assert_quota_disponible
    taille = int(getattr(file, 'size', 0) or 0)
    if depot.quota_octets is not None and depot.octets_deposes + taille > depot.quota_octets:
        return {'detail': "Ce lien de dépôt a atteint son quota d'octets."}, 410
    try:
        assert_quota_disponible(depot.company, octets_supplementaires=taille)
    except QuotaDepasseError:
        return {'detail': 'Quota de stockage atteint : dépôt impossible.'}, 403
    return None


def _fichiers_restants(depot):
    return None if depot.quota_fichiers is None else max(0, depot.quota_fichiers - depot.depots_effectues)


def deja_recu_par_le_lien(depot, file):
    """``(document ou None, empreinte)`` : le même contenu, déjà arrivé par ce lien."""
    from .models import DocumentVersion
    from .services import compute_checksum
    empreinte = compute_checksum(file.read())
    file.seek(0)
    version = DocumentVersion.objects.filter(
        company_id=depot.company_id, checksum=empreinte, document__custom_data__depot_public_id=depot.pk,
        document__supprime_le__isnull=True).select_related('document').first()
    return version and version.document, empreinte


def recu_par_le_lien(depot, document):
    """La réponse à un dépôt, avec le compte du lien après lui."""
    depot.refresh_from_db(fields=['depots_effectues'])
    return {'detail': 'Fichier déposé avec succès.', 'document': document.pk, **_compte(depot)}
