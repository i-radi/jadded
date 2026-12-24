import React, { useEffect, useState } from 'react'
import { Image, StyleSheet, Text, View } from 'react-native'
import { resolveListingMediaUrl } from '@/lib/services/listings.service'
import { colors, fonts } from '@/lib/theme'

/** First letter of the first two words, e.g. "Mona Ali" -> "MA". Works for Arabic names too. */
export function getInitials(name?: string | null): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  return words
    .slice(0, 2)
    .map((word) => Array.from(word)[0].toUpperCase())
    .join('')
}

export interface UserAvatarProps {
  name?: string | null
  /** Absolute URL, or a relative `/api/...` path (resolved like listing photos). */
  avatarUrl?: string | null
  size?: number
  accessibilityLabel?: string
  testID?: string
}

/** Round profile photo; falls back to initials when there is no photo or it fails to load. */
export function UserAvatar({ name, avatarUrl, size = 40, accessibilityLabel, testID }: UserAvatarProps) {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [avatarUrl])

  const shape = { width: size, height: size, borderRadius: size / 2 }

  if (avatarUrl && !failed) {
    return (
      <Image
        source={{ uri: resolveListingMediaUrl(avatarUrl) }}
        style={[s.image, shape]}
        resizeMode="cover"
        onError={() => setFailed(true)}
        accessibilityLabel={accessibilityLabel ?? name ?? undefined}
        testID={testID}
      />
    )
  }

  return (
    <View
      style={[s.fallback, shape]}
      accessibilityLabel={accessibilityLabel ?? name ?? undefined}
      testID={testID}
    >
      <Text style={[s.initials, { fontSize: Math.round(size * 0.38) }]} testID={testID ? `${testID}-initials` : undefined}>
        {getInitials(name)}
      </Text>
    </View>
  )
}

const s = StyleSheet.create({
  image: { backgroundColor: colors.mutedSurface },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.mutedSurface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  initials: { fontFamily: fonts.semibold, color: colors.primary },
})
