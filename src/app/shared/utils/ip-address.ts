export function ipAddress(value: string): boolean {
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
