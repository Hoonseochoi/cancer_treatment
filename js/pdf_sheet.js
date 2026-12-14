// ─────────────────────────────────────────────────────────────
// PDF 전용 지면
//
// 화면을 찍어 A4에 욱여넣으면 본문이 4.6pt로 눌린다(약관 깨알글씨가 8pt).
// 화면 레이아웃은 1280px 폭을 전제로 짜여 있는데 A4 본문은 188mm이라,
// 1px이 0.147mm로 줄어들기 때문이다. 폭을 좁히면 글자는 커지지만 한 장에
// 담기는 양도 같이 줄어 결국 넘친다.
//
// 그래서 인쇄는 화면과 따로 그린다. A4 실제 치수(210×297mm)를 1240×1754px
// 좌표계로 두고, 활자를 pt로 지정한다. 1mm = 5.905px, 10pt = 20.8px.
// 이 파일이 만드는 것은 화면에 붙지 않는다 — 오프스크린에서 그려 캡처만 한다.
// ─────────────────────────────────────────────────────────────

const SHEET_W = 1240;
const SHEET_H = Math.round(SHEET_W * 297 / 210);   // 1754
const MM = SHEET_W / 210;                          // 5.905 px/mm
const PT = 0.3528 * MM;                            // 2.083 px/pt
const px = pt => (pt * PT).toFixed(1) + 'px';
const mm = v => (v * MM).toFixed(1) + 'px';

const SHEET_COLOR = {
    blue: '#003CDC', cyan: '#00B0E0',
    ink: '#0F1626', ink2: '#4B5768', muted: '#8D97A8',
    rule: '#E4E8F0', rule2: '#F0F3F8', wash: '#F7F9FD',
    gold: '#A8874B', goldSoft: '#FAF6EE',
    cancer: '#D64535', cancerSoft: '#FDF2F0',
    surgery: '#0E8C93', surgerySoft: '#EDF8F8',
    brain: '#2D6FB8', brainSoft: '#EFF5FC',
    heart: '#C2436B', heartSoft: '#FCF0F4'
};

// 보험사별 머리띠 색·이름. 지면 구성은 같고 머리띠·강조색·회사명만 바뀐다.
const SHEET_BRAND = {
    samsung: { name: '삼성화재', blue: '#003CDC' },
    meritz: { name: '메리츠화재', blue: '#E60000' }
};
function sheetBrand() {
    const k = (typeof window !== 'undefined' && window.__insurerKey) || 'samsung';
    return SHEET_BRAND[k] || SHEET_BRAND.samsung;
}
function sheetBrandName() { return sheetBrand().name; }
function sheetIsMeritz() { return typeof window !== 'undefined' && window.__insurerKey === 'meritz'; }

function sheetCss() {
    const C = Object.assign({}, SHEET_COLOR, { blue: sheetBrand().blue });
    return `
    *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
    .sheet{width:${SHEET_W}px;height:${SHEET_H}px;background:#fff;color:${C.ink};
      font-family:'Noto Sans KR','Plus Jakarta Sans',sans-serif;
      display:flex;flex-direction:column;overflow:hidden;position:relative}
    .num{font-family:'Plus Jakarta Sans','Outfit',sans-serif;font-variant-numeric:tabular-nums}

    .hd{height:${mm(16)};flex:none;background:${C.blue};color:#fff;
      display:flex;align-items:center;justify-content:space-between;padding:0 ${mm(14)}}
    .hd .mark{display:block;height:${mm(9)};width:auto}
    .hd .who{font-size:${px(8)};font-weight:500;opacity:.8}

    .top{padding:${mm(11)} ${mm(14)} 0;flex:none;display:flex;
      align-items:flex-end;justify-content:space-between;gap:${mm(8)}}
    h2{font-size:${px(19)};font-weight:800;letter-spacing:-.04em;line-height:1.18}
    h2 span{color:var(--ac)}
    .kind{font-family:'Plus Jakarta Sans',sans-serif;font-size:${px(8)};font-weight:700;
      letter-spacing:.16em;color:${C.muted};text-transform:uppercase;padding-bottom:${mm(1.5)}}

    .body{padding:${mm(7)} ${mm(14)} 0;flex:1 1 auto;min-height:0;
      display:flex;flex-direction:column;gap:${mm(6)}}
    h3{font-size:${px(10.5)};font-weight:700;letter-spacing:-.02em;
      display:flex;align-items:center;gap:${mm(2.5)};margin-bottom:${mm(3)}}
    h3::before{content:"";width:${mm(1.4)};height:${mm(1.4)};border-radius:50%;
      background:var(--ac);flex:none}
    h3 .hint{font-size:${px(7.5)};font-weight:400;color:${C.muted};margin-left:auto;letter-spacing:0}

    .meta{margin:${mm(6)} ${mm(14)} 0;border-radius:${mm(3.6)};background:${C.wash};
      display:flex;overflow:hidden;border:1px solid ${C.rule}}
    .meta .m{padding:${mm(3.2)} ${mm(5)};flex:1}
    .meta .m + .m{border-left:1px solid ${C.rule}}
    .meta .fee{background:${C.blue};color:#fff;flex:none;min-width:${mm(52)};
      text-align:right;border-left:0}
    .meta .k{font-size:${px(7)};font-weight:600;color:${C.muted};
      letter-spacing:.06em;margin-bottom:${mm(0.8)}}
    .meta .fee .k{color:rgba(255,255,255,.66)}
    .meta .v{font-size:${px(9.5)};font-weight:600;line-height:1.35}
    .meta .fee .v{font-family:'Plus Jakarta Sans',sans-serif;font-size:${px(15)};
      font-weight:800;letter-spacing:-.04em;color:#fff}
    .meta .fee .v small{font-size:${px(9)};font-weight:600;opacity:.82}

    .cov{margin:${mm(7)} ${mm(14)} 0;padding:${mm(4)} ${mm(5)} ${mm(3.4)};
      border-radius:${mm(3.6)};background:${C.wash};border:1px solid ${C.rule}}
    .cov-hd{display:flex;align-items:baseline;gap:${mm(3)};margin-bottom:${mm(3)}}
    .cov-hd .t{font-size:${px(9)};font-weight:700;letter-spacing:-.02em}
    .cov-hd .n{font-size:${px(7)};font-weight:600;color:${C.muted};margin-left:auto}
    .cov ul{list-style:none;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));
      gap:${mm(1.2)} ${mm(6)}}
    .cov li{display:flex;align-items:baseline;justify-content:space-between;gap:${mm(2)};
      font-size:${px(7.5)};color:${C.ink2};padding:${mm(0.9)} 0;border-bottom:1px dotted ${C.rule}}
    .cov li b{flex:none;font-weight:800;color:${C.ink};letter-spacing:-.03em}
    .cov li.off,.cov li.off b{color:${C.muted}}

    .cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${mm(3.4)}}
    .cards.c4{grid-template-columns:repeat(4,minmax(0,1fr));gap:${mm(3.2)}}
    .card{border-radius:${mm(3.6)};padding:${mm(4.2)} ${mm(4.5)} ${mm(3.8)};
      background:#fff;border:1px solid ${C.rule};display:flex;flex-direction:column;
      box-shadow:0 1px 2px rgba(15,22,38,.04),0 4px 10px rgba(15,22,38,.05)}
    .card.lead{background:var(--acs);border-color:transparent}
    .card.off{background:${C.wash};border-style:dashed;box-shadow:none}
    .card .chd{display:flex;align-items:flex-start;justify-content:space-between;gap:${mm(2)}}
    .card .ico{width:${mm(13)};height:${mm(13)};object-fit:contain;margin:${mm(-1)} 0 ${mm(1.5)} ${mm(-1.2)}}
    .card .v{font-family:'Plus Jakarta Sans',sans-serif;font-size:${px(13)};font-weight:800;
      letter-spacing:-.045em;line-height:1.02;color:var(--ac);font-variant-numeric:tabular-nums}
    .card.off .v{color:${C.muted};font-weight:700}
    .card .nm{font-size:${px(8)};font-weight:600;line-height:1.35;margin-top:${mm(1.4)};
      letter-spacing:-.015em}
    .scp{display:inline-block;font-style:normal;font-size:${px(5.6)};font-weight:800;line-height:1;padding:${mm(.6)} ${mm(.9)} ${mm(.4)};
      border-radius:${mm(.8)};white-space:nowrap;color:#475569;background:#E3EAF3;flex:none}
    .scp.f-b{color:#4F46E5;background:#EEF0FE}
    .scp.f-h{color:#D6336C;background:#FDF0F5}
    .card .splt{display:flex;flex-wrap:wrap;gap:${mm(.8)} ${mm(2)};margin-top:${mm(1.2)};font-size:${px(6.6)};font-weight:800;
      font-variant-numeric:tabular-nums;color:${C.ink}}
    .card .splt span{display:inline-flex;align-items:center;gap:${mm(.8)}}
    .card .splt{padding-top:${mm(1.2)};border-top:1px solid ${C.rule2}}
    .card .splt .cap{font-size:${px(6)};font-weight:700;color:${C.muted}}
    .card .sub{font-size:${px(6.5)};color:${C.muted};margin-top:${mm(1)};line-height:1.5}

    /* 글자가 아래로 밀리던 건 태그 문제가 아니라 캡처 전체의 기준선 측정 오류였다
       (style.css 'html2canvas 글자 기준선 보정'). 여기서는 높이만 고정한다. */
    .cyc{display:block;flex:none;height:${mm(4.2)};line-height:${mm(4.2)};
      font-size:${px(6)};font-weight:700;padding:0 ${mm(1.9)};border-radius:999px;
      margin-bottom:${mm(1.6)};background:${C.rule2};color:${C.ink2};white-space:nowrap}
    .cyc .t{font-style:normal}
    /* 암 9장(3×3) — 한 장에 들어가도록 아이콘·여백을 줄인다 */
    .cards.c9{gap:${mm(2.8)}}
    .cards.tight{gap:${mm(2.4)}}
    .cards.tight .card{padding:${mm(3)} ${mm(4)} ${mm(2.2)}}
    .cards.tight .src{margin-top:${mm(1.2)};padding-top:${mm(1.2)}}
    .cards.tight .splt{margin-top:${mm(.8)};padding-top:${mm(.8)}}
    .cards.c9 .card{padding:${mm(3.2)} ${mm(4)} ${mm(2.8)}}
    .cards.c9 .ico{width:${mm(9.5)};height:${mm(9.5)};margin-bottom:${mm(1)}}
    .cards.c9 .src{margin-top:${mm(1.4)};padding-top:${mm(1.4)}}
    .cyc.ev{background:${C.gold};color:#fff}
    .cyc.yr{background:var(--ac);color:#fff}
    .cyc.on{background:transparent;color:${C.muted};box-shadow:inset 0 0 0 1px ${C.rule}}
    .cyc.mix{background:${C.ink};color:#fff}

    .xtra{margin-top:${mm(1.4)};padding:${mm(1)} ${mm(1.6)};border:1px dashed ${C.rule};border-radius:${mm(1.6)};
      font-size:${px(6)};line-height:1.45;color:${C.muted}}
    .xtra b{color:${C.ink2};font-weight:700;margin-right:${mm(1)}}
    .src{margin-top:${mm(2)};padding-top:${mm(2)};border-top:1px solid ${C.rule2};
      font-size:${px(7)};line-height:1.5;color:${C.ink2}}
    .src .row{display:flex;align-items:baseline;gap:${mm(2)};padding:${mm(0.7)} 0}
    .src .row + .row{border-top:1px dotted ${C.rule2}}
    .src .n2 .bgy{color:#003CDC;font-weight:800}
    .src .n2{flex:1;min-width:0;overflow:hidden;white-space:nowrap}
    .src .a2{flex:none;font-family:'Plus Jakarta Sans',sans-serif;font-weight:700;
      color:${C.ink};letter-spacing:-.02em;white-space:nowrap}
    .src .c2{flex:none;font-size:${px(6)};font-weight:700;color:${C.muted};
      min-width:${mm(9)};text-align:right}

    table{width:100%;border-collapse:separate;border-spacing:0;font-size:${px(8.5)};
      border:1px solid ${C.rule};border-radius:${mm(3.6)};overflow:hidden}
    th{background:${C.wash};font-size:${px(7.5)};font-weight:600;color:${C.ink2};
      padding:${mm(2.2)} ${mm(3)};text-align:center;border-bottom:1px solid ${C.rule}}
    th + th{border-left:1px solid ${C.rule}}
    th span{display:block;font-weight:400;font-size:${px(6.5)};color:${C.muted}}
    td{padding:${mm(2.2)} ${mm(3)};text-align:right;border-bottom:1px solid ${C.rule2};
      font-family:'Plus Jakarta Sans',sans-serif;font-weight:700;color:${C.ink};
      letter-spacing:-.02em;white-space:nowrap;font-variant-numeric:tabular-nums}
    td + td{border-left:1px solid ${C.rule2}}
    tr:last-child td{border-bottom:0}
    td.lbl{text-align:left;font-family:'Noto Sans KR',sans-serif;font-weight:600;
      color:${C.ink2};background:${C.wash};font-size:${px(8)};letter-spacing:-.01em}
    td.z{color:${C.muted};font-weight:500}
    td small{display:block;font-size:${px(6.5)};color:${C.muted};font-weight:400;
      margin-top:${mm(0.5)};letter-spacing:0}

    .span{display:flex;align-items:center;gap:${mm(4)};padding:${mm(3.2)} ${mm(5)};
      border-radius:${mm(3.6)};background:${C.goldSoft};
      border:1px solid rgba(168,135,75,.28);margin-bottom:${mm(3)}}
    .span .path{flex:1;display:flex;align-items:center;gap:${mm(2.5)};flex-wrap:wrap}
    .span .st{font-size:${px(8)};font-weight:700;color:${C.gold};white-space:nowrap}
    .span .sep{color:${C.gold};opacity:.45;font-size:${px(7)}}
    .span .tail{font-size:${px(7.5)};color:${C.ink2};margin-left:${mm(2)}}
    .span .hosp{font-size:${px(8)};font-weight:700;white-space:nowrap;
      padding-left:${mm(4)};border-left:1px solid rgba(168,135,75,.3)}
    .span .hosp em{font-style:normal;color:${C.gold}}

    /* 보장 범위 — 상자 속 상자 */
    .sc-outer{border:1px solid ${C.blue};border-radius:${mm(3.6)};background:${sheetIsMeritz() ? '#FDF5F5' : '#F4F8FD'};
      padding:0 0 ${mm(1.4)}}
    .sc-outer.off{border-color:${C.rule};background:${C.wash}}
    .sc-top{display:flex;align-items:baseline;gap:${mm(2.5)};padding:${mm(1.8)} ${mm(4.5)};
      border-bottom:1px solid ${sheetIsMeritz() ? 'rgba(230,0,0,.16)' : 'rgba(0,60,220,.16)'}}
    .sc-top .t{font-size:${px(9)};font-weight:800;color:${C.blue};letter-spacing:-.02em}
    .sc-top em{font-style:normal;font-size:${px(7)};color:${C.muted}}
    .sc-top b{margin-left:auto;font-family:'Plus Jakarta Sans',sans-serif;font-size:${px(12)};
      font-weight:800;color:${C.blue};letter-spacing:-.03em;white-space:nowrap}
    .sc-outer.off .sc-top .t,.sc-outer.off .sc-top b{color:${C.muted}}
    .sc-cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));
      gap:${mm(3)};padding:${mm(2)} ${mm(4.5)} 0}
    .sc-cap{font-size:${px(7)};font-weight:700;color:${C.muted};margin-bottom:${mm(1.2)}}
    .sc-lv{border:1px solid ${C.rule};border-radius:${mm(2.6)};padding:${mm(1.4)} ${mm(2.4)};background:#fff}
    .sc-lv .sc-lv{margin-top:${mm(1.1)}}
    .sc-side.b .sc-lv{border-color:rgba(45,111,184,.35);background:rgba(45,111,184,.05)}
    .sc-side.h .sc-lv{border-color:rgba(194,67,107,.35);background:rgba(194,67,107,.045)}
    .sc-lv.off{border-style:dashed;background:transparent}
    .sc-l{display:flex;align-items:baseline;gap:${mm(1.6)}}
    .sc-l .n{font-size:${px(8)};font-weight:700}
    .sc-l em{font-style:normal;font-size:${px(6.5)};color:${C.muted}}
    .sc-l b{margin-left:auto;font-family:'Plus Jakarta Sans',sans-serif;font-size:${px(8.5)};
      font-weight:800;letter-spacing:-.02em;white-space:nowrap}
    .sc-lv.off .sc-l .n,.sc-lv.off .sc-l b{color:${C.muted};font-weight:600}
    .sc-sib{display:flex;align-items:baseline;gap:${mm(1.6)};margin-top:${mm(1.1)};
      padding:${mm(1.6)} ${mm(2.4)};border:1px dashed ${C.rule};border-radius:${mm(2.6)};font-size:${px(8)}}
    .sc-sib .n{font-weight:700;flex:none}
    .sc-sib em{font-style:normal;font-size:${px(6.5)};color:${C.muted};flex:1;min-width:0;
      overflow:hidden;white-space:nowrap}
    .sc-sib b{margin-left:auto;font-family:'Plus Jakarta Sans',sans-serif;font-weight:800;
      font-size:${px(8.5)};white-space:nowrap}
    .sc-sib.off,.sc-sib.off b{color:${C.muted};font-weight:600}

    .pair{display:grid;grid-template-columns:1fr 1fr;gap:${mm(3.2)}}
    .col{border-radius:${mm(3.6)};overflow:hidden;border:1px solid ${C.rule}}
    .col .ch{padding:${mm(3)} ${mm(4.5)};display:flex;align-items:baseline;
      justify-content:space-between;gap:${mm(2)}}
    .col.b .ch{background:${C.brainSoft}}
    .col.h .ch{background:${C.heartSoft}}
    .col.b .ch .t{color:${C.brain}}
    .col.h .ch .t{color:${C.heart}}
    .col .ch .t{font-size:${px(8.5)};font-weight:700;letter-spacing:-.015em}
    .col .ch .v{font-family:'Plus Jakarta Sans',sans-serif;font-size:${px(12.5)};
      font-weight:800;letter-spacing:-.045em;font-variant-numeric:tabular-nums}
    .col ul{list-style:none;padding:${mm(3)} ${mm(4.5)} ${mm(3.5)};
      font-size:${px(8.5)};color:${C.ink2};line-height:2}
    .col li{display:flex;justify-content:space-between;gap:${mm(2)};
      border-bottom:1px solid ${C.rule2};padding:${mm(0.8)} 0}
    .col li:last-child{border-bottom:0}
    .col li b{font-family:'Plus Jakarta Sans',sans-serif;font-weight:700;color:${C.ink};
      letter-spacing:-.02em}
    .col li em{font-style:normal;color:${C.muted};font-size:${px(7)}}
    .col li.off,.col li.off b{color:${C.muted};font-weight:500}

    .mini{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:${mm(2.2)}}
    .mini .m{border:1px solid ${C.rule};border-radius:${mm(2.6)};
      padding:${mm(2.4)} ${mm(3)};display:flex;justify-content:space-between;
      align-items:baseline;gap:${mm(2)}}
    .mini .n3{flex:1;min-width:0;overflow:hidden;white-space:nowrap;
      font-size:${px(7)};color:${C.ink2}}
    .mini .a3{flex:none;font-family:'Plus Jakarta Sans',sans-serif;font-size:${px(8.5)};
      font-weight:800;letter-spacing:-.035em;white-space:nowrap}

    .case{border-radius:${mm(5)};overflow:hidden;border:1px solid ${C.rule}}
    .case .ch{padding:${mm(2.8)} ${mm(5)};font-size:${px(8.5)};font-weight:700;
      color:#fff;background:var(--ac);display:flex;justify-content:space-between;
      align-items:baseline;gap:${mm(3)};letter-spacing:-.015em}
    .case .ch em{font-style:normal;font-size:${px(7)};font-weight:400;color:rgba(255,255,255,.82)}
    .flow{display:flex;align-items:stretch;padding:${mm(4)} ${mm(5)};background:var(--acs)}
    .flow .step{flex:1;text-align:center;padding:0 ${mm(1)}}
    .flow .step .s{font-size:${px(7)};font-weight:600;color:${C.ink2};margin-bottom:${mm(1.4)}}
    .flow .step .a{font-family:'Plus Jakarta Sans',sans-serif;font-size:${px(11.5)};
      font-weight:800;letter-spacing:-.045em;font-variant-numeric:tabular-nums}
    .flow .step .d{font-size:${px(6.5)};color:${C.muted};margin-top:${mm(1)};line-height:1.4}
    .flow .arw{flex:none;width:${mm(5)};display:flex;align-items:center;justify-content:center;
      color:var(--ac);font-size:${px(9)};font-weight:700;padding-bottom:${mm(3.5)};opacity:.45}
    .flow .sum{flex:none;padding-left:${mm(5)};margin-left:${mm(3)};text-align:right;
      display:flex;flex-direction:column;justify-content:center;min-width:${mm(32)};
      border-left:2px solid var(--ac)}
    .flow .sum .s{font-size:${px(7)};font-weight:700;color:var(--ac);margin-bottom:${mm(1.2)}}
    .flow .sum .a{font-family:'Plus Jakarta Sans',sans-serif;font-size:${px(16)};
      font-weight:800;letter-spacing:-.05em;color:var(--ac);font-variant-numeric:tabular-nums}

    .ft{flex:none;margin:0 ${mm(14)};padding:${mm(3.5)} 0 ${mm(9)};
      border-top:1px solid ${C.rule};display:flex;justify-content:space-between;
      align-items:center;gap:${mm(6)}}
    .ft .src2{font-size:${px(7)};color:${C.muted}}
    .pg{font-family:'Plus Jakarta Sans',sans-serif;font-size:${px(8)};font-weight:700;
      color:${C.muted};flex:none;font-variant-numeric:tabular-nums}
    .pg b{color:${C.blue}}
  `;
}

// ── 지면 한 장을 캡처한다 ──
// 화면에 붙이지 않는다. 왼쪽 밖에 세워 두고 찍은 뒤 바로 걷어낸다.
async function renderSheetCanvas(innerHtml, accent, accentSoft) {
    const host = document.createElement('div');
    host.setAttribute('style',
        `position:fixed;left:-99999px;top:0;width:${SHEET_W}px;height:${SHEET_H}px;` +
        'z-index:-1;pointer-events:none');
    host.innerHTML =
        `<style>${sheetCss()}${typeof caregiverSheetCss === 'function' ? caregiverSheetCss() : ''}${typeof servicesSheetCss === 'function' ? servicesSheetCss() : ''}</style>` +
        `<div class="sheet" style="--ac:${accent};--acs:${accentSoft}">${innerHtml}</div>`;
    document.body.appendChild(host);
    try {
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        return await html2canvas(host.querySelector('.sheet'), {
            scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false,
            width: SHEET_W, height: SHEET_H, windowWidth: SHEET_W, windowHeight: SHEET_H
        });
    } finally {
        host.remove();
    }
}

function sheetHead(who) {
    // 띠 왼쪽 로고 — 색 띠 위라 흰 글자 로고(logo_light.png)를 쓴다
    return `<div class="hd"><img class="mark" src="logo_light.png?v=2" alt="SURINSUR">` +
           `<span class="who">스마트가입제안서${who ? ' · ' + who : ''}</span></div>`;
}

function sheetTop(title, accentWord, kind) {
    return `<div class="top"><h2>${title} <span>${accentWord}</span></h2>` +
           `<span class="kind">${kind}</span></div>`;
}

function sheetFoot(note, no, total) {
    return `<div class="ft"><span class="src2">${note}</span>` +
           `<span class="pg"><b>${String(no).padStart(2, '0')}</b> / ${String(total).padStart(2, '0')}</span></div>`;
}

// ── 공통 조각 ──
const sFmt = n => (typeof formatKoAmount === 'function' ? formatKoAmount(n) : String(n));
const sClip = (t, n) => (typeof clipName === 'function' ? clipName(t, n)
    : String(t || '').slice(0, n));

function covBlock(list, label) {
    if (!list || !list.length) return '';
    const li = list.slice(0, 15).map(x =>
        `<li class="${x.v ? '' : 'off'}"><span>${sClip(x.nm, 24)}</span>` +
        `<b>${x.v ? sFmt(x.v) : '미가입'}</b></li>`).join('');
    return `<div class="cov">
      <div class="cov-hd"><span class="t">가입한 담보 쉽게보기</span>
        <span class="n">${label} ${list.length}개</span></div>
      <ul>${li}</ul></div>`;
}

function cardBlock(c, maxRows) {
    const rows = (c.rows || []).filter(r => r.v > 0).slice(0, maxRows || 3).map(r =>
        `<div class="row">${r.sc ? `<i class="scp f-${r.sc.f}">${r.sc.k}</i>` : ''}<span class="n2">${r.sc ? sClip(r.n.replace(/^종합병원\s?/, '').replace(/\(중환자실\)/, '').replace(/\s?치료비$/, ''), 9) : sClip(r.n, 14).replace(/비급여/g, '<b class="bgy">비급여</b>')}</span>` +
        `<span class="a2">${r.vMax > r.v ? sFmt(r.v).replace(/원$/, '') + '~' + sFmt(r.vMax) : sFmt(r.v)}</span>` +
        `<span class="c2">${r.c || ''}</span></div>`).join('');
    return `<div class="card${c.lead ? ' lead' : ''}${c.v > 0 ? '' : ' off'}">
      <div class="chd">${c.icon ? `<img class="ico" src="${c.icon}" alt="">` : '<span></span>'}
        ${c.cyc ? `<span class="cyc ${c.cycCls || 'yr'}"><i class="t">${c.cyc}</i></span>` : ''}</div>
      <div class="v">${c.v > 0 ? (c.vMax > c.v ? sFmt(c.v).replace(/원$/, '') + '~' + sFmt(c.vMax) : sFmt(c.v)) : '0원'}</div>
      <div class="nm">${sClip(c.nm, 16)}</div>
      ${rows ? `<div class="src">${rows}</div>` : (c.sub ? `<div class="sub">${c.sub}</div>` : '')}
      ${c.v > 0 && (c.split || []).length > 1 ? `<div class="splt"><b class="cap">합계</b>${c.split.map(x =>
          `<span><i class="scp f-${x.f}">${x.k.replace('그 밖의 순환계', '그 밖')}</i>${sFmt(x.v)}</span>`).join('')}</div>` : ''}
      ${(c.extra || []).length ? `<div class="xtra"><b>약물 종류에 따라 따로</b> ${c.extra.map(x =>
          `${sClip(x.n, 12)} ${sFmt(x.v).replace(/원$/, '')}`).join(' · ')}</div>` : ''}
    </div>`;
}

function caseBlock(title, desc, steps, accent) {
    if (!steps || steps.length < 2) return '';
    const tot = steps.reduce((n, x) => n + x.a, 0);
    return `<div class="case"${accent ? ` style="--ac:${accent.c};--acs:${accent.s}"` : ''}>
      <div class="ch"><span>${title}</span><em>${desc}</em></div>
      <div class="flow">
        ${steps.map((x, i) => (i ? '<div class="arw">→</div>' : '') +
          `<div class="step"><div class="s">${x.s}</div>` +
          `<div class="a">${sFmt(x.a)}</div><div class="d">${x.d || ''}</div></div>`).join('')}
        <div class="sum"><div class="s">합계</div><div class="a">${sFmt(tot)}</div></div>
      </div></div>`;
}

// ── 02 한장요약 ──
function sheetSummary(d) {
    // 간병 담보가 있으면 상황별 한 줄(간병인 지원 장의 카드를 줄인 것)
    const cgCells = (d.caregiver && typeof caregiverSummaryCells === 'function')
        ? caregiverSummaryCells(d.caregiver) : [];
    const row = (lbl, cells) =>
        `<tr><td class="lbl">${lbl}</td>${cells.map(c =>
            `<td class="${c.v ? '' : 'z'}">${c.v ? sFmt(c.v) : '0원'}` +
            `${c.s ? `<small>${c.s}</small>` : ''}</td>`).join('')}</tr>`;
    const s = d.summary;
    return sheetHead(d.who) + sheetTop(sheetBrandName(), '한장요약', 'Summary') +
    `<div class="meta">
       <div class="m"><div class="k">상품</div><div class="v">${sClip(d.product, 22)}</div></div>
       <div class="m"><div class="k">피보험자</div><div class="v">${d.person || '—'}</div></div>
       <div class="m"><div class="k">분석 담보</div><div class="v">${d.total}개</div></div>
       <div class="m fee"><div class="k">월 보험료</div>
         <div class="v">${d.premium ? d.premium.toLocaleString('ko-KR') : '—'}<small>원</small></div></div>
     </div>
     <div class="body" style="gap:${mm(4.5)}">
       ${d.hasCancer ? `<div><h3>암 보장<span class="hint">${d.hasYusam
           ? '갑상선암 · 기타피부암도 같은 금액으로' : '진단부터 치료까지'}</span></h3>
         <table><tr><th style="width:20%"></th><th>진단<span>최초 1회</span></th>
           <th>수술<span>매회</span></th><th>항암약물<span>연간 1회</span></th>
           <th>항암방사선<span>연간 1회</span></th></tr>
           ${row('일반암', [{ v: s.cancerDx },
               { v: s.cancerSx, s: s.cancerSxMax > s.cancerSx ? `최대 ${sFmt(s.cancerSxMax)}` : '' },
               { v: s.cancerDrug }, { v: s.cancerRad }])}
           ${d.hasYusam ? row('갑상선암 · 기타피부암',
               [{ v: d.yusam.dx }, { v: d.yusam.sx }, { v: d.yusam.drug }, { v: d.yusam.rad }]) : ''}
         </table></div>` : ''}
       ${s._hasCirc ? `<div><h3>뇌 · 심장 보장<span class="hint">범위가 넓은 담보 기준</span></h3>
         <table><tr><th style="width:20%"></th><th>진단</th><th>치료 · 수술</th>
           <th>중환자실</th><th>재활</th></tr>
           ${row('뇌 계열', [{ v: s.brainDx }, { v: s.circTreat }, { v: s.icu }, { v: s.rehab, s: s.rehabSub }])}
           ${row('심장 계열', [{ v: s.heartDx }, { v: s.circTreat }, { v: s.icu }, { v: s.rehab, s: s.rehabSub }])}
         </table></div>` : ''}
       ${cgCells.length ? `<div><h3>간병<span class="hint">입원하면 이렇게 · 자세한 내용은 간병인 지원 장</span></h3>
         <table><tr>${cgCells.map(c => `<th>${c.h}</th>`).join('')}</tr>
           <tr>${cgCells.map(c => `<td>${c.v}${c.s ? `<small>${c.s}</small>` : ''}</td>`).join('')}</tr>
         </table></div>` : ''}
       ${d.etc && d.etc.length ? `<div><h3>입원 · 기타<span class="hint">그 밖에 가입한 담보</span></h3>
         <table><tr>${d.etc.slice(0,5).map(x => `<th>${sClip(x.nm, 10)}</th>`).join('')}</tr>
           <tr>${d.etc.slice(0,5).map(x => `<td>${sFmt(x.v)}</td>`).join('')}</tr></table></div>` : ''}
       ${(d.topSurg || []).length ? `<div><h3>다빈도 수술<span class="hint">담보가 겹쳐 지급되는 합계</span></h3>
         <table><tr>${(d.topSurg || []).slice(0, 6).map(x =>
             `<th>${sClip(x.nm, 9)}</th>`).join('')}</tr>
           <tr>${(d.topSurg || []).slice(0, 6).map(x =>
             `<td>${sFmt(x.v)}${x.g ? `<small>${x.g}</small>` : ''}</td>`).join('')}</tr>
         </table></div>` : ''}
     </div>` +
    sheetFoot(`${sheetBrandName()} 가입제안서 기준 · 0원은 미가입`, 2, 5);
}

// 암 카드 9장 고정 배치 — 1단 표적·면역·다빈치 / 2단 양성자·중입자·세기조절 / 3단 수술·약물·방사선.
// 금액순으로 늘어놓으면 제안서마다 자리가 바뀌어 설명 동선이 흔들린다.
// 가입하지 않은 카드도 자리를 지키고 '0원'으로 비워 둔다.
const CANCER_GRID = [
    '표적항암약물치료비', '면역항암약물치료비', '다빈치로봇수술비',
    '양성자방사선치료비', '중입자방사선치료비', '세기조절방사선치료비',
    '암수술비', '항암약물치료비', '항암방사선치료비'
];
function cancerGrid(cards) {
    const list = cards || [];
    return CANCER_GRID.map(nm => list.find(c => c.nm === nm) || {
        nm, v: 0, rows: [], cyc: '',
        icon: (typeof getSheetIcon === 'function') ? getSheetIcon(nm) : ''
    });
}

// ── 03 암 ──
// 통합치료비를 지급표 줄마다 나눠 적으니 카드 내역이 4~5줄이 됐다. 3줄에서 자르면
// 다빈치 카드의 질병 수술비·1~5종 줄이 빠져 합계가 안 맞는다(실측: 고은서님).
// 암 지면은 바닥글까지 여유가 있어 9장이면 5줄, 그보다 많으면 4줄까지 싣는다
// (실측: 11장 4줄 1,586px · 9장 5줄 1,544px < 바닥글 1,654px).
function cancerRowCap(cards) { return (cards || []).length > 9 ? 4 : 5; }

function sheetCancer(d) {
    return sheetHead(d.who) + sheetTop(sheetBrandName(), '암 치료비', 'Cancer') +
        covBlock(d.cancerCov, '암 관련') +
        `<div class="body">
           <div><h3>치료비<span class="hint">어느 담보에서 얼마가 나오는지</span></h3>
             <div class="cards c9">${cancerGrid(d.cancerCards).map(c => cardBlock(c, cancerRowCap(d.cancerCards))).join('')}</div></div>
         </div>` +
        sheetFoot(`${sheetBrandName()} 가입제안서 기준 · 0원은 미가입`, 3, 5);
}

// ── 04 수술비 ──
function sheetSurgery(d) {
    const mini = (d.miniSurg || []).slice(0, 12).map(x =>
        `<div class="m"><span class="n3">${sClip(x.nm, 11)}</span>` +
        `<span class="a3">${sFmt(x.v)}</span></div>`).join('');
    return sheetHead(d.who) + sheetTop(sheetBrandName(), '수술비', 'Surgery') +
        covBlock(d.surgCov, '수술비') +
        `<div class="body">
           <div><h3>다빈도 수술<span class="hint">어느 담보에서 얼마가 나오는지</span></h3>
             <div class="cards">${(d.surgCards || []).slice(0, 6).map(c => cardBlock(c)).join('')}</div></div>
           ${mini ? `<div><h3>그 밖의 수술<span class="hint">가입금액 기준 검토 가능액</span></h3>
             <div class="mini">${mini}</div></div>` : ''}
         </div>` +
        sheetFoot(sheetIsMeritz() ? '메리츠화재 가입제안서 기준 · 종 구분은 1-5종 수술분류표 기준'
                                  : '삼성화재 가입제안서 기준 · 종 구분은 별표16 · 별표17', 4, 5);
}

// 보장 범위 — 치료비가 가장 넓고(특정순환계질환 41개 질환군) 진단비는 그 안쪽의 좁은 범위다.
// 상자를 겹쳐 그려 포함관계를 보인다(뇌출혈 ⊂ 뇌졸중 ⊂ 뇌혈관질환 ⊂ 특정순환계질환).
function scopeBlock(d) {
    const lv = list => list.reduceRight((inner, x) => `
        <div class="sc-lv${x.v ? '' : ' off'}">
          <div class="sc-l"><span class="n">${sClip(x.nm, 10)}</span><em>${x.kcd || ''}</em>
            <b>${x.v ? sFmt(x.v) : '미가입'}</b></div>${inner}</div>`, '');
    const brain = (d.brainDx || []);
    const heart = (d.heartDx || []);
    const nest = heart.filter(x => /허혈성심장질환|급성심근경색/.test(x.nm));
    const sib = heart.filter(x => !/허혈성심장질환|급성심근경색/.test(x.nm)).map(x =>
        `<div class="sc-sib${x.v ? '' : ' off'}"><span class="n">${sClip(x.nm, 10)}</span>` +
        `<em>${x.kcd || ''}</em><b>${x.v ? sFmt(x.v) : '미가입'}</b></div>`).join('');
    return `
      <div class="sc-outer${d.scopeOuter > 0 ? '' : ' off'}">
        <div class="sc-top"><span class="t">특정순환계질환 ${d.hasTong ? '통합치료비' : '치료비'}</span>
          <em>${d.mz ? '특정순환계질환 분류표 전체' : 'I00~I99 · 41개 질환군 전체'}${d.hasTong
              ? ' · 검사 ▸ 약물 ▸ 치료 ▸ 수술 ▸ 재활 전 과정 · 모든 종합병원' : ''}</em>
          <b>${d.scopeOuter > 0 ? sFmt(d.scopeOuter) : '미가입'}</b></div>
        <div class="sc-cols">
          <div class="sc-side b"><div class="sc-cap">뇌 계열 진단비</div>${lv(brain)}</div>
          <div class="sc-side h"><div class="sc-cap">심장 계열 진단비</div>${lv(nest)}${sib}</div>
        </div>
      </div>`;
}

// ── 05 뇌·심장 ──
// 삼성 카드가 5장 이상이고 질환별 금액 줄까지 붙으면 사례 상자를 실을 자리가 없다(실측: 사례가 2px로 눌림)
function circHeavy(d) {
    const cards = d.circCards || [];
    return cards.length > 4 && cards.some(c => (c.split || []).length > 1);
}
function sheetCirc(d) {
    // 머리 금액은 한 번 진단받을 때의 최대치(circDxBest) — 목록 합계가 아니다.
    const col = (cls, label, list, tot) => {
        return `<div class="col ${cls}">
          <div class="ch"><span class="t">${label}</span>
            <span class="v">${tot ? sFmt(tot) : '미가입'}</span></div>
          <ul>${list.map(x => `<li class="${x.v ? '' : 'off'}"><span>${sClip(x.nm, 14)}` +
            `${x.kcd ? ` <em>${x.kcd}</em>` : ''}</span>` +
            `<b>${x.v ? sFmt(x.v) : '미가입'}</b></li>`).join('')}</ul></div>`;
    };
    return sheetHead(d.who) + sheetTop(sheetBrandName(), '뇌·심장 보장', 'Cerebro · Cardio') +
        covBlock(d.circCov, '뇌·심장') +
        `<div class="body">
           <!-- 검사▸약물▸치료▸수술▸재활 띠는 보장 범위 상자 머리줄로 옮겼다 (한 장 유지) -->
           <div><h3>보장 범위<span class="hint">바깥 상자일수록 넓은 보장</span></h3>
             ${scopeBlock(d)}</div>
           <div><h3>치료비<span class="hint">어느 담보에서 얼마가 나오는지</span></h3>
             <div class="cards${circHeavy(d) ? ' tight' : ''}">${(d.mz ? (d.circCards || []).filter((c, i) => i < 4 || c.v > 0) : (d.circCards || []))
                 .slice(0, 6).map(c => cardBlock(c)).join('')}</div></div>
           ${d.mz || circHeavy(d) ? '' /* 치료비 카드가 꽉 차면 사례까지 실을 때 한 장을 넘는다 */
               : caseBlock('사례로 보는 보장', d.circCaseDesc, d.circCase,
               { c: SHEET_COLOR.heart, s: SHEET_COLOR.heartSoft })}
         </div>` +
        sheetFoot(`${sheetBrandName()} 가입제안서 기준`, 5, 5);
}

// ── 지면에 쓸 값을 한곳에서 모은다 ──
// 화면 렌더러들이 이미 계산해 둔 것을 그대로 쓴다. 같은 숫자를 두 번 구하면
// 화면과 인쇄가 어긋나기 시작한다.
function buildSheetData(results, meta, customerName) {
    const R = results || [];
    const M = meta || {};
    const val = r => (r ? parseKoAmount(r.amount) : 0);
    const findAll = re => R.filter(r => r && re.test((r.name || '').replace(/\s+/g, '')));
    const sum = re => findAll(re).reduce((n, r) => n + val(r), 0);

    const d = {
        who: customerName && customerName !== '고객' ? customerName + '님' : '',
        product: M.productName || '',
        person: [M.age ? M.age + '세' : '', M.gender || '', M.job || ''].filter(Boolean).join(' · '),
        premium: M.premium || 0,
        total: R.length
    };

    // ── 암 ──
    // 메리츠는 메리츠 사전(analyzer.js)으로 — 화면 카드와 같은 계산
    d.mz = sheetIsMeritz();
    const sm = d.mz
        ? (typeof calculateHierarchicalSummary === 'function' ? calculateHierarchicalSummary(R) : new Map())
        : (typeof calculateHierarchicalSummarySamsung === 'function') ? calculateHierarchicalSummarySamsung(R) : new Map();
    const CYC = { '최초1회': ['최초 1회', 'on'], '연간1회': ['연간 1회', 'yr'],
                  '매회': ['매회', 'ev'], '일당': ['1일당', ''] };
    const ORDER = ['최초1회', '연간1회', '매회', '일당'];
    const usedSrc = new Map();
    d.cancerCards = [...sm.entries()].map(([nm, g]) => {
        const bySrc = new Map();
        const cyc = {};
        const extra = [];   // 메리츠 표적 「종류 개수」 담보 — 합계와 떼어 따로 적는다
        (g.items || []).forEach(it => {
            if (it.tierExtra) {
                const s0 = (it.source || '').trim();
                if (!extra.some(x => x.src === s0)) extra.push({ src: s0, v: parseKoAmount(it.amount),
                    n: (typeof meritzShortName === 'function') ? meritzShortName(s0) : s0 });
                if (s0 && !usedSrc.has(s0)) usedSrc.set(s0, 0);
                return;
            }
            // 카드 금액(totalMin)에 들어가지 않는 유사암·특정암 전용 담보는 내역에서도 뺀다.
            // 화면 카드는 이미 거르고 있었는데 인쇄본만 600만원 줄이 남아 합이 안 맞았다(실측).
            if (isYusamOrSpecificAmOnlyText((it.source || '') + '|' + (it.name || ''))) return;
            const s = (it.source || '').trim();
            if (s) {
                // 삼성 통합치료비는 지급표 줄마다 나눠 적는다 — 화면 카드와 같은 기준
                const line = !d.mz && typeof samsungBundleLine === 'function' ? samsungBundleLine(it) : null;
                const k = line ? line.n : s;
                if (!bySrc.has(k)) bySrc.set(k, { v: 0, vMax: 0, c: (line && line.cycle) || it.cycle || '' });
                bySrc.get(k).v += parseKoAmount(it.amount);
                bySrc.get(k).vMax += parseKoAmount(it.maxAmount || it.amount);
                // '수술비 계열'은 묶음 이름일 뿐 제안서 담보가 아니므로 담보 목록에는 싣지 않는다
                if (!it.surgeryTier) {
                    if (!usedSrc.has(s)) usedSrc.set(s, 0);
                    usedSrc.set(s, usedSrc.get(s) + parseKoAmount(it.amount));
                }
            }
            if (it.cycle) cyc[it.cycle] = (cyc[it.cycle] || 0) + parseKoAmount(it.amount);
        });
        const keys = ORDER.filter(k => cyc[k] > 0);
        return {
            // 술기에 따라 1~5종 3종~5종이 갈리는 카드는 범위로 보인다. 최솟값만 찍으면
            // 내역에 5종 2,000만원이 보이는데 카드는 330만원이라 설명이 안 된다(실측).
            nm, v: g.totalMin || 0, vMax: g.totalMax || 0, yusam: g.yusamMin || 0,
            icon: (typeof getSheetIcon === 'function') ? getSheetIcon(nm) : '',
            cyc: keys.length === 1 ? CYC[keys[0]][0]
               : keys.length > 1 ? keys.map(k => k.replace(/1회|간/g, '')).join('+') : '',
            cycCls: keys.length === 1 ? CYC[keys[0]][1] : (keys.length > 1 ? 'mix' : 'yr'),
            extra,
            // 지면은 카드당 4~5줄만 싣는다 — 큰 금액부터 적어 잘려도 작은 줄이 빠지게
            rows: [...bySrc.entries()].map(([n, o]) =>
                ({ n: (d.mz && typeof meritzShortName === 'function') ? meritzShortName(n) : n,
                   v: o.v, vMax: o.vMax, c: o.c ? CYC[o.c][0].replace(' 1회', '') : '' }))
                .sort((a, b) => (b.vMax || b.v) - (a.vMax || a.v))
        };
    }).sort((a, b) => b.v - a.v);
    // 금액은 제안서에 적힌 가입금액을 쓴다. 카드마다 쓰인 금액을 더해 두면 한 담보가
    // 여러 카드에 걸쳐 1억원 담보가 '3억 1,000만원'으로 찍혔다(실측). 화면 목록과 같은 기준이다.
    d.cancerCov = [...usedSrc.keys()].map(nm => {
        const hit = R.find(r => r && (r.name || '').trim() === nm);
        return { nm, v: hit ? val(hit) : 0 };
    });

    // 암 한 번 진단받을 때 받는 금액.
    //  · 유사암 전용 진단비는 뺀다 — 카드와 같은 일반암 기준. 유사암 5종 중 1종만 섞여
    //    5,000만원이 6,000만원으로 나왔다(실측).
    //  · 통합암(전이 포함)진단비는 부위별로 11개가 따로 붙지만 진단된 부위 하나만 나온다.
    //    전부 더해 5억원이 찍혔다(실측) — 부위별 담보는 가장 큰 하나만 센다.
    //  · 이름에 '뇌'가 든다고 거르면 '뇌암' 부위 담보까지 빠진다. 뇌심 담보는 kind로 거른다.
    const cancerDx = R.filter(r => r && r.kind !== 'circulatory' && /진단비/.test(r.name || '') &&
        /암/.test(r.name || '') && !/치매|간병|납입|상해|골절|화상/.test(r.name || '') &&
        !isYusamOrSpecificAmOnlyText(r.name));
    const isSiteDx = r => /통합암/.test((r.name || '').replace(/\s+/g, ''));
    const dxSum = cancerDx.filter(r => !isSiteDx(r)).reduce((n, r) => n + val(r), 0) +
        Math.max(0, ...cancerDx.filter(isSiteDx).map(val));
    // 칸마다 이름으로 고른다. 금액순 1위를 '수술'로 쓰면 표적항암이 수술 칸에 앉고,
    // 느슨하게 고르면 '다빈치로봇수술비'가 암수술비 자리를 차지한다(실측).
    // 제 이름을 먼저 찾고, 없을 때만 비슷한 것으로 물러선다.
    const pickCard = (exact, loose) =>
        d.cancerCards.find(c => exact.test(c.nm)) ||
        (loose ? d.cancerCards.find(c => loose.test(c.nm)) : null) ||
        { v: 0, nm: '' };
    const topCard = pickCard(/^암\s*수술비/, /수술비/);
    const drug = pickCard(/^항암약물|^표적항암/, /표적|면역|항암약물/);
    const rad = pickCard(/^항암방사선/, /방사선/);
    d.cancerCase = [
        dxSum > 0 && { s: '진단', a: dxSum, d: '진단비 합계' },
        topCard.v > 0 && { s: '수술', a: topCard.v, d: sClip(topCard.nm, 8) },
        drug.v > 0 && { s: '항암약물', a: drug.v, d: '연 1회 한도' }
    ].filter(Boolean);
    d.cancerCaseDesc = '암 진단 후 수술 · 항암치료';
    // ── 갑상선암 · 기타피부암 ──
    // 비통치·비특치는 이 둘을 「암 … 포함」으로 적어 일반암과 같은 금액을 준다.
    // 한장요약에 한 줄 더해 일반암과 나란히 보여준다(제자리암·경계성종양은 포함 범위가 아님).
    const yusamDxList = R.filter(r => r && /유사암\s*진단비/.test(r.name || '') &&
        /기타피부암|갑상선암/.test(r.name || '')).map(val);
    d.yusam = {
        // 진단은 한 번에 하나만 받는다 — 둘 중 큰 쪽
        dx: Math.max(0, ...yusamDxList),
        // 칸마다 일반암과 같은 카드를 봐야 비교가 된다(수술=topCard, 약물=drug, 방사선=rad)
        sx: topCard.yusam || 0,
        drug: drug.yusam || 0,
        rad: rad.yusam || 0
    };
    d.hasYusam = Object.values(d.yusam).some(v => v > 0);
    // 암 담보가 하나도 없으면 한장요약에서 암 표를 뺀다 — 0원만 늘어선 표가 '암이 잡힌' 것처럼 보였다.
    d.hasCancer = dxSum > 0 || d.cancerCards.length > 0;

    // ── 수술비 ──
    if (typeof buildSurgeryPolicy === 'function' && typeof SURGERY_DATA !== 'undefined') {
        const sp = buildSurgeryPolicy(R);
        if (sp) {
            d.surgCov = (sp._raw || []).map(r => ({ nm: (r.name || '').trim(), v: val(r) }))
                .filter(x => x.nm).sort((a, b) => b.v - a.v);
            const calc = SURGERY_DATA.map(s => {
                const cs = s.variants.map(v => ({ v, r: calcSurgeryVariant(sp, s, v) }));
                const tot = cs.map(c => c.r.total);
                const hi = Math.max(...tot);
                const g = groupVariantsByAmount(cs)[0];
                return { s, hi, rows: g ? g.rows.filter(x => x.on) : [] };
            }).filter(x => x.hi > 0);
            d.surgCards = calc.filter(x => x.s.hot).sort((a, b) => a.s.hot - b.s.hot)
                .slice(0, 6).map(x => ({
                    nm: x.s.name, v: x.hi, lead: x.s.hot === 1,
                    cyc: '수술 1회', cycCls: 'yr',
                    rows: x.rows.slice(0, 3).map(r => ({ n: r.k, v: r.v,
                        c: (typeof SURG_CYC_SHORT !== 'undefined' && SURG_CYC_SHORT[r.c]) || '' }))
                }));
            d.miniSurg = calc.filter(x => !x.s.hot).sort((a, b) => b.hi - a.hi)
                .slice(0, 12).map(x => ({ nm: x.s.name, v: x.hi }));
            d.topSurg = calc.filter(x => x.s.hot).sort((a, b) => a.s.hot - b.s.hot)
                .slice(0, 6).map(x => ({ nm: x.s.name, v: x.hi }));
        }
    }

    // ── 뇌·심장 ──
    if (typeof buildCirculatoryPolicy === 'function' && typeof CIRCULATORY_DATA !== 'undefined') {
        const cp = buildCirculatoryPolicy(R);
        if (cp) {
            d.circCov = (cp._raw || []).map(r => ({ nm: (r.name || '').trim(), v: val(r) }))
                .filter(x => x.nm).sort((a, b) => b.v - a.v);
            d.hasTong = !!cp.통합;
            // 보장 범위 바깥 상자 금액 — 통합치료비면 가입금액, 아니면 특정치료비Ⅲ 금액
            d.scopeOuter = cp.통합 ? cp.통합.amount : (cp.치료비 || 0);
            const dxOf = list => list.map(x => ({ nm: x.k, kcd: x.kcd, v: cp.dx[x.k] || 0 }));
            d.brainDx = dxOf(CIRCULATORY_DATA.DX.filter(x => /뇌/.test(x.k)));
            d.heartDx = dxOf(CIRCULATORY_DATA.DX.filter(x => !/뇌/.test(x.k)));
            const jF = cp.통합 ? CIRCULATORY_DATA.JOURNEY.flatMap(g => g.items) : [];
            const jV = k => {
                if (!cp.통합) return 0;
                const it = jF.find(x => x.n.startsWith(k));
                return it ? (cp.통합.type === 'std' ? it.std : it.stdL) || 0 : 0;
            };
            const mk = (nm, v, rows, o) => Object.assign({ nm, v, rows }, o || {});
            // 카드 목록은 화면과 같은 함수에서 받는다 — 삼성은 samsungCircActs가 담보마다
            // 나오는 질환(순환계·허혈성·급성심근·뇌경색…)을 달아 한 질환 기준 금액을 정한다.
            d.circCards = (cp.mz ? meritzCircActs(cp) : (cp.acts || [])).map(a => mk(a.nm, a.v, a.rows,
                { lead: a.lead, cyc: (a.cyc || '').replace(/^연 1회$/, '연간 1회'), cycCls: a.badge != null ? a.badge : 'yr',
                  sub: a.sub, split: a.split }));
            const hDx = Math.max(...d.heartDx.map(x => x.v), 0);
            // 수술 담보가 없어도 사례는 만든다. 혈전용해·혈전제거만 가입한 제안서가
            // 흔한데, 그 경우에도 "진단 → 치료" 흐름은 보여줄 값어치가 있다.
            const op = cp.mz ? (cp.surgTreat.수술 || 0)
                : cp.통합 ? (cp.통합.type === 'std' ? 2000 : 1000) : (cp.surgTreat.수술 || 0);
            const lyse = cp.surgTreat.혈전용해 || 0;
            const remove = cp.surgTreat.혈전제거 || 0;
            if (op > 0) {
                d.circCase = [
                    hDx > 0 && { s: '진단', a: hDx, d: '심장 계열' },
                    { s: '수술', a: op, d: cp.통합 ? '통합치료비' : '특정치료비' },
                    (cp.중환자실 > 0) && { s: '중환자실', a: cp.중환자실, d: '연 1회' },
                    { s: '재수술', a: op, d: '수술은 매회 보장' }
                ].filter(Boolean);
                d.circCaseDesc = '심장질환 수술 후 1년 뒤 재발로 재수술';
            } else {
                d.circCase = [
                    hDx > 0 && { s: '진단', a: hDx, d: '심장 계열' },
                    lyse > 0 && { s: '혈전용해', a: lyse, d: '연 1회' },
                    remove > 0 && { s: '혈전제거', a: remove, d: '연 1회' },
                    (cp.중환자실 > 0) && { s: '중환자실', a: cp.중환자실, d: '연 1회' }
                ].filter(Boolean);
                d.circCaseDesc = '급성심근경색으로 혈전 치료를 받은 경우';
            }

            // 한 번 진단받을 때의 최대치 — 서로 겹치지 않는 심장 담보를 더하지 않는다.
            const dxBest = circDxBest(cp.dx);
            d.brainBest = dxBest.brain;
            d.heartBest = dxBest.heart;
            d.summary = {
                brainDx: dxBest.brain,
                heartDx: dxBest.heart,
                _hasCirc: true,
                circTreat: cp.treatBest || 0, icu: cp.중환자실 || 0,
                rehab: cp.mz ? (cp.통합 ? meritzSuntongValue(cp.통합.amount, '전문재활') : 0) : jV('전문재활'),
                rehabSub: cp.mz && cp.통합 ? '1일당' : ''
            };
        }
    }
    // ── 간병인 지원 ──
    d.caregiver = (typeof buildCaregiverPolicy === 'function') ? buildCaregiverPolicy(R) : null;
    d.hasHomeCare = !!M.hasHomeCareService;
    // ── 부가서비스 ──
    d.services = M.services || null;
    d.hasWaiver = !!M.hasWaiver;
    d.summary = Object.assign({
        cancerDx: dxSum,
        cancerSx: topCard.v,
        cancerSxMax: topCard.vMax || 0,
        cancerDrug: drug.v,
        cancerRad: rad.v,
        brainDx: 0, heartDx: 0, circTreat: 0, icu: 0, rehab: 0
    }, d.summary || {});
    // 어느 장에도 실리지 않는 담보 — 입원일당·통원 같은 것들
    const shown = new Set([...(d.cancerCov || []), ...(d.surgCov || []), ...(d.circCov || [])]
        .map(x => x.nm));
    // 간병 담보는 간병인 지면에서 따로 다룬다. 여기 섞이면 간병인지원 가입금액 '5천원'이
    // 만원 단위로 읽혀 5,000만원으로 찍혔다(실측: 최현숙님 제안서).
    d.etc = R.filter(r => r && r.name && r.kind !== 'caregiver' && !shown.has(r.name.trim()) && val(r) > 0 &&
            /일당|통원|입원|간병/.test(r.name) &&
            !/진단비/.test(r.name))
        .map(r => ({ nm: r.name.trim(), v: val(r) }))
        .sort((a, b) => b.v - a.v).slice(0, 5);
    return d;
}

// 치료 종류별 아이콘 — 화면 카드와 같은 그림을 쓴다
function getSheetIcon(name) {
    const M = {
        '표적항암약물치료비': typeof ICON_A_B64 !== 'undefined' ? ICON_A_B64 : '',
        '면역항암약물치료비': typeof ICON_B_B64 !== 'undefined' ? ICON_B_B64 : '',
        '양성자방사선치료비': typeof ICON_C_B64 !== 'undefined' ? ICON_C_B64 : '',
        '암수술비': typeof ICON_D_B64 !== 'undefined' ? ICON_D_B64 : '',
        '다빈치로봇수술비': typeof ICON_E_B64 !== 'undefined' ? ICON_E_B64 : '',
        '항암약물치료비': typeof ICON_F_B64 !== 'undefined' ? ICON_F_B64 : '',
        '항암방사선치료비': typeof ICON_G_B64 !== 'undefined' ? ICON_G_B64 : '',
        '중입자방사선치료비': typeof ICON_H_B64 !== 'undefined' ? ICON_H_B64 : '',
        '세기조절방사선치료비': typeof ICON_I_B64 !== 'undefined' ? ICON_I_B64 : ''
    };
    return M[name] || (typeof ICON_A_B64 !== 'undefined' ? ICON_A_B64 : '');
}

// ── 지면 다섯 장을 순서대로 그린다 ──
// 표지는 기존 renderCoverCanvas가 맡고, 나머지 넷은 이 파일이 그린다.
async function renderSheetPages(results, meta, customerName) {
    const d = buildSheetData(results, meta, customerName);
    const C = SHEET_COLOR;
    const pages = [];
    pages.push({ html: sheetSummary(d), ac: sheetBrand().blue, acs: d.mz ? '#FDEEEE' : '#EDF2FE' });
    if ((d.cancerCards || []).length) {
        pages.push({ html: sheetCancer(d), ac: C.cancer, acs: C.cancerSoft });
    }
    if ((d.surgCards || []).length) {
        pages.push({ html: sheetSurgery(d), ac: C.surgery, acs: C.surgerySoft });
    }
    if ((d.circCards || []).some(c => c.v > 0)) {
        pages.push({ html: sheetCirc(d), ac: C.brain, acs: C.brainSoft });
    }
    if (d.caregiver && typeof sheetCaregiver === 'function') {
        pages.push({ html: sheetCaregiver(d), ac: CG_COLOR.c, acs: CG_COLOR.s });
    }
    if (d.services && typeof sheetServices === 'function') {
        pages.push({ html: sheetServices(d), ac: SV_COLOR.c, acs: SV_COLOR.s });
    }
    // 쪽 번호는 실제로 실린 지면 수로 매긴다. 고정값(02/05 …)이라 지면이 빠지거나
    // 늘면 번호가 어긋났다. 표지가 01이다.
    const total = pages.length + 1;
    const pad = n => String(n).padStart(2, '0');
    pages.forEach((p, i) => {
        p.html = p.html.replace(/<span class="pg"><b>\d+<\/b> \/ \d+<\/span>/,
            `<span class="pg"><b>${pad(i + 2)}</b> / ${pad(total)}</span>`);
    });
    const out = [];
    for (const p of pages) out.push(await renderSheetCanvas(p.html, p.ac, p.acs));
    return out;
}
