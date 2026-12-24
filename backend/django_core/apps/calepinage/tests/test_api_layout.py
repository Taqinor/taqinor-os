"""CAL18 — l'action ``layout`` (GET/POST) du calepinage.

Ce qui est prouvé ici :

* le POST accepte le layout NU et les deux enveloppes (``layout`` /
  ``roof_layout``) — les mêmes que côté ventes et côté AO ;
* renvoyer le MÊME document répond ``{"inchange": true}`` et n'ajoute AUCUNE
  version ; un document modifié en ajoute exactement une ;
* aucun statut n'est écrit (règle #4) : le calepinage reste où il est ;
* un corps vide est refusé 400 avec un message français nommant le champ ;
* un calepinage d'une AUTRE société est introuvable (404), jamais interdit ;
* sans ``calepinage_gerer``, le POST répond 403 (la lecture, elle, suffit au
  GET).

Run :
    python manage.py test apps.calepinage.tests.test_api_layout -v2
"""
from django.test import SimpleTestCase

from apps.calepinage.models import Calepinage, CalepinageVersion

from .test_api_liste import BaseApiCalepinage, url_detail

LAYOUT = {'schema_version': 2, 'result': {'panels': 12}, 'zones': [{'id': 1}]}
LAYOUT_2 = {'schema_version': 2, 'result': {'panels': 14}, 'zones': [{'id': 1}]}


def url_layout(pk):
    return f'{url_detail(pk)}layout/'


class ActionLayoutTest(BaseApiCalepinage):
    def _poster(self, pk, corps, api=None):
        """ACAL316 — If-Match obligatoire : le jeton lu juste avant d'écrire
        (``""`` pour un document encore vide)."""
        reponse = self.api.get(url_layout(pk))
        donnees = getattr(reponse, 'data', None) or {}
        jeton = donnees.get('empreinte_document') or ''
        return (api or self.api).post(url_layout(pk), corps, format='json',
                                      HTTP_IF_MATCH=f'"{jeton}"')

    def setUp(self):
        super().setUp()
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Villa Anfa')
        self.etranger = Calepinage.objects.create(
            company=self.autre, lead_id=42, titre='Chez la voisine')

    def _versions(self):
        return CalepinageVersion.objects.filter(
            calepinage=self.calepinage).count()

    def test_get_rend_la_conception_et_son_empreinte(self):
        reponse = self.api.get(url_layout(self.calepinage.pk))
        self.assertEqual(reponse.status_code, 200)
        self.assertIsNone(reponse.data['roof_layout'])
        self.assertIsNone(reponse.data['layout_hash'])

    def test_post_nu_enregistre_et_historise(self):
        reponse = self._poster(self.calepinage.pk, LAYOUT)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertFalse(reponse.data['inchange'])
        self.assertIsNotNone(reponse.data['version'])
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.roof_layout, LAYOUT)
        self.assertEqual(len(self.calepinage.layout_hash), 64)
        self.assertEqual(self._versions(), 1)

    def test_post_enveloppes_acceptees(self):
        for enveloppe in ('layout', 'roof_layout'):
            with self.subTest(enveloppe=enveloppe):
                reponse = self._poster(self.calepinage.pk, {enveloppe: LAYOUT})
                self.assertEqual(reponse.status_code, 200, reponse.data)
                self.calepinage.refresh_from_db()
                self.assertEqual(self.calepinage.roof_layout, LAYOUT)

    def test_renvoi_a_l_identique_est_inchange(self):
        self._poster(self.calepinage.pk, LAYOUT)
        reponse = self._poster(self.calepinage.pk, LAYOUT)
        self.assertEqual(reponse.status_code, 200)
        self.assertTrue(reponse.data['inchange'])
        self.assertIsNone(reponse.data['version'])
        self.assertEqual(self._versions(), 1)

    def test_layout_modifie_ajoute_une_version(self):
        self._poster(self.calepinage.pk, LAYOUT)
        self._poster(self.calepinage.pk, LAYOUT_2)
        self.assertEqual(self._versions(), 2)

    def test_aucun_statut_n_est_ecrit(self):
        avant = self.calepinage.statut
        self._poster(self.calepinage.pk, LAYOUT)
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.statut, avant)

    def test_acal1927_factures_mois_hors_contrat_refusees_champ_nomme(self):
        for facture, champ in (({'mois': 13, 'valeur': 520, 'unite': 'kwh'}, 'mois'),
                               ({'mois': 4, 'valeur': 400, 'unite': 'w'}, 'unite'),
                               ({'mois': 4, 'valeur': -1, 'unite': 'kwh'}, 'valeur')):
            with self.subTest(champ=champ):
                corps = dict(LAYOUT, consumption={'factures_mois': [facture]})
                reponse = self._poster(self.calepinage.pk, corps)
                self.assertEqual(reponse.status_code, 400, reponse.data)
                self.assertIn(f'consumption.factures_mois.0.{champ}', reponse.data)
        self.calepinage.refresh_from_db()
        self.assertIsNone(self.calepinage.roof_layout)

    def test_acal1927_un_document_deja_stocke_hors_contrat_se_re_enregistre(self):
        from apps.calepinage.services.layout import enregistrer_layout

        mauvais = dict(LAYOUT, consumption={'factures_mois': [{'mois': 13, 'valeur': 5, 'unite': 'kwh'}]})
        enregistrer_layout(self.calepinage, mauvais)  # écrivain interne : restauration, copie, sync
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.roof_layout, mauvais)
        reponse = self._poster(self.calepinage.pk, mauvais)  # le client, lui, est refusé
        self.assertEqual(reponse.status_code, 400, reponse.data)
        self.assertIn('Facture mensuelle refusée', reponse.data['consumption.factures_mois.0.mois'])

    def test_acal1927_le_409_du_verrou_passe_avant_le_400_des_factures(self):
        from unittest import mock

        from apps.calepinage.services.verrou import VerrouilleRefuse

        mauvais = dict(LAYOUT, consumption={'factures_mois': [{'mois': 13, 'valeur': 5, 'unite': 'kwh'}]})
        with mock.patch('apps.calepinage.services.verrou.verifier_ecriture_autorisee',
                        side_effect=VerrouilleRefuse('Devis envoyé')):
            reponse = self._poster(self.calepinage.pk, mauvais)
        self.assertEqual(reponse.status_code, 409, reponse.data)

    def test_corps_vide_refuse_en_francais(self):
        # ENF11 nocturne : l'If-Match manquant est jugé AVANT le corps (428) —
        # le corps vide se juge donc avec le jeton, comme l'écran l'envoie.
        reponse = self._poster(self.calepinage.pk, {})
        self.assertEqual(reponse.status_code, 400)
        self.assertIn('roof_layout', reponse.data)

    def test_autre_societe_introuvable(self):
        reponse = self._poster(self.etranger.pk, LAYOUT)
        self.assertEqual(reponse.status_code, 404)

    def test_sans_permission_d_ecriture_403(self):
        reponse = self._poster(self.calepinage.pk, LAYOUT, api=self.api_sans)
        self.assertEqual(reponse.status_code, 403)

    def test_le_technicien_lit_la_conception_mais_ne_l_enregistre_pas_403(self):
        """Lot 69 (C108-13) — le Technicien, dans SA visite, ouvre la conception ; l'enregistrer entière est
        refusé par le serveur, quoi que l'écran montre, et rien n'est écrit."""
        from django.contrib.auth import get_user_model

        from apps.crm.models import Lead
        from apps.roles.models import Role
        from apps.roles.permissions_registre import TECHNICIEN_PERMISSIONS
        from apps.visites.models import VisiteTerrain

        societe = self.calepinage.company
        role = Role.objects.create(company=societe, nom='C10813 Technicien', permissions=list(TECHNICIEN_PERMISSIONS))
        tech = get_user_model().objects.create_user(username='c10813-tech', password='x', company=societe, role=role)
        lead = Lead.objects.create(company=societe, nom='C10813')
        Calepinage.objects.filter(pk=self.calepinage.pk).update(lead_id=lead.pk)
        VisiteTerrain.objects.create(company=societe, lead=lead, commercial=tech)
        api = self._client(tech)
        self.assertEqual(api.get(url_layout(self.calepinage.pk)).status_code, 200)
        reponse = self._poster(self.calepinage.pk, LAYOUT, api=api)
        self.assertEqual(reponse.status_code, 403, reponse.data)
        self.calepinage.refresh_from_db()
        self.assertIsNone(self.calepinage.roof_layout)

    def test_caractere_nul_en_cle_ou_en_valeur_est_un_conflit_409(self):
        """ENF11 (api-fuzz-full 24/10) : le document est un objet libre, un
        NUL (clé OU texte imbriqué) ne se dit pas au schéma -> 409, jamais 400
        sur un corps « conforme » ni 500 à l'INSERT JSONB ; rien n'est écrit."""
        for corps in ({'zones': [{'id': 1}], 'cl\x00e': 1},
                      {'zones': [{'id': 1, 'nom': 'a\x00b'}]}):
            with self.subTest(corps=corps):
                reponse = self._poster(self.calepinage.pk, corps)
                self.assertEqual(reponse.status_code, 409, reponse.data)
        self.calepinage.refresh_from_db()
        self.assertIsNone(self.calepinage.roof_layout)

    def test_acal1006_enregistrer_par_la_route_passe_rapide_a_complet(self):
        """ACAL1006 — un calepinage `rapide` enregistré par une personne, par
        la route `layout/` de l'écran, est relu `complet` (la route transmet
        la personne connectée) ; le détail servi le dit."""
        Calepinage.objects.filter(pk=self.calepinage.pk).update(etat_conception='rapide')
        reponse = self._poster(self.calepinage.pk, LAYOUT)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(Calepinage.objects.get(pk=self.calepinage.pk).etat_conception, 'complet')
        detail = self.api.get(url_detail(self.calepinage.pk))
        self.assertEqual(detail.data['etat_conception'], 'complet')


def url_brouillon(pk):
    return f'{url_detail(pk)}brouillon/'


class BrouillonServeurTest(BaseApiCalepinage):
    """ACAL400 — le brouillon d'atelier côté serveur, privé à l'auteur.

    Écrire un brouillon ne crée AUCUNE version et ne change ni
    ``layout_hash``, ni l'empreinte « document », ni ``updated_at``, ni le
    journal (D-ACAL-4/21) ; il reste rendu quand le document change (R105-2).
    Mutant : ``save()`` au lieu de ``update()`` ⇒ ``updated_at`` bouge, rouge.
    """

    def setUp(self):
        super().setUp()
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Villa Anfa')
        self.etranger = Calepinage.objects.create(
            company=self.autre, lead_id=42, titre='Chez la voisine')

    _poster = ActionLayoutTest._poster
    _versions = ActionLayoutTest._versions

    def _corps(self, base, layout=LAYOUT_2):
        return {'layout': layout, 'horodatage': '2026-11-20T09:15:00.000Z',
                'base_empreinte': base}

    def _base(self):
        reponse = self.api.get(url_layout(self.calepinage.pk))
        return reponse.data['empreinte_document'] or ''

    def _etat(self):
        from apps.records.models import Activity

        self.calepinage.refresh_from_db()
        return (self._versions(), self.calepinage.layout_hash, self._base(),
                self.calepinage.updated_at,
                Activity.objects.filter(object_id=self.calepinage.pk).count())

    def test_put_ne_cree_ni_version_ni_empreinte_ni_journal(self):
        self._poster(self.calepinage.pk, LAYOUT)
        avant = self._etat()
        reponse = self.api.put(url_brouillon(self.calepinage.pk),
                               self._corps(avant[2]), format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(self._etat(), avant)
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.roof_layout, LAYOUT)

    def test_get_rend_la_forme_du_contrat_puis_null_apres_delete(self):
        import json
        from pathlib import Path

        contrat = json.loads(
            (Path(__file__).resolve().parent.parent / 'contract_samples'
             / 'calepinage_brouillon.json').read_text(encoding='utf-8'))
        url = url_brouillon(self.calepinage.pk)
        self.assertIsNone(contrat['exemple_vide'])
        self.assertIsNone(self.api.get(url).data)
        self.api.put(url, self._corps(self._base()), format='json')
        lu = self.api.get(url).data
        self.assertEqual(set(lu), set(contrat['exemple']))
        self.assertEqual(lu['layout'], LAYOUT_2)
        self.assertEqual(self.api.delete(url).status_code, 200)
        self.assertIsNone(self.api.get(url).data)

    def test_brouillon_pente_hors_bornes_refusee_en_clair(self):
        """Lot 50 (rejeu 18) — mutant : retirer la borne d'``enregistrer_brouillon`` ⇒ 200, rouge."""
        layout = {'schema_version': 2, 'zones': [{'id': 1, 'label': 'Zone 1', 'pitchDeg': 200}]}
        reponse = self.api.put(url_brouillon(self.calepinage.pk),
                               self._corps(self._base(), layout=layout), format='json')
        self.assertEqual(reponse.status_code, 400, reponse.data)
        self.assertIn('« Zone 1 »', reponse.data['layout.zones.0.pitchDeg'])
        self.assertIsNone(self.api.get(url_brouillon(self.calepinage.pk)).data)

    def test_brouillon_bornes_du_schema_refusees_en_clair(self):
        """Lot 50 (suite) — mutant : ``_borne_du_schema`` rend ``{}`` (schéma non lu) ⇒ 200, rouge."""
        url = url_brouillon(self.calepinage.pk)
        cas = (
            ({'edges': [{'index': 0, 'type': 'rive', 'retraitM': -1}]}, 'layout.zones.0.edges.0.retraitM',
             'Le retrait de l’arête 1 du pan « Zone 1 » doit valoir 0 m ou plus : -1 m n’est pas possible.'),
            ({'chassis': {'rangs': 0, 'modulesParRang': 2, 'source': 'saisie'}}, 'layout.zones.0.chassis.rangs',
             'Le nombre de rangs du châssis du pan « Zone 1 » doit valoir au moins 1'),
            ({'obstacles': [{'id': 'o1', 'heightM': -0.3}]}, 'layout.zones.0.obstacles.0.heightM',
             'La hauteur de l’obstacle 1 du pan « Zone 1 » doit valoir 0 m ou plus : -0,3 m n’est pas possible.'),
        )
        for champs, chemin, phrase in cas:
            with self.subTest(chemin=chemin):
                layout = {'schema_version': 2, 'zones': [dict({'id': 1, 'label': 'Zone 1', 'pitchDeg': 20}, **champs)]}
                reponse = self.api.put(url, self._corps(self._base(), layout=layout), format='json')
                self.assertEqual(reponse.status_code, 400, reponse.data)
                self.assertIn(phrase, reponse.data[chemin])
                self.assertIsNone(self.api.get(url).data)

    def test_base_perimee_brouillon_toujours_rendu(self):
        """R105-2 — le document a changé ailleurs : le brouillon n'est pas caché (il était rendu ``null``, donc
        perdu sans un mot) ; il revient avec SA base, différente de l'empreinte servie : l'écran le dit."""
        url = url_brouillon(self.calepinage.pk)
        base = self._base()
        self.api.put(url, self._corps(base), format='json')
        self._poster(self.calepinage.pk, LAYOUT)  # le document change
        lu = self.api.get(url).data
        self.assertIsNotNone(lu)
        self.assertEqual(lu['layout'], LAYOUT_2)
        self.assertEqual(lu['base_empreinte'], base)
        self.assertNotEqual(lu['base_empreinte'], self._base())

    def test_etape_du_brouillon_rangee_et_rendue(self):
        """R105-5 — le bandeau dit ce que le brouillon contient : l'étape où il a été écrit voyage avec lui
        (facultative : un ancien client ne l'envoie pas, elle revient vide). Mutant : ne pas la ranger ⇒ '' , rouge."""
        url = url_brouillon(self.calepinage.pk)
        reponse = self.api.put(url, dict(self._corps(self._base()), etape='panneaux'), format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data['etape'], 'panneaux')
        self.assertEqual(self.api.get(url).data['etape'], 'panneaux')
        self.api.put(url, self._corps(self._base()), format='json')
        self.assertEqual(self.api.get(url).data['etape'], '')
        refus = self.api.put(url, dict(self._corps(self._base()), etape='x' * 41), format='json')
        self.assertEqual(refus.status_code, 400)
        self.assertIn('etape', refus.data)

    def test_un_autre_utilisateur_ne_lit_pas_le_brouillon(self):
        from django.contrib.auth import get_user_model

        url = url_brouillon(self.calepinage.pk)
        self.api.put(url, self._corps(self._base()), format='json')
        collegue = get_user_model().objects.create_user(
            username='cal_api_collegue', password='x', company=self.company,
            role=self.role)
        reponse = self._client(collegue).get(url)
        self.assertEqual(reponse.status_code, 200)
        self.assertIsNone(reponse.data)
        self.assertIsNotNone(self.api.get(url).data)

    def test_autre_societe_404(self):
        url = url_brouillon(self.etranger.pk)
        self.assertEqual(self.api.get(url).status_code, 404)
        reponse = self.api.put(url, self._corps(''), format='json')
        self.assertEqual(reponse.status_code, 404)

    def test_corps_refuses_en_nommant_le_champ(self):
        url = url_brouillon(self.calepinage.pk)
        reponse = self.api.put(url, {'layout': 3, 'horodatage': 'x',
                                     'base_empreinte': ''}, format='json')
        self.assertEqual(reponse.status_code, 400)
        self.assertIn('layout', reponse.data)
        reponse = self.api.put(url, self._corps(
            '', layout={'zones': [{'nom': 'a\x00b'}]}), format='json')
        self.assertEqual(reponse.status_code, 409)
        self.assertIn('layout', reponse.data)
        self.assertIsNone(self.api.get(url).data)

    def test_brouillons_absents_du_detail_et_de_l_export(self):
        from .acal_livrables_helpers import patch_materiel

        self.api.put(url_brouillon(self.calepinage.pk),
                     self._corps(self._base()), format='json')
        detail = self.api.get(url_detail(self.calepinage.pk))
        self.assertEqual(detail.status_code, 200)
        self.assertNotIn('brouillons_atelier', detail.data)
        with patch_materiel():
            export = self.api.get(
                f'{url_detail(self.calepinage.pk)}export-projet.json/')
        self.assertEqual(export.status_code, 200)
        self.assertNotIn(b'brouillons_atelier', export.content)


class FacturesMoisValidationTest(SimpleTestCase):
    """ACAL1927 — le validateur partagé de ``consumption.factures_mois`` (sans base)."""

    def _refus(self, facture):
        from apps.calepinage.services.io_layout import ImportLayoutRefuse, valider_factures_mois

        with self.assertRaises(ImportLayoutRefuse) as refus:
            valider_factures_mois({'consumption': {'factures_mois': [facture]}})
        return refus.exception.champ

    def test_hors_contrat_nomme_le_champ(self):
        self.assertEqual(self._refus({'mois': 13, 'valeur': 520, 'unite': 'kwh'}),
                         'consumption.factures_mois.0.mois')
        from apps.calepinage.services.io_layout import ImportLayoutRefuse, valider_factures_mois

        with self.assertRaises(ImportLayoutRefuse) as refus:
            valider_factures_mois({'consumption': {'factures_mois': [{'mois': 4, 'valeur': 4, 'unite': 'w'}]}})
        self.assertIn("l'unité doit être « kwh » ou « mad »", str(refus.exception))
        self.assertNotIn(' is not one of', str(refus.exception))
        # ACAL2062 (rejeu 15, restes) : l'endroit se dit en mots, jamais en chemin pointé.
        with self.assertRaises(ImportLayoutRefuse) as en_mots:
            valider_factures_mois({'consumption': {'factures_mois': [
                {'mois': 1, 'valeur': 5, 'unite': 'kwh'}, {'mois': 13, 'valeur': 5, 'unite': 'kwh'}]}})
        self.assertIn('Facture mensuelle refusée (facture 2, mois) : le mois doit être un entier de 1 à 12',
                      str(en_mots.exception))
        self.assertNotIn('consumption', str(en_mots.exception))
        self.assertNotIn('factures_mois', str(en_mots.exception))
        self.assertEqual(en_mots.exception.champ, 'consumption.factures_mois.1.mois')
        self.assertEqual(self._refus({'mois': 4, 'valeur': 400, 'unite': 'w'}),
                         'consumption.factures_mois.0.unite')
        self.assertEqual(self._refus({'mois': 4, 'valeur': -1, 'unite': 'kwh'}),
                         'consumption.factures_mois.0.valeur')

    def test_valide_ou_absent_passe(self):
        from apps.calepinage.services.io_layout import valider_factures_mois

        valider_factures_mois({'consumption': {'factures_mois': [{'mois': 1, 'valeur': 520, 'unite': 'kwh'}]}})
        valider_factures_mois({'consumption': {}})
        valider_factures_mois({})
        valider_factures_mois(None)


class RefusSchemaEnFrancaisTest(SimpleTestCase):
    """D-ACAL-228 — une erreur du schéma JSON se dit en français, par TYPE d'erreur, l'endroit en mots."""

    def _refus(self, modifier):
        import copy
        import json
        from pathlib import Path

        from apps.calepinage.services import io_layout

        document = copy.deepcopy(json.loads(
            (Path(io_layout.__file__).resolve().parent.parent / 'contract_samples'
             / 'roof_layout_v2.schema.json').read_text(encoding='utf-8'))['exemple'])
        modifier(document)
        with self.assertRaises(io_layout.ImportLayoutRefuse) as refus:
            io_layout.valider_document(document)
        return refus.exception

    def test_une_provenance_inconnue_nomme_le_toit_et_l_obstacle(self):
        refus = self._refus(lambda d: d['zones'][0].__setitem__(
            'obstacles', [{'id': 'o', 'provenance': 'devine'}]))
        self.assertEqual(refus.champ, 'zones.0.obstacles.0.provenance')
        self.assertTrue(str(refus).startswith(
            'Document refusé : toit 1, obstacle 1, provenance : valeur inconnue « devine » (valeurs admises : '
            'Relevé sur place, Relevé douteux, Plan, Deviné, Déclaré par le client, Écarté)'),
            str(refus))
        # ACAL2062 (rejeu 15, restes) : jamais les codes de la base, les mots de l'écran.
        for code in ('RELEVE', 'MESURE', 'DEVINE', 'DECLARE_CLIENT', 'ECARTE'):
            self.assertNotIn(code, str(refus))
        self.assertNotIn(' is not ', str(refus))
        self.assertNotIn('zones.0', str(refus))

    def test_chaque_type_d_erreur_a_sa_phrase(self):
        def liste_en_texte(d):
            d['zones'][0]['vertices'] = 'x'

        cas = [
            (liste_en_texte, 'toit 1, sommets : valeur attendue : une liste (reçu : un texte).'),
        ]
        for modifier, attendu in cas:
            with self.subTest(attendu=attendu):
                refus = self._refus(modifier)
                self.assertIn(attendu, str(refus))
                for anglais in (' is not ', 'required property', 'is too', 'Additional properties'):
                    self.assertNotIn(anglais, str(refus))

    def test_l_endroit_et_les_valeurs_admises_en_mots_de_metier(self):
        """ACAL2062 (rejeu 15, restes) — unité collée dite « (m) », zone d'exclusion dite comme l'écran,
        l'enveloppe « electrical » tue, les valeurs admises en mots de l'écran, une clé inconnue lisible."""
        from types import SimpleNamespace

        from apps.calepinage.services.io_layout import _phrase_erreur_schema

        def phrase(validateur, valeur, instance, chemin):
            return _phrase_erreur_schema(SimpleNamespace(
                validator=validateur, validator_value=valeur, instance=instance, absolute_path=list(chemin),
                schema={}))

        cas = [
            (phrase('required', ['largeurM'], {}, ('exclusionZones', 1)), 'zone interdite 2 : il manque largeur (m)'),
            (phrase('minimum', 0, -1, ('zones', 0, 'edges', 1, 'retraitM')),
             'toit 1, arête 2, retrait (m) : valeur trop basse : -1 (minimum : 0)'),
            (phrase('required', ['rayonM'], {}, ('zones', 0, 'obstacles', 3)),
             'toit 1, obstacle 4 : il manque rayon (m)'),
            (phrase('enum', ['flat', 'pitched'], 'dome', ('zones', 0, 'roofType')),
             'toit 1, type de toit : valeur inconnue « dome » (valeurs admises : toit plat, toit en pente)'),
            (phrase('enum', ['onduleur', 'coffret_dc'], 'x', ('electrical', 'equipements', 0, 'type')),
             'équipement 1, type : valeur inconnue « x » (valeurs admises : Onduleur, Coffret DC)'),
            (phrase('type', 'number', 'a', ('zones', 0, 'hauteurFaitageMm')), 'toit 1, hauteur faitage (mm) :'),
            (phrase('type', 'array', 'a', ('exclusionZones',)), 'zones interdites : valeur attendue'),
        ]
        for obtenu, attendu in cas:
            with self.subTest(attendu=attendu):
                self.assertIn(attendu, obtenu)
                for jargon in ('largeurM', 'retraitM', 'rayonM', 'exclusion zones', 'electrical', 'flat',
                               'pitched', 'coffret_dc', 'Faitage'):
                    self.assertNotIn(jargon, obtenu)

    def test_la_phrase_partagee_traduit_chaque_validateur_sans_texte_de_bibliotheque(self):
        from types import SimpleNamespace

        from apps.calepinage.services.io_layout import _phrase_erreur_schema

        def erreur(validateur, valeur, instance, chemin=('zones', 0, 'pitchDeg'), schema=None):
            return SimpleNamespace(validator=validateur, validator_value=valeur, instance=instance,
                                   absolute_path=list(chemin), schema=schema or {},
                                   message="ANGLAIS DE LA BIBLIOTHEQUE")

        cas = [
            (erreur('minimum', 0, -5), 'valeur trop basse : -5 (minimum : 0)'),
            (erreur('maximum', 90, 120), 'valeur trop haute : 120 (maximum : 90)'),
            (erreur('exclusiveMinimum', 0, 0), 'doit être strictement supérieure à 0'),
            (erreur('minItems', 3, [1], ('parcelle', 'vertices')), 'au moins 3 éléments attendus (reçu : 1)'),
            (erreur('additionalProperties', False, {'a': 1, 'zzz': 2}, schema={'properties': {'a': {}}}),
             'champ non prévu : « zzz »'),
            (erreur('required', ['id'], {'label': 'x'}, ('zones', 1)), 'toit 2 : il manque id'),
            (erreur('pattern', '^x$', 'y'), 'format non reconnu : « y »'),
            (erreur('oneOf', [], 1), 'ne correspond à aucune forme admise'),
            (erreur('inconnu_de_la_bibliotheque', None, 1), 'valeur refusée par le format du fichier'),
        ]
        for brut, attendu in cas:
            with self.subTest(validateur=brut.validator):
                phrase = _phrase_erreur_schema(brut)
                self.assertIn(attendu, phrase)
                self.assertNotIn('ANGLAIS', phrase)
