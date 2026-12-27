# flake8: noqa  (fabriques communes des sondes APOD, hors application)
"""Fabriques des sondes APOD qui jouent le VRAI serveur : vrais modèles, vraies routes HTTP, base jetable.

Chargées par `runpy.run_path(Path(__file__).with_name("_apod.py"))`. Le lanceur `scripts/sonde.py` annule la
transaction de la sonde : rien ne reste. Aucun objet n'est demandé à MinIO (doublure en mémoire) et les effets
`on_commit` sont joués comme après un commit. Les fabriques n'emploient que des champs présents au commit de
l'audit (59c916c6be) comme sur le code corrigé."""
import contextlib
import datetime
import io
import itertools
from decimal import Decimal
from unittest import mock

from django.test import TestCase

ENTETE_PASSE = {"HTTP_X_TAQINOR_PASSE_OUTRE": "directeur"}
BASE = "/api/django/ventes/"
_NUM = itertools.count(1)


def numero():
    return next(_NUM)


class MinioMemoire:
    """Doublure du client MinIO : les octets vivent dans un dict (`.objets[(bucket, clé)]`)."""

    def __init__(self):
        self.objets = {}
        self.ecritures = []

    def put_object(self, Bucket, Key, Body=b"", **k):
        data = Body.read() if hasattr(Body, "read") else Body
        self.objets[(Bucket, Key)] = data
        self.ecritures.append((Key, data))
        return {}

    def upload_fileobj(self, Fileobj, Bucket, Key, **k):
        return self.put_object(Bucket, Key, Fileobj)

    def get_object(self, Bucket, Key, **k):
        if (Bucket, Key) not in self.objets:
            from botocore.exceptions import ClientError
            raise ClientError({"Error": {"Code": "NoSuchKey", "Message": Key}}, "GetObject")
        data = self.objets[(Bucket, Key)]
        return {"Body": io.BytesIO(data), "ContentLength": len(data), "ContentType": "application/pdf"}

    def head_object(self, Bucket, Key, **k):
        return {"ContentLength": len(self.get_object(Bucket, Key)["Body"].read())}

    def copy_object(self, Bucket, Key, CopySource, **k):
        source = (CopySource["Bucket"], CopySource["Key"]) if isinstance(CopySource, dict) else tuple(
            CopySource.split("/", 1))
        self.objets[(Bucket, Key)] = self.objets[source]
        return {}

    def delete_object(self, Bucket, Key, **k):
        self.objets.pop((Bucket, Key), None)
        return {}

    def generate_presigned_url(self, *a, **k):
        return "http://minio.invalide/objet"

    def head_bucket(self, **k):
        return {}

    def create_bucket(self, **k):
        return {}


@contextlib.contextmanager
def stockage():
    """Remplace MinIO partout où le serveur prend son client."""
    import importlib
    faux = MinioMemoire()
    correctifs = []
    for module in ("apps.ventes.utils.minio_client", "apps.ventes.utils.pdf", "apps.records.storage"):
        with contextlib.suppress(ImportError):
            m = importlib.import_module(module)
            if hasattr(m, "get_minio_client"):
                correctifs.append(mock.patch.object(m, "get_minio_client", lambda *a, **k: faux))
    for c in correctifs:
        c.start()
    try:
        yield faux
    finally:
        for c in correctifs:
            c.stop()


@contextlib.contextmanager
def apres_commit():
    with TestCase.captureOnCommitCallbacks(execute=True):
        yield


def societe(nom="APOD"):
    from authentication.models import Company
    n = numero()
    return Company.objects.create(nom="%s %d" % (nom, n), slug="apod-%d" % n)


def utilisateur(company, palier="admin", role=None, **champs):
    """`admin` sans rôle fin = le Directeur (avant comme après APOD1) ; `responsable` = l'équipe."""
    from django.contrib.auth import get_user_model
    return get_user_model().objects.create_user(
        username="apod_%d" % numero(), password="x", role_legacy=palier, role=role, company=company, **champs)


def role(company, nom, permissions, est_systeme=False):
    from apps.roles.models import Role
    return Role.objects.create(company=company, nom=nom, permissions=list(permissions), est_systeme=est_systeme)


class Api:
    """APIClient authentifié par jeton ; `passer=True` pose l'en-tête « Passer outre »."""

    def __init__(self, user):
        from rest_framework.test import APIClient
        from rest_framework_simplejwt.tokens import AccessToken
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION="Bearer %s" % AccessToken.for_user(user))

    def _appel(self, methode, url, corps=None, passer=False, **k):
        entetes = dict(ENTETE_PASSE) if passer else {}
        entetes.update(k)
        with apres_commit():
            if methode == "get":
                return self.client.get(url, **entetes)
            return getattr(self.client, methode)(url, corps if corps is not None else {}, format="json", **entetes)

    def get(self, url, **k):
        return self._appel("get", url, **k)

    def post(self, url, corps=None, **k):
        return self._appel("post", url, corps, **k)

    def put(self, url, corps=None, **k):
        return self._appel("put", url, corps, **k)

    def patch(self, url, corps=None, **k):
        return self._appel("patch", url, corps, **k)

    def delete(self, url, corps=None, **k):
        return self._appel("delete", url, corps, **k)


def corps(reponse):
    """Le corps d'une réponse, court, pour l'observation."""
    donnees = getattr(reponse, "data", None)
    return {"code": reponse.status_code, "corps": str(donnees)[:300] if donnees is not None else None}


def client(company, nom="Client"):
    from apps.crm.models import Client
    n = numero()
    return Client.objects.create(company=company, nom="%s %d" % (nom, n), email="apod-%d@example.invalid" % n)


def produit(company, stock=50, prix="1000", prix_achat="600"):
    from apps.stock.models import Produit
    n = numero()
    return Produit.objects.create(company=company, nom="Panneau %d" % n, sku="APOD-%d" % n,
                                  prix_vente=Decimal(prix), prix_achat=Decimal(prix_achat), quantite_stock=stock)


def devis(company, user, cli=None, statut="accepte", lignes=(), **champs):
    """Devis + lignes `(produit, quantite, prix_unitaire)`, TVA 20 %."""
    from apps.ventes.models import Devis, LigneDevis
    if statut == "accepte":
        champs.setdefault("date_acceptation", datetime.date.today())
        champs.setdefault("accepte_par_nom", "M. Client")
    d = Devis.objects.create(company=company, reference="DEV-APOD-%04d" % numero(), client=cli or client(company),
                             statut=statut, taux_tva=Decimal("20"), created_by=user, **champs)
    for rang, (p, qte, pu) in enumerate(lignes):
        LigneDevis.objects.create(devis=d, produit=p, designation=p.nom, quantite=Decimal(str(qte)),
                                  prix_unitaire=Decimal(str(pu)), taux_tva=Decimal("20"), ordre=rang)
    return d


def facture(company, user, cli, ttc, statut="emise", reference=None, **champs):
    """Facture à montants d'en-tête, TVA 20 %."""
    from apps.ventes.models import Facture
    ttc = Decimal(str(ttc))
    ht = (ttc / Decimal("1.2")).quantize(Decimal("0.01"))
    return Facture.objects.create(
        company=company, reference=reference or "FAC-APOD-%04d" % numero(), client=cli, statut=statut,
        taux_tva=Decimal("20"), montant_ht=ht, montant_tva=ttc - ht, montant_ttc=ttc, created_by=user, **champs)


def facturer(api, d, paiements=()):
    """La facture COMPLÈTE d'un devis accepté par la route « Facturer » : émise, stock sorti sous sa référence."""
    from apps.ventes.models import Facture
    reponse = api.post(BASE + "devis/%d/facturer-complet/" % d.pk, {"paiements": list(paiements)})
    if reponse.status_code >= 300:
        raise RuntimeError("facturation de départ refusée : %s" % corps(reponse))
    return Facture.objects.get(pk=reponse.data["facture_id"])


def stock(p):
    p.refresh_from_db()
    return float(p.quantite_stock)


def journal():
    """Tout le journal d'audit, une chaîne par ligne."""
    from apps.audit.models import AuditLog
    return [" ".join(str(getattr(a, f.attname)) for f in a._meta.concrete_fields) for a in AuditLog.objects.all()]
