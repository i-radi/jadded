import React, { useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Button } from '@/components/ui/Button'
import { useI18n } from '@/contexts/I18nContext'
import { ApiRequestError } from '@/lib/api/http'
import { rtlText } from '@/lib/i18n/rtl-style'
import { isVideoSupported } from '@/lib/media/video'
import { getListingVideo, resolveListingMediaUrl } from '@/lib/services/listings.service'
import { colors, spacing } from '@/lib/theme'

/** Nothing is requested until the tap. The address expires, so a playback error asks for a new one once. */
export function ListingVideoPlayer({ listingId }: { listingId: string }) {
  const { t, isRTL } = useI18n()
  const [url, setUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const retriedRef = useRef(false)

  if (!isVideoSupported()) return null

  const load = async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const video = await getListingVideo(listingId)
      setUrl(resolveListingMediaUrl(video.url))
    } catch (err) {
      setUrl(null)
      const gone = err instanceof ApiRequestError && (err.code === 'LISTING_NOT_FOUND' || err.code === 'HTTP_404')
      setErrorMsg(t(gone ? 'video.unavailable' : 'video.playFailed'))
    } finally {
      setLoading(false)
    }
  }

  const play = () => {
    retriedRef.current = false
    void load()
  }

  const handleError = () => {
    setUrl(null)
    if (retriedRef.current) {
      setErrorMsg(t('video.playFailed'))
      return
    }
    retriedRef.current = true
    void load()
  }

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Surface = url ? (require('./VideoSurface') as typeof import('./VideoSurface')).default : null

  return (
    <View style={s.container}>
      {errorMsg ? (
        <Text style={[s.error, rtlText(isRTL)]} testID="video-error">
          {errorMsg}
        </Text>
      ) : null}
      {Surface && url ? (
        <Surface key={url} url={url} onError={handleError} />
      ) : (
        <Button label={t('video.play')} tone="plain" onPress={play} loading={loading} testID="video-play" />
      )}
    </View>
  )
}

const s = StyleSheet.create({
  container: { gap: spacing.xs },
  error: { color: colors.danger, fontSize: 13 },
})
