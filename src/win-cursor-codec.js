// Pure Node.js binary encoder for multi-DPI Windows .cur and RIFF ACON .ani cursors.

function encodeDibFrame(frame) {
  const { width, height, rgba } = frame;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new Error(`Invalid frame dimensions: ${width}x${height}`);
  }
  const expectedLen = width * height * 4;
  if (!rgba || rgba.length !== expectedLen) {
    throw new Error(`Invalid RGBA buffer length ${rgba ? rgba.length : 0}, expected ${expectedLen}`);
  }

  const xorSize = width * height * 4;
  const andRowStride = Math.ceil(width / 32) * 4;
  const andSize = andRowStride * height;
  const dibSize = 40 + xorSize + andSize;

  const buf = Buffer.alloc(dibSize);

  // BITMAPINFOHEADER (40 bytes)
  buf.writeUInt32LE(40, 0); // biSize
  buf.writeInt32LE(width, 4); // biWidth
  buf.writeInt32LE(height * 2, 8); // biHeight (XOR + AND)
  buf.writeUInt16LE(1, 12); // biPlanes
  buf.writeUInt16LE(32, 14); // biBitCount
  buf.writeUInt32LE(0, 16); // biCompression = BI_RGB
  buf.writeUInt32LE(xorSize + andSize, 20); // biSizeImage
  // Remaining 16 bytes stay 0.

  const xorOffset = 40;
  const andOffset = 40 + xorSize;

  // Write bottom-up BGRA XOR pixels and 1-bit AND transparency mask.
  for (let y = 0; y < height; y++) {
    const srcRow = y;
    const dstRow = height - 1 - y;
    for (let x = 0; x < width; x++) {
      const si = (srcRow * width + x) * 4;
      const r = rgba[si];
      const g = rgba[si + 1];
      const b = rgba[si + 2];
      const a = rgba[si + 3];

      const di = xorOffset + (dstRow * width + x) * 4;
      if (a === 0) {
        buf[di] = 0;
        buf[di + 1] = 0;
        buf[di + 2] = 0;
        buf[di + 3] = 0;
        const maskByte = andOffset + dstRow * andRowStride + (x >> 3);
        buf[maskByte] |= 1 << (7 - (x & 7));
      } else {
        buf[di] = b;
        buf[di + 1] = g;
        buf[di + 2] = r;
        buf[di + 3] = a;
      }
    }
  }

  return buf;
}

export function encodeCur(frames) {
  if (!Array.isArray(frames) || frames.length === 0) {
    throw new Error("encodeCur requires at least one frame");
  }

  const dibs = frames.map(encodeDibFrame);
  const headerSize = 6 + frames.length * 16;
  const totalSize = headerSize + dibs.reduce((acc, b) => acc + b.length, 0);
  const out = Buffer.alloc(totalSize);

  // ICONDIR (6 bytes)
  out.writeUInt16LE(0, 0); // idReserved
  out.writeUInt16LE(2, 2); // idType = 2 (CUR)
  out.writeUInt16LE(frames.length, 4); // idCount

  let dataOffset = headerSize;
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const dib = dibs[i];
    const entryOffset = 6 + i * 16;

    out.writeUInt8(f.width >= 256 ? 0 : f.width, entryOffset);
    out.writeUInt8(f.height >= 256 ? 0 : f.height, entryOffset + 1);
    out.writeUInt8(0, entryOffset + 2); // bColorCount
    out.writeUInt8(0, entryOffset + 3); // bReserved
    out.writeUInt16LE(Math.max(0, Math.round(f.hotspotX)), entryOffset + 4);
    out.writeUInt16LE(Math.max(0, Math.round(f.hotspotY)), entryOffset + 6);
    out.writeUInt32LE(dib.length, entryOffset + 8);
    out.writeUInt32LE(dataOffset, entryOffset + 12);

    dib.copy(out, dataOffset);
    dataOffset += dib.length;
  }

  return out;
}

function makeChunk(fourcc, payload) {
  if (fourcc.length !== 4) {
    throw new Error(`Invalid FourCC: ${fourcc}`);
  }
  const pad = payload.length % 2 === 1 ? 1 : 0;
  const out = Buffer.alloc(8 + payload.length + pad);
  out.write(fourcc, 0, 4, "ascii");
  out.writeUInt32LE(payload.length, 4);
  payload.copy(out, 8);
  return out;
}

function makeList(listType, children) {
  const typeBuf = Buffer.from(listType, "ascii");
  if (typeBuf.length !== 4) {
    throw new Error(`Invalid LIST type: ${listType}`);
  }
  const body = Buffer.concat([typeBuf, ...children]);
  return makeChunk("LIST", body);
}

export function encodeAni({ frames, jiffies = 2, title = "Axis Cursor", author = "Antigravity" }) {
  if (!Array.isArray(frames) || frames.length === 0) {
    throw new Error("encodeAni requires at least one .cur frame buffer");
  }

  const inam = makeChunk("INAM", Buffer.from(`${title}\0`, "ascii"));
  const iart = makeChunk("IART", Buffer.from(`${author}\0`, "ascii"));
  const infoList = makeList("INFO", [inam, iart]);

  // ANIHEADER (36 bytes)
  const anihPayload = Buffer.alloc(36);
  anihPayload.writeUInt32LE(36, 0); // cbSize
  anihPayload.writeUInt32LE(frames.length, 4); // nFrames
  anihPayload.writeUInt32LE(frames.length, 8); // nSteps
  anihPayload.writeUInt32LE(0, 12); // iWidth
  anihPayload.writeUInt32LE(0, 16); // iHeight
  anihPayload.writeUInt32LE(32, 20); // iBitCount
  anihPayload.writeUInt32LE(1, 24); // nPlanes
  anihPayload.writeUInt32LE(jiffies, 28); // iDispRate (jiffies: 1/60s)
  anihPayload.writeUInt32LE(1, 32); // bfFlags = AF_ICON
  const anihChunk = makeChunk("anih", anihPayload);

  const iconChunks = frames.map((curBuf) => makeChunk("icon", curBuf));
  const framList = makeList("fram", iconChunks);

  const aconType = Buffer.from("ACON", "ascii");
  const riffBody = Buffer.concat([aconType, anihChunk, infoList, framList]);
  return makeChunk("RIFF", riffBody);
}
