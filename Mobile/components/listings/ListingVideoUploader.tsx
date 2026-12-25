import React, { useRef, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import { ListingVideoPlayer } from '@/components/listings/ListingVideoPlayer'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Primitives'
import { useI18n } from '@/contexts/I18nContext'
import { usePublicConfig } from '@/contexts/PublicConfigContext'
import { ApiRequestError } from '@/lib/api/http'
import { rtlText } from '@/lib/i18n/rtl-style'
import { fileSize } from '@/lib/media/compress-image'
import {
  compressVideo,
  DEFAULT_VIDEO_MAX_MB,
  DEFAULT_VIDEO_MAX_SECONDS,
  isVideoSupported,
  isVideoTooLong,
} from '@/lib/media/video'
import { uploadListingVideo } from '@/lib/services/listings.service'
import { colors, fonts, spacing } from '@/lib/theme'
import { confirm } from '@/lib/ui/dialog'
import { describeApiError } from '@/lib/utils/auth-errors'

export interface ListingVideoUploaderProps {
  /** `undefined` = untouched, `null` = remove the saved video, a string = a new upload. */
  videoId: string | null | undefined
  /** The listing being edited, when it already has a video. */
  savedListingId: string | null
  /** The chosen category takes videos; a saved video can still be removed when it does not. */
  allowed: boolean
  onChange: (videoId: string | null | undefined) => void
  onBusyChange: (busy: boolean) => void
}

export function ListingVideoUploader({
  videoId,
  savedListingId,
  allowed,
  onChange,
  onBusyChange,
}: ListingVideoUploaderProps) {
  const { t, isRTL } = useI18n()
  const config = usePublicConfig()
  const maxSeconds = config.videoMaxSeconds || DEFAULT_VIDEO_MAX_SECONDS
  const maxMb = config.videoMaxMb || DEFAULT_VIDEO_MAX_MB

  // Percent while compressing, `'uploading'` after, `null` when idle.
  const [step, setStep] = useState<number | 'uploading' | null>(null)
  const [duration, setDuration] = useState<number | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const workingRef = useRef(false)

  if (!isVideoSupported()) return null

  const showsSaved = videoId === undefined && savedListingId !== null
  const hasVideo = typeof videoId === 'string' || showsSaved
  if (!allowed && !hasVideo) return null

  const describeUploadError = (err: unknown): string => {
    if (!(err instanceof ApiRequestError)) return t('video.processFailed')
    switch (err.code) {
      case 'VIDEO_TOO_LONG':
        return t('video.tooLong', { seconds: maxSeconds })
      case 'VIDEO_TOO_LARGE':
      case 'HTTP_413':
        return t('video.tooLarge', { mb: maxMb })
      case 'STORAGE_QUOTA_EXCEEDED':
        return t('video.storageFull')
      default:
        return describeApiError(err, t)
    }
  }

  const upload = async (asset: ImagePicker.ImagePickerAsset) => {
    if (isVideoTooLong(asset.duration, maxSeconds)) {
      setErrorMsg(t('video.tooLong', { seconds: maxSeconds }))
      return
    }
    setStep(0)
    const uri = await compressVideo(asset.uri, (fraction) =>
      setStep((current) => (typeof current === 'number' ? Math.round(fraction * 100) : current)),
    )
    // An unreadable size is left for the server to judge.
    const size = await fileSize(uri).catch(() => 0)
    if (size > maxMb * 1024 * 1024) {
      setErrorMsg(t('video.tooLarge', { mb: maxMb }))
      return
    }
    setStep('uploading')
    const result = await uploadListingVideo({ uri, name: 'video.mp4', type: 'video/mp4' })
    setDuration(Math.round(result.durationSeconds))
    onChange(result.videoId)
  }

  const choose = async (source: 'library' | 'camera') => {
    if (workingRef.current) return
    workingRef.current = true
    onBusyChange(true)
    setErrorMsg(null)
    try {
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['videos'], videoMaxDuration: maxSeconds }
      let result: ImagePicker.ImagePickerResult
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync()
        if (!permission.granted) {
          setErrorMsg(t('listings.photos.permissionDenied'))
          return
        }
        result = await ImagePicker.launchCameraAsync(options)
      } else {
        // The system picker needs no media permission.
        result = await ImagePicker.launchImageLibraryAsync(options)
      }
      const asset = result.canceled ? undefined : result.assets[0]
      if (asset) await upload(asset)
    } catch (err) {
      setErrorMsg(describeUploadError(err))
    } finally {
      workingRef.current = false
      setStep(null)
      onBusyChange(false)
    }
  }

  const remove = async () => {
    const agreed = await confirm({
      title: t('video.removeTitle'),
      message: t('video.removeMessage'),
      confirmLabel: t('video.remove'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    })
    if (!agreed) return
    setErrorMsg(null)
    onChange(savedListingId ? null : undefined)
  }

  const busy = step !== null

  return (
    <Card>
      <View style={s.container} testID="video-uploader">
        <Text style={[s.title, rtlText(isRTL)]}>{t('video.sectionTitle')}</Text>
        {allowed ? (
          <>
            <Text style={[s.guidance, rtlText(isRTL)]}>{t('video.guidance', { seconds: maxSeconds })}</Text>
            <Text style={[s.warning, rtlText(isRTL)]} testID="video-warning">
              {t('video.privacyWarning')}
            </Text>
            <Text style={[s.guidance, rtlText(isRTL)]}>{t('video.compatibilityNote')}</Text>
          </>
        ) : null}
        {errorMsg ? (
          <Text style={[s.error, rtlText(isRTL)]} testID="video-upload-error">
            {errorMsg}
          </Text>
        ) : null}

        {busy ? (
          <View style={s.loadingRow}>
            <ActivityIndicator color={colors.primary} />
            <Text style={[s.loadingTxt, rtlText(isRTL)]} testID="video-progress">
              {step === 'uploading' ? t('video.uploading') : t('video.compressing', { percent: step })}
            </Text>
          </View>
        ) : null}

        {typeof videoId === 'string' ? (
          <Text style={[s.ready, rtlText(isRTL)]} testID="video-ready">
            {duration ? t('video.readyWithLength', { seconds: duration }) : t('video.ready')}
          </Text>
        ) : null}
        {showsSaved && savedListingId ? (
          <>
            <Text style={[s.ready, rtlText(isRTL)]}>{t('video.saved')}</Text>
            <ListingVideoPlayer listingId={savedListingId} />
          </>
        ) : null}
        {videoId === null ? <Text style={[s.guidance, rtlText(isRTL)]}>{t('video.willBeRemoved')}</Text> : null}

        {allowed ? (
          <View style={s.actionsRow}>
            <Button
              label={t(hasVideo ? 'video.replace' : 'video.pick')}
              onPress={() => void choose('library')}
              disabled={busy}
              style={s.actionBtn}
              testID="video-pick"
            />
            <Button
              label={t('video.record')}
              tone="plain"
              onPress={() => void choose('camera')}
              disabled={busy}
              style={s.actionBtn}
              testID="video-record"
            />
          </View>
        ) : null}
        {hasVideo ? (
          <Button
            label={t('video.remove')}
            tone="plain"
            onPress={() => void remove()}
            disabled={busy}
            testID="video-remove"
          />
        ) : null}
      </View>
    </Card>
  )
}

const s = StyleSheet.create({
  container: { gap: spacing.sm },
  title: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  guidance: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.textMuted },
  warning: { fontFamily: fonts.medium, fontSize: 12.5, color: '#92400E' },
  error: { color: colors.danger, fontSize: 13 },
  ready: { fontFamily: fonts.medium, fontSize: 13, color: colors.primary },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  loadingTxt: { fontFamily: fonts.medium, fontSize: 13, color: colors.primary },
  actionsRow: { flexDirection: 'row', gap: spacing.sm },
  actionBtn: { flex: 1 },
})
