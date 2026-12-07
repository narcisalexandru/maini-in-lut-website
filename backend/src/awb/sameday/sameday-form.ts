function appendFormValue(params: URLSearchParams, key: string, value: unknown): void {
  if (value === null || value === undefined) {
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => appendFormValue(params, `${key}[${index}]`, item));
    return;
  }
  if (typeof value === 'object') {
    Object.entries(value).forEach(([childKey, child]) => {
      appendFormValue(params, `${key}[${childKey}]`, child);
    });
    return;
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    params.append(key, String(value));
  }
}

export function encodeSamedayForm(fields: Record<string, unknown>): string {
  const params = new URLSearchParams();
  Object.entries(fields).forEach(([key, value]) => appendFormValue(params, key, value));
  return params.toString();
}
