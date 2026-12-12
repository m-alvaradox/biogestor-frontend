export function ipAddress(value: string): boolean {
  if (value.includes(':')) {
    const bracketed = value.startsWith('[') && value.endsWith(']') ? value : `[${value}]`;
    try {
      const url = new URL(`http://${bracketed}`);
      return url.hostname.startsWith('[') && url.hostname.endsWith(']');
    } catch {
      return false;
    }
  }

  const parts = value.split('.');
  return (
    parts.length === 4 &&
    parts.every(
      (part) =>
        /^\d+$/.test(part) &&
        String(Number(part)) === part &&
        Number(part) >= 0 &&
        Number(part) <= 255,
    )
  );
}
