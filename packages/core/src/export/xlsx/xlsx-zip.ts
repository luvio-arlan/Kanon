const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  let crc = n;
  for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  return crc >>> 0;
});

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ (crcTable[(crc ^ byte) & 255] ?? 0);
  return (crc ^ 0xffffffff) >>> 0;
}

function header(size: number) {
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  let offset = 0;
  return {
    bytes,
    u16(n: number) {
      view.setUint16(offset, n, true);
      offset += 2;
    },
    u32(n: number) {
      view.setUint32(offset, n, true);
      offset += 4;
    },
  };
}

function entryHeaders(name: Uint8Array, data: Uint8Array, offset: number) {
  const local = header(30);
  const central = header(46);
  local.u32(0x04034b50);
  central.u32(0x02014b50);
  central.u16(20);
  const crc = crc32(data);
  for (const h of [local, central]) {
    h.u16(20);
    h.u16(0x0800);
    h.u16(0);
    h.u16(0);
    h.u16(33);
    h.u32(crc);
    h.u32(data.length);
    h.u32(data.length);
    h.u16(name.length);
    h.u16(0);
  }
  central.u16(0);
  central.u16(0);
  central.u16(0);
  central.u32(0);
  central.u32(offset);
  return { local: local.bytes, central: central.bytes };
}

export function storeZip(files: Record<string, string>): Uint8Array {
  const encoder = new TextEncoder();
  const local: Uint8Array[] = [],
    directory: Uint8Array[] = [];
  let offset = 0;
  for (const [path, xml] of Object.entries(files)) {
    const name = encoder.encode(path),
      data = encoder.encode(xml);
    const h = entryHeaders(name, data, offset);
    local.push(h.local, name, data);
    directory.push(h.central, name);
    offset += h.local.length + name.length + data.length;
  }
  const size = directory.reduce((n, b) => n + b.length, 0);
  const count = Object.keys(files).length;
  const end = header(22);
  end.u32(0x06054b50);
  end.u16(0);
  end.u16(0);
  end.u16(count);
  end.u16(count);
  end.u32(size);
  end.u32(offset);
  end.u16(0);
  const result = new Uint8Array(offset + size + 22);
  let cursor = 0;
  for (const part of [...local, ...directory, end.bytes]) {
    result.set(part, cursor);
    cursor += part.length;
  }
  return result;
}
