const maxImageBytes = 6 * 1024 * 1024;

export function validExamImage(input: unknown): input is string {
  if (typeof input !== "string") return false;
  const header = /^data:image\/(jpeg|png|webp);base64,/.exec(input);
  if (!header) return false;
  const body = input.slice(header[0].length);
  return body.length > 0 && body.length % 4 === 0 &&
    body.length <= 4 * Math.ceil(maxImageBytes / 3) &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(body);
}

const field = (value: unknown) => typeof value === "string" ? value.trim().slice(0, 300) : "";

export function examMarkers(input: unknown) {
  if (!Array.isArray(input)) return [];
  return input.slice(0, 80).flatMap(item => {
    const name = field(item?.name);
    const value = Number.isFinite(item?.value) ? item.value : field(item?.value);
    if (!name || value === "") return [];
    const reference = field(item.reference);
    const status = reference && ["dentro", "acima", "abaixo"].includes(item.status)
      ? item.status : "sem_referencia";
    return [{ name, value, unit: field(item.unit), reference, status }];
  });
}
