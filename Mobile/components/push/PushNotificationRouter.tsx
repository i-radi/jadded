import { useEffect } from 'react'
import { useRouter, type Href } from 'expo-router'
import { loadNotifications, routeForNotificationData } from '@/lib/push/push-notifications'

/**
 * Renders nothing. Shows notifications while the app is open and opens the My Subscription
 * screen when the user taps a subscription notification (including a tap that launched the app).
 * A no-op wherever push is unavailable (Expo Go, web).
 */
export function PushNotificationRouter() {
  const router = useRouter()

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
        if (route) router.push(route as Href)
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
