import { describe, expect, it } from "vitest";
import { fileType, imageSize } from "../../supabase/functions/_shared/file-checks.ts";
import { jpeg, pdf, png, pptx } from "../file-samples";

describe("file checks", () => {
  it("know a file by its bytes", () => {
    expect([pdf(), pptx(), png(1, 1), jpeg(1, 1)].map(fileType)).toEqual(["pdf", "pptx", "png", "jpeg"]);
    expect(fileType(new TextEncoder().encode("<html><script>alert(1)</script>"))).toBeNull();
    expect(fileType(pptx("ppt/vbaProject.bin"))).toBeNull(); // macros
    expect(fileType(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2]))).toBeNull(); // some other zip
    expect(fileType(new Uint8Array())).toBeNull();
  });

  it("read image sizes, and give nothing for a broken image", () => {
    expect(imageSize(png(1280, 720))).toEqual({ width: 1280, height: 720 });
    expect(imageSize(jpeg(1280, 720))).toEqual({ width: 1280, height: 720 });
    expect(imageSize(jpeg(1280, 720).slice(0, 6))).toBeNull();
    expect(imageSize(png(1280, 720).slice(0, 12))).toBeNull();
    expect(imageSize(pdf())).toBeNull();
  });
});
