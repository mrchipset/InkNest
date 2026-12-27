export async function send(path: string, method: string, data: unknown) {
  const response = await fetch("/api/v1/" + path, {
    method,
    headers: { "Content-Type": "application/json", "X-CMS-Request": "1" },
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok)
    throw Object.assign(Error(result.error.message), {
      status: response.status,
    });
  return result.data;
}
