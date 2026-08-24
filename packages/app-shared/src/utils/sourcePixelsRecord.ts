export interface SerializedSourcePixels {
  width: number
  height: number
  buffer: ArrayBuffer
}

export function serializeSourcePixels(
  width: number,
  height: number,
  pixels: Uint8ClampedArray,
): SerializedSourcePixels {
  const expected = width * height * 4
  if (pixels.length < expected) {
    throw new Error('Pixel buffer does not match width and height')
  }
  const copy = pixels.slice(0, expected)
  return { width, height, buffer: copy.buffer }
}

export function deserializeSourcePixels(record: SerializedSourcePixels): {
  width: number
  height: number
  pixels: Uint8ClampedArray
} {
  const expected = record.width * record.height * 4
  if (record.buffer.byteLength < expected) {
    throw new Error('Pixel buffer does not match width and height')
  }
  return {
    width: record.width,
    height: record.height,
    pixels: new Uint8ClampedArray(record.buffer.slice(0, expected)),
  }
}
