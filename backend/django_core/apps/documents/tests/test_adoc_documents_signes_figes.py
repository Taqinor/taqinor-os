"""ADOC70 — PV / BL signés et attestation FIGÉS en GED (D-ADOC-2).

Constat C-ADOC-038 (S2) : PV et BL étaient régénérés à chaque téléchargement
depuis l'état LIVE du chantier — un PV « Signé le … — empreinte … » imprimait
les NOUVELLES valeurs après une modification du chantier ; l'attestation
portait la date du téléchargement (deux téléchargements = deux dates).

Rendu WeasyPrint réel, GED et MinIO de test réels (aucun mock de la source).
Dépend de ``ged.services.deposit_document(versionner_si_modifie=True)``
(ADOC61) pour la nouvelle version d'une re-signature / d'une régénération.

Run :
    python manage.py test apps.documents.tests.test_adoc_documents_signes_figes -v2
"""
import hashlib
import io
import itertools
from datetime import date, timedelta
from decimal import Decimal
from unittest.mock import patch

import fitz
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client
from apps.documents import builders
from apps.documents.contrats import services as S
from apps.documents.contrats import types as T
from apps.documents.tests.test_contrats_api import figer
from apps.documents.tests.test_contrats_dossier import Vente
from apps.ged import services as ged_services
from apps.installations.models import Installation
from apps.records.storage import fetch_attachment
from authentication.models import Company

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/documents/chantiers'
SIG_A = ('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAf'
         'FcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==')
SIG_B = ('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAf'
         'FcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==')


def _texte(contenu):
    doc = fitz.open(stream=contenu, filetype='pdf')
    try:
        return '\n'.join(page.get_text() for page in doc)
    finally:
        doc.close()


def _sha(data):
    return hashlib.sha256(data).hexdigest()


class DocumentsSignesFigesTests(TestCase):
    def setUp(self):
        n = next(_seq)
        self.company = Company.objects.create(
            slug=f'adoc70-co-{n}', nom=f'ADOC70 Co {n}')
        self.user = User.objects.create_user(
            username=f'adoc70-resp-{n}', password='x',
            company=self.company, role_legacy='responsable')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        client = Client.objects.create(
            company=self.company, nom='Berrada', prenom='Yassine',
            telephone='+212600000070')
        self.chantier = Installation.objects.create(
            company=self.company, reference=f'CH-ADOC70-{n}', client=client,
            statut=Installation.Statut.INSTALLE,
            puissance_installee_kwc=Decimal('5.00'),
            site_adresse='7 avenue Ancienne', site_ville='Fès')

    def _signer(self, signature=SIG_A, signe_le=None):
        Installation.objects.filter(pk=self.chantier.pk).update(
            signature_client=signature, signataire_nom='Yassine Berrada',
            signe_le=signe_le or timezone.now())
        self.chantier.refresh_from_db()

    def _get(self, route, **params):
        r = self.api.get(f'{BASE}/{self.chantier.pk}/{route}/', params)
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        return r.content

    def _document(self, source_type):
        return ged_services.find_document_by_source(
            self.company, source_type=source_type, source_id=self.chantier.pk)

    def _octets_version_en_vigueur(self, document):
        version = document.versions.order_by('-version').first()
        data, err = fetch_attachment(version.file_key)
        self.assertIsNone(err)
        return data

    def _modifier_chantier(self):
        Installation.objects.filter(pk=self.chantier.pk).update(
            puissance_installee_kwc=Decimal('9.50'),
            site_adresse='99 boulevard Nouveau')
        self.chantier.refresh_from_db()

    def _reserves(self):
        """Deux réserves ouvertes (l'une chiffrée) et une levée."""
        from apps.installations.models import Reserve
        return [Reserve.objects.create(
            company=self.company, installation=self.chantier,
            description=description, statut=statut)
            for description, statut in (
                ('Goulotte fendue, retenue de 4 500 DH sur le sous-traitant',
                 Reserve.Statut.OUVERTE),
                ('Étiquette du coffret manquante', Reserve.Statut.OUVERTE),
                ('Vis de rail desserrée', Reserve.Statut.RESOLUE))]

    def _html_du_pv(self):
        with patch('apps.documents.builders._html_to_pdf',
                   return_value=b'%PDF-1.4 essai') as rendu:
            self._get('pv-reception')
        return rendu.call_args[0][0]

    def test_pv_residentiel_liste_les_reserves_ouvertes_comme_le_pv_du_dossier(self):
        """ROUGE AVANT : le PV après-vente d'un chantier résidentiel ne disait
        aucune réserve. Mêmes lignes que le PV du dossier contractuel, sans
        montant, en français comme en arabe ; la levée n'y est pas."""
        from django.utils.html import escape

        from apps.documents.contrats import faits_chantier as F
        from apps.documents.contrats.contenu import Lecture
        titres = {'fr': 'Réserves ouvertes', 'ar': 'التحفظات غير المرفوعة'}
        self.assertNotIn(titres['fr'], self._html_du_pv())
        self._reserves()
        for langue, titre in titres.items():
            Client.objects.filter(pk=self.chantier.client_id).update(langue_document=langue)
            with self.subTest(langue=langue):
                html = self._html_du_pv()
                self.assertIn(titre, html)
                acte = {'type': T.RECEPTION, 'langue': langue, 'reception': {}}
                F.reserves_du_chantier(acte, Lecture(self.chantier))
                self.assertEqual(len(acte['reserves']), 2)
                for ligne in acte['reserves']:
                    self.assertIn(escape(ligne), html)
                self.assertNotIn('Vis de rail', html)
                self.assertNotIn('4 500', html)

    def test_pv_signe_garde_ses_reserves_apres_la_levee(self):
        """Le PV signé est servi à l'octet ; si ses octets sont illisibles, le
        re-rendu reprend les réserves SIGNÉES. Un gel d'avant cette liste n'en
        gagne aucune."""
        from apps.installations.models import Reserve
        self._reserves()
        self._signer()
        signe = self._get('pv-reception')
        Reserve.objects.filter(installation=self.chantier).update(
            statut=Reserve.Statut.RESOLUE)
        self.assertEqual(_sha(self._get('pv-reception')), _sha(signe))
        with patch.object(builders, '_octets_en_vigueur', return_value=None), \
                patch.object(builders, '_deposer_fige', return_value=None):
            html = self._html_du_pv()
            self.assertIn('Goulotte fendue', html)
            self.assertNotIn('Vis de rail', html)
            document = self._document(builders.SOURCE_PV_RECEPTION)
            document.custom_data.pop(builders.RESERVES_SIGNEES_KEY)
            document.save(update_fields=['custom_data'])
            self.assertNotIn('Réserves ouvertes', self._html_du_pv())

    def test_pv_en_corbeille_ne_cache_pas_le_pv_vivant(self):
        """ROUGE AVANT : le PV redéposé après une mise en corbeille n'était
        jamais retrouvé, donc refait à chaque téléchargement."""
        self._signer()
        self._get('pv-reception')
        ancien = self._document(builders.SOURCE_PV_RECEPTION)
        ged_services.mettre_en_corbeille(ancien, self.user)
        self.assertIsNone(builders._document_ged(
            self.chantier, builders.SOURCE_PV_RECEPTION))
        self._get('pv-reception')
        vivant = builders._document_ged(self.chantier, builders.SOURCE_PV_RECEPTION)
        self.assertIsNotNone(vivant)
        self.assertNotEqual(vivant.pk, ancien.pk)
        self.assertTrue(builders.pv_signe_est_fige(self.chantier))

    def test_version_a_cle_d_une_autre_societe_jamais_servie(self):
        """ASEC81 (C-ASEC-VER4-030) — une version GED dont la clé porte l'id
        d'une AUTRE société n'est jamais lue (traitée comme non récupérable :
        re-rendu) ; la clé de la société sert ses octets figés. Mutant :
        revenir à ``fetch_attachment`` ⇒ échec."""
        self._signer()
        builders.figer_documents_signes(self.chantier)
        document = self._document(builders.SOURCE_PV_RECEPTION)
        version = document.versions.order_by('-version').first()
        self.assertEqual(builders._octets_en_vigueur(document),
                         self._octets_version_en_vigueur(document))
        autre = Company.objects.create(slug=f'asec81-b-{next(_seq)}', nom='B')
        type(version).objects.filter(pk=version.pk).update(
            file_key=f'attachments/{autre.pk}/pv-de-b.pdf')
        with patch('apps.records.storage.fetch_attachment',
                   return_value=(b'%PDF- octets de B', None)) as lu:
            self.assertIsNone(builders._octets_en_vigueur(document))
        lu.assert_not_called()

    def test_pv_signe_est_fige_seulement_quand_le_gel_a_abouti(self):
        """Passe-outre du directeur (03/12/2026) — ``pv_signe_est_fige`` :
        vrai sans signature rangée (rien à figer) ; faux tant que le dépôt n'a
        pas abouti (``_deposer_fige`` avale la panne de stockage) ; vrai une
        fois figé, et il le reste quand le chantier change ensuite."""
        self.assertTrue(builders.pv_signe_est_fige(self.chantier))
        self._signer()
        self.assertFalse(builders.pv_signe_est_fige(self.chantier))
        with patch('apps.ged.services.deposit_document',
                   side_effect=OSError('stockage indisponible')):
            builders.figer_documents_signes(self.chantier)
        self.assertFalse(builders.pv_signe_est_fige(self.chantier))
        builders.figer_documents_signes(self.chantier)
        self.assertTrue(builders.pv_signe_est_fige(self.chantier))
        self._modifier_chantier()
        self.assertTrue(builders.pv_signe_est_fige(self.chantier))

    def test_avant_installe_aucun_pv_fige_ni_a_proteger(self):
        """ACHT1532 — avant « Installé », seul le bon de livraison est signé :
        ``figer_documents_signes`` (passe-outre d'une recette verrouillée) ne
        crée aucun PV et ``pv_signe_est_fige`` ne bloque pas le directeur ; à
        partir de « Installé », le PV est de nouveau figé et exigé."""
        self._signer()
        self.chantier.statut = Installation.Statut.EN_COURS
        self.assertEqual(
            set(builders.figer_documents_signes(self.chantier)),
            {'bon_livraison'})
        self.assertIsNone(self._document(builders.SOURCE_PV_RECEPTION))
        self.assertTrue(builders.pv_signe_est_fige(self.chantier))
        self.chantier.statut = Installation.Statut.INSTALLE
        self.assertFalse(builders.pv_signe_est_fige(self.chantier))
        builders.figer_documents_signes(self.chantier)
        self.assertIsNotNone(self._document(builders.SOURCE_PV_RECEPTION))
        self.assertTrue(builders.pv_signe_est_fige(self.chantier))

    def test_pv_signe_identique_apres_modification_du_chantier(self):
        self._signer()
        builders.figer_documents_signes(self.chantier)
        document = self._document(builders.SOURCE_PV_RECEPTION)
        self.assertIsNotNone(document)
        fige = self._octets_version_en_vigueur(document)

        self._modifier_chantier()
        servi = self._get('pv-reception')

        self.assertEqual(_sha(servi), _sha(fige))
        texte = _texte(servi)
        self.assertIn('7 avenue Ancienne', texte)
        self.assertNotIn('99 boulevard Nouveau', texte)
        self.assertNotIn('9,5 kWc', texte)
        self.assertIn('Signé le', texte)
        self.assertEqual(document.versions.count(), 1)

    def test_pv_ci_signe_inchange_apres_levee_et_reserve_de_depannage(self):
        """ACSV30 : lever une réserve puis en ajouter une plus tard ne re-rend
        aucune version GED du PV / BL industriels signés."""
        from apps.installations.models import Reserve
        from apps.installations.services import ensure_commissioning_record
        Installation.objects.filter(pk=self.chantier.pk).update(
            type_installation='industriel')
        self.chantier.refresh_from_db()
        ensure_commissioning_record(self.chantier)
        reserve = Reserve.objects.create(
            company=self.company, installation=self.chantier,
            origine='recette', description='Serrage coffret DC',
            responsable='Équipe pose')
        self._signer()
        builders.figer_documents_signes(self.chantier)
        document = self._document(builders.SOURCE_PV_RECEPTION)
        fige = self._octets_version_en_vigueur(document)
        self.assertIn('Serrage coffret DC', _texte(fige))

        Reserve.objects.filter(pk=reserve.pk).update(
            statut=Reserve.Statut.RESOLUE)
        Reserve.objects.create(
            company=self.company, installation=self.chantier,
            origine='reception', description='Réserve de dépannage tardive')
        servi = self._get('pv-reception')
        self.assertEqual(_sha(servi), _sha(fige))
        self.assertEqual(document.versions.count(), 1)
        bl = self._document(builders.SOURCE_BON_LIVRAISON)
        self._get('bon-livraison')
        self.assertEqual(bl.versions.count(), 1)
        self.assertEqual(
            document.custom_data[builders.PV_CI_SIGNE_KEY]['reserves'][0][
                'description'], 'Serrage coffret DC')

    def test_pv_definitive_servi_fige_sans_trait(self):
        """ACSV32 : ?definitive=1 sert le PV de réception DÉFINITIVE, figé en
        GED sous sa propre source, sans le trait de la provisoire ; 409 tant
        que la définitive n'est pas prononcée ; sans paramètre : provisoire."""
        self._signer()
        r = self.api.get(
            f'{BASE}/{self.chantier.pk}/pv-reception/', {'definitive': 1})
        self.assertEqual(r.status_code, 409, r.content)
        Installation.objects.filter(pk=self.chantier.pk).update(
            date_reception_definitive=date(2026, 11, 6))
        premier = self._get('pv-reception', definitive=1)
        texte = _texte(premier)
        # Le titre passe à la ligne dans le PDF : espaces normalisés.
        self.assertIn('PROCÈS-VERBAL DE RÉCEPTION DÉFINITIVE', ' '.join(texte.split()))
        self.assertIn('prononcée le 06/11/2026', texte)
        self.assertNotIn('Signé le', texte)
        document = self._document(builders.SOURCE_PV_RECEPTION_DEFINITIVE)
        self.assertIsNotNone(document)
        self.assertEqual(
            _sha(self._octets_version_en_vigueur(document)), _sha(premier))
        self.assertEqual(_sha(self._get('pv-reception', definitive=1)),
                         _sha(premier))
        self.assertEqual(document.versions.count(), 1)
        self.assertIn('Signé le', _texte(self._get('pv-reception')))

    def test_bl_signe_fige(self):
        self._signer()
        premier = self._get('bon-livraison')
        document = self._document(builders.SOURCE_BON_LIVRAISON)
        self.assertIsNotNone(document)
        self.assertEqual(
            _sha(self._octets_version_en_vigueur(document)), _sha(premier))

        self._modifier_chantier()
        second = self._get('bon-livraison')

        self.assertEqual(_sha(second), _sha(premier))
        self.assertNotIn('9,5 kWc', _texte(second))
        self.assertEqual(document.versions.count(), 1)

    def test_resignature_cree_une_nouvelle_version(self):
        self._signer(SIG_A)
        v1 = self._get('pv-reception')
        document = self._document(builders.SOURCE_PV_RECEPTION)
        self.assertEqual(document.versions.count(), 1)

        # AUD305 — re-signature motivée : nouvelle empreinte.
        self._signer(SIG_B, signe_le=timezone.now() + timedelta(minutes=5))
        v2 = self._get('pv-reception')

        self.assertNotEqual(_sha(v1), _sha(v2))
        document.refresh_from_db()
        self.assertEqual(document.versions.count(), 2)
        self.assertEqual(
            _sha(self._octets_version_en_vigueur(document)), _sha(v2))
        self.assertIn(builders.empreinte_signature(self.chantier), _texte(v2))

    def test_pv_signe_avant_le_correctif_mention_de_gel_tardif(self):
        signe_le = timezone.now() - timedelta(days=2)
        self._signer(signe_le=signe_le)
        texte = _texte(self._get('pv-reception'))
        self.assertIn('Figé le', texte)
        self.assertIn('après la signature du', texte)
        self.assertNotIn('empreinte', texte)

    def test_attestation_garde_sa_date_d_emission(self):
        t0 = date(2026, 10, 6)
        with patch('apps.documents.builders._aujourdhui', return_value=t0):
            premier = self._get('attestation', type='fin_travaux')
        with patch('apps.documents.builders._aujourdhui',
                   return_value=t0 + timedelta(days=30)):
            second = self._get('attestation', type='fin_travaux')
        self.assertEqual(_sha(premier), _sha(second))
        texte = _texte(second)
        self.assertIn('06/10/2026', texte)
        self.assertNotIn('05/11/2026', texte)
        document = self._document(
            builders._source_attestation('fin_travaux'))
        self.assertIsNotNone(document)
        self.assertEqual(document.custom_data.get('type'), 'fin_travaux')
        self.assertEqual(document.custom_data.get('date_emission'),
                         '2026-10-06')

    def test_regenerer_attestation_nouvelle_version(self):
        t0 = date(2026, 10, 6)
        with patch('apps.documents.builders._aujourdhui', return_value=t0):
            self._get('attestation', type='installation')
        with patch('apps.documents.builders._aujourdhui',
                   return_value=t0 + timedelta(days=30)):
            regen = self._get('attestation', type='installation', regenerer=1)
        self.assertIn('05/11/2026', _texte(regen))
        document = self._document(
            builders._source_attestation('installation'))
        self.assertEqual(document.versions.count(), 2)
        self.assertEqual(
            _sha(self._octets_version_en_vigueur(document)), _sha(regen))
        # Les deux types d'attestation ne se versionnent pas l'un sur l'autre.
        self.assertIsNone(self._document(
            builders._source_attestation('fin_travaux')))

    def test_aligner_partage_retire_l_ancien_client_et_l_annule(self):
        """ACSV33 (C-ACSV-043) — PV et BL figés partagés avec le seul client
        courant d'un chantier non annulé ; idempotent.
        ROUGE AVANT : ImportError (primitive absente)."""
        from apps.ged.models import AclGed
        from apps.ged.selectors import documents_partages_client_portail as partages
        self._signer()
        builders.figer_documents_signes(self.chantier)
        a = self.chantier.client_id
        b = Client.objects.create(company=self.company, nom='Alaoui', prenom='Sara').pk
        pv = self._document(builders.SOURCE_PV_RECEPTION)
        bl = self._document(builders.SOURCE_BON_LIVRAISON)
        self.assertEqual({d.pk for d in partages(self.company, a)}, {pv.pk, bl.pk})
        Installation.objects.filter(pk=self.chantier.pk).update(client_id=b)
        self.chantier.refresh_from_db()
        builders.aligner_partage_portail_chantier(self.chantier)
        self.assertFalse(partages(self.company, a).filter(pk__in=[pv.pk, bl.pk]).exists())
        self.assertEqual({d.pk for d in partages(self.company, b)}, {pv.pk, bl.pk})
        nb = AclGed.objects.filter(company=self.company).count()
        builders.aligner_partage_portail_chantier(self.chantier)  # second appel : rien
        self.assertEqual(AclGed.objects.filter(company=self.company).count(), nb)
        Installation.objects.filter(pk=self.chantier.pk).update(annule=True)
        self.chantier.refresh_from_db()
        builders.aligner_partage_portail_chantier(self.chantier)
        self.assertFalse(partages(self.company, b).exists())
        self.assertFalse(partages(self.company, a).exists())
        Installation.objects.filter(pk=self.chantier.pk).update(annule=False)
        self.chantier.refresh_from_db()
        builders.aligner_partage_portail_chantier(self.chantier)
        self.assertEqual({d.pk for d in partages(self.company, b)}, {pv.pk, bl.pk})


class ActeRangeSeulementSiLaGedLePorteTests(TestCase):
    """Dossier contractuel — le PDF rangé d'un acte n'est dit « à jour » que
    si la GED porte bien CE PDF (GED et MinIO de test réels, rendu remplacé)."""

    def test_depot_refuse_par_la_ged_ne_marque_pas_le_pdf_a_jour(self):
        """Un document rangé sous rétention légale refuse toute nouvelle
        version, sans lever : il garde l'ancien PDF (ici celui de l'acte émis,
        non signé). Il n'est alors PAS marqué à jour — marqué, il serait servi
        à la place de l'acte signé. L'acte reste servi par le rendu de son
        contenu figé, le refus est dit (avertissement, échec compté par la
        commande du déploiement) et le dépôt reprend dès la rétention levée.
        ROUGE AVANT : aucun avertissement, PDF non signé servi comme signé."""
        emis = figer(Vente(self).acte(T.CONTRAT), T.EMIS)
        non_signe, signe = b'%PDF-1.4 acte emis', b'%PDF-1.4 acte signe'
        self.assertEqual(
            S._deposer_langue(emis, 'fr', emis.contenu, non_signe), [])
        document = S.document_ged(emis)
        document.legal_holds.create(company=emis.company, motif='Litige')
        acte = figer(emis, T.SIGNE)

        def commande():
            sortie = io.StringIO()
            call_command('rafraichir_pdfs_actes', stdout=sortie)
            return sortie.getvalue().strip()

        with patch('apps.documents.contrats.rendu.pdf_de',
                   return_value=signe) as rendu:
            avertissements = S._deposer_langue(acte, 'fr', acte.contenu, signe)
            self.assertEqual(len(avertissements), 1)
            self.assertIn("n'a pas pu être rangé", avertissements[0])
            self.assertFalse(S.document_a_jour(
                S.document_ged(acte), acte, acte.contenu))
            self.assertEqual(document.versions.count(), 1)
            # Servi : le rendu du contenu figé, jamais le PDF non signé rangé.
            self.assertEqual(S.pdf_de_l_acte(acte, deposer=False), signe)
            self.assertEqual(S.pdf_de_l_acte(acte), signe)
            # Le français est refusé, l'arabe (jamais rangé) est déposé.
            self.assertEqual(commande(), '1 PDF refait(s), 1 en échec.')
            document.legal_holds.update(actif=False)
            self.assertEqual(commande(), '1 PDF refait(s), 0 en échec.')
            rendu.reset_mock()
            self.assertEqual(S.pdf_de_l_acte(acte), signe)
            rendu.assert_not_called()
        self.assertTrue(S.document_a_jour(
            S.document_ged(acte), acte, acte.contenu))
        self.assertEqual(document.versions.count(), 2)
