/**
 * Tiny in-memory bus so every mounted screen (feed, favorites, detail) reflects a
 * heart toggle made on another screen without refetching.
 */
type FavoriteListener = (listingId: string, isFavorite: boolean) => void

const listeners = new Set<FavoriteListener>()

export function emitFavoriteChanged(listingId: string, isFavorite: boolean): void {
  for (const listener of [...listeners]) {
    listener(listingId, isFavorite)
  }
}

export function subscribeFavoriteChanged(listener: FavoriteListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
