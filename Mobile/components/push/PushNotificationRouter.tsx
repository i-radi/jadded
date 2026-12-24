import { useEffect, useRef } from 'react'
import { usePathname, useRouter, type Href } from 'expo-router'
import { loadNotifications, routeForNotificationData } from '@/lib/push/push-notifications'

/**
 * Renders nothing. Shows notifications while the app is open and opens the matching screen (My
 * Subscription or My Listings) when the user taps one (including a tap that launched the app).
 * A no-op wherever push is unavailable (Expo Go, web).
 */
export function PushNotificationRouter() {
  const router = useRouter()
  const pathname = usePathname()
  // Read through a ref: the tap listener is registered once.
  const pathnameRef = useRef(pathname)
  pathnameRef.current = pathname

  useEffect(() => {
    const Notifications = loadNotifications()
    if (!Notifications) return

    let subscription: { remove: () => void } | null = null
    try {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: false,
          shouldSetBadge: false,
        }),
      })

      // A tap that launched the app can be delivered both ways; open it only once.
      const handled = new Set<string>()
      const open = (request: { identifier: string; content: { data?: unknown } }) => {
        if (handled.has(request.identifier)) return
        handled.add(request.identifier)
        const route = routeForNotificationData(request.content.data)
        if (!route) return
        // Already there: replace it (which reloads it) instead of stacking a second copy.
        if (route === pathnameRef.current) router.replace(route as Href)
        else router.push(route as Href)
      }

      const last = Notifications.getLastNotificationResponse()
      if (last?.notification) {
        open(last.notification.request)
        Notifications.clearLastNotificationResponse()
      }

      subscription = Notifications.addNotificationResponseReceivedListener((response) => {
        open(response.notification.request)
      })
    } catch {
      // Push is optional; never let it break app start.
    }

    return () => {
      try {
        subscription?.remove()
      } catch {
        // ignore
      }
    }
  }, [router])

  return null
}
