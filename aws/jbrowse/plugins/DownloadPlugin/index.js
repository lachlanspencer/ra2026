(function () {
  const BIG_BED_URL = '/bbproxy/stony_coral.bb'

  const CSV_HEADERS = [
    'seq','sgrnascorer2score','header','start','end','strand','isUnique',
    'passedG20','passedTTTT','passedATPercent','passedSecondaryStructure',
    'ssL1','ssStructure','ssEnergy','acceptedByMm10db','acceptedBySgRnaScorer',
    'consensusCount','passedBowtie','passedOffTargetScore','AT',
    'bowtieChr','bowtieStart','bowtieEnd','mitOfftargetscore',
    'cfdOfftargetscore','passedAvoidLeadingT',
  ]

  // ── Byte-range fetch ─────────────────────────────────────────────────────────

  async function fetchRange(startByte, endByte) {
    const res = await fetch(BIG_BED_URL, {
      headers: { Range: `bytes=${startByte}-${endByte}` }
    })
    if (!res.ok && res.status !== 206) throw new Error(`Fetch failed: ${res.status}`)
    return res.arrayBuffer()
  }

  // ── Region ───────────────────────────────────────────────────────────────────

  function getVisibleRegion() {
    const session = window.JBrowseSession
    if (!session) throw new Error('JBrowseSession not available')
    const view = session.views[0]
    if (!view) throw new Error('No views found')
    const { displayedRegions, offsetPx, bpPerPx } = view
    const region = displayedRegions[0]
    const viewportPx = document.querySelector('.MuiToolbar-root')?.clientWidth || 1000
    const visStart = Math.max(region.start, region.start + Math.round(offsetPx * bpPerPx))
    const visEnd   = Math.min(region.end,   region.start + Math.round((offsetPx + viewportPx) * bpPerPx))
    return { refName: region.refName, start: visStart, end: visEnd }
  }

  // ── CSV ──────────────────────────────────────────────────────────────────────

  function featuresToCsv(refName, features) {
    const rows = [CSV_HEADERS.join(',')]
    for (const f of features) {
      const cols = (f.rest || '').split('\t')
      const rowValues = [
        cols[0]  ?? '',   // seq
        cols[3]  ?? '',   // sgrnascorer2score
        refName,          // header
        f.start,          // start
        f.end,            // end
        cols[2]  ?? '',   // strand
        cols[4]  ?? '',   // isUnique
        cols[5]  ?? '',   // passedG20
        cols[6]  ?? '',   // passedTTTT
        cols[7]  ?? '',   // passedATPercent
        cols[8]  ?? '',   // passedSecondaryStructure
        cols[9]  ?? '',   // ssL1
        cols[10] ?? '',   // ssStructure
        cols[11] ?? '',   // ssEnergy
        cols[12] ?? '',   // acceptedByMm10db
        cols[13] ?? '',   // acceptedBySgRnaScorer
        cols[14] ?? '',   // consensusCount
        cols[15] ?? '',   // passedBowtie
        cols[16] ?? '',   // passedOffTargetScore
        cols[17] ?? '',   // AT
        cols[18] ?? '',   // bowtieChr
        cols[19] ?? '',   // bowtieStart
        cols[20] ?? '',   // bowtieEnd
        cols[21] ?? '',   // mitOfftargetscore
        cols[22] ?? '',   // cfdOfftargetscore
        cols[23] ?? '',   // passedAvoidLeadingT
      ]
      const escaped = rowValues.map(v => {
        const s = String(v ?? '')
        return s.includes(',') || s.includes('"') || s.includes('\n')
          ? `"${s.replace(/"/g, '""')}"` : s
      })
      rows.push(escaped.join(','))
    }
    return rows.join('\n')
  }

  function downloadCsv(csv, filename) {
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  // ── BigBed parser (byte-range based) ─────────────────────────────────────────

  async function parseBigBed(queryRefName, queryStart, queryEnd) {
    // 1. Fetch just the 64-byte header
    const headerBuf = await fetchRange(0, 63)
    const dv = new DataView(headerBuf)
    const le = true

    if (dv.getUint32(0, le) !== 0x8789F2EB) throw new Error('Not a BigBed file')

    const chromTreeOffset     = Number(dv.getBigUint64(8, le))
    const unzoomedIndexOffset = Number(dv.getBigUint64(24, le))

    // 2. Fetch the chrom B+ tree (fetch generously — it's small)
    const chromTreeBuf = await fetchRange(chromTreeOffset, chromTreeOffset + 65535)
    const chromId = getChromId(chromTreeBuf, queryRefName, le)
    if (chromId === null) throw new Error(`Chromosome "${queryRefName}" not found in BigBed`)

    // 3. Fetch the R-tree index (fetch generously to cover all nodes)
    const rTreeBuf = await fetchRange(unzoomedIndexOffset, unzoomedIndexOffset + 524287)
    const blocks = getRTreeBlocks(rTreeBuf, unzoomedIndexOffset, chromId, queryStart, queryEnd, le)

    // 4. Fetch only the overlapping data blocks
    return fetchAndParseBlocks(blocks, chromId, queryStart, queryEnd, le)
  }

  function getChromId(ab, name, le) {
    const dv = new DataView(ab)
    const keySize = dv.getUint32(8, le)
    const valSize = dv.getUint32(12, le)
    const decoder = new TextDecoder()
    const treeStart = 32 // B+ tree root starts after 32-byte header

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
        return childOffset ? search(childOffset - (/* absolute->relative */ 0)) : null
      }
    }

    return search(treeStart)
  }

  function getRTreeBlocks(ab, indexOffset, chromId, start, end, le) {
    const dv = new DataView(ab)
    const blocks = []
    // R-tree root is 48 bytes into the index; our buffer starts at indexOffset
    // so root is at byte 48 within the buffer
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
            const childAbsolute = Number(dv.getBigUint64(bufOffset + 16, le))
            // Convert absolute file offset to buffer-relative offset
            search(childAbsolute - indexOffset)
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
      // Fetch only this block's bytes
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
        const fChrom = bdv.getUint32(pos, le);      pos += 4
        const fStart = bdv.getUint32(pos, le);      pos += 4
        const fEnd   = bdv.getUint32(pos, le);      pos += 4
        let rest = ''
        while (pos < totalLength) {
          const ch = bdv.getUint8(pos++);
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

  // ── Main handler ─────────────────────────────────────────────────────────────

  async function handleDownload() {
    try {
      const { refName, start, end } = getVisibleRegion()
      const features = await parseBigBed(refName, start, end)
      if (features.length === 0) {
        alert(`No features found in ${refName}:${start}-${end}`)
        return
      }
      downloadCsv(featuresToCsv(refName, features), `crispr_${refName}_${start}-${end}.csv`)
    } catch (err) {
      console.error('CRISPR download error:', err)
      alert(`Download failed: ${err.message}`)
    }
  }

  // ── Plugin ────────────────────────────────────────────────────────────────────

  class DownloadPlugin {
    install(pluginManager) {}

    configure() {
      if (typeof window === 'undefined' || typeof MutationObserver === 'undefined') return

      const injectButtons = () => {
        document.querySelectorAll('[data-testid="view_menu_icon"]').forEach(menuBtn => {
          if (menuBtn.parentNode.querySelector('.crispr-btn')) return
          const btn = document.createElement('button')
          btn.className = 'crispr-btn'
          btn.textContent = 'CRISPR'
          btn.title = 'Download CRISPR guides for visible region'
          btn.style.cssText = `
            background: none; border: none; cursor: pointer; color: white;
            font-size: 13px; font-weight: 500; padding: 4px 8px;
            border-radius: 4px; font-family: Roboto, sans-serif; letter-spacing: 0.5px;
          `
          btn.onmouseover = () => btn.style.background = 'rgba(255,255,255,0.15)'
          btn.onmouseout  = () => btn.style.background = 'none'
          btn.addEventListener('click', handleDownload)
          menuBtn.parentNode.insertBefore(btn, menuBtn.nextSibling)
        })
      }

      new MutationObserver(injectButtons).observe(document.body, { childList: true, subtree: true })
    }
  }

  globalThis.JBrowsePluginDownloadPlugin = { default: DownloadPlugin }
})()