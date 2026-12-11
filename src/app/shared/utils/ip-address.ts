export function ipAddress(value: string): boolean {
  if (value.startsWith('[') && value.endsWith(']')) {
    try {
      const url = new URL(`http://${value}`);
      return url.hostname === value;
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
