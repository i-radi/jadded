export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  pageSize: number;
  total?: number;
  totalCount: number;
  totalPages: number;
}

export interface ApiErrorDetail {
  code?: string;
  message?: string;
  details?: Record<string, string[] | string>;
  fieldCodes?: Record<string, string[]>;
}

export type ApiEnvelope<T> =
  | { success: true; data: T }
  | { success: false; error: ApiErrorDetail };

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role?: string;
  roles: string[];
}

export interface AuthTokenResponse {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  expiresIn?: number;
  user?: AuthUser;
}
