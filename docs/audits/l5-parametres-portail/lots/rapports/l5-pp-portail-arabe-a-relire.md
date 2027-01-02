# Arabe des pages par lien : phrases à relire (PT-41, PT-42, D-PP-28)

Écrites par Claude, **relues par personne**. Rien n'est visible des clients, sauf la page d'invitation (dernière section) : le bouton « العربية » reste caché tant que
`ARABE_RELU` vaut `false` (`frontend/src/features/lien/langueLien.js`). Pour voir une page en arabe avant la relecture, ajouter
`?langue=ar` à la fin d'un lien. La personne qui relit écrit sa correction dans la troisième colonne ; les corrections se reportent
dans `frontend/src/features/lien/arabe.js`.

À décider aussi par elle : le vouvoiement au pluriel (أنتم), les mois à l'usage marocain (يوليوز، غشت، شتنبر، نونبر، دجنبر), les chiffres 1 2 3,
et les mots « عرض السعر » (devis), « التركيب » (la pose, et l'installation), « الورشة » (chantier), « التسليم » (réception).

## Phrases avec une date, un nom ou un nombre (exemples)

| Français | Arabe | Correction |
|---|---|---|
| Bonjour M. Bennani | <span dir="rtl">مرحبًا ⁨M. Bennani⁩</span> | |
| Votre équipe arrive, dans environ 20 minutes | <span dir="rtl">فريقكم سيصل بعد حوالي 20 دقيقة</span> | |
| Votre équipe est à environ 12 km. | <span dir="rtl">فريقكم على بعد حوالي 12 كم.</span> | |
| Votre pose est prévue mercredi 23 décembre. | <span dir="rtl">التركيب مقرر يوم الأربعاء 23 دجنبر</span> | |
| Votre pose était prévue mercredi 23 décembre. | <span dir="rtl">كان التركيب مقررًا يوم الأربعاء 23 دجنبر</span> | |
| Date de votre pose : mercredi 23 décembre. | <span dir="rtl">تاريخ التركيب: الأربعاء 23 دجنبر.</span> | |
| Pose commencée mercredi 23 décembre. | <span dir="rtl">بدأ التركيب يوم الأربعاء 23 دجنبر.</span> | |
| Aujourd'hui, jour 1 sur 2. | <span dir="rtl">اليوم 1 من أصل 2.</span> | |
| Votre équipe revient jeudi 24 décembre, dernier jour prévu de la pose. | <span dir="rtl">يعود فريقكم يوم الخميس 24 دجنبر، وهو آخر يوم مقرر للتركيب.</span> | |
| Fin de la pose prévue jeudi 24 décembre. | <span dir="rtl">نهاية التركيب مقررة يوم الخميس 24 دجنبر.</span> | |
| Étape suivante : Mise en service. | <span dir="rtl">المرحلة التالية: التشغيل.</span> | |
| Votre installation : Mise en service | <span dir="rtl">تركيبكم: التشغيل</span> | |
| Prochaine nouvelle le lundi 4 janvier. | <span dir="rtl">الخبر القادم يوم الاثنين 4 يناير.</span> | |
| L'équipe de Hamza est attendue ce matin. | <span dir="rtl">فريق ⁨Hamza⁩ منتظر هذا الصباح.</span> | |
| Notre équipe est attendue cet après-midi. | <span dir="rtl">فريقنا منتظر بعد ظهر اليوم.</span> | |
| L'équipe de Hamza arrive entre 8 h et 9 h 30. | <span dir="rtl">يصل فريق ⁨Hamza⁩ بين 8:00 و9:30.</span> | |
| Notre équipe arrive à partir de 8 h. | <span dir="rtl">يصل فريقنا ابتداءً من 8:00.</span> | |
| L'équipe de Hamza s'occupe de votre pose. | <span dir="rtl">فريق ⁨Hamza⁩ مكلف بالتركيب.</span> | |
| Trois personnes, pendant deux jours. | <span dir="rtl">3 أشخاص، لمدة يومين.</span> | |
| Pendant une journée. | <span dir="rtl">لمدة يوم واحد.</span> | |
| Raccordement : l'équipe est attendue ce matin. | <span dir="rtl">الربط بالشبكة: الفريق منتظر هذا الصباح.</span> | |
| Raccordement : arrivée prévue lundi 28 décembre, à partir de 9 h. | <span dir="rtl">الربط بالشبكة: الوصول مقرر يوم الاثنين 28 دجنبر ابتداءً من 9:00.</span> | |
| Raccordement prévu lundi 28 décembre. | <span dir="rtl">الربط بالشبكة: مقرر الاثنين 28 دجنبر.</span> | |
| Mise en service, prévue le 28 décembre | <span dir="rtl">التشغيل: مقرر 28 دجنبر</span> | |
| étape 3 sur 7 | <span dir="rtl">المرحلة 3 من 7</span> | |
| reçu le 4 déc. | <span dir="rtl">وصلت يوم 4 دجنبر</span> | |
| Garantie de pose : 2 ans | <span dir="rtl">ضمان التركيب: سنتان</span> | |
| Garantie d'étanchéité : 18 mois | <span dir="rtl">ضمان العزل ضد تسرب الماء: 18 شهرًا</span> | |
| accepté le lundi 4 janvier (ONEE), déposé le mardi 1er décembre. | <span dir="rtl">تم قبوله يوم الاثنين 4 يناير (⁨ONEE⁩)، بعد إيداعه يوم الثلاثاء 1 دجنبر.</span> | |
| déposé le mardi 1er décembre. Un complément est demandé (ONEE). | <span dir="rtl">تم إيداعه يوم الثلاثاء 1 دجنبر. طُلبت وثائق إضافية (⁨ONEE⁩).</span> | |
| déposé le mardi 1er décembre. En attente de la réponse de l'organisme (ONEE). | <span dir="rtl">تم إيداعه يوم الثلاثاء 1 دجنبر. في انتظار جواب الجهة المختصة (⁨ONEE⁩).</span> | |
| Mise en service : lundi 28 décembre. | <span dir="rtl">التشغيل: الاثنين 28 دجنبر.</span> | |
| La pose du mercredi 23 décembre : confirmée avec vous par téléphone. | <span dir="rtl">موعد التركيب يوم الأربعاء 23 دجنبر: تم تأكيده معكم هاتفيًا.</span> | |
| La date de votre pose : confirmée avec vous par téléphone. | <span dir="rtl">تاريخ التركيب: تم تأكيده معكم هاتفيًا.</span> | |
| Vous avez confirmé la pose du mercredi 23 décembre. Merci. | <span dir="rtl">لقد أكدتم موعد التركيب يوم الأربعاء 23 دجنبر. شكرًا.</span> | |
| Vous avez confirmé la date de votre pose. Merci. | <span dir="rtl">لقد أكدتم تاريخ التركيب. شكرًا.</span> | |
| Vous avez proposé lundi 4 janvier. Votre demande est transmise à la personne qui suit votre dossier. Tant qu'une nouvelle date n'est pas fixée avec vous, la pose reste prévue mercredi 23 décembre. | <span dir="rtl">لقد اقترحتم يوم الاثنين 4 يناير. تم إبلاغ الشخص المكلف بملفكم بطلبكم. ما دام لم يُحدد تاريخ جديد معكم، يبقى التركيب مقررًا يوم الأربعاء 23 دجنبر.</span> | |
| du 23 décembre | <span dir="rtl">ليوم 23 دجنبر</span> | |
| Photo de votre chantier, samedi 5 décembre | <span dir="rtl">صورة من ورشتكم، السبت 5 دجنبر</span> | |
| Voir la photo 2 du samedi 5 décembre | <span dir="rtl">عرض الصورة 2 ليوم السبت 5 دجنبر</span> | |
| Fusionné dans SAV-2026-0042 | <span dir="rtl">تم دمجه في ⁨SAV-2026-0042⁩</span> | |
| 4 étoiles | <span dir="rtl">4 من 5</span> | |
| Il reste ouvert jusqu'au 01/02/2027. | <span dir="rtl">يبقى مفتوحًا إلى غاية ⁨01/02/2027⁩.</span> | |
| Lire et signer le devis DEV-2026-12-0012 | <span dir="rtl">قراءة وتوقيع عرض السعر ⁨DEV-2026-12-0012⁩</span> | |
| Le devis DEV-2026-12-0012 est prêt à signer : demandez-nous son lien. | <span dir="rtl">عرض السعر ⁨DEV-2026-12-0012⁩ جاهز للتوقيع: اطلبوا منا رابطه.</span> | |
| Régler la facture FAC-2026-12-0041 | <span dir="rtl">أداء الفاتورة ⁨FAC-2026-12-0041⁩</span> | |
| 34 000,00 MAD, avant le 10/01/2027 | <span dir="rtl">⁨34 000,00 MAD⁩، قبل ⁨10/01/2027⁩</span> | |
| Vous avez demandé une modification le 15/12/2026. Notre équipe l'a reçu. | <span dir="rtl">طلبتم تعديلًا يوم ⁨15/12/2026⁩. توصل به فريقنا.</span> | |
| Vous avez refusé ce devis le 15/12/2026. Notre équipe l'a reçu. | <span dir="rtl">رفضتم هذا العرض يوم ⁨15/12/2026⁩. توصل فريقنا بجوابكم.</span> | |
| Du 10/12/2026, à régler avant le 10/01/2027 | <span dir="rtl">بتاريخ ⁨10/12/2026⁩، للأداء قبل ⁨10/01/2027⁩</span> | |
| Du 10/12/2026 | <span dir="rtl">بتاريخ ⁨10/12/2026⁩</span> | |
| Reçu le 12/12/2026 (virement) | <span dir="rtl">تم التوصل به يوم ⁨12/12/2026⁩ (تحويل بنكي)</span> | |
| de la facture FAC-2026-12-0041 | <span dir="rtl">للفاتورة ⁨FAC-2026-12-0041⁩</span> | |
| Vous avez annoncé 34 000,00 MAD virés le 15/12/2026, avec votre reçu. La facture reste due jusqu'à ce que nous ayons vu l'argent sur notre compte. | <span dir="rtl">أخبرتمونا بتحويل ⁨34 000,00 MAD⁩ يوم ⁨15/12/2026⁩، مع الوصل. تبقى الفاتورة مستحقة إلى أن نتحقق من وصول المبلغ إلى حسابنا.</span> | |
| Devis signé DEV-2026-10-0009 | <span dir="rtl">عرض السعر الموقع ⁨DEV-2026-10-0009⁩</span> | |
| Reçu de paiement, facture FAC-2026-12-0041 | <span dir="rtl">وصل أداء، الفاتورة ⁨FAC-2026-12-0041⁩</span> | |
| Chantier CH-2026-0012 | <span dir="rtl">الورشة ⁨CH-2026-0012⁩</span> | |

## Phrases fixes

| Français | Arabe | Correction |
|---|---|---|
| aujourd'hui | <span dir="rtl">اليوم</span> | |
| ce matin | <span dir="rtl">هذا الصباح</span> | |
| cet après-midi | <span dir="rtl">بعد ظهر اليوم</span> | |
| une journée | <span dir="rtl">يوم واحد</span> | |
| Annuler | <span dir="rtl">إلغاء</span> | |
| Envoyer | <span dir="rtl">إرسال</span> | |
| Envoi… | <span dir="rtl">جارٍ الإرسال…</span> | |
| Chargement… | <span dir="rtl">جارٍ التحميل…</span> | |
| Réessayer | <span dir="rtl">إعادة المحاولة</span> | |
| Ouvrir | <span dir="rtl">فتح</span> | |
| Fermer | <span dir="rtl">إغلاق</span> | |
| Fermer la photo | <span dir="rtl">إغلاق الصورة</span> | |
| fait | <span dir="rtl">تم</span> | |
| en cours | <span dir="rtl">جارٍ</span> | |
| à venir | <span dir="rtl">لاحقًا</span> | |
| Suivi de votre intervention | <span dir="rtl">متابعة التدخل لديكم</span> | |
| Lien expiré | <span dir="rtl">رابط منتهي الصلاحية</span> | |
| Merci | <span dir="rtl">شكرًا</span> | |
| Si ce lien est reconnu, la personne qui suit votre dossier est prévenue et vous renvoie un lien. | <span dir="rtl">إذا تم التعرف على هذا الرابط، فسيتم إشعار الشخص المكلف بملفكم ليرسل إليكم رابطًا جديدًا.</span> | |
| Un lien plus récent vous a peut-être déjà été envoyé : regardez vos derniers messages. | <span dir="rtl">ربما أُرسل إليكم رابط أحدث: راجعوا رسائلكم الأخيرة.</span> | |
| Ce lien n'est plus valide | <span dir="rtl">هذا الرابط لم يعد صالحًا</span> | |
| Il est trop ancien ou incomplet. Votre dossier, lui, ne change pas. | <span dir="rtl">الرابط قديم جدًا أو غير كامل. أما ملفكم فلم يتغير.</span> | |
| Demander un nouveau lien | <span dir="rtl">طلب رابط جديد</span> | |
| Votre demande n'est pas partie. Réessayez dans un instant. | <span dir="rtl">لم يُرسل طلبكم. أعيدوا المحاولة بعد لحظات.</span> | |
| Si votre dossier est reconnu, la personne qui le suit reçoit la demande et vous renvoie un lien. | <span dir="rtl">إذا تم التعرف على ملفكم، فسيتوصل الشخص المكلف به بالطلب ويرسل إليكم رابطًا.</span> | |
| Le nouveau lien part au numéro déjà noté dans votre dossier. Aucun numéro ne vous est demandé ici. | <span dir="rtl">يُرسل الرابط الجديد إلى الرقم المسجل في ملفكم. لا يُطلب منكم أي رقم هنا.</span> | |
| Vous pouvez aussi répondre au message qui vous a apporté ce lien. | <span dir="rtl">يمكنكم أيضًا الرد على الرسالة التي وصلكم فيها هذا الرابط.</span> | |
| Un souci de notre côté | <span dir="rtl">حدث خلل من جانبنا</span> | |
| Un souci de notre côté, réessayez dans un instant. | <span dir="rtl">حدث خلل من جانبنا، أعيدوا المحاولة بعد لحظات.</span> | |
| Votre lien de suivi reste valable. | <span dir="rtl">رابط المتابعة ما زال صالحًا.</span> | |
| La page n'a pas pu se charger | <span dir="rtl">تعذر تحميل الصفحة</span> | |
| Vérifiez votre connexion internet, puis réessayez. | <span dir="rtl">تحققوا من اتصالكم بالإنترنت ثم أعيدوا المحاولة.</span> | |
| Votre installation solaire | <span dir="rtl">تركيبكم الشمسي</span> | |
| Bonjour | <span dir="rtl">مرحبًا</span> | |
| Votre équipe est en route | <span dir="rtl">فريقكم في الطريق إليكم</span> | |
| Votre devis est signé | <span dir="rtl">تم توقيع عرض السعر</span> | |
| Votre devis est accepté | <span dir="rtl">تم قبول عرض السعر</span> | |
| Votre matériel est commandé | <span dir="rtl">تم طلب المعدات</span> | |
| Votre matériel est reçu | <span dir="rtl">وصلت المعدات</span> | |
| Votre pose est planifiée | <span dir="rtl">تمت برمجة التركيب</span> | |
| Votre pose est en cours | <span dir="rtl">التركيب جارٍ</span> | |
| Votre équipe est sur place aujourd'hui. | <span dir="rtl">فريقكم موجود لديكم اليوم.</span> | |
| Toutes les étapes sont faites. | <span dir="rtl">تمت جميع المراحل.</span> | |
| Date de votre pose : à fixer avec vous. | <span dir="rtl">تاريخ التركيب: يُحدد معكم.</span> | |
| La nouvelle date est à fixer avec vous. | <span dir="rtl">يُحدد التاريخ الجديد معكم.</span> | |
| La pose n'a pas pu commencer à cette date. | <span dir="rtl">تعذر بدء التركيب في هذا التاريخ.</span> | |
| Notre équipe n'était pas disponible à cette date. | <span dir="rtl">لم يكن فريقنا متاحًا في هذا التاريخ.</span> | |
| Les étapes | <span dir="rtl">المراحل</span> | |
| Vous êtes ici | <span dir="rtl">أنتم هنا</span> | |
| Devis signé | <span dir="rtl">توقيع عرض السعر</span> | |
| Devis accepté | <span dir="rtl">قبول عرض السعر</span> | |
| Matériel commandé | <span dir="rtl">طلب المعدات</span> | |
| Matériel reçu | <span dir="rtl">وصول المعدات</span> | |
| Pose planifiée | <span dir="rtl">برمجة التركيب</span> | |
| Pose | <span dir="rtl">التركيب</span> | |
| Mise en service | <span dir="rtl">التشغيل</span> | |
| Réception avec vous | <span dir="rtl">التسليم بحضوركم</span> | |
| Dossier complet et garanties | <span dir="rtl">اكتمال الملف والضمانات</span> | |
| Raccordement | <span dir="rtl">الربط بالشبكة</span> | |
| Contrôle | <span dir="rtl">المراقبة</span> | |
| Dépannage | <span dir="rtl">إصلاح العطل</span> | |
| Re-vérification IEC 62446-2 | <span dir="rtl">إعادة الفحص</span> | |
| Passage | <span dir="rtl">الزيارة</span> | |
| Dossier réseau (loi 82-21) | <span dir="rtl">ملف الربط بالشبكة (القانون 82-21)</span> | |
| Dernières nouvelles | <span dir="rtl">آخر المستجدات</span> | |
| Votre devis est signé. | <span dir="rtl">تم توقيع عرض السعر.</span> | |
| Votre devis est accepté. | <span dir="rtl">تم قبول عرض السعر.</span> | |
| Votre matériel est commandé. | <span dir="rtl">تم طلب المعدات.</span> | |
| Votre matériel est reçu. | <span dir="rtl">وصلت المعدات.</span> | |
| La pose a commencé. | <span dir="rtl">بدأ التركيب.</span> | |
| Votre installation est mise en service. | <span dir="rtl">تم تشغيل تركيبكم.</span> | |
| La réception est faite avec vous. | <span dir="rtl">تم التسليم بحضوركم.</span> | |
| Votre dossier est complet. | <span dir="rtl">اكتمل ملفكم.</span> | |
| La visite technique est faite. | <span dir="rtl">تمت الزيارة التقنية.</span> | |
| Photo de votre chantier | <span dir="rtl">صورة من ورشتكم</span> | |
| Photos de votre chantier | <span dir="rtl">صور من ورشتكم</span> | |
| Vos documents | <span dir="rtl">وثائقكم</span> | |
| Compte rendu d'intervention | <span dir="rtl">تقرير التدخل</span> | |
| Aucun document à consulter pour le moment. | <span dir="rtl">لا توجد وثائق للاطلاع عليها حاليًا.</span> | |
| Garantie de pose | <span dir="rtl">ضمان التركيب</span> | |
| Garantie d'étanchéité | <span dir="rtl">ضمان العزل ضد تسرب الماء</span> | |
| votre contact | <span dir="rtl">المكلف بملفكم</span> | |
| votre conseiller | <span dir="rtl">مستشاركم</span> | |
| votre conseillère | <span dir="rtl">مستشارتكم</span> | |
| votre installateur | <span dir="rtl">شركة التركيب</span> | |
| Appeler | <span dir="rtl">اتصال</span> | |
| (Photo jointe) | <span dir="rtl">(مرفقة بصورة)</span> | |
| Quel jour vous conviendrait pour la pose ? | <span dir="rtl">ما اليوم الذي يناسبكم للتركيب؟</span> | |
| Envoyer cette date | <span dir="rtl">إرسال هذا التاريخ</span> | |
| Garder la pose | <span dir="rtl">الإبقاء على موعد التركيب</span> | |
| Confirmer la pose | <span dir="rtl">تأكيد موعد التركيب</span> | |
| Proposer une autre date | <span dir="rtl">اقتراح تاريخ آخر</span> | |
| Choisissez le jour qui vous conviendrait. | <span dir="rtl">اختاروا اليوم الذي يناسبكم.</span> | |
| Choisissez un jour différent de la date prévue. | <span dir="rtl">اختاروا يومًا غير التاريخ المقرر.</span> | |
| Aucune réponse reçue. Vérifiez votre connexion internet, puis réessayez. | <span dir="rtl">لم نتلق أي رد. تحققوا من اتصالكم بالإنترنت ثم أعيدوا المحاولة.</span> | |
| Ce lien n'est plus valide. Répondez au message qui vous l'a transmis pour en recevoir un nouveau. | <span dir="rtl">هذا الرابط لم يعد صالحًا. ردوا على الرسالة التي وصلكم فيها لتتوصلوا برابط جديد.</span> | |
| Trop d'essais à la suite. Réessayez dans une minute. | <span dir="rtl">محاولات كثيرة متتالية. أعيدوا المحاولة بعد دقيقة.</span> | |
| Cette date n'est plus à confirmer. Rechargez la page. | <span dir="rtl">لم يعد هذا التاريخ بحاجة إلى تأكيد. أعيدوا تحميل الصفحة.</span> | |
| Votre réponse n'a pas pu être enregistrée. Rechargez la page et réessayez. | <span dir="rtl">تعذر تسجيل جوابكم. أعيدوا تحميل الصفحة ثم حاولوا من جديد.</span> | |
| Un problème avec votre installation ? | <span dir="rtl">هل لديكم مشكلة في التركيب؟</span> | |
| Votre demande est enregistrée. Suivez-la et répondez-nous ici : | <span dir="rtl">تم تسجيل طلبكم. تابعوه وأجيبونا هنا:</span> | |
| Signaler un problème | <span dir="rtl">الإبلاغ عن مشكلة</span> | |
| Que se passe-t-il ? | <span dir="rtl">ماذا يحدث؟</span> | |
| Une photo (facultatif) | <span dir="rtl">صورة (اختياري)</span> | |
| Écrivez quelques mots. | <span dir="rtl">اكتبوا بضع كلمات.</span> | |
| Votre message n'est pas parti. Vérifiez votre connexion, puis réessayez. | <span dir="rtl">لم تُرسل رسالتكم. تحققوا من اتصالكم ثم أعيدوا المحاولة.</span> | |
| Suivi de votre ticket | <span dir="rtl">متابعة طلبكم</span> | |
| Ce lien de suivi est invalide ou introuvable. | <span dir="rtl">رابط المتابعة هذا غير صالح أو غير موجود.</span> | |
| Lien invalide ou expiré. | <span dir="rtl">رابط غير صالح أو منتهي الصلاحية.</span> | |
| Référence | <span dir="rtl">المرجع</span> | |
| Statut | <span dir="rtl">الحالة</span> | |
| Annulé | <span dir="rtl">ملغى</span> | |
| Nouveau | <span dir="rtl">جديد</span> | |
| Planifié | <span dir="rtl">مبرمج</span> | |
| En cours | <span dir="rtl">قيد المعالجة</span> | |
| Résolu | <span dir="rtl">تم الحل</span> | |
| Clôturé | <span dir="rtl">مغلق</span> | |
| Dernière mise à jour | <span dir="rtl">آخر تحديث</span> | |
| Messages | <span dir="rtl">الرسائل</span> | |
| Vous | <span dir="rtl">أنتم</span> | |
| Notre équipe | <span dir="rtl">فريقنا</span> | |
| Votre message | <span dir="rtl">رسالتكم</span> | |
| Votre ticket est résolu. Êtes-vous satisfait(e) ? | <span dir="rtl">تم حل طلبكم. هل أنتم راضون؟</span> | |
| Note de satisfaction | <span dir="rtl">درجة الرضا</span> | |
| Rapidité | <span dir="rtl">السرعة</span> | |
| Courtoisie | <span dir="rtl">حسن التعامل</span> | |
| Résolution | <span dir="rtl">حل المشكلة</span> | |
| optionnel | <span dir="rtl">اختياري</span> | |
| Commentaire (optionnel) | <span dir="rtl">تعليق (اختياري)</span> | |
| Envoyer ma réponse | <span dir="rtl">إرسال جوابي</span> | |
| Impossible d'enregistrer votre réponse. | <span dir="rtl">تعذر تسجيل جوابكم.</span> | |
| Merci pour votre retour ! | <span dir="rtl">شكرًا على رأيكم!</span> | |
| Votre dossier | <span dir="rtl">ملفكم</span> | |
| Votre lien reste valable. Réessayez dans un instant. | <span dir="rtl">رابطكم ما زال صالحًا. أعيدوا المحاولة بعد لحظات.</span> | |
| Répondez au message qui vous l'a apporté : nous vous en renvoyons un. | <span dir="rtl">ردوا على الرسالة التي وصلكم فيها: سنرسل إليكم رابطًا جديدًا.</span> | |
| Ce lien vous est réservé : ne le transmettez pas. | <span dir="rtl">هذا الرابط خاص بكم: لا تشاركوه مع أحد.</span> | |
| Une question ? | <span dir="rtl">لديكم سؤال؟</span> | |
| À faire de votre côté | <span dir="rtl">المطلوب منكم</span> | |
| Rien pour le moment. Vous n'avez aucune action à faire. | <span dir="rtl">لا شيء حاليًا. ليس مطلوبًا منكم أي إجراء.</span> | |
| Votre devis | <span dir="rtl">عرض السعر</span> | |
| Vos devis | <span dir="rtl">عروض الأسعار</span> | |
| Lire et signer | <span dir="rtl">قراءة وتوقيع</span> | |
| Pour le lire, demandez-nous son lien. | <span dir="rtl">لقراءته، اطلبوا منا رابطه.</span> | |
| Lire le devis | <span dir="rtl">قراءة العرض</span> | |
| Demander une modification | <span dir="rtl">طلب تعديل</span> | |
| Refuser | <span dir="rtl">رفض</span> | |
| Ce devis a expiré. Demandez une modification pour en recevoir un à jour. | <span dir="rtl">انتهت صلاحية هذا العرض. اطلبوا تعديلًا لتتوصلوا بعرض محدّث.</span> | |
| Pourquoi refusez-vous ce devis ? | <span dir="rtl">لماذا ترفضون هذا العرض؟</span> | |
| Le prix | <span dir="rtl">الثمن</span> | |
| J'ai besoin de plus de temps | <span dir="rtl">أحتاج إلى مزيد من الوقت</span> | |
| J'ai choisi une autre offre | <span dir="rtl">اخترت عرضًا آخر</span> | |
| Mon projet est reporté | <span dir="rtl">تم تأجيل مشروعي</span> | |
| Une autre raison | <span dir="rtl">سبب آخر</span> | |
| Que voulez-vous changer ? | <span dir="rtl">ماذا تريدون أن تغيروا؟</span> | |
| Dites-nous pourquoi | <span dir="rtl">أخبرونا عن السبب</span> | |
| Un mot de plus (facultatif) | <span dir="rtl">إضافة (اختياري)</span> | |
| Refuser ce devis | <span dir="rtl">رفض هذا العرض</span> | |
| Envoyer ma demande | <span dir="rtl">إرسال طلبي</span> | |
| Choisissez une raison. | <span dir="rtl">اختاروا سببًا.</span> | |
| Dites-nous pourquoi en quelques mots. | <span dir="rtl">أخبرونا عن السبب في بضع كلمات.</span> | |
| Dites-nous ce que vous voulez changer. | <span dir="rtl">أخبرونا بما تريدون تغييره.</span> | |
| Ce devis n'attend plus de réponse. | <span dir="rtl">لم يعد هذا العرض ينتظر جوابًا.</span> | |
| Votre réponse nous est déjà parvenue. | <span dir="rtl">سبق أن توصلنا بجوابكم.</span> | |
| Votre réponse n'est pas partie. Réessayez, ou contactez-nous. | <span dir="rtl">لم يُرسل جوابكم. أعيدوا المحاولة أو اتصلوا بنا.</span> | |
| Vos factures | <span dir="rtl">فواتيركم</span> | |
| Aucune facture pour le moment. | <span dir="rtl">لا توجد فواتير حاليًا.</span> | |
| Émise | <span dir="rtl">صادرة</span> | |
| Payée | <span dir="rtl">مؤداة</span> | |
| En retard | <span dir="rtl">متأخرة</span> | |
| Annulée | <span dir="rtl">ملغاة</span> | |
| Total | <span dir="rtl">المجموع</span> | |
| Reste à payer | <span dir="rtl">الباقي للأداء</span> | |
| Payer par virement | <span dir="rtl">الأداء بتحويل بنكي</span> | |
| Ouvrir le PDF | <span dir="rtl">فتح ملف PDF</span> | |
| Virement | <span dir="rtl">تحويل بنكي</span> | |
| virement | <span dir="rtl">تحويل بنكي</span> | |
| chèque | <span dir="rtl">شيك</span> | |
| espèces | <span dir="rtl">نقدًا</span> | |
| carte | <span dir="rtl">بطاقة بنكية</span> | |
| Montant à virer : | <span dir="rtl">المبلغ المطلوب تحويله:</span> | |
| À l'ordre de | <span dir="rtl">لفائدة</span> | |
| RIB : | <span dir="rtl">رقم الحساب البنكي (RIB):</span> | |
| Référence à écrire sur le virement : | <span dir="rtl">المرجع الواجب كتابته على التحويل:</span> | |
| Contactez-nous pour recevoir les coordonnées bancaires. | <span dir="rtl">اتصلوا بنا للحصول على المعلومات البنكية.</span> | |
| J'ai effectué le virement | <span dir="rtl">لقد أجريت التحويل</span> | |
| Virement en vérification | <span dir="rtl">التحويل قيد التحقق</span> | |
| Date du virement | <span dir="rtl">تاريخ التحويل</span> | |
| Montant viré (MAD) | <span dir="rtl">المبلغ المحوَّل (بالدرهم)</span> | |
| Photo ou PDF du reçu (facultatif) | <span dir="rtl">صورة أو ملف PDF للوصل (اختياري)</span> | |
| Prévenir le bureau | <span dir="rtl">إخبار المكتب</span> | |
| Votre annonce n'est pas partie. Réessayez, ou contactez-nous. | <span dir="rtl">لم يُرسل إشعاركم. أعيدوا المحاولة أو اتصلوا بنا.</span> | |
| Vérifiez la date du virement. | <span dir="rtl">تحققوا من تاريخ التحويل.</span> | |
| Ce jour n'est pas encore passé : indiquez la date du virement. | <span dir="rtl">لم يحن هذا اليوم بعد: أدخلوا تاريخ التحويل.</span> | |
| Vous avez déjà annoncé un virement pour cette facture : nous le vérifions. Pour le corriger, rechargez la page. | <span dir="rtl">سبق أن أخبرتمونا بتحويل لهذه الفاتورة: نحن نتحقق منه. لتصحيحه أعيدوا تحميل الصفحة.</span> | |
| Corriger mon annonce | <span dir="rtl">تصحيح إشعاري</span> | |
| Envoyer la correction | <span dir="rtl">إرسال التصحيح</span> | |
| Autre photo ou PDF du reçu (facultatif : le premier est gardé) | <span dir="rtl">صورة أخرى أو ملف PDF للوصل (اختياري: نحتفظ بالأول)</span> | |
| Nous avons déjà vérifié votre annonce : elle ne se corrige plus. Rechargez la page, ou contactez-nous. | <span dir="rtl">لقد تحققنا من إشعاركم: لم يعد تصحيحه ممكنًا. أعيدوا تحميل الصفحة أو اتصلوا بنا.</span> | |
| Aucun document pour le moment. | <span dir="rtl">لا توجد وثائق حاليًا.</span> | |
| Vos garanties | <span dir="rtl">ضماناتكم</span> | |
| Reçu de paiement, avance | <span dir="rtl">وصل أداء، تسبيق</span> | |
| Copier | <span dir="rtl">نسخ</span> | |
| Copié | <span dir="rtl">تم النسخ</span> | |
| Copie impossible | <span dir="rtl">تعذر النسخ</span> | |
| Demander votre visite gratuite | <span dir="rtl">طلب زيارتكم المجانية</span> | |
| La signature se fait sur le devis final, après une visite technique gratuite. | <span dir="rtl">يتم التوقيع على عرض السعر النهائي، بعد زيارة تقنية مجانية.</span> | |
| Visite technique demandée : nous vous contactons pour fixer le jour. | <span dir="rtl">تم طلب الزيارة التقنية: سنتصل بكم لتحديد اليوم.</span> | |
| Visite technique faite : votre devis final est en préparation. | <span dir="rtl">تمت الزيارة التقنية: عرض السعر النهائي قيد الإعداد.</span> | |
| Visite technique prévue le 04/01/2027 à 10:00. | <span dir="rtl">الزيارة التقنية مقررة يوم 04/01/2027 على الساعة 10:00.</span> | |
| Avant la signature de votre devis DEV-…. | <span dir="rtl">قبل توقيع عرض السعر DEV-….</span> | |
| À régler | <span dir="rtl">للأداء</span> | |
| Votre lien reste valable. | <span dir="rtl">رابطكم ما زال صالحًا.</span> | |
| Votre installation | <span dir="rtl">تركيبكم</span> | |
| Suivre votre chantier | <span dir="rtl">تتبع ورشتكم</span> | |
| Suivre ou signaler une panne | <span dir="rtl">تتبع التركيب أو الإبلاغ عن عطل</span> | |

## Messages envoyés au client (question N, 02/01/2027) : éteints, jamais relus

Ils partent en arabe aux clients dont la fiche dit « arabe », dès que `ARABE_RELU` vaut `True` dans
`backend/django_core/apps/portail/messages_arabe.py`. Il s'allume avec celui des pages (un test refuse l'un sans l'autre). Corrections à reporter dans ce même fichier.

| Français | Arabe | Correction |
|---|---|---|
| Bonjour Nadia Alaoui, voici votre dossier : vos devis, vos factures et vos documents. Il s'ouvre sans mot de passe : (adresse) | <span dir="rtl">مرحبًا ⁨Nadia Alaoui⁩، إليكم ملفكم: عروض الأسعار والفواتير والوثائق. يُفتح دون كلمة مرور: (adresse)</span> | |
| Bonjour Nadia Alaoui, voici votre page de suivi pour votre installation solaire : (adresse) | <span dir="rtl">مرحبًا ⁨Nadia Alaoui⁩، إليكم صفحة تتبع تركيب نظامكم الشمسي: (adresse)</span> | |
| Votre accès à l'espace client Soleil Atlas (objet) | <span dir="rtl">حسابكم في فضاء الزبون: ⁨Soleil Atlas⁩</span> | |
| Votre accès à l'espace client de Soleil Atlas est ouvert. | <span dir="rtl">تم فتح حسابكم في فضاء الزبون لدى ⁨Soleil Atlas⁩.</span> | |
| Connectez-vous ici : (adresse) | <span dir="rtl">سجلوا الدخول من هنا: (adresse)</span> | |
| Identifiant : … | <span dir="rtl">اسم المستخدم: …</span> | |
| Mot de passe temporaire : … | <span dir="rtl">كلمة المرور المؤقتة: …</span> | |
| Il vous sera demandé de le changer à la première connexion. | <span dir="rtl">سيُطلب منكم تغييرها عند أول دخول.</span> | |
| Invitation à l'espace client Soleil Atlas (objet) | <span dir="rtl">دعوة إلى فضاء الزبون: ⁨Soleil Atlas⁩</span> | |
| Un accès à l'espace client de Nadia Alaoui chez Soleil Atlas vous est ouvert. | <span dir="rtl">تمت دعوتكم إلى فضاء الزبون الخاص بـ ⁨Nadia Alaoui⁩ لدى ⁨Soleil Atlas⁩.</span> | |
| Ouvrez ce lien pour choisir votre mot de passe : | <span dir="rtl">افتحوا هذا الرابط لاختيار كلمة المرور:</span> | |
| Ce lien expire le 09/01/2027 à 10:00. | <span dir="rtl">ينتهي هذا الرابط يوم ⁨09/01/2027⁩ على الساعة ⁨10:00⁩.</span> | |
| Pour revenir plus tard, avec cette adresse e-mail : (adresse) | <span dir="rtl">للعودة لاحقًا، بعنوان البريد الإلكتروني هذا: (adresse)</span> | |

## Page d'invitation : déjà visible des clients, jamais relue

Elle existait sur `main` avant la règle D-PP-28 : son bouton « AR » est affiché. À relire **en premier**. Corrections à reporter dans
`frontend/src/features/portail/langue.js`. Elle tutoie, les autres pages vouvoient (أنتم) : à accorder.

| Français | Arabe | Correction |
|---|---|---|
| Rejoindre l’espace client | <span dir="rtl">الانضمام إلى فضاء الزبون</span> | |
| Ce lien d’invitation est incomplet. Ouvrez-le depuis l’e-mail reçu. | <span dir="rtl">رابط الدعوة غير كامل. افتحه من البريد الإلكتروني الذي توصلت به.</span> | |
| Vérification de votre invitation… | <span dir="rtl">جارٍ التحقق من دعوتك…</span> | |
| Ce lien d’invitation n’est plus valable : il a expiré, a déjà servi ou a été retiré. | <span dir="rtl">رابط الدعوة لم يعد صالحًا: انتهت مدته أو سبق استعماله أو تم سحبه.</span> | |
| Demandez une nouvelle invitation à la personne qui vous a invité. | <span dir="rtl">اطلب دعوة جديدة من الشخص الذي دعاك.</span> | |
| Vous avez déjà créé votre compte ? Connectez-vous. | <span dir="rtl">هل سبق أن أنشأت حسابك؟ سجّل الدخول.</span> | |
| La vérification n’a pas abouti. Votre connexion est peut-être coupée. | <span dir="rtl">تعذر التحقق. ربما انقطع الاتصال بالإنترنت.</span> | |
| Réessayer | <span dir="rtl">إعادة المحاولة</span> | |
| Choisissez le mot de passe de votre compte. | <span dir="rtl">اختر كلمة المرور لحسابك.</span> | |
| Mot de passe | <span dir="rtl">كلمة المرور</span> | |
| Confirmez le mot de passe | <span dir="rtl">تأكيد كلمة المرور</span> | |
| Les deux mots de passe ne correspondent pas. | <span dir="rtl">كلمتا المرور غير متطابقتين.</span> | |
| Créer mon compte | <span dir="rtl">إنشاء حسابي</span> | |
| Compte créé — vous pouvez maintenant vous connecter. | <span dir="rtl">تم إنشاء الحساب. يمكنك الآن تسجيل الدخول.</span> | |
| L’invitation n’a pas pu être acceptée. | <span dir="rtl">تعذر قبول الدعوة.</span> | |
| Se connecter | <span dir="rtl">تسجيل الدخول</span> | |
| Votre identifiant : | <span dir="rtl">اسم المستخدم الخاص بك:</span> | |
