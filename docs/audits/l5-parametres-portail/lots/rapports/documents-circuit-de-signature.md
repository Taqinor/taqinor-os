# Documents — le circuit de signature, de la demande au fichier signé

Joué le 02/01/2027 sur une société d'essai. Tests : `backend/django_core/apps/ged/tests/test_circuit_de_signature.py`
et `frontend/src/features/ged/advanced/ApprobationPage.test.jsx`.

| État | La personne voit | Le bureau voit | Test serveur | À l'écran, 390 et 1440 |
|---|---|---|---|---|
| Une personne | le document, son nom, l'accord, « Signer » | « Signée » | oui | oui, signature jouée au téléphone |
| Plusieurs, dans l'ordre | « Une autre personne doit signer avant vous » | « 0 sur 2 ont signé » | oui | oui |
| Refusée | « Vous avez refusé… votre décision a été enregistrée » | « Refusée » et la raison | oui | oui |
| Échue | « Ce lien de signature a expiré » | « Lien terminé le … » | oui | oui |
| Annulée | « Cette demande a été annulée » | « Annulée » | oui | oui |
| Signée deux fois | « Votre signature a bien été enregistrée » | une seule signature gardée | oui, demandes simultanées comprises | oui |

Le bureau récupère le PDF signé et la page de preuve depuis le menu de la ligne (les deux téléchargements joués en
direct). Écran : `/ged/approbation`, onglet « Signatures ».

## Ce qui était faux, et réparé

1. **SIG-1** Deux envois au même instant pouvaient signer deux fois. Une réponse à la fois maintenant.
2. **SIG-1** La page de preuve ne se téléchargeait pas, et disait « Nom tapé » quand le bureau avait lui-même
   enregistré la signature. Elle dit « Aucune : signature enregistrée par le bureau ».
3. **SIG-2** La page ne disait pas qui envoyait ; une personne en copie ou pas encore à son tour voyait un bouton qui
   échouait.
4. **SIG-3** Au téléphone, le document ne se lisait pas dans la page.
5. **SIG-4** Sur la page de preuve, le tableau des signataires sortait de la feuille : l'empreinte du document était
   coupée. Elle est entière. La liste du bureau affichait « refuse » au lieu de « Refusée ».

Une preuve déjà rangée avant SIG-4 garde son ancienne mise en page : ce document est figé.

## Pas prouvé

- L'ouverture du PDF dans un vrai navigateur de téléphone : le lien et le fichier servi sont prouvés, pas l'affichage.
- Les phrases arabes nouvelles attendent une relecture (D-PP-28).

Captures : `captures-documents-maquettes/signature-six-etats-390.png` (à signer, pas encore son tour, signée, refusée,
échue, annulée), `signature-1440.png`, `signatures-bureau-1440.png`.

## Le courriel : parti ou non (N1)

L'écran affirmait « Le signataire a reçu ce lien par email », même quand rien ne partait. La réponse du serveur porte
maintenant `email_envoye`, pour la demande simple, chaque destinataire du circuit et chaque ligne d'un envoi en masse.

- Parti : « Le courriel est parti à … ».
- Pas parti : « Aucun courriel n'est parti. Copiez ce lien et envoyez-le vous-même à cette personne. », avec le lien.
- Plus tard, « Lien à envoyer » sur la ligne redonne le lien, sans rien affirmer de l'envoi.

Joué à 390 et 1440 sans e-mail opérationnel ; les deux cas sont testés (`test_adoc_lien_signature.py`,
`LiensASigner.test.jsx`). N3 : les deux boutons passent à la ligne à 390 (corrigé dans SIG-4, revu à l'écran).

Reste : dans un circuit « un après l'autre », quand le tour du deuxième arrive et que son courriel ne part pas, personne
n'en est averti. Le bureau a son lien dès la création, et dans la liste. L'avertir demande un avis dans sa cloche.
