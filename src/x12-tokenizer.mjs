// Streaming X12 ISA-106 delimiter detector and segment scanner (zero dependencies).

export function detectX12Delimiters(rawText) {
  const cleaned = String(rawText ?? '').replace(/^\uFEFF/, '');
  const trimmedStart = cleaned.replace(/^[\r\n\t ]+/, '');
  if (!trimmedStart) {
    return { ok: false, errorCode: 'EMPTY_FILE', message: 'File is empty.' };
  }
  if (!trimmedStart.startsWith('ISA')) {
    return {
      ok: false,
      errorCode: 'INVALID_ISA',
      message: 'Missing X12 ISA envelope header (expected file to begin with "ISA").'
    };
  }
  if (trimmedStart.length < 25) {
    return {
      ok: false,
      errorCode: 'TRUNCATED_ISA',
      message: 'ISA header is truncated before delimiters can be determined.'
    };
  }

  const elementSep = trimmedStart[3];
  let componentSep = ':';
  let segmentTerm = '~';
  let repetitionSep = '^';
  let isaMode = 'standard-106';

  // Count element separators inside the canonical 106-byte ISA envelope.
  if (trimmedStart.length >= 106) {
    let sepCount = 0;
    for (let i = 0; i < 105; i += 1) {
      if (trimmedStart[i] === elementSep) sepCount += 1;
    }
    if (sepCount === 16) {
      repetitionSep = trimmedStart[82];
      componentSep = trimmedStart[104];
      segmentTerm = trimmedStart[105];
    } else {
      isaMode = 'variable-isa';
    }
  } else {
    isaMode = 'variable-isa';
  }

  if (isaMode === 'variable-isa') {
    let sepCount = 0;
    let lastSepIdx = -1;
    for (let i = 3; i < Math.min(trimmedStart.length, 220); i += 1) {
      if (trimmedStart[i] === elementSep) {
        sepCount += 1;
        if (sepCount === 16) {
          lastSepIdx = i;
          break;
        }
      }
    }
    if (lastSepIdx < 0 || lastSepIdx + 2 >= trimmedStart.length) {
      return {
        ok: false,
        errorCode: 'TRUNCATED_ISA',
        message: 'Could not locate all 16 ISA fields and segment terminator.'
      };
    }
    componentSep = trimmedStart[lastSepIdx + 1];
    segmentTerm = trimmedStart[lastSepIdx + 2];
  }

  if (elementSep === segmentTerm || elementSep === componentSep) {
    return {
      ok: false,
      errorCode: 'AMBIGUOUS_DELIMITERS',
      message: 'Detected colliding X12 delimiters in ISA header.'
    };
  }

  return {
    ok: true,
    text: trimmedStart,
    elementSep,
    componentSep,
    repetitionSep,
    segmentTerm,
    isaMode
  };
}

/**
 * Generator yielding parsed segment arrays [tag, el1, el2, ...] with zero regex backtracking.
 */
export function* streamX12Segments(text, elementSep, segmentTerm) {
  const stripCrlf = segmentTerm !== '\n' && segmentTerm !== '\r';
  let pos = 0;
  const len = text.length;
  let truncatedTail = false;

  while (pos < len) {
    let end = text.indexOf(segmentTerm, pos);
    if (end === -1) {
      end = len;
      const tail = (stripCrlf ? text.slice(pos, end).replace(/[\r\n]+/g, '') : text.slice(pos, end)).trim();
      if (tail.length > 0) {
        truncatedTail = true;
        yield { fields: tail.split(elementSep), truncated: true };
      }
      break;
    }

    let rawSeg = text.slice(pos, end);
    pos = end + 1;
    if (segmentTerm === '\r' && pos < len && text[pos] === '\n') {
      pos += 1;
    }
    if (stripCrlf) {
      rawSeg = rawSeg.replace(/[\r\n]+/g, '');
    }
    const seg = rawSeg.trim();
    if (!seg) continue;
    yield { fields: seg.split(elementSep), truncated: false };
  }

  return { truncatedTail };
}
