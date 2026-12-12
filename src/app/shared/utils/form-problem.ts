export function readFormProblem(body: unknown): { detail: string; fields: Record<string, string> } {
  if (typeof body !== 'object' || body === null) {
    return { detail: '', fields: {} };
  }

  const problem = body as { detail?: unknown; errors?: unknown };
  const fields = new Map<string, string>();
  if (Array.isArray(problem.errors)) {
    for (const error of problem.errors) {
      if (typeof error?.field === 'string' && typeof error.message === 'string') {
        const previous = fields.get(error.field);
        fields.set(error.field, previous ? `${previous} ${error.message}` : error.message);
      }
    }
  }
  return {
    detail: typeof problem.detail === 'string' ? problem.detail : '',
    fields: Object.fromEntries(fields),
  };
}
