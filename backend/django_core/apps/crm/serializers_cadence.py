"""SPL74 — sérialiseurs de la cadence de relance (RelanceEtapeSerializer,
MessageTemplateSerializer), déplacés de ``serializers.py`` à l'identique
(move only). Dépendance à sens unique : ce module importe ``.serializers``,
jamais l'inverse.
"""
from functools import partial

from drf_spectacular.utils import extend_schema_field, inline_serializer
from rest_framework import serializers

from . import file_suivi, lecture_touches
from .champs_api import MAPPING_TEXTE_STRICT, CorpsGabarit
from .models import MessageTemplate, RelanceEtape
from .serializers import nom_affichable_lead, nom_affichable_responsable
from .serializers_communs import pii_masquee_pour


class RelanceEtapeSerializer(serializers.ModelSerializer):
    """RELANCE FOUNDATION — étape du plan de relance structuré d'un lead, pour
    le panneau « Relances du jour ». Plate (jamais de sérialiseur Lead
    imbriqué) — même convention que ``LeadActivitySerializer`` ci-dessus."""

    lead_nom = serializers.SerializerMethodField()
    lead_owner_nom = serializers.SerializerMethodField()
    lead_telephone = serializers.SerializerMethodField()
    lead_whatsapp = serializers.SerializerMethodField()
    # CAD176 — MÊME masquage PII que `lead_telephone`/`lead_whatsapp` : sans
    # cette adresse, le seul barreau e-mail de la cadence (CAD86) ne pouvait
    # jamais dire à QUI le texte rendu s'adresse.
    lead_email = serializers.SerializerMethodField()
    lead_langue = serializers.SerializerMethodField()
    lead_score = serializers.SerializerMethodField()
    lead_priorite = serializers.SerializerMethodField()
    # AGR531 (contrat `relance_etape_v2.json`, AGR500) — le segment du lead
    # (`type_installation`, '' si non renseigné). Lecture seule : il ne sert
    # qu'aux CONSIGNES d'écran, jamais au rythme de la cadence.
    lead_segment = serializers.SerializerMethodField()
    # L5S-293 (contrat `relance_etape_v2.json`, additif) — l'étape de la fiche
    # dans le parcours de vente : la CLÉ de `STAGES.py`, jamais un libellé.
    lead_stage = serializers.SerializerMethodField()
    # 17/11/2026 (contrat `relance_etape_v2.json`, additif) — le lead a-t-il
    # déjà reçu un devis ? Lu par la table du parcours (contexte `sans_devis`) :
    # sur le débrief d'une visite faite AVANT tout devis, les réponses de devis
    # (question de prix, devis modifié, décision à plusieurs) n'ont pas de sens.
    lead_devis_envoye = serializers.SerializerMethodField()
    # CADV118 (contrat `relance_etape_v2.json`, bloc
    # `ajout_cadv117_frein_decision`) — vrai sur la seule touche d'appel de
    # décision du suivi après devis (le frein principal y est exigé).
    appel_decision = serializers.SerializerMethodField()
    # T5-01 — le frein principal DÉJÀ posé sur le lead, servi sur l'appel de
    # décision seulement ('' ailleurs) : l'écran le présélectionne.
    lead_frein_principal = serializers.SerializerMethodField()
    devis_reference = serializers.SerializerMethodField()
    overdue = serializers.SerializerMethodField()
    # L5S-202 (contrat `relance_etape_v2`, additif) — le nombre de la
    # pastille « N j » ; 0 quand l'étape n'est pas en retard.
    jours_retard = serializers.SerializerMethodField()
    # L5S-262 (additif) — le retard de la FICHE, le même sur toutes ses
    # étapes : date de relance posée à la main comprise.
    jours_ouvres_retard = serializers.SerializerMethodField()
    # MRY30 — QUI a traité la touche, et QUAND. Le modèle les portait déjà
    # (`traite_par`/`traite_le`, écrits par `marquer_etape_relance`) mais rien
    # ne les servait : l'écran « Suivi des relances » montrait une touche
    # « faite » sans pouvoir dire par qui ni à quelle heure — une traçabilité
    # écrite en base et invisible ne trace rien.
    # ERR-ENF11-FUZZ-CRM : ``null`` tant que la touche n'est pas traitée.
    traite_le = serializers.DateTimeField(read_only=True, allow_null=True)
    traite_par_nom = serializers.SerializerMethodField()
    # CKP1 — le LIBELLÉ du statut, servi par le serveur : le badge « Sautée »
    # nu ne distinguait pas la décision HUMAINE de l'annulation MOTEUR, et
    # l'écran n'avait aucun moyen de le faire sans réinventer la table des
    # libellés. « Annulée (moteur) » vient donc du modèle, pas du front.
    statut_libelle = serializers.SerializerMethodField()
    # RLC3 — le message de CETTE touche a-t-il été OUVERT ? Horodatage de
    # l'activité « WhatsApp ouvert » (posée par le clic humain,
    # ``services.journaliser_whatsapp_ouvert`` — jamais un envoi), ou ``null``.
    # Le panneau « Fait » d'une touche MESSAGE le rappelle et, à défaut,
    # demande une confirmation explicite : la commerciale peut avoir écrit depuis son
    # téléphone, donc jamais un blocage — seulement une question.
    message_ouvert_le = serializers.SerializerMethodField()
    # CAD32 — sur un lead « WhatsApp uniquement », les barreaux d'appel du
    # protocole naissent en WhatsApp. Sans cette phrase, la commerciale verrait
    # « Appel 3 » sur une touche WhatsApp sans savoir POURQUOI : un
    # comportement caché, et elle rappellerait par téléphone un client qui a
    # demandé le contraire. Chaîne VIDE — jamais null — quand rien n'est
    # adapté, comme les autres champs de confort de ce sérialiseur.
    canal_adapte = serializers.SerializerMethodField()
    # CAD11 — le lead de cette touche est-il JUNK (perdu avec un motif marqué
    # `MotifPerte.est_junk` : numéro invalide, spam, hors zone…) ? Le drapeau
    # vivait au niveau du lead, à trois écrans de la touche : l'exposer ici
    # rend mesurable la qualité des numéros qui arrivent des publicités.
    lead_est_junk = serializers.SerializerMethodField()
    # CAD17 — la SUITE de chaque réponse du panneau « Fait », DÉRIVÉE du
    # moteur (``suite_touche.promesses_touche``) : ``{cle: [codes d'effet]}``.
    # L'écran ne fait plus que traduire chaque code en UNE phrase ; il
    # n'écrit plus de promesse par cadence, qui mentait dès que le libellé ou
    # le rang de la touche changeait la suite réelle (CAD1/CAD3/CAD16/CAD97).
    suites = serializers.SerializerMethodField()
    # D-CADV22-PROMESSE — ``{cle: phrase}`` : le compte qui empêche la mise au
    # Froid (« 3 appels sur 5 tracés ») pour les réponses qui annoncent
    # ``etape_appel_avant_froid`` ; ``{}`` partout ailleurs.
    conditions_suite = serializers.SerializerMethodField()
    # CAD82 — la PRÉFÉRENCE de contact du client atteint enfin la touche :
    # deux boutons (Appeler / WhatsApp) étaient proposés à égalité sans dire
    # que ce client a demandé à n'être joint que par écrit. Chaîne VIDE —
    # jamais null — quand rien n'est posé (valeurs de `Lead.ContactPreference`).
    lead_contact_preference = serializers.SerializerMethodField()
    # CAD82 — POURQUOI le numéro est vide : `lead_telephone` vaut '' aussi bien
    # pour un lead SANS numéro que pour un rôle privé de `client_pii_voir`.
    # Sans ce drapeau, le bouton « Appeler » désactivé ne pouvait pas dire sa
    # cause (règle fondateur : le champ fautif, le message exact).
    lead_pii_masquee = serializers.SerializerMethodField()
    # D-CHL5-61 — le client a demandé à ne plus être contacté : l'écran retire
    # « WhatsApp » de la touche et le dit ; « Appeler » reste.
    lead_ne_plus_contacter = serializers.SerializerMethodField()
    # PARAM-CADENCE (25/09/2026) — la visite du lead, servie sur TOUTE touche
    # pour que la file du jour la montre à côté de « Confirmer la visite » /
    # « Débrief visite » (contrat `relance_etape_v2`, additif).
    visite_prevue_le = serializers.SerializerMethodField()
    visite_id = serializers.SerializerMethodField()
    visite_retour_disponible = serializers.SerializerMethodField()
    # T5-02 — visite PLANIFIÉE ou FAITE (champs du lead dérivés de la visite,
    # aucune requête) : l'écran ne propose plus la visite.
    lead_visite_prevue_ou_faite = serializers.SerializerMethodField()
    # COCKPIT-CONTRÔLE (30/09/2026, contrat `relance_etape_v2`, note
    # `cockpit_controle`) — la touche TYPÉE et ses deux traces : le type de la
    # table du parcours (`suite_touche.type_etape`), la TÂCHE (traitable dès
    # maintenant, jamais « sautée »), les reports humains, l'échéance
    # d'origine et l'instant où l'étape a été posée. Additifs, sans requête.
    type_etape = serializers.SerializerMethodField()
    est_tache = serializers.SerializerMethodField()
    posee_le = serializers.DateTimeField(source='created_at', read_only=True)
    # PEM21 — additif : la ligne de la fiche d'exemple de l'employé.
    exemple = serializers.BooleanField(source='lead.exemple', read_only=True)

    # L5S-058 (contrat `relance_etape_v2`, additif) — « Annuler » marchera-t-il
    # sur cette touche, sinon la phrase exacte du refus.
    annulation = serializers.SerializerMethodField()
    # L5S-070 (contrat `relance_etape_v2`, additif) — pourquoi cette ligne.
    phrase = serializers.SerializerMethodField()
    # L5S-072 (contrat `relance_etape_v2.json`, additif) — le total TTC du
    # devis de l'étape, ABSENT pour qui ne lit pas les ventes.
    devis_montant = serializers.SerializerMethodField()
    note_personne = serializers.SerializerMethodField()

    class Meta:
        model = RelanceEtape
        # MRY5 — forme `relance_etape_v2` (contrat MRY25).
        # MRY30 — `traite_le`/`traite_par_nom` s'ajoutent (contrat
        # `relance_etapes_suivi`) : ADDITIF, la file du jour les sert aussi
        # (null / '' tant que la touche est à faire) plutôt que d'entretenir
        # deux sérialiseurs qui divergeraient.
        fields = [
            'id', 'lead', 'lead_nom', 'lead_owner_nom', 'lead_telephone',
            'lead_whatsapp', 'lead_langue', 'lead_score', 'lead_priorite',
            'cadence', 'ordre', 'due_date', 'due_at', 'canal', 'libelle',
            'template_cle', 'statut', 'note', 'overdue', 'devis',
            'devis_reference', 'traite_le', 'traite_par_nom',
            'statut_libelle', 'message_ouvert_le', 'canal_adapte',
            'lead_est_junk', 'suites', 'conditions_suite',
            # CAD82 — additifs.
            'lead_contact_preference', 'lead_pii_masquee',
            'lead_ne_plus_contacter',
            # PARAM-CADENCE — additifs : la clé du barreau paramétré (l'écran
            # la lit AVANT le libellé, qu'une société peut renommer) et la
            # visite technique du lead.
            'cle', 'visite_prevue_le', 'visite_id',
            'visite_retour_disponible',
            # CAD176 — additif : l'adresse e-mail du lead, pour le seul
            # barreau e-mail de la cadence.
            'lead_email',
            # COCKPIT-CONTRÔLE — additifs (voir plus haut).
            'type_etape', 'est_tache', 'nb_reports', 'due_initial_at',
            'posee_le',
            # AGR531 — additif (contrat `relance_etape_v2.json`).
            'lead_segment',
            # CADV11 — additif (contrat `relance_etape_v2.json`).
            'rappel_convenu_le',
            # 17/11/2026 — additif (contrat `relance_etape_v2.json`).
            'lead_devis_envoye',
            # CADV118 — additif (contrat `relance_etape_v2.json`).
            'appel_decision',
            # T5-01 — additif (contrat `relance_etape_v2.json`).
            'lead_frein_principal',
            # T5-02 — additif (contrat `relance_etape_v2.json`).
            'lead_visite_prevue_ou_faite',
            # PEM21 — additif (contrat `relance_etape_v2.json`).
            'exemple',
            # L5S-058 — additif (contrat `relance_etape_v2.json`).
            'annulation',
            # L5S-070 — additif (contrat `relance_etape_v2.json`).
            'phrase',
            # L5S-202 — additif (contrat `relance_etape_v2.json`).
            'jours_retard',
            # L5S-262 — additif (contrat `relance_etape_v2.json`).
            'jours_ouvres_retard',
            # L5S-293 — additif (contrat `relance_etape_v2.json`).
            'lead_stage',
            # L5S-072 — additif (contrat `relance_etape_v2.json`).
            'devis_montant',
            'note_personne',
        ]
        read_only_fields = [
            'id', 'lead', 'cadence', 'ordre', 'due_date', 'due_at', 'canal',
            'libelle', 'template_cle', 'devis', 'traite_le', 'cle',
            'nb_reports', 'due_initial_at', 'rappel_convenu_le',
        ]

    def get_fields(self):
        """L5S-072 — ``devis_montant`` n'est servi qu'à qui lit les ventes.
        Sans requête (schéma publié), le champ reste décrit."""
        champs = super().get_fields()
        request = self.context.get('request')
        if request is not None and not file_suivi.lit_les_montants(
                getattr(request, 'user', None)):
            champs.pop('devis_montant', None)
        return champs

    @extend_schema_field(inline_serializer('RelanceEtapeDevisMontant', {
        'ttc': serializers.CharField(),
        'options': serializers.JSONField(allow_null=True),
    }, allow_null=True))
    def get_devis_montant(self, obj):
        """L5S-072 — ``file_suivi.montants_par_etape``."""
        return self._lu_par_etape(
            '_l5s072_montants', obj, file_suivi.montants_par_etape)

    @extend_schema_field(inline_serializer('RelanceEtapeAnnulation', {
        'possible': serializers.BooleanField(),
        'motif': serializers.CharField(allow_blank=True),
        'jusqu_a': serializers.DateTimeField(allow_null=True),
    }))
    def get_annulation(self, obj):
        """L5S-058 — ``lecture_touches.annulations_par_etape``."""
        possible, motif, jusqu_a = self._lu_par_etape(
            '_l5s058_annulations', obj,
            partial(lecture_touches.annulations_par_etape, self.context))
        if jusqu_a is not None:
            jusqu_a = serializers.DateTimeField().to_representation(jusqu_a)
        return {'possible': possible, 'motif': motif, 'jusqu_a': jusqu_a}

    @extend_schema_field(inline_serializer('RelanceEtapeNotePersonne', {
        'texte': serializers.CharField(),
        'report': serializers.BooleanField(),
    }, allow_null=True))
    def get_note_personne(self, obj):
        """``file_suivi.note_personne`` : la note humaine entière, ou rien."""
        return file_suivi.note_personne(obj)

    @extend_schema_field(inline_serializer('RelanceEtapePhrase', {
        'code': serializers.ChoiceField(choices=(
            'rappel', 'reponse', 'remarque', 'devis', 'note', 'ordinaire')),
        'texte': serializers.CharField(),
    }))
    def get_phrase(self, obj):
        """L5S-070 — ``file_suivi.phrases_par_etape``."""
        return self._lu_par_etape(
            '_l5s070_phrases', obj,
            partial(file_suivi.phrases_par_etape, self.context))

    def get_lead_nom(self, obj) -> str:
        return nom_affichable_lead(obj.lead)

    def get_lead_owner_nom(self, obj) -> str | None:
        return nom_affichable_responsable(obj.lead.owner)

    def get_type_etape(self, obj) -> str:
        """COCKPIT-CONTRÔLE — l'identifiant du type dans la table du parcours
        (``suite_touche.type_etape`` : la clé moteur, puis le libellé, puis
        cadence + canal), ``''`` si la table ne le connaît pas. Pur."""
        from .suite_touche import type_etape_connu
        return type_etape_connu(obj)

    def get_est_tache(self, obj) -> bool:
        """COCKPIT-CONTRÔLE — une TÂCHE de la table (préparer le devis,
        planifier la visite, décider la suite, devis modifié, question de
        prix) : traitable dès maintenant, jamais « sautée ». Pur."""
        from .suite_touche import est_tache
        return est_tache(obj)

    def _lu_par_lot(self, memo, obj, lire):
        """La valeur d'``obj`` lue EN LOT (``lecture_touches.lu_par_lot``)."""
        return lecture_touches.lu_par_lot(
            self.context, memo, getattr(self, 'parent', None), obj, lire)

    def _lu_par_etape(self, memo, obj, lire):
        """Comme ``_lu_par_lot``, pour une valeur propre à l'étape."""
        return lecture_touches.lu_par_lot(
            self.context, memo, getattr(self, 'parent', None), obj, lire, cle='pk')

    def _pii_masquee(self) -> bool:
        """MRY5 — MÊME règle que ``LeadSerializer.PII_FIELDS`` : un rôle sans
        ``client_pii_voir`` ne doit pas récupérer par la file de relances le
        numéro que la fiche lui masque."""
        request = self.context.get('request')
        return pii_masquee_pour(getattr(request, 'user', None))

    def get_lead_telephone(self, obj) -> str:
        return '' if self._pii_masquee() else (obj.lead.telephone or '')

    def get_lead_whatsapp(self, obj) -> str:
        return '' if self._pii_masquee() else (obj.lead.whatsapp or '')

    def get_lead_email(self, obj) -> str:
        """CAD176 — MÊME règle que ``get_lead_telephone`` : chaîne vide pour
        un rôle sans ``client_pii_voir``, comme pour une fiche sans adresse."""
        return '' if self._pii_masquee() else (obj.lead.email or '')

    def get_lead_langue(self, obj) -> str:
        return obj.lead.langue_preferee or 'fr'

    def get_lead_segment(self, obj) -> str:
        """AGR531 — ``Lead.type_installation`` ou ``''`` (lead déjà chargé :
        aucune requête de plus)."""
        return getattr(obj.lead, 'type_installation', None) or ''

    def get_lead_stage(self, obj) -> str:
        """L5S-293 — ``Lead.stage`` (clé de ``STAGES.py`` ; lead déjà chargé :
        aucune requête de plus)."""
        return getattr(obj.lead, 'stage', None) or ''

    def get_lead_devis_envoye(self, obj) -> bool:
        """17/11/2026 — ``True`` si le lead a déjà reçu un devis
        (``lecture_touches.devis_envoye_par_lead``)."""
        return self._lu_par_lot(
            '_leads_avec_devis', obj, lecture_touches.devis_envoye_par_lead)

    def get_appel_decision(self, obj) -> bool:
        """CADV118 — ``lecture_touches.appels_decision_par_etape``."""
        return self._lu_par_etape(
            '_cadv118_appels', obj,
            partial(lecture_touches.appels_decision_par_etape, self.context))

    def get_lead_frein_principal(self, obj) -> str:
        """T5-01 — ``Lead.frein_principal`` sur l'appel de décision, ``''``
        partout ailleurs (lead déjà chargé : aucune requête de plus)."""
        if not self.get_appel_decision(obj):
            return ''
        return getattr(obj.lead, 'frein_principal', '') or ''

    def get_lead_contact_preference(self, obj) -> str:
        """CAD82 — ``whatsapp_only`` | ``phone_ok`` | '' (rien de posé)."""
        return getattr(obj.lead, 'contact_preference', '') or ''

    def get_lead_pii_masquee(self, obj) -> bool:
        """CAD82 — ``True`` quand les coordonnées sont MASQUÉES pour ce
        demandeur (même règle que ``get_lead_telephone``) : un numéro vide
        n'est alors pas un numéro absent. Aucune requête (drapeau utilisateur)."""
        return self._pii_masquee()

    def get_lead_ne_plus_contacter(self, obj) -> bool:
        """D-CHL5-61 — opposition du client (lead déjà chargé, aucune requête)."""
        return bool(getattr(obj.lead, 'ne_plus_contacter', False))

    def get_canal_adapte(self, obj) -> str:
        """CAD32 — ``lecture_touches.canaux_adaptes_par_etape``."""
        return self._lu_par_etape(
            '_cad32_canaux', obj,
            partial(lecture_touches.canaux_adaptes_par_etape, self.context))

    def get_lead_est_junk(self, obj) -> bool:
        """CAD11 — ``lecture_touches.junk_par_lead``."""
        return self._lu_par_lot(
            '_cad11_leads_junk', obj, lecture_touches.junk_par_lead)

    # ERR-ENF11-FUZZ-CRM : un lead jamais noté a un score ``null``.
    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_lead_score(self, obj):
        return getattr(obj.lead, 'score', None)

    def get_lead_priorite(self, obj) -> str:
        return getattr(obj.lead, 'priorite', '') or ''

    def get_devis_reference(self, obj) -> str:
        # `select_related('devis')` côté sélecteur : jamais une requête par
        # ligne dans la file de la commerciale.
        return getattr(obj.devis, 'reference', '') or ''

    def get_overdue(self, obj) -> bool:
        # ALEA32 — LA définition unique (jours ouvrés + absences), celle du
        # cockpit ; le mémo du contexte évite de relire le calendrier par
        # ligne d'une liste.
        from .controle_suivi import etape_en_retard
        memo = (self.context.setdefault('_alea32_retard', {})
                if isinstance(self.context, dict) else None)
        return etape_en_retard(obj, memo=memo)

    def get_jours_retard(self, obj) -> int:
        """L5S-202 — ``file_suivi.jours_retard_par_etape``."""
        return self._lu_par_etape(
            '_l5s202_retards', obj,
            partial(file_suivi.jours_retard_par_etape, self.context))

    def get_jours_ouvres_retard(self, obj) -> int:
        """L5S-262 — ``file_suivi.jours_ouvres_retard_par_etape``."""
        return self._lu_par_lot(
            '_l5s262_retards', obj,
            partial(file_suivi.jours_ouvres_retard_par_etape, self.context))

    def get_traite_par_nom(self, obj) -> str:
        # `select_related('traite_par')` côté sélecteur de période : jamais
        # une requête par ligne. '' — jamais null — pour une touche à faire
        # ou marquée par le système (contrat `relance_etapes_suivi`).
        return getattr(obj.traite_par, 'username', '') or ''

    def get_statut_libelle(self, obj) -> str:
        return obj.get_statut_display()

    @extend_schema_field(serializers.DictField(
        child=serializers.ListField(child=serializers.CharField())))
    def get_suites(self, obj):
        """CAD17 — ``{cle_de_reponse: [codes d'effet]}`` pour une touche À
        FAIRE ; ``{}`` pour une touche déjà traitée (plus rien à annoncer).
        ``lecture_touches.suites_par_etape``."""
        if obj.statut != RelanceEtape.Statut.A_FAIRE:
            return {}
        return self._lu_par_etape(
            '_cad17_suites', obj,
            partial(lecture_touches.suites_par_etape, self.context,
                    conditions=self.get_conditions_suite))

    @extend_schema_field(serializers.DictField(child=serializers.CharField()))
    def get_conditions_suite(self, obj):
        """D-CADV22-PROMESSE — ``lecture_touches.conditions_par_etape``."""
        if obj.statut != RelanceEtape.Statut.A_FAIRE:
            return {}
        return self._lu_par_etape(
            '_cadv22_conditions', obj,
            partial(lecture_touches.conditions_par_etape, self.context,
                    message_ouvert=self.get_message_ouvert_le))

    @extend_schema_field(serializers.DateField(allow_null=True))
    def get_visite_prevue_le(self, obj):
        """PARAM-CADENCE — ``Lead.visite_prevue_le`` (ISO), ``None`` sans
        visite. Aucune requête (le lead est déjà chargé)."""
        jour = getattr(obj.lead, 'visite_prevue_le', None)
        return jour.isoformat() if jour else None

    def get_lead_visite_prevue_ou_faite(self, obj) -> bool:
        return lecture_touches.visite_prevue_ou_faite(obj.lead)

    def _visite_du_lead(self, obj):
        """``(id, retour_disponible)`` de la visite la plus récente du lead
        (``lecture_touches.visites_par_lead``)."""
        return self._lu_par_lot(
            '_param_cad_visites', obj, lecture_touches.visites_par_lead)

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_visite_id(self, obj):
        return self._visite_du_lead(obj)[0]

    def get_visite_retour_disponible(self, obj) -> bool:
        return self._visite_du_lead(obj)[1]

    @extend_schema_field(serializers.DateTimeField(allow_null=True))
    def get_message_ouvert_le(self, obj):
        """RLC3 — quand le message de cette touche a été OUVERT (dernière
        activité « WhatsApp ouvert » portant son libellé), sinon ``None``.

        COÛT BORNÉ, délibérément : seule une touche MESSAGE encore À FAIRE lit
        — le seul cas où le panneau « Fait » peut s'ouvrir. Une touche d'appel,
        ou déjà traitée, ne paie rien."""
        if not lecture_touches.message_eligible(obj):
            return None
        activites = self._lu_par_lot(
            '_aprf21_messages_ouverts', obj,
            lecture_touches.messages_ouverts_par_lead)
        return lecture_touches.message_de_la_touche(obj, activites)


class MessageTemplateSerializer(serializers.ModelSerializer):
    """Modèle de message CRM (WhatsApp/SMS). Lecture tout rôle, écriture admin."""
    serializer_field_mapping = MAPPING_TEXTE_STRICT  # ENF11
    langue_display = serializers.CharField(
        source='get_langue_display', read_only=True)
    corps = CorpsGabarit()  # ENF49 — variables du catalogue publiées

    class Meta:
        model = MessageTemplate
        fields = [
            'id', 'nom', 'langue', 'langue_display', 'corps',
            'archived', 'date_creation', 'date_modification',
        ]
        read_only_fields = ['date_creation', 'date_modification']

    def validate_corps(self, value):
        """ACVI53 — un placeholder hors catalogue partirait tel quel au client."""
        import re

        from apps.parametres.models_messages import PLACEHOLDERS_RELANCE
        inconnus = sorted(set(re.findall(r'\{\w+\}', value or ''))
                          - set(PLACEHOLDERS_RELANCE))
        if inconnus:
            raise serializers.ValidationError(
                f'Variable inconnue : {", ".join(inconnus)}.')
        return value
