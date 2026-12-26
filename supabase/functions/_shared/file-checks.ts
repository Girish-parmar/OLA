// What a file really is, read from its bytes. Names and browser types are not trusted.

export type FileType = "pdf" | "pptx" | "jpeg" | "png";

const starts = (bytes: Uint8Array, signature: number[]) => signature.every((byte, i) => bytes[i] === byte);

export function fileType(bytes: Uint8Array): FileType | null {
  if (starts(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "pdf";
  if (starts(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
  if (starts(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (starts(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    // A presentation is a zip. File names inside a zip are stored as plain text.
    const names = new TextDecoder("latin1").decode(bytes);
    if (names.includes("ppt/presentation.xml") && !names.includes("vbaProject.bin")) return "pptx";
  }
  return null;
}

/** Width and height of a JPEG or PNG, or null when they cannot be read. */
export function imageSize(bytes: Uint8Array): { width: number; height: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const type = fileType(bytes);
  if (type === "png") return bytes.length >= 24 ? { width: view.getUint32(16), height: view.getUint32(20) } : null;
  if (type !== "jpeg") return null;
  // Walk the JPEG segments up to the "start of frame", which holds the size.
  let at = 2;
  while (at + 9 <= bytes.length && bytes[at] === 0xff) {
    const marker = bytes[at + 1]!;
    if (marker === 0xff) { at += 1; continue; }
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { width: view.getUint16(at + 7), height: view.getUint16(at + 5) };
    }
    at += 2 + view.getUint16(at + 2);
  }
  return null;
}
