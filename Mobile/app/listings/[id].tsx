import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
  type ViewToken,
} from 'react-native'
import { Image } from 'expo-image'
import { useLocalSearchParams, useRouter } from 'expo-router'
import {
  ArrowLeft,
  Eye,
  Flag,
  Heart,
  MapPin,
  Phone,
  Prohibit,
  ShareNetwork,
  ShieldWarning,
  Star,
  WhatsappLogo,
} from 'phosphor-react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { SellerBadge } from '@/components/listings/ListingCard'
import { ListingVideoPlayer } from '@/components/listings/ListingVideoPlayer'
import { ReportListingModal } from '@/components/listings/ReportListingModal'
import { Button } from '@/components/ui/Button'
import { Badge, Card } from '@/components/ui/Primitives'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { useAuth } from '@/contexts/AuthContext'
import { useI18n } from '@/contexts/I18nContext'
import { usePublicConfig } from '@/contexts/PublicConfigContext'
import { useFavoriteToggle } from '@/hooks/useFavoriteToggle'
import { isAuthRequiredError, useLoginRedirect } from '@/hooks/useLoginRedirect'
import { ApiRequestError } from '@/lib/api/http'
import { emitBlockChanged, subscribeBlockChanged } from '@/lib/blocks-events'
import { subscribeFavoriteChanged } from '@/lib/favorites-events'
import { ltrText, rtlFlipIcon, rtlText } from '@/lib/i18n/rtl-style'
import { blockUser, unblockUser } from '@/lib/services/blocks.service'
import {
  getCategoriesTree,
  getPublicListing,
  resolveListingMediaUrl,
  revealListingContact,
  type CategoryTreeItem,
  type ContactChannel,
  type PublicListingDetail,
  type PublicListingPhoto,
} from '@/lib/services/listings.service'
import { colors, fonts, radii, spacing } from '@/lib/theme'
import { confirm, showDialog } from '@/lib/ui/dialog'
import { describeApiError } from '@/lib/utils/auth-errors'
import { formatShortDate } from '@/lib/utils/format'
import { parseAttributeSchema } from '@/lib/utils/listing-attributes'
import { buildDisplayAttributes, buildListingShareUrl, formatPriceNumber } from '@/lib/utils/listing-display'

type LoadState = 'loading' | 'ready' | 'notFound' | 'error'

const GALLERY_VIEWABILITY = { itemVisiblePercentThreshold: 60 }

export default function ListingDetailScreen() {
  const router = useRouter()
  const { t, lang, isRTL } = useI18n()
  const { paidPlansEnabled } = usePublicConfig()
  const { session, loading: authLoading } = useAuth()
  const { width } = useWindowDimensions()
  const goToLogin = useLoginRedirect()

  const params = useLocalSearchParams<{ id?: string }>()
  const listingId = typeof params.id === 'string' ? params.id : ''
  const returnTo = `/listings/${listingId}`
  const signedIn = Boolean(session)

  const [detail, setDetail] = useState<PublicListingDetail | null>(null)
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [categories, setCategories] = useState<CategoryTreeItem[]>([])
  const [photoIndex, setPhotoIndex] = useState(0)
  const [busyChannel, setBusyChannel] = useState<ContactChannel | null>(null)
  const [contactError, setContactError] = useState<string | null>(null)
  const [revealedPhone, setRevealedPhone] = useState<string | null>(null)
  const [reportVisible, setReportVisible] = useState(false)
  const [blockBusy, setBlockBusy] = useState(false)
  const [blockError, setBlockError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!listingId) {
      setLoadState('notFound')
      return
    }
    setLoadState((prev) => (prev === 'ready' ? prev : 'loading'))
    try {
      const next = await getPublicListing(listingId)
      setDetail(next)
      setLoadState('ready')
    } catch (err) {
      setDetail(null)
      setLoadState(err instanceof ApiRequestError && err.code === 'LISTING_NOT_FOUND' ? 'notFound' : 'error')
    }
  }, [listingId])

  // Waits for the stored session so the first call already carries the token, and runs again
  // after signing in so `isFavorite` / `isOwner` are personalised.
  useEffect(() => {
    if (authLoading) return
    void load()
  }, [authLoading, load, signedIn])

  useEffect(() => {
    let active = true
    void getCategoriesTree()
      .then((tree) => {
        if (active) setCategories(tree)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  useEffect(
    () =>
      subscribeFavoriteChanged((id, isFavorite) => {
        setDetail((prev) => (prev && prev.id === id ? { ...prev, isFavorite } : prev))
      }),
    [],
  )

  const { toggleFavorite, busyIds } = useFavoriteToggle(returnTo)

  const photos = useMemo<PublicListingPhoto[]>(
    () => [...(detail?.photos ?? [])].sort((a, b) => a.sortOrder - b.sortOrder),
    [detail?.photos],
  )

  const attributes = useMemo(() => {
    if (!detail) return []
    const subcategory = categories
      .flatMap((parent) => parent.subcategories)
      .find((sub) => sub.id === detail.categoryId)
    return buildDisplayAttributes(detail.attributesJson, parseAttributeSchema(subcategory?.attributeSchemaJson), lang)
  }, [categories, detail, lang])

  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const first = viewableItems[0]
    if (first && typeof first.index === 'number') setPhotoIndex(first.index)
  }).current

  const sellerId = detail?.seller.id
  const sellerBlocked = signedIn && detail?.isSellerBlocked === true

  useEffect(
    () =>
      subscribeBlockChanged((userId, blocked) => {
        if (userId !== sellerId) return
        setDetail((prev) => (prev ? { ...prev, isSellerBlocked: blocked } : prev))
        setRevealedPhone(null)
        setContactError(null)
      }),
    [sellerId],
  )

  const changeBlock = async (userId: string, blocked: boolean) => {
    setBlockBusy(true)
    setBlockError(null)
    try {
      await (blocked ? blockUser(userId) : unblockUser(userId))
      emitBlockChanged(userId, blocked)
    } catch (err) {
      if (isAuthRequiredError(err)) goToLogin(returnTo)
      else setBlockError(describeApiError(err, t))
    } finally {
      setBlockBusy(false)
    }
  }

  const sellerName = detail?.seller.showroomName || detail?.seller.displayName || ''

  const handleBlock = async () => {
    if (!detail || blockBusy) return
    if (!session) {
      goToLogin(returnTo)
      return
    }
    const choice = await showDialog({
      title: t('block.confirmTitle', { name: sellerName }),
      message: t('block.confirmMessage'),
      cancelLabel: t('common.cancel'),
      actions: [
        { key: 'report', label: t('listings.report.title') },
        { key: 'block', label: t('block.action'), tone: 'danger' },
      ],
    })
    if (choice === 'report') setReportVisible(true)
    if (choice === 'block') await changeBlock(detail.seller.id, true)
  }

  const handleUnblock = async () => {
    if (!detail || blockBusy) return
    const agreed = await confirm({
      title: t('block.unblockTitle', { name: sellerName }),
      message: t('block.unblockMessage'),
      confirmLabel: t('block.unblock'),
      cancelLabel: t('common.cancel'),
    })
    if (agreed) await changeBlock(detail.seller.id, false)
  }

  const mapContactError = (err: unknown): string => {
    if (err instanceof ApiRequestError) {
      switch (err.code) {
        case 'RATE_LIMITED':
        case 'HTTP_429':
          return t('detail.errRateLimited')
        case 'SELLER_CONTACT_UNAVAILABLE':
        case 'USER_BLOCKED':
          // Neutral on purpose: nothing tells a blocked buyer they were blocked.
          return t('detail.errContactUnavailable')
        case 'SELLER_BLOCKED_BY_YOU':
          return t('block.err.blockedByYou')
        case 'LISTING_NOT_FOUND':
          return t('discovery.errListingGone')
        case 'NETWORK_ERROR':
          return err.message
        default:
          return t('common.errorGeneric')
      }
    }
    return t('common.errorGeneric')
  }

  const handleContact = async (channel: ContactChannel) => {
    if (!detail || busyChannel) return
    if (!session) {
      goToLogin(returnTo)
      return
    }
    setBusyChannel(channel)
    setContactError(null)
    try {
      const contact = await revealListingContact(detail.id, channel)
      setRevealedPhone(contact.phoneNumber)
      const url = channel === 'whatsapp' ? contact.whatsAppUrl : `tel:${contact.phoneNumber}`
      try {
        await Linking.openURL(url)
      } catch {
        // No dialer / WhatsApp on this device: the number stays visible so it can be dialled by hand.
        setContactError(t('detail.errOpenApp'))
      }
    } catch (err) {
      if (isAuthRequiredError(err)) {
        goToLogin(returnTo)
      } else {
        setContactError(mapContactError(err))
        // Blocked on another device: reload so the banner and unblock appear.
        if (err instanceof ApiRequestError && err.code === 'SELLER_BLOCKED_BY_YOU') void load()
      }
    } finally {
      setBusyChannel(null)
    }
  }

  const handleShare = async () => {
    if (!detail) return
    const url = buildListingShareUrl(detail.id)
    const text = `${detail.title}\n${t('discovery.priceEgp', { price: formatPriceNumber(detail.priceEgp) })}`
    try {
      // iOS appends `url` itself; Android only shares `message`.
      await Share.share(Platform.OS === 'ios' ? { message: text, url } : { message: `${text}\n${url}`, title: detail.title })
    } catch {
      // Share sheet dismissed or unavailable: nothing to do.
    }
  }

  const handleReport = () => {
    if (!session) {
      goToLogin(returnTo)
      return
    }
    setReportVisible(true)
  }

  const header = (
    <View style={s.header}>
      <TouchableOpacity
        style={s.iconBtn}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
        accessibilityRole="button"
        accessibilityLabel={t('common.back')}
        testID="detail-back"
      >
        <ArrowLeft size={20} color={colors.text} style={rtlFlipIcon(isRTL)} />
      </TouchableOpacity>
      <View style={s.headerActions}>
        {detail ? (
          <>
            <TouchableOpacity
              style={s.iconBtn}
              onPress={() => void handleShare()}
              accessibilityRole="button"
              accessibilityLabel={t('detail.share')}
              testID="detail-share"
            >
              <ShareNetwork size={20} color={colors.text} />
            </TouchableOpacity>
            <TouchableOpacity
              style={s.iconBtn}
              onPress={() => void toggleFavorite(detail.id, detail.isFavorite)}
              disabled={busyIds.has(detail.id)}
              accessibilityRole="button"
              accessibilityLabel={detail.isFavorite ? t('favorites.remove') : t('favorites.add')}
              accessibilityState={{ selected: detail.isFavorite }}
              testID="detail-favorite"
            >
              <Heart
                size={20}
                color={detail.isFavorite ? colors.danger : colors.text}
                weight={detail.isFavorite ? 'fill' : 'regular'}
              />
            </TouchableOpacity>
          </>
        ) : null}
      </View>
    </View>
  )

  if (loadState !== 'ready' || !detail) {
    return (
      <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
        {header}
        <View style={s.center}>
          {loadState === 'loading' ? (
            <ActivityIndicator color={colors.primary} testID="detail-loading" />
          ) : (
            <Card style={s.stateCard}>
              <Text style={[s.stateTxt, rtlText(isRTL)]} testID="detail-state-message">
                {loadState === 'notFound' ? t('discovery.errListingGone') : t('discovery.loadError')}
              </Text>
              {loadState === 'error' ? (
                <Button label={t('common.retry')} onPress={() => void load()} />
              ) : (
                <Button label={t('detail.backToFeed')} tone="plain" onPress={() => router.replace('/(tabs)')} />
              )}
            </Card>
          )}
        </View>
      </SafeAreaView>
    )
  }

  const districtName = lang === 'ar' ? detail.districtNameAr : detail.districtNameEn
  const governorateName = lang === 'ar' ? detail.governorateNameAr : detail.governorateNameEn
  const categoryName = lang === 'ar' ? detail.categoryNameAr : detail.categoryNameEn

  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      {header}

      <ScrollView contentContainerStyle={s.scroll}>
        <View>
          {photos.length > 0 ? (
            <FlatList
              data={photos}
              keyExtractor={(photo) => photo.id}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onViewableItemsChanged={onViewableItemsChanged}
              viewabilityConfig={GALLERY_VIEWABILITY}
              getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
              renderItem={({ item }) => (
                <Image
                  source={{ uri: resolveListingMediaUrl(item.url) }}
                  style={[s.photo, { width }]}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  recyclingKey={item.id}
                  transition={150}
                />
              )}
              testID="detail-gallery"
            />
          ) : (
            <View style={[s.photo, s.photoEmpty, { width }]}>
              <Text style={s.photoEmptyTxt}>{t('discovery.noPhoto')}</Text>
            </View>
          )}
          {photos.length > 1 ? (
            <View style={s.photoCounter}>
              <Text style={[s.photoCounterTxt, ltrText]}>
                {t('detail.photoCount', { current: photoIndex + 1, total: photos.length })}
              </Text>
            </View>
          ) : null}
          {paidPlansEnabled && detail.isFeatured ? (
            <View style={s.featured}>
              <Star size={12} color="#92400E" weight="fill" />
              <Text style={s.featuredTxt}>{t('discovery.featured')}</Text>
            </View>
          ) : null}
        </View>

        <View style={s.content}>
          <Text style={[s.title, rtlText(isRTL)]}>{detail.title}</Text>
          <View style={s.priceRow}>
            <Text style={s.price}>{t('discovery.priceEgp', { price: formatPriceNumber(detail.priceEgp) })}</Text>
            {detail.isNegotiable ? <Badge label={t('discovery.negotiable')} tone="neutral" /> : null}
            {detail.hasDelivery ? <Badge label={t('discovery.delivery')} tone="neutral" /> : null}
            {detail.hasVideo ? <Badge label={t('video.badge')} tone="success" /> : null}
          </View>

          <View style={s.metaRow}>
            <View style={s.metaItem}>
              <MapPin size={14} color={colors.textMuted} />
              <Text style={[s.metaTxt, rtlText(isRTL)]}>{`${governorateName} · ${districtName}`}</Text>
            </View>
            <View style={s.metaItem}>
              <Eye size={14} color={colors.textMuted} />
              <Text style={s.metaTxt} testID="detail-view-count">
                {t('detail.views', { count: detail.viewCount })}
              </Text>
            </View>
          </View>
          <Text style={[s.metaTxt, rtlText(isRTL)]}>{categoryName}</Text>

          {detail.hasVideo ? <ListingVideoPlayer key={detail.id} listingId={detail.id} /> : null}

          <Card style={s.sectionCard}>
            <Text style={[s.sectionTitle, rtlText(isRTL)]}>{t('detail.conditionCard')}</Text>
            <View style={s.kvRow}>
              <Text style={[s.kvLabel, rtlText(isRTL)]}>{t('listings.create.conditionTitle')}</Text>
              <Badge
                label={t(`listings.create.condition.${detail.condition}`)}
                tone={detail.condition === 'NeedsMaintenance' ? 'warning' : 'success'}
              />
            </View>
            {detail.defectDescription ? (
              <View style={s.defectBox}>
                <Text style={[s.defectLabel, rtlText(isRTL)]}>{t('detail.defects')}</Text>
                <Text style={[s.defectTxt, rtlText(isRTL)]}>{detail.defectDescription}</Text>
              </View>
            ) : null}
            {attributes.map((attr) => (
              <View key={attr.key} style={s.kvRow}>
                <Text style={[s.kvLabel, rtlText(isRTL)]}>{attr.label}</Text>
                <Text style={[s.kvValue, rtlText(isRTL)]}>
                  {typeof attr.value === 'boolean' ? (attr.value ? t('common.yes') : t('common.no')) : attr.value}
                </Text>
              </View>
            ))}
          </Card>

          <Card style={s.sectionCard}>
            <Text style={[s.sectionTitle, rtlText(isRTL)]}>{t('listings.create.description')}</Text>
            <Text style={[s.body, rtlText(isRTL)]}>{detail.description}</Text>
          </Card>

          <Card style={s.sectionCard}>
            <Text style={[s.sectionTitle, rtlText(isRTL)]}>{t('detail.sellerTitle')}</Text>
            <View style={s.sellerRow}>
              <UserAvatar
                name={detail.seller.showroomName || detail.seller.displayName}
                avatarUrl={detail.seller.avatarUrl}
                size={44}
                testID="detail-seller-avatar"
              />
              <View style={s.sellerInfo}>
                <Text style={[s.sellerName, rtlText(isRTL)]}>
                  {detail.seller.showroomName || detail.seller.displayName}
                </Text>
                {detail.seller.showroomName ? (
                  <Text style={[s.metaTxt, rtlText(isRTL)]}>{detail.seller.displayName}</Text>
                ) : null}
              </View>
            </View>
            <SellerBadge
              accountType={detail.seller.accountType}
              isVerifiedMerchant={detail.seller.isVerifiedMerchant}
            />
            <Text style={[s.metaTxt, rtlText(isRTL)]}>
              {t('detail.memberSince', { date: formatShortDate(detail.seller.memberSince, lang) })}
            </Text>
          </Card>

          {sellerBlocked ? (
            <Card style={s.sectionCard}>
              <Text style={[s.body, rtlText(isRTL)]} testID="detail-blocked-banner">
                {t('block.banner')}
              </Text>
              <Button
                label={t('block.unblock')}
                tone="plain"
                onPress={() => void handleUnblock()}
                loading={blockBusy}
                testID="detail-unblock"
              />
            </Card>
          ) : null}

          {detail.isOwner ? (
            <Card style={s.sectionCard}>
              <Text style={[s.body, rtlText(isRTL)]}>{t('detail.ownListing')}</Text>
              <Button label={t('listings.myListings')} tone="plain" onPress={() => router.push('/listings/mine')} />
            </Card>
          ) : (
            <TouchableOpacity style={s.reportBtn} onPress={handleReport} testID="detail-report">
              <Flag size={16} color={colors.danger} />
              <Text style={s.reportTxt}>{t('listings.report.title')}</Text>
            </TouchableOpacity>
          )}

          {!detail.isOwner && !sellerBlocked ? (
            <TouchableOpacity
              style={s.reportBtn}
              onPress={() => void handleBlock()}
              disabled={blockBusy}
              accessibilityRole="button"
              testID="detail-block"
            >
              <Prohibit size={16} color={colors.danger} />
              <Text style={s.reportTxt}>{t('block.action')}</Text>
            </TouchableOpacity>
          ) : null}
          {blockError ? (
            <Text style={[s.contactError, rtlText(isRTL)]} testID="detail-block-error">
              {blockError}
            </Text>
          ) : null}
        </View>
      </ScrollView>

      {!detail.isOwner && !sellerBlocked ? (
        <View style={s.contactBar}>
          <View style={s.safetyBanner} testID="detail-safety-banner">
            <ShieldWarning size={18} color="#92400E" weight="fill" />
            <Text style={[s.safetyTxt, rtlText(isRTL)]}>{t('detail.safetyTip')}</Text>
          </View>

          {contactError ? (
            <Text style={[s.contactError, rtlText(isRTL)]} testID="detail-contact-error">
              {contactError}
            </Text>
          ) : null}
          {revealedPhone ? (
            <Text style={[s.revealed, rtlText(isRTL)]} selectable testID="detail-revealed-phone">
              {t('detail.sellerPhone', { phone: `\u2066${revealedPhone}\u2069` })}
            </Text>
          ) : !signedIn ? (
            <Text style={[s.signInHint, rtlText(isRTL)]}>{t('detail.signInToContact')}</Text>
          ) : null}

          <View style={s.contactRow}>
            <TouchableOpacity
              style={[s.contactBtn, s.callBtn, busyChannel !== null && s.contactBtnDisabled]}
              onPress={() => void handleContact('phone')}
              disabled={busyChannel !== null}
              accessibilityRole="button"
              testID="detail-call"
            >
              {busyChannel === 'phone' ? (
                <ActivityIndicator color={colors.primaryText} />
              ) : (
                <>
                  <Phone size={18} color={colors.primaryText} weight="fill" />
                  <Text style={s.contactBtnTxt}>{t('detail.call')}</Text>
                </>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.contactBtn, s.whatsappBtn, busyChannel !== null && s.contactBtnDisabled]}
              onPress={() => void handleContact('whatsapp')}
              disabled={busyChannel !== null}
              accessibilityRole="button"
              testID="detail-whatsapp"
            >
              {busyChannel === 'whatsapp' ? (
                <ActivityIndicator color={colors.primaryText} />
              ) : (
                <>
                  <WhatsappLogo size={18} color={colors.primaryText} weight="fill" />
                  <Text style={s.contactBtnTxt}>{t('detail.whatsapp')}</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      <ReportListingModal listingId={detail.id} visible={reportVisible} onClose={() => setReportVisible(false)} />
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  stateCard: { gap: spacing.md, alignItems: 'center', alignSelf: 'stretch' },
  stateTxt: { fontFamily: fonts.medium, fontSize: 14, color: colors.textMuted, textAlign: 'center' },
  scroll: { paddingBottom: spacing.xl },
  photo: { height: 300, backgroundColor: colors.mutedSurface },
  photoEmpty: { alignItems: 'center', justifyContent: 'center' },
  photoEmptyTxt: { fontFamily: fonts.medium, fontSize: 13, color: colors.textMuted },
  photoCounter: {
    position: 'absolute',
    bottom: spacing.sm,
    end: spacing.sm,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  photoCounterTxt: { fontFamily: fonts.semibold, fontSize: 12, color: '#FFFFFF' },
  featured: {
    position: 'absolute',
    top: spacing.sm,
    start: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  featuredTxt: { fontFamily: fonts.semibold, fontSize: 11.5, color: '#92400E' },
  content: { padding: spacing.lg, gap: spacing.sm },
  title: { fontFamily: fonts.display, fontSize: 20, fontWeight: '700', color: colors.text },
  priceRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  price: { fontFamily: fonts.display, fontSize: 20, fontWeight: '700', color: colors.primary },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaTxt: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.textMuted },
  sectionCard: { gap: spacing.sm, marginTop: spacing.xs },
  sectionTitle: { fontFamily: fonts.semibold, fontSize: 15, fontWeight: '600', color: colors.text },
  kvRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  kvLabel: { fontFamily: fonts.regular, fontSize: 13.5, color: colors.textMuted, flexShrink: 1 },
  kvValue: { fontFamily: fonts.semibold, fontSize: 13.5, color: colors.text, flexShrink: 1 },
  defectBox: { backgroundColor: '#FEF3C7', borderRadius: radii.sm, padding: spacing.sm, gap: 2 },
  defectLabel: { fontFamily: fonts.semibold, fontSize: 12.5, color: '#92400E' },
  defectTxt: { fontFamily: fonts.regular, fontSize: 13.5, color: '#92400E' },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.text },
  sellerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  sellerInfo: { flex: 1, gap: 2 },
  sellerName: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  reportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: spacing.md,
  },
  reportTxt: { fontFamily: fonts.semibold, fontSize: 13.5, color: colors.danger },
  contactBar: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  safetyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: '#FEF3C7',
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: spacing.sm,
  },
  safetyTxt: { flex: 1, fontFamily: fonts.medium, fontSize: 12.5, color: '#92400E' },
  contactError: { color: colors.danger, fontSize: 12.5 },
  revealed: { fontFamily: fonts.semibold, fontSize: 13.5, color: colors.text },
  signInHint: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.textMuted },
  contactRow: { flexDirection: 'row', gap: spacing.sm },
  contactBtn: {
    flex: 1,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radii.md,
  },
  callBtn: { backgroundColor: colors.primary },
  whatsappBtn: { backgroundColor: '#128C7E' },
  contactBtnDisabled: { opacity: 0.6 },
  contactBtnTxt: { fontFamily: fonts.semibold, fontSize: 14, fontWeight: '600', color: colors.primaryText },
})
