// ── 삼성화재 부가서비스 (암·뇌·심 중심) ──
// 가입제안서의 상품명·담보·보험료로 "이 고객이 실제로 쓸 수 있는" 부가서비스만 골라
// 웹 '부가서비스' 탭과 PDF 지면 한 장으로 보여준다.
//
// 근거: 판매상품 부가서비스 운영현황(2026.10.12 기준) — 서비스별 대상상품·대상담보·제공사유.
// 부가서비스는 약관 보장이 아니라 회사·제휴사 운영 서비스다. 내용이 바뀌면 이 파일만 고친다.

const SERVICE_BASIS = '2026.10.12 기준';

// 상품별 제공 서비스. 위에서부터 먼저 맞는 것을 쓴다(좁은 이름이 먼저).
// 상품명은 공백·'무배당 삼성화재'를 지우고 대문자로 바꾼 뒤 견준다.
const SV_FULL = ['comp3', 'compO', 'care3', 'careO', 'careM'];
const SERVICE_PRODUCTS = [
    { re: /311·?5/,                        on: [] },   // 311·5 새로고침은 부가서비스 대상이 아니다
    { re: /THEFIT마이스타/,                 on: [...SV_FULL, 'ion'] },
    { re: /THEFIT파트너/,                   on: [...SV_FULL, 'vou3', 'vouO', 'ion'] },
    { re: /THEFIT내돈내삼/,                 on: [...SV_FULL, 'gene', 'compD', 'ion'] },
    { re: /THEFIT/,                        on: [...SV_FULL, 'vou3', 'vouO', 'vouD', 'grav', 'sugar', 'light', 'gene', 'compD', 'ion'] },
    { re: /온.{0,6}통보장/,                  on: [...SV_FULL, 'compM', 'gene', 'compD', 'ion'], phone: true },
    { re: /3\.10\.5새로고침100세/,           on: [...SV_FULL, 'ion'] },
    { re: /새로고침100세|내건강지킴이100세/,   on: [...SV_FULL, 'gene', 'compD', 'ion'] },
    { re: /새로고침/,                       on: ['comp3', 'ion'] },
    { re: /라이프업/,                       on: ['comp3', 'grav', 'sugar', 'gene', 'compD'] },
    { re: /내돈내삼/,                       on: ['comp3', 'care3', 'careO', 'careM', 'gene', 'compD', 'ion'] },
    { re: /마이스타|마이헬스파트너/,          on: ['comp3', 'care3', 'careO', 'careM', 'ion'] },
    { re: /마이핏/,                         on: ['comp3', 'care3', 'careO', 'careM', 'grav', 'sugar', 'gene', 'compD', 'ion'] },
    { re: /보장어카운트/,                    on: ['comp3', 'ion'] },
    { re: /헤리티지|안심케어|천만안심|착EASY/, on: ['ion'] },
    { re: /안전운전파트너플러스|행복한안심파트너|우리집행복지킴이|가정생활플러스/, on: ['car'] }
];

// 대상 담보 — 제안서의 '[건강]암 진단비(유사암 제외)' 같은 담보명에서 공백을 뺀 이름으로 본다.
const SV_NOT_BIG3 = /패키지|추가가입용|80세만기|10대주요암|전이암|전액본인부담.*(?:통합치료비|특정치료비)/;
const SV_BIG3 = new RegExp([
    '^(?:질병사망선지급형)?암(?:진단비|\\(유사암제외\\)(?:\\(90일면책\\))?진단(?:비|후))',
    '^(?:질병사망선지급형)?(?:뇌혈관질환|허혈성심장질환)(?:\\(90일면책\\))?진단비',
    '^(?:뇌졸중·급성심근경색증|뇌혈관·허혈성심장질환)(?:진단비지원|진단후\\d배체증)',
    '^(?:기타피부암및갑상선암|암\\(기타피부암및갑상선암제외\\)).*(?:특정치료비|특치비)',
    '^(?:상급)?종합병원(?:암|유사암Ⅱ|뇌졸중|뇌혈관|특정순환계질환).*(?:특정치료비|통합치료비|통합보장|복합치료)',
    '^뇌혈관·허혈성심장질환특정치료비',
    '^케어플러스암통합치료비',
    '^3대질병건강검진지원'
].join('|'));
const SERVICE_COVERS = {
    big3: n => SV_BIG3.test(n) && !SV_NOT_BIG3.test(n),
    organ: n => /^특정간·폐·신장질환(?:통합보장|통합치료비|특정약물치료비)/.test(n),
    muscle: n => /^특정근골격계질환통합보장/.test(n),
    dementia: n => /^(?:질병사망선지급형)?(?:치매진단비Ⅱ(?!지원)|장기요양지원금)|^중증치매산정특례진단비|^특정치매치료비|^표적치매약물|^치매(?:전문재활|정신요법)치료비/.test(n),
    care: n => /간병인지원|간병인사용일당.*전환용/.test(n),
    ion: n => /항암중입자방사선치료비/.test(n)
};

// 서비스 카드. need = 대상 담보(하나라도 있으면), premium = 월 보험료 하한(원)
const SERVICES = {
    comp3: { g: 'big3', ico: 'hosp', t: '병원동행', big: '최대 20회', need: ['big3'],
        s: '매니저가 집부터 병원까지 함께 이동하고, 접수·진료를 도와드려요',
        when: '암·뇌혈관·허혈성심장질환 진단 또는 의심소견',
        pts: ['집→병원→집 동행 4시간 1회', '간호사 동행 4시간은 3회로 차감', '진료예약·병원추천은 횟수 제한 없음'],
        from: '계약 30일 후 ~ 20년', paper: '진단서 또는 의심소견서' },
    care3: { g: 'big3', ico: 'home', t: '가정케어', big: '최대 10회', need: ['big3', 'care'],
        s: '요양보호사가 집으로 와서 방문요양과 가사를 도와드려요',
        when: '암·뇌혈관·허혈성심장질환 진단확정',
        pts: ['1회 4시간', '4시간 미만도 1회로 차감'],
        from: '계약 30일 후 ~ 20년', paper: '진단서' },
    vou3: { g: 'big3', ico: 'ticket', t: '바우처', big: '이용권 20개', need: ['big3'],
        s: '서비스 목록에서 필요한 것을 골라 이용권으로 써요',
        when: '암·뇌혈관·허혈성심장질환 진단확정',
        pts: ['서비스마다 차감되는 이용권 수가 달라요'],
        from: '계약 30일 후 ~ 20년', paper: '진단서' },
    ion: { g: 'big3', ico: 'globe', t: '해외 중입자치료 상담', big: '유선 상담', need: ['ion'], premium: 50000,
        s: '중입자치료가 가능한 해외 병원과 진료 과정을 안내해드려요',
        when: '항암 중입자방사선 치료비 가입 · 월 보험료 5만원 이상',
        pts: ['병원 안내 · 진료 프로세스 상담'],
        from: '계약 30일 후 ~ 10년', paper: '' },

    compO: { g: 'organ', t: '간·폐·신장 병원동행', big: '최대 20회', need: ['organ'],
        when: '특정 간·폐·신장질환 수술(예정 포함)', from: '30일 후 ~ 20년', paper: '수술(예정)확인서' },
    careO: { g: 'organ', t: '간·폐·신장 가정케어', big: '최대 10회', need: ['organ', 'care'],
        when: '특정 간·폐·신장질환 수술', from: '30일 후 ~ 20년', paper: '수술확인서' },
    vouO: { g: 'organ', t: '간·폐·신장 바우처', big: '이용권 20개', need: ['organ'],
        when: '특정 간·폐·신장질환 수술', from: '30일 후 ~ 20년', paper: '수술확인서' },
    compM: { g: 'organ', t: '관절 병원동행', big: '최대 20회', need: ['muscle'],
        when: '인공관절치환술·관절질환·무릎연골손상 수술(예정 포함)', from: '30일 후 ~ 20년', paper: '수술(예정)확인서' },
    careM: { g: 'organ', t: '관절 가정케어', big: '최대 10회', need: ['muscle', 'care'],
        when: '인공관절치환술·관절질환·무릎연골손상 수술', from: '30일 후 ~ 20년', paper: '수술확인서' },

    compD: { g: 'dementia', t: '치매 병원동행', big: '최대 20회', need: ['dementia'],
        when: 'CDR 0.5 이상 진단', from: '1년 후부터', paper: '' },
    gene: { g: 'dementia', t: '치매 유전자검사', big: '최초 1회', need: ['dementia'],
        when: 'CDR 0.5 이상 진단 · 병원 진찰료는 본인부담', from: '1년 후부터', paper: '' },
    vouD: { g: 'dementia', t: '치매 바우처', big: '이용권 20개', need: ['dementia'],
        when: 'CDR 0.5 이상 진단', from: '1년 후부터', paper: '' },

    grav: { g: 'health', t: '그래비티 피트니스', big: '12개월 · 120회', premium: 100000, pick: true,
        when: '제휴 피트니스 센터 월 10회', from: '15일 후부터', paper: '' },
    sugar: { g: 'health', t: '슈가핏 혈당관리', big: '6개월', premium: 80000, pick: true,
        when: '혈당측정기 + 맞춤 식단관리', from: '15일 후부터', paper: '' },
    light: { g: 'health', t: '라이트핏 체중관리', big: '8주', premium: 100000, pick: true,
        when: '체지방계 + 체중·식단·운동 관리', from: '15일 후부터', paper: '' },
    car: { g: 'health', t: 'Car케어 프리미엄Ⅱ', big: '3만원 할인권', premium: 30000,
        when: '엔진오일·배터리·브레이크 패드 중 택1', from: '90일 후 ~ 1년 안', paper: '' }
};
const SERVICE_GROUPS = [
    { id: 'big3', t: '암 · 뇌 · 심장' },
    { id: 'organ', t: '간 · 폐 · 신장 · 관절 수술' },
    { id: 'dementia', t: '치매' },
    { id: 'health', t: '건강관리' }
];
const SERVICE_COVER_NAME = {
    big3: '암·뇌·심 진단비나 치료비', organ: '특정 간·폐·신장질환 담보', muscle: '특정 근골격계질환 통합보장',
    dementia: '치매·장기요양 담보', care: '간병인 지원', ion: '항암 중입자방사선 치료비'
};
const SERVICE_COPY = {
    flow: [
        { t: '진단·수술', s: '증빙서류 준비' }, { t: '전화 신청', s: '고객센터' },
        { t: '대상 확인', s: '서류 확인' }, { t: '서비스 이용', s: '날짜·횟수 조율' }
    ],
    // 온통보장은 제안서에 전용 번호가 실려 있다. 다른 상품은 제휴사가 달라 고객센터로 안내한다.
    phone: { number: '1588-5114', label: '부가서비스 신청·문의', note: '삼성화재 고객센터' },
    phoneOntong: { number: '1600-8204', label: '부가서비스 신청·문의', note: '삼성화재 부가서비스 전용 콜센터' },
    keep: [
        '같은 서비스는 1인당 하나만 제공됩니다. 부가서비스가 있는 상품을 2개 이상 가입해도 이용 한도는 늘지 않습니다.',
        '신청할 때 진단서·수술확인서 같은 증빙서류가 필요합니다.',
        '암은 기타피부암·갑상선암을 뺀 암이 대상입니다.'
    ],
    disclaimer: '부가서비스는 약관에서 정한 보장이 아니라 회사와 제휴사가 운영하는 서비스로, 내용이 바뀌거나 중지될 수 있습니다. ' +
        `상품·담보·보험료로 추정한 안내이니(${SERVICE_BASIS}) 이용 전 고객센터에서 대상 여부를 확인하세요.`
};

// 공백·전각·가운뎃점 차이를 지운다
function svNorm(s) {
    return String(s || '').replace(/\s+/g, '').replace(/[∙･‧•]/g, '·').replace(/（/g, '(').replace(/）/g, ')');
}

// 제안서 원문에서 '[건강]담보명' 꼴을 모두 찾는다. 담보 화이트리스트(results)에는 치매·간폐신
// 담보가 없어서 원문을 본다. 괄호 앞머리가 없는 상품을 위해 results 이름도 함께 쓴다.
function svCoverNames(text, results) {
    const out = new Set();
    const flat = svNorm(text);
    const re = /\[(?:건강|간편|기본|상해|질병|운전자|자녀|갱신|[^\]\[]{1,8})\]([^\[]{2,70})/g;
    let m;
    while ((m = re.exec(flat))) out.add(m[1]);
    (results || []).forEach(r => {
        if (r && r.name) out.add(svNorm(r.name).replace(/\[[^\]]*\]/g, ''));
    });
    return [...out];
}

function findServiceProduct(productName) {
    const n = svNorm(productName).toUpperCase().replace(/^무배당/, '').replace(/삼성화재/g, '');
    if (!n) return null;
    return SERVICE_PRODUCTS.find(p => p.re.test(n)) || null;
}

// { on:[{k,...}], more:[{k, why}], phone } | null
// on = 지금 설계로 쓸 수 있는 서비스, more = 이 상품에 있지만 담보·보험료가 모자란 서비스
function detectSamsungServices({ productName, premium, text, results, hasServicePage } = {}) {
    const prod = findServiceProduct(productName);
    const names = svCoverNames(text, results);
    const has = {};
    Object.keys(SERVICE_COVERS).forEach(k => { has[k] = names.some(SERVICE_COVERS[k]); });
    // 목록에 없는 상품(예전 개정 등)인데 제안서에 부가서비스 안내면이 있으면 병원동행만 안내한다
    const keys = prod ? prod.on : (hasServicePage ? ['comp3'] : []);
    const on = [], more = [];
    keys.forEach(k => {
        const s = SERVICES[k];
        const covOk = !s.need || s.need.some(c => has[c]);
        const feeOk = !s.premium || (premium > 0 && premium >= s.premium);
        if (covOk && feeOk) { on.push(k); return; }
        const why = [];
        if (!covOk) why.push(`${s.need.map(c => SERVICE_COVER_NAME[c]).join(' 또는 ')} 가입`);
        if (!feeOk) why.push(`월 보험료 ${Math.round(s.premium / 10000)}만원 이상`);
        more.push({ k, why: why.join(' + ') });
    });
    if (!on.length) return null;
    return { on, more, phone: prod && prod.phone ? 'ontong' : 'center' };
}

const SV_ICON = {
    hosp: '<path d="M5 20V6h14v14M3 20h18M10 20v-4h4v4"/><path d="M12 8.2v5M9.5 10.7h5"/>',
    home: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M12 17.5s-3-1.9-3-3.9a1.6 1.6 0 0 1 3-.8 1.6 1.6 0 0 1 3 .8c0 2-3 3.9-3 3.9z"/>',
    ticket: '<path d="M3.5 8.5v-2h17v2a3 3 0 0 0 0 6v3h-17v-3a3 3 0 0 0 0-6z"/><path d="M14 7v2M14 11v2M14 15v2"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.4 3.8 5.2 3.8 8.5s-1.2 6.1-3.8 8.5c-2.6-2.4-3.8-5.2-3.8-8.5s1.2-6.1 3.8-8.5z"/>'
};
function svIcon(k, size) {
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" ` +
        `stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${SV_ICON[k] || ''}</svg>`;
}

// 화면·지면이 같이 쓰는 묶음
function serviceView(sv) {
    if (!sv || !sv.on || !sv.on.length) return null;
    const order = Object.keys(SERVICES);
    const list = [...sv.on].sort((a, b) => order.indexOf(a) - order.indexOf(b)).map(k => Object.assign({ k }, SERVICES[k]));
    const big = list.filter(x => x.g === 'big3');
    const rest = SERVICE_GROUPS.filter(g => g.id !== 'big3')
        .map(g => ({ id: g.id, t: g.t, items: list.filter(x => x.g === g.id) })).filter(g => g.items.length);
    rest.forEach(g => {
        if (g.items.filter(x => x.pick).length > 1) g.note = `${g.items.length === 2 ? '둘' : '셋'} 중 하나 선택 · 계약 후 90일 안에 신청`;
        else if (g.items.some(x => x.pick)) g.note = '계약 후 90일 안에 신청';
    });
    return { count: list.length, big, rest,
             phone: sv.phone === 'ontong' ? SERVICE_COPY.phoneOntong : SERVICE_COPY.phone,
             more: (sv.more || []).map(x => Object.assign({ why: x.why }, SERVICES[x.k])) };
}

const serviceCardHtml = (x, size) => `
    <div class="sv-card">
      <div class="sv-ct"><span class="sv-ico">${svIcon(x.ico, size)}</span><span class="sv-ti">${x.t}</span><b class="sv-big">${x.big}</b></div>
      <p class="sv-s">${x.s}</p>
      <ul class="sv-pts">${x.pts.map(p => `<li>${p}</li>`).join('')}</ul>
      <dl class="sv-dl"><dt>이럴 때</dt><dd>${x.when}</dd><dt>기간</dt><dd>${x.from}</dd>${x.paper ? `<dt>서류</dt><dd>${x.paper}</dd>` : ''}</dl>
    </div>`;
const serviceRowHtml = x =>
    `<li><b class="sv-rt">${x.t}</b><span class="sv-rw">${x.when}</span><span class="sv-rf">${x.from}</span><b class="sv-rb">${x.big}</b></li>`;
const serviceFlowHtml = () => `<div class="sv-flow">${SERVICE_COPY.flow.map((f, i) => (i ? '<span class="sv-arw">›</span>' : '') +
    `<div class="sv-step"><b>${f.t}</b><em>${f.s}</em></div>`).join('')}</div>`;
const servicePhoneHtml = p => `<div class="sv-call"><span>${p.label}</span><b>${p.number}</b><em>${p.note}</em></div>`;

// ── 웹 탭 ──
function renderServicesPanel(sv) {
    const host = document.getElementById('services-panel');
    if (!host) return false;
    const v = serviceView(sv);
    if (!v) { host.innerHTML = ''; return false; }
    host.innerHTML = `
      ${v.big.length ? `<h3 class="sf-h3" style="--sf-sec:#1F3A68">암·뇌·심장 질환이면<span class="hint">가입한 담보 기준</span></h3>
      <div class="sv-cards">${v.big.map(x => serviceCardHtml(x, 22)).join('')}</div>` : ''}
      ${v.rest.map(g => `<h3 class="sf-h3" style="--sf-sec:#1F3A68">${g.t}${g.note ? `<span class="hint">${g.note}</span>` : ''}</h3>
      <ul class="sv-rows">${g.items.map(serviceRowHtml).join('')}</ul>`).join('')}
      <h3 class="sf-h3" style="--sf-sec:#1F3A68">이렇게 신청해요</h3>
      <div class="sv-apply">${serviceFlowHtml()}${servicePhoneHtml(v.phone)}</div>
      ${v.more.length ? `<details class="sv-more"><summary>조건을 맞추면 더 쓸 수 있는 서비스 ${v.more.length}개</summary>
        <ul>${v.more.map(x => `<li><b>${/병원동행|가정케어|바우처/.test(x.t) && x.g === 'big3' ? `암·뇌·심 ${x.t}` : x.t}</b><span>${x.why}</span></li>`).join('')}</ul></details>` : ''}
      <h3 class="sf-h3" style="--sf-sec:#1F3A68">꼭 알아두세요</h3>
      <ul class="sv-keep">${SERVICE_COPY.keep.map(k => `<li>${k}</li>`).join('')}</ul>
      <p class="sv-disc">${SERVICE_COPY.disclaimer}</p>`;
    return true;
}

// ── PDF 지면 ──
const SV_COLOR = { c: '#1F3A68', s: '#EEF2F8' };

function servicesSheetCss() {
    const C = SHEET_COLOR;
    return `
    .sv-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:${mm(3)}}
    .sv-card{border:1px solid ${C.rule};border-radius:${mm(3.4)};padding:${mm(3.4)} ${mm(4)};background:#fff}
    .sv-ct{display:flex;align-items:center;gap:${mm(2)}}
    .sv-ico{color:${SV_COLOR.c};display:flex}
    .sv-ti{font-size:${px(9.5)};font-weight:800;letter-spacing:-.02em;white-space:nowrap}
    .sv-big{margin-left:auto;font-size:${px(11)};font-weight:800;letter-spacing:-.03em;color:${SV_COLOR.c};white-space:nowrap}
    .sv-s{font-size:${px(7.4)};color:${C.ink2};line-height:1.5;margin-top:${mm(1.6)}}
    .sv-pts{list-style:none;margin-top:${mm(1.4)}}
    .sv-pts li{font-size:${px(7)};color:${C.ink2};line-height:1.6;padding-left:${mm(2.8)};position:relative}
    .sv-pts li::before{content:"";position:absolute;left:${mm(0.4)};top:${mm(1.5)};width:${mm(1)};height:${mm(1)};border-radius:50%;background:${C.muted}}
    .sv-dl{display:grid;grid-template-columns:${mm(11)} 1fr;gap:${mm(0.7)} ${mm(1)};margin-top:${mm(2)};padding-top:${mm(2)};border-top:1px dotted ${C.rule}}
    .sv-dl dt{font-size:${px(6.8)};color:${C.muted};font-weight:600}
    .sv-dl dd{font-size:${px(7)};color:${C.ink};font-weight:600;line-height:1.45}
    .sv-grp{font-size:${px(7.5)};font-weight:700;color:${C.ink2}}
    .sv-rows{list-style:none;border:1px solid ${C.rule};border-radius:${mm(3)};overflow:hidden}
    .sv-rows li{display:flex;align-items:center;gap:${mm(2.5)};padding:${mm(1.7)} ${mm(3.6)}}
    .sv-rows li + li{border-top:1px solid ${C.rule2}}
    .sv-rt{flex:none;width:${mm(38)};font-size:${px(7.6)};font-weight:700}
    .sv-rw{flex:1;min-width:0;font-size:${px(6.9)};color:${C.ink2}}
    .sv-rf{flex:none;width:${mm(23)};font-size:${px(6.8)};color:${C.muted}}
    .sv-rb{flex:none;width:${mm(26)};text-align:right;font-size:${px(8)};font-weight:800;color:${SV_COLOR.c}}
    .sv-apply{border:1px solid ${C.rule};border-radius:${mm(3.4)};background:${C.wash};padding:${mm(2.8)} ${mm(4.5)};
      display:flex;align-items:center;gap:${mm(5)}}
    .sv-flow{flex:1;display:flex;align-items:center;gap:${mm(1.4)}}
    .sv-step{flex:1;text-align:center}
    .sv-step b{display:block;font-size:${px(7.6)};font-weight:700}
    .sv-step em{display:block;font-style:normal;font-size:${px(6.4)};color:${C.muted}}
    .sv-arw{color:${C.muted};font-size:${px(10)}}
    .sv-call{flex:none;padding-left:${mm(5)};border-left:1px solid ${C.rule}}
    .sv-call span,.sv-call em{display:block;font-style:normal;font-size:${px(6.6)};color:${C.muted}}
    .sv-call b{font-family:'Plus Jakarta Sans',sans-serif;font-size:${px(15)};font-weight:800;letter-spacing:-.02em;color:${SV_COLOR.c}}
    .sv-keep{list-style:none;display:flex;flex-direction:column;gap:${mm(0.8)}}
    .sv-keep li{font-size:${px(7.2)};color:${C.ink2};line-height:1.5;padding-left:${mm(3.4)};position:relative}
    .sv-keep li::before{content:"";position:absolute;left:${mm(0.5)};top:${mm(1.5)};width:${mm(1.1)};height:${mm(1.1)};border-radius:50%;background:${SV_COLOR.c}}
    .sv-disc{font-size:${px(6.4)};color:${C.muted};line-height:1.55}
    /* 서비스가 많은 상품(THE FIT·온통보장) — 한 장에 다 싣는다 */
    .sv-tight h3{margin-bottom:${mm(1.8)}}
    .sv-tight .sv-cards{gap:${mm(2.2)}}
    .sv-tight .sv-card{padding:${mm(2.4)} ${mm(3.6)}}
    .sv-tight .sv-s{margin-top:${mm(0.8)}}
    .sv-tight .sv-pts{margin-top:${mm(0.5)}}
    .sv-tight .sv-pts li{line-height:1.45}
    .sv-tight .sv-pts li::before{top:${mm(1.2)}}
    .sv-tight .sv-dl{margin-top:${mm(1.2)};padding-top:${mm(1.2)};gap:${mm(0.3)} ${mm(1)}}
    .sv-tight .sv-rows li{padding:${mm(1)} ${mm(3.6)}}
    .sv-tight .sv-apply{padding:${mm(1.6)} ${mm(4.5)}}
    .sv-tight .sv-call b{font-size:${px(13)}}
    .sv-tight .sv-keep{gap:${mm(0.3)}}`;
}

function sheetServices(d) {
    const v = serviceView(d.services);
    // 서비스가 많은 상품(THE FIT·온통보장)은 한 장에 다 실어야 하므로 간격을 좁힌다
    const tight = v.count > 8;
    const big = v.big.map(x => (tight ? Object.assign({}, x, { pts: x.pts.slice(0, 2) }) : x));
    return sheetHead(d.who) + sheetTop(sheetBrandName(), '부가서비스', 'Service') +
      `<div class="body${tight ? ' sv-tight' : ''}" style="gap:${mm(tight ? 3 : 5.5)}${tight ? `;padding-top:${mm(5)}` : ''}">
         ${big.length ? `<div><h3>암·뇌·심장 질환이면<span class="hint">가입한 담보 기준</span></h3>
           <div class="sv-cards"${big.length === 1 ? ' style="grid-template-columns:1fr"' : ''}>${big.map(x => serviceCardHtml(x, 24)).join('')}</div></div>` : ''}
         ${v.rest.map(g => `<div><h3>${g.t}${g.note ? `<span class="hint">${g.note}</span>` : ''}</h3>
           <ul class="sv-rows">${g.items.map(serviceRowHtml).join('')}</ul></div>`).join('')}
         <div><h3>이렇게 신청해요</h3><div class="sv-apply">${serviceFlowHtml()}${servicePhoneHtml(v.phone)}</div></div>
         <div><h3>꼭 알아두세요</h3><ul class="sv-keep">${SERVICE_COPY.keep.map(k => `<li>${k}</li>`).join('')}</ul></div>
         <p class="sv-disc">${SERVICE_COPY.disclaimer}</p>
       </div>` +
      sheetFoot('회사·제휴사가 운영하는 부가서비스 안내', 1, 1);
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { detectSamsungServices, findServiceProduct, SERVICE_COVERS, SERVICES, SERVICE_PRODUCTS, svNorm, serviceView };
}
