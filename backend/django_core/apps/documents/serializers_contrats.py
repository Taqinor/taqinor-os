"""Sérialiseurs du dossier contractuel : corps reçus (validés) et formes
servies (déclarées au schéma OpenAPI, telles que contract_samples/*.json).

Les formes servies sont construites par ``contrats/selectors.py`` ; ces
classes les DÉCRIVENT (schéma, fuzz de la CI). Le ``contenu`` d'un acte est un
objet dont la forme dépend du type d'acte : voir acte_contractuel.json.
"""
from rest_framework import serializers

from .contrats import types as T


class ErreurActeSerializer(serializers.Serializer):
    """400 : ``{detail, code}`` pour un corps ou une langue refusés par la vue ;
    un 400 posé par l'enveloppe commune (JSON illisible, paramètre inconnu)
    n'a pas de ``code`` — d'où ``code`` facultatif. Le 404 n'est jamais déclaré
    ici : il vient du crochet ``ErreurApi`` (``{detail, error}``)."""
    detail = serializers.CharField()
    code = serializers.CharField(required=False)


class RefusActeSerializer(serializers.Serializer):
    """409 : refus d'état, toujours ``{detail, code}`` (contract_samples
    ``exemple_409_*``) ; ``error`` (enveloppe commune) s'y ajoute."""
    detail = serializers.CharField()
    code = serializers.CharField()


class ChantierDossierSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    reference = serializers.CharField()
    annule = serializers.BooleanField()
    devis_id = serializers.IntegerField(allow_null=True)
    devis_reference = serializers.CharField(allow_blank=True)


class ProchaineActionSerializer(serializers.Serializer):
    acte_id = serializers.IntegerField()
    type = serializers.ChoiceField(choices=T.TYPES)
    libelle = serializers.CharField()


class ResumeActeSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    type = serializers.ChoiceField(choices=T.TYPES)
    variante = serializers.CharField(allow_blank=True)
    rang = serializers.IntegerField()
    titre = serializers.CharField()
    reference = serializers.CharField()
    statut = serializers.ChoiceField(choices=T.STATUTS)
    version = serializers.IntegerField()
    personnalise = serializers.BooleanField()
    ecarte = serializers.BooleanField()
    emis_le = serializers.DateTimeField(allow_null=True)
    signe_le = serializers.DateTimeField(allow_null=True)
    signataire_nom = serializers.CharField(allow_blank=True)
    mode_signature = serializers.CharField(allow_blank=True)
    avertissements = serializers.ListField(child=serializers.CharField())
    peut_modifier = serializers.BooleanField()
    peut_emettre = serializers.BooleanField()
    peut_signer = serializers.BooleanField()
    peut_rouvrir = serializers.BooleanField()
    peut_envoyer = serializers.BooleanField()
    #: D-ACAL-165 — le rendu de l'acte (aperçu, PDF, éditeur) est servi à
    #: l'utilisateur : faux pour un acte à montants lu sans le droit des prix
    #: de vente (ces routes lui répondent 403).
    lisible = serializers.BooleanField()
    #: D-CHL5-18 — servi dans sa version sans montant (livraison et
    #: réception : aperçu, PDF, lien et signature sans aucun montant).
    sans_montant = serializers.BooleanField()
    document_ged_id = serializers.IntegerField(allow_null=True)


class DossierContractuelSerializer(serializers.Serializer):
    chantier = ChantierDossierSerializer()
    client = serializers.CharField(allow_blank=True)
    prix_ttc = serializers.CharField(allow_null=True)
    regle_ttc = serializers.CharField(allow_null=True)
    reste_ttc = serializers.CharField(allow_null=True)
    prochaine_action = ProchaineActionSerializer(allow_null=True)
    actes = ResumeActeSerializer(many=True)


class ChantierActeSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    reference = serializers.CharField()


class ContenuActeSerializer(serializers.Serializer):
    """Les clés communes du contenu ; les sections propres à chaque type
    d'acte (échéancier, articles, garanties, constats…) suivent
    acte_contractuel.json."""
    schema = serializers.IntegerField()
    langue = serializers.ChoiceField(choices=T.LANGUES)
    version = serializers.IntegerField()
    titre = serializers.CharField(allow_blank=True)
    lieu = serializers.CharField(allow_blank=True)
    date_document = serializers.DateField(allow_null=True)
    societe = serializers.DictField()
    client = serializers.DictField()
    chantier = serializers.DictField()
    systeme = serializers.DictField()
    prix = serializers.DictField()
    conditions_particulieres = serializers.CharField(allow_blank=True)
    signatures = serializers.DictField()
    options = serializers.DictField()
    type = serializers.ChoiceField(choices=T.TYPES)
    variante = serializers.CharField(allow_blank=True)
    reference = serializers.CharField()
    #: Brouillon vivant (``True``) ; absent d'un contenu figé à l'émission.
    brouillon = serializers.BooleanField(required=False)
    echeancier = serializers.ListField(child=serializers.DictField(),
                                       required=False)
    articles = serializers.ListField(child=serializers.DictField(),
                                     required=False)


class DetailActeSerializer(ResumeActeSerializer):
    chantier = ChantierActeSerializer()
    #: L'utilisateur peut-il enregistrer ces textes comme modèle de la
    #: société (Directeur) ?
    peut_enregistrer_modele = serializers.BooleanField()
    #: Les seuls avertissements du geste qui vient d'être fait (un PDF non
    #: rangé…) ; ``[]`` à la lecture. ``avertissements`` garde le résumé.
    avertissements_geste = serializers.ListField(
        child=serializers.CharField())
    langue = serializers.ChoiceField(choices=T.LANGUES)
    langues = serializers.ListField(child=serializers.CharField())
    sections_personnalisees = serializers.ListField(
        child=serializers.CharField())
    #: Clés des articles dont le texte a été personnalisé.
    articles_personnalises = serializers.ListField(
        child=serializers.CharField())
    sections_modifiables = serializers.ListField(
        child=serializers.CharField())
    #: D'où viennent les lignes et durées de garantie : vide (l'acte règle
    #: les siennes) ou le statut du contrat dont la clôture les reprend —
    #: ``brouillon`` (une durée saisie ici lui est portée), ``emis`` ou
    #: ``signe`` (lecture seule à l'écran).
    garanties_du_contrat = serializers.CharField(allow_blank=True)
    #: ``null`` quand ``lisible`` est faux (réponse d'un geste d'écriture
    #: permis à qui ne voit pas les prix de vente).
    contenu = ContenuActeSerializer(allow_null=True)


class ModeleActeReponseSerializer(serializers.Serializer):
    detail = serializers.CharField()


class EnvoiWhatsappSerializer(serializers.Serializer):
    """Le message prêt à partir (rien n'est envoyé) : ``wa_url`` ouvre
    WhatsApp sur le numéro du client, ``url`` est le lien de la page publique
    de l'acte ; ``signable`` : le client peut y signer."""
    wa_url = serializers.CharField()
    phone = serializers.CharField()
    message = serializers.CharField()
    url = serializers.CharField()
    signable = serializers.BooleanField()
    #: Durée de vie du lien public, en jours (``liens.DUREE_JOURS``).
    duree_jours = serializers.IntegerField()
    #: Le client a demandé à ne plus être contacté : l'écran avertit l'agent,
    #: le serveur ne refuse rien (D-ACTR-12).
    client_oppose = serializers.BooleanField()


class EtatActePublicSerializer(serializers.Serializer):
    """Ce que la page publique affiche autour du PDF d'un acte (sans compte) —
    contract_samples/acte_public.json."""
    type = serializers.ChoiceField(choices=T.TYPES)
    titre = serializers.CharField()
    reference = serializers.CharField(allow_blank=True)
    version = serializers.IntegerField()
    langue = serializers.ChoiceField(choices=T.LANGUES)
    #: Seuls ``emis`` et ``signe`` sont servis (tout autre état = 404 neutre).
    statut = serializers.ChoiceField(choices=T.STATUTS)
    societe = serializers.CharField(allow_blank=True)
    client = serializers.CharField(allow_blank=True)
    signable = serializers.BooleanField()
    empreinte = serializers.CharField(allow_blank=True)
    signe_le = serializers.DateTimeField(allow_null=True)
    signataire_nom = serializers.CharField(allow_blank=True)
    mode_signature = serializers.CharField(allow_blank=True)


# ── Corps reçus ─────────────────────────────────────────────────────────────

class CorpsPatchSerializer(serializers.Serializer):
    """``{langue, surcharges}`` : chaque section remplace la sienne, ``null``
    la remet au défaut (sections : ``sections_modifiables`` du détail)."""
    langue = serializers.ChoiceField(choices=T.LANGUES, required=False,
                                     default=T.LANGUE_DEFAUT)
    surcharges = serializers.DictField(child=serializers.JSONField(
        allow_null=True))


class CorpsSignerSerializer(serializers.Serializer):
    signature_client = serializers.CharField(max_length=3_000_000)
    signataire_nom = serializers.CharField(max_length=150)
    lieu = serializers.CharField(max_length=120, required=False,
                                 allow_blank=True, default='')
    #: La version que l'écran affichait (``version`` du détail) : un acte
    #: réémis entre-temps est refusé (409 ``document_modifie``).
    version = serializers.IntegerField(min_value=1)


class CorpsMarquerSigneSerializer(serializers.Serializer):
    signataire_nom = serializers.CharField(max_length=150)
    signe_le = serializers.DateField(required=False, allow_null=True)
    version = serializers.IntegerField(min_value=1)


class CorpsSignerPublicSerializer(serializers.Serializer):
    """Signature du client depuis le lien public : le nom qu'il tape, sa
    signature tracée, la case « j'ai lu » cochée, et l'empreinte du document
    que sa page affichait (``etat/``)."""
    signataire_nom = serializers.CharField(max_length=150)
    signature_client = serializers.CharField(max_length=1_000_000)
    consentement = serializers.BooleanField()
    empreinte = serializers.CharField(max_length=64)


class CorpsWhatsappSerializer(serializers.Serializer):
    """``{langue}`` : la langue du PDF remis et du message (défaut fr)."""
    langue = serializers.ChoiceField(choices=T.LANGUES, required=False,
                                     default=T.LANGUE_DEFAUT)
