import { Alert, Platform } from 'react-native'

/**
 * Cross-platform dialogs. `Alert.alert` does nothing on the web build, so there the
 * request is drawn by `<DialogHost />` (mounted once in the root layout).
 */

export interface DialogAction {
  key: string
  label: string
  tone?: 'primary' | 'danger'
}

export interface DialogRequest {
  title: string
  message?: string
  /** At most two: Android shows no more than three buttons including cancel. */
  actions: DialogAction[]
  /** Omit for a dialog that cannot be dismissed. */
  cancelLabel?: string
}

type Presenter = (request: DialogRequest) => Promise<string | null>

let webPresenter: Presenter | null = null

export function setWebDialogPresenter(presenter: Presenter | null): void {
  webPresenter = presenter
}

/** Resolves with the chosen action's key, or `null` when cancelled or nothing can show it. */
export function showDialog(request: DialogRequest): Promise<string | null> {
  if (Platform.OS === 'web') return webPresenter ? webPresenter(request) : Promise.resolve(null)
  return new Promise((resolve) => {
    Alert.alert(
      request.title,
      request.message,
      [
        ...(request.cancelLabel
          ? [{ text: request.cancelLabel, style: 'cancel' as const, onPress: () => resolve(null) }]
          : []),
        ...request.actions.map((action) => ({
          text: action.label,
          style: action.tone === 'danger' ? ('destructive' as const) : ('default' as const),
          onPress: () => resolve(action.key),
        })),
      ],
      { cancelable: Boolean(request.cancelLabel), onDismiss: () => resolve(null) },
    )
  })
}

export async function confirm(options: {
  title: string
  message?: string
  confirmLabel: string
  cancelLabel: string
  destructive?: boolean
}): Promise<boolean> {
  const choice = await showDialog({
    title: options.title,
    message: options.message,
    cancelLabel: options.cancelLabel,
    actions: [{ key: 'confirm', label: options.confirmLabel, tone: options.destructive ? 'danger' : 'primary' }],
  })
  return choice === 'confirm'
}

/** A message with a single button to dismiss it. */
export async function notify(options: { title: string; message?: string; okLabel: string }): Promise<void> {
  await showDialog({
    title: options.title,
    message: options.message,
    actions: [{ key: 'ok', label: options.okLabel }],
  })
}

