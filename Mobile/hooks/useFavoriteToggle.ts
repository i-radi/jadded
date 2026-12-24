import { useCallback, useRef, useState } from 'react'
import { Alert } from 'react-native'
import { useAuth } from '@/contexts/AuthContext'
import { useI18n } from '@/contexts/I18nContext'
import { isAuthRequiredError, useLoginRedirect } from '@/hooks/useLoginRedirect'
import { ApiRequestError } from '@/lib/api/http'
import { emitFavoriteChanged } from '@/lib/favorites-events'
import { setFavorite } from '@/lib/services/favorites.service'

/**
 * Heart toggle shared by the feed, the favorites list and the detail screen.
 * Guests are sent to login (returning to `returnTo`); signed-in users get an optimistic
 * update that is broadcast through `favorites-events` and rolled back on failure.
 */
export function useFavoriteToggle(returnTo: string) {
  const { session } = useAuth()
  const { t } = useI18n()
  const goToLogin = useLoginRedirect()
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set())
  const inFlight = useRef(new Set<string>())

  const toggleFavorite = useCallback(
    async (listingId: string, currentlyFavorite: boolean) => {
      if (!session) {
        goToLogin(returnTo)
        return
      }
      if (inFlight.current.has(listingId)) return
      inFlight.current.add(listingId)
      setBusyIds(new Set(inFlight.current))

      const next = !currentlyFavorite
      emitFavoriteChanged(listingId, next)
      try {
        await setFavorite(listingId, next)
      } catch (err) {
        emitFavoriteChanged(listingId, currentlyFavorite)
        if (isAuthRequiredError(err)) {
          goToLogin(returnTo)
        } else if (err instanceof ApiRequestError && err.code === 'SELLER_BLOCKED_BY_YOU') {
          Alert.alert(t('block.err.blockedByYou'))
        } else if (err instanceof ApiRequestError && err.code === 'LISTING_NOT_FOUND') {
          Alert.alert(t('discovery.errListingGone'))
        } else {
          Alert.alert(t('common.errorGeneric'))
        }
      } finally {
        inFlight.current.delete(listingId)
        setBusyIds(new Set(inFlight.current))
      }
    },
    [goToLogin, returnTo, session, t],
  )

  return { toggleFavorite, busyIds }
}
