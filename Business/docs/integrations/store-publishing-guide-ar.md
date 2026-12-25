# جَدِّد — دليل النشر على Google Play و Apple App Store (خطوة بخطوة)

- **التاريخ:** 25 ديسمبر 2026 — محدّث بعد Sprint 9. التفاصيل التقنية في [تكاملات Sprint 9](./sprint-9-integrations.md).
- **لمن:** `@i-radi`
- **مرتبط بـ:** [قائمة فحص الإنتاج](./production-go-live-checklist-ar.md) · [التقرير الشامل للتكاملات](./integrations-master-report-ar.md)
- **بيانات التطبيق في الكود (`Mobile/app.config.js`):** الحزمة و Bundle ID = `com.jadded.app` · مشروع Expo = `jadded` · المالك = `radialprofs-team`

> **تنبيه دقة:** أسماء القوائم والأزرار في لوحات Google و Apple بتتغير من وقت للتاني. الخطوات هنا مكتوبة من المعرفة العامة بالمنصتين ولم أفتح اللوحات بنفسي للتأكد من الشكل الحالي. لو لقيت اسم زرار مختلف دوّر على أقرب معنى، والمتطلبات نفسها هي الثابتة.

---

## 0. قبل ما تبدأ في أي متجر

### 0.1 شروط لازم تكون جاهزة
| # | الشرط | ليه | الحالة |
| :-: | :--- | :--- | :--- |
| 1 | Sprint 8 و9 منشورين على الإنتاج (الـ API والويب والموبايل مع بعض) | التطبيق القديم مش هيعرف يسجّل حساب | تعمله أنت |
| 2 | **بناء متجر جديد** (وحدات أصلية جديدة: Sentry، ضغط الفيديو، `expo-video`) | مش بتشتغل في Expo Go ولا في النسخ القديمة | تعمله أنت |
| 3 | سياسة الخصوصية منشورة: `https://<web-host>/privacy` — **حالياً مسودة**: لازم بيانات الكيان ومراجعة محامٍ قبل الرفع | المتجرين بيطلبوا رابط | مسودة |
| 4 | رابط حذف الحساب العام: `https://<web-host>/delete-account` | إلزامي في المتجرين | موجود |
| 5 | حذف الحساب من جوه التطبيق | إلزامي في المتجرين | موجود |
| 6 | صفحة دعم: `https://<web-host>/contact` وفيها `NEXT_PUBLIC_SUPPORT_EMAIL` / `NEXT_PUBLIC_SUPPORT_WHATSAPP` | Apple بتطلب Support URL | مسودة |
| 7 | حسابين للمراجعين (إيميل وباسورد) عليهم إعلانات منشورة — القسم 0.4 | المراجع لازم يدخل من غير كود تحقق | تعمله أنت |
| 8 | متغيرات EAS لبيئة production مضبوطة | وإلا التطبيق هيكلم `localhost` | قائمة الفحص، بند 16 |
| 9 | الإبلاغ عن المحتوى + حظر المستخدم + وسيلة تواصل | سياسة المحتوى اللي بينشره المستخدمون في المتجرين | موجود |

> **سياسة المحتوى:** Apple (البند 1.2) و Google (سياسة User Generated Content) بيطلبوا الإبلاغ عن المحتوى **وحظر المستخدم المسيء**. الاتنين بقوا موجودين في صفحة الإعلان (`STORY-060`).

> **✅ خبر كويس:** بما إن الإطلاق مجاني ومفيش بيع باقات جوه التطبيق، مشكلة Apple مع بيع الاشتراكات خارج الشراء الداخلي (البند 3.1.1) مش موجودة في الإطلاق.

### 0.2 المواد اللي هتحتاجها (جهّزها مرة واحدة)
| المادة | المواصفات | للمتجر |
| :--- | :--- | :--- |
| أيقونة التطبيق | 512×512 PNG | Google |
| صورة الواجهة (Feature graphic) | 1024×500 PNG أو JPG | Google |
| لقطات شاشة موبايل | من 2 إلى 8، طولية | Google |
| لقطات شاشة آيفون 6.9 بوصة | مقاس الشاشة الكبيرة (مثلاً 1320×2868) — 3 على الأقل | Apple |
| لقطات آيباد 13 بوصة | **مش مطلوبة** (دعم التابلت مقفول: `supportsTablet: false`) | Apple |
| اسم التطبيق | حتى 30 حرف — مقترح: «جَدِّد - مستعمل برج العرب» | الاتنين |
| وصف قصير | حتى 80 حرف | Google |
| وصف كامل | حتى 4000 حرف، عربي وإنجليزي | الاتنين |
| كلمات مفتاحية | حتى 100 حرف مفصولة بفواصل | Apple |
| إيميل الدعم ورقم التواصل | بيظهر للعامة | الاتنين |

**اللقطات الخمس المقترحة:** الصفحة الرئيسية بإعلانات حقيقية · كارت الحالة في صفحة الإعلان · فلتر «أفراد فقط» · نشر إعلان بالصور · زر واتساب مع نصيحة الأمان.

### 0.3 تجهيز جهازك (مرة واحدة)
افتح الترمينال في فولدر المشروع:

```powershell
cd Mobile
```

```powershell
npm install --global eas-cli
```

```powershell
eas login
```

```powershell
eas whoami
```

**التأكد:** الأمر الأخير بيطبع اسم حسابك، والحساب عضو في `radialprofs-team`.

### 0.4 حسابات المراجعين
حسابات عادية تماماً: مفيش باب خلفي ولا بيانات دخول ثابتة في الكود.

1. سجّل **حسابين** (واحد لكل متجر، والتاني احتياطي لأن المراجع ممكن يجرّب حذف الحساب) بإيميلات أنت مالكها، وأكّدهم بكود الإيميل. كل حساب برقم تليفون حقيقي مختلف (الرقم ما ينفعش يتكرر).
2. لو خيار `RequireWhatsAppOtpOnFirstListing` شغال: من لوحة الأدمن ← المستخدمين ← **Verify phone** (مع سبب).
3. انشر إعلان واحد على الأقل لكل حساب ووافق عليه، وخليه حي طول المراجعة (جدّده قبل ما يخلص الـ 30 يوم). وخلي إعلان لبائع تاني منشور عشان المراجع يقدر يجرّب الحظر والإبلاغ.
4. اكتب بيانات الدخول **في Play Console و App Store Connect بس** (مش في git ولا في أي مستند). غيّر الباسورد بعد الموافقة.

> **English note for reviewers' accounts:** these are ordinary accounts with no special access or fixed credentials. Register two with mailboxes you control and unique phone numbers, verify them by email code, use Admin "Verify phone" if WhatsApp verification is required, keep at least one approved listing live on each plus one from another seller, store the credentials only in Play Console / App Store Connect, and change the passwords after approval.

### 0.5 إعدادات Sprint 9
| الإعداد | مكانه | الغرض |
| :--- | :--- | :--- |
| `APPLE_TEAM_ID`، `IOS_BUNDLE_ID`، `ANDROID_PACKAGE_NAME`، `ANDROID_CERT_SHA256` (مفصولة بفواصل) | GitHub variables | فتح روابط الإعلانات في التطبيق (`/.well-known`) |
| `OAuth__Apple__TeamId`، `OAuth__Apple__KeyId` | `CLOUDRUN_API_ENV_VARS` | إلغاء ربط Apple عند حذف الحساب |
| `OAuth__Apple__PrivateKey` (ملف `.p8` بتاع Sign in with Apple) | Secret Manager ← `CLOUDRUN_API_SECRETS` | نفس الغرض |
| أقل إصدار ولينك المتجر لكل منصة | لوحة الأدمن ← `/admin/plans` (Feature flags) | شاشة التحديث الإجباري. فاضي = محدش يتمنع. **ما ترفعش الحد قبل ما النسخة الجديدة تبقى على المتجر** |
| `OAuth__Apple__ClientIds__0` = `com.jadded.app` | `CLOUDRUN_API_ENV_VARS` | الدخول بـ Apple وإلغاؤه |
| `EXPO_PUBLIC_WEB_URL` | EAS (production) | الدومين اللي التطبيق بيفتح روابطه — تغييره محتاج بناء جديد |
| `EXPO_PUBLIC_SENTRY_DSN`، `SENTRY_ORG`، `SENTRY_PROJECT`، `SENTRY_AUTH_TOKEN` | EAS (التوكن كسر) | تتبع الأخطاء وخرائط المصدر |

**مفتاح Apple للإلغاء:** <https://developer.apple.com/account/resources/authkeys/list> ← **+** ← فعّل **Sign in with Apple** ← نزّل `.p8` (مرة واحدة). قيمته في Secret Manager ومربوطة في `CLOUDRUN_API_SECRETS` بـ `OAuth__Apple__PrivateKey=<اسم السر>:latest` (مع تكرار الأربعة الافتراضية). من غيره الحذف شغال لكن ربط Apple مش بيتلغي. (تأكد من الخطوات من وثائق Apple الحالية.)

**التأكد من روابط التطبيق:** `https://<web-host>/.well-known/apple-app-site-association` و`/.well-known/assetlinks.json` بيرجعوا JSON (مش `404`)، ولينك إعلان من واتساب بيفتح التطبيق على جهاز حقيقي.

---

## الجزء الأول — Google Play

### 1. فتح حساب المطوّر
1. افتح <https://play.google.com/console/signup>.
2. سجّل الدخول بحساب Google اللي هيبقى مالك التطبيق (يفضّل إيميل خاص بالمشروع مش الشخصي).
3. اختار نوع الحساب: **Yourself** (شخصي) أو **An organization** (شركة — بيطلب رقم D-U-N-S).
4. املأ: اسم المطوّر اللي هيظهر للناس، إيميل التواصل، رقم التليفون.
5. ادفع رسوم التسجيل **25$** مرة واحدة.
6. كمّل **توثيق الهوية**: صورة بطاقة أو جواز، وممكن يطلب إثبات عنوان.
7. للحساب الشخصي: نزّل تطبيق **Google Play Console** على موبايل أندرويد وسجّل الدخول عشان توثيق الجهاز.
8. استنى إيميل قبول التوثيق (من ساعات لأيام).

> **قاعدة مهمة للحساب الشخصي الجديد:** لازم تعمل **اختبار مغلق بـ 12 مختبِر على الأقل لمدة 14 يوم متصلة** قبل ما يسمحلك تنشر للعامة. يعني ابدأ الخطوات دي **قبل الإطلاق بـ 3 أسابيع على الأقل**. حساب الشركة مش عليه القاعدة دي.

### 2. إنشاء التطبيق
1. من الصفحة الرئيسية للوحة: **Create app**.
2. **App name:** جَدِّد
3. **Default language:** Arabic – ar
4. **App or game:** App
5. **Free or paid:** Free
6. علّم على الإقرارين (سياسات المطوّرين وقوانين التصدير).
7. **Create app**.

### 3. بناء أول نسخة ورفعها يدوي
أول رفع لازم يكون يدوي من اللوحة؛ الرفع الآلي بييجي بعده.

1. ابنِ نسخة الإنتاج:

```powershell
eas build --platform android --profile production
```

2. أول مرة هيسألك عن Keystore: اختار إن EAS ينشئه ويحتفظ بيه (**Generate new keystore**).
3. استنى البناء يخلص (10–20 دقيقة) ونزّل ملف `.aab` من اللينك اللي بيطلع.
4. **التأكد:** ملف بامتداد `.aab` نزل على جهازك.

> بديل: شغّل `deploy-mobile-eas.yml` يدوياً من GitHub ← Actions، أو ادفع Tag بصيغة `mobile-v1.0.0`. الخطة المجانية ≈ 15 بناء أندرويد شهرياً.

### 4. إعداد الاختبار المغلق (Closed testing)
1. من القائمة الجانبية: **Test and release ← Testing ← Closed testing**.
2. افتح المسار الافتراضي (**Alpha**) ← **Manage track**.
3. تبويب **Countries / regions** ← **Add countries** ← اختار **Egypt**.
4. تبويب **Testers** ← **Create email list** ← سمّيها `jadded-testers` ← أضف **12 إيميل Gmail على الأقل** (ضيف 15–20 احتياطي) ← **Save**.
5. تبويب **Releases** ← **Create new release**.
6. في **App integrity** سيب **Play App Signing** مفعّل (الافتراضي).
7. ارفع ملف `.aab`.
8. **Release name:** `1.0.0 (1)` · **Release notes:** «النسخة التجريبية الأولى».
9. **Next** ← **Save** (لسه ما تبعتش للمراجعة — لازم تكمّل الخطوة 5 الأول).

### 5. استكمال بيانات التطبيق (Dashboard ← Set up your app)
اللوحة هتعرض قائمة مهام؛ افتح كل واحدة:

| المهمة | تختار إيه |
| :--- | :--- |
| **Privacy policy** | الصق `https://<web-host>/privacy` |
| **App access** | **All or some functionality is restricted** ← أضف إيميل وباسورد الحساب التجريبي وأي تعليمات |
| **Ads** | **No, my app does not contain ads** |
| **Content rating** | ابدأ الاستبيان ← الفئة **Utility / Productivity / Other** ← جاوب بصدق: فيه تواصل بين المستخدمين ومشاركة محتوى ← احفظ واحسب التصنيف |
| **Target audience** | **18 and over** فقط (أسهل، ويعفيك من سياسات الأطفال) |
| **News app** | **No** |
| **Data safety** | الجدول بالأسفل |
| **Government apps** | **No** |
| **Financial features** | **My app doesn't provide any financial features** |
| **Health** | مفيش |

**Data safety — إيه اللي تعلنه (حسب الكود الحالي؛ راجع التصنيفات على النموذج الحالي):**

| نوع البيانات | بيتجمع؟ | بيتشارك مع طرف تالت؟ | الغرض |
| :--- | :-: | :-: | :--- |
| الاسم | نعم | لا | إدارة الحساب |
| البريد الإلكتروني | نعم | لا | إدارة الحساب، التواصل |
| رقم التليفون | نعم | **نعم — بيظهر للمستخدمين المسجلين عند كشف التواصل** | وظيفة التطبيق |
| الصور | نعم | لا (بتظهر للعامة كجزء من الإعلان) | وظيفة التطبيق |
| الفيديو | نعم (اختياري) | لا (بيتعرض كجزء من الإعلان) | وظيفة التطبيق |
| الصوت (صوت الفيديو) | نعم (اختياري) | لا | وظيفة التطبيق |
| سجلات الأعطال (Sentry) | نعم | لا (مزوّد معالجة) — تأكد من تعريف «المشاركة» الحالي | التشخيص |
| معرّف المستخدم | نعم | لا | إدارة الحساب |
| معرّف الجهاز (توكن الإشعارات) | نعم | لا | الإشعارات |
| الموقع الدقيق | **لا** | — | التطبيق بيستخدم الحي اللي بتختاره بس |
| تفاعلات التطبيق (مثل كشف رقم البائع) | نعم | لا | وظيفة التطبيق والتحليلات الداخلية |

- **Is all data encrypted in transit?** Yes
- **Do you provide a way for users to request that their data be deleted?** Yes ← الصق `https://<web-host>/delete-account`

### 6. صفحة المتجر
1. **Grow users ← Store presence ← Store settings:**
   - **App category:** Shopping
   - **Contact details:** الإيميل، والموقع.
2. **Main store listing:**
   - **App name**، **Short description**، **Full description** (عربي).
   - ارفع الأيقونة، صورة الواجهة، ولقطات الشاشة.
   - **Save**.
3. لإضافة الإنجليزية: **Manage translations ← Add your own translation ← English**.

### 7. إرسال الاختبار المغلق للمراجعة
1. ارجع **Closed testing ← Releases** ← افتح النسخة المحفوظة ← **Review release**.
2. لو فيه أخطاء حمراء صلّحها (التحذيرات الصفرا مش بتمنع).
3. **Start roll-out to Closed testing**.
4. من **Publishing overview** ← **Send changes for review**.
5. استنى موافقة جوجل (غالباً من ساعات لأيام قليلة).

### 8. تشغيل المختبِرين (أهم 14 يوم)
1. بعد الموافقة: **Closed testing ← Testers** ← انسخ **Copy link** (رابط الاشتراك).
2. ابعت اللينك للـ 12+ مختبِر واطلب منهم:
   - يفتحوا اللينك **بنفس إيميل Gmail** اللي ضفته ← **Become a tester**.
   - ينزّلوا التطبيق من لينك Google Play اللي بيظهر.
   - **ما يمسحوش التطبيق** لمدة 14 يوم ويفتحوه كل كام يوم.
3. تابع العدد من اللوحة: لازم يفضل **12 مشترك أو أكتر لمدة 14 يوم متصلة**. لو حد خرج العدّاد ممكن يتأثر — عشان كده ضيف احتياطي.
4. خلال الفترة ارفع تحديث أو اتنين لو فيه إصلاحات (بيبيّن إن الاختبار حقيقي).

### 9. طلب الوصول للإنتاج
1. بعد 14 يوم: **Dashboard** ← **Apply for production access**.
2. جاوب الأسئلة: عملت الاختبار إزاي، جالك تعليقات إيه، غيّرت إيه بناءً عليها، ومين جمهور التطبيق. اكتب إجابات حقيقية ومفصلة.
3. استنى الرد (غالباً خلال أسبوع).

### 10. النشر للعامة
1. **Test and release ← Production** ← **Create new release**.
2. **Add from library** واختار آخر نسخة من الاختبار المغلق (أو ارفع `.aab` جديد).
3. تبويب **Countries / regions** ← أضف **Egypt**.
4. **Review release** ← **Start roll-out to Production**.
5. **Publishing overview ← Send changes for review**.
6. بعد الموافقة التطبيق بيظهر على المتجر خلال ساعات.

### 11. خطوتين مهمتين بعد أول رفع
**(أ) بصمة التوقيع للدخول بجوجل:**
1. **Test and release ← Setup ← App signing**.
2. انسخ **SHA-1 certificate fingerprint** تحت **App signing key certificate**.
3. افتح <https://console.cloud.google.com/apis/credentials> ← الـ OAuth Client من نوع Android ← أضف البصمة دي (أو أنشئ Client تاني بيها).
4. **التأكد:** الدخول بجوجل شغال في النسخة المنزّلة **من المتجر** (مش بس نسخة التجربة).

**(ب) الرفع الآلي للتحديثات الجاية (اختياري):**
1. في Google Cloud ← **IAM & Admin ← Service Accounts** ← أنشئ حساب خدمة ← **Keys ← Add key ← JSON** ونزّل الملف.
2. فعّل **Google Play Android Developer API** في نفس المشروع.
3. في Play Console ← **Users and permissions ← Invite new users** ← الصق إيميل حساب الخدمة ← اديله صلاحية إدارة النسخ على تطبيق جَدِّد.
4. ارفع ملف الـ JSON لـ EAS (ما تحطوش في git):

```powershell
eas credentials --platform android
```

5. بعدها أي تحديث:

```powershell
eas submit --platform android --latest
```

> إعداد `eas.json` بيرفع على مسار **Internal testing** كـ **مسودة (Draft)**. بعد الرفع ادخل Play Console وانقلها (Promote) للمسار المطلوب وابعتها.

---

## الجزء الثاني — Apple App Store

### 12. فتح حساب المطوّر
1. لازم Apple ID عليه **المصادقة الثنائية** مفعّلة.
2. الأسهل: نزّل تطبيق **Apple Developer** على آيفون ← **Account ← Enroll Now**. أو من الويب: <https://developer.apple.com/programs/enroll/>.
3. اختار **Individual** (فرد) أو **Organization** (شركة — بيطلب D-U-N-S).
4. املأ بياناتك بالاسم القانوني بالظبط زي البطاقة، ووثّق الهوية.
5. ادفع **99$** (اشتراك سنوي).
6. استنى التفعيل (من ساعات ليومين).

> **عن النشر على حساب صديق:** ممكن تقنياً، لكن اسم البائع اللي هيظهر في المتجر هيبقى اسمه، وهو المسؤول قانوناً قدام Apple، ومعرّفات «الدخول بـ Apple» مربوطة بفريقه، فنقل التطبيق لحسابك بعدين هيحتاج ترحيل للمستخدمين اللي سجلوا بـ Apple. **التوصية:** حساب باسمك من الأول، أو أجّل iOS وأطلق ويب + أندرويد.

### 13. تسجيل معرّف التطبيق (App ID)
EAS بيعمل ده تلقائي في الخطوة 15، لكن لو عايز تعمله يدوي أو تتأكد:
1. افتح <https://developer.apple.com/account/resources/identifiers/list>.
2. اضغط **+** ← **App IDs** ← **Continue** ← **App** ← **Continue**.
3. **Description:** Jadded · **Bundle ID:** Explicit ← `com.jadded.app`.
4. في **Capabilities** علّم: **Sign In with Apple** و **Push Notifications** (و **Associated Domains** لما الدومين يجهز).
5. **Continue ← Register**.
6. أضف في إعدادات الـ API: `OAuth__Apple__ClientIds__0=com.jadded.app` (قائمة الفحص، بند 16).

### 14. إنشاء التطبيق في App Store Connect
1. افتح <https://appstoreconnect.apple.com> ← **Apps** ← **+** ← **New App**.
2. **Platforms:** iOS
3. **Name:** جَدِّد (لازم يكون فريد على المتجر كله — لو مأخوذ جرّب «جَدِّد - Jadded»).
4. **Primary Language:** Arabic
5. **Bundle ID:** اختار `com.jadded.app` من القائمة.
6. **SKU:** `jadded-ios-001`
7. **User Access:** Full Access ← **Create**.

### 15. بناء نسخة iOS

```powershell
eas build --platform ios --profile production
```

1. هيطلب تسجيل الدخول بـ Apple ID وكود المصادقة الثنائية.
2. وافق إن EAS ينشئ: **Distribution Certificate**، **Provisioning Profile**، و **Push Notifications key**.
3. استنى البناء (15–30 دقيقة).
4. **التأكد:** البناء حالته **Finished** في <https://expo.dev>.

### 16. رفع النسخة
**(أ) أنشئ مفتاح API (مرة واحدة):**
1. App Store Connect ← **Users and Access** ← تبويب **Integrations** ← **App Store Connect API**.
2. **Generate API Key** (أو **+**) ← **Name:** EAS Submit · **Access:** App Manager ← **Generate**.
3. نزّل ملف `.p8` (**مرة واحدة بس** — احتفظ بيه في مكان آمن خارج git) ودوّن **Key ID** و **Issuer ID**.

**(ب) ارفع:**

```powershell
eas submit --platform ios --latest
```

اختار استخدام App Store Connect API Key وادخّل الملف والمعرّفين لما يطلبهم.

**(ج) التأكد:** بعد 10–30 دقيقة النسخة بتظهر في App Store Connect ← التطبيق ← **TestFlight**.

### 17. اختبار TestFlight
1. في **TestFlight** افتح النسخة ← لو ظهر **Missing Compliance** اضغط **Manage** ← جاوب إن التطبيق بيستخدم تشفير قياسي معفي فقط (HTTPS).
2. **Internal Testing** ← **+** ← أنشئ مجموعة ← أضف نفسك وأي حد من الفريق.
3. نزّل تطبيق **TestFlight** على الآيفون، اقبل الدعوة، ونزّل جَدِّد.
4. **التأكد:** نفّذ الاختبار الشخصي الكامل (قائمة الفحص، بند 11) على الآيفون، وخصوصاً: الدخول بـ Apple، الدخول بجوجل، رفع صورة من الكاميرا، وصول إشعار، حذف الحساب.

### 18. بيانات التطبيق
من صفحة التطبيق في App Store Connect:

**App Information:**
- **Subtitle** (حتى 30 حرف): «بيع واشتري من جيرانك»
- **Category:** Primary = Shopping
- **Content Rights:** التطبيق مش بيعرض محتوى طرف تالت مملوك لغيرك.
- **Age Rating** ← **Edit** ← جاوب الاستبيان (فيه محتوى من المستخدمين وتواصل بينهم).

**Pricing and Availability:**
- **Price:** Free
- **Availability:** Egypt (أو كل الدول).

**App Privacy:**
1. **Privacy Policy URL:** `https://<web-host>/privacy`
2. **Get Started** ← اختار إنك بتجمع بيانات ← علّم:
   - **Contact Info:** Name، Email Address، Phone Number
   - **User Content:** Photos or Videos، Audio Data (صوت الفيديو)، Other User Content (نص الإعلان)
   - **Identifiers:** User ID، Device ID
   - **Diagnostics:** Crash Data (Sentry) · **Usage Data:** Product Interaction
3. لكل نوع: الغرض **App Functionality**، **Linked to the user: Yes**، **Used for tracking: No**.
4. **Publish**.

### 19. صفحة النسخة (1.0)
1. من القائمة: **iOS App ← 1.0 Prepare for Submission**.
2. ارفع لقطات الشاشة (آيفون 6.9 بوصة، وآيباد لو مدعوم).
3. **Promotional Text**، **Description**، **Keywords** (مثال: مستعمل,برج العرب,أجهزة,عفش,غسالة,تلاجة,بيع,شراء).
4. **Support URL:** `https://<web-host>/contact` · **Marketing URL:** `https://<web-host>`
5. **Build** ← **+** ← اختار النسخة اللي رفعتها.
6. **App Review Information:**
   - **Sign-in required** ← إيميل وباسورد الحساب التجريبي.
   - **Contact Information:** اسمك، تليفونك، إيميلك.
   - **Notes** (بالإنجليزي) — انسخ وعدّل:

     > Jadded is a free local marketplace for used home goods in Borg El Arab, Egypt. Users post listings with photos; buyers contact sellers directly by phone or WhatsApp. There are no in-app purchases and no payments in this version. Users can report any listing (Report button on the listing page) and delete their account from Account → Delete my account. Sign in with Apple and Google are both available. Demo account credentials are provided above.

7. **Version Release:** **Manually release this version** (عشان تختار يوم الإطلاق بنفسك).
8. **Add for Review** ← **Submit to App Review**.

### 20. بعد الإرسال
- المراجعة غالباً بتاخد من يوم لـ 3 أيام.
- لو اترفض هتلاقي السبب في **App Review** داخل App Store Connect. رد من هناك أو ارفع نسخة مصحّحة.
- بعد **Approved** وبما إنك اخترت النشر اليدوي: **Release This Version** يوم الإطلاق.

**أشهر أسباب الرفض لتطبيق زي جَدِّد وإزاي تتفاداها:**

| البند | السبب | الحل |
| :-- | :--- | :--- |
| 1.2 | مفيش حظر مستخدم / مفيش وسيلة تواصل | «حظر البائع» في صفحة الإعلان + صفحة اتصل بنا |
| 2.1 | الحساب التجريبي مش شغال أو التطبيق فاضي | حساب مجرّب + إعلانات حقيقية وقت المراجعة |
| 4.8 | مفيش «الدخول بـ Apple» مع وجود جوجل | موجود — اتأكد إنه شغال في نسخة TestFlight |
| 5.1.1 | نص إذن الكاميرا/الصور مش واضح، أو مفيش حذف حساب | `STORY-060` + الحذف موجود |
| 3.1.1 | بيع محتوى رقمي خارج الشراء الداخلي | مش منطبق في الإطلاق المجاني — ما تفتحش الدفع في iOS قبل قرار |
| 2.3 | لقطات الشاشة مش مطابقة للتطبيق | خد اللقطات من النسخة الفعلية |

---

## الجزء الثالث — التحديثات بعد النشر

1. ارفع رقم النسخة في `Mobile/app.config.js` (`version`). رقم البناء بيزيد تلقائي (`autoIncrement`).
2. ابنِ للمنصتين:

```powershell
eas build --platform all --profile production
```

3. ارفع:

```powershell
eas submit --platform android --latest
```

```powershell
eas submit --platform ios --latest
```

4. **Google:** النسخة بتوصل Internal كمسودة ← انقلها لـ Production ← Roll-out.
5. **Apple:** أنشئ نسخة جديدة (**+ Version**) ← اختار البناء ← اكتب «What's New» ← Submit.

6. بعد ما النسخة تبقى متاحة على المتجر **فقط**، ممكن ترفع أقل إصدار من `/admin/plans`.

> التحديث الفوري من غير مراجعة (OTA) مش متاح حالياً — `expo-updates` مش مثبتة. أي تغيير محتاج نسخة جديدة ومراجعة.

---

## ملخص زمني واقعي

| الخطوة | المدة التقريبية |
| :--- | :--- |
| فتح حساب Google Play وتوثيقه | 1–5 أيام |
| مراجعة أول رفع للاختبار المغلق | 1–3 أيام |
| الاختبار المغلق الإلزامي | **14 يوم** |
| طلب الوصول للإنتاج | حتى 7 أيام |
| **إجمالي Google Play** | **≈ 3–4 أسابيع** |
| فتح حساب Apple | 1–2 يوم |
| البناء + TestFlight + البيانات | 1–2 يوم |
| مراجعة Apple | 1–3 أيام (أكتر لو اترفض) |
| **إجمالي Apple** | **≈ أسبوع** |

**الخلاصة:** ابدأ حساب Google Play والاختبار المغلق **بدري جداً** — هو أطول حاجة في الطريق. والويب يطلع يوم الإطلاق من غير ما يستنى أي متجر.
