"""DC11 — provenance des valeurs énergie/toiture reprises du lead.

Les valeurs énergie/toiture recopiées dans ``Devis.etude_params`` portent une
estampille ``{source_lead_id, captured_at, valeurs}`` ; un changement du lead
APRÈS capture est détecté (bannière « valeurs du lead modifiées depuis »).
Multi-tenant : la détection est scopée société.
"""
from decimal import Decimal

from django.test import SimpleTestCase, TestCase

from authentication.models import Company
from apps.crm.models import Lead
from apps.crm import selectors


class TestLeadProvenance(TestCase):
    def setUp(self):
        self.company = Company.objects.get_or_create(
            slug='dc11-co', defaults={'nom': 'DC11 Co'})[0]
        self.other = Company.objects.create(slug='dc11-other', nom='Autre')
        self.lead = Lead.objects.create(
            company=self.company, nom='Prospect',
            facture_hiver=Decimal('1200'), facture_ete=Decimal('800'),
            ete_differente=True, type_toiture='tuiles', orientation='sud',
            surface_toiture_m2=Decimal('60'))

    def test_stamp_carries_source_lead_and_valeurs(self):
        stamp = selectors.lead_provenance_stamp(self.lead)
        self.assertEqual(stamp['source_lead_id'], self.lead.pk)
        self.assertIn('captured_at', stamp)
        self.assertEqual(stamp['valeurs']['facture_hiver'], '1200')
        self.assertEqual(stamp['valeurs']['facture_ete'], '800')
        self.assertEqual(stamp['valeurs']['ete_differente'], True)
        self.assertEqual(stamp['valeurs']['type_toiture'], 'tuiles')

    def test_stamp_none_without_lead(self):
        self.assertIsNone(selectors.lead_provenance_stamp(None))

    def test_no_change_returns_empty(self):
        stamp = selectors.lead_provenance_stamp(self.lead)
        self.assertEqual(
            selectors.lead_values_changed_since(stamp, company=self.company),
            [])

    def test_qjr587_valeurs_pilotes_detectees(self):
        """QJR587 (contrat QJR506) — taille, raccordement, ville de
        rattachement et pompage sont estampillés et leur dérive se voit."""
        import json
        from pathlib import Path
        contrat = json.loads((Path(__file__).resolve().parent
                              / 'contract_samples'
                              / 'lead_provenance_fields.json')
                             .read_text(encoding='utf-8'))
        self.assertEqual(set(selectors.LEAD_PROVENANCE_FIELDS),
                         set(contrat['exemple']['champs']))
        stamp = selectors.lead_provenance_stamp(self.lead)
        json.dumps(stamp)  # JSON-safe, clé étrangère comprise
        self.lead.taille_souhaitee_kwc = Decimal('6')
        self.lead.raccordement = 'triphase'
        self.lead.ville_reference = 'Casablanca'
        self.lead.pompe_hmt_m = Decimal('40')
        self.lead.save(update_fields=['taille_souhaitee_kwc', 'raccordement',
                                      'ville_reference', 'pompe_hmt_m'])
        changed = selectors.lead_values_changed_since(
            stamp, company=self.company)
        for champ in ('taille_souhaitee_kwc', 'raccordement',
                      'ville_reference', 'pompe_hmt_m'):
            self.assertIn(champ, changed)

    def test_qjr587_ancienne_estampille_sans_les_nouvelles_cles_ne_derive_pas(self):
        stamp = selectors.lead_provenance_stamp(self.lead)
        for cle in ('taille_souhaitee_kwc', 'ville', 'ville_reference'):
            stamp['valeurs'].pop(cle)
        self.lead.ville_reference = 'Casablanca'
        self.lead.save(update_fields=['ville_reference'])
        self.assertEqual(
            selectors.lead_values_changed_since(stamp, company=self.company),
            [])

    def test_acal1234_horaires_changes_apres_le_devis_sont_listes(self):
        """ACAL1234 — le devis C&I garde `etude_params.rythme` : un lead dont
        les horaires changent après l'estampille doit apparaître ; une
        estampille ancienne sans ces clés ne déclenche rien."""
        self.lead.regime_equipes = '1x8'
        self.lead.heure_debut = 8
        self.lead.heure_fin = 17
        self.lead.save(update_fields=['regime_equipes', 'heure_debut',
                                      'heure_fin'])
        stamp = selectors.lead_provenance_stamp(self.lead)
        ancienne = selectors.lead_provenance_stamp(self.lead)
        for cle in ('regime_equipes', 'heure_debut', 'heure_fin'):
            ancienne['valeurs'].pop(cle, None)
        self.lead.regime_equipes = '3x8'
        self.lead.heure_debut = 0
        self.lead.heure_fin = 24
        self.lead.save(update_fields=['regime_equipes', 'heure_debut',
                                      'heure_fin'])
        changed = selectors.lead_values_changed_since(
            stamp, company=self.company)
        for champ in ('regime_equipes', 'heure_debut', 'heure_fin'):
            self.assertIn(champ, changed)
        self.assertEqual(selectors.lead_values_changed_since(
            ancienne, company=self.company), [])

    def test_detects_changed_fields(self):
        stamp = selectors.lead_provenance_stamp(self.lead)
        self.lead.facture_hiver = Decimal('1500')
        self.lead.orientation = 'est'
        self.lead.save(update_fields=['facture_hiver', 'orientation'])
        changed = selectors.lead_values_changed_since(
            stamp, company=self.company)
        self.assertIn('facture_hiver', changed)
        self.assertIn('orientation', changed)
        self.assertNotIn('facture_ete', changed)

    def test_conso_mensuelle_kwh_est_estampillee_et_detectee(self):
        # ERR-QAC-PROVENANCE-CONSO-KWH — le champ pilote l'étude horaire.
        self.lead.conso_mensuelle_kwh = Decimal('400')
        self.lead.save(update_fields=['conso_mensuelle_kwh'])
        stamp = selectors.lead_provenance_stamp(self.lead)
        self.assertIn('conso_mensuelle_kwh', stamp['valeurs'])
        self.lead.conso_mensuelle_kwh = Decimal('650')
        self.lead.save(update_fields=['conso_mensuelle_kwh'])
        self.assertIn(
            'conso_mensuelle_kwh',
            selectors.lead_values_changed_since(stamp, company=self.company))

    def test_empty_stamp_no_false_alert(self):
        self.assertEqual(selectors.lead_values_changed_since(None), [])
        self.assertEqual(selectors.lead_values_changed_since({}), [])

    def test_scoped_to_company(self):
        # Un stamp d'un lead d'une autre société ne lève pas de fausse alerte
        # quand on filtre sur la société courante (lead introuvable → []).
        stamp = selectors.lead_provenance_stamp(self.lead)
        self.lead.facture_hiver = Decimal('9999')
        self.lead.save(update_fields=['facture_hiver'])
        self.assertEqual(
            selectors.lead_values_changed_since(stamp, company=self.other),
            [])


class LeCheminVivantDeLaProvenance(TestCase):
    """QJR106 (décision fondateur D6 du 29/08/2026) — LE CHEMIN VIVANT.

    Les six tests ci-dessus prouvaient les trois fonctions du sélecteur EN
    VASE CLOS : un grep du dépôt ne trouvait qu'elles et leurs définitions, et
    ``etude_params`` n'a jamais porté de clé de provenance. Ces tests-ci
    prouvent le BRANCHEMENT : ``pipeline`` estampille, le sérialiseur rend le
    verdict, et une dérive en cours n'est pas éteinte par un enregistrement.

    Lecture cross-app par ``selectors``/``services`` uniquement (jamais
    ``apps.ventes.models`` importé par ``apps.crm`` en production) : ces
    imports vivent DANS les tests, où ils décrivent le contrat inter-apps.
    """

    def setUp(self):
        from apps.crm.clients_identite import resolve_client_for_lead
        from apps.ventes.models import Devis

        self.company = Company.objects.get_or_create(
            slug='dc11-vivant', defaults={'nom': 'DC11 Vivant'})[0]
        self.lead = Lead.objects.create(
            company=self.company, nom='Prospect vivant',
            facture_hiver=Decimal('1200'), facture_ete=Decimal('800'),
            ete_differente=True, type_toiture='tuiles', orientation='sud',
            surface_toiture_m2=Decimal('60'))
        self.client_obj = resolve_client_for_lead(self.lead)
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-DC11-1',
            client=self.client_obj, lead=self.lead, statut='brouillon')

    def _intention(self, **extra):
        from apps.ventes.domain import pipeline

        champs = dict(origine=pipeline.ORIGINE_ECRAN, company=self.company)
        champs.update(extra)
        return pipeline.IntentionDevis(**champs)

    # ── L'ESTAMPILLE est POSÉE ───────────────────────────────────────────────

    def test_le_pipeline_estampille_un_devis_a_lead(self):
        from apps.ventes.domain import pipeline

        pipeline.estampiller_provenance(self.devis, self._intention())
        self.devis.refresh_from_db()
        stamp = self.devis.etude_params['provenance']
        self.assertEqual(stamp['source_lead_id'], self.lead.pk)
        self.assertIn('captured_at', stamp)
        # LA FORME EST str, LA VÉRIFICATION EST PAR VALEUR — et c'est le
        # contrat du sélecteur, pas une commodité de test. `crm.selectors.
        # _lead_provenance_valeurs` rend `str(v)` pour un Decimal (JSON-safe) :
        # la CHAÎNE obtenue dépend donc de l'exposant du Decimal qu'il a sous la
        # main, pas du champ. Un lead ENCORE EN MÉMOIRE porte le `Decimal
        # ('1200')` qu'on lui a passé → « 1200 » ; le MÊME lead relu de la base
        # porte `Decimal('1200.00')` (decimal_places appliqués) → « 1200.00 ».
        # Les deux sont la même somme. C'est précisément pourquoi
        # `lead_values_changed_since` compare par valeur (son `_norm`) et non
        # par texte — sans quoi chaque champ décimal INCHANGÉ lèverait une
        # fausse alerte. On assertit donc ici la MÊME chose que lui : le type
        # (JSON-safe) et la VALEUR.
        facture = stamp['valeurs']['facture_hiver']
        self.assertIsInstance(facture, str)
        self.assertEqual(Decimal(facture), self.lead.facture_hiver)

    def test_le_lead_de_l_intention_prime_sur_celui_du_devis(self):
        """À la CRÉATION le devis n'est pas encore rattaché : c'est
        l'intention qui porte le lead."""
        from apps.ventes.domain import pipeline
        from apps.ventes.models import Devis

        orphelin = Devis.objects.create(
            company=self.company, reference='DEV-DC11-2',
            client=self.client_obj, statut='brouillon')
        pipeline.estampiller_provenance(
            orphelin, self._intention(lead=self.lead))
        orphelin.refresh_from_db()
        self.assertEqual(
            orphelin.etude_params['provenance']['source_lead_id'],
            self.lead.pk)

    def test_un_devis_sans_lead_ni_lead_client_n_est_jamais_estampille(self):
        """QJR585 — sans lead lié ET sans lead sur son client, rien à
        estampiller (le résolveur ``lead_du_devis`` rend None)."""
        from apps.crm.models import Client
        from apps.ventes.domain import pipeline
        from apps.ventes.models import Devis

        client_seul = Client.objects.create(
            company=self.company, nom='Client sans lead')
        sans_lead = Devis.objects.create(
            company=self.company, reference='DEV-DC11-3',
            client=client_seul, statut='brouillon')
        self.assertIsNone(
            pipeline.estampiller_provenance(sans_lead, self._intention()))
        sans_lead.refresh_from_db()
        self.assertNotIn('provenance', sans_lead.etude_params or {})

    def test_un_devis_sans_lead_se_rabat_sur_le_lead_de_son_client(self):
        """QJR585 — repli PARTOUT : le devis client-sans-lead est estampillé
        sur le lead le plus récent de son client."""
        from apps.ventes.domain import pipeline
        from apps.ventes.models import Devis

        Lead.objects.filter(pk=self.lead.pk).update(client=self.client_obj)
        sans_lead = Devis.objects.create(
            company=self.company, reference='DEV-DC11-4',
            client=self.client_obj, statut='brouillon')
        pipeline.estampiller_provenance(sans_lead, self._intention())
        sans_lead.refresh_from_db()
        self.assertEqual(
            sans_lead.etude_params['provenance']['source_lead_id'],
            self.lead.pk)

    def test_derive_sur_a_pas_reestampillee_par_un_lead_b_plus_recent(self):
        """QJR585 — garde : devis SANS lead estampillé sur A, A dérive, un
        lead B plus récent apparaît sur le même client : le réenregistrement
        NE réestampille PAS sur B (la dérive de A reste visible)."""
        from apps.ventes.domain import pipeline
        from apps.ventes.models import Devis

        Lead.objects.filter(pk=self.lead.pk).update(client=self.client_obj)
        sans_lead = Devis.objects.create(
            company=self.company, reference='DEV-DC11-5',
            client=self.client_obj, statut='brouillon')
        pipeline.estampiller_provenance(
            sans_lead, self._intention(lead=self.lead))
        self.lead.facture_hiver = Decimal('1500')
        self.lead.save(update_fields=['facture_hiver'])
        Lead.objects.create(
            company=self.company, nom='Prospect B', client=self.client_obj,
            facture_hiver=Decimal('300'))
        sans_lead.refresh_from_db()
        self.assertIsNone(
            pipeline.estampiller_provenance(sans_lead, self._intention()))
        sans_lead.refresh_from_db()
        self.assertEqual(
            sans_lead.etude_params['provenance']['source_lead_id'],
            self.lead.pk)

    def test_l_estampille_ne_remplace_pas_le_reste_de_l_etude(self):
        """Écrivain unique (QJR62) : la fusion, jamais un remplacement."""
        from apps.ventes.domain import pipeline

        self.devis.etude_params = {'conso_annuelle': 9000}
        self.devis.save(update_fields=['etude_params'])
        pipeline.estampiller_provenance(self.devis, self._intention())
        self.devis.refresh_from_db()
        self.assertEqual(self.devis.etude_params['conso_annuelle'], 9000)
        self.assertIn('provenance', self.devis.etude_params)

    def test_une_derive_en_cours_n_est_pas_eteinte_par_un_enregistrement(self):
        """LE POINT DE LA FONCTIONNALITÉ. Si un simple ré-enregistrement
        réestampillait, la bannière s'éteindrait sans que personne n'ait
        regardé le lead — le devis resterait chiffré sur la facture d'AVANT.
        """
        from apps.ventes.domain import pipeline

        pipeline.estampiller_provenance(self.devis, self._intention())
        self.lead.facture_hiver = Decimal('1500')
        self.lead.save(update_fields=['facture_hiver'])

        self.assertIsNone(
            pipeline.estampiller_provenance(self.devis, self._intention()))
        self.devis.refresh_from_db()
        stamp = self.devis.etude_params['provenance']
        # Comparaison PAR VALEUR (voir la note de forme dans
        # `test_le_pipeline_estampille_un_devis_a_lead`) : l'estampille doit
        # porter la facture d'AVANT — 1200, jamais les 1500 qui viennent
        # d'être enregistrés sur le lead.
        self.assertEqual(Decimal(stamp['valeurs']['facture_hiver']),
                         Decimal('1200'))
        self.assertIn(
            'facture_hiver',
            selectors.lead_values_changed_since(stamp, company=self.company))

    def test_cad177_reenregistrer_sans_changement_garde_l_estampille(self):
        """CAD177 — même lead, aucune dérive : l'estampille en place est
        GARDÉE telle quelle (même `captured_at`). La réécrire changeait
        etude_params — et l'empreinte de l'étude C&I — à chaque
        enregistrement sans changement (CIQ334/CIQ346)."""
        from apps.ventes.domain import pipeline

        pipeline.estampiller_provenance(self.devis, self._intention())
        self.devis.refresh_from_db()
        avant = dict(self.devis.etude_params['provenance'])
        self.assertIsNone(
            pipeline.estampiller_provenance(self.devis, self._intention()))
        self.devis.refresh_from_db()
        self.assertEqual(self.devis.etude_params['provenance'], avant)

    def test_un_changement_de_lead_source_reestampille(self):
        from apps.ventes.domain import pipeline

        autre = Lead.objects.create(company=self.company, nom='Autre prospect',
                                    facture_hiver=Decimal('300'))
        pipeline.estampiller_provenance(self.devis, self._intention())
        pipeline.estampiller_provenance(self.devis,
                                        self._intention(lead=autre))
        self.devis.refresh_from_db()
        self.assertEqual(
            self.devis.etude_params['provenance']['source_lead_id'], autre.pk)

    # ── LE PIPELINE l'appelle vraiment ───────────────────────────────────────

    def test_le_mode_ecrire_du_pipeline_estampille(self):
        """Le geste d'enregistrement de l'écran (``atomic`` /
        ``replace-lines``) passe par ``appliquer(mode='ecrire')`` : c'est LÀ
        que la création et la mise à jour de l'écran sont estampillées."""
        from apps.ventes.domain import pipeline

        vrai = pipeline.ecrire_lignes
        pipeline.ecrire_lignes = lambda *a, **k: []
        try:
            pipeline.appliquer(self.devis, self._intention(
                mode=pipeline.MODE_ECRIRE, composition=[]))
        finally:
            pipeline.ecrire_lignes = vrai
        self.devis.refresh_from_db()
        self.assertEqual(
            self.devis.etude_params['provenance']['source_lead_id'],
            self.lead.pk)

    def test_l_etape_ecrire_etude_params_estampille(self):
        """Étape 6 du pipeline complet (créations auto / tunnel / 3D)."""
        from apps.ventes.domain import pipeline

        pipeline.ecrire_etude_params(
            self.devis, self._intention(lead=self.lead,
                                        origine=pipeline.ORIGINE_AUTO), [])
        self.devis.refresh_from_db()
        self.assertEqual(
            self.devis.etude_params['provenance']['source_lead_id'],
            self.lead.pk)

    # ── LE CANAL DE LA BANNIÈRE ──────────────────────────────────────────────

    def test_le_serializer_rend_les_champs_du_lead_qui_ont_bouge(self):
        from apps.ventes.domain import pipeline
        from apps.ventes.serializers import DevisSerializer

        pipeline.estampiller_provenance(self.devis, self._intention())
        self.lead.facture_hiver = Decimal('1500')
        self.lead.orientation = 'est'
        self.lead.save(update_fields=['facture_hiver', 'orientation'])
        self.devis.refresh_from_db()

        champs = DevisSerializer(self.devis).data['lead_valeurs_modifiees']
        self.assertIn('facture_hiver', champs)
        self.assertIn('orientation', champs)
        self.assertNotIn('facture_ete', champs)

    def test_acal1234_le_canal_liste_les_horaires_changes_et_relire_donne_la_meme_liste(self):
        """ACAL1234 — `lead_valeurs_modifiees` liste régime, début, fin changés ; relire ⇒ même liste."""
        from apps.ventes.domain import pipeline
        from apps.ventes.models import Devis
        from apps.ventes.serializers import DevisSerializer

        self.lead.regime_equipes, self.lead.heure_debut, self.lead.heure_fin = '1x8', 8, 17
        self.lead.save(update_fields=['regime_equipes', 'heure_debut', 'heure_fin'])
        pipeline.estampiller_provenance(self.devis, self._intention())
        self.lead.regime_equipes, self.lead.heure_debut, self.lead.heure_fin = '3x8', 0, 24
        self.lead.save(update_fields=['regime_equipes', 'heure_debut', 'heure_fin'])
        self.devis.refresh_from_db()

        champs = DevisSerializer(self.devis).data['lead_valeurs_modifiees']
        for champ in ('regime_equipes', 'heure_debut', 'heure_fin'):
            self.assertIn(champ, champs)
        relu = DevisSerializer(Devis.objects.get(pk=self.devis.pk)).data['lead_valeurs_modifiees']
        self.assertEqual(relu, champs)

    def test_le_serializer_ne_crie_pas_quand_rien_n_a_bouge(self):
        from apps.ventes.domain import pipeline
        from apps.ventes.serializers import DevisSerializer

        pipeline.estampiller_provenance(self.devis, self._intention())
        self.devis.refresh_from_db()
        self.assertEqual(
            DevisSerializer(self.devis).data['lead_valeurs_modifiees'], [])

    def test_sans_estampille_le_serializer_ne_dit_rien(self):
        from apps.ventes.serializers import DevisSerializer

        self.assertIsNone(
            DevisSerializer(self.devis).data['lead_valeurs_modifiees'])

    def test_la_liste_ne_paie_pas_la_detection(self):
        """NTCPQ21 — la détection coûte une lecture du lead PAR devis : elle
        n'est calculée que sur le DÉTAIL, jamais sur une page de liste."""
        from apps.ventes.domain import pipeline
        from apps.ventes.models import Devis
        from apps.ventes.serializers import DevisSerializer

        pipeline.estampiller_provenance(self.devis, self._intention())
        self.lead.facture_hiver = Decimal('1500')
        self.lead.save(update_fields=['facture_hiver'])
        page = DevisSerializer(
            Devis.objects.filter(pk=self.devis.pk), many=True).data
        self.assertIsNone(page[0]['lead_valeurs_modifiees'])


class TestGardeProvenanceQJR234(SimpleTestCase):
    """QJR234 — un champ énergie/toit du lead ne peut plus disparaître en silence.

    Le défaut fermé ici : ``LEAD_PROVENANCE_FIELDS`` est une liste écrite à la
    main. Une valeur énergie/toiture ajoutée à ``crm.Lead`` et oubliée dedans
    sortait de la bannière « valeurs du lead modifiées depuis » SANS QUE RIEN
    NE LE DISE — ni test, ni garde.

    Aucune base de données : la garde ne lit que des NOMS de champs, et
    ``lead_provenance_omissions(champs=…)`` accepte la liste — ce qui permet de
    simuler l'ajout d'un champ au modèle sans migration.
    """

    def test_le_modele_REEL_ne_produit_aucune_omission(self):
        self.assertEqual(selectors.lead_provenance_omissions(), [])

    def test_les_champs_declares_existent_bien_sur_le_modele(self):
        noms = {f.name for f in Lead._meta.get_fields()
                if getattr(f, 'concrete', False)}
        for champ in selectors.LEAD_PROVENANCE_FIELDS:
            self.assertIn(champ, noms, champ)

    def test_les_champs_declares_sont_bien_vus_comme_energie_toit(self):
        # Si un marqueur disparaissait, la garde cesserait de surveiller la
        # famille correspondante SANS rien dire — le mode de panne exact.
        energie = selectors.lead_provenance_champs_energie_toit()
        from apps.crm.fiche_selectors import LEAD_PROVENANCE_FIELDS_PRO
        for champ in selectors.LEAD_PROVENANCE_FIELDS:
            if champ in LEAD_PROVENANCE_FIELDS_PRO:
                continue
            self.assertIn(champ, energie, champ)

    def test_un_champ_energie_AJOUTE_et_non_declare_ROUGIT(self):
        # LE négatif de QJR234, exécuté : on simule l'ajout de
        # `facture_printemps` au modèle sans toucher à la liste.
        constats = selectors.lead_provenance_omissions(
            self._champs() + ['facture_printemps'])
        self.assertEqual([c[0] for c in constats], ['facture_printemps'])
        self.assertIn('facture_printemps', constats[0][1])
        self.assertIn('valeurs du lead modifiées depuis', constats[0][1])
        self.assertIn('AVEC SA RAISON', constats[0][1])

    def test_un_champ_declare_qui_DISPARAIT_du_modele_rougit(self):
        constats = selectors.lead_provenance_omissions(
            [c for c in self._champs() if c != 'gps_lng'])
        self.assertEqual([c[0] for c in constats], ['gps_lng'])
        self.assertIn('fantôme', constats[0][1])

    def test_une_EXCLUSION_perimee_rougit(self):
        # QJR587 — le CV de la pompe (`pompe_actuelle_cv`, AGR401) est
        # ESTAMPILLÉ, et AGR404 estampille aussi `pompe_alim_actuelle` :
        # l'exclusion témoin est `ombrage_notes` (toujours exclue, avec sa
        # raison).
        constats = selectors.lead_provenance_omissions(
            [c for c in self._champs() if c != 'ombrage_notes'])
        self.assertEqual([c[0] for c in constats], ['ombrage_notes'])
        self.assertIn('périmée', constats[0][1])

    def test_qjr587_un_champ_ville_non_declare_ROUGIT(self):
        # Le marqueur « ville » surveille la famille : un champ ville ajouté
        # au modèle sans déclaration rougit.
        constats = selectors.lead_provenance_omissions(
            self._champs() + ['ville_x'])
        self.assertEqual([c[0] for c in constats], ['ville_x'])

    def test_une_exclusion_DECLAREE_ne_rougit_pas(self):
        # Contrôle positif : `occupation_jour` porte bien un marqueur — il est
        # donc surveillé, et ne passe QUE parce que sa raison est ÉCRITE.
        self.assertIn('occupation_jour',
                      selectors.lead_provenance_champs_energie_toit())
        self.assertIn('occupation_jour', selectors.LEAD_PROVENANCE_EXCLUSIONS)
        self.assertEqual(selectors.lead_provenance_omissions(), [])

    def test_chaque_exclusion_porte_une_raison_ECRITE(self):
        # « une exclusion volontaire s'écrit dans la garde avec sa raison,
        # jamais par omission » : une raison vide serait une omission déguisée.
        self.assertTrue(selectors.LEAD_PROVENANCE_EXCLUSIONS)
        for champ, raison in selectors.LEAD_PROVENANCE_EXCLUSIONS.items():
            self.assertTrue(isinstance(raison, str) and len(raison) > 40,
                            f"{champ} : exclusion sans raison écrite")

    def test_aucun_champ_n_est_a_la_fois_declare_ET_exclu(self):
        self.assertEqual(
            set(selectors.LEAD_PROVENANCE_FIELDS)
            & set(selectors.LEAD_PROVENANCE_EXCLUSIONS), set())

    @staticmethod
    def _champs():
        return [f.name for f in Lead._meta.get_fields()
                if getattr(f, 'concrete', False)]
