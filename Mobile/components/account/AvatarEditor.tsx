import React, { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import { Button } from '@/components/ui/Button'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { useI18n } from '@/contexts/I18nContext'
import { ApiRequestError } from '@/lib/api/http'
import { rtlText } from '@/lib/i18n/rtl-style'
import { compressImage } from '@/lib/media/compress-image'
import { removeAvatar, uploadAvatar, type AuthUser } from '@/lib/services/auth.service'
import { colors, spacing } from '@/lib/theme'

interface Props {
  name: string
  avatarUrl?: string | null
  onUpdated: (user: AuthUser) => Promise<void>
  /** Shown beside the photo. */
  children?: React.ReactNode
}

/** Profile photo with change / remove, shared by the Account tab and Edit profile. */
export function AvatarEditor({ name, avatarUrl, onUpdated, children }: Props) {
  const { t, isRTL } = useI18n()
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const mapError = (err: unknown, fallbackKey: 'account.avatar.uploadFailed' | 'account.avatar.removeFailed'): string => {
    if (err instanceof ApiRequestError) {
      switch (err.code) {
        case 'FILE_TOO_LARGE':
          return t('account.avatar.fileTooLarge')
        case 'INVALID_FILE_TYPE':
          return t('account.avatar.invalidFileType')
        case 'NETWORK_ERROR':
          return err.message
        default:
          return t(fallbackKey)
      }
    }
    return t(fallbackKey)
  }

  const handleChange = async () => {
    if (busy) return
    setErrorMsg(null)
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!perm.granted) {
      setErrorMsg(t('account.avatar.permissionDenied'))
      return
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
      exif: false,
    })
    if (result.canceled || result.assets.length === 0) return
    const asset = result.assets[0]

    setBusy('upload')
    try {
      let file
      try {
        file = await compressImage(asset, `avatar-${Date.now()}`)
      } catch {
        setErrorMsg(t('account.avatar.processFailed'))
        return
      }
      await onUpdated(await uploadAvatar(file))
    } catch (err) {
      setErrorMsg(mapError(err, 'account.avatar.uploadFailed'))
    } finally {
      setBusy(null)
    }
  }

  const handleRemove = async () => {
    if (busy) return
    setErrorMsg(null)
    setBusy('remove')
    try {
      await onUpdated(await removeAvatar())
    } catch (err) {
      setErrorMsg(mapError(err, 'account.avatar.removeFailed'))
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <View style={s.identityRow}>
        <UserAvatar
          name={name}
          avatarUrl={avatarUrl}
          size={64}
          accessibilityLabel={t('account.avatar.label')}
          testID="account-avatar"
        />
        <View style={s.identityInfo}>{children}</View>
      </View>
      {errorMsg ? (
        <Text style={[s.error, rtlText(isRTL)]} testID="avatar-error">
          {errorMsg}
        </Text>
      ) : null}
      <View style={s.actions}>
        <Button
          label={t('account.avatar.change')}
          tone="plain"
          onPress={() => void handleChange()}
          loading={busy === 'upload'}
          disabled={busy !== null}
          style={s.button}
          testID="avatar-change-button"
        />
        {avatarUrl ? (
          <Button
            label={t('account.avatar.remove')}
            tone="plain"
            onPress={() => void handleRemove()}
            loading={busy === 'remove'}
            disabled={busy !== null}
            style={s.button}
            testID="avatar-remove-button"
          />
        ) : null}
      </View>
    </>
  )
}

const s = StyleSheet.create({
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  identityInfo: { flex: 1, gap: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  button: { flex: 1 },
  error: { color: colors.danger, fontSize: 13 },
})
