"""Revue chantier du 26/10/2026 — fin de chantier : réception, pack de remise,
portail client, clôture.

Nouveau fichier car : lanes parallèles file-disjointes de la revue chantier du
26/10/2026.

Couvre :
  * G1 — la pièce « garanties » du pack de remise est PRÉSENTE dès que le parc
    va produire les dates de garantie à la réception (chaque produit qui
    entrera au parc a une durée de garantie), sinon son détail nomme les
    produits sans durée (« Garantie non renseignée : … ») — fin du cercle
    « il faut un équipement garanti pour passer la remise qui crée le parc » ;
  * G5/G6 — le bon de livraison figé au geste « signer-client » est partagé
    avec le client (« Mes documents » du portail), lui seul (ACHT1532) ; l'e-mail « jalon Réception atteint » le dit ;
  * G14 — `avertissements_cloture` : phrases consultatives (jamais un
    blocage), exposées sur le détail d'un chantier « Réceptionné » seulement ;
  * P29 — la ligne d'historique « Chantier créé » dit l'acceptation client en
    ligne quand il n'y a pas d'utilisateur (plus de « par ? »).

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.installations.tests_revue_chantier_reception"
"""
import datetime
import io
import itertools
from datetime import date
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import SimpleTestCase, TestCase
from PIL import Image
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client, Lead
from apps.installations.depot_as_built import indice_suivant
from apps.installations.models import (
    CommissioningRecord, DocumentProjet, Installation, InstallationActivity,
    JalonProjet, RevisionDocument,
)
from apps.installations.nom_client import nom_personne_trace
from apps.installations.services import (
    _apply_reception_handover, _notifier_client_jalon_atteint,
    assemble_handover_pieces, avertissements_cloture,
    create_installation_from_devis, ensure_checklist_items,
    ensure_commissioning_record, seed_stages, verifier_transition_statut,
)
from apps.records.models import Attachment
from apps.roles.models import Role
from apps.sav.models import Equipement
from apps.stock.models import Categorie, Produit
from apps.ventes.models import (
    Devis, Facture, LigneDevis, Paiement, RegulatoryDossier,
)
from authentication.models import Company
from core.dates import aujourd_hui_local

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations/chantiers'
SIG = ('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAf'
       'FcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==')
SIG_B = ('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAf'
         'FcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==')


def make_company():
    n = next(_seq)
    return Company.objects.create(slug=f'rcr-co-{n}', nom=f'RCR Co {n}')


def make_user(company, role='responsable'):
    return User.objects.create_user(
        username=f'rcr-{next(_seq)}', password='x',
        role_legacy=role, company=company)


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def make_client(company):
    n = next(_seq)
    return Client.objects.create(
        company=company, nom='Alaoui', prenom='RCR',
        email=f'rcr-{n}@example.invalid', telephone=f'+2126000{n:05d}')


def make_installation(company, client=None, **extra):
    n = next(_seq)
    extra.setdefault('statut', Installation.Statut.INSTALLE)
    return Installation.objects.create(
        company=company, reference=f'CHT-RCR-{n}', client=client, **extra)


def make_produit(company, nom, type_equipement=None, garantie_mois=None):
    n = next(_seq)
    categorie = None
    if type_equipement:
        categorie, _ = Categorie.objects.get_or_create(
            company=company, nom=f'Cat {type_equipement}',
            defaults={'type_equipement': type_equipement})
    return Produit.objects.create(
        company=company, nom=nom, sku=f'RCR-{n}', categorie=categorie,
        prix_vente=Decimal('100'), garantie_mois=garantie_mois)


def ligne(produit, designation=None, quantite=1):
    return {'produit_id': produit.id,
            'designation': designation or produit.nom, 'quantite': quantite}


def piece(resume, type_piece):
    return next(p for p in resume['pieces'] if p['type'] == type_piece)


class GarantiesPieceTests(TestCase):
    """G1 — fin du cercle « garantie exigée avant le parc qui la crée »."""

    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)

    def test_presente_quand_chaque_produit_du_parc_a_une_garantie(self):
        onduleur = make_produit(
            self.company, 'Onduleur G1', 'onduleur', garantie_mois=60)
        cable = make_produit(self.company, 'Câble G1', 'cable')  # hors parc
        inst = make_installation(self.company)
        inst.bom = [ligne(onduleur), ligne(cable, quantite=50)]
        inst.save(update_fields=['bom'])
        self.assertFalse(inst.equipements.exists())
        garanties = piece(assemble_handover_pieces(inst), 'garanties')
        self.assertTrue(garanties['present'], garanties)
        self.assertIsNone(garanties['detail'])
        self.assertIn('1 produit(s) garanti(s)', garanties['reference'])

    def test_absente_et_detail_nomme_les_produits_sans_garantie(self):
        garanti = make_produit(
            self.company, 'Panneau G1', 'panneau', garantie_mois=120)
        sans = make_produit(self.company, 'Onduleur X', 'onduleur')
        inst = make_installation(self.company)
        inst.bom = [ligne(garanti), ligne(sans, 'Onduleur X')]
        inst.save(update_fields=['bom'])
        garanties = piece(assemble_handover_pieces(inst), 'garanties')
        self.assertFalse(garanties['present'])
        self.assertEqual(
            garanties['detail'], 'Garantie non renseignée : Onduleur X')

    def test_nomenclature_vide_ou_hors_parc_ne_vaut_pas_garantie(self):
        cable = make_produit(self.company, 'Câble G1', 'cable')
        vide = make_installation(self.company)
        hors_parc = make_installation(self.company)
        hors_parc.bom = [ligne(cable, quantite=20)]
        hors_parc.save(update_fields=['bom'])
        for inst in (vide, hors_parc):
            garanties = piece(assemble_handover_pieces(inst), 'garanties')
            self.assertFalse(garanties['present'])
            self.assertIsNone(garanties['detail'])

    def test_un_equipement_garanti_existant_suffit_toujours(self):
        produit = make_produit(self.company, 'Onduleur G1', 'onduleur')
        inst = make_installation(self.company)
        Equipement.objects.create(
            company=self.company, installation=inst, produit=produit,
            date_fin_garantie=date(2030, 1, 1))
        garanties = piece(assemble_handover_pieces(inst), 'garanties')
        self.assertTrue(garanties['present'])
        self.assertEqual(garanties['reference'], '1 équipement(s) couvert(s)')

    def test_produit_d_une_autre_societe_ignore(self):
        autre = make_company()
        etranger = make_produit(autre, 'Onduleur étranger', 'onduleur', 60)
        inst = make_installation(self.company)
        inst.bom = [ligne(etranger)]
        inst.save(update_fields=['bom'])
        garanties = piece(assemble_handover_pieces(inst), 'garanties')
        self.assertFalse(garanties['present'])

    def test_remise_passe_sans_serie_puis_le_parc_pose_les_dates(self):
        """Étapes semées : « Remise au client » exige le pack ; avant le
        correctif, aucune garantie ne pouvait exister avant la réception."""
        seed_stages(self.company)
        produit = make_produit(
            self.company, 'Onduleur G1', 'onduleur', garantie_mois=60)
        inst = make_installation(
            self.company, bom=[], date_reception=date(2026, 10, 1))
        inst.bom = [ligne(produit)]
        inst.save(update_fields=['bom'])
        rec = ensure_commissioning_record(inst)
        rec.resultat = CommissioningRecord.Resultat.CONFORME
        rec.save(update_fields=['resultat'])
        for item in ensure_checklist_items(inst):
            item.fait = True
            item.save(update_fields=['fait'])
        from apps.installations.models import DocumentProjet
        DocumentProjet.objects.create(
            company=self.company, installation=inst,
            type_doc='schema_unifilaire', titre='Schéma')
        inst.refresh_from_db()
        raisons = verifier_transition_statut(
            inst, Installation.Statut.RECEPTIONNE)
        self.assertFalse(
            any('Pack de remise incomplet' in r for r in raisons), raisons)
        _apply_reception_handover(
            inst, Installation.Statut.INSTALLE,
            Installation.Statut.RECEPTIONNE, self.user)
        equipement = inst.equipements.get()
        self.assertIsNotNone(equipement.date_fin_garantie)

    def test_gate_cite_le_produit_sans_garantie(self):
        seed_stages(self.company)
        sans = make_produit(self.company, 'Onduleur X', 'onduleur')
        inst = make_installation(self.company)
        inst.bom = [ligne(sans, 'Onduleur X')]
        inst.save(update_fields=['bom'])
        raisons = verifier_transition_statut(
            inst, Installation.Statut.RECEPTIONNE)
        self.assertTrue(
            any('Garantie non renseignée : Onduleur X' in r
                for r in raisons), raisons)


class PortailDocumentsRemiseTests(TestCase):
    """G5/G6 — le client retrouve le BL signé dans « Mes documents »."""

    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.api = auth(self.user)
        self.client_obj = make_client(self.company)
        self.inst = make_installation(self.company, self.client_obj)

    def _signer(self):
        return self.api.post(
            f'{BASE}/{self.inst.pk}/signer-client/',
            {'signature_client': SIG, 'signataire_nom': 'Samir Alaoui'},
            format='json')

    def _documents_portail(self, company, client):
        from apps.ged.selectors import documents_partages_client_portail
        return list(documents_partages_client_portail(company, client.id))

    def test_signature_partage_le_seul_bl_avec_le_client(self):
        from apps.documents import builders
        from apps.ged import services as ged_services
        self.assertEqual(
            self._documents_portail(self.company, self.client_obj), [])
        r = self._signer()
        self.assertEqual(r.status_code, 200, r.data)
        pv, bl = (
            ged_services.find_document_by_source(
                self.company, source_type=source, source_id=self.inst.pk)
            for source in (builders.SOURCE_PV_RECEPTION,
                           builders.SOURCE_BON_LIVRAISON))
        self.assertIsNone(pv)  # ACHT1532 — aucun PV de réception par ce geste
        self.assertIsNotNone(bl)
        self.assertEqual(
            [d.pk for d in self._documents_portail(
                self.company, self.client_obj)], [bl.pk])

    def test_resignature_ne_duplique_pas_le_partage(self):
        from apps.ged.models import AclGed
        self.assertEqual(self._signer().status_code, 200)
        r = self.api.post(
            f'{BASE}/{self.inst.pk}/signer-client/',
            {'signature_client': SIG_B,
             'signataire_nom': 'Samir Alaoui',
             'motif_override_signature': 'Signature illisible'},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(
            AclGed.objects.filter(
                company=self.company, client=self.client_obj).count(), 1)

    def test_changement_de_client_et_annulation_retirent_le_partage(self):
        """ACSV96 (C-ACSV-043), décision du fondateur (26/12/2026) — PATCH
        client A→B : A ne lit plus le BL, B le lit ; annulé : personne ;
        réactivé : B ; le chantier rendu à A, il le retrouve seul."""
        self.assertEqual(self._signer().status_code, 200)
        self.assertEqual(len(self._documents_portail(self.company, self.client_obj)), 1)
        b = make_client(self.company)

        def passer_a(client):
            r = self.api.patch(f'{BASE}/{self.inst.pk}/', {'client': client.pk}, format='json')
            self.assertEqual(r.status_code, 200, r.content)

        def lus():
            return [len(self._documents_portail(self.company, client))
                    for client in (self.client_obj, b)]

        passer_a(b)
        self.assertEqual(lus(), [0, 1])
        for geste, attendu in (('annuler', [0, 0]), ('reactiver', [0, 1])):
            r = self.api.post(f'{BASE}/{self.inst.pk}/{geste}/', {}, format='json')
            self.assertEqual(r.status_code, 200, r.content)
            self.assertEqual(lus(), attendu)
        passer_a(self.client_obj)
        self.assertEqual(lus(), [1, 0])

    def test_un_autre_client_ou_une_autre_societe_ne_voit_rien(self):
        self.assertEqual(self._signer().status_code, 200)
        autre_client = make_client(self.company)
        self.assertEqual(
            self._documents_portail(self.company, autre_client), [])
        autre_societe = make_company()
        client_etranger = make_client(autre_societe)
        self.assertEqual(
            self._documents_portail(autre_societe, client_etranger), [])
        # Même identifiant de client, mauvaise société : introuvable.
        self.assertEqual(
            self._documents_portail(autre_societe, self.client_obj), [])

    def test_service_de_partage_est_idempotent_et_scope(self):
        from apps.documents import builders
        from apps.ged import services as ged_services
        self.assertEqual(self._signer().status_code, 200)
        document = ged_services.find_document_by_source(
            self.company, source_type=builders.SOURCE_BON_LIVRAISON,
            source_id=self.inst.pk)
        a = ged_services.partager_document_avec_client_portail(
            document, self.client_obj.id)
        b = ged_services.partager_document_avec_client_portail(
            document, self.client_obj.id)
        self.assertEqual(a.pk, b.pk)
        self.assertEqual(a.company_id, self.company.id)
        self.assertEqual(a.niveau, 'lecture')
        self.assertIsNone(
            ged_services.partager_document_avec_client_portail(document, None))

    def _jalon(self, phase, libelle):
        return JalonProjet.objects.create(
            company=self.company, installation=self.inst, phase=phase,
            libelle=libelle, atteint=True)

    def _avis_portail(self, jalon):
        """ASOC27 — l'avis part au compte portail ACTIF du client par
        ``notifier_portail_client`` (cloche + e-mail selon sa préférence) :
        le texte se lit sur la notification, indépendant des heures calmes."""
        from apps.notifications.models import Notification
        compte = get_user_model().objects.create_user(
            username=f'g5-portail-{next(_seq)}', password='x',
            company=self.company, email='g5-portail@example.invalid',
            portee='portail_client', portail_client_id=self.client_obj.id)
        with patch('apps.portail.selectors.compte_portail_client_actif',
                   return_value=True),                 self.captureOnCommitCallbacks(execute=True):  # ACSV98
            _notifier_client_jalon_atteint(self.inst, jalon)
        lignes = list(Notification.objects.filter(
            recipient=compte, event_type='portail_jalon_chantier_atteint'))
        self.assertEqual(len(lignes), 1)
        return lignes[0].body

    def test_avis_d_etape_coupe_par_la_societe(self):
        """TP-54 — coupé : aucun avis, même si le client le voulait."""
        jalon = self._jalon(JalonProjet.Phase.RECEPTION, 'Réception')
        from apps.parametres.models import CompanyProfile
        profil = CompanyProfile.get(company=self.company)
        profil.envois_client_coupes = ['etape_chantier']
        profil.save()
        with patch('apps.notifications.services.notifier_portail_client') as avis:
            _notifier_client_jalon_atteint(self.inst, jalon)
            avis.assert_not_called()
            profil.envois_client_coupes = []
            profil.save()
            _notifier_client_jalon_atteint(self.inst, jalon)
            avis.assert_called_once()

    def test_email_reception_mentionne_les_documents(self):
        corps = self._avis_portail(
            self._jalon(JalonProjet.Phase.RECEPTION, 'Réception'))
        self.assertIn('Mes documents', corps)
        self.assertIn('procès-verbal de réception', corps)

    def test_email_d_un_autre_jalon_ne_parle_pas_des_documents(self):
        corps = self._avis_portail(self._jalon(JalonProjet.Phase.POSE, 'Pose'))
        self.assertNotIn('Mes documents', corps)

    def test_client_oppose_aucun_avis_de_jalon(self):
        """Client opposé au contact : le jalon atteint ne le prévient pas, le
        fil du chantier le dit ; opposition levée : l'avis part."""
        from apps.notifications.models import Notification
        lead = Lead.objects.create(
            company=self.company, nom='Alaoui', ne_plus_contacter=True)
        Installation.objects.filter(pk=self.inst.pk).update(lead=lead)
        compte = get_user_model().objects.create_user(
            username=f'g5-portail-{next(_seq)}', password='x',
            company=self.company, email='g5-oppose@example.invalid',
            portee='portail_client', portail_client_id=self.client_obj.id)

        def avis_apres(phase, libelle):
            jalon = self._jalon(phase, libelle)
            with patch('apps.portail.selectors.compte_portail_client_actif',
                       return_value=True), \
                    self.captureOnCommitCallbacks(execute=True):
                _notifier_client_jalon_atteint(
                    Installation.objects.get(pk=self.inst.pk), jalon, self.user)
            return Notification.objects.filter(
                recipient=compte, event_type='portail_jalon_chantier_atteint').count()
        self.assertEqual(avis_apres(JalonProjet.Phase.POSE, 'Pose'), 0)
        self.assertEqual(len(mail.outbox), 0)
        traces = InstallationActivity.objects.filter(
            installation=self.inst, user=self.user,
            body__contains='non envoyé : client opposé au contact')
        self.assertEqual(traces.count(), 1)
        Lead.objects.filter(pk=lead.pk).update(ne_plus_contacter=False)
        self.assertEqual(avis_apres(JalonProjet.Phase.RECEPTION, 'Réception'), 1)
        self.assertEqual(traces.count(), 1)

    def test_email_jalon_aucun_envoi_si_rollback(self):
        """ACSV98 (C-ACSV-046) — l'e-mail « jalon atteint » part au commit :
        une transaction annulée après l'atteinte n'envoie rien.
        ROUGE AVANT : 1 e-mail."""
        from django.db import transaction
        jalon = self._jalon(JalonProjet.Phase.RECEPTION, 'Réception')
        with patch('apps.ventes.email_service.is_email_configured',
                   return_value=True), \
                patch('apps.portail.selectors.compte_portail_client_actif',
                      return_value=True), \
                self.captureOnCommitCallbacks(execute=True) as rappels:
            try:
                with transaction.atomic():
                    _notifier_client_jalon_atteint(self.inst, jalon)
                    raise RuntimeError('transition annulée')
            except RuntimeError:
                pass
        self.assertEqual(rappels, [])
        self.assertEqual(len(mail.outbox), 0)


class ChatterCreationTests(TestCase):
    """P29 — plus de « Chantier créé par ? »."""

    def setUp(self):
        self.company = make_company()
        self.client_obj = make_client(self.company)

    def _devis(self):
        n = next(_seq)
        return Devis.objects.create(
            company=self.company, reference=f'DEV-RCR-{n:04d}',
            client=self.client_obj, statut=Devis.Statut.ACCEPTE,
            taux_tva=Decimal('20'), mode_installation='residentiel')

    def _corps_creation(self, inst):
        return InstallationActivity.objects.get(
            installation=inst, kind=InstallationActivity.Kind.CREATION).body

    def test_acceptation_client_en_ligne_sans_utilisateur(self):
        devis = self._devis()
        inst, cree = create_installation_from_devis(
            devis, None, self.company)
        self.assertTrue(cree)
        self.assertEqual(
            self._corps_creation(inst),
            f"Chantier créé à l'acceptation du devis {devis.reference} "
            "(acceptation client en ligne)")

    def test_acceptation_par_un_utilisateur(self):
        devis = self._devis()
        user = make_user(self.company)
        inst, _ = create_installation_from_devis(devis, user, self.company)
        self.assertEqual(
            self._corps_creation(inst),
            f"Chantier créé à l'acceptation du devis {devis.reference} "
            f"par {nom_personne_trace(user)}")


class AvertissementsClotureTests(TestCase):
    """G14 — consultatifs, jamais bloquants, détail « Réceptionné » seulement."""

    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.api = auth(self.user)
        self.client_obj = make_client(self.company)

    def _devis_avec_prix(self):
        n = next(_seq)
        devis = Devis.objects.create(
            company=self.company, reference=f'DEV-RCR-C{n:04d}',
            client=self.client_obj, statut=Devis.Statut.ACCEPTE,
            taux_tva=Decimal('20'), mode_installation='residentiel')
        produit = make_produit(self.company, f'Panneau C{n}', 'panneau')
        LigneDevis.objects.create(
            devis=devis, produit=produit, designation=produit.nom,
            quantite=Decimal('10'), prix_unitaire=Decimal('1000'),
            remise=Decimal('0'), taux_tva=Decimal('20.00'))
        return devis

    def _facture(self, devis, statut):
        from apps.ventes.selectors import etat_vente
        ttc = Decimal(etat_vente(devis)['prix_convenu_ttc'])
        return Facture.objects.create(
            company=self.company, reference=f'FAC-RCR-{next(_seq):04d}',
            devis=devis, client=self.client_obj, statut=statut,
            type_facture='solde', montant_ht=(ttc / Decimal('1.2')).quantize(
                Decimal('0.01')),
            montant_tva=(ttc - ttc / Decimal('1.2')).quantize(
                Decimal('0.01')),
            montant_ttc=ttc, created_by=self.user), ttc

    def _chantier(self, devis=None, **extra):
        extra.setdefault('statut', Installation.Statut.RECEPTIONNE)
        return make_installation(
            self.company, self.client_obj, devis=devis, **extra)

    def test_solde_non_facture(self):
        inst = self._chantier(devis=self._devis_avec_prix())
        self.assertIn('Solde non facturé', avertissements_cloture(inst))

    def test_solde_facture_non_encaisse(self):
        devis = self._devis_avec_prix()
        self._facture(devis, Facture.Statut.EMISE)
        inst = self._chantier(devis=devis)
        avertissements = avertissements_cloture(inst)
        self.assertNotIn('Solde non facturé', avertissements)
        self.assertIn('Solde non encaissé', avertissements)

    def test_solde_encaisse_plus_aucun_avertissement_financier(self):
        devis = self._devis_avec_prix()
        facture, ttc = self._facture(devis, Facture.Statut.PAYEE)
        Paiement.objects.create(
            company=self.company, facture=facture, montant=ttc,
            date_paiement=date.today(), mode='virement',
            created_by=self.user)
        inst = self._chantier(devis=devis)
        avertissements = avertissements_cloture(inst)
        self.assertNotIn('Solde non facturé', avertissements)
        self.assertNotIn('Solde non encaissé', avertissements)

    def test_sans_devis_aucun_avertissement_financier(self):
        avertissements = avertissements_cloture(self._chantier())
        self.assertNotIn('Solde non facturé', avertissements)
        self.assertNotIn('Solde non encaissé', avertissements)

    def test_reception_definitive_site_pro_seulement(self):
        pro = self._chantier(
            type_installation=Installation.TypeInstallation.INDUSTRIEL)
        residentiel = self._chantier(
            type_installation=Installation.TypeInstallation.RESIDENTIEL)
        self.assertIn('Réception définitive non prononcée',
                      avertissements_cloture(pro))
        self.assertNotIn('Réception définitive non prononcée',
                         avertissements_cloture(residentiel))
        Installation.objects.filter(pk=pro.pk).update(
            date_reception_definitive=date(2026, 10, 20))
        pro.refresh_from_db()
        self.assertNotIn('Réception définitive non prononcée',
                         avertissements_cloture(pro))

    def test_series_manquantes_au_parc(self):
        onduleur = make_produit(
            self.company, 'Onduleur C', 'onduleur', garantie_mois=60)
        inst = self._chantier()
        inst.bom = [ligne(onduleur, quantite=3)]
        inst.save(update_fields=['bom'])
        Equipement.objects.create(
            company=self.company, installation=inst, produit=onduleur,
            numero_serie='SN-RCR-1')
        self.assertIn('2 séries manquantes au parc',
                      avertissements_cloture(inst))
        for n in (2, 3):
            Equipement.objects.create(
                company=self.company, installation=inst, produit=onduleur,
                numero_serie=f'SN-RCR-{n}')
        self.assertFalse(any('série' in a
                             for a in avertissements_cloture(inst)))

    def test_pack_incomplet_liste_les_pieces_manquantes(self):
        avertissements = avertissements_cloture(self._chantier())
        pack = [a for a in avertissements
                if a.startswith('Pack de remise incomplet')]
        self.assertEqual(len(pack), 1)
        self.assertIn('Certificat de recette', pack[0])

    def test_detail_receptionne_expose_la_liste_hors_receptionne_null(self):
        recep = self._chantier()
        installe = self._chantier(statut=Installation.Statut.INSTALLE)
        r = self.api.get(f'{BASE}/{recep.pk}/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIsInstance(r.data['avertissements_cloture'], list)
        self.assertTrue(any(
            a.startswith('Pack de remise incomplet')
            for a in r.data['avertissements_cloture']))
        r = self.api.get(f'{BASE}/{installe.pk}/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIsNone(r.data['avertissements_cloture'])

    def test_liste_ne_calcule_pas_les_avertissements(self):
        self._chantier()
        r = self.api.get(f'{BASE}/')
        self.assertEqual(r.status_code, 200, r.data)
        lignes = r.data['results'] if isinstance(r.data, dict) else r.data
        self.assertTrue(lignes)
        for row in lignes:
            self.assertIsNone(row['avertissements_cloture'])

    def test_autre_societe_ne_voit_pas_le_chantier(self):
        inst = self._chantier()
        autre = make_user(make_company())
        r = auth(autre).get(f'{BASE}/{inst.pk}/')
        self.assertEqual(r.status_code, 404)


# Déposer le dossier as-built depuis la Réception (contrat
# ``contract_samples/chantier_dossier_as_built.json``).
PROFILS_AS_BUILT = ('Directeur', 'Responsable', 'Technicien')


def image_png():
    tampon = io.BytesIO()
    Image.new('RGB', (4, 4), 'white').save(tampon, 'PNG')
    return SimpleUploadedFile('schema.png', tampon.getvalue(), content_type='image/png')


class IndiceSuivantTests(SimpleTestCase):
    def test_suite_des_indices(self):
        """Mutant : repartir du premier trou ⇒ échec sur ['B']."""
        for lus, attendu in ([], 'A'), (['A'], 'B'), (['B'], 'C'), (['Z', 'A'], 'AA'), \
                (['AZ'], 'BA'), (['1', 'v2'], 'A'):
            self.assertEqual(indice_suivant(lus), attendu, lus)


class DepotAsBuiltTests(TestCase):
    def setUp(self):
        self.company, self.comptes = self._societe('depot-ab')
        self.client_fiche = Client.objects.create(company=self.company, nom='Chraibi')
        self.inst = self._chantier('CHT-AB-1')
        # Le stockage objet n'existe pas dans les tests : seul l'envoi est simulé.
        for cible in ('get_minio_client', 'ensure_uploads_bucket'):
            simule = patch(f'apps.records.storage.{cible}')
            simule.start()
            self.addCleanup(simule.stop)

    def _societe(self, slug):
        company = Company.objects.create(slug=slug, nom=slug)
        call_command('init_roles', verbosity=0)
        return company, {nom: User.objects.create_user(
            username=f'{slug}-{nom}', password='x', company=company,
            role=Role.objects.get(company=company, nom=nom)) for nom in PROFILS_AS_BUILT}

    def _chantier(self, reference, **champs):
        return Installation.objects.create(
            company=self.company, reference=reference, client=self.client_fiche,
            technicien_responsable=self.comptes['Technicien'], **champs)

    def _api(self, compte):
        api = APIClient()
        api.force_authenticate(compte)
        return api

    def _deposer(self, inst, compte=None, **corps):
        corps = {'type_doc': 'schema_unifilaire', 'file': image_png(), **corps}
        return self._api(compte or self.comptes['Responsable']).post(
            f'{BASE}/{inst.pk}/dossier-as-built/', corps, format='multipart')

    def _reception(self, nom, inst=None):
        r = self._api(self.comptes[nom]).get(f'{BASE}/{(inst or self.inst).pk}/reception/')
        self.assertEqual(r.status_code, 200, r.data)
        return r.json()['pieces_a_fournir']

    def test_depot_cree_le_document_et_la_piece_est_presente(self):
        r = self._deposer(self.inst)
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.json()['detail'], 'Document déposé.')
        self.assertIs(r.json()['piece']['present'], True)
        revision = RevisionDocument.objects.get(document__installation=self.inst)
        self.assertEqual(
            (revision.company, revision.indice, revision.date_revision, revision.auteur),
            (self.company, 'A', aujourd_hui_local(), self.comptes['Responsable']))
        self.assertEqual(revision.fichier.company, self.company)
        self.assertEqual(revision.fichier.object_id, self.inst.pk)

    def test_second_depot_ajoute_une_revision(self):
        """Mutant : remplacer le fichier de la révision ⇒ échec."""
        seme = DocumentProjet.objects.create(
            company=self.company, installation=self.inst,
            type_doc='schema_unifilaire', titre='Schéma du devis', notes='pointeur')
        for indice in 'AB':
            self.assertEqual(self._deposer(self.inst).json()['indice'], indice)
        self.assertEqual(DocumentProjet.objects.filter(installation=self.inst).count(), 1)
        seme.refresh_from_db()
        self.assertEqual((seme.titre, seme.notes), ('Schéma du devis', 'pointeur'))
        self.assertEqual(
            seme.inst_revisions.values('fichier').distinct().count(), 2)

    def test_site_pro_compte_apres_la_pose_seulement(self):
        """La règle du pack est inchangée ; la réponse dit ce qui manque."""
        jour = aujourd_hui_local()
        for n, (pose, present, dit) in enumerate((
                (jour - datetime.timedelta(days=2), True, None),
                (jour, False, 'après le jour de la pose'),
                (None, False, 'date de pose réelle'))):
            inst = self._chantier(f'CHT-AB-CI-{n}', type_installation='industriel',
                                  date_pose_reelle=pose)
            condition = self._reception('Responsable', inst)['condition_as_built']
            r = self._deposer(inst, type_doc='plan_chaines')
            self.assertEqual(r.status_code, 201, r.data)
            self.assertIs(r.json()['piece']['present'], present, pose)
            if dit is None:
                self.assertIsNone(condition)
            else:
                self.assertIn(dit, condition)
                self.assertIn(condition, r.json()['detail'])

    def test_refuse_au_technicien_et_a_une_autre_societe(self):
        r = self._deposer(self.inst, self.comptes['Technicien'])
        self.assertEqual(r.status_code, 403)
        self.assertTrue(r.json()['detail'])
        _, autres = self._societe('depot-ab-autre')
        r = self._deposer(self.inst, autres['Directeur'], company=self.company.pk)
        self.assertEqual(r.status_code, 404)
        self.assertEqual(r.json()['detail'], 'Chantier introuvable.')
        self.assertFalse(DocumentProjet.objects.filter(installation=self.inst).exists())
        self.assertFalse(Attachment.objects.exists())

    def test_fichier_et_type_refuses(self):
        r = self._deposer(self.inst, file=SimpleUploadedFile('x.pdf', b'pas un pdf'))
        self.assertEqual(r.status_code, 400)
        self.assertIn('Format non support', r.json()['detail'])
        self.assertEqual(self._deposer(self.inst, type_doc='plan_prevention').status_code, 400)
        self.assertFalse(DocumentProjet.objects.filter(installation=self.inst).exists())

    def test_chantier_annule(self):
        self.inst.annule = True
        self.inst.save(update_fields=['annule'])
        r = self._deposer(self.inst)
        self.assertEqual(r.status_code, 409)
        self.assertEqual(r.json()['detail'],
                         'Chantier annulé : le dossier as-built ne se dépose plus.')
        self.assertIs(self._reception('Responsable')['peut_deposer_as_built'], False)

    def test_drapeaux_de_la_reception_disent_la_route(self):
        for nom in PROFILS_AS_BUILT:
            lu = self._reception(nom)
            accepte = self._deposer(self.inst, self.comptes[nom]).status_code == 201
            self.assertIs(lu['peut_deposer_as_built'], accepte, nom)
            self.assertIs(lu['peut_completer_8221'], nom != 'Technicien', nom)

    def test_dossier_8221_lie(self):
        self.assertIsNone(self._reception('Responsable')['dossier_8221'])
        devis = Devis.objects.create(
            company=self.company, reference='DEV-AB-1', client=self.client_fiche)
        self.inst.devis = devis
        self.inst.save(update_fields=['devis'])
        dossier = RegulatoryDossier.objects.create(company=self.company, devis=devis)
        self.assertEqual(self._reception('Responsable')['dossier_8221'], dossier.pk)
