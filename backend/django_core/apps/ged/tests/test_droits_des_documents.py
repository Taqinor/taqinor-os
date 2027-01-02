"""Qui peut quoi sur un fichier, rôle par rôle : lister, ouvrir, télécharger,
partager, délier, supprimer, restaurer, selon que le fichier tient à une fiche
que la personne ouvre, à une fiche qui lui est fermée, ou à aucune.

Chaque test est une case du tableau « geste × fiche » et joue les treize rôles
livrés ; le tableau qui les nomme est dans
``docs/audits/l5-parametres-portail/lots/rapports/droits-sur-les-documents.md``.
"""
from unittest import mock

from django.apps import apps
from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.ged.models import AclGed, Cabinet, Coffre, Document, DocumentLien, DocumentVersion, Folder
from apps.records.models import Attachment
from apps.roles.models import Role
from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
from authentication.models import Company

GED, PIECES = '/api/django/ged/', '/api/django/records/attachments/'

ADMINISTRATEURS = {'Directeur', 'Administrateur'}
#: Le fichier ne dit pas qu'il existe.
ABSENT = 404
#: Écrit la bibliothèque (``ged_gerer``).
ECRIVENT = ADMINISTRATEURS | {
    'Commercial responsable', 'Commercial', 'Technicien responsable', 'Technicien',
    'Responsable', 'Admin RH', 'Admin Ventes'}
#: Envoient un lien client (D-PP-20).
PARTAGENT = ADMINISTRATEURS | {
    'Commercial responsable', 'Technicien responsable', 'Responsable', 'Admin RH', 'Admin Ventes'}
LISENT = ECRIVENT | {'Viewer'}
#: La fiche de l'équipe que le rôle ouvre, et celle qui lui est fermée.
FICHES = {
    'Directeur': ('devis', None), 'Administrateur': ('devis', None),
    'Commercial responsable': ('devis', 'chantier'),
    'Commercial': ('mon_lead', 'devis'),
    'Commercial terrain': (None, 'devis'),
    'Technicien responsable': ('mon_chantier', 'chantier'),
    'Technicien': ('mon_chantier', 'chantier'),
    'Magasinier': ('chantier', 'devis'),
    'Viewer': ('mon_lead', 'facture'),
    'Responsable': ('devis', None), 'Utilisateur': ('devis', None),
    'Admin RH': (None, 'facture'),
    'Admin Ventes': ('devis', 'chantier'),
}


class SocieteAvecTousLesRoles(TestCase):
    """Une société, ses fiches, un compte par rôle livré."""

    def setUp(self):
        self.co = Company.objects.create(nom='droits', slug='droits')
        modele = apps.get_model
        self.auteur = get_user_model().objects.create_user(
            username='auteur', password='x', company=self.co, role_legacy='admin')
        self.client_crm = modele('crm', 'Client').objects.create(company=self.co, nom='Alaoui')
        cle = {'company': self.co, 'client': self.client_crm, 'created_by': self.auteur}
        self.fiches = {
            'devis': modele('ventes', 'Devis').objects.create(reference='DEV-1', **cle),
            'facture': modele('facturation', 'Facture').objects.create(reference='FAC-1', **cle),
            'chantier': modele('installations', 'Installation').objects.create(reference='CHT-1', **cle),
        }
        self.dossier = Folder.objects.create(
            company=self.co, cabinet=Cabinet.objects.create(company=self.co, nom='C'), nom='D')
        for cible in ('apps.ged.views.fetch_attachment', 'apps.records.views.fetch_attachment'):
            lecture = mock.patch(cible, return_value=(b'%PDF-1.4', None))
            lecture.start()
            self.addCleanup(lecture.stop)
        self.numero = 0

    def compte(self, nom):
        role, _ = Role.objects.get_or_create(company=self.co, nom=nom, defaults={
            'permissions': list(dict(CANONICAL_SYSTEM_ROLES)[nom]), 'est_systeme': True})
        qui = get_user_model().objects.create_user(
            username=f'droits-{nom}', password='x', company=self.co, role_legacy='normal', role=role)
        modele = apps.get_model
        self.fiches['mon_lead'] = modele('crm', 'Lead').objects.create(
            company=self.co, nom='Alaoui', owner=qui)
        self.fiches['mon_chantier'] = modele('installations', 'Installation').objects.create(
            company=self.co, client=self.client_crm, reference=f'CHT-{qui.pk}',
            created_by=self.auteur, technicien_responsable=qui)
        return qui

    def document(self, *fiches, **champs):
        self.numero += 1
        doc = Document.objects.create(**{
            'company': self.co, 'folder': self.dossier, 'nom': f'doc-{self.numero}.pdf',
            'created_by': self.auteur, **champs})
        doc.version_lue = DocumentVersion.objects.create(
            company=self.co, document=doc, version=1, file_key=f'attachments/doc-{self.numero}',
            filename=doc.nom, mime='application/pdf', size=9)
        for fiche in fiches:
            DocumentLien.objects.create(
                company=self.co, document=doc, object_id=fiche.pk,
                content_type=ContentType.objects.get_for_model(type(fiche)))
        return doc

    def piece(self, fiche, qui=None):
        self.numero += 1
        return Attachment.objects.create(
            company=self.co, content_type=ContentType.objects.get_for_model(type(fiche)),
            object_id=fiche.pk, filename=f'piece-{self.numero}.pdf', mime='application/pdf', size=9,
            file_key=f'attachments/piece-{self.numero}', uploaded_by=qui or self.auteur)

    @staticmethod
    def api(qui):
        api = APIClient()
        api.force_authenticate(qui)
        return api


def lignes(reponse):
    corps = reponse.data
    return {ligne['id'] for ligne in (corps.get('results', corps) if isinstance(corps, dict) else corps)}


class DocumentsDeLaBibliothequeTests(SocieteAvecTousLesRoles):
    """Un document rangé dans la bibliothèque, relié ou non à une fiche."""

    def jouer(self, geste, fiche, attendu):
        """``geste`` par chaque rôle sur un document relié à sa fiche ``ouverte``
        ou ``fermee``, ou à ``aucune``. ``attendu(rôle)`` : le code HTTP."""
        for nom, paire in FICHES.items():
            cle = {'ouverte': paire[0], 'fermee': paire[1]}.get(fiche)
            if fiche != 'aucune' and cle is None:
                continue
            with self.subTest(role=nom):
                qui = self.compte(nom)
                doc = self.document(*([self.fiches[cle]] if cle else []))
                self.assertEqual(geste(self.api(qui), doc), attendu(nom))

    def lit(self, nom):
        return 200 if nom in LISENT else 403

    def ecrit(self, nom):
        return 200 if nom in ECRIVENT else 403

    def partage(self, nom):
        return 201 if nom in PARTAGENT else 403

    def ferme(self, autorises):
        return lambda nom: ABSENT if nom in autorises else 403

    @staticmethod
    def lister(api, doc):
        reponse = api.get(f'{GED}documents/', {'search': doc.nom})
        return 403 if reponse.status_code == 403 else (200 if doc.pk in lignes(reponse) else ABSENT)

    @staticmethod
    def ouvrir(api, doc):
        return api.get(f'{GED}documents/{doc.pk}/').status_code

    @staticmethod
    def telecharger(api, doc):
        return api.get(f'{GED}versions/{doc.version_lue.pk}/apercu/').status_code

    @staticmethod
    def partager(api, doc):
        return api.post(f'{GED}partages/', {'document': doc.pk}, format='json').status_code

    @staticmethod
    def delier(api, doc):
        return api.delete(f'{GED}liens/{doc.liens.get().pk}/').status_code

    @staticmethod
    def supprimer(api, doc):
        return api.post(f'{GED}documents/{doc.pk}/mettre-en-corbeille/').status_code

    @staticmethod
    def restaurer(api, doc):
        Document.objects.filter(pk=doc.pk).update(supprime_le=timezone.now())
        return api.post(f'{GED}documents/{doc.pk}/restaurer-corbeille/').status_code

    def test_lister_fiche_ouverte(self):
        self.jouer(self.lister, 'ouverte', self.lit)

    def test_lister_fiche_fermee(self):
        self.jouer(self.lister, 'fermee', self.ferme(LISENT))

    def test_lister_sans_fiche(self):
        self.jouer(self.lister, 'aucune', self.lit)

    def test_ouvrir_fiche_ouverte(self):
        self.jouer(self.ouvrir, 'ouverte', self.lit)

    def test_ouvrir_fiche_fermee(self):
        self.jouer(self.ouvrir, 'fermee', self.ferme(LISENT))

    def test_ouvrir_sans_fiche(self):
        self.jouer(self.ouvrir, 'aucune', self.lit)

    def test_telecharger_fiche_ouverte(self):
        self.jouer(self.telecharger, 'ouverte', self.lit)

    def test_telecharger_fiche_fermee(self):
        self.jouer(self.telecharger, 'fermee', self.ferme(LISENT))

    def test_telecharger_sans_fiche(self):
        self.jouer(self.telecharger, 'aucune', self.lit)

    def test_partager_fiche_ouverte(self):
        self.jouer(self.partager, 'ouverte', self.partage)

    def test_partager_fiche_fermee(self):
        self.jouer(self.partager, 'fermee', self.ferme(PARTAGENT))

    def test_partager_sans_fiche(self):
        self.jouer(self.partager, 'aucune', self.partage)

    def test_delier_fiche_ouverte(self):
        self.jouer(self.delier, 'ouverte', lambda nom: 204 if nom in ECRIVENT else 403)

    def test_delier_fiche_fermee(self):
        self.jouer(self.delier, 'fermee', self.ferme(ECRIVENT))

    def test_supprimer_fiche_ouverte(self):
        self.jouer(self.supprimer, 'ouverte', self.ecrit)

    def test_supprimer_fiche_fermee(self):
        self.jouer(self.supprimer, 'fermee', self.ferme(ECRIVENT))

    def test_supprimer_sans_fiche(self):
        self.jouer(self.supprimer, 'aucune', self.ecrit)

    def test_restaurer_fiche_ouverte(self):
        self.jouer(self.restaurer, 'ouverte', self.ecrit)

    def test_restaurer_fiche_fermee(self):
        self.jouer(self.restaurer, 'fermee', self.ferme(ECRIVENT))

    def test_restaurer_sans_fiche(self):
        self.jouer(self.restaurer, 'aucune', self.ecrit)

    def test_aucune_autre_adresse_n_ouvre_un_document_ferme(self):
        """Par son numéro, celui de sa version, sa vignette ou la recherche."""
        api, doc = self.api(self.compte('Commercial')), self.document(self.fiches['devis'])
        DocumentVersion.objects.filter(document=doc).update(checksum='b' * 64)
        for adresse in (
                f'documents/{doc.pk}/historique/', f'documents/{doc.pk}/timeline/',
                f'versions/{doc.version_lue.pk}/', f'vignettes/document/{doc.pk}/'):
            with self.subTest(adresse):
                self.assertEqual(api.get(f'{GED}{adresse}').status_code, ABSENT)
        self.assertEqual(lignes(api.get(f'{GED}versions/', {'document': doc.pk})), set())
        self.assertEqual(lignes(api.get(f'{GED}liens/', {'document': doc.pk})), set())
        self.assertEqual(api.get(f'{GED}pieces/recherche/', {'q': doc.nom}).data['total'], 0)
        self.assertIsNone(api.get(f'{GED}pieces/deja-la/', {'empreinte': 'b' * 64}).data['document'])
        self.assertEqual(api.post(f'{GED}documents/{doc.pk}/favori/').status_code, ABSENT)

    def test_une_seule_fiche_ouverte_suffit_et_l_autre_reste_tue(self):
        qui = self.compte('Commercial')
        doc = self.document(self.fiches['devis'], self.fiches['mon_lead'])
        api = self.api(qui)
        self.assertEqual(self.ouvrir(api, doc), 200)
        liens = api.get(f'{GED}liens/', {'document': doc.pk}).data
        modeles = [lien['target_model'] for lien in liens.get('results', liens)]
        self.assertEqual(modeles, ['crm.lead'])

    def test_on_ne_relie_pas_a_une_fiche_fermee(self):
        api, doc = self.api(self.compte('Commercial')), self.document()
        for cle, model, attendu in (('devis', 'ventes.devis', 404), ('mon_lead', 'crm.lead', 201)):
            self.assertEqual(api.post(f'{GED}liens/', {
                'document': doc.pk, 'model': model, 'id': self.fiches[cle].pk}, format='json').status_code, attendu)

    def test_reste_a_soi_ce_qu_on_a_depose_ou_recu(self):
        """Son propre dépôt, son coffre, et le document qu'un droit d'accès ouvre
        à son nom ou à son rôle."""
        qui, devis = self.compte('Commercial'), self.fiches['devis']
        coffre = Coffre.objects.create(company=self.co, nom='À moi', proprietaire=qui)
        nomme, du_role, autre = (self.document(devis) for _ in range(3))
        for doc, pour in ((nomme, {'utilisateur': qui}), (du_role, {'role': qui.role})):
            AclGed.objects.create(company=self.co, document=doc, niveau='lecture', **pour)
        siens = (self.document(devis, created_by=qui), self.document(devis, coffre=coffre), nomme, du_role)
        api = self.api(qui)
        self.assertEqual([self.ouvrir(api, d) for d in siens], [200] * 4)
        self.assertEqual(self.ouvrir(api, autre), ABSENT)


class PiecesJointesDesFichesTests(SocieteAvecTousLesRoles):
    """Une pièce jointe tient toujours à une fiche : elle la suit."""

    def jouer(self, geste, fiche, attendu):
        for nom, paire in FICHES.items():
            cle = paire[0] if fiche == 'ouverte' else paire[1]
            if cle is None:
                continue
            with self.subTest(role=nom):
                qui = self.compte(nom)
                self.assertEqual(geste(self.api(qui), self.fiches[cle], qui), attendu(nom))

    def lister(self, api, fiche, qui):
        piece = self.piece(fiche)
        type_ = ContentType.objects.get_for_model(type(fiche))
        cible = api.get(PIECES, {'model': f'{type_.app_label}.{type_.model}', 'id': fiche.pk})
        listes = [piece.pk in lignes(r) for r in (api.get(PIECES), api.get(f'{PIECES}all/'), cible)]
        self.assertEqual(len(set(listes)), 1, 'les trois listes disent la même chose')
        return 200 if listes[0] else ABSENT

    def ouvrir(self, api, fiche, qui):
        return api.get(f'{PIECES}{self.piece(fiche).pk}/').status_code

    def telecharger(self, api, fiche, qui):
        return api.get(f'{PIECES}{self.piece(fiche).pk}/download/').status_code

    def supprimer(self, api, fiche, qui):
        return api.delete(f'{PIECES}{self.piece(fiche).pk}/').status_code

    def restaurer(self, api, fiche, qui):
        piece = self.piece(fiche)
        self.assertEqual(self.api(self.auteur).delete(f'{PIECES}{piece.pk}/').status_code, 204)
        return api.post(f'{PIECES}{piece.pk}/restaurer/').status_code

    def test_lister_fiche_ouverte(self):
        self.jouer(self.lister, 'ouverte', lambda nom: 200)

    def test_lister_fiche_fermee(self):
        self.jouer(self.lister, 'fermee', lambda nom: ABSENT)

    def test_ouvrir_fiche_ouverte(self):
        self.jouer(self.ouvrir, 'ouverte', lambda nom: 200)

    def test_ouvrir_fiche_fermee(self):
        self.jouer(self.ouvrir, 'fermee', lambda nom: ABSENT)

    def test_telecharger_fiche_ouverte(self):
        self.jouer(self.telecharger, 'ouverte', lambda nom: 200)

    def test_telecharger_fiche_fermee(self):
        self.jouer(self.telecharger, 'fermee', lambda nom: ABSENT)

    def test_supprimer_la_piece_d_un_collegue_fiche_ouverte(self):
        self.jouer(self.supprimer, 'ouverte', lambda nom: 204 if nom in ADMINISTRATEURS else 403)

    def test_supprimer_fiche_fermee(self):
        self.jouer(self.supprimer, 'fermee', lambda nom: ABSENT)

    def test_restaurer_fiche_fermee(self):
        self.jouer(self.restaurer, 'fermee', lambda nom: ABSENT)

    def test_supprimer_puis_restaurer_sa_propre_piece(self):
        """Sur un lead et un chantier, chacun reprend ce qu'il a ajouté."""
        for nom, cle in (('Commercial', 'mon_lead'), ('Technicien', 'mon_chantier')):
            with self.subTest(role=nom):
                qui = self.compte(nom)
                api, piece = self.api(qui), self.piece(self.fiches[cle], qui)
                self.assertEqual(api.delete(f'{PIECES}{piece.pk}/').status_code, 204)
                self.assertEqual(api.get(f'{PIECES}{piece.pk}/').status_code, ABSENT)
                self.assertEqual(api.post(f'{PIECES}{piece.pk}/restaurer/').status_code, 200)
                self.assertEqual(api.get(f'{PIECES}{piece.pk}/').status_code, 200)

    def test_restaurer_la_piece_d_un_collegue_fiche_ouverte(self):
        for nom, cle, attendu in (
                ('Directeur', 'mon_lead', 200), ('Commercial', 'mon_lead', 403), ('Technicien', 'mon_chantier', 403)):
            with self.subTest(role=nom):
                qui = self.compte(nom)
                self.assertEqual(self.restaurer(self.api(qui), self.fiches[cle], qui), attendu)

    def test_partager_une_piece_jointe_passe_par_la_bibliotheque(self):
        """Aucun lien client ne part d'une pièce jointe : il faut un document."""
        piece = self.piece(self.fiches['devis'])
        reponse = self.api(self.compte('Directeur')).post(
            f'{GED}partages/', {'attachment': piece.pk}, format='json')
        self.assertEqual(reponse.status_code, 400)

    def test_ni_vignette_ni_compteur_ni_phase_d_une_fiche_fermee(self):
        fiche = self.fiches['devis']
        piece, api = self.piece(fiche), self.api(self.compte('Commercial'))
        self.assertEqual(api.get(f'{GED}vignettes/piece/{piece.pk}/').status_code, ABSENT)
        self.assertEqual(api.get('/api/django/records/attachments-count/', {
            'model': 'ventes.devis', 'id': fiche.pk}).data['count'], 0)
        phase = api.patch(f'{PIECES}{piece.pk}/phase/', {'phase': 'avant'}, format='json')
        self.assertIn(phase.status_code, (403, 404))
        self.assertEqual(api.get(f'{GED}pieces/', {'model': 'ventes.devis', 'id': fiche.pk}).status_code, ABSENT)


class ClientDuPortailTests(SocieteAvecTousLesRoles):
    """Le client ne connaît que « Mes documents », et seulement ce qu'on lui a
    partagé nommément ; la bibliothèque et les pièces jointes lui sont fermées."""

    MES_DOCUMENTS = '/api/django/portail/mes-documents/'

    def setUp(self):
        super().setUp()
        from apps.portail.services import provisionner_compte_portail_client
        type(self.client_crm).objects.filter(pk=self.client_crm.pk).update(email='alaoui@example.invalid')
        compte, _ = provisionner_compte_portail_client(self.co, self.client_crm.id)
        compte.must_change_password = False
        compte.save(update_fields=['must_change_password'])
        self.portail = self.api(compte)
        voisin = apps.get_model('crm', 'Client').objects.create(company=self.co, nom='Voisin')
        self.recu, self.du_voisin = self.document(), self.document()
        for doc, client in ((self.recu, self.client_crm), (self.du_voisin, voisin)):
            AclGed.objects.create(company=self.co, document=doc, client=client, niveau='lecture')
        # Relié à SON devis, mais jamais partagé avec lui.
        self.non_partage = self.document(self.fiches['devis'])

    def test_portail_liste_ouvre_et_telecharge_ce_qu_on_lui_partage(self):
        self.assertEqual({d['id'] for d in self.portail.get(self.MES_DOCUMENTS).data['results']}, {self.recu.pk})
        with mock.patch('apps.records.storage.fetch_attachment', return_value=(b'%PDF-1.4', None)), \
                mock.patch('apps.portail.views_client.contenu_diffusable',
                           return_value=(self.recu.version_lue, b'%PDF-1.4', 'application/pdf', None)):
            for doc, attendu in ((self.recu, 200), (self.du_voisin, ABSENT), (self.non_partage, ABSENT)):
                adresse = f'{self.MES_DOCUMENTS}{doc.pk}/'
                self.assertEqual(self.portail.get(adresse).status_code, attendu)
                self.assertEqual(self.portail.get(f'{adresse}telecharger/').status_code, attendu)

    def test_portail_ne_partage_ne_supprime_ni_ne_restaure(self):
        for geste in ('delete', 'put', 'patch'):
            self.assertIn(getattr(self.portail, geste)(
                f'{self.MES_DOCUMENTS}{self.recu.pk}/').status_code, (403, 404, 405))
        self.assertTrue(Document.objects.filter(pk=self.recu.pk, supprime_le=None).exists())

    def test_portail_aucune_adresse_de_l_erp(self):
        piece, doc = self.piece(self.fiches['devis']), self.recu
        lien = self.non_partage.liens.get()
        for methode, adresse in (
                ('get', f'{GED}documents/'), ('get', f'{GED}documents/{doc.pk}/'),
                ('get', f'{GED}versions/{doc.version_lue.pk}/apercu/'), ('post', f'{GED}partages/'),
                ('delete', f'{GED}liens/{lien.pk}/'), ('post', f'{GED}documents/{doc.pk}/mettre-en-corbeille/'),
                ('post', f'{GED}documents/{doc.pk}/restaurer-corbeille/'), ('get', f'{GED}pieces/recherche/?q=doc'),
                ('get', f'{GED}vignettes/document/{doc.pk}/'), ('get', PIECES), ('get', f'{PIECES}all/'),
                ('get', f'{PIECES}{piece.pk}/'), ('get', f'{PIECES}{piece.pk}/download/'),
                ('delete', f'{PIECES}{piece.pk}/'), ('post', f'{PIECES}{piece.pk}/restaurer/')):
            with self.subTest(f'{methode} {adresse}'):
                self.assertEqual(getattr(self.portail, methode)(adresse).status_code, 403)
