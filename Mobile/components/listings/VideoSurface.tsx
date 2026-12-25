import React, { useEffect, useRef } from 'react'
import { StyleSheet } from 'react-native'
import { useVideoPlayer, VideoView } from 'expo-video'
import { colors, radii } from '@/lib/theme'

/** The native player. Imported lazily, only where `isVideoSupported()`. */
export default function VideoSurface({ url, onError }: { url: string; onError: () => void }) {
  const player = useVideoPlayer(url, (created) => {
    created.muted = true
    created.play()
  })
  const onErrorRef = useRef(onError)
  onErrorRef.current = onError

  useEffect(() => {
    const subscription = player.addListener('statusChange', ({ status }) => {
      if (status === 'error') onErrorRef.current()
    })
    return () => subscription.remove()
  }, [player])

  return <VideoView player={player} style={s.video} nativeControls contentFit="contain" />
}

const s = StyleSheet.create({
  video: { width: '100%', aspectRatio: 16 / 9, borderRadius: radii.md, backgroundColor: colors.text },
})
