export type ApiSuccess<T> = {
  success: true
  data: T
  requestId?: string
}

export type ApiError = {
  code: string
  message: string
  details?: unknown
  fieldCodes?: Record<string, string>
}

export type ApiFailure = {
  success: false
  error: ApiError
  requestId?: string
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure

export type PagedResult<T> = {
  items: T[]
  page: number
  pageSize: number
  /** Total rows across all pages (API `PagedResult<T>.totalCount`). */
  totalCount?: number
  /** @deprecated Legacy name kept for older callers; the API sends `totalCount`. */
  total?: number
}

export type KeysetPage<T> = {
  items: T[]
  nextCursor: string | null
}
