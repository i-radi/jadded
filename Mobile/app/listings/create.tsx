import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Image } from 'expo-image'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AuthGuard } from '@/components/AuthGuard'
import { WhatsAppOtpModal } from '@/components/auth/WhatsAppOtpModal'
import { ListingPhotoUploader } from '@/components/listings/ListingPhotoUploader'
import { ListingReasonNotice } from '@/components/listings/ListingReasonNotice'
import { ListingVideoUploader } from '@/components/listings/ListingVideoUploader'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { KeyboardSafeScrollView, KeyboardSafeView } from '@/components/ui/KeyboardSafeView'
import { Badge, Card } from '@/components/ui/Primitives'
import { useI18n } from '@/contexts/I18nContext'
import { usePublicConfig } from '@/contexts/PublicConfigContext'
import { ApiRequestError } from '@/lib/api/http'
import { rtlText } from '@/lib/i18n/rtl-style'
import { getActiveGeo, type GovernorateCatalogDto } from '@/lib/services/geo.service'
import {
  createListing,
  getCategoriesTree,
  getManagedListing,
  getSellerQuota,
  resolveListingMediaUrl,
  resubmitListing,
  updateListing,
  type CategorySubcategoryItem,
  type CategoryTreeItem,
  type ListingCondition,
  type ListingDetail,
  type ListingPhotoItem,
  type SellerQuotaStatus,
} from '@/lib/services/listings.service'
import { describeApiError } from '@/lib/utils/auth-errors'
import { colors, fonts, radii, spacing } from '@/lib/theme'
import { confirm } from '@/lib/ui/dialog'
import { createIdempotencyKey } from '@/lib/utils/idempotency'
import {
  deserializeListingAttributes,
  parseAttributeSchema,
  serializeListingAttributes,
  type AttributeDraftValue,
} from '@/lib/utils/listing-attributes'
import { formatPriceNumber } from '@/lib/utils/listing-display'

const CONDITIONS: ListingCondition[] = ['NewSealed', 'LikeNew', 'UsedGood', 'NeedsMaintenance']

const defaultGovernorate = (geos: GovernorateCatalogDto[]) =>
  geos.find((g) => g.slug.toLowerCase() === 'alexandria') ?? geos[0]

export default function CreateListingScreen() {
  const router = useRouter()
  const { id: editingIdParam } = useLocalSearchParams<{ id?: string }>()
  const editingId = typeof editingIdParam === 'string' && editingIdParam.trim() ? editingIdParam.trim() : null
  const { t, lang, isRTL } = useI18n()
  const { paidPlansEnabled } = usePublicConfig()

  const idempotencyKeyRef = useRef<string>(createIdempotencyKey())

  const [quota, setQuota] = useState<SellerQuotaStatus | null>(null)
  const [categories, setCategories] = useState<CategoryTreeItem[]>([])
  const [governorates, setGovernorates] = useState<GovernorateCatalogDto[]>([])
  const [editingListing, setEditingListing] = useState<ListingDetail | null>(null)

  const [photos, setPhotos] = useState<ListingPhotoItem[]>([])
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [priceText, setPriceText] = useState('')
  const [selectedParentId, setSelectedParentId] = useState<string | null>(null)
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState<string | null>(null)
  const [attributes, setAttributes] = useState<Record<string, AttributeDraftValue>>({})
  const [selectedGovId, setSelectedGovId] = useState<string | null>(null)
  const [selectedDistrictId, setSelectedDistrictId] = useState<string | null>(null)
  // Why a district is still needed; shown under the chips until one is chosen.
  const [districtIssue, setDistrictIssue] = useState<'required' | 'unavailable' | null>(null)
  const [isNegotiable, setIsNegotiable] = useState(false)
  const [hasDelivery, setHasDelivery] = useState(false)
  const [condition, setCondition] = useState<ListingCondition>('UsedGood')
  const [defectDescription, setDefectDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [photosBusy, setPhotosBusy] = useState(false)
  // `undefined` = leave the saved video alone, `null` = remove it, a string = a new upload.
  const [videoId, setVideoId] = useState<string | null | undefined>(undefined)
  const [videoBusy, setVideoBusy] = useState(false)
  const mediaBusy = photosBusy || videoBusy
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  // Set when the API answered PHONE_VERIFICATION_REQUIRED: holds the submit to retry after the OTP.
  const [otpRetry, setOtpRetry] = useState<{ andResubmit: boolean } | null>(null)
  // Editing renders the form only once the listing is loaded, so it can never be saved over with blanks.
  const [listingState, setListingState] = useState<'loading' | 'ready' | 'failed'>(editingId ? 'loading' : 'ready')
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [geoFailed, setGeoFailed] = useState(false)
  const [geoRetrying, setGeoRetrying] = useState(false)

  /** Fills the location card: the listing's own district when editing, otherwise the governorate only. */
  const applyGeo = useCallback((geos: GovernorateCatalogDto[], existing: ListingDetail | null) => {
    setGovernorates(geos)
    if (geos.length === 0) return

    if (!existing) {
      // Only the governorate is preselected; the district is always the seller's own choice.
      setSelectedGovId(defaultGovernorate(geos).id)
      return
    }

    const matchedGov = geos.find((g) => g.districts.some((d) => d.id === existing.districtId && d.isActive))
    if (matchedGov) {
      setSelectedGovId(matchedGov.id)
      setSelectedDistrictId(existing.districtId)
      return
    }
    // The listing's district was removed or deactivated: the seller has to pick another one.
    const fallbackGov = geos.find((g) => g.id === existing.governorateId) ?? defaultGovernorate(geos)
    setSelectedGovId(fallbackGov.id)
    setDistrictIssue('unavailable')
  }, [])

  useEffect(() => {
    let active = true
    if (editingId) setListingState('loading')
    void Promise.all([
      getSellerQuota().catch(() => null),
      getCategoriesTree().catch(() => [] as CategoryTreeItem[]),
      getActiveGeo().catch(() => null),
      editingId ? getManagedListing(editingId).catch(() => null) : Promise.resolve(null),
    ]).then(([q, cats, geos, existing]) => {
      if (!active) return
      setQuota(q)
      setCategories(cats)

      if (editingId && !existing) {
        setListingState('failed')
        return
      }
      setListingState('ready')
      setGeoFailed(geos === null)
      applyGeo(geos ?? [], existing)

      if (existing) {
        setEditingListing(existing)
        setTitle(existing.title)
        setDescription(existing.description)
        setPriceText(String(existing.priceEgp))
        setIsNegotiable(Boolean(existing.isNegotiable))
        setHasDelivery(Boolean(existing.hasDelivery))
        setCondition(existing.condition)
        setDefectDescription(existing.defectDescription ?? '')
        setPhotos(
          existing.photos.map((p, idx) => ({
            storageKey: p.storageKey,
            url: p.url,
            contentType: p.contentType,
            sizeBytes: p.sizeBytes,
            sortOrder: p.sortOrder ?? idx,
            isCover: p.isCover,
          })),
        )
        if (existing.attributesJson) {
          setAttributes(deserializeListingAttributes(existing.attributesJson))
        }
        const matchedParent = cats.find((c) => c.subcategories.some((sub) => sub.id === existing.categoryId))
        if (matchedParent) {
          setSelectedParentId(matchedParent.id)
          setSelectedSubcategoryId(existing.categoryId)
        }
        return
      }

      if (cats.length > 0) {
        const firstParent = cats[0]
        setSelectedParentId(firstParent.id)
        if (firstParent.subcategories.length > 0) {
          setSelectedSubcategoryId(firstParent.subcategories[0].id)
        }
      }
    })
    return () => {
      active = false
    }
  }, [editingId, loadAttempt, applyGeo])

  const retryGeo = async () => {
    setGeoRetrying(true)
    const geos = await getActiveGeo().catch(() => null)
    setGeoRetrying(false)
    if (!geos) return
    setGeoFailed(false)
    applyGeo(geos, editingListing)
  }

  const selectedParent = useMemo(
    () => categories.find((c) => c.id === selectedParentId) ?? null,
    [categories, selectedParentId],
  )

  const selectedSubcategory = useMemo(
    () => selectedParent?.subcategories.find((s) => s.id === selectedSubcategoryId) ?? null,
    [selectedParent, selectedSubcategoryId],
  )

  const attributeFields = useMemo(
    () => parseAttributeSchema(selectedSubcategory?.attributeSchemaJson),
    [selectedSubcategory?.attributeSchemaJson],
  )

  const selectedGov = useMemo(
    () => governorates.find((g) => g.id === selectedGovId) ?? null,
    [governorates, selectedGovId],
  )

  const quotaExceeded =
    !editingId &&
    quota !== null &&
    quota.maxActiveListings !== null &&
    quota.activeListingsCount >= quota.maxActiveListings
  const parsedPrice = Number.parseFloat(priceText)
  const defectRequired = condition === 'NeedsMaintenance'
  const defectError =
    defectRequired && defectDescription.trim().length > 0 && defectDescription.trim().length < 10
      ? t('listings.create.defectTooShort')
      : null

  /** While plans are off the message names the limit; the API message is the fallback. */
  const quotaErrorText = (fallback?: string): string => {
    if (paidPlansEnabled) return t('listings.create.errQuotaExceeded')
    const max = quota?.maxActiveListings
    if (max) return t('listings.create.errQuotaLimit', { max })
    return fallback || t('listings.create.errQuotaExceeded')
  }

  const mapCreateError = (err: unknown): string | null => {
    if (err instanceof ApiRequestError) {
      switch (err.code) {
        case 'PROFILE_PHONE_REQUIRED':
          router.replace('/(auth)/complete-profile')
          return null
        case 'LISTING_QUOTA_EXCEEDED':
          return quotaErrorText(err.message)
        case 'CATEGORY_PRICE_BELOW_MINIMUM':
          return t('listings.create.errPriceBelowMin')
        case 'DEFECT_DESCRIPTION_REQUIRED':
          return t('listings.create.errDefectRequired')
        case 'LISTING_MIN_PHOTOS_REQUIRED':
          return t('listings.create.errMinPhotos')
        case 'LISTING_ATTRIBUTES_INVALID':
          return t('listings.create.errAttributesInvalid')
        case 'LISTING_NOT_EDITABLE':
          return t('listings.create.errNotEditable')
        default:
          return describeApiError(err, t)
      }
    }
    return t('common.errorGeneric')
  }

  const hasSavedVideo = editingListing?.hasVideo === true
  const hasVideo = typeof videoId === 'string' || (videoId === undefined && hasSavedVideo)

  /** A video cannot move to a category that does not take one, so the seller is told first. */
  const changeCategory = async (next: CategorySubcategoryItem | undefined, apply: () => void) => {
    // The running upload was allowed by the current category.
    if (videoBusy) return
    // The listing's own category keeps its video even if videos were switched off for it since.
    if (hasVideo && next?.allowsVideo !== true && next?.id !== editingListing?.categoryId) {
      const agreed = await confirm({
        title: t('video.categoryTitle'),
        message: t('video.categoryMessage'),
        confirmLabel: t('video.categoryConfirm'),
        cancelLabel: t('common.cancel'),
        destructive: true,
      })
      if (!agreed) return
      setVideoId(hasSavedVideo ? null : undefined)
    }
    apply()
  }

  const handleSelectParent = (parent: CategoryTreeItem) =>
    void changeCategory(parent.subcategories[0], () => {
      setSelectedParentId(parent.id)
      setSelectedSubcategoryId(parent.subcategories[0]?.id ?? null)
      setAttributes({})
    })

  const handleSelectSubcategory = (subId: string) => {
    if (subId === selectedSubcategoryId) return
    void changeCategory(
      selectedParent?.subcategories.find((sub) => sub.id === subId),
      () => {
        setSelectedSubcategoryId(subId)
        setAttributes({})
      },
    )
  }

  const handleSubmit = async (andResubmit = false) => {
    if (mediaBusy) return
    if (quotaExceeded) {
      setErrorMsg(quotaErrorText())
      return
    }
    if (!selectedDistrictId) {
      setDistrictIssue((prev) => prev ?? 'required')
    }
    if (photos.length < 3) {
      setErrorMsg(t('listings.create.errMinPhotos'))
      return
    }
    if (
      title.trim().length < 5 ||
      description.trim().length < 10 ||
      !Number.isFinite(parsedPrice) ||
      parsedPrice <= 0 ||
      !selectedSubcategoryId
    ) {
      setErrorMsg(t('listings.create.errFormIncomplete'))
      return
    }
    if (!selectedDistrictId) {
      setErrorMsg(t('listings.create.errDistrictRequired'))
      return
    }
    if (defectRequired && defectDescription.trim().length < 10) {
      setErrorMsg(t('listings.create.errDefectRequired'))
      return
    }

    const serializedAttrs = serializeListingAttributes(attributeFields, attributes)
    if (serializedAttrs.invalidNumberKey) {
      setErrorMsg(t('listings.create.errAttributesInvalid'))
      return
    }

    const payload = {
      title: title.trim(),
      description: description.trim(),
      priceEgp: parsedPrice,
      categoryId: selectedSubcategoryId,
      districtId: selectedDistrictId,
      isNegotiable,
      hasDelivery,
      condition,
      defectDescription: defectRequired ? defectDescription.trim() : null,
      attributesJson: serializedAttrs.json,
      photos,
      ...(videoId !== undefined ? { videoId } : {}),
    }

    setBusy(true)
    setErrorMsg(null)
    try {
      if (editingId) {
        await updateListing(editingId, payload)
        if (andResubmit) {
          await resubmitListing(editingId)
        }
      } else {
        await createListing(payload, idempotencyKeyRef.current)
        idempotencyKeyRef.current = createIdempotencyKey()
      }
      router.replace('/listings/mine')
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'PHONE_VERIFICATION_REQUIRED') {
        // The refused attempt must not be replayed from the idempotency cache after verifying.
        idempotencyKeyRef.current = createIdempotencyKey()
        setOtpRetry({ andResubmit })
        return
      }
      if (err instanceof ApiRequestError && (err.code === 'GEO_AREA_INACTIVE' || err.code === 'DISTRICT_NOT_FOUND')) {
        // The area was switched off after the form loaded: drop the choice and refresh the list.
        idempotencyKeyRef.current = createIdempotencyKey()
        setSelectedDistrictId(null)
        setDistrictIssue('unavailable')
        setErrorMsg(t('listings.create.errDistrictUnavailable'))
        const geos = await getActiveGeo().catch(() => null)
        if (geos) setGovernorates(geos)
        return
      }
      if (err instanceof ApiRequestError && err.code === 'VIDEO_NOT_FOUND') {
        // Forget the dead upload; the changed payload needs a new idempotency key.
        setVideoId(undefined)
        idempotencyKeyRef.current = createIdempotencyKey()
      }
      const msg = mapCreateError(err)
      if (msg) setErrorMsg(msg)
    } finally {
      setBusy(false)
    }
  }

  const handlePhoneVerified = () => {
    const retry = otpRetry
    setOtpRetry(null)
    if (retry) void handleSubmit(retry.andResubmit)
  }

  if (listingState !== 'ready') {
    return (
      <AuthGuard>
        <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
          <View style={s.scroll}>
            <View style={s.headerRow}>
              <TouchableOpacity onPress={() => router.back()}>
                <Text style={s.backTxt}>{t('common.back')}</Text>
              </TouchableOpacity>
              <Text style={[s.title, rtlText(isRTL)]}>{t('listings.create.editTitle')}</Text>
            </View>
            {listingState === 'loading' ? (
              <ActivityIndicator color={colors.primary} testID="listing-loading" />
            ) : (
              <Card style={s.sectionCard}>
                <Text style={[s.error, rtlText(isRTL)]} testID="listing-load-error">
                  {t('listings.create.errListingLoad')}
                </Text>
                <Button
                  label={t('common.retry')}
                  onPress={() => setLoadAttempt((n) => n + 1)}
                  testID="listing-retry"
                />
              </Card>
            )}
          </View>
        </SafeAreaView>
      </AuthGuard>
    )
  }

  // A final rejection or a suspension by reports cannot be saved, so there is nothing to edit.
  if (
    editingListing &&
    (editingListing.status === 'SuspendedByReports' ||
      (editingListing.status === 'Rejected' && !editingListing.canResubmit))
  ) {
    return (
      <AuthGuard>
        <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
          <ScrollView contentContainerStyle={s.scroll} testID="listing-read-only">
            <View style={s.headerRow}>
              <TouchableOpacity onPress={() => router.back()}>
                <Text style={s.backTxt}>{t('common.back')}</Text>
              </TouchableOpacity>
              <Text style={[s.title, rtlText(isRTL)]}>{editingListing.title}</Text>
            </View>
            <ListingReasonNotice listing={editingListing} testID="edit-listing-reason" />
            {editingListing.videoRemovedReason ? (
              <View style={s.noteBox} testID="video-removed-reason">
                <Text style={[s.noteTxt, rtlText(isRTL)]}>
                  {t('video.removedByAdmin', { reason: editingListing.videoRemovedReason })}
                </Text>
              </View>
            ) : null}
            <Card style={s.sectionCard}>
              <View style={s.chipWrap}>
                {editingListing.photos.map((photo) => (
                  <Image
                    key={photo.storageKey}
                    source={{ uri: resolveListingMediaUrl(photo.url) }}
                    style={s.readOnlyPhoto}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                  />
                ))}
              </View>
              <Text style={[s.sectionLabel, rtlText(isRTL)]}>
                {t('discovery.priceEgp', { price: formatPriceNumber(editingListing.priceEgp) })}
              </Text>
              <Text style={[s.fieldLabel, rtlText(isRTL)]}>{editingListing.description}</Text>
            </Card>
          </ScrollView>
        </SafeAreaView>
      </AuthGuard>
    )
  }

  return (
    <AuthGuard>
      <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
        <KeyboardSafeView hasBottomSafeArea>
          <KeyboardSafeScrollView contentContainerStyle={s.scroll}>
            <View style={s.headerRow}>
              <TouchableOpacity onPress={() => router.back()}>
                <Text style={s.backTxt}>{t('common.back')}</Text>
              </TouchableOpacity>
              <Text style={[s.title, rtlText(isRTL)]}>
                {editingId ? t('listings.create.editTitle') : t('listings.create.title')}
              </Text>
            </View>

            {editingListing ? <ListingReasonNotice listing={editingListing} testID="edit-listing-reason" /> : null}

            {editingListing?.status === 'NeedsRevision' && editingListing.moderationNote ? (
              <View style={s.noteBox} testID="edit-revision-note">
                <Text style={[s.noteTxt, rtlText(isRTL)]}>
                  {t('listings.mine.moderationNote', { note: editingListing.moderationNote })}
                </Text>
              </View>
            ) : null}

            {quota ? (
              <Card style={quotaExceeded ? s.quotaCardDanger : s.quotaCard}>
                <Text style={[quotaExceeded ? s.quotaTxtDanger : s.quotaTxt, rtlText(isRTL)]}>
                  {quotaExceeded
                    ? t('listings.create.quotaFullBanner', {
                        active: quota.activeListingsCount,
                        max: quota.maxActiveListings ?? 0,
                      })
                    : quota.maxActiveListings === null
                      ? t('listings.create.quotaBannerUnlimited', { active: quota.activeListingsCount })
                      : t('listings.create.quotaBanner', {
                          active: quota.activeListingsCount,
                          max: quota.maxActiveListings,
                        })}
                </Text>
              </Card>
            ) : null}

            {errorMsg ? <Text style={[s.error, rtlText(isRTL)]}>{errorMsg}</Text> : null}

            <Card style={s.sectionCard}>
              <ListingPhotoUploader photos={photos} onChange={setPhotos} onBusyChange={setPhotosBusy} />
            </Card>

            <Card style={s.sectionCard}>
              <Text style={[s.sectionLabel, rtlText(isRTL)]}>{t('listings.create.category')}</Text>
              <View style={s.chipWrap}>
                {categories.map((cat) => {
                  const active = cat.id === selectedParentId
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      style={[s.chip, active && s.chipActive]}
                      onPress={() => handleSelectParent(cat)}
                    >
                      <Text style={[s.chipTxt, active && s.chipTxtActive]}>
                        {lang === 'ar' ? cat.nameAr : cat.nameEn}
                      </Text>
                    </TouchableOpacity>
                  )
                })}
              </View>

              {selectedParent && selectedParent.subcategories.length > 0 ? (
                <>
                  <Text style={[s.sectionLabel, rtlText(isRTL)]}>{t('listings.create.subcategory')}</Text>
                  <View style={s.chipWrap}>
                    {selectedParent.subcategories.map((sub) => {
                      const active = sub.id === selectedSubcategoryId
                      return (
                        <TouchableOpacity
                          key={sub.id}
                          style={[s.chip, active && s.chipActive]}
                          onPress={() => handleSelectSubcategory(sub.id)}
                        >
                          <Text style={[s.chipTxt, active && s.chipTxtActive]}>
                            {lang === 'ar' ? sub.nameAr : sub.nameEn}
                          </Text>
                        </TouchableOpacity>
                      )
                    })}
                  </View>
                </>
              ) : null}

              {attributeFields.length > 0 ? (
                <View style={{ gap: spacing.xs }}>
                  <Text style={[s.sectionLabel, rtlText(isRTL)]}>{t('listings.create.attributes')}</Text>
                  {attributeFields.map((field) => {
                    const label = (lang === 'ar' ? field.labelAr : field.labelEn) ?? field.key
                    const fieldType = field.type?.toLowerCase() ?? 'text'

                    if (fieldType === 'boolean') {
                      const current = attributes[field.key]
                      return (
                        <View key={field.key} style={{ gap: spacing.xs }}>
                          <Text style={[s.fieldLabel, rtlText(isRTL)]}>{label}</Text>
                          <View style={s.chipWrap}>
                            {[
                              { val: true, text: t('common.yes') },
                              { val: false, text: t('common.no') },
                            ].map((opt) => {
                              const active = current === opt.val
                              return (
                                <TouchableOpacity
                                  key={String(opt.val)}
                                  style={[s.chip, active && s.chipActive]}
                                  onPress={() =>
                                    setAttributes((prev) => {
                                      if (prev[field.key] === opt.val) {
                                        const next = { ...prev }
                                        delete next[field.key]
                                        return next
                                      }
                                      return { ...prev, [field.key]: opt.val }
                                    })
                                  }
                                >
                                  <Text style={[s.chipTxt, active && s.chipTxtActive]}>{opt.text}</Text>
                                </TouchableOpacity>
                              )
                            })}
                          </View>
                        </View>
                      )
                    }

                    if (field.options && field.options.length > 0) {
                      return (
                        <View key={field.key} style={{ gap: spacing.xs }}>
                          <Text style={[s.fieldLabel, rtlText(isRTL)]}>{label}</Text>
                          <View style={s.chipWrap}>
                            {field.options.map((opt) => {
                              const active = attributes[field.key] === opt
                              return (
                                <TouchableOpacity
                                  key={opt}
                                  style={[s.chip, active && s.chipActive]}
                                  onPress={() => setAttributes((prev) => ({ ...prev, [field.key]: opt }))}
                                >
                                  <Text style={[s.chipTxt, active && s.chipTxtActive]}>{opt}</Text>
                                </TouchableOpacity>
                              )
                            })}
                          </View>
                        </View>
                      )
                    }
                    const strValue = typeof attributes[field.key] === 'string' ? (attributes[field.key] as string) : ''
                    return (
                      <Input
                        key={field.key}
                        label={label}
                        value={strValue}
                        keyboardType={fieldType === 'number' ? 'numeric' : 'default'}
                        onChangeText={(val) => setAttributes((prev) => ({ ...prev, [field.key]: val }))}
                      />
                    )
                  })}
                </View>
              ) : null}
            </Card>

            <Card style={s.sectionCard}>
              <Input label={t('listings.create.itemTitle')} value={title} onChangeText={setTitle} />
              <Input
                label={t('listings.create.description')}
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={4}
                style={s.multiline}
              />
              <Input
                label={t('listings.create.priceEgp')}
                value={priceText}
                onChangeText={setPriceText}
                keyboardType="numeric"
              />
              {selectedSubcategory?.minAllowedPriceEgp ? (
                <Text style={[s.hint, rtlText(isRTL)]}>
                  {t('listings.create.priceFloorHint', { min: selectedSubcategory.minAllowedPriceEgp })}
                </Text>
              ) : null}
              <View style={s.chipWrap}>
                <TouchableOpacity
                  style={[s.chip, isNegotiable && s.chipActive]}
                  onPress={() => setIsNegotiable((prev) => !prev)}
                  testID="toggle-negotiable"
                >
                  <Text style={[s.chipTxt, isNegotiable && s.chipTxtActive]}>{t('listings.create.isNegotiable')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[s.chip, hasDelivery && s.chipActive]}
                  onPress={() => setHasDelivery((prev) => !prev)}
                  testID="toggle-delivery"
                >
                  <Text style={[s.chipTxt, hasDelivery && s.chipTxtActive]}>{t('listings.create.hasDelivery')}</Text>
                </TouchableOpacity>
              </View>
            </Card>

            <ListingVideoUploader
              videoId={videoId}
              savedListingId={editingListing?.hasVideo ? editingListing.id : null}
              allowed={selectedSubcategory?.allowsVideo === true}
              onChange={setVideoId}
              onBusyChange={setVideoBusy}
            />
            {editingListing?.videoRemovedReason ? (
              <View style={s.noteBox} testID="video-removed-reason">
                <Text style={[s.noteTxt, rtlText(isRTL)]}>
                  {t('video.removedByAdmin', { reason: editingListing.videoRemovedReason })}
                </Text>
              </View>
            ) : null}

            <Card style={s.sectionCard}>
              <Text style={[s.sectionLabel, rtlText(isRTL)]}>{t('listings.create.location')}</Text>
              {geoFailed ? (
                <>
                  <Text style={[s.error, rtlText(isRTL)]} testID="geo-load-error">
                    {t('listings.create.errGeoLoad')}
                  </Text>
                  <Button
                    label={t('common.retry')}
                    tone="plain"
                    onPress={() => void retryGeo()}
                    loading={geoRetrying}
                    disabled={geoRetrying}
                    testID="geo-retry"
                  />
                </>
              ) : null}
              <Text style={[s.fieldLabel, rtlText(isRTL)]}>{t('listings.create.governorate')}</Text>
              <View style={s.chipWrap}>
                {governorates.map((gov) => {
                  const active = gov.id === selectedGovId
                  return (
                    <TouchableOpacity
                      key={gov.id}
                      style={[s.chip, active && s.chipActive]}
                      onPress={() => {
                        if (gov.id === selectedGovId) return
                        setSelectedGovId(gov.id)
                        setSelectedDistrictId(null)
                      }}
                      testID={`listing-gov-${gov.slug}`}
                    >
                      <Text style={[s.chipTxt, active && s.chipTxtActive]}>
                        {lang === 'ar' ? gov.nameAr : gov.nameEn}
                      </Text>
                    </TouchableOpacity>
                  )
                })}
              </View>

              {selectedGov && selectedGov.districts.length > 0 ? (
                <>
                  <Text style={[s.fieldLabel, rtlText(isRTL)]}>{t('listings.create.district')}</Text>
                  <View style={s.chipWrap}>
                    {selectedGov.districts
                      .filter((d) => d.isActive)
                      .map((dist) => {
                        const active = dist.id === selectedDistrictId
                        return (
                          <TouchableOpacity
                            key={dist.id}
                            style={[s.chip, active && s.chipActive]}
                            onPress={() => setSelectedDistrictId(dist.id)}
                            accessibilityState={{ selected: active }}
                            testID={`district-option-${dist.slug}`}
                          >
                            <Text style={[s.chipTxt, active && s.chipTxtActive]}>
                              {lang === 'ar' ? dist.nameAr : dist.nameEn}
                            </Text>
                          </TouchableOpacity>
                        )
                      })}
                  </View>
                </>
              ) : null}
              {districtIssue && !selectedDistrictId && !geoFailed ? (
                <Text style={[s.error, rtlText(isRTL)]} testID="district-error">
                  {districtIssue === 'required'
                    ? t('listings.create.errDistrictRequired')
                    : t('listings.create.errDistrictUnavailable')}
                </Text>
              ) : null}
            </Card>

            <Card style={s.sectionCard}>
              <View style={s.conditionHeader}>
                <Text style={[s.sectionLabel, rtlText(isRTL)]}>{t('listings.create.conditionTitle')}</Text>
                <Badge
                  label={t(`listings.create.condition.${condition}`)}
                  tone={condition === 'NeedsMaintenance' ? 'warning' : 'success'}
                />
              </View>

              <View style={s.chipWrap}>
                {CONDITIONS.map((cond) => {
                  const active = cond === condition
                  return (
                    <TouchableOpacity
                      key={cond}
                      style={[s.chip, active && s.chipActive]}
                      onPress={() => setCondition(cond)}
                      testID={`condition-${cond}`}
                    >
                      <Text style={[s.chipTxt, active && s.chipTxtActive]}>
                        {t(`listings.create.condition.${cond}`)}
                      </Text>
                    </TouchableOpacity>
                  )
                })}
              </View>

              {defectRequired ? (
                <Input
                  label={t('listings.create.defectLabel')}
                  placeholder={t('listings.create.defectPlaceholder')}
                  value={defectDescription}
                  onChangeText={setDefectDescription}
                  error={defectError}
                  multiline
                  numberOfLines={3}
                  style={s.multiline}
                  testID="defect-description-input"
                />
              ) : null}
            </Card>

            <Button
              label={
                mediaBusy
                  ? t(videoBusy ? 'video.waiting' : 'listings.create.waitingForPhotos')
                  : editingId
                    ? t('listings.create.saveChanges')
                    : t('listings.create.submit')
              }
              onPress={() => handleSubmit(false)}
              loading={busy}
              disabled={busy || quotaExceeded || mediaBusy}
              testID="submit-listing-button"
            />
            {editingId && editingListing?.canResubmit ? (
              <Button
                label={t(
                  videoBusy ? 'video.waiting' : photosBusy ? 'listings.create.waitingForPhotos' : 'listings.create.saveAndResubmit',
                )}
                tone="plain"
                onPress={() => handleSubmit(true)}
                loading={busy}
                disabled={busy || mediaBusy}
                testID="resubmit-listing-button"
              />
            ) : null}
          </KeyboardSafeScrollView>
        </KeyboardSafeView>

        <WhatsAppOtpModal
          visible={otpRetry !== null}
          onClose={() => {
            setOtpRetry(null)
            setErrorMsg(t('phoneOtp.err.verificationRequired'))
          }}
          onVerified={handlePhoneVerified}
          onPhoneMissing={() => {
            setOtpRetry(null)
            router.replace('/(auth)/complete-profile')
          }}
        />
      </SafeAreaView>
    </AuthGuard>
  )
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.md },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  backTxt: { color: colors.primary, fontFamily: fonts.semibold, fontSize: 14 },
  title: { fontFamily: fonts.display, fontSize: 20, color: colors.text, flex: 1 },
  quotaCard: { backgroundColor: '#CCFBF1', borderColor: '#99F6E4' },
  quotaCardDanger: { backgroundColor: '#FEE2E2', borderColor: colors.danger },
  quotaTxt: { fontFamily: fonts.semibold, fontSize: 13.5, color: colors.primary },
  quotaTxtDanger: { fontFamily: fonts.semibold, fontSize: 13.5, color: colors.danger },
  sectionCard: { gap: spacing.sm },
  sectionLabel: { fontFamily: fonts.semibold, fontSize: 14.5, color: colors.text },
  fieldLabel: { fontFamily: fonts.medium, fontSize: 13, color: colors.textMuted },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: colors.surface,
  },
  chipActive: { borderColor: colors.primary, backgroundColor: '#CCFBF1' },
  chipTxt: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.text },
  chipTxtActive: { color: colors.primary, fontFamily: fonts.semibold },
  multiline: { minHeight: 80, textAlignVertical: 'top' },
  hint: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.textMuted },
  conditionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  error: { color: colors.danger, fontSize: 13 },
  noteBox: { backgroundColor: '#FEF3C7', borderRadius: radii.sm, padding: spacing.sm },
  noteTxt: { fontFamily: fonts.medium, fontSize: 12.5, color: '#92400E' },
  readOnlyPhoto: { width: 96, height: 96, borderRadius: radii.sm, backgroundColor: colors.mutedSurface },
})
