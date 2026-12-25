namespace Jadded.Domain.Commons;

/// <summary>
/// Machine-readable error codes returned inside <c>ApiResponse</c>. Clients map these to localized EN/AR copy.
/// </summary>
public static class ApiErrorCodes
{
    public const string ValidationError = "VALIDATION_ERROR";
    public const string BadRequest = "BAD_REQUEST";
    public const string Unauthorized = "UNAUTHORIZED";
    public const string Forbidden = "FORBIDDEN";
    public const string NotFound = "NOT_FOUND";
    public const string Conflict = "CONFLICT";
    public const string ConcurrencyConflict = "CONCURRENCY_CONFLICT";
    public const string UnprocessableEntity = "UNPROCESSABLE_ENTITY";
    public const string TooManyRequests = "TOO_MANY_REQUESTS";
    public const string RateLimited = "RATE_LIMITED";
    public const string InternalError = "INTERNAL_ERROR";

    public const string IdempotencyKeyRequired = "IDEMPOTENCY_KEY_REQUIRED";
    public const string IdempotencyConflict = "IDEMPOTENCY_CONFLICT";
    public const string IdempotencyInProgress = "IDEMPOTENCY_IN_PROGRESS";
    public const string LockBusy = "LOCK_BUSY";

    public const string InvalidCursor = "INVALID_CURSOR";
    public const string InvalidLimit = "INVALID_LIMIT";
    public const string LimitRequired = "LIMIT_REQUIRED";

    public const string InvalidCredentials = "INVALID_CREDENTIALS";
    public const string EmailAlreadyExists = "EMAIL_ALREADY_EXISTS";
    public const string EmailVerificationRequired = "EMAIL_VERIFICATION_REQUIRED";
    public const string OtpInvalidOrExpired = "OTP_INVALID_OR_EXPIRED";
    public const string OtpRateLimited = "OTP_RATE_LIMITED";
    public const string PasswordCurrentInvalid = "PASSWORD_CURRENT_INVALID";
    public const string PasswordNotSet = "PASSWORD_NOT_SET";
    public const string PasswordSameAsCurrent = "PASSWORD_SAME_AS_CURRENT";
    public const string OauthTokenInvalid = "OAUTH_TOKEN_INVALID";
    public const string OauthProviderUnconfigured = "OAUTH_PROVIDER_UNCONFIGURED";
    public const string OauthEmailUnverified = "OAUTH_EMAIL_UNVERIFIED";
    public const string SocialLoginNotAllowedForAdmin = "SOCIAL_LOGIN_NOT_ALLOWED_FOR_ADMIN";
    public const string ProfilePhoneRequired = "PROFILE_PHONE_REQUIRED";
    public const string InvalidRefreshToken = "INVALID_REFRESH_TOKEN";
    public const string AccountInactive = "ACCOUNT_INACTIVE";
    public const string UserNotFound = "USER_NOT_FOUND";
    public const string UserBanned = "USER_BANNED";
    public const string CannotBanAdmin = "CANNOT_BAN_ADMIN";
    public const string SelfRoleChangeNotAllowed = "SELF_ROLE_CHANGE_NOT_ALLOWED";
    public const string LastAdminProtected = "LAST_ADMIN_PROTECTED";
    public const string InvalidPhoneNumber = "INVALID_PHONE_NUMBER";
    public const string TargetUserBanned = "TARGET_USER_BANNED";
    public const string ListingLimitNotAllowed = "LISTING_LIMIT_NOT_ALLOWED";
    public const string AccountAlreadyIndividual = "ACCOUNT_ALREADY_INDIVIDUAL";
    public const string ListingNotTakedownable = "LISTING_NOT_TAKEDOWNABLE";
    public const string ShowroomNameRequired = "SHOWROOM_NAME_REQUIRED";
    public const string MerchantAccountRequired = "MERCHANT_ACCOUNT_REQUIRED";

    public const string ExternalProviderError = "EXTERNAL_PROVIDER_ERROR";
    public const string PaymentFailed = "PAYMENT_FAILED";
    public const string PaymentOutcomeUnknown = "PAYMENT_OUTCOME_UNKNOWN";
    public const string InvalidFile = "INVALID_FILE";

    public const string GovernorateNotFound = "GOVERNORATE_NOT_FOUND";
    public const string DistrictNotFound = "DISTRICT_NOT_FOUND";
    public const string DistrictSlugDuplicate = "DISTRICT_SLUG_DUPLICATE";
    public const string DistrictCoordinatesInvalid = "DISTRICT_COORDINATES_INVALID";
    public const string GeoAreaInactive = "GEO_AREA_INACTIVE";
    public const string GeoAreaAlreadyActive = "GEO_AREA_ALREADY_ACTIVE";
    public const string LastActiveGovernorateProtected = "LAST_ACTIVE_GOVERNORATE_PROTECTED";

    public const string CategoryNotFound = "CATEGORY_NOT_FOUND";
    public const string CategorySlugDuplicate = "CATEGORY_SLUG_DUPLICATE";
    public const string CategoryDepthExceeded = "CATEGORY_DEPTH_EXCEEDED";
    public const string InvalidCategoryPriceRange = "INVALID_CATEGORY_PRICE_RANGE";
    public const string CategoryHasActiveChildren = "CATEGORY_HAS_ACTIVE_CHILDREN";

    public const string VideoTooLarge = "VIDEO_TOO_LARGE";
    public const string VideoTypeNotAllowed = "VIDEO_TYPE_NOT_ALLOWED";
    public const string VideoUnreadable = "VIDEO_UNREADABLE";
    public const string VideoTooLong = "VIDEO_TOO_LONG";
    public const string VideoNotFound = "VIDEO_NOT_FOUND";
    public const string VideoUploadLimit = "VIDEO_UPLOAD_LIMIT";
    public const string VideoUploadBusy = "VIDEO_UPLOAD_BUSY";
    public const string VideoNotAllowedForCategory = "VIDEO_NOT_ALLOWED_FOR_CATEGORY";

    public const string FileTooLarge = "FILE_TOO_LARGE";
    public const string InvalidFileType = "INVALID_FILE_TYPE";
    public const string StorageQuotaExceeded = "STORAGE_QUOTA_EXCEEDED";
    public const string ListingQuotaExceeded = "LISTING_QUOTA_EXCEEDED";
    public const string CategoryPriceBelowMinimum = "CATEGORY_PRICE_BELOW_MINIMUM";
    public const string DefectDescriptionRequired = "DEFECT_DESCRIPTION_REQUIRED";
    public const string ListingMinPhotosRequired = "LISTING_MIN_PHOTOS_REQUIRED";
    public const string ListingNotResubmittable = "LISTING_NOT_RESUBMITTABLE";
    public const string CategoryLeafRequired = "CATEGORY_LEAF_REQUIRED";
    public const string CategoryInactive = "CATEGORY_INACTIVE";
    public const string ListingAttributesInvalid = "LISTING_ATTRIBUTES_INVALID";
    public const string ListingNotFound = "LISTING_NOT_FOUND";
    public const string ListingForbidden = "LISTING_FORBIDDEN";
    public const string ListingNotEditable = "LISTING_NOT_EDITABLE";
    public const string ListingNotMarkableSold = "LISTING_NOT_MARKABLE_SOLD";
    public const string ListingNotRenewable = "LISTING_NOT_RENEWABLE";
    public const string ListingNotReactivatable = "LISTING_NOT_REACTIVATABLE";
    public const string ListingUnderReviewCannotDelete = "LISTING_UNDER_REVIEW_CANNOT_DELETE";

    public const string ModerationNoteRequired = "MODERATION_NOTE_REQUIRED";
    public const string ListingNotModeratable = "LISTING_NOT_MODERATABLE";
    public const string CannotReportOwnListing = "CANNOT_REPORT_OWN_LISTING";
    public const string ListingNotReportable = "LISTING_NOT_REPORTABLE";
    public const string DuplicateReport = "DUPLICATE_REPORT";
    public const string ReportNotFound = "REPORT_NOT_FOUND";
    public const string NoOpenReports = "NO_OPEN_REPORTS";

    public const string ContactAuthRequired = "CONTACT_AUTH_REQUIRED";
    public const string SellerContactUnavailable = "SELLER_CONTACT_UNAVAILABLE";

    public const string PhoneVerificationRequired = "PHONE_VERIFICATION_REQUIRED";
    public const string PhoneAlreadyVerified = "PHONE_ALREADY_VERIFIED";
    public const string WhatsappOtpUnavailable = "WHATSAPP_OTP_UNAVAILABLE";

    public const string PaidPlansDisabled = "PAID_PLANS_DISABLED";
    public const string PlanNotFound = "PLAN_NOT_FOUND";
    public const string PlanNotPurchasable = "PLAN_NOT_PURCHASABLE";
    public const string StarterPlanProtected = "STARTER_PLAN_PROTECTED";
    public const string PaymentProviderUnavailable = "PAYMENT_PROVIDER_UNAVAILABLE";
    public const string WebhookSignatureInvalid = "WEBHOOK_SIGNATURE_INVALID";
    public const string PaymentProofRequired = "PAYMENT_PROOF_REQUIRED";
    public const string DuplicatePaymentReference = "DUPLICATE_PAYMENT_REFERENCE";
    public const string PaymentProofAlreadyPending = "PAYMENT_PROOF_ALREADY_PENDING";
    public const string PaymentProofNotFound = "PAYMENT_PROOF_NOT_FOUND";
    public const string PaymentProofNotPending = "PAYMENT_PROOF_NOT_PENDING";
    public const string ManualPaymentUnavailable = "MANUAL_PAYMENT_UNAVAILABLE";
    public const string SubscriptionNotFound = "SUBSCRIPTION_NOT_FOUND";
    public const string ListingNotBoostable = "LISTING_NOT_BOOSTABLE";
    public const string ListingAlreadyBoosted = "LISTING_ALREADY_BOOSTED";
    public const string BoostNotAvailable = "BOOST_NOT_AVAILABLE";

    public const string PhoneAlreadyInUse = "PHONE_ALREADY_IN_USE";
    public const string TooManyAttempts = "TOO_MANY_ATTEMPTS";
    public const string ReauthRequired = "REAUTH_REQUIRED";
    public const string ReauthFailed = "REAUTH_FAILED";
    public const string AdminSelfDeleteNotAllowed = "ADMIN_SELF_DELETE_NOT_ALLOWED";
    public const string RefreshAlreadyRotated = "REFRESH_ALREADY_ROTATED";
    public const string PrivateStorageUnconfigured = "PRIVATE_STORAGE_UNCONFIGURED";

    public const string UserBlocked = "USER_BLOCKED";
    public const string SellerBlockedByYou = "SELLER_BLOCKED_BY_YOU";
    public const string CannotBlockSelf = "CANNOT_BLOCK_SELF";
    public const string CannotBlockAdmin = "CANNOT_BLOCK_ADMIN";
    public const string BlockLimitReached = "BLOCK_LIMIT_REACHED";
    public const string PhoneNotSet = "PHONE_NOT_SET";

    public const string ExportTooLarge = "EXPORT_TOO_LARGE";

    public const string TermsAcceptanceRequired = "TERMS_ACCEPTANCE_REQUIRED";
    public const string TermsVersionOutdated = "TERMS_VERSION_OUTDATED";
}
