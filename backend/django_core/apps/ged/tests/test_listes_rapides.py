"""Chaque liste de Documents lit la base autant de fois pour 3 documents que
pour 15 : c'est ce qui la garde rapide à 5 000. Joué en Directeur et en
Commercial, dont les droits demandent plus de lectures.
"""
from django.apps import apps
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.ged import services
from apps.ged.models import DocumentTag, DocumentTagAssignment, FavoriGed, PartageGed, SignataireDemande

from .test_droits_des_documents import GED, SocieteAvecTousLesRoles


class ListesRapidesTests(SocieteAvecTousLesRoles):
    #: Lectures permises : (Directeur, Commercial). Mesuré, plus une petite marge.
    LISTES = {
        'dossiers/': (4, 5), 'documents/?folder={dossier}': (12, 24), 'documents/corbeille/': (5, 14),
        'documents/recherche/?q=contrat': (6, 15), 'pieces/recherche/?q=contrat+alaoui': (32, 64),
        'pieces/a-classer/': (20, 40), 'partages/': (5, 24), 'demandes-signature/': (5, 14),
    }

    def remplir(self, combien, qui):
        etiquette, _ = DocumentTag.objects.get_or_create(company=self.co, nom='Contrat', slug='contrat')
        for _ in range(combien):
            client = apps.get_model('crm', 'Client').objects.create(company=self.co, nom=f'Alaoui {self.numero}')
            piste = apps.get_model('crm', 'Lead').objects.create(company=self.co, nom=client.nom, owner=qui)
            doc = self.document(client, piste, nom=f'Contrat {self.numero}', locked_by=self.auteur)
            services.update_search_vector(doc)
            self.document(piste, nom='Jeté', supprime_le=timezone.now(), supprime_par=self.auteur)
            self.document(nom=f'Contrat {client.nom}')
            self.piece(piste)
            DocumentTagAssignment.objects.create(company=self.co, document=doc, tag=etiquette)
            FavoriGed.objects.create(company=self.co, utilisateur=qui, document=doc)
            PartageGed.objects.create(
                company=self.co, document=doc, token=f'jeton-{self.numero}', created_by=self.auteur)
            demande = services.demander_signature(
                doc, signataire_nom='A', signataire_email='', company=self.co, notifier=False)
            for nom in ('Alice', 'Karim'):
                SignataireDemande.objects.create(company=self.co, demande=demande, nom=nom)

    def lectures(self, api, chemin):
        api.get(chemin)  # les types de fiches se gardent en mémoire
        with CaptureQueriesContext(connection) as lues:
            reponse = api.get(chemin)
        self.assertEqual(reponse.status_code, 200)
        corps = reponse.json()
        total = corps if isinstance(corps, list) else next(v for v in corps.values() if isinstance(v, list))
        return len(lues), len(total)

    def test_le_nombre_de_lectures_ne_suit_pas_le_nombre_de_documents(self):
        for rang, nom in enumerate(('Directeur', 'Commercial')):
            qui = self.compte(nom)
            api = self.api(qui)
            adresses = {liste: GED + liste.format(dossier=self.dossier.pk) for liste in self.LISTES}
            self.remplir(3, qui)
            avant = {liste: self.lectures(api, adresse) for liste, adresse in adresses.items()}
            self.remplir(12, qui)
            for liste, adresse in adresses.items():
                with self.subTest(qui=nom, liste=liste):
                    lues, lignes = self.lectures(api, adresse)
                    self.assertEqual(lues, avant[liste][0])
                    self.assertLessEqual(lues, self.LISTES[liste][rang])
                    if liste != 'dossiers/':
                        self.assertGreater(lignes, avant[liste][1])
