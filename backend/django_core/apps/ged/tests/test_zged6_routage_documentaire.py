"""ZGED6 — Centralisation des fichiers par module vers un dossier de
destination configurable.

Couvre :
  * un routage `paie_bulletin -> "Paie/{{ annee }}"` configuré : la génération
    d'un bulletin dépose son PDF dans le bon dossier avec les tags par défaut ;
  * sans routage, rien ne change (no-op) ;
  * idempotent par source+référence ;
  * résolution des jetons, tags, scoping.
"""
from io import BytesIO
from types import SimpleNamespace
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase

from authentication.models import Company
from apps.ged import services
from core.events import document_produit
from apps.ged.models import (
    Cabinet, Document, DocumentTag, RoutageDocumentaire,
)

User = get_user_model()


def make_company(slug, nom):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def make_user(company, username, role='admin'):
    return User.objects.create_user(
        username=username, password='x', company=company, role_legacy=role)


def _fake_pdf(name='bulletin.pdf'):
    # En-tête %PDF- minimal reconnu par le détecteur de type de
    # `records.storage` (cf. `_ALLOWED`), pour passer la validation réelle.
    buf = BytesIO(b'%PDF-1.4\n%\xe2\xe3\xcf\xd3\n' + b'0' * 100)
    buf.name = name
    buf.size = len(buf.getvalue())
    buf.seek(0)
    return buf


class ZGed6Base(TestCase):
    def setUp(self):
        self.co_a = make_company('zged6-a', 'Zged6 A')
        self.admin_a = make_user(self.co_a, 'zged6-admin-a', 'admin')
        self.cab_a = Cabinet.objects.create(company=self.co_a, nom='Paie')
        self.tag = DocumentTag.objects.create(
            company=self.co_a, nom='Bulletin', slug='bulletin')


class ChoixDuDocumentRouteTests(SimpleTestCase):
    """APOD23 — sans base : quel document reçoit le rendu d'une pièce."""

    def _choisi(self, clients, client_id):
        from apps.ged.routage_source import choisir
        documents = [SimpleNamespace(
            rang=rang, custom_data={} if c is None else {'routage_client_id': c})
            for rang, c in enumerate(clients)]
        return getattr(choisir(documents, client_id), 'rang', None)

    def test_jamais_le_document_d_un_autre_client(self):
        for clients, client_id, attendu in (
                ([], 11, None),
                ([11], 11, 0),
                (['11'], 11, 0),            # identifiant relu en texte
                ([11], 12, None),           # numéro réattribué
                ([11, 12, 12], 12, 1),
                ([None], 12, 0),            # document d'avant le discriminant
                ([None, 12], 12, 1),        # le sien avant l'inconnu
                ([11], None, 0),            # émetteur sans client
                ([11, None], None, 1),
                ([11, 12], None, None)):    # ambigu : chez aucun des deux
            with self.subTest(clients=clients, client_id=client_id):
                self.assertEqual(self._choisi(clients, client_id), attendu)

    def test_le_routage_transmet_le_client_du_contexte(self):
        """Le service cherche par société, référence ET client, puis verse le
        rendu dans le document trouvé."""
        trouve = SimpleNamespace(pk=5)
        with patch.object(services, 'RoutageDocumentaire'), \
                patch.object(services, '_resoudre_dossier_cible', return_value=None), \
                patch.object(services, 'versionner_si_modifie') as verse, \
                patch.object(services, 'Document') as modele, \
                patch('apps.ged.routage_source.document_deja_route',
                      return_value=trouve) as cherche:
            rendu = services.router_document_module(
                'ventes_avoir', company='co', file=_fake_pdf(),
                reference='AVO-1', contexte={'client_id': 12})
        self.assertIs(rendu, trouve)
        cherche.assert_called_once_with('co', 'AVO-1', {'client_id': 12})
        verse.assert_called_once()
        modele.objects.create.assert_not_called()


class ServiceTests(ZGed6Base):
    def test_sans_routage_renvoie_none_no_op(self):
        result = services.router_document_module(
            'paie_bulletin', company=self.co_a, file=_fake_pdf(),
            filename='bulletin.pdf', reference='2026-07-001',
            contexte={'annee': 2026})
        self.assertIsNone(result)
        self.assertEqual(Document.objects.filter(company=self.co_a).count(), 0)

    def test_routage_configure_depose_dans_bon_dossier_avec_tags(self):
        routage = RoutageDocumentaire.objects.create(
            company=self.co_a, source='paie_bulletin',
            cabinet_cible=self.cab_a, dossier_cible='Paie/{{ annee }}')
        routage.tags_defaut.add(self.tag)

        document = services.router_document_module(
            'paie_bulletin', company=self.co_a, file=_fake_pdf(),
            filename='bulletin.pdf', reference='2026-07-001',
            contexte={'annee': 2026}, uploaded_by=self.admin_a)

        self.assertIsNotNone(document)
        self.assertEqual(document.folder.nom, '2026')
        self.assertEqual(document.folder.parent.nom, 'Paie')
        self.assertEqual(document.folder.cabinet_id, self.cab_a.pk)
        self.assertEqual(document.versions.count(), 1)
        tags = {a.tag.slug for a in document.tag_assignments.select_related('tag')}
        self.assertEqual(tags, {'bulletin'})

    def test_un_jeton_sans_valeur_ne_cree_pas_de_dossier_sans_nom(self):
        for chemin, attendu in (('Remises/{{ client }}', ['Remises']), ('{{ client }}', ['À classer']),
                                ('{{ client }} - {{ annee }}', ['2027'])):
            routage = RoutageDocumentaire(company=self.co_a, cabinet_cible=self.cab_a, dossier_cible=chemin)
            folder = services._resoudre_dossier_cible(routage, {'annee': 2027})
            self.assertEqual(([folder.nom], folder.parent), (attendu, None))

    def test_idempotent_par_source_reference(self):
        RoutageDocumentaire.objects.create(
            company=self.co_a, source='paie_bulletin',
            cabinet_cible=self.cab_a, dossier_cible='Paie/{{ annee }}')
        doc1 = services.router_document_module(
            'paie_bulletin', company=self.co_a, file=_fake_pdf(),
            filename='bulletin.pdf', reference='2026-07-001',
            contexte={'annee': 2026})
        doc2 = services.router_document_module(
            'paie_bulletin', company=self.co_a, file=_fake_pdf(),
            filename='bulletin.pdf', reference='2026-07-001',
            contexte={'annee': 2026})
        self.assertEqual(doc1.pk, doc2.pk)
        self.assertEqual(Document.objects.filter(company=self.co_a).count(), 1)

    def test_dossier_homonyme_reprend_le_plus_ancien(self):
        """ENF28 — (cabinet, parent, nom) n'est pas unique (dossiers créés à la
        main) : deux homonymes ne font plus échouer le routage, le plus ancien
        est repris et rien n'est recréé."""
        from apps.ged.models import Folder
        RoutageDocumentaire.objects.create(
            company=self.co_a, source='paie_bulletin',
            cabinet_cible=self.cab_a, dossier_cible='Paie')
        ancien = Folder.objects.create(
            company=self.co_a, cabinet=self.cab_a, nom='Paie')
        Folder.objects.create(company=self.co_a, cabinet=self.cab_a, nom='Paie')
        document = services.router_document_module(
            'paie_bulletin', company=self.co_a, file=_fake_pdf(),
            filename='bulletin.pdf', reference='2026-07-009')
        self.assertEqual(document.folder_id, ancien.pk)
        self.assertEqual(Folder.objects.filter(
            company=self.co_a, cabinet=self.cab_a, nom='Paie').count(), 2)

    def test_dossier_change_versionne_le_meme_document(self):
        """ASOC50 (C-ASOC-151) — le dossier cible change entre deux rendus de
        FAC-1 : UN document, deux versions, dans le NOUVEAU dossier ; un
        troisième rendu identique ne crée rien."""
        routage = RoutageDocumentaire.objects.create(
            company=self.co_a, source='facture', cabinet_cible=self.cab_a,
            dossier_cible='Factures/{{ annee }}')
        doc1 = services.router_document_module(
            'facture', company=self.co_a, file=_fake_pdf('FAC-1.pdf'),
            filename='FAC-1.pdf', reference='FAC-1', contexte={'annee': 2026})
        routage.dossier_cible = 'Comptabilité/Factures'
        routage.save(update_fields=['dossier_cible'])
        for _ in range(2):  # contenu différent, puis identique
            # Un flux NEUF par rendu : le stockage ferme le fichier écrit.
            autre = BytesIO(b'%PDF-1.4\n%\xe2\xe3\xcf\xd3\n' + b'1' * 120)
            autre.name, autre.size = 'FAC-1.pdf', len(autre.getvalue())
            doc2 = services.router_document_module(
                'facture', company=self.co_a, file=autre, filename='FAC-1.pdf',
                reference='FAC-1', contexte={'annee': 2026})
        self.assertEqual(doc2.pk, doc1.pk)
        docs = Document.objects.filter(company=self.co_a, custom_data__routage_reference='FAC-1')
        self.assertEqual(docs.count(), 1)
        doc = docs.get()
        self.assertEqual((doc.folder.nom, doc.folder.parent.nom), ('Factures', 'Comptabilité'))
        self.assertEqual(doc.versions.count(), 2)

    def _avoir(self, contenu, **contexte):
        """Un rendu de l'avoir AVO-202612-0003 (flux neuf à chaque fois)."""
        flux = BytesIO(b'%PDF-1.4\n%\xe2\xe3\xcf\xd3\n' + contenu * 60)
        flux.name, flux.size = 'AVO.pdf', len(flux.getvalue())
        return services.router_document_module(
            'ventes_avoir', company=self.co_a, file=flux, filename='AVO.pdf',
            reference='AVO-202612-0003', contexte={'annee': 2026, **contexte})

    def test_meme_reference_autre_client_nouveau_document(self):
        """APOD23 (C-APOD-030) — le numéro de l'avoir de A est réattribué à B :
        deux documents, une version chacun ; le nom corrigé de A reste une
        version du document de A ; un rendu sans client, entre deux clients
        connus, n'est versé chez aucun des deux."""
        # Le réglage existe déjà : chaque société naît avec (ADOC75).
        RoutageDocumentaire.objects.update_or_create(
            company=self.co_a, source='ventes_avoir',
            defaults={'cabinet_cible': self.cab_a, 'dossier_cible': 'Avoirs'})
        de_a = self._avoir(b'A', client_id=11, client_nom='Alaoui')
        version_a = de_a.versions.get().pk
        de_b = self._avoir(b'B', client_id=12, client_nom='Alaoui')
        self.assertNotEqual(de_b.pk, de_a.pk)
        self.assertEqual(de_a.versions.get().pk, version_a)
        self.assertEqual(de_b.versions.count(), 1)
        self.assertEqual(de_a.custom_data['routage_client_id'], 11)
        corrige = self._avoir(b'C', client_id=11, client_nom='Alaoui Sara')
        self.assertEqual(corrige.pk, de_a.pk)
        self.assertEqual((de_a.versions.count(), de_b.versions.count()), (2, 1))
        inconnu = self._avoir(b'D', client_nom='Alaoui')
        self.assertNotIn(inconnu.pk, (de_a.pk, de_b.pk))
        self.assertEqual((de_a.versions.count(), de_b.versions.count()), (2, 1))

    def test_sans_client_versionne_comme_avant(self):
        """APOD23 — émetteur qui ne passe pas le client, ou document routé
        avant le discriminant : une nouvelle version, comme aujourd'hui."""
        # Le réglage existe déjà : chaque société naît avec (ADOC75).
        RoutageDocumentaire.objects.update_or_create(
            company=self.co_a, source='ventes_avoir',
            defaults={'cabinet_cible': self.cab_a, 'dossier_cible': 'Avoirs'})
        premier = self._avoir(b'A')
        self.assertNotIn('routage_client_id', premier.custom_data)
        self.assertEqual(self._avoir(b'B', client_id=11).pk, premier.pk)
        self.assertEqual(self._avoir(b'C').pk, premier.pk)
        self.assertEqual(premier.versions.count(), 3)

    def test_routage_inactif_est_ignore(self):
        RoutageDocumentaire.objects.create(
            company=self.co_a, source='paie_bulletin',
            cabinet_cible=self.cab_a, dossier_cible='Paie', actif=False)
        result = services.router_document_module(
            'paie_bulletin', company=self.co_a, file=_fake_pdf(),
            filename='bulletin.pdf')
        self.assertIsNone(result)

    def test_evenement_document_produit_declenche_le_routage(self):
        RoutageDocumentaire.objects.create(
            company=self.co_a, source='rh_document',
            cabinet_cible=self.cab_a, dossier_cible='RH')
        document_produit.send(
            sender=None, source='rh_document', company=self.co_a,
            file=_fake_pdf(), filename='attestation.pdf', reference='',
            contexte={}, uploaded_by=self.admin_a)
        self.assertEqual(
            Document.objects.filter(company=self.co_a, folder__nom='RH').count(),
            1)

    def test_scoping_societe(self):
        co_b = make_company('zged6-b', 'Zged6 B')
        cab_b = Cabinet.objects.create(company=co_b, nom='Paie B')
        RoutageDocumentaire.objects.create(
            company=co_b, source='paie_bulletin',
            cabinet_cible=cab_b, dossier_cible='Paie')
        # Aucun routage pour co_a sur cette source -> no-op malgré le routage
        # existant chez co_b.
        result = services.router_document_module(
            'paie_bulletin', company=self.co_a, file=_fake_pdf())
        self.assertIsNone(result)
