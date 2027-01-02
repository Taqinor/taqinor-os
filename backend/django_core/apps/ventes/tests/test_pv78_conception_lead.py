"""PV78 — la fiche lead expose la conception 3D de son devis.

Trois garanties :

* le sélecteur ventes est COMPANY-SCOPÉ (un devis d'une autre société ne fuit
  rien) et rend TOUJOURS ses deux clés ;
* ``crm`` lit ``ventes`` par son SÉLECTEUR, jamais par ses modèles ;
* le bloc n'est servi que sur la fiche (RETRIEVE) — jamais sur la liste, où il
  coûterait une requête + une URL pré-signée par carte.

Run :
    DB_NAME=erp_ventes python manage.py test \
        apps.ventes.tests.test_pv78_conception_lead -v 2
"""
import json
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from apps.crm.models import Client, Lead
from apps.calepinage.selectors import reference_calepinage
from apps.crm.selectors import conception_3d_du_lead
from apps.ventes.models import Devis
from apps.ventes.selectors import conception_pour_lead
from authentication.models import Company

User = get_user_model()

LAYOUT = {'result': {'kwc': 7.7, 'panels': 14, 'annualKwh': 12000},
          '_pans_geometry': [{'label': 'Sud', 'nb_panneaux': 14}]}


class ConceptionPourLeadTest(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom="Acme", slug="pv78-acme")
        self.other = Company.objects.create(nom="Autre", slug="pv78-autre")
        self.user = User.objects.create_user(
            username="pv78_resp", password="x",
            role_legacy="responsable", company=self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom="Lead PV78", telephone="0600000078")
        self.crm_client = Client.objects.create(
            company=self.company, nom="Client PV78", email="pv78@example.com")
        self.crm_client_autre = Client.objects.create(
            company=self.other, nom="Client PV78 bis",
            email="pv78bis@example.com")

    def _conception(self, kwc=21.6, option='sans', lead=None, **extra):
        """ACAL2021 — la conception COURANTE rangée du lead (moteur unique)."""
        from apps.ventes.models import ConceptionLead
        champs = dict(
            etat='complet', marche='residentiel', option_retenue=option,
            valeurs={option: {'puissance_kwc': {'valeur': kwc, 'unite': 'kWc', 'source': 'moteur'}}},
            empreinte='a' * 64, niveau_regles=14, version_moteur='t')
        champs.update(extra)
        return ConceptionLead.ranger(lead=lead or self.lead, **champs)

    def _devis(self, company=None, layout=LAYOUT, image='', lead=None):
        company = company or self.company
        return Devis.objects.create(
            company=company,
            reference="DV-PV78-%s" % Devis.objects.count(),
            client=(self.crm_client if company == self.company
                    else self.crm_client_autre),
            lead=lead if lead is not None else self.lead,
            roof_layout=layout, roof_image=image,
            etude_params={'puissance_kwc': 9.9})

    def test_toujours_les_deux_cles_sans_devis(self):
        self.assertEqual(conception_pour_lead(self.lead, self.company),
                         {'kwc': None, 'image_url': None, 'calepinage': None,
                          'devis': None})

    def test_kwc_de_la_conception_jamais_celui_du_devis(self):
        # ACAL2021 — un devis à 7,7 kWc (calepinage) et 9,9 (étude), une
        # conception à 21,6 : la pastille rend 21,6.
        self._devis()
        self._conception(21.6)
        self.assertEqual(conception_pour_lead(self.lead, self.company)['kwc'], 21.6)

    def test_sans_conception_kwc_nul_jamais_suppose(self):
        # Ni le calepinage du devis, ni la puissance de l'étude ne remplacent
        # la conception : sans conception rangée, ``null``.
        self._devis()
        self._devis(layout={'zones': []})
        self.assertIsNone(conception_pour_lead(self.lead, self.company)['kwc'])

    def test_devis_sans_calepinage_ignore(self):
        self._devis(layout=None)
        self.assertIsNone(
            conception_pour_lead(self.lead, self.company)['kwc'])

    def test_deux_brouillons_la_pastille_suit_la_conception(self):
        # Mesuré en direct : deux brouillons à 4,40 et 6,05 kWc, la pastille
        # suivait le DERNIER devis (copie périmée) au lieu de la conception.
        self._devis(layout={'result': {'kwc': 4.4}})
        self._devis(layout={'result': {'kwc': 6.05}})
        self._conception(5.5)
        self.assertEqual(conception_pour_lead(self.lead, self.company)['kwc'], 5.5)

    def test_option_retenue_de_la_conception(self):
        self._conception(7.2, option='avec',
                         valeurs={'sans': {'puissance_kwc': {'valeur': 6.0, 'unite': 'kWc', 'source': 'moteur'}},
                                  'avec': {'puissance_kwc': {'valeur': 7.2, 'unite': 'kWc', 'source': 'moteur'}}})
        self.assertEqual(conception_pour_lead(self.lead, self.company)['kwc'], 7.2)

    def test_conception_refusee_kwc_nul(self):
        self._conception(etat='refus', option_retenue='', valeurs={},
                         refus={'code': 'localisation_inconnue', 'champ': 'ville', 'message': 'x'})
        self.assertIsNone(conception_pour_lead(self.lead, self.company)['kwc'])

    def test_lot93_la_facture_porte_le_nom_du_champ_affiche_par_la_fiche(self):
        """L5F-198 (fondateur, 27/12/2026) — la phrase « pourquoi » et l'objet d'un refus nomment la facture comme la
        fiche du lead l'affiche, selon la case « L'été est différent de l'hiver ? »."""
        from apps.ventes.conception.service import libelle_champ
        from apps.ventes.conception.societe import objet_du_refus

        for coche, hiver in ((False, 'Facture mensuelle (MAD/mois)'), (True, 'Facture Hiver (MAD/mois)')):
            with self.subTest(ete_differente=coche):
                self.lead.ete_differente = coche
                self.assertEqual(libelle_champ(self.lead, 'facture_hiver'), hiver)
                self.assertEqual(objet_du_refus('facture_hiver', self.lead),
                                 'le champ « %s » de la fiche du lead' % hiver)
                self.assertEqual(libelle_champ(self.lead, 'facture_ete'), 'Facture Été (MAD/mois)')

    def test_lot42_le_refus_servi_dit_son_objet_en_mots(self):
        """Lot 42 (R42-3) — la conception refusée servie à la fiche du lead porte ``refus.objet`` : l'objet
        du refus en mots de métier (« le panneau du catalogue »), que le bandeau affiche à la place du nom
        technique du champ ; ``None`` quand rien ne le dit en français (l'écran se tait). Décision du
        fondateur du 27/12/2026 (L5F-198, « Selon la case ») : la facture porte le libellé exact de l'écran."""
        from apps.ventes.selectors_conception import conception_courante

        for champ, objet in (('panneau_produit_id', 'le panneau du catalogue'),
                             ('onduleur_produit_id', "l'onduleur du catalogue"),
                             ('facture_hiver', 'le champ « Facture mensuelle (MAD/mois) » de la fiche du lead'),
                             ('facture_hiver', 'le champ « Facture Hiver (MAD/mois) » de la fiche du lead'),
                             ('champ_inconnu_du_moteur', None), (None, None)):
            with self.subTest(champ=champ, objet=objet):
                type(self.lead).objects.filter(pk=self.lead.pk).update(ete_differente='Hiver' in (objet or ''))
                self._conception(etat='refus', option_retenue='', valeurs={},
                                 refus={'code': 'refus_moteur', 'champ': champ, 'message': 'Couple incompatible.'})
                refus = conception_courante(self.company, self.lead.pk)['refus']
                self.assertEqual((refus['champ'], refus['message']), (champ, 'Couple incompatible.'))
                self.assertEqual(refus['objet'], objet)
                self.assertNotIn(str(champ), refus['objet'] or '')

    def test_lot42_les_phrases_rangees_se_redisent_a_la_lecture(self):
        """Lot 42 (S3-2, S3-3) — un refus RANGÉ avant le lot 42 (« INCOMPATIBLE » en capitales, phrase de
        l'électricien) et la supposition « option non proposée » sont redits en mots de métier au moment
        de servir, par la même fonction ; ce qui est rangé ne change pas. Mutant : servir le texte rangé
        tel quel ⇒ rouge."""
        from apps.ventes.selectors_conception import conception_courante

        noyau = ("entrée MPPT 1 : 2 chaîne(s) en parallèle → Isc cumulé 18,6 A > 18,0 A maxi admissible en "
                 "court-circuit sur l'entrée MPPT 1 (fiche constructeur) — configuration HORS SPÉCIFICATION, "
                 "réduire le nombre de chaînes sur cette entrée ou prendre un onduleur à entrées plus larges")
        redit = ("le courant de court-circuit des panneaux (18,6 A) dépasse ce qu'accepte l'entrée n° 1 de "
                 "cet onduleur (18,0 A)")
        range_ = 'Couple Panneau 710 Wc / Onduleur réseau 5 kW INCOMPATIBLE : %s.' % noyau
        option = ("Option sans batterie non proposée : %s. L'onduleur désigné à la main sert l'option avec "
                  'batterie.' % range_.rstrip('.'))
        version = self._conception(
            etat='refus', option_retenue='', valeurs={},
            refus={'code': 'refus_moteur', 'champ': 'panneau_produit_id', 'message': range_},
            suppositions=[{'code': 'option_non_proposee', 'message': option},
                          {'code': 'autre', 'message': 'Tel quel.'}])
        servi = conception_courante(self.company, self.lead.pk)
        attendu = 'Couple Panneau 710 Wc / Onduleur réseau 5 kW incompatible : %s.' % redit
        self.assertEqual(servi['refus']['message'], attendu)
        self.assertEqual([s['message'] for s in servi['suppositions']], [
            "Option sans batterie non proposée : %s. L'onduleur désigné à la main sert l'option avec "
            'batterie.' % attendu.rstrip('.'), 'Tel quel.'])
        for texte in (servi['refus']['message'], servi['suppositions'][0]['message']):
            for sigle in ('MPPT', 'Isc', 'chaîne(s)', 'INCOMPATIBLE', 'SPÉCIFICATION', 'hors spécification'):
                self.assertNotIn(sigle, texte)
        if version is not None:
            version.refresh_from_db()
            self.assertEqual(version.refus['message'], range_)  # la lecture n'écrit rien

    def test_scope_societe(self):
        self._devis(company=self.other)
        # Même lead, autre société sur le devis → rien ne remonte.
        self.assertEqual(conception_pour_lead(self.lead, self.company),
                         {'kwc': None, 'image_url': None, 'calepinage': None,
                          'devis': None})

    def test_conception_d_une_autre_societe_ne_remonte_pas(self):
        self._conception(8.8)  # rangée sous la société du lead : l'autre société ne la lit pas
        self.assertIsNone(conception_pour_lead(self.lead, self.other)['kwc'])

    def test_image_url_chemin_relatif_meme_origine(self):
        # ACAL314 — un chemin RELATIF servi par Django, plus une URL
        # pré-signée (hôte interne minio:9000, injoignable du navigateur).
        devis = self._devis(image='ventes/1/rendu.png')
        with mock.patch('apps.ventes.utils.pdf.roof_image_signed_url',
                        return_value='https://minio/signed?x=1') as signe:
            resultat = conception_pour_lead(self.lead, self.company)
        self.assertEqual(
            resultat['image_url'],
            f'/api/django/ventes/devis/{devis.pk}/roof-image/fichier/')
        signe.assert_not_called()

    def test_stockage_indisponible_ne_casse_rien(self):
        # Le chemin ne lit pas le magasin : une panne de stockage ne touche
        # ni le kWc ni la fiche (le proxy répondra 404 au navigateur).
        self._devis(image='ventes/1/rendu.png')
        self._conception(7.7)
        with mock.patch('apps.ventes.utils.pdf.roof_image_signed_url',
                        side_effect=RuntimeError('MinIO down')):
            resultat = conception_pour_lead(self.lead, self.company)
        self.assertTrue(resultat['image_url'].startswith('/api/django/'))
        self.assertEqual(resultat['kwc'], 7.7)

    # ── ACAL2021 — la pastille lit la CONCEPTION, plus le vendu ni le calepinage ──
    def test_pastille_ne_lit_plus_le_vendu(self):
        """Devis 10 lignes de 550 W (5,5 kWc, ``puissance_kwc_du_devis``) et
        une conception à 8,0 kWc : la pastille dit 8,0 (ACAL273 remplacé)."""
        from decimal import Decimal

        from apps.stock.models import Produit
        devis = self._devis(layout={'result': {'kwc': 7.2, 'panels': 10}})
        produit = Produit.objects.create(
            company=self.company, nom='Panneau Solar 550W', sku='ACAL273-550',
            prix_vente=Decimal('1000'), prix_achat=Decimal('1'),
            quantite_stock=100)
        devis.lignes.create(
            produit=produit, designation='Panneau Solar 550W',
            quantite=Decimal('10'), prix_unitaire=Decimal('1000'))
        self._conception(8.0)
        resultat = conception_pour_lead(self.lead, self.company)
        self.assertEqual(resultat['kwc'], 8.0)
        self.assertIsNone(resultat['calepinage'])

    def test_lead_sans_conception_ne_lit_plus_le_calepinage_mais_garde_le_lien(self):
        """Calepinage ouvert de 12 modules de 710 Wc (8,52 kWc) mais aucune
        conception rangée : kWc ``null`` (jamais le chiffre du calepinage),
        le LIEN du calepinage reste servi."""
        from apps.calepinage.models import Calepinage
        calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Toit',
            roof_layout={
                'modules': [{'id': 'm710', 'pmaxWc': 710}],
                'zones': [{'label': 'Sud',
                           'geometry': {'count': 12, 'moduleId': 'm710'}}]})
        resultat = conception_pour_lead(self.lead, self.company)
        self.assertIsNone(resultat['kwc'])
        self.assertEqual(
            resultat['calepinage'],
            {'id': calepinage.pk, 'statut': calepinage.statut,
             'reference': reference_calepinage(calepinage)})
        self.assertIsNone(resultat['devis'])

    def test_calepinage_servi_aussi_quand_un_devis_existe(self):
        """R2-10 — avec un devis, le lien vers le calepinage ne disparaît
        plus ; le statut du devis est servi (clé additive ``devis``)."""
        from apps.calepinage.models import Calepinage
        calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='',
            roof_layout={'zones': []})
        devis = self._devis()
        self._conception(7.7)
        resultat = conception_pour_lead(self.lead, self.company)
        self.assertEqual(resultat['calepinage']['id'], calepinage.pk)
        self.assertEqual(resultat['calepinage']['reference'],
                         reference_calepinage(calepinage))
        self.assertEqual(resultat['kwc'], 7.7)
        self.assertEqual(resultat['devis'], {
            'id': devis.pk, 'reference': devis.reference,
            'statut': devis.statut, 'kwc': None})  # sans ligne panneau : rien d'illisible inventé

    def test_devis_accepte_porte_sa_puissance(self):
        """ACAL2021 (lot 25) — le devis ACCEPTÉ porte SON kWc (règle unique
        ``puissance_kwc_du_devis``) : la pastille ne dit « vendus » que s'il
        est celui de la conception. Lot 51 : les autres statuts le portent aussi."""
        devis = self._devis()
        self._conception(21.6)
        Devis.objects.filter(pk=devis.pk).update(statut=Devis.Statut.ACCEPTE)
        with mock.patch('apps.ventes.domain.scenario.puissance_kwc_du_devis',
                        return_value=15.75):
            resultat = conception_pour_lead(self.lead, self.company)
        self.assertEqual(resultat['kwc'], 21.6)
        self.assertEqual(resultat['devis']['kwc'], 15.75)

    def test_lot51_devis_brouillon_porte_sa_puissance_pas_celle_de_la_conception(self):
        """Lot 51 (rejeu 20) — la conception pose 11 panneaux (7,81 kWc), le devis (brouillon) en porte
        4 : la clé servie ``devis.kwc`` dit les kWc des 4 panneaux du devis, jamais ceux de la conception.
        Mutant : ne lire le kWc que d'un devis accepté ⇒ rouge."""
        devis = self._devis()
        self._conception(7.81)
        with mock.patch('apps.ventes.domain.scenario.puissance_kwc_du_devis',
                        return_value=2.84) as lu:
            resultat = conception_pour_lead(self.lead, self.company)
        self.assertEqual(devis.statut, 'brouillon')
        lu.assert_called_once_with(devis, option='')
        self.assertEqual(resultat['kwc'], 7.81)
        self.assertEqual(resultat['devis']['kwc'], 2.84)

    def test_calepinage_d_une_autre_societe_jamais_servi(self):
        from apps.calepinage.models import Calepinage
        Calepinage.objects.create(
            company=self.other, lead_id=self.lead.pk, titre='X',
            roof_layout={'zones': []})
        self._devis()
        self.assertIsNone(
            conception_pour_lead(self.lead, self.company)['calepinage'])

    def test_selecteur_crm_passe_plat(self):
        self._devis()
        self._conception(7.7)
        self.assertEqual(conception_3d_du_lead(self.lead),
                         conception_pour_lead(self.lead, self.company))
        self.assertEqual(conception_3d_du_lead(None),
                         {'kwc': None, 'image_url': None, 'calepinage': None,
                          'devis': None})


class ConceptionSurLaFicheLeadTest(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom="Acme", slug="pv78b-acme")
        self.user = User.objects.create_user(
            username="pv78b_resp", password="x",
            role_legacy="responsable", company=self.company)
        self.api = APIClient()
        self.api.force_authenticate(self.user)
        self.lead = Lead.objects.create(
            company=self.company, nom="Lead PV78b", telephone="0600000079")
        self.crm_client = Client.objects.create(
            company=self.company, nom="Client PV78b",
            email="pv78b@example.com")
        Devis.objects.create(
            company=self.company, reference="DV-PV78B-1", lead=self.lead,
            client=self.crm_client, roof_layout=LAYOUT)

    def test_fiche_expose_la_conception(self):
        from apps.ventes.models import ConceptionLead
        ConceptionLead.ranger(
            lead=self.lead, etat='complet', marche='residentiel', option_retenue='sans',
            valeurs={'sans': {'puissance_kwc': {'valeur': 7.7, 'unite': 'kWc', 'source': 'moteur'}}},
            empreinte='a' * 64, niveau_regles=14, version_moteur='t')
        resp = self.api.get('/api/django/crm/leads/%s/' % self.lead.id)
        self.assertEqual(resp.status_code, 200)
        self.assertIn('conception', resp.data)
        # Y-3 — taille « moteur » (aucune pose) : la fiche la sert comme un besoin estimé.
        self.assertEqual(set(resp.data['conception']), {'kwc', 'image_url', 'calepinage', 'devis', 'estime'})
        self.assertEqual(resp.data['conception']['kwc'], 7.7)
        self.assertIs(resp.data['conception']['estime'], True)

    def test_liste_ne_porte_pas_la_conception(self):
        resp = self.api.get('/api/django/crm/leads/')
        self.assertEqual(resp.status_code, 200)
        lignes = resp.data['results'] if isinstance(resp.data, dict) \
            else resp.data
        self.assertTrue(lignes)
        for ligne in lignes:
            self.assertNotIn('conception', ligne)


class VerdictsPoseSansConceptionElectriqueTest(SimpleTestCase):
    """ACAL2016 — l'option retenue n'a pas de conception électrique (verdicts rangés « non calculé ») : la pose,
    même de même compte que la conception, est jugée par la porte du moteur, jamais « Non calculé »."""

    def test_pose_de_meme_compte_jugee_par_la_porte_du_moteur(self):
        from apps.ventes.conception import porte_calepinage
        from apps.ventes.selectors_conception import verdicts_pour_le_calepinage

        ligne = {'produit': 7, 'designation': 'Onduleur', 'quantite': 1}
        non_calcule = {'ratio_dc_ac': None, 'capacite_hybride': None, 'longueur_chaine': None,
                       'non_calcule': "Conception électrique calculée pour l'autre option seulement"}
        conception = {'lead': 9, 'option_retenue': 'avec', 'valeurs': {'avec': {
            'nb_panneaux': {'valeur': 6}, 'puissance_kwc': {'valeur': 4.26}, 'onduleurs': {'valeur': [ligne]},
            'verdicts': {'valeur': non_calcule}}}}
        pose = {'nb_panneaux': 6, 'kwc': 4.26, 'ratio': 0.85, 'onduleur_produit': 7, 'chaines': [{'nb_modules': 6}]}
        jugees = {'ratio_dc_ac': {'valeur': 0.85, 'conforme': True}, 'capacite_hybride': None,
                  'longueur_chaine': None}
        with mock.patch.object(porte_calepinage, 'verdicts_electriques', return_value=jugees) as regle:
            rendus, note, a_recalculer = verdicts_pour_le_calepinage(mock.Mock(), conception, pose)
        regle.assert_called_once()
        self.assertEqual(rendus['ratio_dc_ac']['valeur'], 0.85)
        self.assertIsNone(rendus['non_calcule'])
        self.assertEqual((note, a_recalculer), ('', False))


class OnduleurDesigneJugeApresEnregistrementTest(SimpleTestCase):
    """Lot 59 (rejeu 25) — 8 × 710 W (5,68 kWc), onduleur 5 kW désigné à la main, le moteur garde son 10 kW
    (décision E6 B2) : « Prêt à envoyer ? » juge l'onduleur DÉSIGNÉ (1,14), jamais le verdict rangé du 10 kW
    (0,57 sous le seuil bas) ; le choix du moteur est nommé à part. Sans désignation : le verdict rangé, tel quel.
    Formes : la conception du contrat ``conception_lead.json`` (``exemple``), les verdicts par la vraie règle
    (``porte_calepinage.verdicts_electriques``), la ligne par ``pret_a_envoyer._ratio_de_la_conception``."""

    REGLAGES = {'seuil_bas_dc_ac': {'valeur': 1.0, 'source': 'réglage société'},
                'borne_usuelle_dc_ac': {'valeur': 1.3, 'source': 'réglage société'}}
    FICHES = {10: ({'ac_kw': 10.0}, SimpleNamespace(nom='Onduleur triphasé 10 kW', role_devis=None)),
              5: ({'ac_kw': 5.0}, SimpleNamespace(nom='Onduleur triphasé 5 kW', role_devis=None))}

    def _lignes(self, pose):
        import json
        from pathlib import Path

        from apps.calepinage.services.pret_a_envoyer import _ratio_de_la_conception
        from apps.ventes.conception import porte_calepinage as P
        from apps.ventes.selectors_conception import verdicts_pour_le_calepinage

        with mock.patch.object(P, '_onduleur_lu', side_effect=lambda _c, pk: self.FICHES[pk]), \
                mock.patch.object(P, '_reglages_electriques', return_value=self.REGLAGES):
            ligne = {'produit': 10, 'designation': 'Onduleur triphasé 10 kW', 'quantite': 1}
            range_ = P.verdicts_electriques(None, {'ratio_dc_ac': 0.57, 'chaines': []}, [ligne], 5.68)
            contrat = json.loads((Path(P.__file__).resolve().parents[1] / 'contract_samples'
                                  / 'conception_lead.json').read_text(encoding='utf-8'))['exemple']
            valeurs = contrat['valeurs'][contrat['option_retenue']]
            valeurs.update(nb_panneaux=dict(valeurs['nb_panneaux'], valeur=8),
                           puissance_kwc=dict(valeurs['puissance_kwc'], valeur=5.68),
                           onduleurs=dict(valeurs['onduleurs'], valeur=[ligne]),
                           verdicts=dict(valeurs['verdicts'], valeur=dict(range_, non_calcule=None)))
            with mock.patch.object(P, 'verdicts_electriques', wraps=P.verdicts_electriques) as regle:
                jugement = verdicts_pour_le_calepinage(None, contrat, pose)
        return jugement, _ratio_de_la_conception(jugement), regle

    def test_l_onduleur_designe_est_juge_et_le_moteur_nomme_a_part(self):
        pose = {'nb_panneaux': 8, 'kwc': 5.68, 'ratio': 1.14, 'onduleur_produit': 5, 'chaines': [],
                'onduleur_provenance': 'explicite'}
        (jugees, note, _r), controle, _regle = self._lignes(pose)
        self.assertEqual((jugees['ratio_dc_ac']['valeur'], jugees['ratio_dc_ac']['conforme']), (1.14, True))
        self.assertEqual(note, 'jugé pour l’onduleur retenu ici, désigné ; onduleur de la conception du lead : '
                               '« Onduleur triphasé 10 kW » ; pour en changer : carte Onduleur de l’étape Électrique')
        self.assertEqual(controle['etat'], 'ok')
        self.assertIn('1,14', controle['valeur_texte'])
        self.assertNotIn('0,57', controle['valeur_texte'])

    def test_sans_designation_le_verdict_range_tel_quel(self):
        pose = {'nb_panneaux': 8, 'kwc': 5.68, 'ratio': 0.57, 'onduleur_produit': 10, 'chaines': []}
        (jugees, note, _r), controle, regle = self._lignes(pose)
        regle.assert_not_called()
        self.assertEqual((jugees['ratio_dc_ac']['valeur'], note, controle['etat']), (0.57, '', 'a_regler'))
        self.assertIn('0,57, sous le seuil bas de 1,00', controle['valeur_texte'])


def _bases_de_la_fiche():
    """D-ACAL-275 — les fabriques du moteur unique (``test_conception_lead``), lues par le MODULE :
    ses tests ne sont pas recollectés ici."""
    from apps.ventes.tests import test_conception_lead as TCL

    return (TCL._emprunt(TCL.RelanceConceptionTests, '_relancer'),
            TCL._emprunt(TCL.FigeageDevisAutoTests, *TCL._FABRIQUES),
            TCL._emprunt(TCL.ServirConceptionTests, '_api'))


class ProductionDeLaConceptionSurLaFicheTest(*_bases_de_la_fiche(), TestCase):
    """D-ACAL-275 (ACAL2023, « un seul chiffre ») — 15 panneaux posés, 14 raccordés : la fiche du lead
    lit la production de LA conception = le P50 de la pose (celui de « Montrer au client »,
    ``production.total.p50_kwh``), avec LA phrase de « Montrer au client ». Débrancher un module ne
    change pas ``layout_hash`` : avant, la conception rangée tous raccordés (ou sur le repli de
    productible) restait servie à jamais (la fiche affichait 17 100 kWh/an pour 15 panneaux)."""

    P50_15, P50_14 = 17532.7, 16363.8
    MENSUEL = [0.06, 0.065, 0.08, 0.09, 0.1, 0.1, 0.105, 0.1, 0.09, 0.08, 0.06, 0.07]

    def _resultat(self, kwc_pose, *, hors):
        p50 = self.P50_14 if hors else self.P50_15
        kwc = round(kwc_pose * (15 - hors) / 15, 3)
        return {'pose': {'total_modules': 15, 'kwc': kwc_pose},
                'production': {'total': {'kwc': kwc, 'p50_kwh': p50, 'complete': True},
                               'hors_chaine': {'modules': hors, 'p50_kwh': 1168.9 if hors else 0},
                               'mensuel': [{'p50_kwh': round(p50 * m, 1)} for m in self.MENSUEL]}}

    def _toit(self, calepinage, kwc_pose, *, hors):
        from apps.calepinage.models import Calepinage
        layout = {'version': 2, 'panelWatt': 600, 'zones': [{'id': 'zA', 'label': 'zA', 'geometry': {
            'count': 15, 'kwc': kwc_pose, 'azimuthDeg': 180.0, 'tiltDeg': 25.0}}]}
        Calepinage.objects.filter(pk=calepinage.pk).update(
            roof_layout=layout, layout_hash='c' * 64, resultat=self._resultat(kwc_pose, hors=hors))

    def _servi(self, calepinage, variante=None):
        from apps.calepinage.models import Calepinage
        resultat = Calepinage.objects.get(pk=calepinage.pk).resultat
        return dict(resultat, simule=True, simulation_perimee=False, calcule_le='2026-12-01T10:00:00+01:00',
                    cascade={})

    def test_quinze_poses_quatorze_raccordes_la_fiche_lit_le_p50_et_la_phrase(self):
        from apps.calepinage.models import Calepinage
        from apps.calepinage.services.rapport.synthese import phrase_production_comptee
        from apps.ventes.conception import porte_calepinage as P
        from apps.ventes.models import ConceptionLead
        from apps.ventes.tests._conception_fixtures import _reglages_de_la_societe
        from apps.ventes.tests.test_conception_lead import URL_CONCEPTION, _declencheur

        company, lead = self._cas('res_batterie_sans')
        _reglages_de_la_societe(company)
        api = self._api(self._utilisateur(company))
        calepinage = Calepinage.objects.create(company=company, lead_id=lead.pk, titre='Toit')
        pose = {'nb_panneaux': 15, 'kwc': None, 'complete': True, 'a_la_main': False,
                'empreinte_pose': 'c' * 64, 'manquants': [], 'module_produit': None}
        for patch in (mock.patch.object(P, 'pose_du_calepinage', return_value=pose),
                      mock.patch('apps.calepinage.selectors_devis.resultat_servi', side_effect=self._servi)):
            patch.start()
            self.addCleanup(patch.stop)

        def relancer():
            return self._relancer(lead, company, _declencheur('pose_enregistree'), forcer=True).conception

        def production(version):
            return version.valeurs[version.option_retenue]['production_annuelle']

        # Tous raccordés : le kWc POSÉ est celui des lignes de la conception (15 × le module du moteur).
        self._toit(calepinage, 9.0, hors=0)
        kwc_pose = relancer().valeurs['sans']['puissance_kwc']['valeur']
        self._toit(calepinage, kwc_pose, hors=0)
        tous = relancer()
        self.assertEqual(production(tous), {'valeur': self.P50_15, 'unite': 'kWh/an', 'source': 'pose'})
        self.assertIsNone(api.get(URL_CONCEPTION % lead.pk).json()['production_comptee'])

        # Un module débranché, même pose (même ``layout_hash``) : la version rangée n'est plus celle de la pose.
        self._toit(calepinage, kwc_pose, hors=1)
        lue = api.get(URL_CONCEPTION % lead.pk).json()
        self.assertTrue(lue['perimee'])  # mutant « hors chaîne hors de l'empreinte » : False, 17 533 servi à jamais
        version = self._relancer(lead, company, _declencheur('pose_enregistree')).conception
        self.assertEqual(version.version, tous.version + 1)
        self.assertEqual(ConceptionLead.objects.get(lead=lead, courante=True).pk, version.pk)
        corps = api.get(URL_CONCEPTION % lead.pk).json()
        self.assertFalse(corps['perimee'])
        servie = corps['valeurs'][corps['option_retenue']]['production_annuelle']
        self.assertEqual((servie['valeur'], servie['source']), (self.P50_14, 'pose'))  # 16 364, pas 17 533
        resultat = Calepinage.objects.get(pk=calepinage.pk).resultat
        phrase = phrase_production_comptee(resultat, resultat['pose'])
        self.assertTrue(phrase.startswith('Production comptée sur 14 des 15 panneaux posés'), phrase)
        self.assertEqual(corps['production_comptee'], phrase)  # LA phrase de « Montrer au client »

    def test_d_acal_275_chemin_reel_resultat_range_sans_pose_la_fiche_dit_14_des_15(self):
        """Chemin réel : la simulation range ses blocs par l'écrivain unique (``resultat.modifier_resultat``,
        appelé par ``simulation._ecrire_les_blocs``) et ne range JAMAIS de bloc ``pose``
        (``electrique.resultat_calepinage`` le pose à la lecture). Relance du moteur puis GET de la fiche :
        la phrase « 14 des 15 » est servie (elle était ``null``)."""
        from apps.calepinage.models import Calepinage
        from apps.calepinage.services.electrique import CLE_SIMULATION
        from apps.calepinage.services.resultat import modifier_resultat
        from apps.ventes.conception import porte_calepinage as P
        from apps.ventes.tests._conception_fixtures import _reglages_de_la_societe
        from apps.ventes.tests.test_conception_lead import URL_CONCEPTION, _declencheur

        company, lead = self._cas('res_batterie_sans')
        _reglages_de_la_societe(company)
        api = self._api(self._utilisateur(company))
        calepinage = Calepinage.objects.create(company=company, lead_id=lead.pk, titre='Toit')
        pose = {'nb_panneaux': 15, 'kwc': None, 'complete': True, 'a_la_main': False,
                'empreinte_pose': 'c' * 64, 'manquants': [], 'module_produit': None}
        for patch in (mock.patch.object(P, 'pose_du_calepinage', return_value=pose),
                      mock.patch('apps.calepinage.selectors_devis.resultat_servi', side_effect=self._servi),
                      mock.patch('urllib.request.urlopen', side_effect=OSError('hors réseau'))):
            patch.start()
            self.addCleanup(patch.stop)

        def simuler(kwc_pose, hors):  # ce que la tâche range : les blocs de la simulation, sans ``pose``
            self._toit(calepinage, kwc_pose, hors=hors)
            Calepinage.objects.filter(pk=calepinage.pk).update(resultat={})
            blocs = {cle: valeur for cle, valeur in self._resultat(kwc_pose, hors=hors).items() if cle != 'pose'}
            blocs[CLE_SIMULATION] = {'version_moteur': '1', 'calcule_le': '2026-12-01T10:00:00+01:00'}
            modifier_resultat(Calepinage.objects.get(pk=calepinage.pk), lambda resultat: resultat.update(blocs))
            self.assertNotIn('pose', Calepinage.objects.get(pk=calepinage.pk).resultat)

        simuler(9.0, 0)
        kwc_pose = self._relancer(lead, company, _declencheur('pose_enregistree'),
                                  forcer=True).conception.valeurs['sans']['puissance_kwc']['valeur']
        simuler(kwc_pose, 1)
        self._relancer(lead, company, _declencheur('pose_enregistree'), forcer=True)
        corps = api.get(URL_CONCEPTION % lead.pk).json()
        servie = corps['valeurs'][corps['option_retenue']]['production_annuelle']
        self.assertEqual((servie['valeur'], servie['source']), (self.P50_14, 'pose'))
        self.assertIsNotNone(corps['production_comptee'])
        self.assertTrue(corps['production_comptee'].startswith('Production comptée sur 14 des 15 panneaux posés'),
                        corps['production_comptee'])

    def test_rejeu25_pose_a_zero_kwh_la_fiche_porte_les_raisons_de_resultats(self):
        """Lot 59 (rejeu 25) — la pose simulée donne 0 kWh (chaînes sous la plage de l'onduleur) : la fiche garde ses
        chiffres et sert ``production_nulle`` = les raisons MÊMES des verdicts que lit Résultats (``resultat/``,
        ``electrique.verdicts[].raison`` non conformes) ; pose qui produit : ``null``."""
        from apps.calepinage.models import Calepinage
        from apps.ventes.conception import porte_calepinage as P
        from apps.ventes.tests._conception_fixtures import _reglages_de_la_societe
        from apps.ventes.tests.test_conception_lead import URL_CONCEPTION, _declencheur

        company, lead = self._cas('res_batterie_sans')
        _reglages_de_la_societe(company)
        api = self._api(self._utilisateur(company))
        calepinage = Calepinage.objects.create(company=company, lead_id=lead.pk, titre='Toit')
        pose = {'nb_panneaux': 15, 'kwc': None, 'complete': True, 'a_la_main': False,
                'empreinte_pose': 'c' * 64, 'manquants': [], 'module_produit': None}
        for patch in (mock.patch.object(P, 'pose_du_calepinage', return_value=pose),
                      mock.patch('apps.calepinage.selectors_devis.resultat_servi', side_effect=self._servi)):
            patch.start()
            self.addCleanup(patch.stop)
        raison = 'par forte chaleur, la tension des panneaux (105,4 V) tombe sous la plage de travail de cet onduleur'
        self._toit(calepinage, 9.0, hors=0)
        self._relancer(lead, company, _declencheur('pose_enregistree'), forcer=True)
        self.assertIsNone(api.get(URL_CONCEPTION % lead.pk).json()['production_nulle'])
        resultat = self._resultat(9.0, hors=0)
        resultat['production']['total']['p50_kwh'] = 0.0
        resultat['electrique'] = {'verdicts': [
            {'code': 'vmp_hot_over_mppt_min', 'conforme': False, 'raison': raison},
            {'code': 'vmp_hot_over_mppt_min', 'conforme': False, 'raison': raison},
            {'code': 'voc_cold_under_vmax', 'conforme': True, 'raison': None}]}
        Calepinage.objects.filter(pk=calepinage.pk).update(resultat=resultat)
        corps = api.get(URL_CONCEPTION % lead.pk).json()
        self.assertEqual(corps['production_nulle'], {'raisons': [raison]})
        self.assertIsNotNone(corps['valeurs'][corps['option_retenue']]['production_annuelle'])


class LaFicheSuitLaPoseTest(*_bases_de_la_fiche(), TestCase):
    """Lot 55 (rejeu 24) — la fiche du lead suit la DERNIÈRE pose enregistrée, jamais une de retard.

    Chemin réel au niveau 15 : ``calepinage.services.layout::enregistrer_layout`` (callbacks de fin de
    transaction joués) → ``pose_enregistree`` → ``conception.receivers::mettre_en_file`` → la tâche
    ``task_relancer_conception`` JOUÉE (son ``apply_async`` capté). La course du rejeu : la relance de
    la pose N lit N panneaux, l'atelier enregistre N+1 PENDANT son calcul (la relance N+1 part), puis
    la relance N range N après le départ de N+1. Avant : la garde (``service::_garde_de_rangement``)
    refusait la relance N+1 (« version plus récente déjà courante ») et la lecture
    (``selectors_conception::_empreinte_des_entrees``) comparait la version à SA propre pose, jamais à
    celle du calepinage : la fiche servait N panneaux comme courants, une pose de retard.
    Mutants : la garde rendue à « même pose seulement » ⇒ la fiche reste à N ; la lecture rendue à
    ``version.empreinte_pose`` ⇒ ``perimee`` reste ``False`` ; le filet rendu à la pose de la version
    (``receivers::_pose_servie``) ⇒ une relance perdue laisse N à jamais."""

    CLES = ('nb_panneaux', 'puissance_kwc', 'production_annuelle')

    def _layout(self, nombre):
        from apps.calepinage.tests import test_calx5_simulation as calx5
        layout = {**calx5.LAYOUT, 'zones': [dict(calx5.LAYOUT['zones'][0])]}
        layout['zones'][0]['geometry'] = {**calx5.LAYOUT['zones'][0]['geometry'], 'count': nombre}
        return layout

    def _enregistrer(self, nombre):
        """La pose enregistrée par l'atelier ; rend les ``kwargs`` des relances mises en file."""
        from apps.calepinage import tasks
        from apps.calepinage.services.layout import enregistrer_layout
        from apps.ventes import tasks as taches_ventes

        self.calepinage.refresh_from_db()  # ``enregistrer_layout`` compare à la pose EN BASE
        with mock.patch.object(taches_ventes.task_relancer_conception, 'apply_async') as relance, \
                mock.patch.object(tasks.simuler_calepinage, 'delay'):
            with self.captureOnCommitCallbacks(execute=True):
                enregistrer_layout(self.calepinage, self._layout(nombre), user=self.user)
        return [appel.kwargs['kwargs'] for appel in relance.call_args_list]

    def _jouer(self, kwargs):
        from apps.ventes import tasks as taches_ventes
        return taches_ventes.task_relancer_conception(**kwargs)

    def _courante(self):
        from apps.ventes.models import ConceptionLead
        version = ConceptionLead.objects.get(lead=self.lead, courante=True)
        return {cle: (version.valeurs[version.option_retenue].get(cle) or {}).get('valeur') for cle in self.CLES}

    def _fiche(self):
        from apps.ventes.tests.test_conception_lead import URL_CONCEPTION
        return self.api.get(URL_CONCEPTION % self.lead.pk).json()

    def _preparer(self, apres, cas='res_batterie_sans'):
        """Lead, calepinage, niveau 15, matériel et PVGIS rejoués ; rend la conception attendue de la
        pose ``apres`` jouée SEULE de bout en bout (LA taille et LA production de cette pose)."""
        import contextlib

        from django.core.cache import cache

        from apps.calepinage.models import Calepinage
        from apps.calepinage.tests import test_calx5_simulation as calx5
        from apps.calepinage.tests.acal_livrables_helpers import patch_materiel
        from apps.ventes.conception import moteur
        from apps.ventes.domain import regles_calcul as RC
        from apps.ventes.tests._conception_fixtures import _reglages_de_la_societe

        cache.clear()
        self.addCleanup(cache.clear)
        self.company, self.lead = self._cas(cas)
        _reglages_de_la_societe(self.company)
        self.user = self._utilisateur(self.company)
        self.api = self._api(self.user)
        self.calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead.pk, titre='Toit')
        pile = contextlib.ExitStack()
        self.addCleanup(pile.close)
        for gestionnaire in (mock.patch.object(RC, 'REGLES_COURANTES', 15), patch_materiel(),
                             mock.patch.object(calx5.service, 'ClientPvgis', calx5._ClientRejoue),
                             mock.patch.object(moteur, 'refus_localisation', return_value=None)):
            pile.enter_context(gestionnaire)
        (seule,) = self._enregistrer(apres)
        self._jouer(seule)
        attendu = self._courante()
        if cas.startswith('res_'):  # le résidentiel prend la taille de la pose ; C&I et pompage la leur
            self.assertEqual(attendu['nb_panneaux'], apres)
        return attendu

    def _servie(self, corps):
        servies = corps['valeurs'][corps['option_retenue']]
        return {cle: (servies.get(cle) or {}).get('valeur') for cle in self.CLES}

    def _course(self, avant, apres, cas='res_batterie_sans'):
        from datetime import timedelta

        from django.utils import timezone
        from freezegun import freeze_time

        from apps.ventes.conception import moteur
        from apps.ventes.selectors_conception import kwc_de_la_conception_courante

        attendu = self._preparer(apres, cas)
        # L'horloge (figée par les fabriques) avance À LA MAIN : t0 la relance « avant » part, t0+1 s
        # l'atelier enregistre « apres » et sa relance part, t0+2 s la relance « avant » range.
        horloge = freeze_time(timezone.now())
        pas = horloge.start()
        self.addCleanup(horloge.stop)
        t0 = timezone.now()
        (premiere,) = self._enregistrer(avant)
        lue = moteur.pose_reelle
        depart = {}

        def pose_lue_puis(geste):
            def pose(*args, **kwargs):
                rendue = lue(*args, **kwargs)
                geste()
                return rendue
            return pose

        def enregistrer_pendant_le_calcul():  # la pose « avant » est LUE : l'atelier enregistre « apres »
            pas.move_to(t0 + timedelta(seconds=1))
            (depart['kwargs'],) = self._enregistrer(apres)
            pas.move_to(t0 + timedelta(seconds=2))
        with mock.patch.object(moteur, 'pose_reelle', side_effect=pose_lue_puis(enregistrer_pendant_le_calcul)):
            self._jouer(premiere)
        if cas.startswith('res_'):
            self.assertEqual(self._courante()['nb_panneaux'], avant)  # la relance « avant » a rangé « avant »

        # Entre les deux relances : la version rangée n'est plus celle de la pose, la fiche le DIT.
        self.assertTrue(self._fiche()['perimee'])  # mutant « la version comparée à SA pose » : False

        pas.move_to(t0 + timedelta(seconds=1))  # la relance « apres » est partie à t0+1 s, avant le rangement
        with mock.patch.object(moteur, 'pose_reelle',
                               side_effect=pose_lue_puis(lambda: pas.move_to(t0 + timedelta(seconds=3)))):
            self._jouer(depart['kwargs'])
        corps = self._fiche()
        self.assertFalse(corps['perimee'])
        self.assertEqual(self._servie(corps), attendu)  # mutant garde « même pose seulement » : « avant »
        if cas.startswith('res_'):
            self.assertEqual(corps['entrees_utilisees']['pose'], {'source': 'calepinage', 'valeur': apres})
        self.assertEqual(kwc_de_la_conception_courante(self.company, self.lead.pk), attendu['puissance_kwc'])

    def test_neuf_puis_onze_la_fiche_dit_onze(self):
        self._course(9, 11)

    def test_sept_puis_huit_la_fiche_dit_huit(self):
        self._course(7, 8)

    def test_jumeau_c_i_neuf_puis_onze(self):
        """Jumeaux : ni la garde, ni la lecture, ni le filet ne lisent le marché ; la fiche finit sur la
        conception de la pose « apres » jouée seule, jamais « recalcul en cours » à tort."""
        self._course(9, 11, 'ci_commercial')

    def test_jumeau_c_i_deux_options_neuf_puis_onze(self):
        self._course(9, 11, 'ci_commercial_deux_options')

    def test_jumeau_pompage_neuf_puis_onze(self):
        self._course(9, 11, 'agr_pompe_courbe')

    def test_relance_perdue_le_filet_range_la_pose_enregistree(self):
        """La relance de la pose 11 perdue (marqueur expiré) : la lecture dit « recalcul en cours » et
        SA relance (le filet, sans pose dans l'événement) range la pose ENREGISTRÉE, pas celle de la
        version (avant : même empreinte, rien recalculé, 9 panneaux « en cours » à jamais)."""
        from django.core.cache import cache

        from apps.ventes import tasks as taches_ventes

        attendu = self._preparer(11)
        (neuf,) = self._enregistrer(9)
        self._jouer(neuf)
        self.assertEqual(self._enregistrer(11)[0]['lead_id'], self.lead.pk)
        cache.clear()  # la tâche « 11 » est perdue avec son marqueur
        with mock.patch.object(taches_ventes.task_relancer_conception, 'apply_async') as filet:
            corps = self._fiche()
        self.assertTrue(corps['perimee'])
        self.assertEqual(self._servie(corps)['nb_panneaux'], 9)  # servie, mais dite « recalcul en cours »
        self._jouer(filet.call_args.kwargs['kwargs'])
        corps = self._fiche()
        self.assertFalse(corps['perimee'])
        self.assertEqual(self._servie(corps), attendu)

    def _meteo_d_une_annee_selon_le_pan(self):
        """Douze mois rejoués (2020-2021, la fenêtre du cas), le socle de pertes saisi et le module de la conception
        (550 Wc) : la simulation est COMPLÈTE, la conception porte SA production (source « pose »). Un pan à 60° reçoit
        20 % de moins : deux poses de même taille ont deux productions distinctes."""
        import copy
        import datetime

        from apps.calepinage.models import Calepinage
        from apps.calepinage.tests import test_calx5_simulation as calx5
        from apps.calepinage.tests.test_acal_completude_simulation import SOCLE_SAISI

        pleine, moment, points = calx5._reponse_meteo(), datetime.datetime(2020, 1, 1), []
        while moment.year < 2022:
            globale = max(0.0, 900.0 - abs(moment.hour - 13) * 130.0)
            points.append({'annee': moment.year, 'mois': moment.month, 'jour': moment.day, 'heure': moment.hour,
                           'gi_w_m2': globale, 'gb_i_w_m2': globale * 0.8, 'gd_i_w_m2': globale * 0.18,
                           'gr_i_w_m2': globale * 0.02, 't2m_c': 18.0, 'ws10m': 2.5,
                           'h_sun_deg': max(0.0, 60.0 - abs(moment.hour - 13) * 8.0)})
            moment += datetime.timedelta(hours=1)
        pleine['points'] = pleine['serie_horaire']['points'] = points
        faible = copy.deepcopy(pleine)
        for point in faible['points']:
            for cle in ('gi_w_m2', 'gb_i_w_m2', 'gd_i_w_m2', 'gr_i_w_m2'):
                point[cle] *= 0.8
        faible['serie_horaire']['points'] = faible['points']

        def serie(client, **demande):
            client.demandes.append(demande)
            return faible if abs((demande.get('inclinaison_deg') or 0) - 60) < 1 else pleine
        creer = Calepinage.objects.create
        for patch in (mock.patch.object(calx5._ClientRejoue, 'serie_irradiance', serie),
                      mock.patch.dict(calx5.MODULE, pmax_wc=550.0), mock.patch.dict(calx5.LAYOUT, panelWatt=550),
                      mock.patch.object(Calepinage.objects, 'create',
                                        side_effect=lambda **champs: creer(**{'pertes': SOCLE_SAISI, **champs}))):
            patch.start()
            self.addCleanup(patch.stop)

    def test_r26_8_pose_enregistree_pendant_la_simulation_la_fiche_suit_la_derniere(self):
        """R26-8 — calepinage neuf : la relance de la pose A SIMULE A ; PENDANT sa chaîne, l'atelier enregistre
        la pose B (même taille, autre pan) et sa relance part ; A finit — sa simulation est périmée (la pose a
        changé sous elle) ; puis la relance de B simule B et finit. Avant : A rangeait quand même, sur la
        production de la ville (sa simulation ne valait plus pour la pose), un SECOND chiffre de la même pose que
        la fiche et l'atelier lisaient. Maintenant A ne range rien : la seule conception rangée est celle de B,
        production de SA simulation. Mutant « porte_calepinage : la pose changée pendant la simulation non relue »
        ⇒ après A, la fiche porte la production de la ville — rouge."""
        from datetime import timedelta

        from django.core.cache import cache
        from django.utils import timezone
        from freezegun import freeze_time

        from apps.calepinage.models import Calepinage
        from apps.calepinage.tests import test_calx5_simulation as calx5
        from apps.ventes.models import ConceptionLead

        self._meteo_d_une_annee_selon_le_pan()
        attendu = self._preparer(8)  # la pose B jouée seule, puis le calepinage remis à neuf
        ConceptionLead.objects.filter(lead=self.lead).delete()
        Calepinage.objects.filter(pk=self.calepinage.pk).update(resultat={}, roof_layout={}, layout_hash='')
        cache.clear()
        pose_b = self._layout

        def pose_a(nombre):
            layout = pose_b(nombre)
            layout['zones'][0]['geometry'] = dict(layout['zones'][0]['geometry'], azimuthDeg=90.0, tiltDeg=60.0)
            return layout
        horloge = freeze_time(timezone.now())
        pas = horloge.start()
        self.addCleanup(horloge.stop)
        t0 = timezone.now()
        with mock.patch.object(self, '_layout', pose_a):
            (relance_a,) = self._enregistrer(8)
        chaine, depart = calx5.service.appliquer_chaine, {}

        def chaine_pendant_laquelle_l_atelier_enregistre(*args, **kwargs):
            if 'b' not in depart:
                pas.move_to(t0 + timedelta(seconds=1))
                (depart['b'],) = self._enregistrer(8)
                pas.move_to(t0 + timedelta(seconds=2))
            return chaine(*args, **kwargs)
        with mock.patch.object(calx5.service, 'appliquer_chaine',
                               side_effect=chaine_pendant_laquelle_l_atelier_enregistre):
            self._jouer(relance_a)  # fin de A, périmée
        self.assertIn('b', depart)
        rangees = [v.valeurs[v.option_retenue]['production_annuelle']['valeur']
                   for v in ConceptionLead.objects.filter(lead=self.lead)]
        self.assertEqual(rangees, [])  # mutant : [production de la ville] — un second chiffre
        pas.move_to(t0 + timedelta(seconds=3))
        self._jouer(depart['b'])  # simulation de B, fin de B
        self.assertEqual(self._courante(), attendu)
        self.assertEqual(ConceptionLead.objects.get(lead=self.lead, courante=True).valeurs[
            ConceptionLead.objects.get(lead=self.lead, courante=True).option_retenue]['production_annuelle']['source'],
            'pose')
        corps = self._fiche()
        self.assertFalse(corps['perimee'])
        self.assertEqual(self._servie(corps), attendu)

    def test_r27_1_pvgis_muet_puis_la_reprise_la_fiche_porte_la_production_de_la_pose(self):
        """R27-1 (point 4) — PVGIS coupe trois fois la simulation de la pose enregistrée : la relance ne range
        aucune production de la pose ; la reprise automatique (1 min) simule la pose et la fiche du lead porte
        alors LA conception de cette pose jouée seule (même taille, même production, source « pose »), par le
        même chemin qu'un succès direct. Mutant « la reprise ne relance pas le moteur » ⇒ la fiche reste sans elle."""
        import http.client

        from django.core.cache import cache

        from apps.calepinage import tasks
        from apps.calepinage.models import Calepinage
        from apps.calepinage.tests import test_calx5_simulation as calx5
        from apps.calepinage.tests.test_moteur_async import _ClientCoupe
        from apps.calepinage.tests.test_pvgis_serie import TransportEnSequence
        from apps.ventes.models import ConceptionLead

        self._meteo_d_une_annee_selon_le_pan()
        attendu = self._preparer(8)  # la pose jouée seule (succès direct), puis le calepinage remis à neuf
        ConceptionLead.objects.filter(lead=self.lead).delete()
        Calepinage.objects.filter(pk=self.calepinage.pk).update(resultat={}, roof_layout={}, layout_hash='')
        cache.clear()
        coupure = http.client.RemoteDisconnected('Remote end closed connection without response')
        client = type('ClientCoupe', (_ClientCoupe,), {
            'transport': TransportEnSequence(coupure, coupure, coupure, (200, {})), 'attentes': []})
        self.enterContext(mock.patch.object(calx5.service, 'ClientPvgis', client))
        reprise = self.enterContext(mock.patch.object(tasks.relancer_moteur_calepinage, 'apply_async'))
        (relance,) = self._enregistrer(8)
        self._jouer(relance)
        self.assertEqual([appel.kwargs['countdown'] for appel in reprise.call_args_list], [60])
        rangees = [v.valeurs[v.option_retenue]['production_annuelle']
                   for v in ConceptionLead.objects.filter(lead=self.lead)]
        self.assertNotIn('pose', [production.get('source') for production in rangees])  # la ville, pas la pose
        self.assertNotIn(attendu['production_annuelle'], [production.get('valeur') for production in rangees])

        self.assertEqual(tasks.relancer_moteur_calepinage(**reprise.call_args.kwargs['kwargs']), {'statut': 'done'})
        self.assertEqual(self._courante(), attendu)
        courante = ConceptionLead.objects.get(lead=self.lead, courante=True)
        self.assertEqual(courante.valeurs[courante.option_retenue]['production_annuelle']['source'], 'pose')
        corps = self._fiche()
        self.assertFalse(corps['perimee'])
        self.assertEqual(self._servie(corps), attendu)


def _fabriques_de_la_pose():
    from apps.ventes.tests import test_conception_lead as c
    return (c._emprunt(c.PoseReelleTests, '_servi', '_pose', '_calculer', 'KWH_KWC'),
            c._emprunt(c.RelanceConceptionTests, '_relancer'), c._emprunt(c.FigeageDevisAutoTests, *c._FABRIQUES))


class PoseGardeLesOptionsTests(*_fabriques_de_la_pose(), TestCase):
    """D-ACAL-109 — la conception d'un lead dont la pose complète impose le compte de panneaux."""

    def test_dacal109_une_pose_n_enleve_jamais_une_option(self):
        """D-ACAL-109 (fondateur 25/11, « Keep both options ») — la pose impose le compte : un lead sans
        choix de batterie garde ses DEUX options, chacune au compte de la pose, la retenue d'avant la pose ;
        le choix explicite du lead reste seul. Mutant « la pose prend l'option de l'imposition » : rouge."""
        from apps.crm.models import Lead
        from apps.ventes.domain.regles_calcul import REGLES_POSE_REELLE_2111 as quinze

        company, lead = self._cas('res_facture_dirhams')
        for souhait, attendues in (('', {'sans', 'avec'}), ('avec', {'avec'}), ('sans', {'sans'})):
            with self.subTest(souhait=souhait):
                Lead.objects.filter(pk=lead.pk).update(batterie_souhaitee=souhait)
                lead.refresh_from_db()
                temoin = self._calculer(company, lead, niveau=quinze, calepinage_id=None)[0]
                resultat = self._calculer(company, lead, niveau=quinze, pose=self._pose(12))[0]
                self.assertEqual(resultat.etat, 'complet', resultat.refus)
                self.assertEqual(set(resultat.valeurs), attendues)
                self.assertEqual(resultat.option_retenue, temoin.option_retenue)
                self.assertEqual({resultat.valeurs[o]['nb_panneaux']['valeur'] for o in attendues}, {12})

    def test_lot61_meme_onduleur_avant_et_apres_la_pose_au_meme_compte(self):
        """Lot 61 (constat R26-2 : 5 kW hybride avant la pose, 10 ou 15 kW réseau après) — la pose au MÊME compte
        de panneaux garde les deux options, la retenue d'avant et SON onduleur (modèle, nombre) : celui que l'en-tête
        de l'atelier lit (``equipements.materiel_de_la_conception``). Mutant « la pose prend l'option de
        l'imposition » : rouge."""
        from apps.ventes.domain.regles_calcul import REGLES_POSE_REELLE_2111 as quinze

        company, lead = self._cas('res_facture_dirhams')
        temoin = self._calculer(company, lead, niveau=quinze, calepinage_id=None)[0]
        retenue = temoin.option_retenue
        self.assertEqual(set(temoin.valeurs), {'sans', 'avec'})
        posee = self._calculer(company, lead, niveau=quinze,
                               pose=self._pose(temoin.valeurs[retenue]['nb_panneaux']['valeur']))[0]
        self.assertEqual((set(posee.valeurs), posee.option_retenue), (set(temoin.valeurs), retenue))
        for cle in ('nb_panneaux', 'onduleur_produit', 'nombre_onduleurs'):  # l'autre option suit le compte posé
            with self.subTest(cle=cle):
                self.assertEqual(posee.valeurs[retenue][cle]['valeur'], temoin.valeurs[retenue][cle]['valeur'])

    def test_lot61_un_brouillon_a_une_option_garde_son_option(self):
        """Lot 61 — un BROUILLON à une option né d'une pose, quand la conception du lead passe à deux options
        (souhait vidé) : il suit la conception (réalignement prévu) mais garde son option et son scénario ;
        il ne gagne jamais une seconde option tout seul (seul un devis NOUVEAU en porte deux). Mutant « le
        brouillon prend l'option par défaut de la préparation » : rouge."""
        self._brouillon_garde_son_option(pose=True)

    def test_lot61_sans_imposition_le_brouillon_a_une_option_la_garde_aussi(self):
        """Lot 61 — la même garantie sans pose ni matériel imposé (aucun marqueur d'imposition)."""
        self._brouillon_garde_son_option(pose=False)

    def _brouillon_garde_son_option(self, pose):
        from apps.calepinage.models import Calepinage
        from apps.ventes.conception import porte_calepinage as P
        from apps.ventes.conception.brouillons import suivre_la_conception
        from apps.ventes.domain import regles_calcul as RC
        from apps.ventes.services import build_devis_auto
        from apps.ventes.tests.test_conception_lead import _declencheur

        company, lead = self._cas('res_facture_dirhams')
        Lead.objects.filter(pk=lead.pk).update(batterie_souhaitee='avec')
        lead.refresh_from_db()
        user = self._utilisateur(company)
        calepinage = Calepinage.objects.create(company=company, lead_id=lead.pk, titre='Toit') if pose else None
        for patch in ((mock.patch.object(RC, 'REGLES_COURANTES', RC.REGLES_POSE_REELLE_2111),
                       mock.patch.object(P, 'pose_du_calepinage', return_value=self._pose(12)),
                       mock.patch.object(P, 'productible_de_la_pose', return_value=self._servi())) if pose else ()):
            patch.start()
            self.addCleanup(patch.stop)
        source = {'calepinage_id': calepinage.pk} if pose else {}
        premiere = self._relancer(lead, company, _declencheur('pose_enregistree' if pose else 'remplissage'), **source)
        self.assertEqual(set(premiere.conception.valeurs), {'avec'})
        with self.captureOnCommitCallbacks(execute=True):
            brouillon = build_devis_auto(lead=lead, user=user, company=company)

        def etat(devis):  # (son scénario, les variantes de ses lignes : une seconde option en ajouterait)
            devis.refresh_from_db()
            return (devis.etude_params or {}).get('scenario'), set(devis.lignes.values_list('variante', flat=True))
        avant = etat(brouillon)
        Lead.objects.filter(pk=lead.pk).update(batterie_souhaitee='')
        lead.refresh_from_db()
        version = self._relancer(lead, company, _declencheur('lead_entrees_modifiees'), forcer=True,
                                 **source).conception
        self.assertEqual(set(version.valeurs), {'sans', 'avec'})
        suivre_la_conception(version)
        self.assertEqual(etat(brouillon), avant)
        option = version.valeurs['avec']  # le réalignement prévu suit SON option, jamais la « sans »
        for produit, nombre in (('onduleur_produit', 'nombre_onduleurs'), ('module_produit', 'nb_panneaux')):
            with self.subTest(produit=produit):
                quantites = brouillon.lignes.filter(produit_id=option[produit]['valeur']).values_list('quantite')
                self.assertEqual(sum(q for (q,) in quantites), option[nombre]['valeur'])
        self.assertEqual(Devis.objects.get(pk=brouillon.pk).conception_source.get('version'), version.version)


class PoseAuSolDonneLeCompteTests(*_fabriques_de_la_pose(), TestCase):
    """ACAL2175 (suite) — VRAI moteur, VRAIE lecture du calepinage : la conception d'un lead résidentiel
    porte le nombre de panneaux réellement posés au sol, sans module choisi, au-delà de la borne de SAISIE
    (``NB_PANNEAUX_MAX``, 200) qui ne vaut que pour un nombre tapé."""

    def _champ(self, company, lead, poses, **surface):
        from apps.calepinage.models import Calepinage

        layout = {'version': 2, 'pin': {'lat': 33.5731, 'lng': -7.5898}, 'zones': [], 'poseSurfaces': [dict({
            'id': 'champ-1', 'kind': 'sol', 'label': 'Champ', 'moduleWc': 550, 'tiltDeg': 20,
            'rowAzimuthDeg': 90, 'engine': {'modules': poses}}, **surface)]}
        return Calepinage.objects.create(company=company, lead_id=lead.pk, titre='Champ', roof_layout=layout,
                                         layout_hash=('%d' % poses).rjust(64, 'a'))

    def _conception(self, company, lead, calepinage, **kw):
        from apps.ventes.conception.moteur import calculer_conception
        from apps.ventes.tests._conception_fixtures import _reglages_de_la_societe

        _reglages_de_la_societe(company)
        return calculer_conception(lead, company, calepinage_id=calepinage.pk, **kw)

    def test_la_conception_porte_le_nombre_de_panneaux_poses_au_sol(self):
        company, lead = self._cas('res_facture_dirhams')
        for poses in (408, 150, 10):
            with self.subTest(poses=poses):
                resultat = self._conception(company, lead, self._champ(company, lead, poses))
                self.assertEqual(resultat.etat, 'complet', resultat.refus)
                self.assertEqual({v['nb_panneaux']['valeur'] for v in resultat.valeurs.values()}, {poses})
                self.assertEqual({v['puissance_kwc']['valeur'] for v in resultat.valeurs.values()},
                                 {round(poses * 550 / 1000, 2)})
                self.assertEqual(resultat.entrees_utilisees['pose'], {'valeur': poses, 'source': 'calepinage'})

    def test_un_nombre_tape_reste_borne_a_deux_cents(self):
        """La borne juge toute SAISIE : tapée sans pose, ou autre que le compte posé, 201 et plus est refusé."""
        from apps.ventes.conception.moteur import calculer_conception
        from apps.ventes.domain.composition_imposee import preparer_imposition
        from apps.ventes.domain.taille import AutoDevisError

        company, lead = self._cas('res_facture_dirhams')
        panneau = self._panneau(company)
        tape = {'nb_panneaux': 201, 'panneau_produit_id': panneau.pk}
        for pose in (None, 408):
            with self.subTest(pose=pose), self.assertRaisesRegex(AutoDevisError, '200 panneaux au plus'):
                preparer_imposition(company=company, lead=lead, imposes=tape, nb_de_la_pose=pose)
        resultat = calculer_conception(lead, company, imposes=tape)
        self.assertEqual((resultat.etat, resultat.refus['champ']), ('refus', 'nb_panneaux'))

    def test_un_compte_que_personne_n_a_tape_va_jusqu_a_deux_mille(self):
        """P100-03 : pose de toit INCOMPLÈTE de 250 panneaux, matériel désigné. Le compte vient de la facture
        (au-delà de 200), aucun humain ne l'a tapé : le matériel désigné est gardé et la taille est SIGNALÉE."""
        from apps.stock.models import Produit

        company, lead = self._cas('res_facture_dirhams')
        Lead.objects.filter(pk=lead.pk).update(facture_hiver=60000)
        hybride = Produit.objects.get(company=company, nom__contains='hybride')
        designations = {'panneau': {'panneau_produit_id': self._panneau(company).pk},
                        'onduleur': {'onduleur_produit_id': hybride.pk}}
        for marche in (None, 'residentiel'):
            Lead.objects.filter(pk=lead.pk).update(type_installation=marche)
            lead.refresh_from_db()
            for nom, imposes in designations.items():
                with self.subTest(marche=marche, designe=nom):
                    resultat = self._calculer(company, lead, pose=self._pose(250, complete=False),
                                              imposes=imposes, souple=True)[0]
                    self.assertEqual(resultat.etat, 'complet', resultat.refus)
                    self.assertGreater(max(v['nb_panneaux']['valeur'] for v in resultat.valeurs.values()), 200)
                    dits = {s['code']: s['message'] for s in resultat.suppositions}
                    self.assertNotIn('designation_ecartee', dits)
                    self.assertIn('recommandez une visite technique', dits['panneaux_nombreux'])

    def test_l_apercu_du_devis_porte_le_compte_dessine_meme_incomplet(self):
        """P100-03 : l'écran du devis renvoie le compte de SA pose (250, incomplète) : ce n'est pas une saisie ;
        un autre nombre, lui, en reste une."""
        company, lead = self._cas('res_facture_dirhams')
        for tape, attendu in ((250, 'complet'), (251, 'refus')):
            with self.subTest(tape=tape):
                resultat = self._calculer(company, lead, pose=self._pose(250, complete=False), imposes={
                    'nb_panneaux': tape, 'panneau_produit_id': self._panneau(company).pk})[0]
                self.assertEqual(resultat.etat, attendu, resultat.refus)

    def test_le_plafond_dur_de_deux_mille_juge_une_pose(self):
        """P100-03 : 2 000 panneaux posés passent, 2 001 sont refusés en nommant le plafond (fondateur 23/10)."""
        from apps.ventes.domain.composition_imposee import preparer_imposition
        from apps.ventes.domain.taille import AutoDevisError

        company, lead = self._cas('res_facture_dirhams')
        imposes = {'nb_panneaux': 2000, 'panneau_produit_id': self._panneau(company).pk}
        rendu = preparer_imposition(company=company, lead=lead, imposes=imposes, nb_de_la_pose=2000)
        self.assertEqual(rendu[0].nb_panneaux, 2000)
        with self.assertRaisesRegex(AutoDevisError, '2001 panneaux.*2000 panneaux au plus'):
            preparer_imposition(company=company, lead=lead, imposes=dict(imposes, nb_panneaux=2001),
                                nb_de_la_pose=2001)

    def _panneau(self, company, watt=550):
        from decimal import Decimal

        from apps.stock.models import Produit

        trouve = Produit.objects.filter(company=company, nom__contains='%dW' % watt).first()
        return trouve or Produit.objects.create(
            company=company, nom='Panneau Jinko %dW' % watt, sku='PAN-%d-%d' % (watt, company.pk),
            prix_vente=Decimal('1400'), prix_achat=Decimal('1'), quantite_stock=100)

    def test_le_panneau_non_choisi_suit_la_regle_en_place(self):
        """Sans module dans la pose (toit ajusté à la main ou champ au sol) : le panneau du résolveur d'abord
        (710 Wc ici), AVEC ou SANS facture, comme avant ; celui du moteur seulement où il ne trouve rien."""
        company, lead = self._cas('res_facture_dirhams')
        toit = self._pose(12, a_la_main=True, complete=False)

        def modules(**kw):
            resultat = self._calculer(company, lead, **kw)[0]
            self.assertEqual(resultat.etat, 'complet', resultat.refus)
            self.assertEqual({v['nb_panneaux']['valeur'] for v in resultat.valeurs.values()}, {12})
            return {v['module_produit']['valeur'] for v in resultat.valeurs.values()}

        self.assertEqual(modules(pose=toit), {self._panneau(company).pk})
        self._panneau(company, 710)
        self.assertEqual(modules(pose=toit), {self._panneau(company, 710).pk})
        Lead.objects.filter(pk=lead.pk).update(facture_hiver=None, facture_ete=None, conso_mensuelle_kwh=None)
        lead.refresh_from_db()
        self.assertEqual(modules(pose=toit), {self._panneau(company, 710).pk})

    def test_aucun_panneau_possible_le_refus_dit_ou_le_choisir(self):
        company, lead = self._cas('res_facture_dirhams')
        calepinage = self._champ(company, lead, 408)
        Lead.objects.filter(pk=lead.pk).update(facture_hiver=None, facture_ete=None, conso_mensuelle_kwh=None)
        lead.refresh_from_db()
        refus = self._conception(company, lead, calepinage).refus
        self.assertEqual(refus['champ'], 'panneau_produit_id')
        self.assertIn('408 panneaux posés', refus['message'])
        self.assertIn('choisissez le panneau du champ au sol (ou du toit) dans le calepinage', refus['message'])
        self.assertNotIn('710', refus['message'])

    def test_onduleur_designe_sur_une_pose_sans_module(self):
        from apps.stock.models import Produit
        company, lead = self._cas('res_facture_dirhams')
        hybride = Produit.objects.get(company=company, nom__contains='hybride')
        resultat = self._conception(company, lead, self._champ(company, lead, 8), souple=True,
                                    imposes={'onduleur_produit_id': hybride.pk})
        self.assertEqual(resultat.etat, 'complet', resultat.refus)
        self.assertEqual(resultat.valeurs['avec']['onduleur_produit']['valeur'], hybride.pk)
        self.assertEqual(resultat.designations_ecartees + [s for s in resultat.suppositions if s.get(
            'code') == 'designation_ecartee'], [])
        self.assertEqual({v['module_produit']['valeur'] for v in resultat.valeurs.values()},
                         {self._panneau(company).pk})

    def test_le_brouillon_intact_suit_le_champ_pose_les_autres_devis_figes(self):
        """408 panneaux posés au sol : le brouillon intact les porte ; le brouillon retouché, le devis envoyé
        et le devis accepté ne bougent pas d'un octet."""
        from django.utils import timezone

        from apps.ventes import tasks
        from apps.ventes.conception.brouillons import _comptes, suivre_la_conception
        from apps.ventes.services import build_devis_auto
        from apps.ventes.tests._conception_fixtures import _reglages_de_la_societe
        from apps.ventes.tests.test_conception_lead import _declencheur, _photo_devis

        company, lead = self._cas('res_facture_dirhams')
        _reglages_de_la_societe(company)
        user = self._utilisateur(company)
        with mock.patch.object(tasks.task_suivre_la_conception, 'apply_async'):
            intact, envoye, accepte, retouche = (
                build_devis_auto(lead=lead, user=user, company=company) for _ in range(4))
            Devis.objects.filter(pk=envoye.pk).update(statut='envoye', date_envoi=timezone.now())
            Devis.objects.filter(pk=accepte.pk).update(statut='accepte', date_envoi=timezone.now())
            ligne = retouche.lignes.filter(designation__icontains='panneau').order_by('ordre', 'pk').first()
            type(ligne).objects.filter(pk=ligne.pk).update(quantite=ligne.quantite + 2, quantite_manuelle=True)
            figes = {d.pk: _photo_devis(d.pk) for d in (envoye, accepte, retouche)}
            version = self._relancer(lead, company, _declencheur('pose_enregistree'), forcer=True,
                                     calepinage_id=self._champ(company, lead, 408).pk).conception
            self.assertEqual(version.etat, 'complet', version.refus)
            self.assertEqual(suivre_la_conception(version), [intact.pk])
        self.assertEqual(set(_comptes(Devis.objects.get(pk=intact.pk)).values()), {408})
        for pk, photo in figes.items():
            self.assertEqual(_photo_devis(pk), photo)


def _fabriques_des_brouillons():
    from apps.ventes.tests import test_conception_lead as c
    return (c._emprunt(c.BrouillonsSuiventLaConceptionTests, 'setUp', '_trois_devis', '_nouvelle_version'),
            c._emprunt(c.MoteurUniqueTests, '_calculer'), *_bases_de_la_fiche())


class UnSeulChiffreParValeurTests(*_fabriques_des_brouillons(), TestCase):
    """Une même taille donne une même batterie, quel que soit le chemin de calcul ; un même écart entre un
    devis et la conception est listé et écrit depuis la même source."""

    def test_lot69_batterie_la_meme_a_taille_libre_ou_imposee(self):
        """Lot 69 — 20 fiches : le calcul libre donne N panneaux ; N imposé (la pose enregistrée au
        calepinage) garde la MÊME batterie et la même économie au dirham. Mutant « batterie de kWc/5
        sur une taille imposée » : rouge."""
        from apps.crm.models import Lead
        from apps.stock.models import Produit

        company, modele = self._residentiel(facture_hiver=Decimal('900'))
        panneau = Produit.objects.get(company=company, nom='Panneau Jinko 550W').pk
        capacites = set()
        for i in range(20):
            lead = Lead.objects.create(company=company, nom='F%d' % i, prenom='L', ville=modele.ville,
                                       facture_hiver=Decimal(500 + 130 * i),
                                       batterie_souhaitee='avec' if i % 2 else '')
            libre = self._calculer(company, lead)
            nombre = libre.valeurs['avec']['nb_panneaux']['valeur']
            impose = self._calculer(company, lead, imposes={'nb_panneaux': nombre, 'panneau_produit_id': panneau})
            lus = [(r.valeurs['avec']['nb_panneaux']['valeur'], r.blocs['etude_horaire']['batterie_kwh_utile'],
                    round(r.valeurs['avec']['economies_annuelles']['valeur'])) for r in (libre, impose)]
            with self.subTest(facture=lead.facture_hiver):
                self.assertEqual(lus[1], lus[0])
            capacites.add(lus[0][1])
        self.assertEqual(capacites, {5.0, 10.0})  # la gamme de fiches traverse les deux capacités

    def test_lot69_une_batterie_qui_change_est_dite_avec_sa_taille(self):
        """Lot 69 — la batterie d'une conception change parce que la taille imposée change : la phrase du
        recalcul dit l'ancienne et la nouvelle, le motif d'abord ; même batterie, rien n'est ajouté."""
        from apps.stock.models import Produit
        from apps.ventes.tests.test_conception_lead import _declencheur

        company, lead = self._residentiel(facture_hiver=Decimal('1800'))
        panneau = Produit.objects.get(company=company, nom='Panneau Jinko 550W').pk

        def ranger(nombre):
            return self._relancer(lead, company, _declencheur('pose_enregistree'),
                                  imposes={'nb_panneaux': nombre, 'panneau_produit_id': panneau}).conception

        versions = [ranger(n) for n in (6, 7, 16)]
        utiles = [v.blocs['etude_horaire']['batterie_kwh_utile'] for v in versions]
        self.assertEqual(utiles, [5.0, 5.0, 10.0])
        self.assertNotIn('Batterie', versions[1].declencheur['raison'])
        self.assertTrue(versions[2].declencheur['raison'].endswith(
            ' ; Batterie 5 kWh utiles pour 7 panneaux → 10 kWh utiles pour 16 panneaux'),
            versions[2].declencheur['raison'])
        self.assertIn(' : pose enregistrée sur le calepinage', versions[2].declencheur['raison'])

    def test_lot69_brouillon_du_generateur_son_ecart_est_liste_et_mis_a_jour_propose(self):
        """AGEN12 (lot 69) — un brouillon né du générateur (aucune conception ne l'a fait naître), porté à la
        main à une autre taille : ``ecart_devis`` liste chaque option qui diffère, avec les nombres que cite
        la phrase du retour sur investissement ; « Mettre à jour » est proposé, puis ne l'est plus. Intact :
        l'écart est listé, sans bandeau."""
        from apps.ventes.selectors import conception_courante
        from apps.ventes.tests.test_conception_lead import URL_CONCEPTION, URL_MISE_A_JOUR

        company, lead, user, intact, retouche, envoye = self._trois_devis()
        Devis.objects.filter(pk=envoye.pk).delete()
        Devis.objects.filter(pk__in=(intact.pk, retouche.pk)).update(conception_source=None)
        for devis in (intact, retouche):  # une ligne de panneaux par option
            devis.lignes.filter(designation__icontains='panneau').update(quantite=12)
        self._nouvelle_version(company, lead)
        lue = self._api(user).get(URL_CONCEPTION % lead.pk).json()
        cibles = {option: valeurs['nb_panneaux']['valeur'] for option, valeurs in lue['valeurs'].items()}
        self.assertNotIn(12, cibles.values())
        self.assertEqual(
            {(e['devis_ref'], e['option'], e['devis'], e['conception'], e['mise_a_jour_proposee'])
             for e in lue['ecart_devis'] if e['valeur'] == 'nb_panneaux'},
            {(d.reference, option, 12, cible, d.pk == retouche.pk)
             for d in (intact, retouche) for option, cible in cibles.items()})
        self.assertEqual([b['devis'] for b in lue['brouillons_a_mettre_a_jour']], [retouche.pk])
        texte = json.dumps(lue, ensure_ascii=False)
        for cible in cibles.values():
            self.assertIn('porte 12 panneaux, la conception %d' % cible, texte)

        self.assertEqual(self._api(user).post(URL_MISE_A_JOUR % retouche.pk).status_code, 200)
        apres = conception_courante(company, lead.pk)
        self.assertEqual(apres['brouillons_a_mettre_a_jour'], [])
        self.assertFalse(any(e['mise_a_jour_proposee'] for e in apres['ecart_devis']))


def _fabriques_de_la_livrabilite():
    from apps.ventes.tests import test_conception_lead as c
    return (*_fabriques_de_la_pose(), c._emprunt(c.ServirConceptionTests, '_api'),
            c._emprunt(PoseAuSolDonneLeCompteTests, '_panneau'))


class FicheEtDevisMemeVerdictTests(*_fabriques_de_la_livrabilite(), TestCase):
    """MAJEUR1 — la fiche du lead (``GET conception/<lead>/``) et l'écran de devis (``POST conception/apercu/``)
    disent la même option livrable et les mêmes économies."""

    @staticmethod
    def _retenue(corps):
        """L'option que l'écran dit « retenue » (``CarteConception.jsx``)."""
        return (corps['livrabilite'] or {}).get('option', corps['option_retenue'])

    @staticmethod
    def _ligne_du_devis(corps, option='avec'):
        """La ligne du tableau des tailles à la taille de l'option du devis (avec batterie par défaut)."""
        return next(li for li in corps['blocs']['dimensionnement']['tableau']
                    if option in (li.get('taille_du_devis') or []))

    def test_cinquante_leads_option_retenue_livrable_au_devis_memes_economies(self):
        """50 leads tirés (graine fixe), deux sur trois avec une pose. Mutant « la fiche lit ``option_retenue`` » :
        rouge sur chaque pose trop petite pour remplir la batterie."""
        import random

        from apps.calepinage.models import Calepinage
        from apps.crm.models import Lead
        from apps.ventes.conception import porte_calepinage as P
        from apps.ventes.domain import regles_calcul as RC
        from apps.ventes.tests import test_conception_lead as c

        company, modele = self._cas('res_facture_dirhams')
        c._reglages_de_la_societe(company)
        api, tirage, pose = self._api(self._utilisateur(company)), random.Random(20261224), {}
        for patch in (mock.patch.object(RC, 'REGLES_COURANTES', RC.REGLES_POSE_REELLE_2111),
                      mock.patch.object(P, 'pose_du_calepinage', side_effect=lambda *a, **k: pose['du_lead']),
                      mock.patch.object(P, 'productible_de_la_pose', return_value=self._servi())):
            patch.start()
            self.addCleanup(patch.stop)
        verdicts, meme_batterie = [], 0
        for rang in range(50):
            facture, panneaux = tirage.randrange(400, 3001, 50), tirage.randint(2, 16)
            lead = Lead.objects.create(company=company, nom=f'Lead {rang}', ville=modele.ville,
                                       facture_hiver=facture)
            calepinage = (Calepinage.objects.create(company=company, lead_id=lead.pk, titre='Toit')
                          if rang % 3 else None)
            pose['du_lead'] = self._pose(panneaux) if calepinage else None
            self._relancer(lead, company, c._declencheur('pose_enregistree' if calepinage else 'remplissage'),
                           **({'calepinage_id': calepinage.pk} if calepinage else {}))
            fiche = api.get(c.URL_CONCEPTION % lead.pk).json()
            corps = {'lead': lead.pk, 'calepinage': None, 'entrees': {'facture_hiver': str(facture)}}
            # Le devis NEUF ouvert depuis le lead : l'écran ne nomme aucun calepinage, le serveur lit celui du lead.
            devis = api.post(c.URL_APERCU, corps, format='json').json()
            rouvert = (api.post(c.URL_APERCU, dict(corps, calepinage=calepinage.pk), format='json').json()
                       if calepinage else devis)
            with self.subTest(rang=rang, facture=facture, pose=panneaux if calepinage else None):
                # le brouillon rouvert nomme le sien : la même réponse, au chiffre près
                self.assertEqual(rouvert['valeurs'], devis['valeurs'])
                self.assertEqual(rouvert['livrabilite'], devis['livrabilite'])
                self.assertEqual((fiche['etat'], devis['etat']), ('complet', 'complet'), fiche['refus'])
                livrable = self._ligne_du_devis(devis)['batterie_disponible']
                verdicts.append(livrable)
                self.assertEqual(self._retenue(fiche), 'avec' if livrable else 'sans')
                self.assertEqual(self._retenue(devis), self._retenue(fiche))
                if livrable:  # la batterie de la ligne est celle du devis : son palier dit les mêmes économies
                    ligne = self._ligne_du_devis(devis)
                    for palier in ligne['balayage_stockage']:
                        if palier['capacite_kwh'] == ligne['batterie_kwh']:
                            meme_batterie += 1
                            self.assertEqual(round(palier['economie_mad']), round(ligne['economie_avec_mad']))
                if not livrable:  # la même raison, des mêmes valeurs
                    self.assertFalse(fiche['livrabilite']['avec']['livrable'])
                    self.assertEqual(fiche['livrabilite'], devis['livrabilite'])
                for option in ('sans', 'avec'):
                    self.assertEqual(*(round(corps['valeurs'][option]['economies_annuelles']['valeur'])
                                       for corps in (fiche, devis)))
                    # MAJEUR1c — le tableau des tailles, à la taille du devis, dit les mêmes économies (jamais
                    # celles d'une autre batterie du balayage).
                    if option == 'sans' or livrable:
                        self.assertEqual(round(self._ligne_du_devis(devis, option)['economie_%s_mad' % option]),
                                         round(devis['valeurs'][option]['economies_annuelles']['valeur']))
        self.assertGreater(verdicts.count(False), 5)  # le tirage couvre les deux verdicts
        self.assertGreater(verdicts.count(True), 5)
        self.assertGreater(meme_batterie, 5)

    def _neuf(self, posees):
        """Un lead et son calepinage au niveau 15 ; ``posees`` : la pose servie par numéro de calepinage."""
        from apps.calepinage.models import Calepinage
        from apps.ventes.conception import porte_calepinage as P
        from apps.ventes.domain import regles_calcul as RC
        from apps.ventes.tests import test_conception_lead as c

        company, lead = self._cas('res_facture_dirhams')
        c._reglages_de_la_societe(company)
        calepinage = Calepinage.objects.create(company=company, lead_id=lead.pk, titre='Toit')
        for patch in (mock.patch.object(RC, 'REGLES_COURANTES', RC.REGLES_POSE_REELLE_2111),
                      mock.patch.object(P, 'pose_du_calepinage', side_effect=lambda _c, pk, *a, **k: posees.get(pk)),
                      mock.patch.object(P, 'productible_de_la_pose', return_value=self._servi())):
            patch.start()
            self.addCleanup(patch.stop)
        api = self._api(self._utilisateur(company))

        def demander(**corps):
            reponse = api.post(c.URL_APERCU, {'lead': lead.pk, 'calepinage': None, **corps}, format='json')
            self.assertEqual(reponse.status_code, 200, reponse.content[:300])
            return reponse.json()
        return company, lead, calepinage, demander

    def test_devis_neuf_le_materiel_du_vendeur_l_emporte_sur_la_pose(self):
        """MAJEUR1 — le devis neuf lit la pose du lead tant que le vendeur garde son compte et son module ; un autre
        compte ou un autre module : le calcul suit SA saisie et ne se dit plus « sur la pose »."""
        posees = {}
        company, _lead, calepinage, demander = self._neuf(posees)
        module, autre = self._panneau(company), self._panneau(company, 710)
        posees[calepinage.pk] = dict(self._pose(6), module_produit=module.pk)
        nombre = lambda corps: next(iter(corps['valeurs'].values()))['nb_panneaux']['valeur']  # noqa: E731
        produit = lambda corps: next(iter(corps['valeurs'].values()))['module_produit']['valeur']  # noqa: E731
        libre = demander()
        self.assertEqual((nombre(libre), produit(libre), libre['sur_la_pose']), (6, module.pk, True))
        meme = demander(imposes={'nb_panneaux': 6, 'panneau_produit_id': module.pk})
        self.assertEqual((nombre(meme), meme['sur_la_pose']), (6, True))
        self.assertEqual(meme['valeurs'], libre['valeurs'])
        for nomme in (None, calepinage.pk):  # le brouillon rouvert suit la même règle
            compte = demander(calepinage=nomme, imposes={'nb_panneaux': 9})
            self.assertEqual((nombre(compte), compte['sur_la_pose']), (9, False))
            tapee = demander(calepinage=nomme, imposes={'nb_panneaux': 6, 'panneau_produit_id': autre.pk})
            self.assertEqual((nombre(tapee), produit(tapee), tapee['sur_la_pose']), (6, autre.pk, False))

    def test_l93f15_sans_facture_la_pose_simulee_donne_la_production_jamais_les_economies(self):
        """L93F-15 — lead sans facture, pose simulée : l'aperçu sert la production de la pose, sans économie."""
        from apps.crm.models import Lead

        posees = {}
        company, lead, calepinage, demander = self._neuf(posees)
        posees[calepinage.pk] = dict(self._pose(6), module_produit=self._panneau(company).pk)

        def lues(corps):
            valeurs = next(iter(corps['valeurs'].values()))
            return [valeurs[cle] for cle in ('production_annuelle', 'production_mensuelle', 'economies_annuelles')]
        avec_facture = lues(demander())
        Lead.objects.filter(pk=lead.pk).update(facture_hiver=None, facture_ete=None, conso_mensuelle_kwh=None)
        sans = demander()
        self.assertEqual((sans['etat'], sans['sur_la_pose']), ('complet', True), sans['refus'])
        annuelle, mensuelle, economies = lues(sans)
        self.assertEqual((annuelle['source'], economies['valeur']), ('pose', None))
        self.assertEqual(round(annuelle['valeur']), round(avec_facture[0]['valeur']))
        self.assertEqual(len(mensuelle['valeur']), 12)
        self.assertAlmostEqual(sum(mensuelle['valeur']), annuelle['valeur'], delta=6)

    def test_devis_neuf_jamais_la_pose_d_un_autre_lead_ni_une_impasse(self):
        """Le calepinage d'un autre lead, archivé, ou d'une autre société n'entre jamais ; une pose pas encore
        simulée : le devis neuf se calcule sans elle et le dit, l'écran n'est pas bloqué."""
        from apps.calepinage.models import Calepinage
        from apps.crm.models import Lead
        from apps.ventes.conception import porte_calepinage as P

        posees = {}
        company, lead, calepinage, demander = self._neuf(posees)
        voisin = Lead.objects.create(company=company, nom='Voisin', ville=lead.ville, facture_hiver=1500)
        Calepinage.objects.filter(pk=calepinage.pk).update(lead_id=voisin.pk)
        posees[calepinage.pk] = self._pose(6)
        self.assertFalse(demander()['sur_la_pose'])
        self.assertTrue(demander(lead=voisin.pk)['sur_la_pose'])
        from authentication.models import Company
        ailleurs = Company.objects.create(nom='Autre société', slug='autre-societe-m1')
        Calepinage.objects.filter(pk=calepinage.pk).update(company=ailleurs, lead_id=lead.pk)
        self.assertFalse(demander()['sur_la_pose'])
        Calepinage.objects.filter(pk=calepinage.pk).update(company=company)
        self.assertTrue(demander()['sur_la_pose'])
        with mock.patch.object(P, 'productible_de_la_pose', side_effect=P.SimulationEnCours(
                P.MESSAGE_SIMULATION_EN_COURS, field='calepinage')):
            attente = demander()
        self.assertEqual((attente['etat'], attente['sur_la_pose']), ('complet', False))
        self.assertIn('pose_pas_encore_simulee', [s['code'] for s in attente['suppositions']])


class _Annuler(Exception):
    """Un geste joué puis défait."""


class RecommandationSuivieOuChoisieTests(*_fabriques_de_la_pose(), TestCase):
    """MAJEUR1e (D-ACAL-366) — par l'API réelle, sur un devis généré à deux options (12 panneaux) dont la batterie est
    livrable à 1 720 MAD d'hiver et ne l'est plus à 2 450 : une recommandation SUIVIE se distingue, en base, d'un
    choix du vendeur. Sans choix elle suit le moteur dans les deux sens ; un choix explicite reste, et le verdict du
    moteur est servi à côté."""

    KWH = [105., 115., 145., 155., 170., 170., 178., 170., 150., 130., 105., 95.]
    LIVRABLE, NON_LIVRABLE = 1720, 2450
    OMBRE = 0.6
    AUTO, SANS, AVEC = None, 'Sans batterie', 'Avec batterie'

    def setUp(self):
        super().setUp()
        from apps.ventes import tasks
        from apps.ventes.conception import porte_calepinage as P
        from apps.ventes.tests import test_conception_lead as c

        self.company, self.modele = self._cas('res_facture_dirhams')
        c._reglages_de_la_societe(self.company)
        self.user = self._utilisateur(self.company)
        self.api = APIClient()
        self.api.force_authenticate(self.user)
        servi = {'perime': False, 'motif': '', 'source': 'calepinage_enregistre', 'kwc_simule': None,
                 'kwh_kwc_annuel': sum(self.KWH), 'kwh_kwc_mensuel': list(self.KWH), 'complete': True,
                 'pertes_et_ombrage_inclus': True}
        lecture = 'apps.calepinage.selectors_devis.productible_pose_'
        for patch in (mock.patch.object(P, 'pose_du_calepinage', side_effect=lambda *a, **k: dict(self._pose(12))),
                      mock.patch(lecture + 'du_calepinage', return_value=servi),
                      mock.patch(lecture + 'servi', return_value=servi),
                      mock.patch.object(tasks.task_suivre_la_conception, 'apply_async')):
            patch.start()
            self.addCleanup(patch.stop)

    def _devis_genere(self, facture, *, designe=None, **lead):
        """Le lead, son calepinage de 12 panneaux (et son matériel ``designe``), puis « Générer le devis »."""
        from apps.calepinage.models import Calepinage
        from apps.calepinage.services.devis import generer_devis
        from apps.ventes.domain.geometrie import layout_hash
        from apps.ventes.tests.test_conception_lead import _declencheur

        layout = {'panelWatt': 550, 'result': {'panels': 12, 'kwc': 6.6}}
        self.lead = Lead.objects.create(company=self.company, nom='Recommandation', ville=self.modele.ville,
                                        facture_hiver=facture, **lead)
        self.calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead.pk, titre='Toit',
                                                    roof_layout=layout, layout_hash=layout_hash(layout),
                                                    resultat=designe)
        self._relancer(self.lead, self.company, _declencheur('pose_enregistree'), calepinage_id=self.calepinage.pk)
        with self.captureOnCommitCallbacks(execute=False):
            self.devis = generer_devis(self.calepinage, user=self.user, confirmer_taille=True)[0]
        self.url = '/api/django/ventes/devis/%d/' % self.devis.pk

    def _enregistrer(self, option, **etude):
        """L'enregistrement de l'écran : les lignes et ses choix, puis les mêmes choix par ``etude-params``
        (``usePersistanceDevis``) ; ``None`` = le menu est resté sur « Auto »."""
        choix = {'scenario': 'Les deux (Sans + Avec)', 'recommended_option': option, 'nombre_proprietes': None}
        lignes = self.api.get(self.url).json()['lignes']
        for reponse in (self.api.post(self.url + 'replace-lines/', {'lignes': lignes, 'etude_params': choix},
                                      format='json'),
                        self.api.patch(self.url + 'etude-params/', dict(choix, **etude), format='json')):
            self.assertEqual(reponse.status_code, 200, reponse.content[:400])

    def _facture(self, montant):
        """La facture du lead corrigée, la version suivante de sa conception, puis le suivi de ses brouillons."""
        from decimal import Decimal

        from apps.ventes.conception.brouillons import suivre_la_conception
        from apps.ventes.tests.test_conception_lead import _declencheur

        avant = Lead.objects.get(pk=self.lead.pk).facture_hiver
        Lead.objects.filter(pk=self.lead.pk).update(facture_hiver=montant)
        self.lead.refresh_from_db()
        suivre_la_conception(self._relancer(self.lead, self.company, _declencheur(
            'lead_entrees_modifiees', facture_hiver=(avant, Decimal(montant))),
            calepinage_id=self.calepinage.pk).conception)

    def _recommande(self, pk=None):
        """(l'option rangée, celle du document du client) ; le marqueur du serveur n'accompagne jamais qu'une option."""
        from apps.ventes.coherence.contexte import rendu_sans_reseau
        from apps.ventes.quote_engine.builder import build_quote_data

        relu = Devis.objects.get(pk=pk or self.devis.pk)
        if not (relu.etude_params or {}).get('recommended_option'):
            self.assertNotIn('recommended_option_auto', relu.etude_params or {})
        with rendu_sans_reseau():
            return (relu.etude_params or {}).get('recommended_option'), build_quote_data(relu, {})['recommended']

    def _verdict(self):
        reponse = self.api.get('/api/django/ventes/conception/%d/' % self.lead.pk)
        self.assertEqual(reponse.status_code, 200, reponse.content[:400])
        return reponse.json()['livrabilite']

    def test_majeur1e_enregistre_sans_choix_la_recommandation_suit_la_facture(self):
        """La sonde du juge : enregistré sans toucher au menu, puis la facture corrigée ⇒ la batterie devenue non
        livrable n'est plus recommandée ; elle redevient livrable ⇒ le conseil par défaut revient."""
        self._devis_genere(self.LIVRABLE)
        self._enregistrer(self.AUTO)
        self.assertEqual(self._recommande(), (None, self.AVEC))
        self._facture(self.NON_LIVRABLE)
        self.assertIs(self._verdict()['avec']['livrable'], False)
        self.assertEqual(self._recommande(), (self.SANS, self.SANS))
        self._facture(self.LIVRABLE)
        self.assertEqual(self._recommande(), (None, self.AVEC))

    def test_majeur1e_enregistrer_sans_choix_garde_la_recommandation_du_serveur(self):
        """Batterie non livrable dès la création : un enregistrement sans choix n'efface pas « Sans batterie » et ne
        la fige pas non plus."""
        self._devis_genere(self.NON_LIVRABLE)
        self.assertEqual(self._recommande(), (self.SANS, self.SANS))
        self._enregistrer(self.AUTO)
        self.assertEqual(self._recommande(), (self.SANS, self.SANS))
        self._facture(self.LIVRABLE)
        self.assertEqual(self._recommande(), (None, self.AVEC))

    def test_majeur1e_un_choix_explicite_reste_et_le_verdict_est_servi(self):
        """Le vendeur a choisi, dans un sens ou dans l'autre : aucune facture ne défait son choix, y compris quand il
        est le même que le conseil du moment ; revenir à « Auto » le rend au moteur."""
        for option, facture, corrigee in ((self.AVEC, self.LIVRABLE, self.NON_LIVRABLE),
                                          (self.AVEC, self.NON_LIVRABLE, self.LIVRABLE),
                                          (self.SANS, self.NON_LIVRABLE, self.LIVRABLE),
                                          (self.SANS, self.LIVRABLE, self.NON_LIVRABLE)):
            with self.subTest(option=option, facture=facture):
                self._devis_genere(facture)
                self._enregistrer(option)
                self.assertEqual(self._recommande(), (option, option))
                self._facture(corrigee)
                self.assertEqual(self._recommande(), (option, option))
                self.assertIs(self._verdict()['avec']['livrable'], corrigee == self.LIVRABLE)
        self._enregistrer(self.AUTO)  # dernier cas : batterie non livrable, conseil du moteur
        self._facture(self.LIVRABLE)
        self.assertEqual(self._recommande(), (None, self.AVEC))

    def test_majeur1e_un_devis_parti_garde_sa_recommandation(self):
        """Envoyé, accepté, refusé ou expiré : la facture corrigée ne change ni l'option rangée ni le document."""
        from apps.ventes.tests.test_conception_lead import _photo_devis

        for facture, corrigee in ((self.LIVRABLE, self.NON_LIVRABLE), (self.NON_LIVRABLE, self.LIVRABLE)):
            self._devis_genere(facture)
            self._enregistrer(self.AUTO)
            for statut in ('envoye', 'accepte', 'refuse', 'expire'):
                with self.subTest(facture=facture, statut=statut):
                    Devis.objects.filter(pk=self.devis.pk).update(statut=statut)
                    photo, document = _photo_devis(self.devis.pk), self._recommande()
                    self._facture(corrigee)
                    self._facture(facture)
                    self._facture(corrigee)
                    self.assertEqual((_photo_devis(self.devis.pk), self._recommande()), (photo, document))

    def test_majeur1f_auto_garde_la_batterie_choisie_dans_la_pose_ou_sur_la_fiche(self):
        """MAJEUR1f — le document d'un devis laissé sur « Auto » dit l'option que l'aperçu sert à l'écran
        (``livrabilite.livrabilite``) : la batterie choisie dans la pose, sinon sur la fiche, reste recommandée."""
        self._devis_genere(self.NON_LIVRABLE)
        neutre = type(self.lead).objects.filter(pk=self.lead.pk).values_list('batterie_souhaitee', flat=True).get()
        for layout, souhait, attendu in (
                ({'scenario': 'batterie'}, neutre, (None, self.AVEC)),
                ({'scenario': 'les_deux'}, 'avec', (self.SANS, self.SANS)),
                ({}, 'avec', (None, self.AVEC)), ({}, 'les_deux', (self.SANS, self.SANS))):
            with self.subTest(layout=layout, souhait=souhait):
                type(self.calepinage).objects.filter(pk=self.calepinage.pk).update(roof_layout=layout)
                type(self.lead).objects.filter(pk=self.lead.pk).update(batterie_souhaitee=souhait)
                self._enregistrer(self.AUTO)
                self.assertEqual(self._recommande(), attendu)
                # MAJEUR1g — l'aperçu de l'écran et la fiche disent « avec » dans les mêmes cas, et le même verdict.
                apercu = self.api.post('/api/django/ventes/conception/apercu/', {
                    'lead': self.lead.pk, 'calepinage': self.calepinage.pk, 'entrees': {}, 'imposes': {}},
                    format='json').json()['livrabilite']
                for servi in (apercu, self._verdict()):
                    self.assertEqual((servi['option'] == 'avec', servi['avec']['livrable']), (not attendu[0], False))

    def _lead_devenu_non_livrable(self):
        """La facture corrigée sur la fiche, sans le suivi de la conception : seul le geste testé relit le moteur."""
        type(self.lead).objects.filter(pk=self.lead.pk).update(facture_hiver=self.NON_LIVRABLE)

    def test_majeur1g_les_lignes_enregistrees_relisent_la_recommandation(self):
        """``pipeline`` : ``replace-lines`` seul, sans ``etude-params`` derrière."""
        self._devis_genere(self.LIVRABLE)
        self.assertEqual(self._recommande(), (None, self.AVEC))
        self._lead_devenu_non_livrable()
        lignes = self.api.get(self.url).json()['lignes']
        reponse = self.api.post(self.url + 'replace-lines/', {'lignes': lignes}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content[:400])
        self.assertEqual(self._recommande(), (self.SANS, self.SANS))

    def test_majeur1g_le_retour_a_auto_relit_la_recommandation(self):
        """``etude-params`` seul : « Avec batterie » choisie, puis « Auto »."""
        self._devis_genere(self.NON_LIVRABLE)
        for option, attendu in ((self.AVEC, self.AVEC), (self.AUTO, self.SANS)):
            reponse = self.api.patch(self.url + 'etude-params/', {'recommended_option': option}, format='json')
            self.assertEqual(reponse.status_code, 200, reponse.content[:400])
            self.assertEqual(self._recommande(), (attendu, attendu))

    def test_majeur1g_la_resynchronisation_relit_la_recommandation(self):
        """``resynchroniser_conception`` : la pose passe à 13 panneaux, la facture a changé entre-temps."""
        from apps.ventes.domain.resynchronisation import resynchroniser_conception

        self._devis_genere(self.LIVRABLE)
        self._lead_devenu_non_livrable()
        devis = Devis.objects.get(pk=self.devis.pk)
        resultat = resynchroniser_conception(
            devis, {'panelWatt': 550, 'result': {'panels': 13, 'kwc': 7.15}}, self.user, emettre=False)
        self.assertFalse(resultat.get('inchange'))
        self.assertEqual(self._recommande(), (self.SANS, self.SANS))

    def test_majeur1g_le_devis_automatique_nait_avec_sa_recommandation(self):
        """``build_devis_auto`` sans calepinage, 6,6 kWc demandés : la recommandation est relue sur les études finales,
        aussi quand l'étape 7 du pipeline (ses études et sa propre lecture) n'a rien pu écrire."""
        from apps.ventes.domain import pipeline
        from apps.ventes.services import build_devis_auto

        for facture, etape_7, attendu in ((self.NON_LIVRABLE, pipeline.rafraichir_etudes, self.SANS),
                                          (self.NON_LIVRABLE, lambda *a, **k: {}, self.SANS),
                                          (1300, pipeline.rafraichir_etudes, None)):
            with self.subTest(facture=facture, etape_7=etape_7.__name__), \
                    mock.patch.object(pipeline, 'rafraichir_etudes', etape_7):
                lead = Lead.objects.create(company=self.company, nom='Automatique', ville=self.modele.ville,
                                           facture_hiver=facture)
                devis = build_devis_auto(lead=lead, user=self.user, company=self.company, target_kwc=6.6)
                self.assertEqual((Devis.objects.get(pk=devis.pk).etude_params or {}).get('recommended_option'),
                                 attendu)

    def test_majeur1g_generer_relit_la_recommandation_apres_le_lien(self):
        """``generer_devis`` : la production de la pose (ombrée) n'entre qu'une fois le calepinage lié au devis ; la
        batterie, livrable jusque-là, ne l'est plus : c'est la dernière lecture qui décide."""
        from apps.calepinage.models import Calepinage

        ombre = [mois * self.OMBRE for mois in self.KWH]
        servi = {'perime': False, 'motif': '', 'source': 'calepinage_enregistre', 'kwc_simule': None,
                 'kwh_kwc_annuel': sum(ombre), 'kwh_kwc_mensuel': ombre, 'complete': True,
                 'pertes_et_ombrage_inclus': True}
        with mock.patch('apps.calepinage.selectors_devis.productible_pose_servi', side_effect=lambda pk, *a, **k: (
                dict(servi) if Calepinage.objects.filter(devis_id=pk).exists() else None)):
            self._devis_genere(self.LIVRABLE)
            self.assertEqual(self._recommande(), (self.SANS, self.SANS))

    def _poster(self, chemin, corps=None, *, methode='post', url=None):
        """Un geste de l'écran ; le nouveau total demandé (409) est confirmé, comme par le vendeur."""
        reponse = getattr(self.api, methode)((url or self.url) + chemin, corps or {}, format='json')
        if reponse.status_code == 409 and 'nouveau_total_ttc' in reponse.json():
            reponse = self.api.post(self.url + chemin, dict(
                corps or {}, total_confirme=reponse.json()['nouveau_total_ttc']), format='json')
        self.assertLess(reponse.status_code, 300, reponse.content[:400])
        return reponse.json()

    def _appliquer_la_taille(self, panneaux):
        """« Recommandé » réglée à la main sur l'écran des tailles, puis appliquée au devis."""
        self._poster('offres-tailles/config/', {'cle': 'recommande', 'config': {'nb_panneaux': panneaux}},
                     methode='patch')
        self._poster('offres-tailles/appliquer/', {'cle': 'recommande'})

    def _taille_de_l_assistant(self, panneaux):
        apercu = self.api.get(self.url + 'assistant-taille/apercu/', {'nb_panneaux': panneaux}).json()
        self._poster('assistant-taille/', {cle: apercu[cle] for cle in (
            'nb_panneaux', 'ancien_total_ttc', 'nouveau_total_ttc')})

    def _dit_le_moteur(self, pk=None):
        """L'option que le moteur recommande AUJOURD'HUI sur la table rangée du devis."""
        from apps.ventes.conception.recommandation import recommandation_automatique
        return recommandation_automatique(Devis.objects.get(pk=pk or self.devis.pk))

    def test_majeur1h_la_taille_appliquee_relit_la_recommandation(self):
        """La sonde du juge : facture de 1 720 MAD, 8 ou 9 panneaux appliqués (batterie non livrable à cette taille) ;
        dans l'autre sens, 16 panneaux à 2 450 MAD la rendent livrable."""
        for facture, avant, panneaux, attendu in (
                (self.LIVRABLE, (None, self.AVEC), 8, (self.SANS, self.SANS)),
                (self.LIVRABLE, (None, self.AVEC), 9, (self.SANS, self.SANS)),
                (self.NON_LIVRABLE, (self.SANS, self.SANS), 16, (None, self.AVEC))):
            for geste in (self._appliquer_la_taille, self._taille_de_l_assistant):
                with self.subTest(facture=facture, panneaux=panneaux, geste=geste.__name__):
                    self._devis_genere(facture)
                    self._enregistrer(self.AUTO)
                    self.assertEqual(self._recommande(), avant)
                    geste(panneaux)
                    self.assertEqual(self._dit_le_moteur(), attendu[0])
                    self.assertEqual(self._recommande(), attendu)

    def test_majeur1h_la_variante_relit_la_sienne_et_la_source_envoyee_reste(self):
        """« Dupliquer en variante » d'un devis envoyé : chaque copie porte la recommandation de SA taille, la source
        garde ses chiffres, son étude et son document."""
        from apps.ventes.tests.test_conception_lead import _photo_devis

        self._devis_genere(self.LIVRABLE)
        self._enregistrer(self.AUTO)
        Devis.objects.filter(pk=self.devis.pk).update(statut='envoye')
        photo, document = _photo_devis(self.devis.pk), self._recommande()
        dites = {}
        for copie in self._poster('dupliquer-variante/', {'scales': [0.75, 1.0]}):
            dites[copie['version']] = self._recommande(copie['id'])
            self.assertEqual(dites[copie['version']][0], self._dit_le_moteur(copie['id']))
        self.assertEqual(sorted(dites.values(), key=str), [(self.SANS, self.SANS), (None, self.AVEC)])
        self.assertEqual((_photo_devis(self.devis.pk), self._recommande()), (photo, document))

    def test_majeur1h_tout_geste_qui_refait_l_etude_relit_la_recommandation(self):
        """LA CLASSE — la facture a changé sur la fiche ; chaque geste qui refait l'étude d'un brouillon (en place ou
        sur la copie qu'il crée) range la recommandation que le moteur lit sur CETTE étude."""
        from django.db import transaction

        from apps.calepinage.services.devis import generer_devis
        from apps.ventes.domain.resynchronisation import resynchroniser_conception

        def statut(valeur):
            Devis.objects.filter(pk=self.devis.pk).update(statut=valeur)

        def rattacher():
            """Le même brouillon, libre, puis rattaché au calepinage par « Générer le devis »."""
            type(self.calepinage).objects.filter(pk=self.calepinage.pk).update(devis=None)
            Devis.objects.filter(pk=self.devis.pk).update(layout_hash='')
            type(self.calepinage).objects.filter(pk=self.calepinage.pk).update(
                created_at=Devis.objects.get(pk=self.devis.pk).date_creation.replace(year=2099))
            generer_devis(type(self.calepinage).objects.get(pk=self.calepinage.pk), user=self.user,
                          confirmer_taille=True, rattacher_devis=self.devis.pk)

        gestes = {
            'offres-tailles/appliquer': lambda: self._appliquer_la_taille(8),
            'assistant-taille': lambda: self._taille_de_l_assistant(9),
            'replace-lines': lambda: self._poster('replace-lines/', {
                'lignes': self.api.get(self.url).json()['lignes']}),
            'etude-params': lambda: self._poster('etude-params/', {'factures_mensuelles_reelles': None},
                                                 methode='patch'),
            'overrides': lambda: self._poster('overrides/', {'taille.nb_panneaux': {'valeur': 12}}, methode='patch'),
            'resynchronisation': lambda: resynchroniser_conception(
                Devis.objects.get(pk=self.devis.pk),
                {'panelWatt': 550, 'result': {'panels': 13, 'kwc': 7.15}}, self.user, emettre=False),
            'rattacher': rattacher,
            'dupliquer': lambda: self._poster('dupliquer/')['id'],
            'dupliquer-variante': lambda: self._poster('dupliquer-variante/', {'scales': [1.0]})[0]['id'],
            'dupliquer-variante-gamme': lambda: self._poster('dupliquer-variante-gamme/')['gamme']['id'],
            'reviser': lambda: (statut('envoye'), self._poster('reviser/')['id'])[1],
            'renouveler': lambda: (statut('expire'), self._poster('renouveler/')['id'])[1],
        }
        self._devis_genere(self.LIVRABLE)
        self._enregistrer(self.AUTO)
        self.assertEqual(self._recommande(), (None, self.AVEC))
        self._lead_devenu_non_livrable()
        for nom, geste in gestes.items():
            with self.subTest(geste=nom):
                try:
                    with transaction.atomic():
                        rendu = geste()
                        pk = rendu if isinstance(rendu, int) else None
                        self.assertEqual(self._dit_le_moteur(pk), self.SANS)
                        self.assertEqual(self._recommande(pk), (self.SANS, self.SANS))
                        raise _Annuler
                except _Annuler:
                    pass

    def test_majeur1h_ranger_une_etude_relit_la_recommandation_quel_que_soit_l_ecrivain(self):
        """LE POINT DE PASSAGE — la table des tailles ne se range que par ``etude_schema.ecrire``, sous son seul
        propriétaire : tout écrivain, d'aujourd'hui ou nouveau, y relit la recommandation."""
        from apps.ventes.domain import etude_schema as es

        self._devis_genere(self.LIVRABLE)
        self._enregistrer(self.AUTO)
        table = Devis.objects.get(pk=self.devis.pk).etude_params['dimensionnement']
        sans = dict(table, tableau=[dict(ligne, batterie_disponible=False) for ligne in table['tableau']])
        for bloc, attendu in ((sans, (self.SANS, self.SANS)), (table, (None, self.AVEC))):
            es.ecrire(Devis.objects.get(pk=self.devis.pk), proprietaire=es.MOTEUR_DIMENSIONNEMENT, dimensionnement=bloc)
            self.assertEqual(self._recommande(), attendu)
        autres = {valeur for nom, valeur in vars(es).items() if nom.isupper() and isinstance(valeur, str)}
        for proprietaire in {None, *autres} - {es.MOTEUR_DIMENSIONNEMENT}:
            with self.subTest(proprietaire=proprietaire), self.assertRaises(ValueError):
                es.fusionner({}, proprietaire=proprietaire, dimensionnement=sans)

    def test_majeur1h_le_materiel_designe_ne_rend_pas_l_ancienne_etude(self):
        """Un module désigné au calepinage (composition imposée) : le brouillon né de la conception, recommandé « Sans
        batterie », est recomposé par une autre facture (à ses deux options, MAJEUR1m). Poser le
        marqueur du matériel APRÈS la recomposition ne remet ni l'étude ni la recommandation d'avant."""
        from apps.calepinage.services.electrique import CLE_ENTREE
        from apps.stock.models import Produit
        from apps.ventes.domain.composition_imposee import marqueur
        from apps.ventes.services import build_devis_auto

        module = Produit.objects.get(company=self.company, nom='Panneau Jinko 550W')
        self._devis_genere(self.LIVRABLE, designe={CLE_ENTREE: {'module_produit': module.pk}})
        with self.captureOnCommitCallbacks(execute=True):  # né de la conception : il la suit seul
            self.devis = build_devis_auto(lead=self.lead, user=self.user, company=self.company)
        self.url = '/api/django/ventes/devis/%d/' % self.devis.pk
        self.assertEqual(self._recommande(), (None, self.AVEC))
        self._lead_devenu_non_livrable()
        self._poster('etude-params/', {'factures_mensuelles_reelles': None}, methode='patch')
        self.assertEqual(self._recommande(), (self.SANS, self.SANS))
        avant = Devis.objects.get(pk=self.devis.pk).etude_params['dimensionnement']
        self._facture(1650)
        relu = Devis.objects.get(pk=self.devis.pk)
        self.assertEqual(relu.conception_source['version'], 2)
        self.assertEqual(marqueur(relu)['produits']['panneau'], module.pk)
        self.assertNotEqual(relu.etude_params['dimensionnement'], avant)
        self.assertIsNone(self._dit_le_moteur())
        self.assertEqual(self._recommande(), (None, self.AVEC))

    def _conseil_de_l_ecran(self):
        """Le conseil « Auto » de l'écran RETOUCHÉ (``useConceptionEcran``) : l'aperçu libre ; si l'option avec
        batterie du devis n'a pas son nombre de panneaux, l'aperçu imposé, sans la pose, jugé sur CE devis."""
        from apps.ventes.domain.role_ligne import role_de_ligne

        def apercu(calepinage, imposes):
            reponse = self.api.post('/api/django/ventes/conception/apercu/', {
                'lead': self.lead.pk, 'devis': self.devis.pk, 'calepinage': calepinage, 'entrees': {},
                'imposes': imposes}, format='json')
            self.assertEqual(reponse.status_code, 200, reponse.content[:400])
            return reponse.json()

        roles, lignes = {}, Devis.objects.get(pk=self.devis.pk).lignes.filter(type_ligne='produit')
        reseau = next(li for li in lignes if role_de_ligne(li, '') == 'onduleur_reseau')
        for ligne in lignes.exclude(variante='sans'):
            roles.setdefault(role_de_ligne(ligne, '') or '', ligne)
        panneaux = int(roles['panneau'].quantite)
        rendu = apercu(self.calepinage.pk, {})
        if rendu['valeurs']['avec']['nb_panneaux']['valeur'] != panneaux:
            module = {'nb_panneaux': panneaux, 'panneau_produit_id': roles['panneau'].produit_id}
            rendu = apercu(None, {**module, 'onduleur_produit_id': roles['onduleur_hybride'].produit_id,
                                  'batterie_produit_id': roles['batterie'].produit_id})
            sans = apercu(None, {**module, 'onduleur_produit_id': reseau.produit_id})  # L93J-1 : l'autre option
            self.assertEqual((sans['etat'], list(sans['valeurs'])), ('complet', ['sans']), sans.get('refus'))
        dit = rendu['livrabilite'] or {}
        sans = dit['option'] == 'sans' if dit.get('option') else (dit.get('avec') or {}).get('livrable') is False
        return self.SANS if sans else self.AVEC

    def test_majeur1i_l_ecran_et_le_document_disent_la_meme_option_a_toute_taille(self):
        """Les 29 tailles de la sonde du juge, saisies à la main sur une pose de 12 panneaux, menu sur « Auto » :
        l'aperçu de l'écran, le détail servi et le document disent la même option."""
        tailles = (3, 5, 8, 9, 10, 11, 13, 15, 18, 22, 27, 34)
        for facture, panneaux in ((self.LIVRABLE, tailles), (self.NON_LIVRABLE, tailles), (700, tailles[:5])):
            self._devis_genere(facture)
            for nombre in panneaux:
                with self.subTest(facture=facture, panneaux=nombre):
                    lignes = self.api.get(self.url).json()['lignes']
                    for ligne in lignes:
                        if 'jinko' in (ligne['designation'] or '').lower():
                            ligne['quantite'] = nombre
                    self._poster('replace-lines/', {'lignes': lignes, 'etude_params': {
                        'scenario': 'Les deux (Sans + Avec)', 'recommended_option': self.AUTO}})
                    document = self._recommande()[1]
                    servie = self.api.get(self.url).json().get('option_recommandee')
                    self.assertEqual((self._conseil_de_l_ecran(), servie), (document, document))

    def test_majeur1i_l_apercu_ne_lit_que_le_devis_de_ce_lead_et_de_cette_societe(self):
        """Un devis d'une autre société est introuvable ; un identifiant illisible est refusé ; le devis d'un autre
        lead ne juge pas celui de l'écran."""
        from apps.ventes.conception import moteur
        from authentication.models import Company

        self._devis_genere(self.LIVRABLE)
        autre_lead = Lead.objects.create(company=self.company, nom='Autre', ville=self.modele.ville,
                                         facture_hiver=self.LIVRABLE)
        lus, calculer = [], moteur.calculer_conception

        def espion(*args, **kwargs):
            lus.append(kwargs.get('devis_ouvert'))
            return calculer(*args, **kwargs)

        def apercu(devis):
            return self.api.post('/api/django/ventes/conception/apercu/', {
                'lead': self.lead.pk, 'devis': devis, 'calepinage': None, 'entrees': {},
                'imposes': {'nb_panneaux': 11}}, format='json')

        with mock.patch.object(moteur, 'calculer_conception', espion):
            self.assertEqual(apercu('x').status_code, 400)
            self.assertEqual(apercu(self.devis.pk + 9999).status_code, 404)
            self.assertEqual(apercu(self.devis.pk).status_code, 200)
            self.assertEqual(lus[-1], self.devis)
            Devis.objects.filter(pk=self.devis.pk).update(lead=autre_lead)
            self.assertEqual(apercu(self.devis.pk).status_code, 200)
            self.assertIsNone(lus[-1])
        Devis.objects.filter(pk=self.devis.pk).update(company=Company.objects.create(
            nom='Autre société', slug='autre-societe-majeur1i'))
        self.assertEqual(apercu(self.devis.pk).status_code, 404)

    def test_majeur1k_le_marqueur_du_serveur_ne_sort_pas_vers_le_client(self):
        """La page publique du devis envoyé : l'option recommandée y est, son marqueur interne
        n'y est à aucune profondeur ; la base le garde."""
        from apps.ventes.models import ShareLink

        self._devis_genere(self.NON_LIVRABLE)
        self.assertIs(Devis.objects.get(pk=self.devis.pk).etude_params['recommended_option_auto'], True)
        Devis.objects.filter(pk=self.devis.pk).update(statut='envoye')
        lien = ShareLink.objects.create(company=self.company, devis=self.devis)
        reponse = APIClient().get('/api/django/public/proposal/%s/data/' % lien.token)
        self.assertEqual(reponse.status_code, 200, reponse.content[:400])
        self.assertEqual(reponse.json()['quote']['etude']['recommended_option'], self.SANS)
        self.assertNotIn('recommended_option_auto', reponse.content.decode())
        self.assertIs(Devis.objects.get(pk=self.devis.pk).etude_params['recommended_option_auto'], True)

    def test_majeur1m_le_brouillon_a_deux_options_au_module_designe_garde_ses_deux_options(self):
        """Le module désigné au calepinage ; la facture change : la nouvelle version porte deux options, le brouillon
        intact qui la suit aussi, à ses tailles et avec CE module. Le devis envoyé ne change pas."""
        from apps.calepinage.services.electrique import CLE_ENTREE
        from apps.stock.models import Produit
        from apps.ventes.conception.brouillons import _comptes, _recomposer_residentiel
        from apps.ventes.domain.composition_imposee import marqueur
        from apps.ventes.models import ConceptionLead
        from apps.ventes.services import build_devis_auto
        from apps.ventes.tests.test_conception_lead import _photo_devis
        from apps.ventes.utils.options import deux_options_declarees

        def familles(devis):
            return {(li.variante or '', mot) for li in devis.lignes.all()
                    for mot in ('réseau', 'hybride', 'Batterie') if mot in li.designation}

        module = Produit.objects.get(company=self.company, nom='Panneau Jinko 550W')
        self._devis_genere(self.LIVRABLE, designe={CLE_ENTREE: {'module_produit': module.pk}})
        with self.captureOnCommitCallbacks(execute=True):
            self.devis, envoye = (build_devis_auto(lead=self.lead, user=self.user, company=self.company)
                                  for _ in range(2))
        Devis.objects.filter(pk=envoye.pk).update(statut='envoye')
        photo, avant = _photo_devis(envoye.pk), familles(self.devis)
        self.assertTrue(deux_options_declarees(self.devis))
        self._facture(1650)
        version = ConceptionLead.objects.get(lead_id=self.lead.pk, courante=True)
        self.assertEqual(set(version.valeurs), {'sans', 'avec'})
        relu = Devis.objects.get(pk=self.devis.pk)
        self.assertEqual(relu.conception_source['version'], version.version)
        self.assertEqual(marqueur(relu)['produits']['panneau'], module.pk)
        self.assertEqual(relu.etude_params['scenario'], 'Les deux (Sans + Avec)')
        self.assertTrue(deux_options_declarees(relu))
        self.assertEqual(familles(relu), avant)
        panneaux = {li.produit_id for li in relu.lignes.all() if li.designation.startswith('Panneau')}
        self.assertEqual(panneaux, {module.pk})
        comptes = _comptes(relu)
        self.assertEqual({o: comptes.get(o, comptes.get('')) for o in version.valeurs},
                         {o: v['nb_panneaux']['valeur'] for o, v in version.valeurs.items()})
        self.assertEqual(_photo_devis(envoye.pk), photo)
        # À tailles différentes (possible sans pose), chaque option garde la sienne et le module désigné.
        version.valeurs['avec']['nb_panneaux']['valeur'] = 14
        _recomposer_residentiel(relu, version, None)
        relu = Devis.objects.get(pk=self.devis.pk)
        self.assertEqual((_comptes(relu), familles(relu)), ({'sans': 12, 'avec': 14}, avant))
        panneaux = {li.produit_id for li in relu.lignes.all() if li.designation.startswith('Panneau')}
        self.assertEqual(panneaux, {module.pk})
