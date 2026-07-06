(function (crackling) {
  const BIG_BED_URL = '/bbproxy/stony_coral.bb'

  async function fetchRange(startByte, endByte) {
    const res = await fetch(BIG_BED_URL, {
      headers: { Range: `bytes=${startByte}-${endByte}` }
    })
    if (!res.ok && res.status !== 206) throw new Error(`Fetch failed: ${res.status}`)
    return res.arrayBuffer()
  }

  function getChromId(ab, name, le) {
    const dv = new DataView(ab)
    const keySize = dv.getUint32(8, le)
    const valSize = dv.getUint32(12, le)
    const decoder = new TextDecoder()

    function search(offset) {
      const isLeaf = dv.getUint8(offset) === 1
      const count  = dv.getUint16(offset + 2, le)
      offset += 4
      if (isLeaf) {
        for (let i = 0; i < count; i++) {
          const key = decoder.decode(new Uint8Array(ab, offset, keySize)).replace(/\0/g, '')
          if (key === name) return dv.getUint32(offset + keySize, le)
          offset += keySize + valSize
        }
        return null
      } else {
        let childOffset = null
        for (let i = 0; i < count; i++) {
          const key = decoder.decode(new Uint8Array(ab, offset, keySize)).replace(/\0/g, '')
          const ptr = Number(dv.getBigUint64(offset + keySize, le))
          if (name >= key) childOffset = ptr
          offset += keySize + 8
        }
        return childOffset ? search(childOffset) : null
      }
    }

    return search(32) // B+ tree root starts after 32-byte header
  }

  function getRTreeBlocks(ab, indexOffset, chromId, start, end, le) {
    const dv = new DataView(ab)
    const blocks = []

    function search(bufOffset) {
      if (bufOffset + 4 > ab.byteLength) return
      const isLeaf = dv.getUint8(bufOffset) === 1
      const count  = dv.getUint16(bufOffset + 2, le)
      bufOffset += 4
      for (let i = 0; i < count; i++) {
        if (bufOffset + (isLeaf ? 32 : 24) > ab.byteLength) break
        const sChrom = dv.getUint32(bufOffset, le)
        const sBase  = dv.getUint32(bufOffset + 4, le)
        const eChrom = dv.getUint32(bufOffset + 8, le)
        const eBase  = dv.getUint32(bufOffset + 12, le)
        const overlaps = sChrom <= chromId && eChrom >= chromId &&
                         !(eBase <= start || sBase >= end)
        if (overlaps) {
          if (isLeaf) {
            blocks.push({
              offset: Number(dv.getBigUint64(bufOffset + 16, le)),
              size:   Number(dv.getBigUint64(bufOffset + 24, le)),
            })
          } else {
            search(Number(dv.getBigUint64(bufOffset + 16, le)) - indexOffset)
          }
        }
        bufOffset += isLeaf ? 32 : 24
      }
    }

    search(48) // skip 48-byte R-tree header
    return blocks
  }

  async function fetchAndParseBlocks(blocks, chromId, queryStart, queryEnd, le) {
    const features = []
    for (const { offset, size } of blocks) {
      const compressed = new Uint8Array(await fetchRange(offset, offset + size - 1))
      const stream = new DecompressionStream('deflate')
      const writer = stream.writable.getWriter()
      const reader = stream.readable.getReader()
      writer.write(compressed)
      writer.close()

      const chunks = []
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        chunks.push(value)
      }

      const totalLength = chunks.reduce((n, c) => n + c.byteLength, 0)
      const buf = new Uint8Array(totalLength)
      let pos = 0
      for (const chunk of chunks) { buf.set(chunk, pos); pos += chunk.byteLength }

      const bdv = new DataView(buf.buffer)
      pos = 0
      while (pos < totalLength - 12) {
        const fChrom = bdv.getUint32(pos, le); pos += 4
        const fStart = bdv.getUint32(pos, le); pos += 4
        const fEnd   = bdv.getUint32(pos, le); pos += 4
        let rest = ''
        while (pos < totalLength) {
          const ch = bdv.getUint8(pos++)
          if (ch === 0) break
          rest += String.fromCharCode(ch)
        }
        if (fChrom === chromId && fEnd > queryStart && fStart < queryEnd) {
          features.push({ start: fStart, end: fEnd, rest })
        }
      }
    }
    return features
  }

  async function queryBigBed(queryRefName, queryStart, queryEnd) {
    const le = true
    const headerBuf = await fetchRange(0, 63)
    const dv = new DataView(headerBuf)
    if (dv.getUint32(0, le) !== 0x8789F2EB) throw new Error('Not a BigBed file')

    const chromTreeOffset     = Number(dv.getBigUint64(8, le))
    const unzoomedIndexOffset = Number(dv.getBigUint64(24, le))

    const chromTreeBuf = await fetchRange(chromTreeOffset, chromTreeOffset + 65535)
    const chromId = getChromId(chromTreeBuf, queryRefName, le)
    if (chromId === null) throw new Error(`Chromosome "${queryRefName}" not found in BigBed`)

    const rTreeBuf = await fetchRange(unzoomedIndexOffset, unzoomedIndexOffset + 524287)
    const blocks = getRTreeBlocks(rTreeBuf, unzoomedIndexOffset, chromId, queryStart, queryEnd, le)

    return fetchAndParseBlocks(blocks, chromId, queryStart, queryEnd, le)
  }

  crackling.queryBigBed = queryBigBed

})(window.crackling = window.crackling || {})