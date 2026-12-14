// 부가서비스 판정 테스트 — 실행: node test/services.test.js
const assert = require('assert');
const { detectSamsungServices: detect } = require('../js/services.js');
const on = o => { const r = detect(o); return r ? r.on : []; };
const P = '무배당 삼성화재 ';
const covs = (...n) => n.map(x => `[건강]${x}\n1,000만원`).join('\n');

// THE FIT 1640 — 모든 담보 + 12만원이면 관절 병원동행(온통보장 전용)만 빼고 전부
const full = covs('암 진단비(유사암 제외)', '특정 간·폐·신장질환 통합치료비(표준형, 연간1억원한도)', '치매 진단비Ⅱ(경증이상:CDR1점이상)',
    '질병 입원 간병인 지원(1일이상)(요양병원 제외)', '항암 중입자방사선 치료비');
assert.deepStrictEqual(on({ productName: P + '건강보험 THE FIT 1640(2610.1)(납입면제)', premium: 120000, text: full }).sort(),
    ['comp3', 'compO', 'care3', 'careO', 'careM', 'vou3', 'vouO', 'vouD', 'grav', 'sugar', 'light', 'gene', 'compD', 'ion'].sort());

// 보험료 조건 — 9만원이면 건강관리는 슈가핏만, 4만원이면 중입자 상담도 빠진다
const a = on({ productName: P + '건강보험 THE FIT 1640(2610.1)', premium: 90000, text: full });
assert.ok(a.includes('sugar') && !a.includes('grav') && !a.includes('light') && a.includes('ion'));
assert.ok(!on({ productName: P + '건강보험 THE FIT 1640(2610.1)', premium: 40000, text: full }).includes('ion'));

// 유사암·통원일당만으로는 3대질환 서비스 대상이 아니다
assert.deepStrictEqual(on({ productName: P + '간편보험 새로고침(2607.5)(자동갱신형) 1종', premium: 50000,
    text: covs('유사암 진단비', '암 직접치료 통원일당', '질병 수술비') }), []);
assert.deepStrictEqual(on({ productName: P + '간편보험 새로고침(2607.5)(자동갱신형) 1종', premium: 50000,
    text: covs('뇌혈관질환 진단비(1년50%)') }), ['comp3']);

// 311·5 새로고침·모르는 상품은 없음
assert.strictEqual(detect({ productName: P + '간편보험 311·5 새로고침(2607.5)(자동갱신형)', premium: 90000, text: full }), null);
assert.strictEqual(detect({ productName: P + '치아보험', premium: 90000, text: full }), null);
// 담보명이 줄바꿈으로 끊겨도 찾는다
assert.deepStrictEqual(on({ productName: P + '건강보험 보장어카운트', premium: 30000, text: '[건강]암 진단\n비(유사암\n제외)\n1,000만원' }), ['comp3']);
console.log('PASS: 부가서비스 — 상품·담보·보험료 조건');
