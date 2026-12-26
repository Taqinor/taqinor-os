"""SPL115 — ``FicheTechniqueSerializer`` déplacé tel quel depuis
``serializers.py`` (move only). Même app : aucun ré-export, les appelants
importent ce module."""
import re

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import models
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.records.storage import AttachmentSerializerMixin, attachment_url
from core.champs_stricts import MOTIF_SANS_NUL, ChaineStricte, IdInconnu404Mixin
from core.serializers import CompanyScopedRelationsMixin

# Import DIRECT du module du modèle (pas la façade ``.models``) : sans cycle
# (``models_fiche_technique`` n'importe rien de stock), et c'est ce que lit
# ``scripts/check_api_shapes.py`` pour garder les ``choices`` de la fiche
# (type_fiche, bat_chimie) dans docs/api-contracts.md — son résolveur ne
# suit pas les ré-exports de façade (deux classes ``FicheTechnique``).
from .models_fiche_technique import (
    FicheTechnique, valider_courbe_irradiance, valider_courbe_rendement_onduleur)
from .utils.params import UniciteEn409Mixin

# Refus d'ÉTAT (règle croisée ou relue sur l'instance, que le schéma ne dit pas) :
# erreur de champ ici (``is_valid`` reste un dict), 409 à l'API (vue).
CODE_REFUS_ETAT = 'refus_etat'


class FichierFacultatifField(serializers.FileField):
    """``FileField`` qui lit ``""`` comme « aucun fichier » (``None``).

    Un corps JSON ne peut pas porter de fichier : ``"pdf": ""`` est la seule
    forme d'« absence » qu'un client JSON (ou un formulaire vidé) sait écrire.
    DRF le refusait (« La donnée soumise n'est pas un fichier ») alors que
    ``AttachmentSerializerMixin`` traite déjà ``None``/``''`` comme « pas de
    pièce jointe » ; une VRAIE donnée non vide qui n'est pas un fichier reste
    refusée en 400."""

    def validate_empty_values(self, data):
        if isinstance(data, str) and data == '' and self.allow_null:
            return (True, None)
        return super().validate_empty_values(data)


@extend_schema_field({
    'type': 'object', 'nullable': True, 'additionalProperties': False,
    'description': 'Provenance de la masse : {"document", "date", "page"} '
                   '(vide ou null = non publiée).',
    'properties': {
        'document': {'type': 'string', 'pattern': MOTIF_SANS_NUL},
        'date': {'type': 'string', 'format': 'date', 'nullable': True},
        'page': {'type': 'integer', 'nullable': True},
    },
})
class NoticeStructure(serializers.JSONField):
    """api-fuzz stock (vague 8, rerun) — ``struct_notice`` publié avec la forme
    exacte qu'exige ``validate_struct_notice`` (objet {document, date, page},
    rien d'autre) : un JSON quelconque était « conforme » puis refusé 400."""


# ── api-fuzz stock (vague 8, 3e passe) — chaque champ JSON libre de la fiche
# publie la forme EXACTE que le serveur accepte (et le serveur refuse 400 tout
# ce que le schéma refuse) : un corps conforme n'échoue plus que sur un état
# (doublon de produit → 409, courbe dont l'abscisse recule → 409). ``lim_phases``
# est déjà publié (``schema_contraintes.PHASES_LIMITEUR``).

#: Bornes publiées d'une valeur de courbe (W/m², %, V) — au-delà, ``float()``
#: du validateur modèle débordait (500) sur un entier JSON géant.
BORNE_COURBE = 100000
_NOMBRE_COURBE = {'type': 'number', 'minimum': 0, 'maximum': BORNE_COURBE}


def _schema_courbe(requises, facultatives=()):
    proprietes = {cle: dict(_NOMBRE_COURBE) for cle in requises}
    proprietes.update({cle: {**_NOMBRE_COURBE, 'nullable': True}
                       for cle in facultatives})
    return {'type': 'array', 'nullable': True, 'minItems': 1, 'items': {
        'type': 'object', 'additionalProperties': False,
        'required': list(requises), 'properties': proprietes}}


#: (champ, clés requises, clés facultatives, validateur modèle) — UNE source
#: pour le schéma publié et pour le contrôle de forme du sérialiseur.
COURBES = {
    'rendement_par_irradiance': (('w_m2', 'rendement_relatif_pct'), (),
                                 valider_courbe_irradiance),
    'ond_courbe_rendement': (('charge_pct', 'rendement_pct'), ('tension_v',),
                             valider_courbe_rendement_onduleur),
}


@extend_schema_field(_schema_courbe(*COURBES['rendement_par_irradiance'][:2]))
class CourbeIrradiance(serializers.JSONField):
    """Courbe ``[{w_m2, rendement_relatif_pct}, …]`` (ou null)."""


@extend_schema_field(_schema_courbe(*COURBES['ond_courbe_rendement'][:2]))
class CourbeRendementOnduleur(serializers.JSONField):
    """Courbe ``[{charge_pct, rendement_pct, tension_v?}, …]`` (ou null)."""


@extend_schema_field({'type': 'array', 'nullable': True,
                      'items': {'type': 'string', 'pattern': MOTIF_SANS_NUL}})
class ListeDeTextes(serializers.JSONField):
    """Liste de textes (compteurs compatibles, marques) ; null = liste vide."""


#: Date de notice telle que publiée (``format: date``) : AAAA-MM-JJ strict —
#: ``date.fromisoformat`` lit aussi ``20260102`` ou ``2026-W01-1``.
_DATE_ISO = re.compile(r'\d{4}-\d{2}-\d{2}', re.ASCII)


class FicheTechniqueSerializer(IdInconnu404Mixin,
                               UniciteEn409Mixin,
                               AttachmentSerializerMixin,
                               CompanyScopedRelationsMixin,
                               serializers.ModelSerializer):
    """DC35 — datasheet rattachée à un produit. Expose en LECTURE quelques
    champs du produit (marque/garantie/nom) pour éviter au front de re-saisir
    ou re-stocker l'identité : elle vit sur ``Produit`` et n'est jamais copiée
    sur la fiche.

    AUD835 — le PDF constructeur part dans MinIO (``records.storage``) : ``pdf``
    est l'entrée d'upload (écriture seule), ``pdf_url`` l'URL présignée de
    relecture (``None`` pour une fiche antérieure à la bascule)."""
    attachment_fields = ('pdf',)

    # api-fuzz stock B : un texte JSON sans caractère nul (motif publié) —
    # DRF refusait « \u0000 » en 400 alors que le schéma l'autorisait.
    serializer_field_mapping = {
        **serializers.ModelSerializer.serializer_field_mapping,
        models.CharField: ChaineStricte,
        models.TextField: ChaineStricte,
    }
    rendement_par_irradiance = CourbeIrradiance(
        required=False, allow_null=True,
        help_text=FicheTechnique._meta.get_field('rendement_par_irradiance').help_text)
    ond_courbe_rendement = CourbeRendementOnduleur(
        required=False, allow_null=True,
        help_text=FicheTechnique._meta.get_field('ond_courbe_rendement').help_text)
    ond_compteurs_compatibles = ListeDeTextes(
        required=False, allow_null=True,
        help_text='Onduleur — modèles de compteur compatibles publiés.')
    lim_marques = ListeDeTextes(
        required=False, allow_null=True,
        help_text="Limiteur — marques d'onduleur compatibles.")
    log_marques = ListeDeTextes(
        required=False, allow_null=True, help_text='Logger — marques supervisées.')
    struct_notice = NoticeStructure(
        required=False, allow_null=True,
        help_text='Provenance de la masse : {"document": "", "date": null, '
                  '"page": null}.')

    pdf = FichierFacultatifField(
        write_only=True, required=False, allow_null=True)
    pdf_url = serializers.SerializerMethodField()
    produit_nom = serializers.CharField(source='produit.nom', read_only=True)
    produit_marque = serializers.CharField(
        source='produit.marque', read_only=True, allow_null=True)
    produit_garantie = serializers.CharField(
        source='produit.garantie', read_only=True, allow_null=True)

    class Meta:
        model = FicheTechnique
        fields = [
            'id', 'produit', 'produit_nom', 'produit_marque',
            'produit_garantie', 'pmax_wc', 'voc_v', 'isc_a', 'vmp_v', 'imp_a',
            'rendement_pct',
            # PV5 — type + blocs module/onduleur/batterie (tous optionnels).
            'type_fiche',
            'longueur_mm', 'largeur_mm', 'epaisseur_mm', 'poids_kg',
            'techno_cellule', 'bifacial',
            'temp_coeff_voc_pct_c', 'temp_coeff_pmax_pct_c',
            # CAL111 — modèle thermique NOCT / Uc-Uv (optionnels).
            'noct_c', 'uc_w_m2k', 'uv_w_m3sk',
            # CALX355 — facteur de bifacialité (CAL112) : en base et lu par
            # specs_for_produit, mais jamais exposé ici — une saisie du
            # formulaire produit aurait été ignorée en silence.
            'bifacialite_pct',
            'ond_n_mppt', 'ond_mppt_v_min', 'ond_mppt_v_max', 'ond_v_max_abs',
            'ond_i_max_mppt_a', 'ond_ac_kw', 'ond_phases',
            'ond_rendement_euro_pct',
            # PVOND-H (2026-08-19) — tension de démarrage, Isc max par MPPT,
            # plage de tension batterie : le moteur électrique les sait déjà
            # lire (core.electrique.types.SpecOnduleur), elles n'avaient
            # simplement aucun champ pour les porter jusqu'ici.
            'ond_v_demarrage_v', 'ond_isc_max_mppt_a',
            'ond_bat_aucune', 'ond_bat_v_min', 'ond_bat_v_max',
            # L-DECH (2026-08-24) — les deux bornes du PORT batterie de
            # l'hybride, et la décharge PAR PACK côté batterie : le moteur
            # horaire borne le chemin batterie par le plus petit des deux.
            'ond_bat_max_charge_kw', 'ond_bat_max_decharge_kw',
            'bat_kwh_nominal', 'bat_kwh_usable', 'bat_dod_pct',
            'bat_v_nominal', 'bat_max_charge_kw', 'bat_max_decharge_kw',
            # BATHOMO (2026-08-26) — plafond fondateur du nombre de modules
            # identiques par banque (vide = illimité).
            'bat_max_modules_par_banc',
            # CALX60 (2026-09-21) — tout ce que la chaîne de pertes et
            # l'électrique lisent : la courbe de faible éclairement et la
            # tolérance du module, la courbe η(P) / la veille de l'onduleur,
            # la SORTIE de l'optimiseur / du micro-onduleur, le C-rate et la
            # plage de température du pack. Tous optionnels : une fiche
            # ancienne les rend tous vides, et l'étape qui les lit s'omet en
            # nommant le champ plutôt que de forfaitiser.
            'rendement_par_irradiance', 'tolerance_pmax_min_pct',
            'tolerance_pmax_max_pct',
            'ond_courbe_rendement', 'ond_rendement_max_pct',
            'ond_rendement_cec_pct', 'ond_conso_nuit_w',
            # Fondateur 17/11/2026 — puissance PV maximale raccordable (kWc) :
            # « Max. PV access power » (Deye hybride) / « Recommended max. PV
            # power » (Huawei) — la borne panneaux ; jamais une puissance
            # nominale.
            'ond_dc_max_kwc', 'ond_prot_dc_integrees_v',
            'bat_c_rate_charge', 'bat_c_rate_decharge', 'bat_chimie',
            'bat_temp_min_c', 'bat_temp_max_c',
            # HT24 (24/11/2026) — grappe en série d'un pack haute tension et
            # port batterie de l'hybride (vide = non publié).
            'bat_serie_min_modules', 'bat_serie_max_modules', 'bat_v_module',
            'bat_grappes_max_parallele', 'ond_bat_nb_entrees', 'ond_max_parallele',
            'ond_bat_i_max_a',
            'opt_ac_kw', 'opt_ac_tension_v', 'opt_ac_i_max_a',
            'opt_ac_unites_max_par_branche', 'opt_v_out_nominal_v',
            'opt_v_out_min', 'opt_v_out_max', 'opt_i_out_max_a',
            'opt_pmax_out_w', 'opt_modules_max_par_chaine',
            # AGR101 — fiches pompe / variateur de pompage (valeurs constructeur ;
            # vide = non publié).
            'pompe_i_nominal_a', 'pompe_diametre_ext_mm', 'pompe_nb_etages',
            'pompe_immersion_min_m', 'pompe_rendement_pct',
            'pompe_q_nominal_m3h', 'pompe_hmt_nominale_m',
            'var_voc_reco_min_v', 'var_voc_reco_max_v', 'var_v_sortie_v',
            'var_i_sortie_nominal_a', 'var_protection_marche_a_sec',
            'var_rendement_mppt_pct', 'var_bus_dc_redresse_v',
            # CIQ101 — fiches C&I (contrat produit_ci.json ; vide = non
            # publié, jamais un défaut).
            'ond_limitation_export', 'ond_compteurs_compatibles',
            'ond_relais_decouplage', 'ond_cos_phi_min', 'ond_cos_phi_max',
            'lim_mode', 'lim_i_max_a', 'lim_onduleurs_max', 'lim_marques',
            'lim_phases',
            # R3.5 / R3.6 (fondateur, 28/10/2026) — calibre du comptage et
            # nature du produit de supervision (dongle | logger).
            'lim_calibre_a', 'log_type',
            'log_onduleurs_max', 'log_marques',
            'prot_type', 'prot_cote', 'prot_calibre_a',
            'prot_pouvoir_coupure_ka', 'prot_poles', 'prot_tension_v',
            'cable_cote', 'cable_section_mm2', 'cable_ame',
            'struct_type_pose', 'struct_masse_kg_m2', 'struct_notice',
            # ACAL567 — zone de serrage fabricant du module (sourcée).
            'serrage_min_mm', 'serrage_max_mm', 'serrage_source',
            # ACAL659 — champs lus par les modèles électriques (optionnels).
            'cellules_serie', 'temp_coeff_isc_pct_c',
            'ond_pnom_reduite_debut_c', 'ond_pnom_pente_pct_c',
            'ond_mppt_independants', 'opt_onduleurs_compatibles',
            'sous_chaines_par_module',  # ACAL720
            # ACAL1600 — lus par la cascade (vieillissement, optimiseur), le
            # rapport et « fiches incomplètes » : un PATCH était ignoré en
            # silence. Bornes = celles du modèle (max_digits), aucune autre.
            'degradation_annuelle_pct', 'degradation_annee1_pct',
            'garantie_pct_a_10_ans', 'garantie_pct_a_25_ans',
            'opt_pmax_in_w', 'opt_v_in_min', 'opt_v_in_max', 'opt_i_in_max_a',
            'opt_rendement_pct', 'opt_modules_par_optimiseur',
            'pdf', 'pdf_url', 'pdf_filename', 'pdf_size', 'pdf_mime',
            'date_creation', 'date_mise_a_jour',
        ]
        # company is force-assigned in perform_create — never from the body.
        read_only_fields = [
            'company', 'date_creation', 'date_mise_a_jour',
            'pdf_filename', 'pdf_size', 'pdf_mime',
        ]
        # Les `validate_<champ>` ci-dessous lisent déjà `None` comme « vide »
        # (liste vide / notice vide) : la colonne reste non nulle, c'est le
        # validateur qui normalise. Sans `allow_null`, DRF refusait ce que le
        # code accepte (api-fuzz #997).
        extra_kwargs = {
        }

    @extend_schema_field(serializers.URLField(allow_null=True))
    def get_pdf_url(self, obj):
        return attachment_url(obj, 'pdf')

    def validate_produit(self, value):
        """Le produit doit appartenir à la société du demandeur (anti
        cross-tenant)."""
        request = self.context.get('request')
        company = getattr(getattr(request, 'user', None), 'company', None)
        if company is not None and value.company_id != company.id:
            raise serializers.ValidationError(
                'Produit hors de votre entreprise.')
        return value

    # ── CIQ101 — fiches C&I ──────────────────────────────────────────────
    @staticmethod
    def _liste_de_textes(champ, value):
        if value is None:
            return []
        if not isinstance(value, list) or not all(
                isinstance(v, str) and chr(0) not in v for v in value):
            raise serializers.ValidationError(
                f"`{champ}` doit être une liste de textes (sans caractère nul).")
        return [v.strip() for v in value if v.strip()]

    def validate_ond_compteurs_compatibles(self, value):
        return self._liste_de_textes('ond_compteurs_compatibles', value)

    def validate_lim_marques(self, value):
        return self._liste_de_textes('lim_marques', value)

    def validate_log_marques(self, value):
        return self._liste_de_textes('log_marques', value)

    @staticmethod
    def _courbe(champ, value):
        """Forme publiée (``COURBES``) contrôlée ici → 400 ; la seule règle
        que le schéma ne sait pas dire (abscisse strictement croissante, par
        série) reste au validateur modèle → refus 409 nommé."""
        if value is None:
            return None
        requises, facultatives, validateur = COURBES[champ]

        def nombre(v):
            return (isinstance(v, (int, float)) and not isinstance(v, bool)
                    and 0 <= v <= BORNE_COURBE)

        if not isinstance(value, list) or not value or not all(
                isinstance(p, dict) and set(requises) <= set(p)
                and set(p) <= set(requises) | set(facultatives)
                and all(nombre(p[c]) for c in requises)
                and all(p.get(c) is None or nombre(p[c]) for c in facultatives)
                for p in value):
            cles = ', '.join(list(requises) + [f'{c}?' for c in facultatives])
            raise serializers.ValidationError(
                f'`{champ}` : liste non vide de points {{{cles}}} '
                f'(nombres de 0 à {BORNE_COURBE}), ou null.')
        try:
            validateur(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages, code=CODE_REFUS_ETAT)
        return value

    def validate_rendement_par_irradiance(self, value):
        return self._courbe('rendement_par_irradiance', value)

    def validate_ond_courbe_rendement(self, value):
        return self._courbe('ond_courbe_rendement', value)

    def validate_lim_phases(self, value):
        if value is not None and value not in (1, 3):
            raise serializers.ValidationError(
                '`lim_phases` vaut 1 ou 3 (ou vide = non publié).')
        return value

    def validate_struct_notice(self, value):
        """Normalise en ``{document, date, page}`` ; vide = non publiée."""
        if value in (None, {}):
            return {'document': '', 'date': None, 'page': None}
        if not isinstance(value, dict):
            raise serializers.ValidationError(
                '`struct_notice` doit être un objet '
                '{"document": ..., "date": ..., "page": ...}.')
        inconnues = set(value) - {'document', 'date', 'page'}
        if inconnues:
            raise serializers.ValidationError(
                "`struct_notice` n'accepte que `document`, `date` et `page` "
                f"(reçu en trop : {', '.join(sorted(inconnues))}).")
        document = value.get('document', '')
        if not isinstance(document, str) or chr(0) in document:
            raise serializers.ValidationError(
                '`struct_notice.document` doit être un texte (sans caractère nul).')
        date = value.get('date')
        if date is not None:
            import datetime
            try:
                if not isinstance(date, str) or not _DATE_ISO.fullmatch(date):
                    raise ValueError(date)
                datetime.date.fromisoformat(date)
            except ValueError:
                raise serializers.ValidationError(
                    '`struct_notice.date` doit être une date ISO '
                    '(AAAA-MM-JJ).')
            date = str(date)
        page = value.get('page')
        if page is not None and (isinstance(page, bool) or not isinstance(page, int)):
            raise serializers.ValidationError(
                '`struct_notice.page` doit être un entier.')
        return {'document': document.strip(), 'date': date, 'page': page}

    def validate(self, attrs):
        attrs = super().validate(attrs)
        # Une masse de structure sans notice (document vide) est refusée : une
        # charge de toit non sourcée ne se défend pas devant un bureau de
        # contrôle (contrat produit_ci.json, fiches.structure.regle).
        inst = self.instance
        masse = attrs.get('struct_masse_kg_m2',
                          getattr(inst, 'struct_masse_kg_m2', None))
        notice = attrs.get('struct_notice',
                           getattr(inst, 'struct_notice', None)) or {}
        if masse is not None and not (notice.get('document') or '').strip():
            # Règle croisée (masse ↔ notice, relue sur l'instance en PATCH)
            # que le schéma ne dit pas : 409, plus un 400 sur un corps conforme.
            raise serializers.ValidationError({
                'struct_notice': (
                    'Masse de structure saisie sans notice : renseignez le '
                    'document fabricant (`struct_notice.document`).')}, code=CODE_REFUS_ETAT)
        self._valider_zone_serrage(attrs, inst)
        return attrs

    @staticmethod
    def _valider_zone_serrage(attrs, inst):
        """ACAL567 — zone de serrage : deux bornes ensemble, min ≤ max, et une
        source (relues sur l'instance en PATCH) ; refus 409 nommant le champ."""
        def lu(champ, defaut=None):
            return attrs.get(champ, getattr(inst, champ, defaut))
        mini, maxi = lu('serrage_min_mm'), lu('serrage_max_mm')
        source = (lu('serrage_source', '') or '').strip()
        refus = None
        if mini is not None and maxi is None:
            refus = ('serrage_max_mm', 'Zone de serrage incomplète : '
                     'renseignez aussi le maximum (mm).')
        elif maxi is not None and mini is None:
            refus = ('serrage_min_mm', 'Zone de serrage incomplète : '
                     'renseignez aussi le minimum (mm).')
        elif mini is not None and mini > maxi:
            refus = ('serrage_min_mm', 'Zone de serrage : le minimum '
                     'dépasse le maximum.')
        elif mini is not None and not source:
            refus = ('serrage_source', 'Zone de serrage saisie sans source : '
                     'renseignez la notice fabricant.')
        if refus:
            raise serializers.ValidationError(
                {refus[0]: refus[1]}, code=CODE_REFUS_ETAT)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if 'struct_notice' in data:
            src = data['struct_notice'] or {}
            data['struct_notice'] = {
                'document': src.get('document') or '',
                'date': src.get('date') or None,
                'page': src.get('page'),
            }
        for cle in ('ond_compteurs_compatibles', 'lim_marques',
                    'log_marques'):
            if cle in data and data[cle] is None:
                data[cle] = []
        return data
