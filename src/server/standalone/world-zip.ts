import { createReadStream } from 'node:fs';
import { crc32 } from 'node:zlib';

interface ZipFile {
  name: string;
  path: string;
  size: number;
}

const UINT32_MAX = 0xffffffff;
const ZIP_FLAGS = 0x0808; // UTF-8 filenames, CRC and sizes in a data descriptor.

/** Store immutable files in a ZIP stream, without buffering their contents. */
export async function* worldZip(files: ZipFile[]): AsyncGenerator<Buffer> {
  const directory: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name);
    const header = Buffer.alloc(30 + name.length);
    header.writeUInt32LE(0x04034b50);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(ZIP_FLAGS, 6);
    header.writeUInt16LE(33, 12); // 1980-01-01, the first valid ZIP date.
    header.writeUInt16LE(name.length, 26);
    name.copy(header, 30);
    yield header;

    let checksum = 0;
    let size = 0;
    for await (const chunk of createReadStream(file.path)) {
      checksum = crc32(chunk, checksum);
      size += chunk.length;
      yield chunk;
    }
    if (size !== file.size) throw new Error('ZIP source changed during download');
    const descriptor = Buffer.alloc(16);
    descriptor.writeUInt32LE(0x08074b50);
    descriptor.writeUInt32LE(checksum, 4);
    descriptor.writeUInt32LE(size, 8);
    descriptor.writeUInt32LE(size, 12);
    yield descriptor;

    const record = Buffer.alloc(46 + name.length);
    record.writeUInt32LE(0x02014b50);
    record.writeUInt16LE(20, 4);
    record.writeUInt16LE(20, 6);
    record.writeUInt16LE(ZIP_FLAGS, 8);
    record.writeUInt16LE(33, 14);
    record.writeUInt32LE(checksum, 16);
    record.writeUInt32LE(size, 20);
    record.writeUInt32LE(size, 24);
    record.writeUInt16LE(name.length, 28);
    record.writeUInt32LE(offset, 42);
    name.copy(record, 46);
    directory.push(record);
    offset += header.length + size + descriptor.length;
  }

  const size = directory.reduce((sum, record) => sum + record.length, 0);
  yield* directory;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(offset, 16);
  yield end;
}

export function fitsZip(files: ZipFile[]): boolean {
  return files.length < 65535 && files.reduce(
    (size, file) => size + file.size + 92 + 2 * Buffer.byteLength(file.name), 22,
  ) < UINT32_MAX;
}
