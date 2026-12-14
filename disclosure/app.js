let nextHistoryId = 1;

// 심평원 내진료정보는 양방 코드 앞에 "A"를 붙인다(AC220 → C220). A00~A99 감염병 코드는 A 뒤가 숫자라 영향 없다.
function normalizeDiseaseCode(code) {
  const c = (code || '').replace(/[.\s]/g, '').toUpperCase();
  return /^A[A-Z]\d/.test(c) ? c.slice(1) : c;
}

// "26.08.06", "2025-03-17", "2024-6-19" 형태 날짜를 모두 ISO(YYYY-MM-DD)로 뽑는다.
function extractDates(text) {
  const out = [];
  for (const m of (text || '').matchAll(/(?<!\d)(\d{4})[-.](\d{1,2})[-.](\d{1,2})(?!\d)|(?<!\d)(\d{2})\.(\d{2})\.(\d{2})(?!\d)/g)) {
    const [y, mo, d] = m[1] ? [m[1], m[2], m[3]] : [`20${m[4]}`, m[5], m[6]];
    out.push(`${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`);
  }
  return out;
}

// 긴 심평원 복사본은 AI가 같은 진단코드를 입원/통원/수술 섹션별로 여러 블록으로 쪼개곤 한다.
// 알릴의무는 병명 단위로 판단하므로 같은 코드는 한 병력으로 합친다.
function mergeSameCode(entries) {
  const byCode = new Map();
  const merged = [];
  const sum = (a, b) => (a === null && b === null ? null : (a || 0) + (b || 0));
  const maxNum = (a, b) => (a === null ? b : b === null ? a : Math.max(a, b));
  const pickDate = (a, b, later) => (!a ? b : !b ? a : (a > b) === later ? a : b);
  const joinUnique = (a, b, sep) => [...new Set([a, b].filter(Boolean))].join(sep);

  for (const e of entries) {
    const base = e.진단코드 && byCode.get(e.진단코드);
    if (!base) {
      if (e.진단코드) byCode.set(e.진단코드, e);
      merged.push(e);
      continue;
    }
    if (e.최근진료일 && (!base.최근진료일 || e.최근진료일 > base.최근진료일)) base.현재상태 = e.현재상태;
    base.진단명 = base.진단명 || e.진단명;
    base.최초진단일 = pickDate(base.최초진단일, e.최초진단일, false);
    base.최근진료일 = pickDate(base.최근진료일, e.최근진료일, true);
    base.입원여부 = base.입원여부 || e.입원여부;
    base.입원일수 = sum(base.입원일수, e.입원일수);
    base.수술여부 = base.수술여부 || e.수술여부;
    base.수술명 = joinUnique(base.수술명, e.수술명, ', ') || null;
    base.계속치료일수 = maxNum(base.계속치료일수, e.계속치료일수);
    base.계속투약일수 = maxNum(base.계속투약일수, e.계속투약일수);
    base.통원횟수 = sum(base.통원횟수, e.통원횟수);
    base.약물명 = joinUnique(base.약물명, e.약물명, ', ') || null;
    base.재검사여부 = base.재검사여부 || e.재검사여부;
    base.상시복용여부 = base.상시복용여부 || e.상시복용여부;
    base.비고 = joinUnique(base.비고, e.비고, ' / ');
    base.원본 = joinUnique(base.원본, e.원본, '\n\n');
  }
  return merged;
}

function parseHistoryText(text) {
  if (!text || !text.trim()) return [];

  const blocks = text.split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
  const results = [];

  for (const block of blocks) {
    const lines = block.split('\n').map(l => l.trim()).filter(Boolean);
    const headerLine = lines.find(l => l.startsWith('🔴'));
    if (!headerLine) continue;

    const headerBody = headerLine.replace('🔴', '').trim();
    const [namePart, codePart] = headerBody.split('/').map(s => (s || '').trim());

    const dates = [];
    const entry = {
      id: nextHistoryId++,
      진단명: (namePart || '').replace(/\((양방|한방)\)/g, '').trim(),
      진단코드: normalizeDiseaseCode(codePart),
      최초진단일: null,
      최근진료일: null,
      입원여부: false,
      입원일수: null,
      수술여부: false,
      수술명: null,
      계속치료일수: null,
      계속투약일수: null,
      통원횟수: null,
      약물명: null,
      재검사여부: false,
      상시복용여부: false,
      현재상태: '',
      비고: '',
      원본: block,
    };

    for (const line of lines) {
      if (line.startsWith('입원:')) {
        const v = line.replace('입원:', '').trim();
        if (v && v !== '없음') {
          entry.입원여부 = true;
          const m = v.match(/(\d+)\s*일/);
          if (m) entry.입원일수 = parseInt(m[1], 10);
        }
      } else if (line.startsWith('수술:')) {
        const v = line.replace('수술:', '').trim();
        if (v && v !== '없음') {
          entry.수술여부 = true;
          entry.수술명 = v;
        }
      } else if (line.startsWith('통원:')) {
        const v = line.replace('통원:', '').trim();
        if (v && v !== '없음') {
          const m = v.match(/(\d+)\s*회/);
          if (m) entry.통원횟수 = parseInt(m[1], 10);
        }
      } else if (line.startsWith('투약:')) {
        const v = line.replace('투약:', '').trim();
        if (v && v !== '없음') {
          const m = v.match(/(\d+)\s*일/);
          if (m) entry.계속투약일수 = parseInt(m[1], 10);
        }
      } else if (line.startsWith('약물:')) {
        const v = line.replace('약물:', '').trim();
        if (v && v !== '없음') entry.약물명 = v;
      } else if (line.startsWith('상시복용:')) {
        entry.상시복용여부 = line.replace('상시복용:', '').trim() === '예';
      } else if (line.startsWith('재검사:')) {
        entry.재검사여부 = line.replace('재검사:', '').trim() === '예';
      } else if (line.startsWith('비고:')) {
        entry.비고 = line.replace('비고:', '').trim();
        dates.push(...extractDates(entry.비고));
      } else if (line.startsWith('치료/현상태:')) {
        const v = line.replace('치료/현상태:', '').trim();
        entry.현재상태 = v;
        // "~"로 끝나면 진행중 표기이지만 최근진료일을 자동으로 채우지 않는다
        // (README 5장: 과거에 오늘 날짜로 자동완성 → 완치 사례 오분류 버그 발생)
        if (!v.endsWith('~')) dates.push(...extractDates(v));
      }
    }

    // 첫 날짜가 아니라 상태·비고에 적힌 날짜 중 가장 최근/가장 이른 날짜를 쓴다
    // (AI가 오래된 날짜를 먼저 적어도 3개월/1년/5년 판정이 틀어지지 않게).
    if (dates.length) {
      dates.sort();
      entry.최초진단일 = dates[0];
      entry.최근진료일 = dates[dates.length - 1];
    }

    results.push(entry);
  }

  return mergeSameCode(results);
}

if (typeof module !== 'undefined') {
  module.exports = { parseHistoryText };
}

// ---------------------------------------------------------------------------
// AI 기록 줄 → 병력
// AI는 원문의 기록을 "줄번호|코드|진단명|종류|시작일|종료일|수치|상세" 한 줄씩 옮겨 적기만 한다.
// 중복 제거·합산·병력 묶기·시술 구분·상시복용 기간 판단은 전부 아래 규칙으로 결정한다.
// ---------------------------------------------------------------------------
const RECORD_TYPES = ['진단', '입원', '통원', '수술', '시술', '투약', '정기', '재검'];

// 인수지침 24(심사 TIP): 수술이 아닌 시술·보존치료. 이 키워드면 AI가 "수술"로 옮겨도 시술로 본다.
// 목록에 없는 처치를 AI가 "시술"로 판단한 경우는 놓치지 않게 수술로 두고 "원문 확인" 표시를 붙인다.
const PROCEDURE_KEYWORDS = ['신경차단', '신경근차단', '경막외', '신경성형', '신경감압', '주사', '물리치료', '도수치료', '체외충격파', '프롤로', '약침', '침치료', '침술', '부항', '깁스', '보조기', '냉동치료', '압박스타킹', '방광경', '하이푸', '고강도초음파', '근종용해', '자궁동맥색전', '경화요법', '누점폐쇄'];

// "ㄴ투약", "└ 인공수정체삽입술"처럼 위 병력에 딸린 치료 내용을 적는 줄
const CONTINUATION_LINE_RE = /^\s*(?:ㄴ|└|↳|→|->)/;

// 약물명 칸에 들어와도 약 이름이 아닌 말
const GENERIC_DRUG_WORDS = ['투약', '약', '처방', '약처방', '복용', '약복용', '정기처방', '정기약처방'];

const compactText = s => (s || '').replace(/[\s.]/g, '').toUpperCase();

// "240806" → 원문 "2024-8-6", "24.08.06", "2024년 8월 6일" 등에 맞는 정규식. 연도 없는 "0723"은 "7월 23일"에도 맞는다.
function recordDateRegexes(r) {
  const sep = '\\s*[-./년월]\\s*';
  return [r.start, r.end].map(s => (s || '').replace(/\D/g, '')).filter(d => [4, 6, 8].includes(d.length)).map(d => {
    const digits = d.length === 8 ? d.slice(2) : d;
    // "2022.08"을 AI가 2208로 적는 경우(앞 두 자리가 월일 수 없음) → 연월로 찾는다
    if (digits.length === 4 && Number(digits.slice(0, 2)) > 12) {
      return new RegExp(`(?<!\\d)(?:20)?${digits.slice(0, 2)}${sep}0?${Number(digits.slice(2))}(?![\\d])`);
    }
    const year = digits.length === 6 ? digits.slice(0, 2) : null;
    const md = digits.slice(-4);
    return new RegExp(`(?<!\\d)${year ? `(?:20)?${year}${sep}` : ''}0?${Number(md.slice(0, 2))}${sep}0?${Number(md.slice(2))}(?!\\d)`);
  });
}

// AI가 적은 줄번호는 틀릴 수 있어(기록 순번을 적거나 옆 기록 줄을 가리킴) 날짜·코드로 원문 줄을 다시 찾는다.
// 날짜가 맞는 줄(+2)에 코드가 같은 줄·바로 위아래 줄에 있으면(+1) 가장 확실하고, 동점이면 AI가 적은 줄에 가까운 쪽.
function locateRecordLine(r, sourceLines) {
  const dateRes = recordDateRegexes(r);
  const code = normalizeDiseaseCode(r.code.replace(/^~/, ''));
  const checkCode = code.length >= 3;
  const claimed = r.lineNo - 1;
  const detailToken = compactText(r.detail).length >= 2 ? compactText(r.detail) : '';
  // 날짜·코드가 원문에 없으면(AI 추정 코드, "약 복용중"처럼 날짜 없는 기록) 진단명이 적힌 가장 가까운 줄로 찾는다
  const byName = () => {
    const token = compactText((r.name || '').replace(/\((양방|한방)\)/g, '')) || compactText(r.detail);
    if (token.length < 2) return r.lineNo;
    // "당뇨병"은 "당뇨 약 복용중"에도 맞게 끝의 병·증을 뗀 말로도 찾고, 정기(계속 복용) 기록은 "복용중" 줄을 우선한다
    const stem = token.length >= 3 ? token.replace(/[병증]$/, '') : token;
    let found = -1;
    let foundScore = 0;
    sourceLines.forEach((line, i) => {
      const text = compactText(line);
      if (!text.includes(stem)) return;
      const score = (text.includes(token) ? 2 : 1) + (r.type === '정기' && ONGOING_MEDICATION_RE.test(line) ? 2 : 0);
      if (score > foundScore || (score === foundScore && Math.abs(i - claimed) < Math.abs(found - claimed))) {
        found = i;
        foundScore = score;
      }
    });
    return found >= 0 ? found + 1 : r.lineNo;
  };
  if (!dateRes.length && !checkCode) return byName();
  const hasCode = i => checkCode && i >= 0 && i < sourceLines.length && compactText(sourceLines[i]).includes(code);
  let best = -1;
  let bestScore = 0;
  sourceLines.forEach((line, i) => {
    if (!line.trim()) return;
    const dateHit = dateRes.some(re => re.test(line));
    const codeNear = hasCode(i) || hasCode(i - 1) || hasCode(i + 1);
    const lineHasDate = extractDates(line).length > 0 || MONTH_DAY_RE.test(line);
    // 약 이름·처치명이 적힌 줄이면 그 줄이 기록 줄일 가능성이 크다(같은 코드 줄 근처로 끌려가지 않게)
    const detailHit = detailToken && compactText(line).includes(detailToken) ? 1 : 0;
    const score = dateRes.length
      ? (dateHit ? 2 : 0) + (codeNear ? 1 : 0) + detailHit
      // 날짜 없이 온 기록("마지막처방일" 줄의 투약)은 코드가 같은/옆 줄에 있으면서 날짜가 적힌 줄을 기록 줄로 본다
      : (codeNear ? 1 : 0) + (codeNear && lineHasDate ? 1 : 0) + (detailToken && compactText(line).includes(detailToken) ? 3 : 0);
    if (score > bestScore || (score > 0 && score === bestScore && Math.abs(i - claimed) < Math.abs(best - claimed))) {
      best = i;
      bestScore = score;
    }
  });
  return best >= 0 ? best + 1 : byName();
}

// "입원x", "수술 X", "입원없음"이 적힌 줄에서 나온 입원/수술 기록은 AI 오독이므로 버린다.
function isNegatedRecord(r, line = '') {
  if (r.type !== '입원' && r.type !== '수술') return false;
  const negated = new RegExp(`${r.type}\\s*[:：]?\\s*(?:x|X|×|없음|무)(?![가-힣A-Za-z])`).test(line);
  const affirmed = new RegExp(`${r.type}\\s*[:：]?\\s*(?:\\d|[oO○](?![가-힣A-Za-z]))`).test(line);
  return negated && !affirmed && r.value === null;
}

// 청크별 AI 출력 → 줄번호 재확인 → 자기 범위 밖 기록(옆 청크 담당) 제거 → 부정 표기 오독 제거
// chunk.lines가 있으면(빠뜨린 줄 재요청) 그 줄에서 나온 기록만 받는다.
function collectRecords(chunks, sourceLines) {
  const records = [];
  for (const chunk of chunks) {
    for (const r of parseRecordLines(chunk.text)) {
      const lineNo = locateRecordLine(r, sourceLines);
      // AI가 날짜를 빼고 옮겼어도 기록 줄에 날짜가 있으면 채운다(날짜가 빠져 3개월·5년 판단이 틀어지는 것 방지)
      if (!r.start && !r.end && r.type !== '정기') {
        const lineDates = extractDates(sourceLines[lineNo - 1]);
        if (lineDates.length) {
          r.start = lineDates[0].slice(2).replace(/-/g, '');
          if (lineDates.length > 1) r.end = lineDates[lineDates.length - 1].slice(2).replace(/-/g, '');
        } else {
          // "10-15, 16 도수치료" — 연도 없는 월-일은 MMDD로(올해 기준, 오늘보다 뒤면 작년)
          const md = (MONTH_DAY_LIST_RE.exec(sourceLines[lineNo - 1] || '') || []);
          if (md.length) {
            const days = [md[2], ...((md[3] || '').match(/\d{1,2}/g) || [])];
            const mmdd = d => `${md[1].padStart(2, '0')}${String(d).padStart(2, '0')}`;
            r.start = mmdd(days[0]);
            if (days.length > 1) r.end = mmdd(days[days.length - 1]);
          }
        }
      }
      if (ANSWERED_QUESTION_RE.test(sourceLines[lineNo - 1] || '')) continue;
      const inScope = chunk.lines ? chunk.lines.includes(lineNo) : lineNo >= chunk.from && lineNo <= chunk.to;
      if ((chunks.length > 1 || chunk.lines) && !inScope) continue;
      if (isNegatedRecord(r, sourceLines[lineNo - 1])) continue;
      // AI가 원문에 없는 일수·횟수를 지어내는 경우가 있어(처방 줄에 "30일" 등), 기록 줄 주변에 그 숫자가 없으면 비우고 표시한다
      if (r.value !== null && !valueAppearsNear(r.value, lineNo, sourceLines)) {
        r.value = null;
        r.valueDoubt = true;
      }
      // AI가 날짜 범위만 보고 입원으로 옮기는 경우가 있어, 원문에 입원 근거가 없으면 진단 기록으로 낮추고 표시한다
      if (r.type === '입원' && !hasAdmissionEvidence(lineNo, sourceLines)) {
        records.push({ ...r, lineNo, type: '진단', value: null, admissionDoubt: true });
        continue;
      }
      records.push({ ...r, lineNo });
    }
  }
  return records;
}

const CODE_TOKEN_RE = /(?<![A-Za-z0-9])A?[A-Z]\d{2,5}(?!\d)/;
const MONTH_DAY_RE = /(\d{1,2})\s*월\s*(\d{1,2})\s*일/;
// 줄 첫머리의 "10-15, 16 도수치료"·"11-6, 7 물리치료"(월-일, 같은 달 날짜 나열). "2-3회"처럼 횟수인 경우는 빼려고 뒤에 한글 처치명이 와야 한다
const MONTH_DAY_LIST_RE = /^\s*(\d{1,2})-(\d{1,2})((?:\s*,\s*\d{1,2})*)\s+(?![회일번개년])(?=[가-힣])/;
function monthDayListDates(line, todayStr) {
  const m = MONTH_DAY_LIST_RE.exec(line || '');
  if (!m) return [];
  const month = Number(m[1]);
  const days = [m[2], ...(m[3].match(/\d{1,2}/g) || [])].map(Number);
  if (month < 1 || month > 12 || days.some(d => d < 1 || d > 31)) return [];
  return days.map(d => resolveRecordDate(`${String(month).padStart(2, '0')}${String(d).padStart(2, '0')}`, todayStr)).filter(Boolean);
}
// "[최근 3개월 이내 …] 있음"·"[최근 5년 이내 암·백혈병…] 아니오"처럼 알릴의무 질문에 답한 머리 줄 — 병력이 아니다
const ANSWERED_QUESTION_RE = /^\s*\[[^\]]*(?:이내|개월|년)[^\]]*\]\s*(?:예|아니오|아니요|있음|없음|해당\s*없음|[oxOXyYnN])?\s*$/;
// "- 현재 상태: 완치"처럼 경과만 적은 줄 — 날짜가 있어도 새 기록이 아니다
const STATUS_LINE_RE = /^\s*[-·•*]?\s*현재\s*상태\s*[:：]/;
// "**병력 (병력 각각 기재)**"·"**고혈압/고지혈/당뇨병 있을경우**"처럼 양식의 굵은 제목 줄
const BOLD_HEADING_RE = /^\s*\*\*[^*]+\*\*\s*$/;

// 날짜·코드가 없어도 병력으로 봐야 하는 문구(계속 복용 약, 진단명 꼴)와, 병력이 아닌 설계 요청 문구
const MEDICATION_PHRASE_RE = /복용|투약|처방/;
const ONGOING_MEDICATION_RE = /복용\s*중|정기\s*처방|계속\s*복용/;
// "고고당X", "고혈압X", "당뇨 없음"은 "그 병 없음"이라는 메모다 — 병력이 아니다(고·고·당 = 고혈압·고지혈·당뇨)
const NEGATION_NOTE_RE = /^(?:고혈압|고지혈증?|당뇨병?|이상지질혈증|고|당|지|뇌|심|암|[\/·,])+(?:X|×|없음|무)$/;
// "입원, 수술, 11대, 6대 질병 없음"·"입원/수술 X"처럼 고지 항목을 늘어놓고 없다고만 한 줄
const DENIAL_LIST_RE = /^(?:입원|수술|통원|투약|치료|검사|재검사?|추가검사|\d+대(?:질병|질환)?|중대질환|질병|질환|병력|고지사항|특이사항|[\/·,및])+(?:X|×|없음|무|해당없음|아니오)$/;
const isNegationNote = text => NEGATION_NOTE_RE.test(compactText(text)) || DENIAL_LIST_RE.test(compactText(text));
// 원문에 수술했다고만 적고 수술명은 없는 경우("수술후 지속적 추적관찰", "수술o", "수술받음") — "수술x·수술없음"은 제외
const SURGERY_MENTION_RE = /수술\s*(?:후|받|함|했|하였|o|O|ㅇ|있음|력)/;
const SURGERY_DENIED_RE = /수술\s*(?:x|X|×|없|안\s*함|무)/;
// 검사·선별·접촉·예방접종 코드(Z00~Z13, Z20~Z28)는 기간이 길어도 "계속 치료"로 보지 않는다
const SCREENING_CODE_RE = /^Z(?:0\d|1[0-3]|2[0-8])/;
const DISEASE_NAME_RE = /[가-힣](?:염|증|병|암)(?![가-힣])/;
const REQUEST_PHRASE_RE = /설계|요청|부탁|문의|드립니다|주세요|진단비|치료비|수술비|입원일당|보험료|비급여|갱신형|준비해|기초수급/;
// 심평원 복사본의 "입원", "(통원)", "처방" 같은 섹션 제목 줄
const SECTION_HEADER_RE = /^\s*[(\[]?\s*(입원|통원|외래|처방|투약|수술)\s*[)\]]?\s*(?:내역|기록|병력)?\s*:?\s*$/;
// "최근 3개월 이내 질병/치료 이력", "5년 내 입원 및 수술 이력" 같은 기간 제목 줄
const HEADING_LINE_RE = /(이내|최근|\d+\s*(?:개월|년)).*(이력|내역|병력)\s*:?\s*$/;

// 기록의 일수·횟수가 원문에 실제로 적혀 있는지: 기록 줄과 한 줄 위, 다음 날짜 줄 전까지의 아래 줄(최대 4줄)
function valueAppearsNear(value, lineNo, sourceLines) {
  const re = new RegExp(`(?<!\\d)${value}(?!\\d)`);
  const text = n => sourceLines[n - 1] || '';
  if (re.test(text(lineNo)) || re.test(text(lineNo - 1))) return true;
  for (let n = lineNo + 1; n <= Math.min(lineNo + 4, sourceLines.length); n++) {
    if (extractDates(text(n)).length || MONTH_DAY_RE.test(text(n))) break;
    if (re.test(text(n))) return true;
  }
  return false;
}

// 입원 기록의 근거: 그 줄, 다음 날짜 줄 전까지의 아래 줄(최대 4줄), 또는 위쪽에서 가장 가까운 섹션 제목이 "입원"
function hasAdmissionEvidence(lineNo, sourceLines) {
  const text = n => sourceLines[n - 1] || '';
  const mentions = n => /입원/.test(text(n)) && !SECTION_HEADER_RE.test(text(n));
  if (mentions(lineNo)) return true;
  for (let n = lineNo + 1; n <= Math.min(lineNo + 4, sourceLines.length); n++) {
    if (extractDates(text(n)).length || MONTH_DAY_RE.test(text(n))) break;
    if (mentions(n)) return true;
  }
  for (let n = lineNo - 1; n >= 1; n--) {
    const header = text(n).match(SECTION_HEADER_RE);
    if (header) return header[1] === '입원';
  }
  return false;
}

// 원문 줄에 적힌 "~술" 처치명(시술 키워드 제외). 진단명의 "수술후"처럼 뒤에 글자가 붙은 것은 제외된다.
function surgeryWordsIn(line) {
  return ((line || '').match(/[가-힣]{2,}술(?![가-힣])/g) || []).filter(w => !PROCEDURE_KEYWORDS.some(k => w.includes(k)));
}

// AI가 빠뜨렸을 수 있는 줄:
// - "~술"이 적혔는데 그 줄·바로 위아래 줄에 수술/시술 기록이 없는 줄
// - 날짜가 적혔는데 어떤 기록에도 쓰이지 않은 줄
// - 코드만 있는 줄인데 알려진 병력·기록 줄과 무관한 줄
function findUncoveredLines(records, sourceLines) {
  const covered = new Set(records.map(r => r.lineNo));
  const codes = [...new Set(records.map(r => normalizeDiseaseCode(r.code.replace(/^~/, ''))).filter(c => c.length >= 3))];
  const treatments = records.filter(r => r.type === '수술' || r.type === '시술');
  const treatmentLines = treatments.map(r => r.lineNo);
  const treatmentTexts = treatments.map(r => compactText(`${r.detail}${r.name}`));
  const nearbyDates = n => new Set(records.filter(r => Math.abs(r.lineNo - n) <= 2)
    .flatMap(r => [r.start, r.end].map(x => resolveRecordDate(x, '9999-12-31'))).filter(Boolean));
  const uncovered = [];
  sourceLines.forEach((line, i) => {
    const n = i + 1;
    // 수술명이 날짜 줄과 떨어진 줄에 있어도 같은 수술명이 담긴 수술/시술 기록이 있으면 반영된 것으로 본다
    const missedWords = surgeryWordsIn(line).filter(w => !treatmentTexts.some(t => t.includes(compactText(w))));
    if (missedWords.length && !treatmentLines.some(t => Math.abs(t - n) <= 1)) {
      uncovered.push(n);
      return;
    }
    if (covered.has(n)) return;
    if (ANSWERED_QUESTION_RE.test(line) || STATUS_LINE_RE.test(line) || BOLD_HEADING_RE.test(line)) return;
    const lineDates = extractDates(line);
    // "최초진단 21.11.15"처럼 날짜만 따로 적힌 줄: 그 날짜가 바로 위아래(2줄 안) 기록에 이미 쓰였으면 반영된 것으로 본다
    if (lineDates.length && lineDates.every(d => nearbyDates(n).has(d))) return;
    if (lineDates.length > 0 || MONTH_DAY_RE.test(line) || MONTH_DAY_LIST_RE.test(line)) {
      uncovered.push(n);
      return;
    }
    if (isNegationNote(line)) return;
    // 날짜·코드가 없어도 "고혈압 / 당뇨 약 복용중"처럼 병력 문구가 있으면 확인 대상(설계 요청 문장은 제외)
    const hasCode = CODE_TOKEN_RE.test(line.replace(/\./g, ''));
    const hasHistoryWords = !REQUEST_PHRASE_RE.test(line) && !SECTION_HEADER_RE.test(line) && !HEADING_LINE_RE.test(line)
      && (MEDICATION_PHRASE_RE.test(line) || DISEASE_NAME_RE.test(line) || DISEASE_11_KEYWORDS.some(k => compactText(line).includes(k)));
    if (!hasCode && !hasHistoryWords) return;
    // 날짜 없이 진단명·코드만 있는 줄은 이미 잡힌 병력의 코드 줄이거나 기록 줄 바로 옆(진단명 줄)이면 반영된 것으로 본다
    if (codes.some(c => compactText(line).includes(c)) || covered.has(n - 1) || covered.has(n + 1)) return;
    // "약 처방 주기 : 두달에 한번"처럼 같은 문단(빈 줄 없이 이어진) 2줄 안에 기록이 있으면 그 기록의 항목 줄로 본다
    const sameBlock = (a, b) => sourceLines.slice(Math.min(a, b) - 1, Math.max(a, b)).every(l => l.trim());
    if ([n - 2, n + 2].some(k => covered.has(k) && sameBlock(n, k))) return;
    uncovered.push(n);
  });
  return uncovered;
}

// 재요청 후에도 옮겨지지 않은 원문 줄은 지우지 않고 "원문 확인 필요" 병력으로 남긴다(분류는 항상 확인필요로).
function uncoveredLineHistories(lineNos, sourceLines, todayStr) {
  return lineNos.map(n => {
    const line = sourceLines[n - 1].trim();
    const md = line.match(MONTH_DAY_RE);
    const monthDay = md ? resolveRecordDate(`${md[1].padStart(2, '0')}${md[2].padStart(2, '0')}`, todayStr) : null;
    const dates = [...extractDates(line), monthDay, ...monthDayListDates(line, todayStr)].filter(Boolean).sort();
    const code = line.replace(/\./g, '').match(CODE_TOKEN_RE);
    return {
      id: nextHistoryId++,
      // 줄 내용을 이름에 넣어 진단명 키워드(고혈압·당뇨·암 등)로 10대질병 확인필요가 걸리게 한다
      진단명: `원문 확인 필요 — ${line.length > 40 ? `${line.slice(0, 40)}…` : line}`,
      진단코드: code ? normalizeDiseaseCode(code[0]) : '',
      최초진단일: dates[0] || null,
      최근진료일: dates[dates.length - 1] || null,
      입원여부: false, 입원일수: null, 수술여부: false, 수술명: null,
      계속치료일수: null, 계속투약일수: null, 통원횟수: null, 약물명: null,
      재검사여부: false, 상시복용여부: ONGOING_MEDICATION_RE.test(line),
      현재상태: '',
      비고: 'AI가 이 원문 줄을 옮기지 못했어요. 입원·수술·투약 여부를 직접 확인해 세부 수정에 입력해주세요',
      원본: line,
      원문확인필요: true,
    };
  });
}

// "갑상선암⇥2020-02⇥8⇥3⇥1⇥인심사대상"처럼 탭으로 나뉜 심사 결과표 행. 숫자 칸의 뜻이 확실치 않아 입원·통원·수술은 추정하지 않고
// 병명과 날짜만 읽어 "치료내용 미상"으로 남긴다 → 기간에 걸리는 문항마다 확인필요로 뜬다(AI에게 맡기면 칸을 뒤섞는다).
const TABLE_ROW_RE = /^\s*([^\t]*[가-힣][^\t]*?)\s*\t\s*(\d{4})[-./](\d{1,2})(?:[-./](\d{1,2}))?\s*(?:\t|$)/;

function tableRowHistories(sourceLines) {
  const lines = new Set();
  const histories = [];
  sourceLines.forEach((line, i) => {
    const m = line.match(TABLE_ROW_RE);
    if (!m || Number(m[3]) < 1 || Number(m[3]) > 12) return;
    lines.add(i + 1);
    const [, rawName, year, month, day] = m;
    const date = `${year}-${month.padStart(2, '0')}-${day ? day.padStart(2, '0') : '01'}`;
    histories.push({
      id: nextHistoryId++,
      진단명: rawName.trim(),
      진단코드: '',
      최초진단일: date,
      최근진료일: date,
      날짜정밀도: day ? undefined : 'month',
      입원여부: false, 입원일수: null, 수술여부: false, 수술명: null,
      계속치료일수: null, 계속투약일수: null, 통원횟수: null, 약물명: null,
      재검사여부: false, 상시복용여부: false,
      현재상태: '',
      비고: `표 형식 행이라 입원·통원·수술은 읽지 않았어요${day ? '' : ' · 날짜는 연·월만 있음'}. 원문의 숫자 칸을 확인해 세부 수정에 입력해주세요`,
      원본: line.trim(),
      원문확인필요: true,
      치료내용미상: true,
    });
  });
  return { lines, histories };
}

// AI 기록 추출 → 규칙 병합. 빠뜨린 원문 줄은 그 줄만 한 번 더 요청하고, 그래도 없으면 "원문 확인 필요"로 남긴다.
// extract(onlyLines?)는 { chunks, sourceLines }를 돌려주는 함수(브라우저에선 ai.js extractRecords, 테스트에선 가짜).
async function buildHistoriesWithAI(extract, todayStr) {
  const { chunks, sourceLines } = await extract();
  // 심사 결과표 행은 규칙으로 읽고, 그 줄에서 나온 AI 기록과 누락 판정은 쓰지 않는다
  const table = tableRowHistories(sourceLines);
  const outsideTable = list => list.filter(x => !table.lines.has(typeof x === 'number' ? x : x.lineNo));
  let records = outsideTable(collectRecords(chunks, sourceLines));
  const firstMissing = outsideTable(findUncoveredLines(records, sourceLines));
  let missing = firstMissing;
  if (firstMissing.length) {
    const retry = await extract(firstMissing);
    records = records.concat(outsideTable(collectRecords(retry.chunks, sourceLines)));
    missing = outsideTable(findUncoveredLines(records, sourceLines));
  }
  // 기록이 하나라도 나온 줄(수술명만 빠진 줄)은 recordsToHistories의 수술 안전장치가 처리하므로 별도 병력으로 만들지 않는다.
  const leftoverLines = missing.filter(n => !records.some(r => r.lineNo === n));
  return {
    histories: [...recordsToHistories(records, todayStr, sourceLines), ...table.histories, ...uncoveredLineHistories(leftoverLines, sourceLines, todayStr)],
    records,
    retriedLines: firstMissing,
    missingLines: missing,
  };
}

if (typeof module !== 'undefined') {
  module.exports.findUncoveredLines = findUncoveredLines;
  module.exports.buildHistoriesWithAI = buildHistoriesWithAI;
}

function parseRecordLines(text) {
  const records = [];
  for (const rawLine of (text || '').split('\n')) {
    const line = rawLine.trim();
    if (!/^\d+\s*\|/.test(line)) continue;
    let fields = line.split('|').map(s => s.trim());
    // AI가 코드 칸을 통째로 빼먹은 줄(줄번호|진단명|종류|…)은 칸을 한 칸 밀어 맞춘다
    if (!RECORD_TYPES.includes(fields[3]) && RECORD_TYPES.includes(fields[2])) fields = [fields[0], '', ...fields.slice(1)];
    const [lineNo, rawCode = '', name = '', type = '', start = '', end = '', value = '', ...detail] = fields;
    const num = value.match(/\d+/);
    const count = num && Number(num[0]) > 0 ? Number(num[0]) : null; // "0일"은 의미 없는 값이라 비운다
    // 코드 칸에 사람 이름·날짜 같은 코드 아닌 값이 오면 코드로 쓰지 않는다. 그 외 내용도 전혀 없으면 잡음 줄이라 버린다
    // (날짜가 있던 원문 줄이면 findUncoveredLines가 다시 잡는다).
    const code = /^~?[A-Z]{1,2}\d{2,6}[A-Z]?$/i.test(rawCode.replace(/[.\s]/g, '')) ? rawCode : '';
    if (!code && !name && !start && !end && !count && !detail.join('').trim()) continue;
    records.push({
      lineNo: Number(lineNo),
      code,
      name,
      type: RECORD_TYPES.includes(type) ? type : '진단',
      start,
      end,
      value: count,
      detail: detail.filter(Boolean).join(' ').trim(), // AI가 칸을 더 붙여 "||"가 와도 빈 칸은 버린다
    });
  }
  return records;
}

// YYMMDD / YYYYMMDD / MMDD(연도 없음 → 오늘 이전의 가장 가까운 날짜)
function resolveRecordDate(s, todayStr) {
  const d = (s || '').replace(/\D/g, '');
  let iso = null;
  if (d.length === 6) iso = `20${d.slice(0, 2)}-${d.slice(2, 4)}-${d.slice(4, 6)}`;
  else if (d.length === 8) iso = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
  else if (d.length === 4) {
    const year = Number(todayStr.slice(0, 4));
    iso = `${year}-${d.slice(0, 2)}-${d.slice(2, 4)}`;
    if (iso > todayStr) iso = `${year - 1}-${d.slice(0, 2)}-${d.slice(2, 4)}`;
  }
  if (!iso) return null;
  const [, mo, day] = iso.split('-').map(Number);
  return mo >= 1 && mo <= 12 && day >= 1 && day <= 31 ? iso : null;
}

function toShortDate(iso) {
  return iso ? iso.slice(2).replace(/-/g, '.') : '';
}

// 코드·진단명 없이 온 치료내용 기록("ㄴ투약", "ㄴ인공수정체삽입술")을 원문상 바로 위 병력에 붙인다.
// 빈 줄을 넘어가지는 않는다(떨어진 문단의 처치를 엉뚱한 병력에 붙이지 않게).
// 위에 병력 줄이 연달아 여러 개면(오른쪽·왼쪽 백내장 뒤의 ㄴ수술) 각 병력에 하나씩 붙인다.
function linkContinuationRecords(records, sourceLines) {
  if (!sourceLines.length) return records;
  const nameOf = n => (n || '').replace(/\((양방|한방)\)/g, '').trim();
  // "전립선 증식증 / 당뇨 ⏎ 고지혈 / 고혈압 약 복용중"처럼 날짜 없는 병명 목록 끝에 "약 복용중"이 붙으면 그 문단 전체가 계속 복용 약이다.
  // AI가 그 병들을 진단·투약으로 옮겨도 정기(상시복용)로 바꾸고, 진단명 뒤에 붙은 "약 복용중"은 뗀다.
  const paragraphOf = n => {
    let from = n;
    let to = n;
    while (from > 1 && (sourceLines[from - 2] || '').trim()) from--;
    while (to < sourceLines.length && (sourceLines[to] || '').trim()) to++;
    return sourceLines.slice(from - 1, to);
  };
  records = records.map(r => {
    const ongoing = !r.start && !r.end && ['진단', '투약'].includes(r.type)
      && paragraphOf(r.lineNo).some(l => ONGOING_MEDICATION_RE.test(l) && !extractDates(l).length);
    return { ...r, name: (r.name || '').replace(/\s*약?\s*(?:복용|투약)\s*중.*$/, '').trim(), type: ongoing ? '정기' : r.type };
  });
  // AI 추정 코드(~)만 있고 진단명이 없는 기록은 기준 병력이 될 수 없다
  const named = records.filter(r => (r.code && !r.code.startsWith('~')) || nameOf(r.name));
  const linked = [];
  for (const r of records) {
    // "수면장애 및 불면증 G47.0 / G47.9"처럼 한 줄에 코드가 여럿이면 AI가 둘째 코드를 따로 옮긴다 → 같은 줄의 앞 병력에 합치고 코드는 비고에 남긴다
    if (r.code && !r.code.startsWith('~')) {
      const ownCode = normalizeDiseaseCode(r.code.replace(/^~/, ''));
      const order = records.indexOf(r);
      const sibling = named.find(a => records.indexOf(a) < order && a.code && nameOf(a.name) && a.lineNo === r.lineNo
        && normalizeDiseaseCode(a.code.replace(/^~/, '')) !== ownCode
        && (!nameOf(r.name) || compactText(nameOf(a.name)) === compactText(nameOf(r.name)))
        && [r.lineNo - 1, r.lineNo, r.lineNo + 1].some(n => compactText(sourceLines[n - 1]).includes(ownCode)));
      if (sibling) {
        linked.push({ ...r, code: sibling.code, name: sibling.name, extraCode: ownCode });
        continue;
      }
    }
    if ((r.code && !r.code.startsWith('~')) || nameOf(r.name)) {
      linked.push(r);
      continue;
    }
    // AI가 날짜 줄 번호를 적어도 실제 치료내용은 아래 ㄴ 줄에 있을 수 있어, 상세가 적힌 줄을 찾는다
    let line = r.lineNo;
    const detail = compactText(r.detail);
    for (let n = r.lineNo; detail && n <= Math.min(r.lineNo + 2, sourceLines.length); n++) {
      if (compactText(sourceLines[n - 1]).includes(detail)) {
        line = n;
        break;
      }
    }
    const anchors = [];
    if (CONTINUATION_LINE_RE.test(sourceLines[line - 1] || '')) {
      for (let n = line - 1; n >= 1; n--) {
        const text = sourceLines[n - 1] || '';
        if (!text.trim() || CONTINUATION_LINE_RE.test(text)) break;
        anchors.unshift(...named.filter(a => a.lineNo === n));
      }
    } else {
      anchors.push(...named.filter(a => a.lineNo === line));
    }
    if (!anchors.length) {
      linked.push(r);
      continue;
    }
    const attached = new Set();
    for (const a of anchors) {
      const key = `${normalizeDiseaseCode(a.code.replace(/^~/, ''))}|${compactText(nameOf(a.name))}`;
      if (attached.has(key)) continue;
      attached.add(key);
      linked.push({ ...r, code: a.code, name: a.name, lineNo: line });
    }
  }
  return linked;
}

function recordsToHistories(rawRecords, todayStr, sourceLines = []) {
  const cleanName = n => (n || '').replace(/\((양방|한방)\)/g, '').trim();
  const records = linkContinuationRecords(rawRecords.filter(r => !(isNegationNote(r.name) && !r.code.replace(/^~/, ''))), sourceLines);

  // AI가 추정한 코드(~)는 서로 다른 병에 같은 코드를 붙이기도 해서(고지혈·고혈압 모두 ~I10) 추정 코드끼리는 진단명까지 같아야 한 병력으로 묶는다.
  const groupOf = r => {
    const code = normalizeDiseaseCode(r.code.replace(/^~/, ''));
    if (!code) return null;
    return { key: r.code.startsWith('~') ? `est:${code}:${compactText(cleanName(r.name))}` : code, code };
  };
  // 코드 없이 이름만 온 기록은 같은 이름의 코드 있는 병력에 붙인다.
  const groupByName = new Map();
  // 추정 코드만 있고 진단명이 빠진 기록("22|~C50||진단")은 같은 추정 코드가 붙은, 이름 있는 병력에 붙인다
  // (같은 줄 → 가장 가까운 윗줄 순). 안 그러면 "진단명 미상(C50)"이 따로 생긴다.
  const namedEstimated = [];
  for (const r of records) {
    const group = groupOf(r);
    if (group && cleanName(r.name)) {
      groupByName.set(compactText(cleanName(r.name)), group);
      if (r.code.startsWith('~')) namedEstimated.push({ code: group.code, lineNo: r.lineNo, group });
    }
  }
  const estimatedOwner = r => {
    if (!r.code.startsWith('~') || cleanName(r.name)) return null;
    const code = normalizeDiseaseCode(r.code.replace(/^~/, ''));
    const same = namedEstimated.filter(x => x.code === code);
    const above = same.filter(x => x.lineNo <= r.lineNo).sort((a, b) => b.lineNo - a.lineNo)[0];
    if (above) return above;
    const keys = new Set(same.map(x => x.group.key));
    return keys.size === 1 ? same[0] : null;
  };

  const groups = new Map();
  for (const record of records) {
    const owner = estimatedOwner(record);
    // 붙일 병력을 찾았는데 이 기록의 줄번호가 빈 줄(AI 줄번호 밀림)이면 그 병력의 줄로 옮긴다 — 다른 줄 중복기록으로 세지 않게
    const r = owner && !compactText(sourceLines[record.lineNo - 1] || '') ? { ...record, lineNo: owner.lineNo } : record;
    const { key, code } = (owner && owner.group)
      || groupOf(r)
      || groupByName.get(compactText(cleanName(r.name)))
      || { key: `name:${compactText(cleanName(r.name))}`, code: '' };
    if (!groups.has(key)) groups.set(key, { code, records: [], lineNos: new Set(), estimated: true, duplicates: 0, seen: new Map(), extraCodes: new Set() });
    const g = groups.get(key);
    g.lineNos.add(r.lineNo);
    if (r.extraCode) g.extraCodes.add(r.extraCode);
    if (r.code && !r.code.startsWith('~')) g.estimated = false;
    // 내용이 같은 기록: 같은 원문 줄이면 AI가 두 번 적은 것(조용히 무시), 다른 줄이면 원문의 중복기록(비고에 표시).
    // 입원·통원·투약은 상세 문구가 달라도 날짜·수치가 같으면 같은 기록으로 본다(두 번 합산 방지).
    const detailPart = ['수술', '시술', '정기'].includes(r.type) ? compactText(r.detail) : '';
    const signature = [r.type, r.start.replace(/\D/g, ''), r.end.replace(/\D/g, ''), r.value, detailPart].join('|');
    if (g.seen.has(signature)) {
      if (!g.seen.get(signature).has(r.lineNo)) g.duplicates++;
      g.seen.get(signature).add(r.lineNo);
      continue;
    }
    g.seen.set(signature, new Set([r.lineNo]));
    g.records.push(r);
  }

  const histories = [];
  for (const g of groups.values()) {
    const rs = g.records;
    const ofType = t => rs.filter(r => r.type === t);
    // 같은 코드로 합쳐진 다른 진단명(오른쪽·왼쪽 백내장 등)은 이어 붙여 하나가 사라진 것처럼 보이지 않게 한다
    const names = [];
    for (const n of rs.map(r => cleanName(r.name)).filter(Boolean)) {
      if (!names.some(x => compactText(x) === compactText(n))) names.push(n);
    }
    const name = names.join(' · ');
    // 투약·정기의 상세에 AI가 약 이름 대신 진단명을 넣는 경우만 걸러낸다(수술명은 진단명과 같아도 그대로 둔다).
    const detailOf = r => {
      if (!['투약', '정기'].includes(r.type)) return r.detail;
      const compact = compactText(r.detail);
      return names.some(n => compactText(n) === compact) || GENERIC_DRUG_WORDS.includes(compact) ? '' : r.detail;
    };
    const sumValues = list => (list.some(r => r.value !== null) ? list.reduce((s, r) => s + (r.value || 0), 0) : null);
    const range = r => {
      const s = resolveRecordDate(r.start, todayStr);
      const e = resolveRecordDate(r.end, todayStr);
      return s && e ? `${toShortDate(s)}~${toShortDate(e)}` : toShortDate(s || e);
    };
    const withCount = (r, unit) => [detailOf(r), range(r), r.value !== null ? `${r.value}${unit}` : ''].filter(Boolean).join(' ');

    const dates = rs.flatMap(r => [resolveRecordDate(r.start, todayStr), resolveRecordDate(r.end, todayStr)]).filter(Boolean).sort();
    const admissions = ofType('입원');
    const matchesProcedure = r => PROCEDURE_KEYWORDS.some(k => r.detail.includes(k));
    const treatments = rs.filter(r => r.type === '수술' || r.type === '시술');
    const procedures = treatments.filter(matchesProcedure);
    const surgeries = treatments.filter(r => !matchesProcedure(r));
    const doubtfulSurgeries = surgeries.filter(r => r.type === '시술');
    // AI가 수술 기록을 끝내 빠뜨려도 이 병력의 원문 줄에 "~술"이 적혀 있으면 수술로 처리한다(비고에 원문 확인 표시).
    // 이 병력의 원문 줄: 기록이 나온 줄 + 같은 코드가 적힌 줄(날짜 줄과 진단명 줄이 나뉜 복사본 대비)
    const groupLineNos = new Set(g.lineNos);
    if (g.code.length >= 3) sourceLines.forEach((line, i) => { if (compactText(line).includes(g.code)) groupLineNos.add(i + 1); });
    const groupLines = [...groupLineNos].map(n => sourceLines[n - 1] || '');
    const missedSurgeryWords = treatments.length ? [] : [...new Set([...g.lineNos].flatMap(n => surgeryWordsIn(sourceLines[n - 1])))];
    // "수술후 지속적 추적관찰"처럼 수술명 없이 수술했다고만 적힌 병력도 수술로 둔다(날짜·수술명은 원문 확인)
    const surgeryMentioned = !treatments.length && !missedSurgeryWords.length
      && groupLines.some(l => SURGERY_MENTION_RE.test(l) && !SURGERY_DENIED_RE.test(l));
    // "2021.11.10~2025.06.14"처럼 진료 기간만 있고 횟수가 없으면 7회 이상 통원(계속 7일 이상 치료)이었는지 알 수 없다
    const spanDays = r => {
      const s = resolveRecordDate(r.start, todayStr);
      const e = resolveRecordDate(r.end, todayStr);
      return s && e ? daysBetween(s, e) : 0;
    };
    const rangeOnly = ofType('진단').filter(r => r.value === null && spanDays(r) >= 7);
    const visitCountUnknown = rangeOnly.length > 0 && !rs.some(r => ['통원', '진단'].includes(r.type) && r.value !== null)
      && !SCREENING_CODE_RE.test(g.code);
    // "21.09.24~25.05.01 (7)"처럼 횟수가 붙은 진단 기록은 통원 횟수로 본다(7회 이상 통원 Q4 누락 방지, 비고에 원문 확인 표시).
    const countedDiagnoses = ofType('진단').filter(r => r.value !== null);
    const visits = [...ofType('통원'), ...countedDiagnoses];
    const medications = ofType('투약');
    const regulars = ofType('정기');
    // AI가 처방일수를 빠뜨리면 원문 줄의 "30일이상", "28일치"를 읽어 채운다. 정기처방에 적힌 일수도 계속투약으로 본다.
    const prescribedDays = r => {
      if (r.value !== null) return r.value;
      const m = (sourceLines[r.lineNo - 1] || '').match(/(\d+)\s*일\s*(?:이상|치|분)/);
      return m ? Number(m[1]) : null;
    };
    const medicationDays = [...medications, ...regulars].map(prescribedDays).filter(v => v !== null);

    // 정기처방은 가장 최근 처방일이 3개월 이내일 때만 "상시복용"으로 본다. 날짜를 모르면 놓치지 않게 상시복용으로 두고 비고에 표시한다.
    const regularDates = regulars.map(r => resolveRecordDate(r.end, todayStr) || resolveRecordDate(r.start, todayStr));
    const regularUndated = regularDates.some(d => !d);
    const regularRecent = regularDates.some(d => d && withinMonths(d, todayStr, 3));

    const unknownDetails = [...new Set(rs.map(r => r.detail).filter(Boolean))].slice(0, 3).join('·');
    const notes = [
      admissions.length && `입원 ${admissions.map(r => withCount(r, '일')).join(', ')}`,
      visits.length && `통원 ${visits.map(r => withCount(r, '회')).join(', ')}`,
      medications.length && `투약 ${medications.map(r => withCount(r, '일')).join(', ')}`,
      procedures.length && `시술(수술 아님) ${procedures.map(r => withCount(r, '회')).join(', ')}`,
      doubtfulSurgeries.length && `수술로 처리(AI는 시술로 봄 — 원문 확인) ${doubtfulSurgeries.map(r => withCount(r, '회')).join(', ')}`,
      missedSurgeryWords.length && `원문에 수술명이 있어 수술로 처리(AI 누락 — 원문 확인) ${missedSurgeryWords.join(', ')}`,
      surgeryMentioned && '원문에 수술했다고 적혀 있어 수술로 처리(수술명·수술일 원문 확인)',
      visitCountUnknown && `진료 기간(${rangeOnly.map(range).join(', ')})만 있고 통원 횟수가 없어요 — 7회 이상 통원이면 Q4 해당(원문 확인)`,
      countedDiagnoses.length && `횟수를 통원으로 처리(원문 확인) ${countedDiagnoses.map(r => withCount(r, '회')).join(', ')}`,
      rs.some(r => r.admissionDoubt) && `원문에 입원 표기가 없어 입원에서 제외(원문 확인) ${rs.filter(r => r.admissionDoubt).map(range).join(', ')}`,
      rs.some(r => r.valueDoubt) && '원문에 없는 일수·횟수는 뺐어요(원문 확인)',
      regulars.length && `정기처방 ${regulars.map(r => withCount(r, '')).join(', ')}${regularUndated ? '(날짜 미상)' : ''}`,
      g.duplicates && `중복기록 ${g.duplicates}건 제외`,
      g.extraCodes.size && `같은 줄 추가 코드 ${[...g.extraCodes].join(', ')}`,
      g.code && g.estimated && '코드는 AI 추정',
    ].filter(Boolean);

    // 원문: 기록이 나온 줄 + 같은 코드가 적힌 줄(날짜 줄과 진단명 줄이 나뉜 복사본 대비)
    const sourceLineNos = new Set(g.lineNos);
    if (g.code.length >= 3) sourceLines.forEach((line, i) => { if (compactText(line).includes(g.code)) sourceLineNos.add(i + 1); });

    histories.push({
      id: nextHistoryId++,
      // 코드만 있고 진단명이 없는 기록(추정 코드만 붙은 정기처방 등)도 빈칸으로 보이지 않게 코드·처치명을 붙인다
      진단명: name || (g.code
        ? `진단명 미상(${[g.code, unknownDetails].filter(Boolean).join(' · ')})`
        : `진단명 미상${unknownDetails ? `(${unknownDetails})` : ''}`),
      진단코드: g.code,
      코드추정: Boolean(g.code && g.estimated),
      // 진단명·코드·처치명이 전혀 없는 기록(날짜만 있는 줄 등)은 무엇인지 모르므로 확인필요로 둔다
      원문확인필요: !name && !g.code && !unknownDetails,
      최초진단일: dates[0] || null,
      최근진료일: dates[dates.length - 1] || null,
      입원여부: admissions.length > 0,
      입원일수: sumValues(admissions),
      수술여부: surgeries.length > 0 || missedSurgeryWords.length > 0 || surgeryMentioned,
      // 코드 없이 처치명만 진단명 칸에 온 수술(치근활택술 등)은 그 이름을 수술명으로 쓴다.
      수술명: [...surgeries.map(r => [detailOf(r) || (g.code ? '' : cleanName(r.name)) || '수술명 미상', r.value > 1 ? `${r.value}회` : ''].filter(Boolean).join(' ')), ...missedSurgeryWords, ...(surgeryMentioned ? ['수술명 미상'] : [])].join(', ') || null,
      // 진료 기간만 있고 통원 횟수를 모름 → Q4(7회 이상 통원·계속 7일 이상 치료) 확인필요
      통원횟수미상: visitCountUnknown,
      계속치료일수: null,
      계속투약일수: medicationDays.length ? Math.max(...medicationDays) : null,
      통원횟수: sumValues(visits),
      약물명: [...new Set([...medications, ...regulars].map(detailOf).filter(Boolean))].join(', ') || null,
      재검사여부: ofType('재검').length > 0,
      상시복용여부: regularRecent || regularUndated,
      현재상태: '',
      비고: notes.join(' / '),
      원본: [...sourceLineNos].sort((a, b) => a - b).map(n => sourceLines[n - 1]).filter(s => s && s.trim()).map(s => s.trim()).join('\n'),
      // 이 병력이 합친 원문 줄 번호(AI 점검 메모가 "빠진 줄"을 가릴 때 쓴다)
      원문줄: [...sourceLineNos].sort((a, b) => a - b),
    });
  }
  return histories;
}

if (typeof module !== 'undefined') {
  module.exports.parseRecordLines = parseRecordLines;
  module.exports.collectRecords = collectRecords;
  module.exports.recordsToHistories = recordsToHistories;
  module.exports.resolveRecordDate = resolveRecordDate;
}

function daysBetween(dateStr, todayStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  const today = new Date(todayStr);
  return Math.floor((today - d) / (1000 * 60 * 60 * 24));
}

// 날짜로부터 만으로 몇 년이 지났는지(달/일까지 고려한 만 나이 방식) 계산.
// 정보 부족(날짜 없음)이면 null — 간편보험 3·5년 고지 등에도 재사용 가능.
function yearsElapsed(dateStr, todayStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  const today = new Date(todayStr);
  let years = today.getFullYear() - d.getFullYear();
  const monthDiff = today.getMonth() - d.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d.getDate())) years--;
  return years < 0 ? null : years;
}

// 입원/수술/통원 여부로 치료유형 라벨을 만든다. 정보가 전혀 없으면 null(태그 생략).
function getTreatmentTypeLabel(h) {
  const hasAdmission = !!h.입원여부;
  const hasSurgery = !!h.수술여부;
  const hasOutpatient = h.통원횟수 !== null && h.통원횟수 !== undefined && h.통원횟수 > 0;

  if (hasAdmission && hasSurgery) return '입원 및 수술';
  if (hasAdmission) return '입원';
  if (hasSurgery && hasOutpatient) return '통원 및 수술';
  if (hasSurgery) return '수술';
  if (hasOutpatient) return '통원';
  return null;
}

// 코드가 틀리거나 비어 있어도(AI가 코드를 바꾸는 경우) 진단명 키워드로 한 번 더 잡는다 — 10대질병 누락이 과잉 포함보다 위험하다.
function matchesDisease11(code, name) {
  if (code && Object.values(DISEASE_11).some(prefixes => prefixes.some(p => code.startsWith(p)))) return true;
  const compactName = (name || '').replace(/\s/g, '');
  return DISEASE_11_KEYWORDS.some(k => compactName.includes(k));
}

function withinMonths(dateStr, todayStr, months) {
  const days = daysBetween(dateStr, todayStr);
  if (days === null) return null; // 정보 불충분
  return days <= months * 30.44 && days >= 0;
}

// minMonths 초과 ~ maxMonths 이내 (예: 5년 초과~10년 이내인 "6-10년" 구간)
function withinRangeMonths(dateStr, todayStr, minMonths, maxMonths) {
  const days = daysBetween(dateStr, todayStr);
  if (days === null) return null; // 정보 불충분
  return days > minMonths * 30.44 && days <= maxMonths * 30.44;
}

// 연·월까지만 아는 날짜(날짜정밀도 month)는 그 달 1일과 말일로 각각 따져, 결과가 갈리면(기간 경계에 걸치면) null → 확인필요
function monthRange(isoDate) {
  const [y, m] = isoDate.split('-').map(Number);
  return [`${y}-${String(m).padStart(2, '0')}-01`, new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)];
}

function withinMonthsFor(h, todayStr, months) {
  if (h.날짜정밀도 !== 'month' || !h.최근진료일) return withinMonths(h.최근진료일, todayStr, months);
  const [first, last] = monthRange(h.최근진료일);
  const a = withinMonths(first, todayStr, months);
  const b = withinMonths(last, todayStr, months);
  return a === b ? a : null;
}

function withinRangeMonthsFor(h, todayStr, minMonths, maxMonths) {
  if (h.날짜정밀도 !== 'month' || !h.최근진료일) return withinRangeMonths(h.최근진료일, todayStr, minMonths, maxMonths);
  const [first, last] = monthRange(h.최근진료일);
  const a = withinRangeMonths(first, todayStr, minMonths, maxMonths);
  const b = withinRangeMonths(last, todayStr, minMonths, maxMonths);
  return a === b ? a : null;
}

function isExceptionDisease(name) {
  if (!name) return false;
  return DISCLOSURE_EXCEPTIONS.some(keyword => name.includes(keyword));
}

// 간편보험 경증상병 예외인수 키워드 매칭 — Q1/Q4 전용 힌트 태그(lightTag)에 사용
function isLightInsuranceException(name) {
  if (!name) return false;
  return LIGHT_INSURANCE_EXCEPTIONS.some(keyword => name.includes(keyword));
}

function classifyHistories(histories, todayStr) {
  const result = {};
  for (const q of Q_DEFS) {
    result[q.id] = { included: [], review: [] };
  }

  for (const h of histories) {
    // Q1: 최근 3개월 진찰/검사
    {
      const within = withinMonthsFor(h, todayStr, 3);
      if (within === null) result.Q1.review.push(h);
      else if (within) result.Q1.included.push(h);
    }

    // Q2: 상시복용 - 날짜 계산보다 체크 여부 신뢰 (README 6장)
    if (h.상시복용여부) {
      result.Q2.included.push(h);
    }

    // Q3: 최근 1년 재검사 - 체크 여부로만 판단(원문 자동추출은 1차 범위 제외)
    if (h.재검사여부) {
      const within = withinMonthsFor(h, todayStr, 12);
      if (within === null) result.Q3.review.push(h);
      else if (within) result.Q3.included.push(h);
    }

    // Q4: 5년 이내 입원/수술/계속 7일↑치료/계속 30일↑투약, 질병종류 무관
    {
      const within = withinMonthsFor(h, todayStr, 60);
      const hasQ4Trigger =
        h.입원여부 ||
        h.수술여부 ||
        (h.계속치료일수 !== null && h.계속치료일수 >= 7) ||
        (h.계속투약일수 !== null && h.계속투약일수 >= 30) ||
        (h.입원일수 !== null && h.입원일수 >= 7) ||
        (h.통원횟수 !== null && h.통원횟수 >= 7) || // 같은 질병 7회 이상 통원 (현장 알릴의무 관행 - "계속 치료" 대체 지표)
        !!h.치료내용미상; // 표 형식 등 치료내용을 읽지 못한 병력은 확인필요로 걸어 둔다
      if (hasQ4Trigger) {
        if (within === null) result.Q4.review.push(h);
        else if (within) result.Q4.included.push(h);
      } else if (h.상시복용여부) {
        // 지금 계속 복용 중인 약은 "계속하여 30일 이상 투약"일 가능성이 높지만 일수가 없어 확인필요로 둔다
        result.Q4.review.push(h);
      } else if (h.통원횟수미상 && within !== false) {
        // 진료 기간만 적혀 통원 횟수를 모르면 7회 이상 통원이었을 수 있어 확인필요로 둔다
        result.Q4.review.push(h);
      }
    }

    // Q5: 11대 질병이면 계속성 조건 없이 5년 이내 단발 진료도 포함
    // AI가 추정한 코드는 틀릴 수 있어(고지혈에 I10을 붙이는 등) 10대질병은 원문 코드 또는 진단명으로만 판정한다
    if (matchesDisease11(h.코드추정 ? '' : h.진단코드, h.진단명)) {
      const within = withinMonthsFor(h, todayStr, 60);
      if (within === null) result.Q5.review.push(h);
      else if (within) result.Q5.included.push(h);
    }

    // Q6: 고지건강체 전용 - 5년 초과~10년 이내(6-10년) 입원/수술. 표준알릴의무 Q1~Q5와 별개 제도.
    if (h.입원여부 || h.수술여부 || h.치료내용미상) {
      const within = withinRangeMonthsFor(h, todayStr, 60, 120);
      if (within === null) result.Q6.review.push(h);
      else if (within) result.Q6.included.push(h);
    }
  }

  // AI가 옮기지 못한 원문 줄로 만든 병력은 날짜로 문항에 걸리더라도 항상 확인필요로 둔다.
  for (const q of Q_DEFS) {
    const bucket = result[q.id];
    bucket.review.push(...bucket.included.filter(h => h.원문확인필요));
    bucket.included = bucket.included.filter(h => !h.원문확인필요);
  }

  return result;
}

// ───────────────────────── 간편(유병자) 알릴의무 ─────────────────────────
// 상품마다 알릴사항 질문(data.js SIMPLE_PRODUCTS)을 병력에 대 보고, 어느 질문에 어떤 병력이 걸리는지·가입할 수 있는지를 낸다.
// 판정 결과: hit(예 — 걸림) / review(날짜 미상 등 사람이 확인) / null(아니오).

// AI가 추정한 코드는 틀릴 수 있어(고지혈에 I10 등) 표준 Q5처럼 원문 코드 또는 진단명으로만 질병군을 찾는다.
function matchesSimpleDisease(h, keys) {
  const code = h.코드추정 ? '' : String(h.진단코드 || '').replace(/[.\s]/g, '').toUpperCase();
  const name = String(h.진단명 || '').replace(/\s/g, '');
  return keys.filter(k => {
    const d = SIMPLE_DISEASES[k];
    return (code && d.codes.some(p => code.startsWith(p))) || d.keywords.some(w => name.includes(w));
  });
}

// "5년전", "3개월전", "작년"처럼 날짜 대신 지난 기간만 적힌 병력 → 대략 몇 개월 전인지(못 읽으면 null)
function approxMonthsAgo(h) {
  const src = String(h.원본 || '');
  const y = /(\d+)\s*년\s*전/.exec(src);
  if (y) return Number(y[1]) * 12;
  const m = /(\d+)\s*개월\s*전/.exec(src);
  if (m) return Number(m[1]);
  if (/작년/.test(src)) return 12;
  return null;
}

// months 이내인지 — true / false / null(경계에 걸치거나 날짜를 몰라 확인필요).
// 대략적인 기간("5년전")은 1년 오차를 두고, 그 안에 걸치면 확인필요로 둔다.
function simpleWithin(h, todayStr, months) {
  if (h.최근진료일) return withinMonthsFor(h, todayStr, months);
  const approx = approxMonthsAgo(h);
  if (approx === null) return null;
  if (approx <= months - 12) return true;
  if (approx >= months + 12) return false;
  return null;
}

function shortDate(iso) {
  return iso ? iso.slice(2).replace(/-/g, '.') : '';
}

// 병력이 왜 걸렸는지 한 줄로 — "24.06.14 입원 3일", "26.01.19 수술 인공수정체삽입술", "계속 복용 중"
function simpleReason(h, kind) {
  const when = h.최근진료일 ? shortDate(h.최근진료일) : '';
  const parts = [];
  if (kind === 'admitSurgery' || kind === 'diseaseHeavy' || kind === 'disease' || kind === 'diseaseAny') {
    if (h.입원여부) parts.push(`입원${h.입원일수 ? ` ${h.입원일수}일` : ''}`);
    if (h.수술여부) parts.push(`수술${h.수술명 ? ` ${h.수술명}` : ''}`);
  }
  if (kind !== 'admitSurgery' && h.상시복용여부) parts.push('계속 복용 중');
  if (kind === 'diseaseHeavy' && h.계속투약일수 >= 30) parts.push(`투약 ${h.계속투약일수}일`);
  if (!parts.length) parts.push(kind === 'recent3m' ? '진료' : '진단·진료');
  return [when, parts.join(' · ')].filter(Boolean).join(' ');
}

function unknownDateReason(h, months) {
  const src = String(h.원본 || '');
  const approx = /(\d+\s*(?:년|개월)\s*전|작년)/.exec(src);
  const span = months >= 12 ? `${months / 12}년` : `${months}개월`;
  return approx ? `날짜 미상(원문: ${approx[1].replace(/\s/g, '')}) — ${span} 이내인지 확인` : `날짜 미상 — ${span} 이내인지 확인`;
}

function evaluateSimpleQuestion(q, h, todayStr) {
  const hit = reason => ({ status: 'hit', reason });
  const review = reason => ({ status: 'review', reason });
  const decide = (within, kind) => {
    if (within === true) return hit(simpleReason(h, kind));
    if (within === null) return review(h.최근진료일 ? `${shortDate(h.최근진료일)} — 기간 경계, 날짜 확인` : unknownDateReason(h, q.months));
    return null;
  };

  if (q.kind === 'recent3m') {
    // 간편 3개월 질문은 투약을 묻지 않는다 — 원래 앓던 병의 정기 처방만이면 해당 없음, 3개월 안에 처음 진단받았으면 해당
    const regularOnly = h.상시복용여부 && !h.입원여부 && !h.수술여부 && !h.재검사여부;
    if (regularOnly) {
      return h.최초진단일 && withinMonths(h.최초진단일, todayStr, 3) ? hit(`${shortDate(h.최초진단일)} 처음 진단`) : null;
    }
    return decide(simpleWithin(h, todayStr, q.months), q.kind);
  }

  if (q.kind === 'admitSurgery') {
    if (!h.입원여부 && !h.수술여부 && !h.치료내용미상) return null;
    const within = simpleWithin(h, todayStr, q.months);
    if (!h.입원여부 && !h.수술여부) return within === false ? null : review('치료 내용을 못 읽었어요 — 입원·수술 있었는지 확인');
    return decide(within, q.kind);
  }

  const matched = matchesSimpleDisease(h, q.diseases);
  if (!matched.length) return null;
  // 지금 계속 약을 먹고 있으면 그 병은 기간 안에 진료·투약한 것으로 본다
  const within = h.상시복용여부 ? true : simpleWithin(h, todayStr, q.months);

  if (q.kind === 'diseaseHeavy') {
    const heavy = h.입원여부 || h.수술여부 || h.상시복용여부 || h.계속치료일수 >= 7 || h.계속투약일수 >= 30;
    if (!heavy) return h.치료내용미상 && within !== false ? review('치료 내용을 못 읽었어요 — 입원·수술·7일 이상 치료·30일 이상 투약 있었는지 확인') : null;
  }
  return decide(within, q.kind);
}

// 경증상병 프리패스 플랜: 3개월·N년 입원수술 질문에 걸린 게 모두 경증상병 목록 병이고(입원 30일 이내), 5년 중대질환은 안 걸리면 가입할 수 있다.
// 목록은 In-Sight 15~16쪽(data.js SIMPLE_FREEPASS_DISEASES). U/W가이드에 그 병의 프리패스 O/X가 있으면 그것을 따른다.
const SIMPLE_FREEPASS_KINDS = ['recent3m', 'admitSurgery'];
const inFreepassList = h => {
  const name = compactText(h.진단명);
  // "간혈관종·수두증·후종인대골화증"처럼 경증 병명 낱말이 들어 있을 뿐인 다른 병은 뺀다
  if (typeof SIMPLE_FREEPASS_NOT !== 'undefined' && SIMPLE_FREEPASS_NOT.some(k => name.includes(compactText(k)))) return false;
  return SIMPLE_FREEPASS_DISEASES.some(k => name.includes(compactText(k)));
};
function isFreepassHit(q, h, histories = []) {
  if (!SIMPLE_FREEPASS_KINDS.includes(q.kind) || h.입원일수 > 30) return false;
  const entry = findUwEntry(h, histories);
  return entry && typeof entry.freepass === 'boolean' ? entry.freepass : inFreepassList(h);
}

// 표준 탭 Q1·Q4 병력에 붙이는 간편 힌트. 프리패스(다음날 바로 인수)와 조건을 맞춰야 하는 예외인수는 다르므로 나눠 적는다.
function lightTag(h, histories = []) {
  if (typeof SIMPLE_UW_GUIDE === 'undefined' || !SIMPLE_UW_GUIDE.length) return isLightInsuranceException(h.진단명) ? '간편 예외인수' : null;
  const entry = findUwEntry(h, histories);
  const freepass = entry && typeof entry.freepass === 'boolean' ? entry.freepass : inFreepassList(h);
  if (freepass && !(h.입원일수 > 30)) return '경증프리패스';
  return entry ? '간편 예외인수' : null;
}

// ───── 간편보험 U/W가이드(삼성화재 전산 "간편보험 U/W가이드", data.js SIMPLE_UW_GUIDE) ─────
// 3개월·N년 입원수술 질문에 걸려도, 가이드 조건(입원일수·수술 여부 등)을 맞추면 일부 담보를 빼고 받아준다(조건부 인수).
// 간편고지형에만 적용 — 311 상품·건강고지형은 해당 없음. 최종 승인은 심사자 확인.
// 같은 병(백내장·녹내장·하지정맥류 등)을 양쪽 다 수술했는지 — "양측·양안" 표기 또는 오른쪽·왼쪽 수술 병력이 둘 다 있으면
const bothSidesOperated = (h, histories, key = '백내장') => {
  const same = histories.filter(x => x.수술여부 && (x.진단명 || '').includes(key));
  const text = same.map(x => x.진단명 + (x.수술명 || '')).join(' ');
  return /양안|양측|양쪽|양하지/.test(text) || (/오른|우안|우측|우하지/.test(text) && /왼|좌안|좌측|좌하지/.test(text));
};
const surgeryText = h => compactText(`${h.수술명 || ''}${h.진단명 || ''}${h.비고 || ''}`);
const removedUterus = h => !!h.수술여부 && /자궁(?:적출|절제)|전자궁|자궁전절제/.test(surgeryText(h));
const removedBothOvaries = h => /(?:양측|양쪽)난소|난소(?:양측|양쪽)|양측부속기|양측난관난소/.test(surgeryText(h));
// 같은 병이 수술 여부·양측 수술 여부로 나뉜 항목은 병력에 맞는 쪽을 고른다
function uwFits(e, h, histories) {
  if (e.when === 'surgery') return !!h.수술여부;
  if (e.when === 'nosurgery') return !h.수술여부;
  if (e.when === 'bilateral') return !!h.수술여부 && bothSidesOperated(h, histories, e.sideKey);
  if (e.when === 'unilateral') return !(h.수술여부 && bothSidesOperated(h, histories, e.sideKey));
  // 자궁(·양측난소)을 떼어냈는지 — 수술명·진단명으로 본다
  if (e.when === 'hysterectomy') return removedUterus(h);
  if (e.when === 'noHysterectomy') return !removedUterus(h);
  if (e.when === 'hysterectomyBSO') return removedUterus(h) && removedBothOvaries(h);
  if (e.when === 'noHysterectomyBSO') return !(removedUterus(h) && removedBothOvaries(h));
  return true;
}

// 병력이 가이드 항목(병명 낱말·KCD 코드)에 해당하는지
function matchesUwItem(e, h) {
  const name = compactText(h.진단명);
  const code = h.코드추정 ? '' : String(h.진단코드 || '').replace(/[.\s]/g, '').toUpperCase();
  // 키워드가 배열이면 모두 들어 있어야 한다(["골절","손목"] = 손목 골절)
  const has = k => (Array.isArray(k) ? k.every(w => name.includes(compactText(w))) : name.includes(compactText(k)));
  // not: 낱말이 겹칠 뿐인 다른 병("궤양성 대장염"은 장염이 아니다)
  if ((e.not || []).some(has)) return false;
  return e.keywords.some(has) || !!(code && (e.codes || []).some(p => code.startsWith(p)));
}

function findUwEntry(h, histories = []) {
  if (typeof SIMPLE_UW_GUIDE === 'undefined') return null;
  return SIMPLE_UW_GUIDE.find(e => matchesUwItem(e, h) && uwFits(e, h, histories)) || null;
}

// 건강보험(표준체)으로 넣을 때 참고할 인수 메모 — 병력에 해당하는 것만, 같은 메모는 한 번만
function matchHealthNotes(histories) {
  if (typeof HEALTH_UW_NOTES === 'undefined') return [];
  return HEALTH_UW_NOTES
    .map(note => ({ note, names: [...new Set(histories.filter(h => matchesUwItem(note, h)).map(h => h.진단명))] }))
    .filter(x => x.names.length);
}

// 키워드·코드로 못 찾은 병력에 AI가 골라 준 가이드 항목(h.uwHint = 항목 id).
// 수술/비수술처럼 조건으로만 나뉜 항목은 AI가 묶음으로 고르므로, 같은 묶음에서 병력에 맞는 쪽을 규칙으로 고른다.
const uwBaseName = n => String(n || '').replace(/\(.*$/, '').trim();
function findUwHintEntry(h, histories = []) {
  if (!h.uwHint || typeof SIMPLE_UW_GUIDE === 'undefined') return null;
  const hinted = SIMPLE_UW_GUIDE.find(e => e.id === h.uwHint);
  if (!hinted) return null;
  if (!hinted.when) return hinted;
  const group = SIMPLE_UW_GUIDE.filter(e => e.when && uwBaseName(e.name) === uwBaseName(hinted.name));
  return group.find(e => uwFits(e, h, histories)) || null;
}

// 걸린 병력 하나에 가이드를 대 본다 → { ok, column, label, conditions[], coverage, entry } | null(가이드에 없음)
function uwDecision(h, todayStr, histories = [], entryOverride = null) {
  const entry = entryOverride || findUwEntry(h, histories);
  if (!entry) {
    // 서버가 내려준 공통 기준이 있으면 가이드에 없는 병도 그 기준으로 본다. 치료가 끝나지 않은 병은 해당 없음
    const any = typeof SIMPLE_UW_COMMON !== 'undefined' && SIMPLE_UW_COMMON.anyDiagnosis;
    const closed = !h.입원여부 && !h.수술여부 && !h.재검사여부 && !h.상시복용여부 && !(h.계속투약일수 >= 30) && !h.치료내용미상;
    return any && closed ? { entry: null, name: h.진단명, ok: true, column: 'A', label: any.label, conditions: any.conditions, coverage: '' } : null;
  }
  const base = { entry, name: entry.name };
  if (!h.입원여부 && !h.수술여부) {
    // 3개월 안 확정진단만 있고(입원·수술·재검사·의심소견 없음) 완치면 전담보 인수
    return { ...base, ok: true, column: 'A', label: '전담보 인수', conditions: ['완치 확인'], coverage: '' };
  }
  // 치료종결(마지막 진료) 3개월 이내면 B열, 지났으면 C열. 날짜를 모르면 더 엄한 B열로 본다
  const recent = h.최근진료일 ? withinMonths(h.최근진료일, todayStr, 3) !== false : true;
  const rule = recent ? entry.recent : entry.later;
  const column = recent ? 'B' : 'C';
  if (!rule) return { ...base, ok: false, column, label: '치료종결 3개월 안에는 비대상', conditions: [], coverage: '' };
  const fail = why => ({ ...base, ok: false, column, label: why, conditions: [], coverage: rule.coverage || '' });
  if (rule.admitNone && h.입원여부) return fail('입원했으면 불가(통원 제거만)');
  // alt: 원인이 확인되면 더 긴 입원도 받아주는 병. 병력에 그 원인이 적혀 있을 때만 인정한다
  const over = h.입원여부 && rule.admitDays && h.입원일수 > rule.admitDays;
  const alt = over && rule.alt && h.입원일수 <= rule.alt.days && !(rule.alt.surgery === 'none' && h.수술여부) ? rule.alt : null;
  const altMatched = alt && alt.match.some(k => compactText(`${h.진단명 || ''}${h.비고 || ''}${h.원본 || ''}`).includes(compactText(k)));
  if (over && !altMatched) return fail(`입원 ${rule.admitDays}일 초과${alt ? ` — ${alt.label}` : ''}`);
  if (rule.surgery === 'none' && h.수술여부) return fail('수술하면 불가');
  if (rule.surgery === 'required' && !h.수술여부) return fail('수술(완전제거)해야 인수');
  const conditions = [
    rule.immediate,
    rule.admitNone && '입원 없이 통원',
    rule.admitDays && `입원 ${altMatched ? alt.days : rule.admitDays}일 이내${h.입원여부 && h.입원일수 == null ? '(입원일수 확인)' : ''}`,
    rule.surgeryText,
    ...(rule.extra || []),
    ...(altMatched ? alt.extra || [] : []),
  ].filter(Boolean);
  return { ...base, ok: true, column, label: rule.coverage ? '조건부 인수' : '전담보 인수', conditions, coverage: rule.coverage || '' };
}

function evaluateSimpleVariant(questions, histories, todayStr, { uwGuide = true } = {}) {
  const rows = questions.map(q => ({ q, hits: [], reviews: [] }));
  histories.forEach(h => {
    rows.forEach(row => {
      const v = evaluateSimpleQuestion(row.q, h, todayStr);
      if (!v) return;
      // AI가 옮기지 못한 원문 줄로 만든 병력은 걸려도 확인필요로 둔다
      if (v.status === 'hit' && !h.원문확인필요) {
        const freepass = isFreepassHit(row.q, h, histories);
        // 프리패스가 아니면 U/W가이드로 조건부 인수가 되는지 본다(3개월·N년 입원수술 질문만, 중대질환 질문은 해당 없음)
        const uwAsked = !freepass && uwGuide && SIMPLE_FREEPASS_KINDS.includes(row.q.kind);
        const uw = uwAsked ? uwDecision(h, todayStr, histories) : null;
        // 가이드에서 못 찾았으면 AI가 고른 항목으로 "참고" 판정만 붙인다 — 상품 판정(status)에는 쓰지 않는다
        const hintEntry = uwAsked && !uw ? findUwHintEntry(h, histories) : null;
        const aiUw = hintEntry ? uwDecision(h, todayStr, histories, hintEntry) : null;
        row.hits.push({ h, reason: v.reason, freepass, uw, aiUw });
      } else {
        row.reviews.push({ h, reason: v.status === 'hit' ? `${v.reason} — 원문 확인 필요` : v.reason });
      }
    });
  });
  const hits = rows.flatMap(r => r.hits);
  const reviews = rows.reduce((n, r) => n + r.reviews.length, 0);
  const blocked = hits.some(x => !x.freepass && !(x.uw && x.uw.ok));
  const conditional = hits.some(x => !x.freepass && x.uw && x.uw.ok);
  const status = blocked ? 'no' : conditional ? 'conditional' : hits.length ? 'freepass' : reviews ? 'check' : 'ok';
  return { rows, status, reviews };
}

const SIMPLE_STATUS_RANK = { ok: 0, check: 1, freepass: 2, conditional: 3, no: 4 };

function simpleVariantLabel(p, n) {
  return p.nRange ? `3.${n}.5` : p.code;
}

// 상품마다 N을 바꿔 가며 보고, 가입할 수 있는 것 중 고지 기준이 가장 까다로운(보통 보험료가 낮은) 유형을 고른다.
function evaluateSimpleProducts(histories, todayStr) {
  const products = SIMPLE_PRODUCTS.map(p => {
    const ns = p.nRange ? Array.from({ length: p.nRange[1] - p.nRange[0] + 1 }, (_, i) => p.nRange[0] + i) : [p.n];
    const variants = ns.map(n => ({
      n,
      label: simpleVariantLabel(p, n),
      strictness: n + p.strictExtra,
      ...evaluateSimpleVariant(p.build(n), histories, todayStr, { uwGuide: !p.noUwGuide }),
    }));
    const possible = variants.filter(v => v.status !== 'no');
    const best = possible.length ? possible.reduce((a, b) => (b.strictness > a.strictness ? b : a)) : null;
    return { product: p, variants, best };
  });
  const candidates = products
    .filter(x => x.best)
    .map(x => ({ product: x.product, variant: x.best }))
    .sort((a, b) => b.variant.strictness - a.variant.strictness
      || SIMPLE_STATUS_RANK[a.variant.status] - SIMPLE_STATUS_RANK[b.variant.status]);
  const top = candidates[0] || null;
  // 추천 상품에 확인할 병력이 있으면, 확인 결과가 나빠도 걸리지 않는(확인할 것 없는) 차선을 같이 보여준다
  const fallback = top && top.variant.reviews
    ? candidates.find(c => c !== top && !c.variant.reviews) || null
    : null;
  // 추천이 담보 제한(조건부 인수)이면, 제한 없이 들 수 있는 가장 나은 유형도 같이 보여준다
  const unrestricted = top && top.variant.status === 'conditional'
    ? candidates.find(c => c.variant.status !== 'conditional') || null
    : null;
  return { products, candidates, top, fallback, unrestricted };
}

if (typeof module !== 'undefined') {
  module.exports.classifyHistories = classifyHistories;
  module.exports.evaluateSimpleProducts = evaluateSimpleProducts;
  module.exports.evaluateSimpleQuestion = evaluateSimpleQuestion;
  module.exports.findUwEntry = findUwEntry;
  module.exports.matchHealthNotes = matchHealthNotes;
  module.exports.lightTag = lightTag;
  module.exports.uwDecision = uwDecision;
  module.exports.findUwHintEntry = findUwHintEntry;
  module.exports.isExceptionDisease = isExceptionDisease;
  module.exports.yearsElapsed = yearsElapsed;
  module.exports.getTreatmentTypeLabel = getTreatmentTypeLabel;
  module.exports.isLightInsuranceException = isLightInsuranceException;
}

if (typeof document !== 'undefined') {
  // 새로고침하면 항상 빈 상태로 시작한다 — 고지 내용을 화면/저장소에 남기지 않는다.
  let histories = [];

  const HISTORY_FIELDS = [
    { key: '진단명', label: '진단명', type: 'text' },
    { key: '진단코드', label: '진단코드', type: 'text' },
    { key: '최초진단일', label: '최초진단일', type: 'date' },
    { key: '최근진료일', label: '최근진료일', type: 'date' },
    { key: '입원일수', label: '입원일수', type: 'number' },
    { key: '수술명', label: '수술명', type: 'text' },
    { key: '계속치료일수', label: '계속치료일수', type: 'number' },
    { key: '계속투약일수', label: '계속투약일수', type: 'number' },
    { key: '통원횟수', label: '통원횟수', type: 'number' },
    { key: '약물명', label: '약물명(상시복용)', type: 'text' },
    { key: '비고', label: '비고', type: 'text' },
  ];

  const CHECKBOX_FIELDS = [
    { key: '입원여부', label: '입원' },
    { key: '수술여부', label: '수술' },
    { key: '재검사여부', label: '재검사' },
    { key: '상시복용여부', label: '상시복용' },
  ];

  // 병력 세부는 기본으로 닫혀 있고, 연 상태는 다시 그려도(세부 수정 → renderAll) 유지한다.
  const openDetailKeys = new Set();

  function buildHistoryEditor(h) {
    const fragment = document.createDocumentFragment();

    const fields = document.createElement('div');
    fields.className = 'history-fields';
    HISTORY_FIELDS.forEach(f => {
      const label = document.createElement('label');
      label.textContent = f.label;
      const input = document.createElement('input');
      input.type = f.type;
      input.value = h[f.key] === null || h[f.key] === undefined ? '' : h[f.key];
      input.addEventListener('change', () => {
        h[f.key] = f.type === 'number'
          ? (input.value === '' ? null : Number(input.value))
          : (input.value === '' ? (f.type === 'date' ? null : '') : input.value);
        // 사람이 직접 확인하고 고친 값은 그대로 믿는다: 코드는 원문 코드처럼, 날짜는 일 단위로, 확인필요 표시는 해제
        if (f.key === '진단코드') h.코드추정 = false;
        if (f.type === 'date') h.날짜정밀도 = undefined;
        h.원문확인필요 = false;
        h.치료내용미상 = false;
        renderAll();
      });
      label.appendChild(input);
      fields.appendChild(label);
    });
    fragment.appendChild(fields);

    const toggleRow = document.createElement('div');
    toggleRow.className = 'history-toggle-row';
    CHECKBOX_FIELDS.forEach(({ key, label: labelText }) => {
      const label = document.createElement('label');
      label.className = 'checkbox-label';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = !!h[key];
      label.classList.toggle('checked', cb.checked);
      cb.addEventListener('change', () => {
        h[key] = cb.checked;
        h.원문확인필요 = false;
        h.치료내용미상 = false;
        renderAll();
      });
      label.appendChild(document.createTextNode(labelText));
      label.appendChild(cb);
      toggleRow.appendChild(label);
    });
    fragment.appendChild(toggleRow);
    return fragment;
  }

  // 청약서 알릴의무처럼 이 병력이 Q1~Q6 중 어디에 체크되는지 보여준다(전산 입력 참고용).
  function buildDisclosureChecks(h, result) {
    const row = document.createElement('div');
    row.className = 'disclosure-checks';
    Q_DEFS.forEach(q => {
      const included = result[q.id].included.includes(h);
      const review = result[q.id].review.includes(h);
      const chip = document.createElement('span');
      chip.className = `dc-chip${included ? ' on' : review ? ' review' : ''}`;
      chip.title = `${q.title} — ${q.trigger}`;
      const box = document.createElement('span');
      box.className = 'dc-box';
      box.textContent = included ? '✓' : review ? '?' : '';
      chip.append(box, q.id);
      row.appendChild(chip);
    });
    return row;
  }

  function buildHistoryDetail(h, result, key, toggleBtn) {
    const detail = document.createElement('div');
    detail.className = 'h-detail';
    const addSection = (labelText, content) => {
      const label = document.createElement('div');
      label.className = 'h-detail-label';
      label.textContent = labelText;
      detail.append(label, content);
    };
    const textBlock = (className, text) => {
      const el = document.createElement('div');
      el.className = className;
      el.textContent = text;
      return el;
    };

    addSection('고지 체크표시', buildDisclosureChecks(h, result));
    if (h.비고) addSection('정리 근거', textBlock('h-note', h.비고));
    if (h.원본) addSection('원문', textBlock('h-source', h.원본));
    addSection('세부 수정', buildHistoryEditor(h));

    const actions = document.createElement('div');
    actions.className = 'h-detail-actions';
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn-link-danger';
    delBtn.textContent = '이 병력 삭제';
    delBtn.addEventListener('click', () => { histories = histories.filter(x => x !== h); renderAll(); });
    actions.appendChild(delBtn);
    detail.appendChild(actions);

    const setOpen = open => {
      detail.classList.toggle('open', open);
      toggleBtn.setAttribute('aria-expanded', String(open));
      if (open) openDetailKeys.add(key); else openDetailKeys.delete(key);
    };
    setOpen(openDetailKeys.has(key));
    toggleBtn.addEventListener('click', () => setOpen(!detail.classList.contains('open')));
    return detail;
  }

  function buildHistoryToggle(h) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'q-item-name h-toggle';
    btn.textContent = h.진단명 || '(이름없음)';
    return btn;
  }

  function appendHistoryTags(row, h) {
    // 입원/수술/통원 여부를 진단명 바로 옆에 태그로 표시
    const treatmentType = getTreatmentTypeLabel(h);
    if (treatmentType) {
      const typeBadge = document.createElement('span');
      typeBadge.className = 'cat-badge cat-type';
      typeBadge.textContent = treatmentType;
      row.appendChild(typeBadge);
    }

    // 계속 투약 중인 건은 "몇 년 지났는지"가 의미가 없으므로 N년경과 대신 계속투약중 태그로 표시
    const isOngoingMedication = h.상시복용여부 || (h.계속투약일수 !== null && h.계속투약일수 > 0);
    const elapsed = yearsElapsed(h.최근진료일, TODAY_ISO);
    if (isOngoingMedication || elapsed !== null) {
      const badge = document.createElement('span');
      badge.className = 'cat-badge cat-elapsed';
      badge.textContent = isOngoingMedication ? '계속투약중' : `${elapsed}년경과`;
      row.appendChild(badge);
    }

    // AI가 약 이름으로 고른 약 종류(참고용 — 분류에는 쓰지 않는다)
    if (h.약종류 && h.약종류 !== '그외') {
      const drug = document.createElement('span');
      drug.className = 'cat-badge cat-drug';
      drug.textContent = h.약종류;
      drug.title = `AI가 약 이름(${h.약물명 || ''})으로 고른 약 종류예요`;
      row.appendChild(drug);
    }
  }

  // 어느 문항에도 들지 않은 병력도 지우지 않고 사이드에 모아 점검하게 한다.
  function renderUnclassified(result) {
    const list = document.getElementById('unclassified-list');
    if (!list) return;
    const classified = new Set(Q_DEFS.flatMap(q => [...result[q.id].included, ...result[q.id].review]));
    const rest = histories.filter(h => !classified.has(h));
    const count = document.getElementById('unclassified-count');
    if (count) count.textContent = rest.length;
    list.innerHTML = '';

    if (rest.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'side-empty';
      empty.textContent = '모든 병력이 문항에 분류됐어요';
      list.appendChild(empty);
      return;
    }

    rest.forEach(h => {
      const item = document.createElement('div');
      item.className = 'side-item';
      const row = document.createElement('div');
      row.className = 'q-item-row';
      const toggleBtn = buildHistoryToggle(h);
      row.appendChild(toggleBtn);
      appendHistoryTags(row, h);
      item.append(row, buildHistoryDetail(h, result, `side::${h.id}`, toggleBtn));
      list.appendChild(item);
    });
  }

  function updateResultsMode() {
    const content = document.getElementById('al-content');
    if (!content) return;
    content.classList.toggle('landing-mode', histories.length === 0);
  }

  // 세부 수정으로 병력이 다른 문항(또는 분류 안 됨)으로 옮겨가도, 보고 있던 펼침 상태를 새 자리에서 이어간다.
  function carryOverOpenDetails(result) {
    for (const key of [...openDetailKeys]) {
      const [location, id] = key.split('::');
      const h = histories.find(x => String(x.id) === id);
      if (!h) {
        openDetailKeys.delete(key);
        continue;
      }
      const locations = Q_DEFS.filter(q => result[q.id].included.includes(h) || result[q.id].review.includes(h)).map(q => q.id);
      if (!locations.length) locations.push('side');
      if (!locations.includes(location)) {
        openDetailKeys.delete(key);
        openDetailKeys.add(`${locations[0]}::${id}`);
      }
    }
  }

  // ───── 표준 / 간편 알릴의무 전환 ─────
  let disclosureMode = 'standard';
  // 상품 카드에서 직접 고른 N(3.N.5) — 다시 그려도 유지한다. 고르지 않았으면 추천(best) 유형을 보여준다.
  const simpleChosenN = new Map();

  const SIMPLE_STATUS = {
    ok: { label: '가입 가능', cls: 'ok' },
    check: { label: '확인 필요', cls: 'check' },
    freepass: { label: '경증 프리패스', cls: 'pass' },
    conditional: { label: '조건부 인수', cls: 'cond' },
    no: { label: '가입 불가', cls: 'no' },
  };
  const MODE_COPY = {
    standard: { eyebrow: '표준알릴의무 분류결과', title: '문항별 분류결과', lead: '병력명을 누르면 고지 체크표시와 세부 내용이 열려요. 원문과 대조해 확인해주세요.' },
    simple: { eyebrow: '간편(유병자) 알릴의무 검토', title: '상품별로 어디서 걸리는지', lead: '삼성화재 유병자 상품(26.11 In-Sight 기준)의 알릴사항 질문에 병력을 대 봤어요. 설계 화면의 실제 질문과 꼭 대조해주세요.' },
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function statusBadge(status) {
    const s = SIMPLE_STATUS[status];
    return el('span', `sp-badge sp-${s.cls}`, s.label);
  }

  function productTitle(p, variant) {
    return p.nRange ? `${p.name} ${variant.label}` : p.name;
  }

  function setDisclosureMode(mode) {
    disclosureMode = mode;
    document.querySelectorAll('.mode-tab').forEach(btn => {
      const on = btn.dataset.mode === mode;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', String(on));
    });
    const copy = MODE_COPY[mode];
    const set = (id, text) => { const node = document.getElementById(id); if (node) node.textContent = text; };
    set('result-eyebrow', copy.eyebrow);
    set('result-title', copy.title);
    set('result-lead', copy.lead);
    const standard = document.getElementById('classify-result');
    const simple = document.getElementById('simple-result');
    if (standard) standard.hidden = mode !== 'standard';
    if (simple) simple.hidden = mode !== 'simple';
    const health = document.getElementById('health-notes');
    if (health) health.hidden = mode !== 'standard' || !Number(health.dataset.count);
  }

  // 걸린 병력 한 줄: 진단명 + 이유. 프리패스로 넘어가는 건 따로 표시한다.
  function simpleHitLine(item, kind) {
    const wrap = el('div', `sp-hit-wrap sp-hit-${kind}`);
    const line = el('div', 'sp-hit');
    line.append(el('span', 'sp-hit-name', item.h.진단명 || '(이름없음)'), el('span', 'sp-hit-reason', item.reason));
    if (kind === 'pass') line.appendChild(el('span', 'sp-badge sp-pass sp-badge-sm', '경증 프리패스'));
    if (item.uw) line.appendChild(el('span', `sp-badge sp-badge-sm ${item.uw.ok ? 'sp-cond' : 'sp-no'}`, `U/W ${item.uw.label}`));
    wrap.appendChild(line);
    // 가이드 키워드로는 못 찾고 AI가 비슷한 항목을 골라 준 경우 — 판정에는 쓰지 않고 참고로만 보여준다
    if (!item.uw && item.aiUw) {
      const hint = el('div', 'sp-uw sp-uw-ai');
      const conds = item.aiUw.ok && item.aiUw.conditions.length ? ` · ${item.aiUw.conditions.join(' · ')}` : '';
      hint.appendChild(el('div', 'sp-uw-cond', `AI 추천 가이드 · ${item.aiUw.name} → ${item.aiUw.label}${conds}`));
      hint.appendChild(el('div', 'sp-uw-cov', 'AI가 비슷한 항목으로 고른 참고 정보예요. 판정에는 넣지 않았으니 가이드에서 직접 확인해주세요.'));
      wrap.appendChild(hint);
    }
    // U/W가이드 조건·빠지는 담보
    if (item.uw && item.uw.ok && (item.uw.conditions.length || item.uw.coverage)) {
      const detail = el('div', 'sp-uw');
      if (item.uw.conditions.length) detail.appendChild(el('div', 'sp-uw-cond', `조건 · ${item.uw.conditions.join(' · ')}`));
      if (item.uw.coverage) detail.appendChild(el('div', 'sp-uw-cov', `담보 제한 · ${item.uw.coverage}`));
      wrap.appendChild(detail);
    }
    return wrap;
  }

  function buildSimpleQuestionRows(variant) {
    const list = el('div', 'sp-questions');
    variant.rows.forEach(({ q, hits, reviews }) => {
      const blocked = hits.some(x => !x.freepass && !(x.uw && x.uw.ok));
      const cond = hits.some(x => !x.freepass && x.uw && x.uw.ok);
      const state = blocked ? 'no' : cond ? 'cond' : hits.length ? 'pass' : reviews.length ? 'check' : 'ok';
      const row = el('div', `sp-q sp-q-${state}`);
      const head = el('div', 'sp-q-head');
      const mark = el('span', 'sp-q-mark', { ok: '아니오', pass: '예 · 프리패스', cond: '예 · 조건부 인수', check: '확인', no: '예 · 걸림' }[state]);
      const label = el('span', 'sp-q-label', q.label);
      head.append(mark, label, el('span', 'sp-q-text', q.text));
      row.appendChild(head);
      hits.forEach(x => row.appendChild(simpleHitLine(x, x.freepass ? 'pass' : x.uw && x.uw.ok ? 'cond' : 'no')));
      reviews.forEach(x => row.appendChild(simpleHitLine(x, 'check')));
      list.appendChild(row);
    });
    return list;
  }

  function buildSimpleSummary(simple) {
    const box = el('section', 'sp-summary');
    const { top, fallback, candidates } = simple;
    if (!top) {
      box.classList.add('sp-summary-none');
      box.append(
        el('div', 'sp-sum-label', '검토 결과'),
        el('div', 'sp-sum-name', '가입 가능한 간편 상품이 없어요'),
        el('p', 'sp-sum-desc', '모든 유형에서 걸리는 질문이 있어요. 아래 상품별로 어디서 걸리는지 확인하고, 인수 심사(부담보·할증) 가능 여부를 문의해보세요.'),
      );
      return box;
    }
    const v = top.variant;
    const name = el('div', 'sp-sum-name');
    name.append(document.createTextNode(`${top.product.name} `), el('b', '', top.product.nRange ? v.label : top.product.code));
    const tags = el('div', 'sp-sum-tags');
    tags.appendChild(statusBadge(v.status));
    if (v.reviews) tags.appendChild(el('span', 'sp-badge sp-check', `확인 ${v.reviews}건`));
    box.append(el('div', 'sp-sum-label', '추천 · 가입 가능한 유형 중 고지 기준이 가장 까다로운 상품'), name, tags);

    const notes = el('ul', 'sp-sum-notes');
    const passHits = v.rows.flatMap(r => r.hits.filter(x => x.freepass));
    if (passHits.length) {
      const names = [...new Set(passHits.map(x => x.h.진단명))].join(', ');
      notes.appendChild(el('li', '', `${names} — 경증상병 프리패스 대상이에요. 치료가 끝난 다음날부터 암·뇌·심·사망 담보까지 가입할 수 있어요(N년 내 입원 30일 이내 조건)`));
    }
    const uwHits = v.rows.flatMap(r => r.hits.filter(x => !x.freepass && x.uw && x.uw.ok));
    [...new Map(uwHits.map(x => [x.h, x])).values()].forEach(x => {
      notes.appendChild(el('li', '', `${x.h.진단명} — U/W가이드 ${x.uw.label}${x.uw.conditions.length ? ` (${x.uw.conditions.join(' · ')})` : ''}${x.uw.coverage ? ` · 담보 제한: ${x.uw.coverage}` : ''}`));
    });
    v.rows.forEach(r => r.reviews.forEach(x => notes.appendChild(el('li', 'sp-note-check', `확인: ${x.h.진단명} — ${x.reason}`))));
    if (simple.unrestricted) {
      notes.appendChild(el('li', 'sp-note-alt', `담보 제한 없이 가입하려면 → ${productTitle(simple.unrestricted.product, simple.unrestricted.variant)} (${SIMPLE_STATUS[simple.unrestricted.variant.status].label})`));
    }
    if (fallback) {
      notes.appendChild(el('li', 'sp-note-alt', `확인 결과 해당되면 → ${productTitle(fallback.product, fallback.variant)} (${SIMPLE_STATUS[fallback.variant.status].label})`));
    }
    if (notes.children.length) box.appendChild(notes);

    if (candidates.length > 1) {
      const rank = el('div', 'sp-rank');
      rank.appendChild(el('span', 'sp-rank-label', '가입 가능 후보'));
      candidates.forEach((c, i) => {
        const chip = el('span', `sp-rank-chip${i === 0 ? ' top' : ''}`, `${i + 1}. ${productTitle(c.product, c.variant)}`);
        rank.appendChild(chip);
      });
      box.appendChild(rank);
    }
    box.appendChild(el('p', 'sp-sum-foot', '순위는 고지 질문이 많고 기간이 길수록(보통 보험료가 낮을수록) 앞에 둔 추정이에요. 실제 보험료는 설계로 비교해주세요.'));
    return box;
  }

  function buildSimpleProductCard({ product: p, variants, best }) {
    const chosenN = simpleChosenN.get(p.id);
    const shown = variants.find(v => v.n === chosenN) || best || variants[variants.length - 1];
    const card = el('article', `sp-card sp-card-${SIMPLE_STATUS[shown.status].cls}`);
    const head = el('div', 'sp-card-head');
    const title = el('div', 'sp-card-title');
    title.appendChild(el('span', 'sp-card-name', p.name));
    if (p.isNew) title.appendChild(el('span', 'sp-new', 'NEW'));
    title.appendChild(el('span', 'sp-card-code', p.nRange ? `${p.code} · ${shown.label}` : p.code));
    head.append(title, statusBadge(shown.status));
    card.appendChild(head);

    // N을 고를 수 있는 상품은 3.0.5~3.6.5를 한 줄로 보여 주고, 눌러서 그 유형의 질문을 본다
    if (p.nRange) {
      const ladder = el('div', 'sp-ladder');
      variants.forEach(v => {
        const btn = el('button', `sp-step sp-${SIMPLE_STATUS[v.status].cls}${v === shown ? ' active' : ''}`, v.label);
        btn.type = 'button';
        btn.title = SIMPLE_STATUS[v.status].label;
        btn.addEventListener('click', () => { simpleChosenN.set(p.id, v.n); renderAll(); });
        ladder.appendChild(btn);
      });
      card.appendChild(ladder);
    }
    card.appendChild(buildSimpleQuestionRows(shown));
    return card;
  }

  // 간편 알릴의무는 삼성화재 U/W가이드 기준이라 삼성 회원에게만 열린다(규칙은 서버가 삼성 회원에게만 내려줌)
  const simpleState = () => (typeof DisclosureAccess !== 'undefined' ? DisclosureAccess.simpleState : 'allowed');
  function simpleLockCard(state) {
    const box = el('section', 'sp-summary sp-summary-none');
    const insurerName = { meritz: '메리츠화재', db: 'DB손해보험', heungkuk: '흥국화재', mirae: '미래에셋생명' }[DisclosureAccess.simpleInsurer] || '';
    if (state === 'loading') {
      box.append(el('div', 'sp-sum-label', '간편(유병자) 알릴의무'), el('p', 'sp-sum-desc', '삼성화재 간편보험 인수기준을 불러오고 있어요…'));
    } else if (state === 'error') {
      box.append(el('div', 'sp-sum-label', '간편(유병자) 알릴의무'), el('div', 'sp-sum-name', '인수기준을 불러오지 못했어요'),
        el('p', 'sp-sum-desc', '잠시 후 새로고침해주세요.'));
    } else {
      box.append(
        el('div', 'sp-sum-label', '간편(유병자) 알릴의무 · 삼성화재 기준'),
        el('div', 'sp-sum-name', '삼성 가입제안서를 분석하는 회원만 볼 수 있어요'),
        el('p', 'sp-sum-desc', `간편 상품 검토는 삼성화재 간편보험 인수가이드 기준이에요. 메인 화면에서 삼성화재 가입제안서를 한 번 분석하면 열려요.${insurerName ? ` (지금 회원 정보: 주로 ${insurerName} 분석)` : ''} 표준 알릴의무 분류는 그대로 이용할 수 있어요.`),
      );
    }
    return box;
  }

  function renderSimpleResult(simple) {
    const container = document.getElementById('simple-result');
    if (!container) return;
    container.innerHTML = '';
    if (simpleState() !== 'allowed') {
      container.appendChild(simpleLockCard(simpleState()));
      return;
    }
    container.appendChild(buildSimpleSummary(simple));
    // 가입 가능한 상품을 먼저, 그다음 고지 기준이 까다로운 순
    const order = x => (x.best ? 0 : 1);
    const cards = [...simple.products].sort((a, b) => order(a) - order(b)
      || ((b.best || b.variants[0]).strictness - (a.best || a.variants[0]).strictness));
    const grid = el('div', 'sp-cards');
    cards.forEach(x => grid.appendChild(buildSimpleProductCard(x)));
    container.appendChild(grid);
    const foot = el('ul', 'sp-foot');
    [...SIMPLE_NOTES, ...(SIMPLE_UW_COMMON.notes || [])].forEach(t => foot.appendChild(el('li', '', t)));
    container.appendChild(foot);
  }

  function buildSimpleCopyText(simple) {
    const lines = ['[간편(유병자) 알릴의무 상품 검토 - 초안, 설계 화면 알릴사항과 대조 필수]', ''];
    if (simple.top) {
      const v = simple.top.variant;
      lines.push(`추천: ${productTitle(simple.top.product, v)} (${SIMPLE_STATUS[v.status].label}${v.reviews ? `, 확인 ${v.reviews}건` : ''})`);
      if (simple.fallback) lines.push(`확인 결과 해당되면: ${productTitle(simple.fallback.product, simple.fallback.variant)}`);
    } else {
      lines.push('추천: 가입 가능한 간편 상품 없음');
    }
    lines.push('');
    simple.products.forEach(({ product: p, variants, best }) => {
      const v = best || variants[variants.length - 1];
      lines.push(`■ ${productTitle(p, v)} — ${SIMPLE_STATUS[v.status].label}`);
      v.rows.forEach(({ q, hits, reviews }) => {
        hits.forEach(x => lines.push(`  - [${q.label}] ${x.h.진단명} (${x.reason})${x.freepass ? ' → 경증 프리패스'
          : x.uw && x.uw.ok ? ` → U/W ${x.uw.label}${x.uw.coverage ? ` (담보 제한: ${x.uw.coverage})` : ''}` : ' → 걸림'}`));
        reviews.forEach(x => lines.push(`  - [${q.label}] ${x.h.진단명} (${x.reason}) → 확인`));
      });
    });
    return lines.join('\n').trim();
  }

  document.querySelectorAll('.mode-tab').forEach(btn => {
    btn.addEventListener('click', () => setDisclosureMode(btn.dataset.mode));
  });
  // 삼성 회원 확인·규칙 받기가 끝나면 간편 탭을 다시 그린다
  window.addEventListener('disclosure:simple-rules', () => renderAll());
  // AI 보조 결과(약 종류·가이드 추천)가 오면 태그·간편 결과를 다시 그린다
  window.addEventListener('disclosure:assist', () => renderAll());

  function renderAll() {
    updateResultsMode();
    const result = classifyHistories(histories, TODAY_ISO);
    carryOverOpenDetails(result);
    renderClassifyResult(result);
    renderHealthNotes();
    renderSimpleResult(simpleState() === 'allowed' ? evaluateSimpleProducts(histories, TODAY_ISO) : null);
    renderUnclassified(result);
    if (typeof DisclosureAssist !== 'undefined') DisclosureAssist.render(histories);
  }

  // 3개월/1년/5년 경계 판단은 날짜 하루 차이도 결과가 바뀌므로 UTC가 아닌 사용자 현지 날짜를 쓴다.
  const TODAY_ISO = (() => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  })();
  // `${qId}::${historyId}` 형태로 "명시적으로 체크 해제한" 항목만 저장한다.
  // 기본값은 체크됨(분류된 항목은 기본적으로 고지 대상으로 간주) — 사용자가
  // 직접 체크를 해제한 것만 이 Set에 들어가므로, 다른 필드를 수정해 화면이
  // 다시 그려져도 사용자가 해제한 상태가 의도치 않게 되돌아가지 않는다.
  const uncheckedKeys = new Set();

  // 표준 탭 아래: 병력마다 건강보험 인수 참고(삼성 회원에게만 서버가 내려준 메모). 해당 병력이 없으면 자리도 없다
  function renderHealthNotes() {
    const box = document.getElementById('health-notes');
    if (!box) return;
    const matched = simpleState() === 'allowed' ? matchHealthNotes(histories) : [];
    box.innerHTML = '';
    box.hidden = !matched.length || disclosureMode !== 'standard';
    box.dataset.count = matched.length;
    if (!matched.length) return;
    box.append(el('div', 'hn-title', '건강보험 인수 참고'),
      el('p', 'hn-lead', '고지할 병력을 건강보험으로 넣을 때의 심사 기준이에요. 최종 조건은 심사 결과를 따라요.'));
    matched.forEach(({ note, names }) => {
      const item = el('div', 'hn-item');
      const head = el('div', 'hn-head');
      const shown = names.filter(n => n !== note.name);
      head.append(el('b', '', note.name));
      if (shown.length) head.append(el('span', 'hn-names', shown.slice(0, 3).join(', ') + (shown.length > 3 ? ` 외 ${shown.length - 3}건` : '')));
      const ul = el('ul', 'hn-lines');
      note.lines.forEach(t => ul.appendChild(el('li', '', t)));
      item.append(head, ul);
      box.appendChild(item);
    });
  }

  function renderClassifyResult(result) {
    const container = document.getElementById('classify-result');
    if (!container) return;
    container.innerHTML = '';

    Q_DEFS.forEach(q => {
      const block = document.createElement('div');
      block.className = 'q-block';

      const title = document.createElement('div');
      title.className = 'q-title';
      title.textContent = q.title;
      block.appendChild(title);

      const oneliner = document.createElement('div');
      oneliner.className = 'q-oneliner';
      oneliner.textContent = q.trigger;
      block.appendChild(oneliner);

      const included = result[q.id].included;
      const review = result[q.id].review;

      if (included.length === 0 && review.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'q-empty';
        empty.textContent = '해당 항목 없음';
        block.appendChild(empty);
      }

      [...included.map(h => ({ h, cat: 's' })), ...review.map(h => ({ h, cat: 'r' }))].forEach(({ h, cat: baseCat }) => {
        // Q6는 예외질환 키워드 매칭 시 분류완료/확인필요와 무관하게 "예외질환" 배지를 우선 노출
        // (부가조건은 사람이 직접 확인해야 하므로 자동으로 빼지 않음)
        const cat = q.id === 'Q6' && isExceptionDisease(h.진단명) ? 'e' : baseCat;

        const wrap = document.createElement('div');
        wrap.className = 'q-item-wrap';

        const row = document.createElement('div');
        row.className = 'q-item-row';

        const checkLabel = document.createElement('label');
        checkLabel.className = 'q-item-check';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        const key = `${q.id}::${h.id}`;
        cb.checked = !uncheckedKeys.has(key);
        cb.addEventListener('change', () => {
          if (cb.checked) uncheckedKeys.delete(key); else uncheckedKeys.add(key);
        });
        checkLabel.appendChild(cb);
        const badge = document.createElement('span');
        badge.className = `cat-badge cat-${cat}`;
        badge.textContent = cat === 'e' ? '예외질환(확인필요)' : (cat === 'r' ? '확인필요' : '분류완료');
        checkLabel.appendChild(badge);

        // Q1·Q4 병력이 간편보험에서 프리패스·예외인수 대상이면 힌트 태그 추가
        const light = q.id === 'Q1' || q.id === 'Q4' ? lightTag(h, histories) : null;
        if (light) {
          const lightBadge = document.createElement('span');
          lightBadge.className = 'cat-badge cat-light';
          lightBadge.textContent = light;
          checkLabel.appendChild(lightBadge);
        }

        row.appendChild(checkLabel);

        const toggleBtn = buildHistoryToggle(h);
        row.appendChild(toggleBtn);
        appendHistoryTags(row, h);

        wrap.append(row, buildHistoryDetail(h, result, key, toggleBtn));
        block.appendChild(wrap);
      });

      container.appendChild(block);
    });
  }

  // 체크된 항목만 모아 Q1~Q6 문항별로 읽기 좋은 텍스트 보고서를 만든다.
  function buildCopyText(result) {
    const lines = ['[표준알릴의무 자동분류 결과 - 초안, 최종 기재 전 직접 확인 필수]', ''];
    Q_DEFS.forEach(q => {
      lines.push(q.title);
      const checkedItems = [...result[q.id].included, ...result[q.id].review]
        .filter(h => !uncheckedKeys.has(`${q.id}::${h.id}`));

      if (checkedItems.length === 0) {
        lines.push('- 해당사항 없음');
      } else {
        checkedItems.forEach(h => {
          const detailParts = [];
          if (h.입원일수 !== null) detailParts.push(`입원 ${h.입원일수}일`);
          if (h.수술명) detailParts.push(`수술: ${h.수술명}`);
          if (h.통원횟수 !== null) detailParts.push(`통원 ${h.통원횟수}회`);
          if (h.계속투약일수 !== null) detailParts.push(`투약 ${h.계속투약일수}일`);
          if (h.약물명) detailParts.push(`약물: ${h.약물명}`);
          if (q.id === 'Q6' && isExceptionDisease(h.진단명)) detailParts.push('예외질환(확인필요)');
          const detail = detailParts.length > 0 ? ` (${detailParts.join(', ')})` : '';
          lines.push(`- ${h.진단명 || '(이름없음)'}${detail}`);
        });
      }
      lines.push('');
    });
    return lines.join('\n').trim();
  }

  // navigator.clipboard가 막혀있거나(포커스/권한 등) 실패하는 환경을 위한 폴백.
  function copyTextFallback(text) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(textarea);
    return ok;
  }

  const copyBtn = document.getElementById('copy-btn');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      const text = disclosureMode === 'simple' && simpleState() === 'allowed'
        ? buildSimpleCopyText(evaluateSimpleProducts(histories, TODAY_ISO))
        : buildCopyText(classifyHistories(histories, TODAY_ISO));

      const handleFailure = () => {
        if (copyTextFallback(text)) {
          showToast('결과가 복사되었습니다');
        } else {
          showToast('복사에 실패했습니다. 직접 선택해 복사해주세요');
        }
      };

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text)
          .then(() => showToast('결과가 복사되었습니다'))
          .catch(handleFailure);
      } else {
        handleFailure();
      }
    });
  }

  const addRowBtn = document.getElementById('add-row-btn');
  if (addRowBtn) {
    addRowBtn.addEventListener('click', () => {
      const row = emptyHistoryRow();
      histories.push(row);
      // 날짜 없는 새 병력은 Q1 확인필요에 들어가므로, 바로 입력할 수 있게 그 자리를 펼쳐 둔다.
      openDetailKeys.add(`Q1::${row.id}`);
      renderAll();
    });
  }

  const parseBtn = document.getElementById('parse-btn');
  const historyInput = document.getElementById('history-input');
  if (!parseBtn || !historyInput) {
    console.error('필수 DOM 요소를 찾을 수 없습니다: parse-btn 또는 history-input');
  } else {
    // 채팅 입력창처럼 내용에 맞춰 높이가 자동으로 늘어나게 한다.
    function autoResize() {
      historyInput.style.height = 'auto';
      historyInput.style.height = `${Math.min(historyInput.scrollHeight, 320)}px`;
      parseBtn.disabled = !historyInput.value.trim();
    }
    autoResize();
    historyInput.addEventListener('input', autoResize);

    // Enter로 전송, Shift+Enter는 줄바꿈 (채팅 입력창과 동일한 동작)
    historyInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        parseBtn.click();
      }
    });

    function setLoading(isLoading) {
      parseBtn.classList.toggle('is-loading', isLoading);
      parseBtn.disabled = isLoading;
      historyInput.disabled = isLoading;
    }

    parseBtn.addEventListener('click', async () => {
      const text = historyInput.value;
      if (!text.trim()) return;

      setLoading(true);

      const finishWithHistories = (newHistories) => {
        histories = newHistories;
        if (typeof DisclosureAssist !== 'undefined') DisclosureAssist.reset();
        uncheckedKeys.clear();
        renderAll();
        historyInput.value = '';
        autoResize();
        setLoading(false);
        const resultsArea = document.getElementById('results-area');
        if (resultsArea) {
          setTimeout(() => resultsArea.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
        }
      };

      // 잘못 분류된 사례를 되짚으려고 원문·정리결과를 남긴다(익명 기록, log.js가 실패해도 화면은 그대로 진행).
      const startedAt = Date.now();
      // 정리 1번 = 이용 1회 = 기록 1줄. AI 호출 기록(토큰·비용)과 정리 기록을 이 ID로 묶는다.
      const runId = typeof DisclosureAccess !== 'undefined' ? DisclosureAccess.newRunId() : null;
      const logRun = payload => {
        if (typeof logDisclosureRun === 'function') {
          logDisclosureRun({ runId, rawText: text, todayStr: TODAY_ISO, latencyMs: Date.now() - startedAt, ...payload });
        }
      };

      const parsed = parseHistoryText(text);

      if (parsed.length > 0) {
        // 짧은 지연을 두어 "정리 중" 상태가 느껴지게 한 뒤 결과로 전환한다.
        // 새로 변환한 결과로 교체한다 — 이전에 표로 변환했던 병력은 비운다.
        // (병력을 계속 추가하고 싶으면 "+ 병력 추가" 버튼을 쓴다.)
        logRun({ source: 'manual', histories: parsed });
        setTimeout(() => finishWithHistories(parsed), 350);
        return;
      }

      // 우리 포맷(🔴...)으로 바로 안 읽히면 AI에게 기록 줄 옮겨 적기를 맡긴다.
      // AI 호출은 서버 함수(disclosure-extract)가 한다 — 로그인 회원 확인과 이용 횟수(승인 회원 외 평생 3회) 차감도 서버에서.
      if (typeof DisclosureAccess !== 'undefined' && typeof extractRecords === 'function') {
        const accessToken = await DisclosureAccess.token();
        if (!accessToken) {
          setLoading(false);
          DisclosureAccess.showLogin();
          showToast('로그인한 회원만 이용할 수 있어요');
          return;
        }
        // 정리 1번 = 이용 1회. 나눠 보낸 요청·빠뜨린 줄 재요청은 같은 runId라 1회로 센다.
        const requester = functionRequester({
          rawText: text, today: TODAY_ISO, runId, accessToken, anonKey: DisclosureAccess.anonKey,
        });
        try {
          // AI는 원문 기록만 옮겨 적고, 병력 묶기·합산·분류는 규칙(recordsToHistories/classifyHistories)이 한다.
          let requests = 0;
          const extract = onlyLines => extractRecords(text, requester, { onlyLines })
            .then(out => { requests += out.chunks.length; return out; });
          const { histories: aiHistories, records, retriedLines, missingLines } = await buildHistoriesWithAI(extract, TODAY_ISO);
          const meta = requester.meta || {};
          DisclosureAccess.applyResult(meta);
          logRun({ source: 'ai', histories: aiHistories, records, requests, retriedLines, missingLines, model: meta.model });
          if (aiHistories.length > 0) {
            finishWithHistories(aiHistories);
            // 정리가 끝난 뒤 AI 보조(확인 질문·점검 메모·가이드/약 종류 연결)를 기다리지 않고 따로 부른다
            if (typeof DisclosureAssist !== 'undefined') {
              DisclosureAssist.run({ runId, rawText: text, histories: aiHistories, todayStr: TODAY_ISO, accessToken });
            }
            showToast('병력을 정리했어요. 병력명을 눌러 원문과 꼭 대조해주세요');
          } else {
            setLoading(false);
            showToast('원문에서 병력 기록을 찾지 못했어요. 내용을 확인해 다시 시도해주세요');
          }
        } catch (e) {
          setLoading(false);
          if (e && e.code === 'LIMIT') {
            DisclosureAccess.showLimit();
            showToast('승인된 회원만 이용가능합니다 · 승인 문의는 contact@surinsur.com 으로 메일 주세요 !');
            return;
          }
          if (e && e.code === 'LOGIN') {
            DisclosureAccess.showLogin();
            showToast('로그인이 만료됐어요. 다시 로그인해주세요');
            return;
          }
          console.error('AI 추출 실패:', e);
          logRun({ source: 'ai', histories: [], error: String(e && e.message ? e.message : e) });
          showToast(e && e.code === 'BAD' ? e.message : 'AI 호출에 실패했어요. 입력은 그대로 두었으니 다시 시도해주세요');
        }
        return;
      }

      showToast('인식된 병력이 없습니다. 빈 행을 추가했습니다');
      finishWithHistories([...histories, emptyHistoryRow()]);
    });
  }

  function emptyHistoryRow() {
    return {
      id: nextHistoryId++,
      진단명: '', 진단코드: '', 최초진단일: null, 최근진료일: null,
      입원여부: false, 입원일수: null, 수술여부: false, 수술명: null,
      계속치료일수: null, 계속투약일수: null, 통원횟수: null, 약물명: null, 재검사여부: false, 상시복용여부: false,
      현재상태: '', 비고: '', 원본: '',
    };
  }

  function showToast(message) {
    let toast = document.getElementById('al-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'al-toast';
      toast.className = 'toast';
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2500);
  }

  renderAll();

  const resetAllBtn = document.getElementById('reset-all-btn');
  if (resetAllBtn) {
    resetAllBtn.addEventListener('click', () => {
      if (!confirm('입력한 모든 병력과 분류결과를 초기화합니다. 계속할까요?')) return;
      histories = [];
      uncheckedKeys.clear();
      renderAll();
      if (historyInput) {
        historyInput.value = '';
        historyInput.style.height = 'auto';
      }
      showToast('전체 초기화되었습니다');
    });
  }
}
