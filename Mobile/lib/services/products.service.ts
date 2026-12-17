import { apiFetch, callApi } from '@/lib/api/http'
import type { KeysetPage } from '@/lib/types/api.types'
import { createIdempotencyKey } from '@/lib/utils/idempotency'

export interface ProductSummary {
  id: string
  sku: string
  name: string
  description: string
  category: 'Electronics' | 'Workspace' | 'Audio' | 'Accessories'
  price: number
  currency: string
  rating: number
  reviewCount: number
  inStock: boolean
  badge?: string | null
  createdAt: string
  updatedAt: string
}

export interface PagedProductsResponse {
  items: ProductSummary[]
  page: number
  pageSize: number
  total: number
  totalCount: number
  totalPages: number
}

export interface CreateProductPayload {
  sku: string
  name: string
  description?: string | null
  category: ProductSummary['category']
  price: number
  currency?: string
  inStock?: boolean
  badge?: string | null
}

export async function listProducts(params: {
  search?: string
  category?: string
  inStock?: boolean
  limit?: number
  cursor?: string | null
} = {}): Promise<KeysetPage<ProductSummary>> {
  let nextCursor: string | null = null
  const res = await apiFetch<ProductSummary[]>('/api/products', {
    auth: false,
    query: {
      search: params.search,
      category: params.category,
      inStock: params.inStock,
      limit: params.limit ?? 20,
      cursor: params.cursor ?? undefined,
    },
    onHeaders: (headers) => {
      nextCursor = headers.get('X-Next-Cursor') ?? headers.get('x-next-cursor')
    },
  })

  if (!res.success) {
    throw new Error(res.error.message)
  }

  return { items: res.data, nextCursor }
}

export async function listProductsPaged(params: {
  page?: number
  pageSize?: number
  search?: string
  sortBy?: string
  sortDir?: 'asc' | 'desc'
} = {}): Promise<PagedProductsResponse> {
  return callApi<PagedProductsResponse>('/api/products/paged', {
    auth: false,
    query: {
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 10,
      search: params.search,
      sortBy: params.sortBy,
      sortDir: params.sortDir,
    },
  })
}

export async function getProductById(id: string): Promise<ProductSummary> {
  return callApi<ProductSummary>(`/api/products/${id}`, { auth: false })
}

export async function createProduct(payload: CreateProductPayload): Promise<ProductSummary> {
  return callApi<ProductSummary>('/api/products', {
    method: 'POST',
    body: payload,
    headers: { 'Idempotency-Key': createIdempotencyKey() },
  })
}

export async function updateProduct(
  id: string,
  payload: Omit<CreateProductPayload, 'sku'>
): Promise<ProductSummary> {
  return callApi<ProductSummary>(`/api/products/${id}`, {
    method: 'PUT',
    body: payload,
  })
}

export async function deleteProduct(id: string): Promise<void> {
  await callApi(`/api/products/${id}`, { method: 'DELETE' })
}
