// Tiny made-up files: enough of each format for the checks to recognise.
const text = (value: string) => new TextEncoder().encode(value);

export const pdf = () => text("%PDF-1.7\n% made up for a test\n%%EOF\n");

export const pptx = (extra = "") => new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...text(`[Content_Types].xml ppt/presentation.xml ${extra}`)]);

export function png(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, ...text("IHDR")]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

export function jpeg(width: number, height: number): Uint8Array {
  // Start of image, one application segment, then the start of frame.
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 0x11, 0, 0xff, 0xd9]);
}
