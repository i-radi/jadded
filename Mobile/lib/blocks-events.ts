/** Lets mounted screens (feed, favorites, detail) react to a block or unblock made elsewhere. */
type BlockListener = (userId: string, blocked: boolean) => void

const listeners = new Set<BlockListener>()

export function emitBlockChanged(userId: string, blocked: boolean): void {
  for (const listener of [...listeners]) {
    listener(userId, blocked)
  }
}

export function subscribeBlockChanged(listener: BlockListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
