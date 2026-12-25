/** Full document loads, kept in one object so tests can replace them. */
export const browser = {
  reload: () => window.location.reload(),
  load: (url: string, replace: boolean) =>
    replace ? window.location.replace(url) : window.location.assign(url),
};
