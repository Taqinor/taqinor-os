"""Ventes L5 — forme DÉCLARÉE de ``GET ventes/a-faire/`` (montants en TEXTE décimal)."""
from rest_framework import serializers


class AFaireFactureSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    reference = serializers.CharField(allow_blank=True)
    client_nom = serializers.CharField(allow_blank=True)
    jours_retard = serializers.IntegerField()
    montant_du = serializers.CharField(help_text='Ce que le client doit régler maintenant.')
    montant_paye = serializers.CharField()
    retenue_garantie = serializers.CharField(
        allow_null=True, help_text='Encore détenue, hors de montant_du ; nul sans retenue.')
    derniere_relance = serializers.DateField(allow_null=True)
    message_prepare_le = serializers.DateField(
        allow_null=True, help_text="Rappel préparé, pas encore confirmé envoyé.")
    relance_bloquee = serializers.CharField(
        allow_null=True, help_text='Pourquoi WhatsApp ne peut pas être préparé ; nul si la relance est possible.')
    ne_plus_contacter = serializers.BooleanField(
        help_text="La personne l'a demandé. Le rappel d'un paiement dû reste permis ; la ligne le dit.")


class AFaireDevisAccepteSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    reference = serializers.CharField(allow_blank=True)
    client_nom = serializers.CharField(allow_blank=True)
    total_ttc = serializers.CharField()
    reste_a_facturer = serializers.CharField(
        help_text="Prix convenu moins les factures émises ; un brouillon n'est pas facturé.")
    brouillon = serializers.CharField(
        allow_null=True, help_text='Montant déjà préparé en brouillon, pas émis.')
    date_acceptation = serializers.DateField(allow_null=True)
    signee_par_client = serializers.BooleanField(
        help_text="Faux : accord saisi par l'équipe.")


class AFaireRevisionSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    reference = serializers.CharField(allow_blank=True)
    statut_libelle = serializers.CharField()


class AFaireChantierSerializer(serializers.Serializer):
    id = serializers.IntegerField(help_text='Le chantier.')
    reference = serializers.CharField(allow_blank=True)
    client_nom = serializers.CharField(allow_blank=True)
    devis_id = serializers.IntegerField()
    devis_reference = serializers.CharField(allow_blank=True)
    statut_libelle = serializers.CharField(help_text='Réceptionné ou Clôturé.')
    termine_le = serializers.DateField(allow_null=True)
    tranches = serializers.ListField(
        child=serializers.CharField(), help_text='Échéances dues dont la facture n\'est pas émise.')
    revision = AFaireRevisionSerializer(
        allow_null=True, help_text='Nouvelle version pas encore acceptée : « Facturer » est alors refusé.')
    reste_a_facturer = serializers.CharField(
        help_text="Prix convenu moins les factures émises ; un brouillon n'est pas facturé.")
    brouillon = serializers.CharField(
        allow_null=True, help_text='Montant déjà préparé en brouillon, pas émis.')


class AFaireDevisSansSuiteSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    reference = serializers.CharField(allow_blank=True)
    client_nom = serializers.CharField(allow_blank=True)
    total_ttc = serializers.CharField()
    date_envoi = serializers.DateField(allow_null=True)
    date_validite = serializers.DateField(allow_null=True)
    nombre_vues = serializers.IntegerField()
    derniere_vue = serializers.DateField(allow_null=True)
    parties_lues = serializers.ListField(
        child=serializers.CharField(), help_text="La plus lue d'abord ; vide sans mesure.")
    derniere_relance = serializers.DateField(allow_null=True)
    message_prepare_le = serializers.DateField(allow_null=True)
    relance_bloquee = serializers.CharField(
        allow_null=True, help_text='Pourquoi WhatsApp ne peut pas être préparé ; nul si la relance est possible.')


class _GroupeSerializer(serializers.Serializer):
    count = serializers.IntegerField(help_text='Tout le groupe, au-delà des lignes servies.')
    total = serializers.CharField()
    lien = serializers.CharField(help_text='La page, avec toutes les lignes de ce groupe.')


class AFaireFacturesSerializer(_GroupeSerializer):
    lignes = AFaireFactureSerializer(many=True)


class AFaireAcceptesSerializer(_GroupeSerializer):
    lignes = AFaireDevisAccepteSerializer(many=True)


class AFaireChantiersSerializer(_GroupeSerializer):
    lignes = AFaireChantierSerializer(many=True)


class AFaireSansSuiteSerializer(_GroupeSerializer):
    lignes = AFaireDevisSansSuiteSerializer(many=True)


class VentesAFaireSerializer(serializers.Serializer):
    date = serializers.DateField()
    total = serializers.IntegerField(help_text='La pastille du menu.')
    factures_en_retard = AFaireFacturesSerializer()
    devis_a_facturer = AFaireAcceptesSerializer()
    chantiers_a_facturer = AFaireChantiersSerializer()
    devis_sans_suite = AFaireSansSuiteSerializer()
