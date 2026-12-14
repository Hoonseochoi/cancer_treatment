// ── 수술비 분석기 ──
// 기존 암보장 분석 결과는 그대로 두고, 삼성화재 제안서에서 수술비 담보가 감지되면
// 토글로 전환해서 볼 수 있는 사이드 뷰. 암 9카드 렌더링에는 일절 관여하지 않는다.

// 메리츠 수술비 확인 사항 — 가입제안서 담보 설명과 인수지침(2610)에 적힌 것만 옮긴다.
const MERITZ_SURGERY_DISC = `
        <ol class="sg-disc-rest">
          <li>같은 수술도 <strong>개복·복강경·내시경, 림프절절제 동반 여부</strong>에 따라 수술 종류(종)와 금액이 달라집니다.</li>
          <li><strong>질병수술비</strong>는 같은 질병으로 두 종류 이상의 수술을 받거나 같은 종류의 수술을 2회 이상 받아도 <strong>하나의 질병수술비만</strong> 지급합니다.</li>
          <li><strong>질병수술비(특정5대질병 제외)</strong>는 ① 대장의 용종 또는 양성신생물의 내시경적 절제술 ② 백내장 ③ 후각특정질환 ④ 특정피부질환 ⑤ 혈관종 및 림프관종 수술에는 <strong>지급하지 않습니다</strong>.</li>
          <li><strong>수술비Ⅱ(1-5종)</strong>는 1-5종 수술분류표Ⅱ(약관 참조)의 종에 따라 <strong>수술 1회당</strong> 가입금액을 지급합니다.</li>
          <li><strong>1-5종수술비(plus)</strong>는 한 해에 1-5종 수술을 <strong>2회 이상</strong> 받은 경우 더 큰 종으로 <strong>연 1회</strong> 더 지급합니다. 수술 한 번의 금액에는 넣지 않고 <strong>+금액</strong>으로 따로 표시했습니다.</li>
          <li>흡인·천자·신경 BLOCK, 미용성형·피임 목적, 검사·진단을 위한 수술(생검·복강경검사 등)은 수술로 보지 않는 것이 일반적입니다. 질병수술비의 면책 질병(정신질환·임신출산·선천기형·치핵 등)은 <strong>약관 기준</strong>으로 확인해 주세요.</li>
          <li><strong>131대(130대)질병수술비</strong>는 수술 이름만으로 그룹이 분명한 백내장·치핵·편도염·심장질환만 반영했습니다. 그 밖의 그룹(특정31대·다빈도62대 등) 해당 여부는 약관 분류표로 확인해 주세요.</li>
          <li>수술 종(1~5종) 구분은 표준 1-5종 수술분류표 기준으로 표시했습니다. 메리츠 약관 분류표Ⅱ와 다를 수 있으니 청구 전 약관을 확인해 주세요.</li>
        </ol>`;

// 제안서에서 추출한 수술비 담보(kind:'surgery')를 계열별로 정리한다.
function buildSurgeryPolicy(results) {
    const surg = (results || []).filter(r => r && r.kind === 'surgery');
    if (!surg.length) return null;

    const norm = s => (s || '').replace(/\s+/g, '');
    // 메리츠는 담보명이 달라 어댑터가 붙인 표준 이름(canon)으로 찾는다(js/meritz_adapter.js)
    const key = r => norm(r.canon || r.name);
    const find = re => surg.find(r => re.test(key(r)));
    const val = r => (r ? parseKoAmount(r.amount) : 0);

    // 질병 입원·통원 수술비는 Ⅱ·Ⅳ처럼 특약이 여럿일 수 있고 특약마다 따로 나온다(diseaseSurgeryFamilies).
    // 예전엔 먼저 보이는 하나만 잡아서 Ⅳ(백내장·대장양성종양 제외) 금액이 대장용종에 붙었다(실측).
    const fams = typeof diseaseSurgeryFamilies === 'function' ? diseaseSurgeryFamilies(surg) : [];
    const p = {
        입원: fams.reduce((t, f) => t + f.입원, 0),
        통원: fams.reduce((t, f) => t + f.통원, 0),
        baseFam: fams,
        종5: {}, 종8: {}, 군: {}, 양성: {}, 전용: {},
        _raw: surg
    };
    for (let g = 1; g <= 5; g++) {
        p.종5[g] = val(find(new RegExp(`질병1[~-]5종수술비\\(${g}종\\)`)));
    }
    // 1~8종은 상품마다 이름이 다르다 — "질병 1~8종 수술비(7종)" / "질병 7종 수술비(시술포함)"(천만안심).
    // 뒤쪽 이름을 몰라 1~8종이 전부 0원으로 나왔다(실측).
    for (let g = 1; g <= 8; g++) {
        p.종8[g] = val(find(new RegExp(`질병(?:1[~-]8종수술비\\(${g}종\\)|${g}종수술비)`)));
    }
    // 111대/115대/119대 질병수술비 — 그룹명을 담보명에서 그대로 뽑는다
    surg.forEach(r => {
        const m = key(r).match(/\d+대질병수술비\(([^)]+)\)/);
        if (m) p.군[m[1]] = parseKoAmount(r.amount);
        const b = key(r).match(/양성신생물수술비\(([^)]+?)(?:\(|\))/);
        if (b) p.양성[b[1].replace(/양성신생물$/, '')] = parseKoAmount(r.amount);
    });
    ['충수염', '인공관절치환', '조혈모세포이식', '각막이식', '5대장기이식'].forEach(k => {
        const r = find(new RegExp(k + '수술비'));
        if (r) p.전용[k] = parseKoAmount(r.amount);
    });
    // 위·십이지장, 대장 양성종양 및 용종 진단비 — 진단비지만 용종을 떼면 함께 나온다.
    // 수술비 담보가 아니라 지금까지 어느 화면에도 안 잡혔다.
    p.용종 = val(find(/양성종양및용종진단비/));
    // 질병 비급여 수술비(병원급별) — 비급여 수술을 받으면 병원 등급별 세부보장이 각각 나온다(약관 2-111 제2조).
    //   같은 질병으로 여러 번 받아도 하나만, 365일이 지나면 다시 지급.
    p.비급여 = { 일반: val(find(/질병비급여수술비/)), 종합: val(find(/질병종합병원비급여수술비/)),
                 상급: val(find(/질병상급종합병원비급여수술비/)) };
    // 4대특정질병 치료·수술비 — (3대특정질병) 체외충격파쇄석술·제왕절개·요실금 급여 각 연간 1회,
    //   (선천이상) 선천성이상 수술 연간 1회(약관 2-126 제1조). 질병수술비 면책(O코드 등)과 무관하다.
    p.특정4 = { 삼대: val(find(/4대특정질병치료·?수술비\(3대특정질병\)/)), 선천: val(find(/4대특정질병치료·?수술비\(선천이상\)/)) };
    // 심질환 스텐트삽입술 및 풍선혈관성형수술비(급여) — 뇌·심장 담보로 분류돼 kind가 surgery가 아니다.
    const allFind = re => (results || []).find(r => r && re.test(norm(r.name)));
    p.심스텐트 = val(allFind(/심질환스텐트삽입술/));
    p.뇌스텐트 = val(allFind(/뇌질환스텐트삽입술/));

    // ── 메리츠 ──
    //   질병수술비는 입원·통원 구분 없이 수술 1회당 — 위 '입원' 자리에 들어간다.
    //   질병수술비(특정5대질병 제외)는 그 위에 한 번 더 나온다. 특정5대질병은 빠진다.
    //   1-5종수술비(plus)는 한 해 두 번째 수술부터 더 큰 종으로 연 1회 더 준다.
    p.mz = (typeof window !== 'undefined' && window.__insurerKey === 'meritz');
    p.추가 = val(find(/^질병추가수술비\(특정5대질병제외\)/));
    p.plus5 = {};
    for (let g = 1; g <= 5; g++) p.plus5[g] = val(find(new RegExp(`^질병1~5종plus\\(${g}종\\)`)));
    // 메리츠 131대(130대)질병수술비 — 그룹 이름이 삼성 111대와 달라 삼성 분류로는 못 맞춘다.
    // 수술 이름만으로 그룹이 분명한 것만 따로 잇는다(MZ_SURG_GROUP). 심장·뇌혈관 그룹은 뇌심 담보로 분류돼 있다.
    p.mzGroup = {}; p.mzGroupName = '';
    if (p.mz) {
        p.군 = {};
        (results || []).forEach(r => {
            const m = norm(r && r.name).match(/^(1[23]\d대질병수술비)[\[(]([^\])]+)[\])]/);
            if (m) { p.mzGroupName = m[1]; p.mzGroup[m[2]] = parseKoAmount(r.amount); }
        });
    }
    return p;
}

// 수술 이름만으로 메리츠 131대질병수술비 그룹이 분명한 것
const MZ_SURG_GROUP = {
    '백내장(수정체)': '백내장', '치핵(치질)': '치핵', '편도절제술': '편도염',
    '관상동맥 우회술': '심장질환', '관상동맥 스텐트': '심장질환'
};

// 질병수술비(특정5대질병 제외)가 나오지 않는 수술 — ① 대장 용종·양성신생물 내시경 절제
// ② 백내장 ③ 후각특정질환 ④ 특정피부질환 ⑤ 혈관종 및 림프관종 (가입제안서 담보 설명)
function isMeritzFiveExcluded(s, v) {
    const t = (s.name || '') + ' ' + ((v && v.label) || '');
    if (/백내장|혈관종|림프관종/.test(t)) return true;
    // 대장·위 용종 절제는 술기마다 갈린다 — 위내시경은 대상, 결장경(대장)은 제외
    if (s.benign === '대장' && !/위내시경|위\s*용종|위·십이지장/.test((v && v.label) || '')) return true;
    return false;
}

// 질병 입원·통원 수술비Ⅳ(백내장, 대장양성종양 제외)가 나오지 않는 수술 — 약관 제6조②
//   9호 수정체의 장애(H25~H28) / 10호 결장·직장·항문 및 항문관의 양성 신생물 및 용종(D12, K63.5)
// 대장·위 용종 절제는 위내시경으로 뗀 위 용종이면 대상이다(대장이 아님).
function surgeryIVExcluded(s, v) {
    // 면책은 질병(KCD) 기준이다 — 수술 이름만 본다. 술기명까지 보면 망막·유리체 수술의
    // "(수정체 동반)"이 걸려 망막박리(H33)까지 빠졌다(실측: 130만 → 90만).
    if (/백내장|수정체/.test(s.name || '')) return '9호 수정체의 장애(H25~H28)';
    if (s.benign === '대장' && !/위내시경|위\s*용종|위·십이지장/.test((v && v.label) || '')) {
        return '10호 결장·직장·항문 양성 신생물 및 용종(D12, K63.5)';
    }
    return '';
}

// 111대 그룹 담보명은 상품마다 표기가 달라(5대주요기관관혈 / 5대주요기관 등) 유연하게 찾는다.
function matchGroupKey(policy, group, gwan) {
    const keys = Object.keys(policy.군);
    if (!keys.length || !group) return null;
    const base = group.replace(/\s+/g, '');
    const wan = gwan ? '관혈' : '비관혈';
    return keys.find(k => k.includes(base) && k.includes(wan))
        || keys.find(k => k.includes(base) && !/관혈/.test(k))
        || keys.find(k => k.includes(base))
        || null;
}

// 한 술기(variant)에 대해 검토 가능한 담보를 분해한다.
// 질병 수술비 특별약관 제6조②의 KCD 면책은 질병 입원/통원 수술비에만 적용된다.
// 111대질병 수술비는 자기 제6조(대장 용종 내시경 절제·단순코골음·미용)만 있어 치핵 등은 그대로 나온다.
// 1~5종·1~8종은 각각 별도 특약이라 이 면책을 받지 않으므로 그대로 지급된다.
function calcSurgeryVariant(policy, s, v) {
    const rows = [];
    const ex = s.excl || null;
    const blocked = t => !!(ex && ex.tiers && ex.tiers.indexOf(t) >= 0);
    // msg가 있으면 KCD 면책이 아니라 '수술의 정의'에서 빠진 시술이다(체외충격파쇄석술 등).
    const exWhy = ex ? (ex.msg || `제6조②${ex.ho} ${ex.why}(${ex.kcd}) — 면책`) : '';
    // 위내시경으로 뗀 위 용종은 대장이 아니라 위·십이지장 양성신생물이다.
    const gastric = s.benign === '대장' && /위내시경|위\s*용종|위·십이지장/.test((v && v.label) || '');
    const benign = gastric ? '위·십이지장' : s.benign;

    const base = Math.max(policy.입원, policy.통원);
    if (policy.mz) {
        // 메리츠 질병수술비 — 같은 질병으로 여러 번 수술해도 하나만(가입제안서 담보 설명)
        // msg 면책(수술의 정의 제외 시술)은 삼성 약관 기준이라 메리츠엔 적용하지 않는다.
        const mzEx = ex && !ex.msg;
        const why = mzEx ? `질병수술비 면책 질병 ${ex.why}(${ex.kcd})` : '';
        const blockedM = mzEx && blocked('base');
        if (policy.입원 > 0) {
            if (blockedM) rows.push({ k: '질병수술비', s: why, v: 0, on: false, c: '매회' });
            else rows.push({ k: '질병수술비', s: '수술 1회당', v: policy.입원, on: true, c: '매회' });
        }
        if (policy.추가 > 0) {
            const k = '질병수술비(특정5대질병 제외)';
            if (blockedM) rows.push({ k, s: why, v: 0, on: false, c: '매회' });
            else if (isMeritzFiveExcluded(s, v)) rows.push({ k, s: '특정5대질병(백내장·대장 용종 내시경 절제 등) — 지급 제외', v: 0, on: false });
            else rows.push({ k, s: '질병수술비에 더해 한 번 더', v: policy.추가, on: true, c: '매회' });
        }
    } else if (base > 0) {
        // 특약마다 한 줄. 입원(2일 이상)과 통원(외래·당일입원)은 별개 담보지만 한 수술에 하나만 나온다.
        // 둘 다 가입돼 있으면 금액을 나란히 적는다. 당일퇴원 술기는 통원 쪽 금액으로 잡는다.
        const won = n => (typeof formatKoAmount === 'function' ? formatKoAmount(n) : n + '만원');
        const fams = (policy.baseFam && policy.baseFam.length) ? policy.baseFam
            : [{ 입원: policy.입원, 통원: policy.통원, base, exIV: false, key: '' }];
        const multi = fams.filter(f => f.base > 0).length > 1;
        const dayCase = /당일/.test((v && v.label) || '');
        fams.forEach(f => {
            if (!(f.base > 0)) return;
            const roman = ((f.key || '').match(/수술비(Ⅰ|Ⅱ|Ⅲ|Ⅳ|Ⅴ)/) || [])[1] || '';
            const tag = (f.exIV || multi) ? roman + (/경증질병제외/.test(f.key || '') ? '(경증질병 제외)' : '') : '';
            const both = f.입원 > 0 && f.통원 > 0;
            const out = dayCase ? f.통원 > 0 : f.통원 > f.입원;
            const amt = out ? f.통원 : f.입원;
            const name = both ? `질병 입원·통원 수술비${tag}` : `질병 ${f.입원 > 0 ? '입원' : '통원'} 수술비${tag}`;
            const pair = both ? `입원 ${won(f.입원)} / 통원 ${won(f.통원)} 중 하나만${dayCase ? ' — 당일퇴원은 통원' : ''}`
                              : (f.입원 > 0 ? '2일 이상 입원 수술' : '외래·당일입원 수술');
            const iv = f.exIV && surgeryIVExcluded(s, v);
            if (blocked('base')) rows.push({ k: name, s: exWhy, v: 0, on: false, c: '매회' });
            else if (iv) rows.push({ k: name, s: `제6조②${iv} — 수술비Ⅳ 면책`, v: 0, on: false, c: '매회' });
            else rows.push({ k: name, s: pair, v: amt, on: true, c: '매회' });
        });
    }
    // g5/g8이 null이면 분류표에 대응 항목이 없다는 뜻이다(하이푸 등 비수술 시술).
    // 지급 대상이 아니라는 사실 자체가 상담에서 중요하므로 0원 줄로 남겨 보여준다.
    if (v.g5 == null) {
        rows.push({ k: '질병 1~5종 수술비', s: v.x5 || '1~5종 분류표에 해당 항목 없음', v: 0, on: false });
    } else {
        const a5 = policy.종5[v.g5];
        const nm5 = policy.mz ? `수술비Ⅱ(1-5종)[질병${v.g5}종]` : `질병 1~5종 수술비(${v.g5}종)`;
        if (a5 > 0) rows.push({ k: nm5, s: v.n5, v: a5, on: true, ...(policy.mz ? { c: '매회' } : {}) });
        else rows.push({ k: `1~5종 분류: ${v.g5}종`, s: '이 상품에 해당 담보 없음', v: 0, on: false });
        // plus — 한 수술에서 바로 나오는 돈이 아니라 합계에는 넣지 않고 금액만 보여준다
        const pl = policy.plus5 && policy.plus5[v.g5];
        if (pl > 0) rows.push({ k: `1-5종수술비(plus)(${v.g5}종)`, s: '같은 해 두 번째 수술부터 더 큰 종으로 연 1회',
                                v: pl, on: false, opt: true, c: '연간1회' });
    }

    // 131대질병수술비 — 같은 날 여러 수술은 1회만
    const grp = policy.mz && MZ_SURG_GROUP[s.name];
    if (grp && policy.mzGroup[grp] > 0) {
        rows.push({ k: `${policy.mzGroupName}(${grp})`, s: '같은 날 여러 수술은 1회만', v: policy.mzGroup[grp], on: true, c: '매회' });
    }

    // 메리츠 상품에는 1~8종·N대질병 수술비가 없는 경우가 많다 — 없으면 '해당 없음' 줄을 늘어놓지 않는다
    const has8 = Object.values(policy.종8).some(x => x > 0);
    const hasGroup = Object.keys(policy.군).length > 0;
    if (policy.mz && !has8) {
        // 건너뜀
    } else if (v.g8 == null) {
        rows.push({ k: '질병 1~8종 수술비', s: '1~8종 분류표에 해당 항목 없음', v: 0, on: false });
    } else {
        const a8 = policy.종8[v.g8];
        if (a8 > 0) rows.push({ k: `질병 1~8종 수술비(${v.g8}종)`, s: v.n8, v: a8, on: true });
        else rows.push({ k: `1~8종 분류: ${v.g8}종`, s: '이 상품에 해당 담보 없음', v: 0, on: false });
    }

    if (policy.mz && !hasGroup) {
        // 건너뜀
    } else if (s.cancer) {
        rows.push({ k: '질병군 수술비', s: '분류표에 악성신생물 미포함 — 해당 없음', v: 0, on: false });
    } else {
        // N대질병 수술비는 그룹 간 중복 지급되지 않는다. 한 질병이 여러 그룹에 해당해도
        // 가입금액이 가장 높은 그룹 하나만 지급하고, 나머지는 미지급으로 남겨 보여준다.
        const gs = Array.isArray(s.g111) ? s.g111 : (s.g111 ? [s.g111] : []);
        const cands = gs
            .map(g => matchGroupKey(policy, g, v.gwan))
            .filter(Boolean)
            .map(key => ({ key, amt: policy.군[key] || 0 }))
            .sort((a, b) => b.amt - a.amt);
        // 111대질병 수술비 제6조 1호 — 대장의 용종·양성신생물 내시경적 절제술은 보상하지 않는다.
        const colon = s.benign === '대장' && !gastric;
        cands.forEach((c, i) => {
            if (colon) {
                rows.push({ k: `질병군 수술비(${c.key})`, s: '제6조1호 대장 용종·양성신생물 내시경 절제 — 면책', v: 0, on: false });
            } else if (blocked('group')) {
                rows.push({ k: `질병군 수술비(${c.key})`, s: exWhy, v: 0, on: false });
            } else if (i === 0) {
                rows.push({ k: `질병군 수술비(${c.key})`, s: v.gwan ? '관혈' : '비관혈',
                            v: c.amt, on: true });
            } else {
                rows.push({ k: `질병군 수술비(${c.key})`,
                            s: '그룹 간 중복 미지급 — 최고 금액 1개만 지급', v: 0, on: false });
            }
        });
    }
    if (benign && policy.양성[benign] != null) {
        rows.push({ k: `통합 양성신생물 수술비(${benign})`, s: '가입 후 1년 이내 감액',
                    v: policy.양성[benign], on: true });
    }
    // 위·십이지장·대장 용종은 떼면서 진단도 함께 붙으므로 용종 진단비가 같이 나온다.
    if (policy.용종 > 0 && /대장|위·십이지장|식도·결장·항문/.test(benign || '')) {
        rows.push({ k: '위·십이지장, 대장 양성종양 및 용종 진단비', s: '연간 1회한',
                    v: policy.용종, on: true });
    }
    // 질병 비급여 수술비 — 비급여로만 하는 시술(nc:'always')은 지급, 급여·비급여가 갈리는 시술(nc:'often')은
    // 비급여로 받았을 때 붙는 금액을 +로만 보여준다. 종합·상급종합 세부보장은 병원 등급을 몰라 +로 둔다.
    const nb = policy.비급여 || {};
    if (s.nc && (nb.일반 || nb.종합 || nb.상급)) {
        const sure = s.nc === 'always';
        const why = sure ? '비급여 시술 · 같은 질병 1회(365일 후 다시)' : '비급여로 시행한 경우 · 같은 질병 1회';
        if (nb.일반) rows.push({ k: '질병 비급여 수술비', s: why, v: nb.일반, on: sure, opt: !sure });
        if (nb.종합) rows.push({ k: '질병 종합병원 비급여 수술비', s: '종합병원(상급 포함)에서 받은 경우', v: nb.종합, on: false, opt: true });
        if (nb.상급) rows.push({ k: '질병 상급종합병원 비급여 수술비', s: '상급종합병원에서 받은 경우', v: nb.상급, on: false, opt: true });
    }
    // 4대특정질병 치료·수술비(3대특정질병) — 급여 체외충격파쇄석술·제왕절개만출술은 각 연간 1회
    const sp4 = policy.특정4 || {};
    if (sp4.삼대 > 0 && s.name === '요로결석 체외충격파') {
        rows.push({ k: '체외충격파쇄석술 급여 치료비', s: '4대특정질병 치료·수술비 · 급여', v: sp4.삼대, on: true, c: '연간1회' });
    }
    if (sp4.삼대 > 0 && s.name === '제왕절개') {
        rows.push({ k: '제왕절개만출술 급여 수술비', s: '4대특정질병 치료·수술비 · 급여 · 질병수술비 면책과 무관', v: sp4.삼대, on: true, c: '연간1회' });
    }
    if (policy.심스텐트 > 0 && s.name === '관상동맥 스텐트') {
        rows.push({ k: '심질환 스텐트삽입술 및 풍선혈관성형수술비', s: '급여', v: policy.심스텐트, on: true, c: '연간1회' });
    }
    if (s.special && policy.전용[s.special] != null) {
        rows.push({ k: `${s.special} 수술비`, s: '전용 담보', v: policy.전용[s.special], on: true });
    }
    // 지급 주기 — 1~5종은 연간 1회(2026.10 개정), 입원·통원·N대질병은 매회처럼 담보마다 다르다.
    // 같은 수술을 해마다 받을 때 어느 줄이 다시 나오는지가 상담에서 바로 갈린다.
    rows.forEach(r => { if (!r.c) r.c = surgeryRowCycle(r.k); });
    return { rows, total: rows.reduce((a, b) => a + (b.on ? b.v : 0), 0) };
}

// 수술비 내역 줄의 지급 주기. 줄 이름이 제안서 담보명과 달라 사전 키로 바로 못 찾는 것만 이어 준다.
function surgeryRowCycle(label) {
    const k = String(label || '').replace(/\s+/g, '');
    if (/^질병군수술비/.test(k)) return '매회';                    // 사전 "111대질병수술비"
    if (/^1[~\-][58]종분류/.test(k)) return '';                    // 미가입 안내 줄
    return typeof clauseCycleOf === 'function' ? clauseCycleOf(label) : '';
}
const SURG_CYC_SHORT = { '최초1회': '최초', '연간1회': '연간', '매회': '매회', '일당': '일당' };
const SURG_CYC_LABEL = { '최초1회': '최초 1회', '연간1회': '연간 1회', '매회': '매회', '일당': '1일당' };

// 지급액이 같은 술기끼리 묶는다. 술기가 갈려도 금액이 같으면 카드를 여러 장 보여줄
// 이유가 없다. 라벨은 공통 접두·접미를 살리고 다른 부분만 "/"로 합친다.
//   위전절제술(복강경) + 위전절제술(개복) → 위전절제술(복강경/개복)
//   복강경 담낭절제술 + 개복 담낭절제술   → 복강경/개복 담낭절제술
// 공통부가 없어 합친 결과가 길어지면 "○○ 외 N가지"로 떨어뜨린다.
function isParenBalanced(s) {
    let d = 0;
    for (const c of s) {
        if (c === '(') d++;
        else if (c === ')') { d--; if (d < 0) return false; }
    }
    return d === 0;
}

function mergeVariantLabels(labels) {
    if (labels.length === 1) return labels[0];
    const uniq = [...new Set(labels)];
    if (uniq.length === 1) return uniq[0];

    const min = Math.min(...uniq.map(s => s.length));
    let p = 0;
    while (p < min && uniq.every(s => s[p] === uniq[0][p])) p++;
    let q = 0;
    while (q < min - p && uniq.every(s => s[s.length - 1 - q] === uniq[0][uniq[0].length - 1 - q])) q++;

    // "동반"과 "미동반"처럼 한쪽이 다른 쪽의 부분집합이면 접두·접미가 같은 글자를 두고
    // 겹쳐 잡아 "동/미동반" 같이 낱말 중간에서 잘린다. 공통부가 한글 낱말 안에서
    // 시작·끝나지 않도록 경계까지 물러선다. 조금 길어져도 잘못 읽히는 것보다 낫다.
    const midsAt = (pp, qq) => uniq.map(s => s.slice(pp, s.length - qq));
    const han = c => /[가-힣]/.test(c || '');
    while (q > 0 && (midsAt(p, q).some(m => !m) ||
           uniq.some(s => han(s[s.length - q]) && han(s[s.length - q - 1])))) q--;
    while (p > 0 && (midsAt(p, q).some(m => !m) ||
           uniq.some(s => han(s[p]) && han(s[p - 1])))) p--;

    const mids = midsAt(p, q).filter(Boolean);
    if (mids.length === uniq.length && mids.length <= 3) {
        const merged = uniq[0].slice(0, p) + mids.join('/') + (q ? uniq[0].slice(uniq[0].length - q) : '');
        // 중간 토막에 여는 괄호만 들어가면 "…절제술(복강경/…절제술(개복)" 처럼 괄호가 깨진다.
        if (merged.length <= 42 && isParenBalanced(merged)) return merged;
    }
    return `${uniq[0]} 외 ${uniq.length - 1}가지`;
}

// [{v, r}] → 금액이 같은 것끼리 묶은 [{total, label, rows, variants}]
function groupVariantsByAmount(cs) {
    const byTotal = new Map();
    cs.forEach(c => {
        const k = String(c.r.total);
        if (!byTotal.has(k)) byTotal.set(k, []);
        byTotal.get(k).push(c);
    });
    return [...byTotal.values()]
        .map(items => ({
            total: items[0].r.total,
            rows: items[0].r.rows,               // 금액이 같으므로 내역도 동일
            label: mergeVariantLabels(items.map(x => x.v.label)),
            variants: items.map(x => x.v)
        }))
        .sort((a, b) => a.total - b.total);
}

// 연간 건수를 "연 69만건"처럼 줄인다. 통계가 없으면 freqNote(예: 검진 다빈도)를 쓴다.
function surgeryFreqText(s) {
    if (s.freq && s.freq[0] > 0) {
        const n = s.freq[0];
        const t = n >= 100000 ? Math.round(n / 10000) + '만'
                : n >= 10000 ? (Math.round(n / 1000) / 10).toString().replace(/\.0$/, '') + '만'
                : Math.round(n / 1000) + '천';
        return `연 ${t}건`;
    }
    return s.freqNote || '';
}

function renderSurgeryPanel(results) {
    const host = document.getElementById('surgery-panel');
    if (!host || typeof SURGERY_DATA === 'undefined') return false;
    const policy = buildSurgeryPolicy(results);
    if (!policy) return false;

    const fmt = n => formatKoAmount(n);
    const grade = g => `<span class="sg-chip sg-g${g}">${g}종</span>`;

    // 배치: ① 많이 받는 수술(hot 순위) ② 실손 분쟁이 잦은 시술(watch) ③ 그 밖은 연간 건수 순.
    const sec = s => s.hot ? 0 : s.watch ? 1 : 2;
    const ordered = SURGERY_DATA.map((s, i) => ({ s, i })).sort((a, b) =>
        sec(a.s) - sec(b.s) || (a.s.hot || 0) - (b.s.hot || 0) ||
        ((b.s.freq || [0])[0] - (a.s.freq || [0])[0]) || a.i - b.i).map(x => x.s);
    const SEC_HEAD = [
        ['많이 받는 수술 TOP 10', '국민건강보험공단 주요수술 통계 연간 건수 순'],
        ['실손 청구·분쟁이 잦은 시술', '손해율이 급등해 심사가 까다로운 항목'],
        ['그 밖의 수술', '연간 건수 순']
    ];
    let lastSec = -1;
    const cards = ordered.map((s, i) => {
        const cs = s.variants.map(v => ({ v, r: calcSurgeryVariant(policy, s, v) }));
        const tot = cs.map(c => c.r.total);
        const lo = Math.min(...tot), hi = Math.max(...tot);
        // 손해율 TOP10은 금액이 0이어도 숨기지 않는다. "이 시술은 수술비가 안 나온다"는
        // 사실 자체가 상담에서 가장 중요한 정보라서다(하이푸·고주파절제 등).
        if (hi === 0 && !s.hot && !s.watch) return '';
        // 묶음이 바뀌는 자리에 머리글을 한 줄 넣는다(그리드 전체 폭)
        const head = sec(s) !== lastSec
            ? `<div class="sg-sec"><b>${SEC_HEAD[sec(s)][0]}</b><span>${SEC_HEAD[sec(s)][1]}</span></div>` : '';
        lastSec = sec(s);
        // 분류표에 대응 항목이 없으면 g5/g8이 null이다 — 뱃지에서 제외한다.
        const g5 = [...new Set(s.variants.map(v => v.g5))].filter(g => g != null).sort((a, b) => a - b);
        const g8 = [...new Set(s.variants.map(v => v.g8))].filter(g => g != null).sort((a, b) => a - b);

        const groups = groupVariantsByAmount(cs);
        // ── 담보 내역 ──
        // 많이 하는 수술은 어느 담보에서 얼마가 겹쳐 나오는지를 펴 둔다.
        // 접어 두면 설계사가 펴 보지 않아 "수술 한 번에 담보 셋이 겹친다"는
        // 이 도구의 핵심을 정작 설명하지 못한다. 아래쪽 수술은 접어 둔다.
        const inlineSrc = (s.hot && s.hot <= 6 && groups.length && hi > 0) ? `
            <div class="sf-src" style="margin:0 15px 13px;padding-top:9px">
              ${groups[0].rows.filter(x => x.on).slice(0, 4).map(x =>
                  `<div class="row"><span class="nm2" title="${x.k}">${clipName(x.k, 14)}</span>` +
                  `<span class="amt2">${fmt(x.v)}</span>` +
                  `<span class="c2">${SURG_CYC_SHORT[x.c] || ''}</span></div>`).join('')}
            </div>` : '';
        const detail = groups.map(g => `
            <div class="sg-v">
              <div class="sg-vh"><span>${g.label}</span><b>${fmt(g.total)}</b></div>
              ${g.rows.map(x => `<div class="sg-r${x.on ? '' : ' off'}">
                  <span>${x.k}<em>${x.s}${x.on && x.c ? ` · ${SURG_CYC_LABEL[x.c]}` : ''}</em></span><b>${x.on ? fmt(x.v) : x.opt ? '+' + fmt(x.v) : '—'}</b></div>`).join('')}
              <div class="sg-src">${g.variants.map(v =>
                  [policy.mz ? '' : (v.c8 ? `1~8종 ${v.c8} ${v.g8}종 「${v.n8}」` : '1~8종 분류표에 해당 항목 없음'),
                   v.n5no ? `1~5종 ${v.n5no}항 ${v.g5}종` : '1~5종 분류표에 해당 항목 없음'
                  ].filter(Boolean).join(' · ')).join('<br>')}</div>
            </div>`).join('');

        // 1~5종·1~8종 어디에도 대응 항목이 없는 행위는 "수술"이 아니라 시술로 볼 여지가 커
        // 질병수술비조차 분쟁이 된다(하이푸 등). 금액은 보여주되 반드시 짚어준다.
        const noTier = s.variants.every(v => v.g5 == null && v.g8 == null);
        const none = hi === 0;   // 표준 수술비로는 지급되지 않는 시술

        // 손해율 상위가 아닌 수술은 이름과 금액만 작은 칸으로 — 지면과 같은 구성이다.
        // 전부 같은 크기로 벌리면 정작 상담에서 자주 나오는 수술이 묻힌다.
        if (!s.hot && !s.watch && !none) {
            return head + `<div class="sg-mini"><span class="n3" title="${s.name}">${clipName(s.name, 20)}</span>` +
                   `<span class="a3">${lo === hi ? fmt(lo) : fmt(lo) + '~' + fmt(hi)}</span></div>`;
        }

        const freqTxt = surgeryFreqText(s);
        return head + `<div class="sg-row${s.hot ? ' hot' : ''}${s.watch ? ' watch' : ''}${none ? ' none' : ''}" data-open="false">
            <button class="sg-btn" aria-expanded="false">
              <span class="sg-l">
                <span class="sg-name">${s.hot ? `<i class="sg-rank">${s.hot}</i>` : ''}${s.name}${freqTxt ? `<em class="sg-freq" title="${s.freq ? `${s.freq[1]}년 ${s.freq[2]} ${s.freq[0].toLocaleString()}건` : ''}">${freqTxt}</em>` : ''}</span>
                <span class="sg-tags">
                  ${none ? '' : (policy.입원 || policy.통원 ? '<span class="sg-chip sg-base">질수</span>' : '')}
                  ${g5.map(grade).join('')}
                  ${g8.length && !(policy.mz && !Object.values(policy.종8).some(x => x > 0))
                      ? `<span class="sg-chip sg-cls">1~8종 ${g8.join('·')}종</span>` : ''}
                  ${s.cancer ? '<span class="sg-chip sg-cancer">암</span>' : ''}
                  ${s.benign ? '<span class="sg-chip sg-etc">양성신생물</span>' : ''}
                  ${s.special ? `<span class="sg-chip sg-etc">${s.special}</span>` : ''}
                  ${none ? '<span class="sg-chip sg-none">수술비 미해당</span>'
                         : (noTier || s.watch ? '<span class="sg-chip sg-warn">지급 분쟁 소지</span>' : '')}
                </span>
              </span>
              <span class="sg-money">${none
                  ? '<b class="zero">해당 없음</b><em>전용 특약이 있어야 보장</em>'
                  : `<b>${lo === hi ? fmt(lo) : fmt(lo) + '~' + fmt(hi)}</b>
                     <em>검토 가능${groups.length > 1 ? ` · 술기에 따라 ${groups.length}구간` : ''}</em>`}</span>
            </button>
            ${inlineSrc}
            <div class="sg-d">${detail}
              ${s.note ? `<div class="sg-note"><b>확인 포인트</b>${s.note}</div>` : ''}
            </div></div>`;
    }).filter(Boolean).join('');

    // ── 다빈도 수술 TOP 5 요약 ──
    // 수술비는 진단비처럼 "최초 1회한"이 아니라 수술받을 때마다 검토되므로
    // 5년 합계보다 "이 수술 받으면 얼마"가 상담에서 훨씬 잘 통한다.
    // 아래 30종 중 실제로 많이 하는 5종을 뽑아 연간 기준 금액으로 먼저 보여준다.
    const topList = (typeof SURGERY_TOP5 !== 'undefined' ? SURGERY_TOP5 : [])
        .map(nm => {
            const s = SURGERY_DATA.find(x => x.name === nm);
            if (!s) return null;
            const tot = s.variants.map(v => calcSurgeryVariant(policy, s, v).total);
            const lo = Math.min(...tot), hi = Math.max(...tot);
            return hi > 0 ? { name: nm, lo, hi } : null;
        })
        .filter(Boolean);

    // ── 가입한 담보 쉽게보기 ──
    // 아래 수술 카드들이 어느 담보에서 나오는지를 먼저 보여준다.
    const covList = (policy._raw || [])
        .map(r => ({ nm: (r.name || '').trim(), v: parseKoAmount(r.amount) }))
        .filter(x => x.nm)
        .sort((a, b) => b.v - a.v)
        .slice(0, 15);
    const covHtml = covList.length ? `
      <div class="sf-cov">
        <div class="sf-cov-hd" role="button" tabindex="0" aria-expanded="false"><span class="t">가입한 담보 쉽게보기</span>
          <span class="n">수술비 ${covList.length}개</span></div>
        <ul>${covList.map(x =>
            `<li class="${x.v ? '' : 'off'}"><span title="${x.nm}">${clipName(x.nm, 26)}</span>` +
            `<b>${x.v ? formatKoAmount(x.v) : '—'}</b></li>`).join('')}</ul>
      </div>` : '';

    host.innerHTML = `
      <div class="sg-head">
        <h3>수술비 검토</h3>
        <p>가입한 수술비 담보 기준으로 각 수술에서 검토 가능한 금액입니다.</p>
      </div>
      ${covHtml}
      <p class="sg-hot-legend"><i>1</i>~<i>10</i> 번호는 <strong>한 해 수술 건수 순위</strong>입니다(국민건강보험공단 「주요수술 통계연보」 2025년판, 일부 2023년판). 대장 용종 절제는 통계 대상 밖이지만 건강검진에서 가장 흔해 2위에 두었습니다.</p>
      <div class="sg-list">${cards}</div>
      <div class="sg-disc" data-open="false">
        <button class="sg-disc-btn" aria-expanded="false">
          <span class="sg-disc-head">
            <b>반드시 확인해 주세요</b>
            <p class="sg-disc-lead">표시 금액은 <strong>가입금액 기준 검토 가능한 최대 범위</strong>이며 지급을 확정하는 값이 아닙니다. 보상 여부는 <strong>청구 시 제출된 정확한 수술행위</strong>와 약관에 따라 결정됩니다.</p>
          </span>
          <span class="sg-disc-caret"></span>
        </button>
        ${policy.mz ? MERITZ_SURGERY_DISC : `
        <ol class="sg-disc-rest">
          <li>같은 수술도 <strong>개복·복강경·내시경, 림프절절제 동반 여부</strong>에 따라 수술 종류(종)와 금액이 달라집니다.</li>
          <li><strong>질병 입원 수술비·통원 수술비 및 N대질병 수술비는 아래 질병에 대해 보상하지 않습니다</strong>(질병 수술비 특별약관 제6조②).
            정신 및 행동장애(F04~F99) / 습관성 유산·불임·인공수정 관련 합병증(N96~N98, 단 계약일로부터 2년 경과 후 발생 시 지급) /
            임신·출산(<strong>제왕절개 포함</strong>)·산후기(O00~O99) / 선천기형·변형 및 염색체이상(Q00~Q99) / 비만(E66) /
            요실금(N39.3, N39.4, R32) / <strong>치핵 및 직장·항문관련질환(I84, K60~K62, K64)</strong> / 치아우식증·치아·치주질환(K00~K08).
            <em>1~5종·1~8종 수술비는 별도 특약이라 이 면책의 적용을 받지 않습니다.</em></li>
          <li><strong>질병 1~5종 수술비</strong>는 동시에 두 종류 이상의 수술을 받은 경우 <strong>가장 높은 가입금액에 해당하는 한 종류만</strong> 지급합니다.
            다만 <strong>동일한 신체부위가 아니면서 의학적으로 치료목적이 다른 독립적인 수술</strong>이면 각각 지급합니다(제3조①).
            신체부위는 눈·귀·코·씹어먹거나 말하는 기능 관련 부위·머리·목·경추·체간골·흉부장기·복부장기·비뇨생식기·팔·다리·손가락·발가락으로 구분하며, <strong>눈·귀·팔·다리는 좌우를 각각 다른 부위</strong>로 봅니다(제3조②).</li>
          <li><strong>질병 1~8종 수술비</strong>는 1회의 입원 또는 통원 중 2가지 이상의 수술을 받아도 <strong>하나의 수술시술코드에 한하여</strong> 지급하며, 2가지 이상의 코드가 부여되면 <strong>수술시술종류가 높은 하나</strong>를 지급합니다(제4조①②).
            <em>예: 유방재건술(J051, 3종)과 유방절제술(J061, 7종)을 동시에 받으면 7종으로 지급</em></li>
          <li><strong>1~8종 수술비는 국민건강보험 요양급여(또는 의료급여) 절차를 거쳐 급여항목이 발생</strong>해야 하며, 계약 시점에 급여였다가 <strong>비급여로 변경되면 보장에서 제외</strong>됩니다(제3조②④).</li>
          <li><strong>다음은 「수술」로 보지 않아 1~5종 수술비가 지급되지 않습니다</strong>(제4조③): 흡인 / 천자 / 신경 BLOCK / <strong>미용성형 목적</strong> / <strong>피임 목적</strong> / <strong>검사 및 진단을 위한 수술(생검, 복강경검사 등)</strong> / 기타 수술의 정의에 해당하지 않는 시술.</li>
          <li>동일 질병으로 두 종류 이상 또는 같은 종류의 수술을 2회 이상 받은 경우 <strong>1회에 한하여</strong> 지급되며, 일부 담보는 <strong>수술개시일부터 60일 이내 2회 이상을 1회로 간주</strong>합니다.</li>
          <li><strong>N대질병 수술비는 그룹 간 중복 지급되지 않습니다.</strong> 한 질병이 5대주요기관·22대·62대생활 등 여러 그룹에 해당하더라도 <strong>가입금액이 가장 높은 그룹 하나만</strong> 지급됩니다.</li>
          <li><strong>N대질병 수술비 분류표에는 악성신생물(암)이 없습니다.</strong> 양성신생물은 포함됩니다. 1~5종 수술비는 다수 항목이 <strong>「근본수술」·「근치수술」</strong>을 요건으로 합니다.</li>
          <li>양성신생물 수술비 등 일부 담보는 <strong>가입 후 1년 이내 감액 지급</strong>됩니다. 고의·자해, 수익자·계약자의 고의, 전쟁·외국의 무력행사·혁명·내란·사변·폭동으로 인한 경우도 면책입니다(제6조①).</li>
        </ol>
        `}      </div>`;

    // onclick 으로 대입한다. addEventListener 를 쓰면 제안서를 다시 분석할 때마다
    // 핸들러가 중첩되어 클릭 한 번에 토글이 여러 번 뒤집힌다.
    host.onclick = e => {
        const rowBtn = e.target.closest('.sg-btn');
        if (rowBtn) {
            const row = rowBtn.closest('.sg-row');
            const open = row.dataset.open === 'true';
            row.dataset.open = String(!open);
            rowBtn.setAttribute('aria-expanded', String(!open));
            return;
        }
        const discBtn = e.target.closest('.sg-disc-btn');
        if (discBtn) {
            const disc = discBtn.closest('.sg-disc');
            const open = disc.dataset.open === 'true';
            disc.dataset.open = String(!open);
            discBtn.setAttribute('aria-expanded', String(!open));
        }
    };
    return true;
}

// 암 ↔ 수술비 ↔ 뇌·심장 3탭 토글. 수술비 또는 뇌·심장 담보가 감지된 경우에만 노출한다.
function setupSurgeryToggle(results, insurer) {
    const wrap = document.getElementById('surgery-toggle');
    const panel = document.getElementById('surgery-panel');
    const ccPanel = document.getElementById('circulatory-panel');
    const grid = document.getElementById('summary-grid');
    if (!wrap || !panel || !grid || !ccPanel) return;

    const count = (results || []).filter(r => r && r.kind === 'surgery').length;
    const ccCount = (results || []).filter(r => r && r.kind === 'circulatory').length;
    // 삼성·메리츠 — 메리츠는 어댑터가 담보에 kind를 붙여 준다(js/meritz_adapter.js)
    const smartOk = insurer === 'samsung' || insurer === 'meritz';
    const hasSurgery = smartOk && count > 0 && renderSurgeryPanel(results);
    const hasCirc = smartOk && ccCount > 0 && renderCirculatoryPanel(results);
    // 간병인 탭 — 간병 담보(간병인지원·사용일당·간호간병통합)가 있을 때만
    const cgPanel = document.getElementById('caregiver-panel');
    const cgCount = (results || []).filter(r => r && r.kind === 'caregiver').length;
    const hasCare = smartOk && cgCount > 0 && !!cgPanel &&
        typeof renderCaregiverPanel === 'function' && renderCaregiverPanel(results);
    // 부가서비스 탭 — 상품·담보·보험료로 실제 쓸 수 있는 서비스가 있을 때만(js/services.js)
    const svPanel = document.getElementById('services-panel');
    const sv = insurer === 'samsung' ? (window.__lastMeta || {}).services : null;
    const hasServices = !!svPanel && typeof renderServicesPanel === 'function' && renderServicesPanel(sv);
    if (!hasSurgery && !hasCirc && !hasCare && !hasServices) {
        wrap.classList.add('hidden');
        panel.classList.add('hidden');
        ccPanel.classList.add('hidden');
        if (cgPanel) cgPanel.classList.add('hidden');
        if (svPanel) svPanel.classList.add('hidden');
        return;
    }

    // 암 카드가 한 장도 없으면(수술비만 설계한 간편보험 등) 암 탭을 만들지 않는다.
    // 예전에는 암 탭이 항상 맨 앞에 기본 선택으로 떠서, 암 담보가 없는 제안서에
    // '암 치료비는 최대 0원' 카드와 빈 화면이 먼저 보였다(실측: 백정진님 제안서).
    // PDF·표지는 이 버튼 목록(availableCaptureViews)을 따르므로 함께 빠진다.
    const hasCancer = !!grid.querySelector('.premium-card');
    const first = hasCancer ? 'cancer' : hasSurgery ? 'surgery' : hasCirc ? 'circulatory'
        : hasCare ? 'caregiver' : 'services';
    const btn = (v, label) =>
        `<button type="button" data-v="${v}" aria-selected="${v === first}">${label}</button>`;

    wrap.classList.remove('hidden');
    wrap.innerHTML = `
      ${hasCancer ? btn('cancer', '암 보장') : ''}
      ${hasSurgery ? btn('surgery', `수술비 <span class="sg-badge">${count}</span>`) : ''}
      ${hasCirc ? btn('circulatory', `뇌·심장 <span class="sg-badge">${ccCount}</span>`) : ''}
      ${hasCare ? btn('caregiver', `간병인 <span class="sg-badge">${cgCount}</span>`) : ''}
      ${hasServices ? btn('services', `부가서비스 <span class="sg-badge">${sv.on.length}</span>`) : ''}`;
    const show = v => {
        wrap.querySelectorAll('button[data-v]').forEach(x =>
            x.setAttribute('aria-selected', String(x.dataset.v === v)));
        panel.classList.toggle('hidden', v !== 'surgery');
        ccPanel.classList.toggle('hidden', v !== 'circulatory');
        if (cgPanel) cgPanel.classList.toggle('hidden', v !== 'caregiver');
        if (svPanel) svPanel.classList.toggle('hidden', v !== 'services');
        grid.classList.toggle('hidden', v !== 'cancer');
        const other = document.getElementById('other-panel-container');
        if (other) other.classList.toggle('hidden', v !== 'cancer');
        // 상단 인사이트 카드는 "5년간 받을 암 치료비"라 암 탭 전용이다.
        // 수술비·뇌심 탭에는 각 패널이 자체 요약을 갖고 있으므로 같이 띄우면
        // 뇌심 금액인 줄 오해하게 된다.
        const insight = document.getElementById('insight-section');
        if (insight) insight.classList.toggle('hidden', v !== 'cancer');
        const header = document.getElementById('result-header');
        if (header) header.textContent = v === 'surgery' ? '수술비 한눈에 보기'
            : v === 'circulatory' ? '뇌·심장 한눈에 보기'
            : v === 'caregiver' ? '간병인 지원 한눈에 보기'
            : v === 'services' ? '부가서비스 한눈에 보기' : '보장 내역 한눈에 보기';
    };
    wrap.onclick = e => {
        const b = e.target.closest('button[data-v]');
        if (b) show(b.dataset.v);
    };
    show(first);
}
