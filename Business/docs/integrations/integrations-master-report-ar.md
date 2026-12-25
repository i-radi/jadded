# جَدِّد (Jadded) — التقرير الشامل للتكاملات (عربي)

- **تاريخ المراجعة:** 25 ديسمبر 2026 — بعد Sprints 1–9. ويشمل قصة الفيديو (`STORY-038`).
- **النسخة الإنجليزية المطابقة:** [integrations-master-report-en.md](./integrations-master-report-en.md) (نفس الأقسام ونفس الترقيم).
- **النطاق:** `API/`، `db/`، `Web/`، `Mobile/`، `.github/workflows/`، `docker-compose.yml`، وملفات `Business/docs/integrations/sprint-2…9-integrations.md`.
- **قاعدة الأمان:** هذا الملف **لا يحتوي أي قيمة سرّية** — أسماء المتغيرات فقط. لا تلصق أي مفتاح حقيقي في git أو PR أو Issue أو في هذا الملف.
- **كيف تقرأ عمود «الحالة»:** يصف ما يفعله **الكود وإعدادات النشر الموجودة في المستودع**. هل القيمة مضبوطة فعلاً في GitHub أو Google Cloud أو Expo أو لوحة المزوّد؟ هذا **لا يمكن معرفته من المستودع** — خطوة «التحقق» في كل قسم هي طريقة التأكد.

- **قرارات الإطلاق (`@i-radi`، 24 ديسمبر 2026) المنعكسة بالأسفل:** الإطلاق **مجاني بالكامل بحدود إعلانات**، فلا يلزم أي تكامل دفع للطلوع. وعند فتح الدفع ستكون هناك **بوابة واحدة فقط — Paymob أولاً، و Kashier فقط إن تعذّر Paymob** — وتُحذف باقي محوّلات الدفع (`STORY-069`، Sprint 12). لذلك صفوف الدفع أولويتها `P2 Growth`.
- **وثائق مرافقة:** [قائمة فحص الإنتاج](./production-go-live-checklist-ar.md) · [دليل النشر على المتاجر](./store-publishing-guide-ar.md) · [قصص Sprints 8–12](../04-jadded-sprints-8-12-roadmap-and-stories.md). تفاصيل قيم Sprint 8 في [sprint-8-integrations.md](./sprint-8-integrations.md)، وقيم Sprint 9 في [sprint-9-integrations.md](./sprint-9-integrations.md). **لم يُشغَّل أي شيء من Sprint 8 و9 على جهاز أو متصفح أو PostgreSQL ببيانات شبيهة بالإنتاج أو مشروع GCP أو حساب مزوّد حقيقي.**

| الحالة | المعنى |
| :--- | :--- |
| `Working` (يعمل) | تنفيذ حقيقي ومُفعّل افتراضياً ولا يحتاج حساباً إضافياً |
| `Not Configured` (غير مُعدّ) | التنفيذ الحقيقي موجود لكنه خامل أو يفشل حتى تضيف الحسابات والمفاتيح |
| `Partial` (جزئي) | يعمل لبعض المسارات مع نواقص محددة في الكود |
| `Stubbed` (وهمي) | المتاح فقط تنفيذ وهمي أو يكتب في اللوج |
| `Missing` (مفقود) | لا يوجد تنفيذ في المستودع |

---

## 1. جدول الملخص الشامل

| # | التكامل | الحالة | الطبقة | الحسابات / الخدمات المطلوبة | أسماء المتغيرات / الأسرار | أين تُضبط | الأولوية |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **PostgreSQL / Neon** | Not Configured | API | مشروع Neon (اتصال Pooled + اتصال Direct) | `DATABASE_URL`, `DIRECT_DATABASE_URL` | Secret Manager ← Cloud Run (`--set-secrets`)؛ محلياً: `ConnectionStrings__Database` | **P0 Blocker** |
| 2 | **مشغّل ترحيلات قاعدة البيانات** | Working | API | لا شيء | `Migrations__Enabled` (=`true` من الـ workflow) | مكتوب في `production-cd.yml` | P0 Blocker |
| 3 | **مفتاح توقيع JWT + مفتاح التشفير** | Not Configured | API | لا شيء (يُولَّدان محلياً) | `Auth__SigningKey` ← السر `AUTH_SIGNING_KEY`؛ `Secrets__EncryptionKey` ← السر `SECRETS_ENCRYPTION_KEY` | Secret Manager | **P0 Blocker** |
| 4 | **حساب الأدمن الأول (Bootstrap)** | Not Configured | API / CI | لا شيء | `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_FULLNAME`، والسر `BOOTSTRAP_ADMIN_PASSWORD` | GitHub variable أو secret؛ كلمة السر في Secret Manager | **P0 Blocker** |
| 5 | **Google Cloud Run + Workload Identity** | Not Configured | CI/CD | مشروع GCP عليه فوترة، WIF Pool، حساب خدمة للنشر | `GCP_PROJECT_ID`, `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT`, `GCP_REGION`, `CLOUDRUN_API_SERVICE`, `CLOUDRUN_WEB_SERVICE`, `CLOUDRUN_API_SECRETS`, `CLOUDRUN_API_ENV_VARS`, `API_BASE_URL` | GitHub Secrets / Variables | **P0 Blocker** |
| 6 | **GitHub Actions (CI + CD)** | Working | CI/CD | بيئة GitHub باسم `production` بمراجع إلزامي | `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_DEMO_MODE` | GitHub Variables | P0 Blocker |
| 7 | **تخزين Cloudflare R2** | Not Configured | API, Web | حساب Cloudflare + Bucket **عام وآخر خاص** + API Token | `FileStorage__Provider`, `FileStorage__R2__AccountId`, `__Bucket`, `__PrivateBucket`, `__AccessKeyId`, `__SecretAccessKey`, `FileStorage__PublicBaseUrl`, `MEDIA_PUBLIC_ORIGINS`, `MEDIA_PRIVATE_ORIGINS` (= `https://<account id>.r2.cloudflarestorage.com`) | Secret Manager + `CLOUDRUN_API_ENV_VARS`؛ GitHub Variables | **P0 Blocker** |
| 8 | **تخزين AWS S3 (بديل)** | Not Configured | API | حساب AWS (فقط لو فضّلت S3) | `FileStorage__S3__Bucket`, `__Region`, `__AccessKeyId`, `__SecretAccessKey` | مثل R2 | P2 Growth |
| 9 | **تخزين محلي على القرص** | Working (للتطوير فقط) | API | لا شيء | `FileStorage__Provider=local`, `FileStorage__LocalRoot` | محلي | — |
| 10 | **البريد — Resend** | Not Configured | API | حساب Resend + دومين إرسال موثّق | `Email__Provider=resend`, `Email__ResendApiKey`, `Email__From`, `Email__TeamInbox` | Secret Manager + `CLOUDRUN_API_ENV_VARS` | **P0 Blocker** |
| 11 | **البريد — SMTP (بديل)** | Not Configured | API | أي صندوق SMTP | `Email__Provider=smtp`, `Email__Smtp__Host`, `__Port`, `__Username`, `__Password`, `__EnableSsl` | مثله | P0 (واحد من 10/11) |
| 12 | **تسجيل الدخول بجوجل** | Not Configured | API, Web, Mobile | OAuth Clients في Google Cloud (Web + Android + iOS) | API: `OAuth__Google__ClientIds__0..n`؛ Web: `NEXT_PUBLIC_GOOGLE_CLIENT_ID`؛ Mobile: `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME` | `CLOUDRUN_API_ENV_VARS`؛ GitHub Variable؛ EAS env | **P0 Blocker** |
| 13 | **تسجيل الدخول بـ Apple** | Not Configured (iOS فقط؛ غير موجود على الويب) | API, Mobile | Apple Developer Program + مفتاح Sign in with Apple | `OAuth__Apple__ClientIds__0` (= `com.jadded.app`)؛ ولإلغاء الربط عند الحذف `__TeamId`, `__KeyId`, `__PrivateKey` | `CLOUDRUN_API_ENV_VARS`؛ المفتاح الخاص في Secret Manager | P1 Launch (إلزامي عند نشر iOS) |
| 14 | **الروابط العامة** | Not Configured | API, Web, Mobile | — (يُنصح بدومين خاص) | `SITE_URL`, `PublicWeb__BaseUrl`, `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WEB_URL` | متغير GitHub `SITE_URL` (الـ workflow يمرره للويب والـ API)؛ EAS env | **P0 Blocker** |
| 15 | **الدفع اليدوي (InstaPay / فودافون كاش)** | Working — يحتاج إدخال بيانات | API, Web, Mobile | عنوان InstaPay ومحفظتك | `app_settings`: `Payment.InstaPayAddress`, `Payment.InstaPayBeneficiary`, `Payment.VodafoneCashNumber`, `Payment.ManualReviewSlaTextAr/En` | لوحة الأدمن `/admin/payments` | P2 Growth (مؤجل — الإطلاق مجاني) |
| 16 | **Paymob (مصر)** | Not Configured — لم يُختبر على Sandbox أبداً | API | حساب تاجر Paymob | `PaymentProviders__PaymobEg__SecretKey`, `__PublicKey`, `__HmacSecret`, `__IntegrationId`, `__BaseUrl` | Secret Manager + `CLOUDRUN_API_ENV_VARS` | P2 Growth — **الاختيار الأول** للبوابة الواحدة |
| 17 | **Kashier (مصر)** | Not Configured | API | حساب تاجر Kashier | `PaymentProviders__KashierEg__ApiKey`, `__SecretKey`, `__MerchantId`, `__Mode`, `__BaseUrl` | مثله | P2 Growth — **بديل فقط** إن تعذّر Paymob؛ وإلا يُحذف |
| 18 | **Moyasar / Paymob KSA / التحويلات للبائعين** | Stubbed (محوّلات لا يصل إليها الكود) | API | — | — | — | غير مطلوب |
| 19 | **مزوّد الدفع الوهمي (Stub)** | Working (تطوير فقط؛ ممنوع في Production) | API | لا شيء | `TestTools__Enabled`, `PaymentProviders__UseStubWhenUnconfigured`, `PaymentProviders__StubWebhookSecret` | محلي | — |
| 20 | **Expo Push (من السيرفر)** | Partial | API | لا شيء (خدمة Expo) | `Push__ExpoUrl`, `Push__BatchSize` | القيم الافتراضية | P1 Launch |
| 21 | **الإشعارات على الجهاز (FCM / APNs)** | Not Configured | Mobile | مشروع Firebase (أندرويد)، Apple Developer (iOS) | سر ملف في EAS باسم `GOOGLE_SERVICES_JSON`؛ مفتاح FCM V1 ومفتاح APNs في EAS Credentials | EAS | P1 Launch |
| 22 | **Meta WhatsApp OTP** | Not Configured — الـ Feature Flag مغلق | API | Meta Business + WhatsApp Business Account + قالب معتمد | `Whatsapp__PhoneNumberId`, `Whatsapp__AccessToken`, `Whatsapp__OtpTemplateName`, `Whatsapp__OtpTemplateLanguage`, `Whatsapp__ApiVersion` | Secret Manager + `CLOUDRUN_API_ENV_VARS`؛ الـ Flag من لوحة الأدمن | P1 Launch |
| 23 | **الوظائف المجدولة (Cloud Scheduler)** | Not Configured — الكود والـ workflow جاهزان | API / CI | Cloud Scheduler + Secret Manager | `JOBS_TRIGGER_SECRET` (← `Jobs__TriggerSecret`)، `GCP_SCHEDULER_REGION`؛ و`Jobs__Enabled` تظل `false` | Secret Manager؛ GitHub Variable | **P0 Blocker** |
| 24 | **Expo EAS Build** | Partial | CI/CD, Mobile | حساب Expo (`radialprofs-team`)، Play Console، Apple Developer | `EXPO_TOKEN`؛ متغيرات EAS (الصفوف 12، 14، 21) | GitHub Secret؛ expo.dev | P1 Launch |
| 25 | **EAS Submit / تحديثات OTA** | Submit: Not Configured؛ OTA: Missing | Mobile | حساب خدمة Play، ومفتاح App Store Connect API | — (الاعتمادات محفوظة في EAS؛ `submit.production`: مسار internal لأندرويد كمسودة) | EAS | P1 Launch |
| 26 | **Universal / App Links** | Not Configured — الكود جاهز | Mobile, Web | Apple Developer، Play Console | `APPLE_TEAM_ID`, `IOS_BUNDLE_ID`, `ANDROID_PACKAGE_NAME`, `ANDROID_CERT_SHA256`؛ و`EXPO_PUBLIC_WEB_URL` في EAS | GitHub Variables؛ EAS | P1 Launch |
| 27 | **التحليلات (GA4 / Meta Pixel / Clarity)** | Not Configured (الويب فقط؛ لا SDK في الموبايل) | Web | GA4 Property، Meta Pixel، مشروع Clarity | `NEXT_PUBLIC_GA_MEASUREMENT_ID`, `NEXT_PUBLIC_META_PIXEL_ID`, `NEXT_PUBLIC_CLARITY_PROJECT_ID` | GitHub Variables (وقت البناء) | **P0 للإعلانات المدفوعة** |
| 28 | **تتبع الأخطاء (Sentry)** | Not Configured — الكود جاهز | API, Web, Mobile | منظمة Sentry، ويُنصح بثلاثة مشاريع | `SENTRY_DSN_API`, `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_DSN_WEB`, `EXPO_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` | GitHub Variables + secret؛ EAS | P1 Launch |
| 29 | **السجلات / فحوص الصحة / اختبار الدخان** | Partial | API, CI | Cloud Logging (تلقائي) | `/health/live`, `/health/ready`, `/health/jobs`؛ و`SMOKE_*` | GitHub environments | P1 Launch |
| 30 | **مراقبة التوفر والتنبيهات** | Not Configured — الـ workflow جاهز | DevOps | GCP Cloud Monitoring | `ALERT_EMAIL`, `UPTIME_READY_PERIOD_MINUTES`؛ ودور `roles/monitoring.editor` | GitHub Variables؛ IAM | P1 Launch |
| 31 | **النسخ الاحتياطي لقاعدة البيانات** | Not Configured (يعتمد على خطة Neon) | DevOps | Neon | — | لوحة Neon | P1 Launch |
| 32 | **تحديد المعدل / الكاش** | Partial (في الذاكرة، لكل نسخة على حدة) | API | Redis فقط عند تجاوز 1–2 نسخة | `RateLimit__PermitsPerMinute`, `__AuthPermitsPerMinute`, `__ContactRevealPermitsPerHour` | `CLOUDRUN_API_ENV_VARS` | P2 Growth |
| 33 | **CORS** | Working — الإنتاج لا يبدأ بدون مصادر https | API, CI | — | `SITE_URL`, `CORS_EXTRA_ORIGINS`, `Cors__AllowedOrigins__0..n` | GitHub Variables؛ و`CLOUDRUN_API_ENV_VARS` له الأولوية | **P0 Blocker** |
| 34 | **الحماية من الروبوتات (reCAPTCHA / Turnstile)** | Missing | Web, API | Cloudflare Turnstile | مقترح: `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `Turnstile__SecretKey` | — | P2 Growth |
| 35 | **الخرائط / تحديد موقع الجهاز** | Missing (بالتصميم: إحداثيات الأحياء المخزنة) | — | — | — | — | P2 Growth |
| 36 | **دومين خاص / CDN** | Missing | DevOps | مسجّل دومين + Cloudflare DNS | — | Cloud Run domain mapping؛ دومين خاص لـ R2 | P1 Launch |
| 37 | **OpenRouter AI** | Stubbed للمنتج (العميل موجود ولا شيء يستدعيه) | API | حساب OpenRouter (للمرحلة الثانية فقط) | `Ai__OpenRouterApiKey`, `Ai__DefaultModel`, `Ai__VisionModel`, `Ai__BaseUrl` | Secret Manager | P2 Growth |
| 38 | **Frankfurter لأسعار الصرف** | Stubbed للمنتج (العميل موجود ولا شيء يستدعيه) | API | لا شيء | `ExchangeRates__BaseUrl` | — | غير مطلوب (جنيه فقط) |
| 39 | **Twilio SMS** | Stubbed للمنتج (مسجَّل ولا شيء يستدعيه) | API | — | `Sms__TwilioAccountSid`, `__TwilioAuthToken`, `__TwilioVerifyServiceSid` | — | غير مطلوب (الـ BRD: لا SMS OTP) |
| 40 | **Firebase (`.firebaserc`)** | بقايا — لا يوجد Firebase SDK في المستودع | — | — | — | — | تنظيف |
| 41 | **Play Console / App Store Connect** | Not Configured (لا أصول متجر) | Mobile | حساب مطور Google Play (25$)، Apple Developer (99$/سنة) | أقل إصدار ورابط المتجر (لوحة الأدمن) | لوحات المتاجر؛ `/admin/plans` | P1 Launch |
| 42 | **تمرير IP الزائر (BFF)** | Not Configured | API, Web | — | السر `BFF_CLIENT_IP_SECRET` (← `Bff__ClientIpSecret`) | Secret Manager، وتقرأه الخدمتان | **P0 Blocker** |
| 43 | **الصفحات القانونية وبيانات الدعم** | Partial (مسودات بدون مراجعة قانونية) | Web, Mobile | مراجعة محامٍ | `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_SUPPORT_WHATSAPP`؛ و`Web/src/content/legal/meta.ts` | GitHub Variables؛ الكود | P1 Launch |
| 44 | **محركات البحث (SEO)** | Not Configured — الكود جاهز | Web | Google Search Console | `SITE_URL` | GitHub Variable | P1 Launch |
| 45 | **البحث العربي (`pg_trgm`)** | يعمل في الكود ولم يُتحقق منه على Neon | db | Neon | — (ترحيل `0026`) | — | P1 Launch |

---

## 2. ما يعمل اليوم، وما هو وهمي، وما هو مفقود

### 2.1 يعمل فعلاً في الكود (لا يحتاج تطويراً — مفاتيح فقط)
- الوصول لقاعدة البيانات وتطبيق الترحيلات تلقائياً عند تشغيل الـ API (`API/src/Jadded.Persistence/DatabaseMigrator.cs`) بقفل Advisory وتحقق Checksum.
- محوّلات التخزين R2 و S3 والقرص المحلي (`API/src/Jadded.Infrastructure/Files/`).
- البريد عبر SMTP **أو** Resend بقوالب عربي/إنجليزي: كود التسجيل، إعلان يحتاج تعديل / مرفوض / موقوف بالبلاغات، الحظر، وأربعة أحداث اشتراك.
- التحقق من ID Token لجوجل و Apple مقابل JWKS المزوّد (`API/src/Jadded.Infrastructure/Auth/ExternalIdentityVerifier.cs`).
- الدفع عبر Paymob EG و Kashier EG مع Webhook موقّع (`POST /api/webhooks/payments/{provider}`)، بدون تكرار، ومع التحقق من المبلغ والعملة.
- إثباتات الدفع اليدوي (InstaPay / فودافون كاش) مع طابور مراجعة للأدمن — **لا يحتاج أي حساب خارجي**.
- إرسال Expo Push وتسجيل توكن الجهاز.
- بوابة Meta WhatsApp OTP.
- نسيت / إعادة تعيين / تغيير كلمة السر (Sprint 8).
- إشعارات الإعلانات بالإيميل والـ Push بلغة المستخدم المخزنة (Sprint 8).
- تشغيل الوظائف من الخارج `POST /api/internal/jobs/run` وخطوة Cloud Scheduler في الـ workflow (Sprint 8).
- شريط الموافقة وتحميل GA4 / Meta Pixel / Clarity وحفظ UTM من أول زيارة على الويب (Sprint 8).
- وضع الإطلاق المجاني، تجديد الإعلان، أحياء برج العرب مع إدارتها، وضغط الصور على جهاز المستخدم (Sprint 8).
- CI (3 مهام اختبار) و CD (API + Web على Cloud Run، Workload Identity، بوابة موافقة يدوية).
- Sprint 9: رؤوس الأمان وCSP، صور إثبات دفع خاصة، إبطاء محاولات الدخول، حظر المستخدمين، تعديل الملف الشخصي، مؤشرات الأدمن وسجل التدقيق وتصدير CSV، إيميل تجميعي للأعمال المعلّقة، صفحات قانونية (مسودات) مع تسجيل الموافقة، Sitemap وصفحات هبوط وصور مصغّرة، بحث يفهم العربية وترتيب، Sentry اختياري، خطوة المراقبة، اختبار الدخان، واختبارات على PostgreSQL حقيقي في CI.

### 2.2 وهمي / خامل
| البند | الواقع | الملف |
| :--- | :--- | :--- |
| إشعارات الإعلانات عندما لا يكون البريد أو الـ Push مضبوطاً | الفشل يُكتب في اللوج ولا تُعاد المحاولة | `API/src/Jadded.Application/Features/Listings/ListingNotificationDispatcher.cs` |
| مزوّد الدفع الوهمي | يعمل فقط عند `TestTools:Enabled=true`، وفحص التشغيل يمنع ذلك في Production | `API/src/Jadded.Infrastructure/Payments/StubPaymentProviderAdapter.cs` |
| `Email:Provider=log` | للتطوير فقط؛ وأي قيمة مزوّد غير معروفة تُسقط الإيميلات بصمت (`NoOpEmailSender`) | `API/src/Jadded.Infrastructure/Email/EmailSenders.cs` |
| WhatsApp OTP في وضع التطوير | يكتب الكود في اللوج بدل إرساله | `API/src/Jadded.Application/Features/Auth/WhatsappOtpService.cs` |
| وضع العرض التجريبي في الويب | `NEXT_PUBLIC_DEMO_MODE=true` يعيد بيانات من الذاكرة، ويقبل **أي** تسجيل دخول، ويعطي `admin@jadded.eg` صلاحية Admin | `Web/src/app/api/auth/[action]/route.ts` |
| OpenRouter، Frankfurter، Twilio، Moyasar، Paymob KSA، التحويلات، مولّد PDF، مصدّر Excel | العملاء موجودون و**لا توجد ميزة تستدعيهم** | `API/src/Jadded.Infrastructure/` |

### 2.3 يجب إضافته (غير موجود في المستودع)
دومين خاص · حماية من الروبوتات · تحديثات OTA · معرفة مصدر تثبيت التطبيق · صندوق إشعارات داخل التطبيق · فواتير/إيصالات · الإبلاغ عن مستخدم · إزالة البيانات الوصفية من الصور المرفوعة قبل Sprint 9.

### 2.4 عيوب ظهرت أثناء مراجعة التكاملات
1. **أُصلح في Sprint 8:** الوظائف المجدولة تعمل عبر Cloud Scheduler (وتظل `Jobs__Enabled` = `false`)، ويمكن تجديد الإعلان. لم يُتحقق منه على GCP حقيقي.
2. **أُصلح في Sprint 8:** الـ workflow يمرر المتغير `SITE_URL` للويب، وللـ API باسم `PublicWeb__BaseUrl`. لو لم يُضبط تستخدم روابط الإيميلات الافتراضي `https://jadded.eg`.
3. **أُصلح في Sprint 8:** كلمة سر الأدمن الأول تُقرأ من Secret Manager. النسخ (Revisions) القديمة في Cloud Run قد تظل تعرض قيمة سابقة.
4. **ضبط `CLOUDRUN_API_SECRETS` يستبدل القائمة الافتراضية كلها** (سرّا الوظائف والأدمن فقط يُضافان تلقائياً). لو أضفت أسرار R2 أو البريد ونسيت تكرار الأربعة الافتراضية يفقد الـ API قاعدة البيانات ومفتاح التوقيع.
5. **Paymob يُعتبر «مُعدّاً» بمجرد وجود `SecretKey` + `BaseUrl`.** غياب `PublicKey` يعطي رابط دفع فارغاً، وغياب `HmacSecret` يجعل كل Webhook يرجع `401`.
6. **R2 يفشل عند أول رفع لا عند التشغيل.** نشر بدون قيم R2 يبدو سليماً حتى يرفع أول بائع صورة.
7. **الإنتاج افتراضياً `Email:Provider=smtp` بـ Host فارغ.** حتى يُضبط البريد لا يستطيع أحد إكمال تسجيل بإيميل أو استعادة كلمة السر، ولا تصل إيميلات الإعلانات.
8. **أُصلح في Sprint 8:** بناء EAS بملف `production` يفشل ما لم يكن `EXPO_PUBLIC_API_URL` و`EXPO_PUBLIC_WEB_URL` بصيغة https وغير محليين. نسخ preview لا تُفحص.
9. **أُصلح في Sprint 9:** صور إثبات الدفع تُعرض لصاحبها أو للأدمن فقط من Bucket خاص؛ وبدون `FileStorage__R2__PrivateBucket` يُرفض الرفع الجديد.
10. **المنطقة الافتراضية `us-east1`** — بعيدة عن مصر. `europe-west1` أو `me-central1` تقلل زمن الاستجابة.
11. **أُصلح:** ملفات الأمثلة للويب والموبايل أصبحت تذكر المتغيرات الناقصة.
12. **اختلاف الوثائق عن الكود:** `sprint-3` يذكر `GET /api/geo/governorates` (الحقيقي: `/api/geo/catalog` و`/api/geo/active`)؛ `sprint-4` يستخدم الدومين `media.gaddid.app` ويقول إن R2 يفشل «عند التشغيل»؛ `sprint-2/3` يذكران OpenRouter كمطلوب في Sprint 5 (غير مستخدم).

---

## 3. أين تذهب كل قيمة

| الوجهة | الطريقة | تُستخدم لـ |
| :--- | :--- | :--- |
| **`.env` محلي / user-secrets** | `Web/.env.local`، `Mobile/.env`، `API/src/Jadded.Api/appsettings.Development.json` أو `dotnet user-secrets` | التطوير فقط |
| **Google Secret Manager** | أنشئ السر ثم أشر إليه عبر متغير GitHub `CLOUDRUN_API_SECRETS` | كل أسرار الـ API |
| **متغيرات Cloud Run (غير سرية)** | متغير GitHub `CLOUDRUN_API_ENV_VARS` | إعدادات الـ API غير السرية |
| **GitHub Secrets** | المستودع ← Settings ← Secrets and variables ← Actions ← Secrets | هوية النشر، `EXPO_TOKEN` |
| **GitHub Variables** | نفس الصفحة ← Variables | أسماء الخدمات، المناطق، `SITE_URL`، إيميل واسم الأدمن الأول، متغيرات الويب وقت البناء |
| **EAS** | expo.dev ← المشروع ← Environment variables / Credentials | كل ما يحتاجه تطبيق الموبايل وقت البناء |
| **لوحة الأدمن** | `/admin/payments`، `/admin/plans`، `/admin/geo`، `/admin/users` | بيانات الدفع اليدوي، حدود الإطلاق المجاني والـ Flags، إحداثيات الأحياء، حد خاص لبائع |

**صيغة `CLOUDRUN_API_ENV_VARS`** — سطر واحد، والأزواج مفصولة بـ `|` (الـ workflow يستخدم `|` كفاصل، فلا يجوز أن تحتوي أي قيمة على `|`):

```text
PublicWeb__BaseUrl=https://<web-host>|Email__Provider=resend|Email__From=Jadded <no-reply@<your-domain>>|FileStorage__R2__Bucket=<bucket>|OAuth__Google__ClientIds__0=<web-client-id>|OAuth__Google__ClientIds__1=<ios-client-id>|Cors__AllowedOrigins__0=https://<web-host>
```

**صيغة `CLOUDRUN_API_SECRETS`** — `ENV_NAME=SECRET_NAME:latest` مفصولة بفواصل. أبقِ الأربعة الافتراضية دائماً وأضف بعدها:

```text
DATABASE_URL=DATABASE_URL:latest,DIRECT_DATABASE_URL=DIRECT_DATABASE_URL:latest,Auth__SigningKey=AUTH_SIGNING_KEY:latest,Secrets__EncryptionKey=SECRETS_ENCRYPTION_KEY:latest,FileStorage__R2__AccountId=R2_ACCOUNT_ID:latest,FileStorage__R2__AccessKeyId=R2_ACCESS_KEY_ID:latest,FileStorage__R2__SecretAccessKey=R2_SECRET_ACCESS_KEY:latest,Email__ResendApiKey=RESEND_API_KEY:latest
```

حساب الخدمة الذي يشغّل Cloud Run يحتاج دور **Secret Manager Secret Accessor** على كل سر.

---

## 4. خطوات الإعداد — موانع الإطلاق P0 (نفّذها بالترتيب)

### 4.1 قاعدة بيانات Neon
1. افتح <https://console.neon.tech> وأنشئ مشروعاً (أقرب منطقة لمنطقة Cloud Run) وقاعدة بيانات `jadded`.
2. انسخ **رابطي** اتصال: الـ **Pooled** والـ **Direct**.
3. في <https://console.cloud.google.com/security/secret-manager> أنشئ السرّين `DATABASE_URL` (Pooled) و`DIRECT_DATABASE_URL` (Direct).
4. **قبل نشر الإنتاج** طبّق الترحيلات على فرع Neon: شغّل الـ API محلياً مع `ConnectionStrings__Database` و`ConnectionStrings__DirectDatabase` موجّهين للفرع ([تكاملات Sprint 8](./sprint-8-integrations.md) القسم 2). ثم انشر؛ الترحيلات `0001`–`0027` تعمل تلقائياً عند تشغيل الـ API. الـ CI، وبالتالي أول تشغيل للترحيلات على PostgreSQL حقيقي، يحدث عند فتح الـ Pull Request وليس عند Push للفرع.
5. **التحقق:** `GET https://<api-host>/health/ready` يرجع سليماً؛ وفي محرر SQL في Neon: `select count(*) from schema_migrations;` يعرض الملفات المطبقة. الترحيلات من `0011` فصاعداً لم تُشغَّل أبداً على بيانات شبيهة بالإنتاج؛ و`0013` يمسح الجدولين التجريبيين `products` و`items`، و`0021` و`0022` و`0026` تغيّر بيانات موجودة ([تكاملات Sprint 9](./sprint-9-integrations.md) القسم 2).
6. فعّل الاستعادة لنقطة زمنية / النسخ الاحتياطي من لوحة Neon ودوّن مدة الاحتفاظ في خطتك.

### 4.2 مفتاح التوقيع ومفتاح التشفير
1. ولّد قيمتين عشوائيتين مستقلتين محلياً — ولا تعد استخدام قيم التطوير الموجودة في `appsettings.Development.json`:

```powershell
[Convert]::ToBase64String((1..48 | ForEach-Object { Get-Random -Maximum 256 }))
```

```powershell
[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }))
```

2. خزّن الأولى في السر `AUTH_SIGNING_KEY` (32 بايت على الأقل) والثانية في `SECRETS_ENCRYPTION_KEY` (يجب أن تكون Base64 لـ 32 بايت بالضبط).
3. **التحقق:** الـ API يبدأ في وضع Production (فحص التشغيل يرفض مفتاح توقيع قصيراً أو مفتاح التطوير، ويرفض مفتاح تشفير بصيغة خاطئة).
4. تغيير `AUTH_SIGNING_KEY` يسجّل خروج كل المستخدمين. تغيير `SECRETS_ENCRYPTION_KEY` يجعل القيم المشفرة سابقاً غير مقروءة.

### 4.3 Google Cloud Run + Workload Identity Federation
1. في <https://console.cloud.google.com> أنشئ أو اختر مشروعاً **عليه فوترة**. فعّل واجهات Cloud Run و Cloud Build و Artifact Registry و Secret Manager و IAM Credentials.
2. أنشئ حساب خدمة للنشر بالأدوار: Cloud Run Admin، Cloud Build Editor، Artifact Registry Admin، Service Account User، Storage Admin.
3. أنشئ Workload Identity Pool ومزوّد GitHub مقيّداً بالمستودع `i-radi/jadded` واسمح له بانتحال حساب خدمة النشر.
4. في GitHub ← Settings ← Secrets and variables ← Actions أضف الأسرار `GCP_PROJECT_ID`، `GCP_WORKLOAD_IDENTITY_PROVIDER` (الاسم الكامل للمورد)، `GCP_SERVICE_ACCOUNT` (الإيميل).
5. أضف المتغير `GCP_REGION` (الموصى به `europe-west1`؛ الافتراضي `us-east1`).
6. في GitHub ← Settings ← Environments أنشئ `production` واجعل نفسك مراجعاً إلزامياً.
7. **التحقق:** أي Push على `Production` يُظهر مهمتي النشر بانتظار الموافقة؛ وبعد الموافقة يطبع اللوج `Deployed Backend API URL`. لو القيم الثلاث ناقصة **ينجح الـ workflow بدون نشر** — العلامة الخضراء ليست دليلاً على النشر.

### 4.4 حساب الأدمن الأول
1. اضبط `BOOTSTRAP_ADMIN_EMAIL` و`BOOTSTRAP_ADMIN_FULLNAME` في GitHub (variable أو secret).
2. أنشئ السر `BOOTSTRAP_ADMIN_PASSWORD` في **Secret Manager** (طويلة وفريدة وبدون سطر جديد)، وحساب خدمة التشغيل يحتاج صلاحية قراءته. لو الإيميل مضبوط والسر غير موجود يفشل النشر.
3. امسح سر GitHub القديم `BOOTSTRAP_ADMIN_PASSWORD`؛ لم يعد يُقرأ. تغيير السر لاحقاً لا يغيّر كلمة سر أدمن موجود.
4. **التحقق:** سجّل الدخول من `https://<web-host>/login` وافتح `/admin`.

### 4.5 Cloudflare R2
1. <https://dash.cloudflare.com> ← R2 ← أنشئ Bucket (مثلاً `jadded-media`).
2. R2 ← Manage API Tokens ← أنشئ Token بصلاحية **Object Read & Write** مقصورة على هذا الـ Bucket. دوّن Account ID و Access Key ID و Secret Access Key.
3. أنشئ الأسرار `R2_ACCOUNT_ID`، `R2_ACCESS_KEY_ID`، `R2_SECRET_ACCESS_KEY` وأضفها إلى `CLOUDRUN_API_SECRETS` كما في القسم 3.
4. أضف `FileStorage__R2__Bucket=<bucket>` إلى `CLOUDRUN_API_ENV_VARS`. قيمة `FileStorage__Provider` هي `r2` بالفعل في Production.
5. أنشئ Bucket **ثانياً خاصاً** (بدون وصول عام) لصور الإثبات والفيديو، وأعط الـ Token صلاحية القراءة والكتابة على الاثنين، وأضف `FileStorage__R2__PrivateBucket=<name>`.
6. موصى به: اربط دوميناً خاصاً بالـ Bucket **العام فقط** واضبط `FileStorage__PublicBaseUrl` ومتغير GitHub `MEDIA_PUBLIC_ORIGINS`.
7. **التحقق:** أنشئ إعلاناً بثلاث صور على موقع الإنتاج؛ الصور تظهر في صفحة الإعلان والملفات تظهر في الـ Bucket.

### 4.6 البريد (يُنصح بـ Resend)
1. <https://resend.com/domains> ← أضف دومين الإرسال ووثّقه (سجلات SPF و DKIM في الـ DNS). بدون دومين لا ترسل إلا لعنوانك أنت.
2. <https://resend.com/api-keys> ← أنشئ مفتاحاً بصلاحية الإرسال.
3. أنشئ السر `RESEND_API_KEY` وأضف `Email__ResendApiKey=RESEND_API_KEY:latest` إلى `CLOUDRUN_API_SECRETS`.
4. أضف إلى `CLOUDRUN_API_ENV_VARS`: `Email__Provider=resend`، `Email__From=<الاسم> <no-reply@your-domain>`، `Email__TeamInbox=<بريدك>`.
5. بديل SMTP: `Email__Provider=smtp`، `Email__Smtp__Host`، `Email__Smtp__Port`، `Email__Smtp__Username`، `Email__Smtp__EnableSsl`، والسر `Email__Smtp__Password`.
6. **التحقق:** سجّل حساباً جديداً بإيميل وكلمة سر؛ يصل الكود المكوّن من 6 أرقام خلال دقيقة وليس في الـ Spam. ثم جرّب `/forgot-password` (الكود صالح 10 دقائق)، ووافق على إعلان لترى إيميله.

### 4.7 تسجيل الدخول بجوجل
1. <https://console.cloud.google.com/apis/credentials> ← اضبط شاشة الموافقة OAuth consent screen (External، اسم التطبيق Jadded، إيميل الدعم، رابط سياسة الخصوصية) وانشرها.
2. أنشئ ثلاثة OAuth Client IDs:
   - **Web application** — في Authorized JavaScript origins: `https://<web-host>` (و`http://localhost:3000` للتطوير). لا حاجة لـ Redirect URI: التطبيق يبدّل ID Token عند `POST /api/auth/oauth/google`.
   - **Android** — الحزمة `com.jadded.app` + بصمة SHA-1 لمفتاح الرفع في EAS (`eas credentials`)، وبعد أول رفع على Play أضف SHA-1 الخاص بـ Play App Signing.
   - **iOS** — Bundle ID: `com.jadded.app`.
3. اضبط:
   - الـ API (`CLOUDRUN_API_ENV_VARS`): `OAuth__Google__ClientIds__0=<web client id>`، `OAuth__Google__ClientIds__1=<ios client id>`.
   - الويب (GitHub Variable وقت البناء): `NEXT_PUBLIC_GOOGLE_CLIENT_ID=<web client id>`.
   - الموبايل (EAS env): `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`، `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`، `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME` (معرّف iOS معكوساً).
4. **التحقق:** زر جوجل ظاهر في `/login` (يختفي عندما يكون المتغير فارغاً)؛ الدخول ينشئ مستخدماً؛ والـ API لا يرد بـ `503 OAUTH_PROVIDER_UNCONFIGURED`.

### 4.8 الروابط العامة
1. حدّد عنوان الويب العام (رابط Cloud Run الآن، أو دومين خاص — القسم 6.6).
2. اضبط `PublicWeb__BaseUrl=https://<web-host>` في `CLOUDRUN_API_ENV_VARS` (يُستخدم لروابط المشاركة ولرابط الرجوع من الدفع `{PublicWeb__BaseUrl}/subscription/callback`).
3. اضبط متغير GitHub `SITE_URL=https://<web-host>`. الـ workflow يمرره للويب باسم `SITE_URL` وللـ API باسم `PublicWeb__BaseUrl` (ولو `PublicWeb__BaseUrl` موجود في `CLOUDRUN_API_ENV_VARS` فله الأولوية).
4. اضبط في EAS: `EXPO_PUBLIC_API_URL=https://<api-host>` و`EXPO_PUBLIC_WEB_URL=https://<web-host>`.
5. **التحقق:** شارك إعلاناً على واتساب — المعاينة تعرض الصورة والعنوان والسعر، والرابط يفتح موقع الإنتاج.

### 4.9 الدفع اليدوي
> **مؤجل.** الإطلاق مجاني والباقات المدفوعة مخفية خلف Feature Flag (`STORY-055`)، فهذه الخطوة غير مطلوبة للطلوع. احتفظ بها ليوم فتح الدفع.

1. ادخل كأدمن ← `/admin/payments` ← املأ عنوان InstaPay واسم المستفيد ورقم فودافون كاش ونص مدة المراجعة.
2. **التحقق:** كبائع افتح `/pricing`، اختر باقة، أرسل رقم المرجع وصورة التحويل، ثم وافق عليها كأدمن؛ الحصة تتغير فوراً.

### 4.10 الوظائف المجدولة (Cloud Scheduler)
1. فعّل `cloudscheduler.googleapis.com`. أنشئ السر `JOBS_TRIGGER_SECRET` (32 حرفاً على الأقل، بلا مسافات أو فواصل أو سطر جديد) من Git Bash أو Cloud Shell وليس PowerShell:

```bash
openssl rand -hex 32 | tr -d '\n' | gcloud secrets create JOBS_TRIGGER_SECRET --data-file=- --project=<PROJECT_ID>
```

2. امنح `roles/secretmanager.secretAccessor` عليه لحسابي خدمة التشغيل والنشر، و`roles/cloudscheduler.admin` لحساب خدمة النشر. اضبط `GCP_SCHEDULER_REGION` عند الحاجة فقط.
3. انشر. الـ workflow ينشئ أو يحدّث `<api-service>-scheduled-jobs` (كل ساعة، `Africa/Cairo`، `POST /api/internal/jobs/run`، الرأس `X-Jobs-Secret`). **نقص الصلاحية يعطي تحذيراً فقط**؛ وعندها نفّذ:

```bash
gcloud scheduler jobs create http jadded-api-scheduled-jobs --project=<PROJECT_ID> --location=<REGION> --schedule='0 * * * *' --time-zone=Africa/Cairo --uri=https://<api-host>/api/internal/jobs/run --http-method=POST --attempt-deadline=300s --headers=X-Jobs-Secret=<VALUE_OF_JOBS_TRIGGER_SECRET>
```

4. **التحقق:** `gcloud scheduler jobs run jadded-api-scheduled-jobs --location=<REGION>` ينجح. وبدون الرأس يرد الـ Endpoint بـ `401`.

---

## 5. خطوات الإعداد — P1 للإطلاق

### 5.1 Paymob (الدفع أونلاين بالبطاقة / المحفظة)
> **مؤجل، وبقاعدة البوابة الواحدة.** غير مطلوب للإطلاق المجاني. جرّب Paymob أولاً؛ وإن تعذّر الحصول على حساب تاجر فاستخدم Kashier بدلاً منه (نفس الخطوات بمتغيرات Kashier والرابط `https://<api-host>/api/webhooks/payments/kashier`). ما يُعتمد يصبح البوابة الوحيدة ويُحذف الآخر من الكود (`STORY-069`). ومع ذلك يستحق أن تبدأ طلب حساب التاجر مبكراً لأن الموافقة قد تأخذ وقتاً.

1. أنشئ حساب تاجر على <https://accept.paymob.com> وأكمل توثيق النشاط. وثائق المطورين: <https://developers.paymob.com>.
2. من اللوحة اجمع: Secret Key، Public Key، HMAC secret، و Integration ID لتكامل البطاقات (وضع الاختبار أولاً).
3. الأسرار: `PaymentProviders__PaymobEg__SecretKey`، `PaymentProviders__PaymobEg__HmacSecret`. المتغيرات: `PaymentProviders__PaymobEg__PublicKey`، `PaymentProviders__PaymobEg__IntegrationId`. اضبط **الأربعة كلها** (العيب 5).
4. سجّل **Transaction processed callback**: `https://<api-host>/api/webhooks/payments/paymob`.
5. رابط رجوع العميل يولّده الـ API: `https://<web-host>/subscription/callback`.
6. **التحقق في وضع الاختبار قبل التشغيل الفعلي:** ادفع باقة `توضيب` ببطاقة اختبار ← صفحة الرجوع تعرض النجاح والباقة Active لمدة 30 يوماً؛ أعد إرسال نفس الـ Callback ← لا يتغير شيء؛ غيّر قيمة `hmac` ← `401`. وتأكد أيضاً أن `obj.order.merchant_order_id` يحمل المرجع المرسل عند إنشاء الدفع — هذا لم يُشاهَد أبداً على Callback حقيقي من Paymob.

### 5.2 Meta WhatsApp OTP
1. <https://business.facebook.com> ← أنشئ/وثّق النشاط. <https://developers.facebook.com/apps> ← أنشئ تطبيقاً بمنتج WhatsApp، أضف WhatsApp Business Account وسجّل رقم الإرسال.
2. WhatsApp Manager ← Message templates ← أنشئ قالب **Authentication** باسم `jadded_otp`، اللغة العربية (`ar`)، مع زر نسخ الكود؛ وانتظر الاعتماد.
3. Business settings ← System users ← أنشئ System User وولّد توكن دائماً بصلاحية `whatsapp_business_messaging`.
4. السر: `Whatsapp__AccessToken`. المتغيرات: `Whatsapp__PhoneNumberId`، `Whatsapp__OtpTemplateName=jadded_otp`، `Whatsapp__OtpTemplateLanguage=ar`.
5. بعد ذلك فقط فعّل `Auth.RequireWhatsAppOtpOnFirstListing` من `/admin/plans`. تفعيل الـ Flag بدون قالب معتمد يوقف كل بائع غير موثّق برسالة `WHATSAPP_OTP_UNAVAILABLE`.
6. لا حاجة لـ Webhook وارد: `Whatsapp__VerifyToken` و`Whatsapp__AppSecret` موجودان في الإعدادات ولا شيء يستخدمهما.
7. **التحقق:** بائع غير موثّق يرسل إعلاناً فيصله كود واتساب ويكمل الإرسال.

### 5.3 الإشعارات على الأجهزة
1. <https://console.firebase.google.com> ← أنشئ مشروعاً ← أضف تطبيق Android بالحزمة `com.jadded.app` ← نزّل `google-services.json`.
2. ارفعه كسر **ملف** في EAS باسم `GOOGLE_SERVICES_JSON`. أنشئ مفتاح FCM V1 لحساب خدمة وارفعه في EAS ← Credentials ← Android.
3. iOS: يُنشئ EAS مفتاح APNs أثناء بناء iOS (يحتاج حساب Apple Developer).
4. ابنِ نسخة جديدة — النسخ الأقدم لا تحتوي `expo-notifications`.
5. **التحقق:** سجّل الدخول على جهاز حقيقي واسمح بالإشعارات ← يظهر صف في `device_push_tokens`؛ وافق على إثبات دفع يدوي لهذا المستخدم ← يصل إشعار. منذ Sprint 8 يُرسل الـ Push أيضاً لأحداث الإعلانات (قبول، يحتاج تعديل، رفض، إيقاف، إزالة، استعادة، قرب الانتهاء، انتهاء)، والضغط عليه يفتح **إعلاناتي**.

### 5.4 تسجيل الدخول بـ Apple
1. <https://developer.apple.com/account/resources/identifiers/list> ← App ID `com.jadded.app` ← فعّل **Sign in with Apple**.
2. المتغير: `OAuth__Apple__ClientIds__0=com.jadded.app`. ولإلغاء ربط Apple عند حذف الحساب أنشئ أيضاً مفتاح `.p8` لـ Sign in with Apple واضبط `OAuth__Apple__TeamId` و`__KeyId` (متغيرات) و`__PrivateKey` (Secret Manager).
3. **التحقق:** سجّل الدخول من نسخة TestFlight. لا يوجد زر Apple على الويب.

### 5.5 Expo EAS والمتاجر
1. <https://expo.dev> ← المشروع `jadded` (المالك `radialprofs-team`). أنشئ Access Token وخزّنه كسر GitHub باسم `EXPO_TOKEN`.
2. عرّف كل متغيرات `EXPO_PUBLIC_*` لبيئة `production` على expo.dev (الصفان 12 و14). بناء الإنتاج يفشل بدون الرابطين. وأضاف Sprint 8 و9 وحدات أصلية (`expo-image`، `expo-image-manipulator`، `@sentry/react-native`، `react-native-compressor`، `expo-video`)، لذلك **يلزم بناء متجر جديد**.
3. شغّل `deploy-mobile-eas.yml` يدوياً أو ادفع Tag بصيغة `mobile-v*`. الخطة المجانية تسمح بنحو 15 بناء Android + 15 بناء iOS شهرياً.
4. Google Play (<https://play.google.com/console>): الحساب الشخصي الجديد ملزم باختبار مغلق بـ 12 مختبِراً لمدة 14 يوماً قبل النشر العام. وتحتاج أيضاً رابط سياسة خصوصية منشور، ورابط حذف الحساب (`https://<web-host>/delete-account`)، ونموذج Data Safety.
5. App Store (<https://appstoreconnect.apple.com>): بيع الاشتراكات والتمييز عبر متصفح خارجي أو تحويل يدوي يتعارض مع بند المراجعة 3.1.1 — احسم القرار قبل الرفع (إخفاء الشراء في iOS أو إضافة الشراء داخل التطبيق).
6. **التحقق:** النسخة الإنتاجية المثبتة تتصل بـ API الإنتاج (لا `localhost`) وتعرض زر جوجل.

### 5.6 المراقبة
1. **التوفر:** ينشئها النشر (أربعة فحوص وتنبيهات بالإيميل). اضبط `ALERT_EMAIL`، وفعّل `monitoring.googleapis.com`، وامنح `roles/monitoring.editor`. فحوص قاعدة البيانات كل 5 دقائق قد تُبقي Neon مستيقظاً؛ و`UPTIME_READY_PERIOD_MINUTES` يخففها.
2. **تتبع الأخطاء:** أنشئ مشاريع Sentry واضبط متغيرات الصف 28. يُحذف محتوى الطلب والكوكيز والرؤوس السرية والإيميلات وأرقام الموبايل والتوكنات.
3. **اختبار الدخان:** شغّل الـ workflow اليدوي بعد أول نشر (أسماء `SMOKE_*` في [تكاملات Sprint 9](./sprint-9-integrations.md) القسم 4).
4. **السجلات:** لوج الـ API بصيغة JSON على stdout ويظهر في Cloud Logging تلقائياً؛ وأخطاء السيرفر تُخزَّن أيضاً في جدول `error_logs` لمدة 7 أيام.

### 5.7 CORS
الـ workflow يضبط المصادر من `SITE_URL` (مع `CORS_EXTRA_ORIGINS`)، أو من رابط خدمة الويب الموجودة. قيمة `Cors__AllowedOrigins` في `CLOUDRUN_API_ENV_VARS` لها الأولوية على الاثنين. بدون مصدر https لا يبدأ الـ API في Production.

---

## 6. خطوات الإعداد — تُبنى أولاً ثم تُضبط

### 6.1 تحليلات الحملات المدفوعة (اتبنت في Sprint 8 وتحتاج المعرّفات)
1. GA4: <https://analytics.google.com> ← Property و Web data stream ← انسخ Measurement ID. **اقفل** خيار Enhanced Measurement «Page changes based on browser history events».
2. Meta Pixel: <https://business.facebook.com/events_manager> ← انسخ Pixel ID. اترك Automatic Advanced Matching **مقفولاً**. توثيق الدومين يحتاج دوميناً خاصاً.
3. Clarity: <https://clarity.microsoft.com> ← انسخ Project ID واستخدم أشد وضع Masking.
4. اضبط متغيرات GitHub: `NEXT_PUBLIC_GA_MEASUREMENT_ID`، `NEXT_PUBLIC_META_PIXEL_ID`، `NEXT_PUBLIC_CLARITY_PROJECT_ID` ثم أعد النشر (قيم وقت البناء). تأكد من خطوات المزوّد من وثائقه الحالية.
5. الأدوات لا تُحمّل إلا بعد «موافق» (الاختيار يُحفظ 180 يوماً، وكذلك الرفض) ولا تعمل أبداً على `/admin` و`/account`. ويُحفظ UTM لمدة 90 يوماً من أول زيارة، مثال: `https://<web-host>/?utm_source=facebook&utm_medium=paid_social&utm_campaign=borg_el_arab_residents&utm_content=video_ar_01`.
6. **التحقق:** لا طلبات للمزوّدين قبل الموافقة؛ بعدها Meta Pixel Helper يعرض `PageView` و`CompleteRegistration`، و GA4 Realtime يعرض زيارتك.

### 6.2 Universal Links / App Links (اتبنت في Sprint 9 وتحتاج القيم)
اضبط `APPLE_TEAM_ID` و`IOS_BUNDLE_ID` و`ANDROID_PACKAGE_NAME` و`ANDROID_CERT_SHA256` (بصمتا Play App Signing ومفتاح الرفع في EAS)، وفعّل Associated Domains على الـ App ID، وابنِ النسخة مع `EXPO_PUBLIC_WEB_URL` العام. تغيير الدومين يحتاج بناءً جديداً.

### 6.3 صندوق الإشعارات داخل التطبيق (Sprint 10)
إيميل و Push أحداث الإعلانات ولغة المستخدم المخزنة اتسلموا في Sprint 8. صندوق الإشعارات داخل التطبيق لم يُبنَ بعد.

### 6.4 الحماية من الروبوتات (P2)
Cloudflare Turnstile (<https://dash.cloudflare.com> ← Turnstile) على التسجيل والدخول ونموذج قائمة الانتظار.

### 6.5 Redis (P2)
فقط عند تشغيل أكثر من نسختين: حدود المعدل وكاش الحظر/الجلسات اليوم لكل نسخة على حدة.

### 6.6 الدومين الخاص (موصى به قبل الإعلانات المدفوعة)
1. اشترِ الدومين وضع الـ DNS على Cloudflare.
2. Cloud Run ← Manage custom domains ← اربط `<domain>` بـ `jadded-web` و`api.<domain>` بـ `jadded-api` (ربط الدومين غير متاح في كل المناطق — راجع قبل اختيار المنطقة؛ وإلا استخدم Load Balancer أو Firebase Hosting rewrite).
3. حدّث: `PublicWeb__BaseUrl`، `SITE_URL`، `EXPO_PUBLIC_API_URL`، `EXPO_PUBLIC_WEB_URL` (ثم بناء موبايل جديد)، `Cors__AllowedOrigins__0` لو ضبطته يدوياً، Search Console، مصدر JavaScript في Google OAuth، Callback الخاص بـ Paymob، دومين الإرسال في Resend، وتوثيق الدومين في Meta.

---

## 7. روابط الـ Callback والـ Webhook (مرجع واحد)

| الغرض | الرابط | يُسجَّل في | التحقق |
| :--- | :--- | :--- | :--- |
| Callback معاملات Paymob | `https://<api-host>/api/webhooks/payments/paymob` | لوحة Paymob | HMAC-SHA512 لحقول `obj` الموثقة مقابل `?hmac=` |
| Webhook كاشير | `https://<api-host>/api/webhooks/payments/kashier` | لوحة Kashier | HMAC-SHA256 بمفتاح Payment API Key مقابل `x-kashier-signature` |
| صفحة الرجوع من الدفع | `https://<web-host>/subscription/callback` | يولّدها الـ API | تستعلم عن حالة الاشتراك |
| الدخول بجوجل | JavaScript origin: `https://<web-host>` | Google Cloud Console | ID Token ← `POST /api/auth/oauth/google` |
| الدخول بـ Apple | — (Native) | Apple Developer | ID Token ← `POST /api/auth/oauth/apple` |
| حذف الحساب (شرط المتاجر) | `https://<web-host>/delete-account` | Play Console / App Store Connect | — |
| سياسة الخصوصية / الشروط | `https://<web-host>/privacy`، `/terms` | المتاجر، شاشة موافقة جوجل، Meta | — |
| تشغيل الوظائف المجدولة | `https://<api-host>/api/internal/jobs/run` | Cloud Scheduler (عن طريق الـ workflow) | الرأس `X-Jobs-Secret` |
| فحوص الصحة | `https://<api-host>/health/live`، `/health/ready`، `/health/jobs` | مراقب التوفر | — |
| روابط التطبيق | `https://<web-host>/.well-known/apple-app-site-association`، `/.well-known/assetlinks.json` | يقدمها الويب | `404` حتى تُضبط المتغيرات |
| خريطة الموقع | `https://<web-host>/sitemap.xml` | Google Search Console | — |

---

## 8. قائمة التشغيل الفعلي (Go-Live)

- [ ] الأسرار `DATABASE_URL`، `DIRECT_DATABASE_URL`، `AUTH_SIGNING_KEY`، `SECRETS_ENCRYPTION_KEY` موجودة، وحساب خدمة التشغيل يستطيع قراءتها.
- [ ] `GCP_PROJECT_ID`، `GCP_WORKLOAD_IDENTITY_PROVIDER`، `GCP_SERVICE_ACCOUNT`، `GCP_REGION` مضبوطة، وبيئة `production` لها مراجع إلزامي.
- [ ] `BOOTSTRAP_ADMIN_EMAIL` مضبوط و`BOOTSTRAP_ADMIN_PASSWORD` في Secret Manager، وسر GitHub القديم ممسوح، ودخول الأدمن يعمل.
- [ ] `JOBS_TRIGGER_SECRET` موجود وأدوار IAM ممنوحة **قبل** الدمج في `Production`.
- [ ] الترحيلات `0011`–`0027` جُرِّبت على فرع Neon، وأُخذ فرع احتياطي قبل النشر مباشرة.
- [ ] `BFF_CLIENT_IP_SECRET` والـ Bucket الخاص و`SITE_URL` مضبوطة، والـ API والويب والموبايل نُشرت معاً.
- [ ] راجعت أرقام الموبايل المكررة التي مُسحت في `audit_log` بعد النشر.
- [ ] البيانات القانونية مكتملة، ومراجعة المحامي تمت، وشريط المسودة أُزيل.
- [ ] اختبار الدخان ناجح، وخريطة الموقع مرسلة في Search Console.
- [ ] أسرار R2 والـ Bucket مضبوطة، ورفع صورة ينجح على الإنتاج.
- [ ] مزوّد البريد مضبوط، وكود التسجيل يصل.
- [ ] معرّفات جوجل مضبوطة في الـ API والويب والموبايل، والزر ظاهر ويعمل.
- [ ] `PublicWeb__BaseUrl`، `SITE_URL`، `EXPO_PUBLIC_API_URL`، `EXPO_PUBLIC_WEB_URL` تشير إلى الإنتاج.
- [ ] `NEXT_PUBLIC_DEMO_MODE` قيمته `false` (أو غير مضبوط) في نسخة الإنتاج.
- [ ] مصادر CORS صحيحة (من `SITE_URL` أو من ضبطك اليدوي).
- [ ] بيانات الدفع اليدوي مُدخلة في `/admin/payments`.
- [ ] جوب Cloud Scheduler موجود وآخر محاولة له ناجحة.
- [ ] حدود الإطلاق المجاني مراجعة في `/admin/plans`، وإحداثيات الأحياء مصححة في `/admin/geo`.
- [ ] بناء متجر جديد مع ضبط رابطي الإنتاج.
- [ ] فحص التوفر والتنبيه مضبوطان، والنسخ الاحتياطي في Neon مؤكد.
- [ ] معرّفات Meta Pixel و GA4 مضبوطة وخيارات اللوحات مراجعة قبل أول حملة مدفوعة.
- [ ] دفعة اختبار Paymob ناجحة قبل الإعلان عن الدفع أونلاين.
- [ ] قالب واتساب معتمد قبل تفعيل Flag الـ OTP.
