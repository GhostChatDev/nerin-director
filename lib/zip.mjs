// A zip file from a list of { name, data }, without packages. Plain names, no folders of their own, the same bytes for the same input.
import zlib from "node:zlib";

const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
export function crc32(data) {
  let c = 0xffffffff;
  for (const byte of data) c = TABLE[(c ^ byte) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const DAY = 0x21; // 1 January 1980: no date of anybody's computer goes in
const UTF8 = 0x800;

export function zip(files) {
  const parts = [], list = [];
  let at = 0;
  for (const { name, data } of files) {
    const title = Buffer.from(name, "utf8");
    const small = zlib.deflateRawSync(data, { level: 9 });
    const packed = small.length < data.length;
    const body = packed ? small : data;
    const fields = Buffer.alloc(26); // the part that the file's own header and the list at the end share
    fields.writeUInt16LE(20, 0);
    fields.writeUInt16LE(UTF8, 2);
    fields.writeUInt16LE(packed ? 8 : 0, 4);
    fields.writeUInt16LE(DAY, 8);
    fields.writeUInt32LE(crc32(data), 10);
    fields.writeUInt32LE(body.length, 14);
    fields.writeUInt32LE(data.length, 18);
    fields.writeUInt16LE(title.length, 22);
    const more = Buffer.alloc(14);
    more.writeUInt32LE(at, 10);
    parts.push(Buffer.from("PK\x03\x04", "latin1"), fields, title, body);
    list.push(Buffer.from("PK\x01\x02\x14\x00", "latin1"), fields, more, title);
    at += 30 + title.length + body.length;
  }
  const index = Buffer.concat(list), end = Buffer.alloc(22);
  end.write("PK\x05\x06", 0, "latin1");
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(index.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, index, end]);
}
