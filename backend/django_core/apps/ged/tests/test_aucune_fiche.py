"""« Ne concerne aucune fiche » : le document quitte « À classer », sans bouger."""
from apps.ged.models import AclGed, DocumentActivity, DocumentLien
from apps.ged.tests.test_droits_des_documents import GED, SocieteAvecTousLesRoles
from authentication.models import Company
from django.contrib.contenttypes.models import ContentType

LISTE = f'{GED}pieces/a-classer/'


class AucuneFicheTests(SocieteAvecTousLesRoles):
    def setUp(self):
        super().setUp()
        self.statuts = self.document(nom='Statuts.pdf', custom_data={'numero': 'RC-1'})
        self.url = f'{LISTE}{self.statuts.pk}/aucune-fiche/'
        self.directeur = self.api(self.auteur)

    def a_classer(self):
        return [ligne['id'] for ligne in self.directeur.get(LISTE).data['documents']]

    def donnees(self):
        self.statuts.refresh_from_db()
        return self.statuts.custom_data

    def test_le_document_quitte_la_liste_et_peut_y_revenir(self):
        self.assertEqual(self.a_classer(), [self.statuts.pk])
        for geste, reste, donnees in (
                (self.directeur.post, [], {'numero': 'RC-1', 'aucune_fiche': True}),
                (self.directeur.post, [], {'numero': 'RC-1', 'aucune_fiche': True}),
                (self.directeur.delete, [self.statuts.pk], {'numero': 'RC-1'})):
            self.assertEqual(geste(self.url).status_code, 204)
            self.assertEqual((self.a_classer(), self.donnees()), (reste, donnees))
        self.assertEqual(self.statuts.folder_id, self.dossier.pk)
        self.assertEqual(
            list(DocumentActivity.objects.filter(document=self.statuts).order_by('pk').values_list(
                'message', 'utilisateur')),
            [('Ne concerne aucune fiche.', self.auteur.pk), ('Remis dans « À classer ».', self.auteur.pk)])

    def test_les_metadonnees_saisies_ne_le_remettent_pas(self):
        self.directeur.post(self.url)
        reponse = self.directeur.patch(f'{GED}documents/{self.statuts.pk}/', {'custom_data': {}}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(self.a_classer(), [])

    def test_le_relier_ensuite_efface_la_mention(self):
        self.directeur.post(self.url)
        lien = DocumentLien.objects.create(
            company=self.co, document=self.statuts, object_id=self.client_crm.pk,
            content_type=ContentType.objects.get_for_model(type(self.client_crm)))
        self.assertEqual(self.donnees(), {'numero': 'RC-1'})
        lien.delete()
        self.assertEqual(self.a_classer(), [self.statuts.pk])

    def test_sans_le_droit_de_gerer_les_documents_c_est_refuse(self):
        qui = self.compte('Commercial responsable')
        self.assertEqual(self.api(qui).post(self.url).status_code, 204)
        qui.role.permissions = [p for p in qui.role.permissions if p != 'ged_gerer']
        qui.role.save()
        self.assertEqual(self.api(qui).delete(self.url).status_code, 403)
        self.assertEqual(self.donnees(), {'numero': 'RC-1', 'aucune_fiche': True})

    def test_qui_ne_relie_pas_ne_le_dit_pas(self):
        lecteur, responsable = self.compte('Viewer'), self.compte('Commercial responsable')
        self.assertEqual(self.api(lecteur).post(self.url).status_code, 403)
        AclGed.objects.create(company=self.co, folder=self.dossier, niveau='lecture', utilisateur=responsable)
        self.assertEqual(self.api(responsable).post(self.url).status_code, 403)
        voisin = type(self.auteur).objects.create_user(
            username='voisin', password='x', role_legacy='admin',
            company=Company.objects.create(nom='voisin', slug='voisin'))
        self.assertEqual(self.api(voisin).post(self.url).status_code, 404)
        self.assertEqual(self.a_classer(), [self.statuts.pk])
