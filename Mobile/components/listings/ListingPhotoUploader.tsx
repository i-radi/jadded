import React, { useState } from 'react'
import { ActivityIndicator, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Primitives'
import { useI18n } from '@/contexts/I18nContext'
import { ApiRequestError } from '@/lib/api/http'
import { rtlText } from '@/lib/i18n/rtl-style'
import {
  resolveListingMediaUrl,
  uploadListingMedia,
  type ListingPhotoItem,
  type UploadMediaAsset,
} from '@/lib/services/listings.service'
import { colors, fonts, radii, spacing } from '@/lib/theme'

const DEFAULT_MAX_PHOTOS = 8
const MAX_FILE_BYTES = 5 * 1024 * 1024

function normalizePhotos(items: ListingPhotoItem[]): ListingPhotoItem[] {
  if (items.length === 0) return []
  const hasCover = items.some((p) => p.isCover)
  return items.map((item, idx) => ({
    ...item,
    sortOrder: idx,
    isCover: hasCover ? item.isCover : idx === 0,
  }))
}

export interface ListingPhotoUploaderProps {
  photos: ListingPhotoItem[]
  onChange: (photos: ListingPhotoItem[]) => void
  maxPhotos?: number
}

export function ListingPhotoUploader({
  photos,
  onChange,
  maxPhotos = DEFAULT_MAX_PHOTOS,
}: ListingPhotoUploaderProps) {
  const { t, isRTL } = useI18n()
  const [uploading, setUploading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const handleUploadAssets = async (assets: ImagePicker.ImagePickerAsset[]) => {
    if (assets.length === 0) return
    const remaining = maxPhotos - photos.length
    if (remaining <= 0) {
      setErrorMsg(t('listings.photos.maxReached', { max: maxPhotos }))
      return
    }

    const oversized = assets.some((a) => typeof a.fileSize === 'number' && a.fileSize > MAX_FILE_BYTES)
    if (oversized) {
      setErrorMsg(t('listings.photos.fileTooLarge'))
      return
    }

    const selected = assets.slice(0, remaining)
    const payload: UploadMediaAsset[] = selected.map((asset, idx) => ({
      uri: asset.uri,
      name: asset.fileName ?? `photo-${Date.now()}-${idx + 1}.jpg`,
      type: asset.mimeType ?? 'image/jpeg',
    }))

    setUploading(true)
    setErrorMsg(null)
    try {
      const res = await uploadListingMedia(payload)
      const appended: ListingPhotoItem[] = res.files.map((item, idx) => ({
        storageKey: item.storageKey,
        url: item.url,
        contentType: item.contentType,
        sizeBytes: item.sizeBytes,
        sortOrder: photos.length + idx,
        isCover: photos.length === 0 && idx === 0,
      }))
      onChange(normalizePhotos([...photos, ...appended]))
    } catch (err) {
      if (err instanceof ApiRequestError) {
        switch (err.code) {
          case 'STORAGE_QUOTA_EXCEEDED':
            setErrorMsg(t('listings.photos.storageQuotaExceeded'))
            break
          case 'FILE_TOO_LARGE':
            setErrorMsg(t('listings.photos.fileTooLarge'))
            break
          case 'INVALID_FILE_TYPE':
            setErrorMsg(t('listings.photos.invalidFileType'))
            break
          default:
            setErrorMsg(err.message || t('listings.photos.uploadFailed'))
        }
      } else {
        setErrorMsg(t('listings.photos.uploadFailed'))
      }
    } finally {
      setUploading(false)
    }
  }

  const handlePickLibrary = async () => {
    if (uploading) return
    if (photos.length >= maxPhotos) {
      setErrorMsg(t('listings.photos.maxReached', { max: maxPhotos }))
      return
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!perm.granted) {
      setErrorMsg(t('listings.photos.permissionDenied'))
      return
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: maxPhotos - photos.length,
      quality: 0.85,
    })
    if (!result.canceled && result.assets.length > 0) {
      await handleUploadAssets(result.assets)
    }
  }

  const handleTakePhoto = async () => {
    if (uploading) return
    if (photos.length >= maxPhotos) {
      setErrorMsg(t('listings.photos.maxReached', { max: maxPhotos }))
      return
    }
    const perm = await ImagePicker.requestCameraPermissionsAsync()
    if (!perm.granted) {
      setErrorMsg(t('listings.photos.permissionDenied'))
      return
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    })
    if (!result.canceled && result.assets.length > 0) {
      await handleUploadAssets(result.assets)
    }
  }

  const handleSetCover = (index: number) => {
    onChange(
      photos.map((item, idx) => ({
        ...item,
        sortOrder: idx,
        isCover: idx === index,
      })),
    )
  }

  const handleMove = (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= photos.length) return
    const next = [...photos]
    const [moved] = next.splice(index, 1)
    next.splice(target, 0, moved)
    onChange(normalizePhotos(next))
  }

  const handleRemove = (index: number) => {
    onChange(normalizePhotos(photos.filter((_, idx) => idx !== index)))
  }

  return (
    <View style={s.container}>
      <Text style={[s.title, rtlText(isRTL)]}>
        {t('listings.photos.title', { count: photos.length, max: maxPhotos })}
      </Text>
      <Text style={[s.guidance, rtlText(isRTL)]}>{t('listings.photos.guidance')}</Text>

      {errorMsg ? <Text style={[s.error, rtlText(isRTL)]}>{errorMsg}</Text> : null}

      <View style={s.actionsRow}>
        <Button
          label={t('listings.photos.pickLibrary')}
          onPress={handlePickLibrary}
          disabled={uploading || photos.length >= maxPhotos}
          style={s.actionBtn}
          testID="pick-library-button"
        />
        <Button
          label={t('listings.photos.takePhoto')}
          tone="plain"
          onPress={handleTakePhoto}
          disabled={uploading || photos.length >= maxPhotos}
          style={s.actionBtn}
          testID="take-photo-button"
        />
      </View>

      {uploading ? (
        <View style={s.loadingRow}>
          <ActivityIndicator color={colors.primary} />
          <Text style={[s.loadingTxt, rtlText(isRTL)]}>{t('listings.photos.uploading')}</Text>
        </View>
      ) : null}

      {photos.length > 0 ? (
        <View style={s.grid}>
          {photos.map((photo, index) => (
            <View key={photo.storageKey} style={s.card} testID={`photo-item-${index}`}>
              <Image source={{ uri: resolveListingMediaUrl(photo.url) }} style={s.thumb} resizeMode="cover" />
              <View style={s.cardBody}>
                {photo.isCover ? (
                  <Badge label={t('listings.photos.coverBadge')} tone="success" />
                ) : (
                  <TouchableOpacity onPress={() => handleSetCover(index)} testID={`set-cover-${index}`}>
                    <Text style={[s.linkTxt, rtlText(isRTL)]}>{t('listings.photos.setCover')}</Text>
                  </TouchableOpacity>
                )}
                <View style={s.cardControls}>
                  <TouchableOpacity
                    disabled={index === 0}
                    onPress={() => handleMove(index, -1)}
                    testID={`move-earlier-${index}`}
                  >
                    <Text style={[s.ctrlTxt, index === 0 && s.ctrlDisabled]}>{t('listings.photos.moveEarlier')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={index === photos.length - 1}
                    onPress={() => handleMove(index, 1)}
                    testID={`move-later-${index}`}
                  >
                    <Text style={[s.ctrlTxt, index === photos.length - 1 && s.ctrlDisabled]}>
                      {t('listings.photos.moveLater')}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleRemove(index)} testID={`remove-photo-${index}`}>
                    <Text style={s.removeTxt}>{t('listings.photos.remove')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  )
}

const s = StyleSheet.create({
  container: { gap: spacing.sm },
  title: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  guidance: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.textMuted },
  error: { color: colors.danger, fontSize: 13 },
  actionsRow: { flexDirection: 'row', gap: spacing.sm },
  actionBtn: { flex: 1 },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  loadingTxt: { fontFamily: fonts.medium, fontSize: 13, color: colors.primary },
  grid: { gap: spacing.sm },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  thumb: { width: 72, height: 72, borderRadius: radii.sm, backgroundColor: colors.mutedSurface },
  cardBody: { flex: 1, gap: spacing.xs },
  cardControls: { flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' },
  linkTxt: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.primary },
  ctrlTxt: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.text },
  ctrlDisabled: { opacity: 0.35 },
  removeTxt: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.danger },
})
