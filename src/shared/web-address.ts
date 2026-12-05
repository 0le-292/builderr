// Web Links in the text: which addresses are allowed and how a typed address is read.
// Used by the editor and by the desktop app before it opens a link in the browser.

/** Only these open. Anything else (file:, javascript:, app protocols) could start programs on the PC. */
export const WEB_PROTOCOLS = ['http:', 'https:', 'mailto:'] as const;

export function isWebAddress(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (WEB_PROTOCOLS as readonly string[]).includes(parsed.protocol) && (parsed.protocol === 'mailto:' || parsed.hostname !== '');
  } catch {
    return false;
  }
}

/**
 * Reads an address as a person types it: "example.com/wiki" becomes "https://example.com/wiki",
 * "name@example.com" becomes a mailto link. Returns null if it is not a web address.
 */
export function normalizeWebAddress(input: string): string | null {
  const text = input.trim();
  if (!text || /\s/.test(text)) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(text)) return isWebAddress(text) ? text : null;
  if (/^[^@/]+@[^@/]+\.[^@/]+$/.test(text)) return `mailto:${text}`;
  // A bare address needs at least one dot in the host, e.g. "example.com".
  const withScheme = `https://${text.replace(/^\/\//, '')}`;
  try {
    return new URL(withScheme).hostname.includes('.') ? withScheme : null;
  } catch {
    return null;
  }
}
