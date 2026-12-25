export interface LandingSlugs {
  category?: string;
  district?: string;
}

export function landingPath({ category, district }: LandingSlugs): string {
  const area = district ? `/a/${encodeURIComponent(district)}` : "";
  return category ? `/c/${encodeURIComponent(category)}${area}` : area;
}

/** The slugs of `/c/{category}`, `/a/{district}` or `/c/{category}/a/{district}`. */
export function parseLandingPath(pathname: string): LandingSlugs | null {
  const match =
    /^\/c\/([^/]+)(?:\/a\/([^/]+))?\/?$/.exec(pathname) ??
    /^\/a()\/([^/]+)\/?$/.exec(pathname);
  if (!match) return null;
  try {
    return {
      category: match[1] ? decodeURIComponent(match[1]) : undefined,
      district: match[2] ? decodeURIComponent(match[2]) : undefined,
    };
  } catch {
    return null;
  }
}
