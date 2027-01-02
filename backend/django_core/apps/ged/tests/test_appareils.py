"""Le certificat du fabricant se joint à un appareil et se retrouve chez le client."""
from unittest import mock

from django.contrib.contenttypes.models import ContentType
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.ged.appareils import papiers_des_appareils
from apps.ged.a_classer import _mots
from apps.ged.effacement import chemins_vers, couper_les_liens
from apps.ged.models import DocumentLien, PartageGed
from apps.ged.tests.test_droits_des_documents import GED, SocieteAvecTousLesRoles
from apps.records.models import Attachment
from apps.sav.models import Equipement
from apps.stock.models import Produit
from authentication.models import Company
from core import platform

CIBLES = platform.record_targets


class AppareilsTests(SocieteAvecTousLesRoles):
    def setUp(self):
        super().setUp()
        self.produit = Produit.objects.create(company=self.co, nom='Deye 6K', prix_vente=1)
        self.chantier = self.fiches['chantier']
        self.pose = self.appareil('SN-2311-0045', installation=self.chantier)
        self.comptoir = self.appareil('SN-2311-0046', client_vente=self.client_crm)
        self.sav_pret()

    def sav_pret(self):
        """Ce que le SAV ajoute à son manifeste."""
        pret = mock.patch.object(platform, 'record_targets', lambda *a, **k: {*CIBLES(*a, **k), 'sav.equipement'})
        pret.start()
        self.addCleanup(mock.patch.stopall)

    def appareil(self, numero, **champs):
        return Equipement.objects.create(
            company=self.co, produit=self.produit, numero_serie=numero, created_by=self.auteur, **champs)

    def lier(self, document, *appareils, qui=None):
        return [self.api(qui or self.auteur).post(f'{GED}liens/', {
            'document': document.pk, 'model': 'sav.equipement', 'id': a.pk}, format='json').status_code
            for a in appareils]

    def noms(self, qui, model, pk):
        reponse = self.api(qui).get(f'{GED}pieces/', {'model': model, 'id': pk})
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return [(p['nom'], (p['origine'] or {}).get('libelle')) for p in reponse.data]

    def test_un_certificat_pour_deux_appareils_se_lit_partout(self):
        certificat = self.document(nom='Certificat Deye.pdf')
        self.assertEqual(self.lier(certificat, self.pose, self.comptoir), [201, 201])
        for model, pk, origine in (
                ('sav.equipement', self.pose.pk, None),
                ('crm.client', self.client_crm.pk, 'matériel Deye 6K n° SN-2311-0046'),
                ('installations.installation', self.chantier.pk, 'matériel Deye 6K n° SN-2311-0045')):
            with self.subTest(model=model):
                self.assertEqual(self.noms(self.auteur, model, pk), [('Certificat Deye.pdf', origine)])
        trouves = self.api(self.auteur).get(f'{GED}pieces/recherche/', {'q': 'SN-2311-0046'}).data['pieces']
        self.assertEqual([p['id'] for p in trouves], [certificat.pk])
        self.assertEqual(
            {pk: [p['nom'] for p in lignes] for pk, lignes in papiers_des_appareils(
                self.auteur, [self.pose.pk, self.comptoir.pk]).items()},
            {self.pose.pk: ['Certificat Deye.pdf'], self.comptoir.pk: ['Certificat Deye.pdf']})

    def test_un_fichier_joint_a_l_appareil_compte_et_un_appareil_sans_papier_se_dit(self):
        Attachment.objects.create(
            company=self.co, content_type=ContentType.objects.get_for_model(Equipement), object_id=self.pose.pk,
            file_key='attachments/x', filename='garantie.pdf', mime='application/pdf', size=3)
        papiers = papiers_des_appareils(self.auteur, [self.pose.pk, self.comptoir.pk, 999999])
        self.assertEqual([p['nom'] for p in papiers[self.pose.pk]], ['garantie.pdf'])
        self.assertEqual((papiers[self.comptoir.pk], len(papiers)), ([], 2))

    def test_le_cout_ne_grandit_pas_avec_le_parc(self):
        def cout(appareils):
            with CaptureQueriesContext(connection) as requetes:
                papiers_des_appareils(self.auteur, [a.pk for a in appareils])
            return len(requetes)
        self.lier(self.document(), self.pose)
        papiers_des_appareils(self.auteur, [self.pose.pk])
        un = cout([self.pose])
        autres = [self.appareil(f'SN-9-{i}', client_vente=self.client_crm) for i in range(8)]
        for a in autres:
            self.lier(self.document(), a)
        self.assertEqual(cout([self.pose, *autres]), un)

    def test_les_droits_du_sav_tiennent(self):
        prive = self.document(nom='Certificat.pdf', created_by=self.auteur)
        self.lier(prive, self.pose)
        voisin = type(self.auteur).objects.create_user(
            username='voisin', password='x', role_legacy='admin',
            company=Company.objects.create(nom='voisin', slug='voisin'))
        self.assertEqual(papiers_des_appareils(voisin, [self.pose.pk]), {})
        sans_droit = self.compte('Commercial')
        sans_droit.role.permissions = [p for p in sans_droit.role.permissions if p != 'equipement_voir']
        sans_droit.role.save()
        self.assertEqual(papiers_des_appareils(sans_droit, [self.pose.pk]), {})

    def test_le_nom_du_fichier_propose_l_appareil(self):
        for numero in ('SN-2311-0047', 'SN23110045', '2207123456', '2311A0045', 'HV-2A31-7'):
            appareil = self.appareil(numero, client_vente=self.client_crm)
            document = self.document(nom=f'Garantie_{numero}.pdf')
            lignes = self.api(self.auteur).get(f'{GED}pieces/a-classer/').data['documents']
            propositions = next(ligne['propositions'] for ligne in lignes if ligne['id'] == document.pk)
            with self.subTest(numero):
                self.assertEqual(
                    [p['id'] for p in propositions if p['model'] == 'sav.equipement'], [appareil.pk])

    def test_une_date_n_est_pas_un_numero_de_serie(self):
        for nom in ('IMG_20270102.jpg', 'scan 2027-01-02.pdf', 'WhatsApp Image 2027-01-02 at 10.11.12.jpeg'):
            self.assertFalse([mot for mot in _mots(nom) if any(c.isdigit() for c in mot)], nom)

    def test_effacer_un_client_ne_coupe_pas_le_certificat_d_un_autre(self):
        autre = type(self.client_crm).objects.create(company=self.co, nom='Autre')
        certificat, contrat = self.document(nom='Certificat.pdf'), self.document(nom='Contrat.pdf')
        self.lier(certificat, self.comptoir, self.appareil('SN-9', client_vente=autre))
        self.lier(contrat, self.comptoir)
        partages = [PartageGed.objects.create(company=self.co, document=d) for d in (certificat, contrat)]
        couper_les_liens(self.co, 'client', self.client_crm.pk)
        self.assertEqual([type(p).objects.get(pk=p.pk).actif for p in partages], [True, False])
        DocumentLien.objects.create(
            company=self.co, document=certificat, object_id=self.client_crm.pk,
            content_type=ContentType.objects.get_for_model(type(self.client_crm)))
        couper_les_liens(self.co, 'client', self.client_crm.pk)
        self.assertFalse(PartageGed.objects.get(pk=partages[0].pk).actif)

    def test_l_appareil_mene_a_son_client_avec_ou_sans_chantier(self):
        for appareil in (self.pose, self.comptoir):
            chemins = chemins_vers(Equipement, 'client')
            clients = {*Equipement.objects.filter(pk=appareil.pk).values_list(*chemins).get()} - {None}
            self.assertEqual(clients, {self.client_crm.pk})

    def test_avant_le_sav_rien_ne_change(self):
        mock.patch.stopall()
        document = self.document()
        self.assertEqual(self.lier(document, self.pose), [400])
        DocumentLien.objects.create(
            company=self.co, document=document, object_id=self.comptoir.pk,
            content_type=ContentType.objects.get_for_model(Equipement))
        self.assertEqual(self.noms(self.auteur, 'crm.client', self.client_crm.pk), [])
        self.assertEqual(papiers_des_appareils(self.auteur, [self.comptoir.pk]), {})
