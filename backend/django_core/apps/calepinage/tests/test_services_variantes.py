"""CAL14 — créer, retenir, dupliquer : le chemin d'écriture atomique.

Ce qui est prouvé ici :

* la bascule ne laisse JAMAIS deux variantes retenues ni ZÉRO — l'ancienne
  repasse à faux dans la MÊME transaction ;
* re-retenir la variante déjà retenue est neutre (elle reste la seule) ;
* une duplication ne porte AUCUN ``devis`` ni ``appel_offre_id`` : dupliquer
  une conception ne réquisitionne pas le devis de l'original ;
* la duplication reste dans la MÊME société, garde le rattachement
  lead/client (sans quoi elle violerait la contrainte « lead ou client ») et
  recopie les variantes, y compris LAQUELLE est retenue ;
* les refus nomment le champ fautif, en français ;
* le titre de la copie est DÉRIVÉ de l'original — aucun nom figé ;
* R104-10 — « ne plus retenir » rend la conception d'avant, dessin ET entrée électrique.

Run :
    python manage.py test apps.calepinage.tests.test_services_variantes -v2
"""
from django.test import SimpleTestCase, TestCase

from apps.calepinage.models import Calepinage, CalepinageVariante
from apps.calepinage.services.variantes import (
    VarianteRefusee,
    creer_variante,
    dupliquer,
    ne_plus_retenir,
    retenir_variante,
)
from apps.crm.models import Client, Lead
from apps.ventes.models import Devis
from authentication.models import Company

LAYOUT = {'zones': [{'id': 'z1', 'panels': 10}], 'result': {'kwc': 5.75}}


def _doc_numerote(numeros):
    """Revue lot 8 (suite ACAL1720) — un pan ``P`` dont les modules portent ``numeros``."""
    return {'version': 2, 'zones': [{'id': 'P', 'geometry': {'panels': [
        {'cx': i * 1.2, 'cy': 0.0, 'n': n} for i, n in enumerate(numeros)]}}]}


class BaseVariantes(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Variantes Co',
                                              slug='variantes-co-14')
        self.client_a = Client.objects.create(company=self.company,
                                              nom='Bâtiment Atlas')
        self.lead_a = Lead.objects.create(company=self.company,
                                          nom='Toiture Anfa')
        self.pivot = Calepinage.objects.create(
            company=self.company, client=self.client_a,
            lead_id=self.lead_a.pk, titre='Toiture Atlas',
            roof_layout=LAYOUT)


class CreerTest(BaseVariantes):
    def test_creation_simple(self):
        variante = creer_variante(self.pivot, nom='Option A',
                                  roof_layout=LAYOUT)
        self.assertEqual(variante.calepinage_id, self.pivot.pk)
        self.assertEqual(variante.company_id, self.company.pk)
        self.assertFalse(variante.retenue)
        self.assertEqual(len(variante.layout_hash), 64)

    def test_creation_retenue_immediate(self):
        variante = creer_variante(self.pivot, nom='Option A',
                                  roof_layout=LAYOUT, retenir=True)
        variante.refresh_from_db()
        self.assertTrue(variante.retenue)

    def test_nom_obligatoire(self):
        with self.assertRaises(VarianteRefusee) as capture:
            creer_variante(self.pivot, nom='   ')
        self.assertEqual(capture.exception.champ, 'nom')

    def test_conception_qui_n_est_pas_un_objet(self):
        with self.assertRaises(VarianteRefusee) as capture:
            creer_variante(self.pivot, nom='A', roof_layout=['zones'])
        self.assertEqual(capture.exception.champ, 'roof_layout')

    def test_calepinage_non_enregistre(self):
        with self.assertRaises(VarianteRefusee) as capture:
            creer_variante(Calepinage(company=self.company, lead_id=1),
                           nom='A')
        self.assertEqual(capture.exception.champ, 'calepinage')


class RetenirTest(BaseVariantes):
    def setUp(self):
        super().setUp()
        # ACON26 — on ne retient qu'une variante DESSINÉE.
        self.a = creer_variante(self.pivot, nom='Option A', roof_layout=LAYOUT)
        self.b = creer_variante(self.pivot, nom='Option B', roof_layout=LAYOUT)

    def _retenues(self):
        return list(CalepinageVariante.objects
                    .filter(calepinage=self.pivot, retenue=True)
                    .values_list('pk', flat=True))

    def test_bascule_laisse_exactement_une_retenue(self):
        retenir_variante(self.a)
        self.assertEqual(self._retenues(), [self.a.pk])
        retenir_variante(self.b)
        self.assertEqual(self._retenues(), [self.b.pk])

    def test_jamais_zero_apres_bascule(self):
        retenir_variante(self.a)
        retenir_variante(self.b)
        self.assertEqual(len(self._retenues()), 1)

    def test_re_retenir_est_neutre(self):
        retenir_variante(self.a)
        retenir_variante(self.a)
        self.assertEqual(self._retenues(), [self.a.pk])

    def test_variante_sans_conception_refusee(self):
        """ACON26 — une variante sans conception (document VIDE {} ou ABSENT
        None) n'est jamais retenue : refus nommé (409), aucune bascule,
        conception intacte, aucune version."""
        from apps.calepinage.models import CalepinageVersion

        versions = CalepinageVersion.objects.filter(
            calepinage=self.pivot).count()
        for document in ({}, None):
            sans = creer_variante(self.pivot, nom=f'Sans {document!r}',
                                  roof_layout=document)
            with self.assertRaises(VarianteRefusee) as capture:
                retenir_variante(sans)
            self.assertEqual(capture.exception.champ, 'roof_layout')
            self.assertTrue(capture.exception.etat)
            self.assertIn("n'a pas de conception", str(capture.exception))
            self.assertEqual(self._retenues(), [])
        self.pivot.refresh_from_db()
        self.assertEqual(self.pivot.roof_layout, LAYOUT)
        self.assertEqual(CalepinageVersion.objects.filter(
            calepinage=self.pivot).count(), versions)

    def test_le_pivot_est_verrouille_avant_la_lecture_de_la_retenue(self):
        """ACON29 — ``SELECT … FOR UPDATE`` sur le calepinage AVANT toute
        lecture de ``retenue`` : deux retenues concurrentes se sérialisent."""
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        with CaptureQueriesContext(connection) as requetes:
            retenir_variante(self.a)
        sql = [q['sql'] for q in requetes.captured_queries]
        verrou = next(i for i, texte in enumerate(sql)
                      if 'FOR UPDATE' in texte
                      and 'calepinage_calepinage"' in texte
                      and 'calepinagevariante' not in texte)
        # La lecture « déjà retenue ? » de CETTE variante.
        lecture = next(i for i, texte in enumerate(sql)
                       if 'calepinagevariante' in texte
                       and f'"id" = {self.a.pk}' in texte
                       and 'retenue' in texte)
        self.assertLess(verrou, lecture, sql)
        self.assertEqual(self._retenues(), [self.a.pk])

    def test_variante_non_enregistree_refusee(self):
        with self.assertRaises(VarianteRefusee) as capture:
            retenir_variante(CalepinageVariante(company=self.company,
                                                calepinage=self.pivot,
                                                nom='fantôme'))
        self.assertEqual(capture.exception.champ, 'variante')

    def test_bascule_bornee_au_calepinage(self):
        """Retenir ici ne détrône pas la retenue d'un AUTRE calepinage."""
        autre = Calepinage.objects.create(company=self.company,
                                          client=self.client_a)
        ailleurs = creer_variante(autre, nom='Ailleurs', roof_layout=LAYOUT,
                                  retenir=True)
        retenir_variante(self.a)
        ailleurs.refresh_from_db()
        self.assertTrue(ailleurs.retenue)

    def test_retenir_garde_le_plafond_des_numeros_depenses(self):
        """Revue lot 8 (suite ACAL1720) — retenir une variante dessinée AVANT
        des numéros dépensés (4, 5) : sa conception devient la courante, le
        plafond reste 5 ; aucune empreinte ne bouge (clé volatile)."""
        from apps.calepinage.services.layout import empreinte_document
        from apps.ventes.domain.geometrie import layout_hash

        Calepinage.objects.filter(pk=self.pivot.pk).update(
            roof_layout=_doc_numerote([1, 2, 3, 4, 5]))
        self.pivot.refresh_from_db()
        variante = creer_variante(self.pivot, nom='Option ancienne',
                                  roof_layout=_doc_numerote([1, 2, 3]))
        retenir_variante(variante)
        self.pivot.refresh_from_db()
        self.assertEqual(self.pivot.roof_layout['zones'], _doc_numerote([1, 2, 3])['zones'])
        self.assertEqual(self.pivot.roof_layout['plafondsNumerotation'], {'P': 5})
        self.assertEqual(empreinte_document(self.pivot.roof_layout),
                         empreinte_document(_doc_numerote([1, 2, 3])))
        self.assertEqual(self.pivot.layout_hash, layout_hash(_doc_numerote([1, 2, 3])))


def _dessin(n):
    return {'zones': [{'id': 'z1', 'panels': n}], 'result': {'kwc': n * 0.575}}


class NePlusRetenirTest(BaseVariantes):
    """R104-10 — défaire « Retenir » : l'état d'avant revient en entier, l'historique ne perd rien."""

    ELEC = {'entree_electrique': {'chaines': {'longueur': 9}}, 'saisie_electrique_le': '2026-09-01T10:00:00+00:00'}

    def setUp(self):
        super().setUp()
        self.a = creer_variante(self.pivot, nom='Option A', roof_layout=_dessin(12))
        self.b = creer_variante(self.pivot, nom='Option B', roof_layout=_dessin(14))
        Calepinage.objects.filter(pk=self.pivot.pk).update(resultat=self.ELEC)

    def _etat(self):
        """Tout ce que « revenir » doit rendre : dessin, empreinte, ``resultat`` entier, variante retenue."""
        self.pivot.refresh_from_db()
        return (self.pivot.roof_layout, self.pivot.layout_hash, self.pivot.resultat,
                list(self.pivot.variantes.filter(retenue=True).values_list('pk', flat=True)))

    def _versions(self):
        return {v.pk: (v.libelle, v.roof_layout, v.resultat) for v in self.pivot.versions.all()}

    def _retenir(self, variante):
        variante.refresh_from_db()
        variante.calepinage.refresh_from_db()
        retenir_variante(variante)

    def _revenir(self, variante):
        return ne_plus_retenir(CalepinageVariante.objects.get(pk=variante.pk))

    def _changer_l_electrique(self, longueur):
        self.pivot.refresh_from_db()
        Calepinage.objects.filter(pk=self.pivot.pk).update(resultat={
            **self.pivot.resultat, 'entree_electrique': {'chaines': {'longueur': longueur}},
            'saisie_electrique_le': f'2026-09-02T10:00:{longueur:02d}+00:00'})

    def _possible(self):
        from apps.calepinage.services.variantes import retour_possible

        pivot = Calepinage.objects.get(pk=self.pivot.pk)
        return retour_possible(pivot, pivot.variantes.filter(retenue=True).first())

    def test_l_offre_dit_pourquoi_le_geste_serait_refuse(self):
        """R104-10-a — devis accepté ou dossier archivé : le geste répondrait 409, l'offre porte la raison."""
        self._retenir(self.a)
        self.assertIsNone(self._possible()['refus'])
        devis = Devis.objects.create(company=self.company, client=self.client_a, reference='DEV-R104-10',
                                     statut=Devis.Statut.ACCEPTE)
        Calepinage.objects.filter(pk=self.pivot.pk).update(devis=devis)
        self.assertIn('Devis accepté', self._possible()['refus'])
        from django.utils import timezone

        Calepinage.objects.filter(pk=self.pivot.pk).update(devis=None, archive_le=timezone.now())
        self.assertIn('archivé', self._possible()['refus'])

    def test_une_seule_version_conservee_ne_purge_pas_l_offre(self):
        """R104-10-d — borne 1 : « Avant de retenir » survit à la purge du même geste."""
        from apps.calepinage.services.parametres import enregistrer_parametres
        from apps.calepinage.services.variantes import dernier_retour

        enregistrer_parametres(self.company, {'presets': {'versions_conservees': 1}})
        self._retenir(self.a)
        self._retenir(self.b)
        self.assertIsNotNone(self._possible())
        self._revenir(self.b)
        self.assertIsNotNone(dernier_retour(Calepinage.objects.get(pk=self.pivot.pk)))

    def test_a_puis_b_puis_revenir_rend_l_etat_d_avant_b(self):
        self._retenir(self.a)
        avant, versions = self._etat(), self._versions()
        self._retenir(self.b)
        self._changer_l_electrique(11)
        self.assertNotEqual(self._etat(), avant)
        offre = self._possible()
        self.assertEqual(offre['precedente'], {'id': self.a.pk, 'nom': 'Option A'})
        self.assertNotEqual(offre['empreinte_avant'], offre['empreinte_courante'])
        self.assertIn('Électrique', ' '.join(offre['avertissements']))
        rendu = self._revenir(self.b)
        self.assertTrue(rendu['exacte'], rendu)
        self.assertEqual(rendu['retenue'], {'id': self.a.pk, 'nom': 'Option A'})
        self.assertEqual(self._etat(), avant)
        # Rien d'effacé ni de réécrit ; la variante quittée garde son dessin.
        apres = self._versions()
        self.assertEqual({pk: apres.get(pk) for pk in versions}, versions)
        self.b.refresh_from_db()
        self.assertEqual(self.b.roof_layout['zones'], _dessin(14)['zones'])

    def test_l_empreinte_couvre_l_entree_electrique(self):
        """Même dessin, autre entrée électrique : ce n'est PAS la pose d'avant."""
        from apps.calepinage.services.variantes import _empreinte_complete

        self.assertNotEqual(
            _empreinte_complete(LAYOUT, self.ELEC),
            _empreinte_complete(LAYOUT, {'entree_electrique': {'chaines': {'longueur': 10}}}))

    def test_depuis_aucune_retenue(self):
        avant = self._etat()
        self.assertEqual(avant[3], [])
        self.assertIsNone(self._possible())
        self._retenir(self.a)
        self.assertIsNone(self._possible()['precedente'])
        rendu = self._revenir(self.a)
        self.assertIsNone(rendu['retenue'])
        self.assertTrue(rendu['exacte'], rendu)
        dessin, _, resultat, retenues = self._etat()
        self.assertEqual((dessin, resultat, retenues), (avant[0], avant[2], []))
        self.assertIsNone(self._possible())

    def test_retenir_la_pose_deja_courante_ne_gele_rien_et_n_offre_rien(self):
        self._retenir(self.a)
        jumelle = creer_variante(self.pivot, nom='Jumelle', roof_layout=_dessin(12))
        versions, avant = self._versions(), self._etat()
        self._retenir(jumelle)
        self.assertEqual(self._versions(), versions)
        self.assertEqual(self._etat()[:3], avant[:3])
        self.assertIsNone(self._possible())

    def test_deux_retours_de_suite(self):
        depart = self._etat()
        self._retenir(self.a)
        apres_a = self._etat()
        self._retenir(self.b)
        self._revenir(self.b)
        self.assertEqual(self._etat(), apres_a)
        self.assertEqual(self._possible()['variante_id'], self.a.pk)
        self._revenir(self.a)
        self.assertEqual(self._etat()[0], depart[0])
        self.assertEqual(self._etat()[3], [])

    def test_le_verdict_du_retour_s_eteint_quand_la_conception_bouge(self):
        from apps.calepinage.services.layout import enregistrer_layout
        from apps.calepinage.services.variantes import dernier_retour

        self._retenir(self.a)
        self.assertIsNone(dernier_retour(Calepinage.objects.get(pk=self.pivot.pk)))
        self._revenir(self.a)
        pivot = Calepinage.objects.get(pk=self.pivot.pk)
        self.assertEqual(dernier_retour(pivot)['variante_quittee'], {'id': self.a.pk, 'nom': 'Option A'})
        self.assertTrue(dernier_retour(pivot)['exacte'])
        enregistrer_layout(pivot, _dessin(20))
        self.assertIsNone(dernier_retour(Calepinage.objects.get(pk=self.pivot.pk)))

    def test_le_retour_garde_l_etude_de_pompage_saisie_depuis(self):
        """Relecture R104-10 — revenir n'efface pas un pompage enregistré après « Retenir »."""
        from apps.calepinage.services.resultat import modifier_resultat

        self._retenir(self.a)
        pivot = Calepinage.objects.get(pk=self.pivot.pk)
        modifier_resultat(pivot, lambda r: r.update(pompage_saisie={'hmt': 40}, pompage_dernier={'debit': 5}))
        self._revenir(self.a)
        resultat = Calepinage.objects.get(pk=self.pivot.pk).resultat
        self.assertEqual((resultat.get('pompage_saisie'), resultat.get('pompage_dernier')),
                         ({'hmt': 40}, {'debit': 5}))

    def test_le_verdict_du_retour_s_eteint_quand_une_autre_variante_est_retenue(self):
        """Relecture R104-10 — une variante retenue APRÈS le retour n'est jamais dite « de nouveau retenue »."""
        from apps.calepinage.services.variantes import creer_variante, dernier_retour

        self._retenir(self.a)
        self._revenir(self.a)
        pivot = Calepinage.objects.get(pk=self.pivot.pk)
        self.assertIsNotNone(dernier_retour(pivot))
        nouvelle = creer_variante(pivot, nom='Nouvelle', roof_layout=pivot.roof_layout)
        self._retenir(nouvelle)
        self.assertIsNone(dernier_retour(Calepinage.objects.get(pk=self.pivot.pk)))

    def test_precedente_modifiee_ou_supprimee_n_est_ni_ecrasee_ni_retenue(self):
        self._retenir(self.a)
        self._retenir(self.b)
        CalepinageVariante.objects.filter(pk=self.a.pk).update(roof_layout=_dessin(3))
        self.assertIn('a été modifiée depuis', ' '.join(self._possible()['avertissements']))
        self.assertIsNone(self._revenir(self.b)['retenue'])
        self.assertEqual(self._etat()[0]['zones'], _dessin(12)['zones'])
        self.a.refresh_from_db()
        self.assertEqual(self.a.roof_layout, _dessin(3))
        self._retenir(self.b)
        self._retenir(self.a)
        CalepinageVariante.objects.filter(pk=self.b.pk).delete()
        self.assertIn('a été supprimée depuis', ' '.join(self._possible()['avertissements']))

    def test_refus_nommes_sans_rien_ecrire(self):
        self._retenir(self.a)
        avant, versions = self._etat(), self._versions()
        with self.assertRaises(VarianteRefusee) as capture:
            self._revenir(self.b)
        self.assertEqual((capture.exception.champ, capture.exception.etat), ('retenue', True))
        self.pivot.versions.filter(resultat__has_key='avant_retenue').delete()
        restantes = self._versions()
        self.assertLess(len(restantes), len(versions))
        with self.assertRaises(VarianteRefusee) as capture:
            self._revenir(self.a)
        self.assertEqual((capture.exception.champ, capture.exception.etat), ('version', True))
        self.assertEqual((self._etat(), self._versions()), (avant, restantes))


class RetourFraicheurTest(TestCase):
    """R104-10 — une simulation à jour avant « Retenir » l'est de nouveau après le retour."""

    def test_la_simulation_redevient_a_jour(self):
        import copy
        from unittest import mock

        from apps.calepinage.services.comparaison import simulation_perimee_du_calepinage

        from .acal_livrables_helpers import calepinage_simule_reel, modifier_la_conception, patch_materiel

        # Aucun appel réseau : le service météo ne répond rien ici.
        meteo = mock.patch('apps.calepinage.services.temperatures_tmy._temperatures_du_client', return_value=None)
        meteo.start()
        self.addCleanup(meteo.stop)
        societe = Company.objects.create(nom='Retour frais', slug='retour-frais-r104')
        modele = calepinage_simule_reel()
        pivot = Calepinage.objects.create(
            company=societe, lead_id=Lead.objects.create(company=societe, nom='Toiture frais').pk, titre='Frais',
            roof_layout=copy.deepcopy(modele.roof_layout), resultat=copy.deepcopy(modele.resultat),
            layout_hash=modele.layout_hash or '', version_moteur=modele.version_moteur or '')
        autre = Calepinage(roof_layout=copy.deepcopy(modele.roof_layout))
        modifier_la_conception(autre)

        def perimee():
            return simulation_perimee_du_calepinage(Calepinage.objects.get(pk=pivot.pk))

        with patch_materiel():
            depart = Calepinage.objects.get(pk=pivot.pk).resultat
            self.assertFalse(perimee())
            variante = creer_variante(pivot, nom='Autre pose', roof_layout=autre.roof_layout)
            retenir_variante(variante)
            self.assertTrue(perimee())
            self.assertTrue(ne_plus_retenir(CalepinageVariante.objects.get(pk=variante.pk))['exacte'])
            self.assertFalse(perimee())
        self.assertEqual(Calepinage.objects.get(pk=pivot.pk).resultat, depart)


class DupliquerTest(BaseVariantes):
    def setUp(self):
        super().setUp()
        self.devis = Devis.objects.create(company=self.company,
                                          client=self.client_a,
                                          reference='DEV-202609-0030')
        self.pivot.devis = self.devis
        self.pivot.appel_offre_id = 55
        self.pivot.save()
        self.a = creer_variante(self.pivot, nom='Option A')
        self.b = creer_variante(self.pivot, nom='Option B',
                                roof_layout=LAYOUT, retenir=True)
        # ACAL187 (D-ACAL-12) — la source est OUVERTE sur ``lead_a`` : la
        # copie vise un AUTRE lead (du même client).
        self.lead_b = Lead.objects.create(company=self.company,
                                          nom='Toiture Maârif',
                                          client=self.client_a)

    def _dupliquer(self, **kwargs):
        return dupliquer(self.pivot, lead_id=self.lead_b.pk, **kwargs)

    def test_la_copie_ne_porte_ni_devis_ni_affaire(self):
        copie = self._dupliquer()
        self.assertIsNone(copie.devis_id)
        self.assertIsNone(copie.appel_offre_id)

    def test_la_copie_reste_dans_la_societe(self):
        copie = self._dupliquer()
        self.assertEqual(copie.company_id, self.company.pk)

    def test_la_copie_prend_la_cible_et_le_client_du_lead(self):
        copie = self._dupliquer()
        self.assertEqual(copie.client_id, self.client_a.pk)
        self.assertEqual(copie.lead_id, self.lead_b.pk)

    def test_la_copie_reprend_le_layout(self):
        from apps.ventes.services import layout_hash

        copie = self._dupliquer()
        # ACON11 — vers un AUTRE lead : la production de la source
        # (``result``) n'est jamais recopiée ; la conception l'est.
        attendu = {'zones': LAYOUT['zones']}
        self.assertEqual(copie.roof_layout, attendu)
        self.assertEqual(copie.layout_hash, layout_hash(attendu))

    def test_la_copie_repart_en_brouillon(self):
        self.pivot.statut = Calepinage.Statut.VALIDE
        self.pivot.save()
        copie = self._dupliquer()
        self.assertEqual(copie.statut, Calepinage.Statut.BROUILLON)

    def test_les_variantes_sont_recopiees_sans_retenue(self):
        # ACAL117 — une copie ne réquisitionne aucune option retenue : les
        # variantes suivent, NON retenues et sans résultat.
        copie = self._dupliquer()
        noms = list(copie.variantes.order_by('id')
                    .values_list('nom', flat=True))
        self.assertEqual(noms, ['Option A', 'Option B'])
        self.assertFalse(copie.variantes.filter(retenue=True).exists())

    def test_l_original_garde_ses_variantes(self):
        self._dupliquer()
        self.assertEqual(self.pivot.variantes.count(), 2)

    def test_titre_derive_de_l_original(self):
        copie = self._dupliquer()
        self.assertEqual(copie.titre, 'Toiture Atlas (copie)')

    def test_titre_explicite_respecte(self):
        copie = self._dupliquer(titre='Scénario batterie')
        self.assertEqual(copie.titre, 'Scénario batterie')

    def test_calepinage_non_enregistre_refuse(self):
        with self.assertRaises(VarianteRefusee) as capture:
            dupliquer(Calepinage(company=self.company, lead_id=1))
        self.assertEqual(capture.exception.champ, 'calepinage')


class SaisieIllisibleTest(SimpleTestCase):
    """ERR-ENF11-FUZZ-CALEPINAGE - U+0000 / demi-substitut / nom trop long :
    refus NOMMES (400), jamais une erreur SQL (500). Sans base."""

    def test_nom_avec_caractere_nul_ou_trop_long_refuse(self):
        from apps.calepinage.services.variantes import NOM_MAX, _nom_texte

        for nom in ('a' + chr(0), 'b' + chr(0xD800), 'x' * (NOM_MAX + 1)):
            with self.assertRaises(VarianteRefusee) as capture:
                _nom_texte(nom)
            self.assertEqual(capture.exception.champ, 'nom')
        self.assertEqual(_nom_texte(' ' + 'x' * NOM_MAX + ' '), 'x' * NOM_MAX)

    def test_titre_de_copie_tient_dans_la_colonne(self):
        # api-fuzz-full, lane w37 : titre de 200 caractères + « (copie) » = DataError.
        from types import SimpleNamespace

        from apps.calepinage.services.variantes import _titre_de_copie
        copie = _titre_de_copie(SimpleNamespace(titre='x' * 200))
        self.assertEqual(len(copie), 200)
        self.assertTrue(copie.endswith(' (copie)'))

    def test_conception_et_resultat_refusent_un_caractere_nul_imbrique(self):
        from apps.calepinage.services.variantes import (
            _sans_caractere_interdit,
        )

        _sans_caractere_interdit({'zones': [{'nom': 'ok'}]}, 'roof_layout')
        for valeur in ({'zones': [{'nom': 'a' + chr(0)}]},
                       {'k' + chr(0): 1}):
            with self.assertRaises(VarianteRefusee) as capture:
                _sans_caractere_interdit(valeur, 'roof_layout')
            self.assertEqual(capture.exception.champ, 'roof_layout')
