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
  /** From the `Retry-After` header; set by the client, not sent in the body. */
  retryAfterSeconds?: number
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
