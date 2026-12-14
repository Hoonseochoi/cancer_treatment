// 표준알릴의무 5문항 정의 (README 2장 기준 + 표준상품설명서 알릴의무 안내표 문구 반영)
const Q_DEFS = [
  { id: 'Q1', months: 3, title: 'Q1. 최근 3개월 이내', trigger: '진찰 또는 검사(건강검진 포함)를 통하여 질병확정진단, 질병의심소견, 치료, 입원, 수술(제왕절개포함), 투약' },
  { id: 'Q2', months: 3, title: 'Q2. 최근 3개월 이내', trigger: '마약사용하거나 혈압강하제, 신경안정제, 수면제, 각성제, 진통제 등 상시복용' },
  { id: 'Q3', months: 12, title: 'Q3. 최근 1년 이내', trigger: '진찰 또는 검사를 받고, 추가검사(재검사)' },
  { id: 'Q4', months: 60, title: 'Q4. 최근 5년 이내', trigger: '입원, 수술(제왕절개포함), 계속하여 7일이상치료, 계속하여 30일이상 투약' },
  {
    id: 'Q5', months: 60, title: 'Q5. 최근 5년 이내',
    trigger: '10대 질병 확정진단, 치료, 입원, 수술, 투약 · 10대질병: 암, 백혈병, 고혈압, 협심증, 심근경색, 심장판막증, 간경화증, 뇌졸중증, 당뇨병, 에이즈 및 HIV보균, 직장 또는 항문관련질환',
  },
  { id: 'Q6', title: 'Q6. 고지건강체 전용 · 최근 6-10년 이내', trigger: '입원, 수술(제왕절개포함) — 마이핏/마이스타 건강, NEW내돈내삼 보장어카운트1종, NEW마이헬스파트너 등 고지건강체 상품 가입 시에만 해당(표준알릴의무 Q1~Q5와는 별개 제도)' },
];

// 고지건강체 6-10년 입원/수술 고지의 "예외인수" 질환 키워드 (삼성화재 건강고지형 상품 인수기준 참고)
// - 진단명 텍스트에 이 키워드가 포함되면 6-10년 이내 입원/수술이어도 가입거절 대상이 아닐 수 있음.
// - 단, 원문 자료에는 "원인질환/합병증 없는", "1회성", "수술여부", "양안수술&시력정상" 등
//   부가조건이 달려있어 키워드 매칭만으로는 부가조건 충족 여부를 알 수 없다. 따라서 자동으로
//   제외하지 않고 "예외질환(확인필요)" 배지만 붙여 사람이 직접 부가조건을 확인하게 한다.
const DISCLOSURE_EXCEPTIONS = [
  '치과수술', '치질수술', '요실금수술', '코로나19', '유산', '출산',
  '라식', '라섹', '시력교정', '성형수술',
  '위장염', '상기도감염', '편도염', '기관지염', '폐렴', '비염', '부비동염', '충수염',
  '백내장', '골절', '자궁근종', '담낭염', '담석증', 'A형간염', '교통사고', '염좌',
];

// 11대 질병 ICD-10 코드 prefix 매핑 (점 없이 "K291" 형태 기준, README 7-2 보수적 매핑 한계 있음)
// - 키는 표시용 카테고리명일 뿐, 매칭은 "어느 카테고리든 하나라도 해당하면 Q5 대상"이라는
//   boolean 판정에만 쓰인다(matchesDisease11). "암"(C)과 "백혈병"(C91~C95) prefix가 겹치는 것은
//   의도된 것이며 분류 정확도에 영향 없음 — 어느 카테고리로 매칭됐는지는 결과에 노출하지 않는다.
// - "직장 또는 항문관련질환"은 표준상품설명서 알릴의무 안내표 기준으로 무조건 포함되는
//   10대질병 항목으로 반영했다(과거엔 "실손 가입시만"이라는 조건부로 README에 적혀 있었으나,
//   실제 안내표 캡처를 참고해 조건 없는 항목으로 갱신). ICD 코드는 항문/직장 양성질환
//   범위(K60~K64)로 보수적으로 매핑했고, 정확한 코드 범위는 상품/약관별로 다를 수 있다.
const DISEASE_11 = {
  '암': ['C'],
  '백혈병': ['C91', 'C92', 'C93', 'C94', 'C95'],
  '고혈압': ['I10', 'I11', 'I12', 'I13', 'I15'],
  '협심증': ['I20'],
  '심근경색': ['I21', 'I22'],
  '심장판막증': ['I05', 'I06', 'I07', 'I08', 'I34', 'I35', 'I36', 'I37'],
  '간경화증': ['K74', 'K703', 'K717'], // K70.3 알코올성 간경변, K71.7 독성간질환 간경변
  '뇌졸중': ['I60', 'I61', 'I62', 'I63', 'I64'],
  '당뇨병': ['E10', 'E11', 'E12', 'E13', 'E14'],
  '에이즈': ['B20', 'B21', 'B22', 'B23', 'B24'],
  // K63(장의 기타 질환 — 결장 용종 K63.5 등)은 직장·항문이 아니라 뺀다
  '직장또는항문관련질환': ['K60', 'K61', 'K62', 'K64'],
};

// 10대질병 진단명 키워드(공백 제거 후 포함 여부) — 코드 오기재/누락 대비 보조 매칭.
// "직장"은 직장류(N816, 생식기탈출) 같은 오탐이 있어 제외하고 코드 매칭에 맡긴다.
// "암"은 코드 없이 "유방암", "갑상선암"처럼만 적히는 경우가 많아 넣는다(놓치는 쪽이 더 위험).
const DISEASE_11_KEYWORDS = [
  '악성신생물', '암종', '암', '백혈병', '고혈압', '협심증', '심근경색', '판막', '승모판', '대동맥판', '삼첨판', '간경변', '간경화', '중풍',
  '뇌졸중', '뇌경색', '뇌출혈', '당뇨', '에이즈', 'HIV', '치질', '치핵', '치루', '항문',
];

// 간편보험(쉬운고지/3N5유형) "경증상병 예외인수" 진단명 키워드 (간편 예외질환.xlsx 기준,
// 2026-06-26 정리 — 상세 조건은 옵시디언 "간편보험 경증상병 예외인수 기준.md" 참고).
// - Q1(3개월 이내)·Q4(5년 이내)에 해당 진단명이 매칭되면 "간편 예외인수" 태그를 추가로 띄운다(삼성 회원은 규칙을 받아 프리패스와 구분).
// - 실제 인수 여부는 입원기간(15일/14일 등)·수술조건·완전제거 고지 등 부가조건에 따라 갈리므로,
//   이 키워드 매칭은 "간편보험 검토 대상일 수 있다"는 1차 힌트일 뿐 최종 인수가능 여부가 아니다.
const LIGHT_INSURANCE_EXCEPTIONS = [
  '무지외반증', '팔목터널증후군', '결절종', '염좌', '추간판탈출증', '척추협착증', '요통', '척추변형', '척추병증', '어깨병터', '회전근개손상', '족저근막염', '건초염', '힘줄염', '윤활막염', '골절', '외상성 무릎손상', '상과염', '연골손상', '윤활낭염', '인대 및 건손상', '탈구', '비장손상', '눈꺼풀 이상', '눈물길폐쇄', '다래끼', '부비동염', '비염', '사시', '외이도염', '중이염', '코의폴립', '백내장', '녹내장', '군날개', '난청', '메니에르병', '이명', '결막염', '각막염', '미로염', '코피', '기타 망막질환', '시력이상', '원추각막', '황반변성', '망막박리', '요실금', '유산', '자궁외임신', '다태임신', '인공수정', '분만', '제왕절개', '정계정맥류', '잠복고환', '자궁탈출증', '방광류', '직장류', '요로결석', '골반염증성질환', '고환염', '음낭수종', '방광염', '요로감염', '신우신염', '요도염', '전립선염', '자궁경부염', '자궁내막증', '질염', '외음염', '여성형 유방', '치질', '치루', '항문농양', '탈장', '유문협착', '담낭염', '담석증', '충수염', 'A형간염', 'E형간염', '위장염', '위식도역류질환', '소화성궤양', '위염', '하지정맥류', '대장용종', '자궁근종', '자궁폴립', '갑상선결절', '갑상선종', '난소기형종', '난소낭종', '담낭용종', '위용종', '지방종', '성대결절', '후두양성종양', '바르톨린샘 낭종', '임플란트', '치아우식증', '치아파절', '치주염', '치근낭', '치주농양', '치은염', '치근단염', '치수염', '치아결손', '부정교합', '기타 치과질환', '치아흔들림', '치통', '손톱', '발톱질환', '사마귀', '티눈', '상처', '다한증', '액취증', '연조직염', '모발질환', '구내염', '화상', '단순포진', '대상포진', '백선증', '수두', '습진', '피부혈관종', '헤르페스', '아토피', '건선', '두드러기', '백반증', '이감염증', '피부염', '수포성 질환', '구순구개열', '기흉', '폐렴', '편도염', '기관지염', '볼거리-이하선염', '상기도감염', '뇌수막염', '벨마비', '신경통', '쯔쯔가무시병', '갱년기장애', '코로나19', '갑상선기능항진증', '갑상선기능저하증', '갑상선염', '유방이상소견', '골관절염', '전립선비대증', '게실질환', '림프절염', '절단', '결핵', '장폐쇄', '복막염', '타석증', '외상성고막천공', '유방염', '어지럼증', '외상성뇌손상', '장기기증자', '피부양성신생물', '현기증', '항문의 양성신생물', '자궁의 양성신생물', '여성 외부생식기 양성신생물', '남성 외부생식기 양성신생물', '아나필락시스쇼크', '익수', '저체온증', '과로', '수족구',
];

// ───────────────────────── 간편(유병자) 알릴의무 ─────────────────────────
// 출처: 삼성화재 상품 In-Sight 2026년 11월호 "상품별 알릴사항 · 유병자"(12~13쪽), 유병자 5년내 중대질환 질병코드(14쪽),
//       경증상병 프리패스 플랜(15~16쪽). 설계화면·청약서 알릴사항 중 병력 부분만 옮긴 참고용이고, 담보별 추가 질문(간·폐·신장, 치매 등)은 뺐다.

// 질병군: 원문 코드(점 없이) 앞자리 또는 진단명 키워드로 찾는다. AI가 추정한 코드는 쓰지 않고 진단명으로만 본다(app.js matchesSimpleDisease).
const SIMPLE_DISEASES = {
  cancer: {
    label: '암',
    codes: ['C', 'D45', 'D46', 'D471', 'D473', 'D474', 'D475'],
    keywords: ['악성신생물', '암종', '암', '백혈병', '림프종', '골수이형성', '진성적혈구증가증', '골수섬유증'],
  },
  angina: { label: '협심증', codes: ['I20'], keywords: ['협심증'] },
  mi: { label: '심근경색', codes: ['I21', 'I22', 'I23'], keywords: ['심근경색'] },
  stroke: { label: '뇌졸중증', codes: ['I60', 'I61', 'I62', 'I63', 'I64'], keywords: ['뇌졸중', '뇌출혈', '뇌경색', '지주막하출혈', '뇌내출혈', '두개내출혈', '중풍'] },
  valve: {
    label: '심장판막증',
    codes: ['I05', 'I06', 'I07', 'I08', 'I34', 'I35', 'I36', 'I37', 'I38', 'I39', 'T820', 'T826', 'Z952', 'Z953', 'Z954'],
    keywords: ['판막', '승모판', '대동맥판', '삼첨판', '폐동맥판', '심내막염'],
  },
  cirrhosis: { label: '간경화증', codes: ['K74', 'K703', 'K717'], keywords: ['간경화', '간경변'] },
  hypertension: { label: '고혈압', codes: ['I10', 'I11', 'I12', 'I13', 'I15'], keywords: ['고혈압'] },
  diabetes: { label: '당뇨병', codes: ['E10', 'E11', 'E12', 'E13', 'E14'], keywords: ['당뇨'] },
  dyslipidemia: { label: '이상지질혈증', codes: ['E78'], keywords: ['고지혈', '이상지질', '고콜레스테롤', '고중성지방', '고트리글리세리드'] },
  cerebrovascular: {
    label: '뇌혈관질환',
    codes: ['I60', 'I61', 'I62', 'I63', 'I64', 'I65', 'I66', 'I67', 'I68', 'I69'],
    keywords: ['뇌혈관', '뇌졸중', '뇌출혈', '뇌경색', '지주막하출혈', '뇌내출혈', '두개내출혈', '뇌동맥', '대뇌동맥', '중풍'],
  },
  ischemic: { label: '허혈성심장질환', codes: ['I20', 'I21', 'I22', 'I23', 'I24', 'I25'], keywords: ['협심증', '심근경색', '허혈성심'] },
};

const SIMPLE_MAJOR5 = ['cancer', 'angina', 'mi', 'stroke', 'valve'];
const SIMPLE_MAJOR6 = [...SIMPLE_MAJOR5, 'cirrhosis'];

// 질문 종류(kind) — 판정은 app.js evaluateSimpleQuestion
//  recent3m : 3개월 이내 입원/수술 필요소견·추가검사 필요소견·질병확정진단·질병의심소견 (투약·정기처방은 묻지 않는다)
//  admitSurgery : N년 이내 입원·수술(제왕절개 포함)
//  disease : 그 질병으로 진단·입원·수술 (투약만은 묻지 않지만 진단이 포함되므로 그 병이 있으면 걸린다)
//  diseaseAny : 그 질병으로 진단·입원·수술·투약·치료
//  diseaseHeavy : 그 질병으로 입원·수술·치료(7일 이상)·투약(30일 이상) — 진단만 받은 것은 안 걸린다
const simpleQ = {
  recent3m: () => ({ kind: 'recent3m', months: 3, label: '3개월 이내', text: '진찰 또는 검사(건강검진 포함)를 통하여 입원/수술 필요소견, 추가검사(재검사) 필요소견, 질병확정진단, 질병의심소견' }),
  admitSurgery: years => ({ kind: 'admitSurgery', months: years * 12, label: `${years}년 이내`, text: '입원, 수술(제왕절개 포함)' }),
  major5: (years = 5) => ({ kind: 'disease', months: years * 12, diseases: SIMPLE_MAJOR5, label: `${years}년 이내`, text: '5대질병 진단, 입원, 수술 · 암, 협심증, 심근경색, 뇌졸중증(뇌출혈·뇌경색), 심장판막증' }),
  major6: () => ({ kind: 'disease', months: 60, diseases: SIMPLE_MAJOR6, label: '5년 이내', text: '6대질병 진단, 입원, 수술 · 5대질병 + 간경화증' }),
  diabetes: () => ({ kind: 'diseaseAny', months: 60, diseases: ['diabetes'], label: '5년 이내', text: '당뇨병으로 진단, 입원, 수술, 투약, 치료' }),
  htnDiabetes: () => ({ kind: 'diseaseAny', months: 60, diseases: ['hypertension', 'diabetes'], label: '5년 이내', text: '고혈압 또는 당뇨병으로 진단, 입원, 수술, 투약, 치료' }),
  dyslipidemia: () => ({ kind: 'diseaseHeavy', months: 60, diseases: ['dyslipidemia'], label: '5년 이내', text: '이상지질혈증(고지혈증 포함)으로 입원, 수술, 치료(7일 이상), 투약(30일 이상)' }),
  cerebroIschemic: () => ({ kind: 'diseaseAny', months: 60, diseases: ['cerebrovascular', 'ischemic'], label: '5년 이내', text: '뇌혈관 또는 허혈성심장질환으로 진단, 입원, 수술, 치료(7일 이상), 투약(30일 이상)' }),
};

// 상품(알릴사항 유형). nRange가 있으면 "3.N.5"처럼 N(입원·수술 묻는 햇수)을 고를 수 있는 상품이다.
// strictExtra: 고지 기준이 얼마나 까다로운지 견줄 때 N년에 더하는 값(추가 질병 질문 1개당 +2, 6대질병 +1, 5대질병을 1년만 물으면 -1).
//   보통 고지가 까다로울수록(건강한 사람만 받을수록) 보험료가 낮다 — 실제 보험료 순서는 설계로 확인해야 한다.
const SIMPLE_PRODUCTS = [
  { id: 'refresh-3n5', name: '새로고침', code: '315~355', nRange: [1, 5], build: n => [simpleQ.recent3m(), simpleQ.admitSurgery(n), simpleQ.major5()], strictExtra: 0 },
  { id: 'silsok2', name: '실속라이프 2종', code: '315~365', nRange: [1, 6], build: n => [simpleQ.recent3m(), simpleQ.admitSurgery(n), simpleQ.major5()], strictExtra: 0 },
  { id: 'thefit1680', name: 'THE FIT 1680', code: '305~365', isNew: true, nRange: [0, 6], build: n => [simpleQ.recent3m(), ...(n ? [simpleQ.admitSurgery(n)] : []), simpleQ.major5()], strictExtra: 0 },
  { id: 'gogo3655', name: '3655 고고 새로고침', code: '3.6.5 + 당뇨', n: 6, build: () => [simpleQ.recent3m(), simpleQ.admitSurgery(6), simpleQ.major5(), simpleQ.diabetes()], strictExtra: 2 },
  { id: 'refresh3105', name: '3.10.5 새로고침', code: '3.10.5', n: 10, build: () => [simpleQ.recent3m(), simpleQ.admitSurgery(10), simpleQ.major5()], strictExtra: 0 },
  { id: 'refresh3115', name: '311-5 새로고침', code: '311-5', n: 1, noUwGuide: true, build: () => [simpleQ.recent3m(), simpleQ.admitSurgery(1), simpleQ.major5(1)], strictExtra: -1 },
  { id: 'dangdang-gd', name: '365 당당 새로고침 100세 (고,당)', code: '3.6.5 + 고·당', n: 6, build: () => [simpleQ.recent3m(), simpleQ.admitSurgery(6), simpleQ.major6(), simpleQ.htnDiabetes()], strictExtra: 3 },
  { id: 'dangdang-dj', name: '365 당당 새로고침 100세 (당,지)', code: '3.6.5 + 당·지', n: 6, build: () => [simpleQ.recent3m(), simpleQ.admitSurgery(6), simpleQ.major6(), simpleQ.diabetes(), simpleQ.dyslipidemia()], strictExtra: 5 },
  {
    id: 'dangdang-all', name: '365 당당 (고,당,지,뇌,심) · THE FIT 당당한 1680', code: '3.6.5 + 고·당·지·뇌·심', isNew: true, n: 6,
    build: () => [simpleQ.recent3m(), simpleQ.admitSurgery(6), simpleQ.major6(), simpleQ.htnDiabetes(), simpleQ.dyslipidemia(), simpleQ.cerebroIschemic()],
    strictExtra: 7,
  },
];

// 경증상병 프리패스 대상 병 목록과 간편보험 U/W가이드(삼성화재 대외비)는 이 공개 파일에 두지 않는다.
// 로그인한 삼성 회원(삼성 가입제안서를 분석한 적 있는 회원·승인 회원)에게만 서버(Edge Function disclosure-rules)가
// DB(disclosure_uw_rules)에서 내려주고, access.js가 아래 두 값에 채운다. 비어 있으면 간편 탭은 잠긴다.
// 로컬 테스트는 저장소에 올리지 않는 disclosure/private/uw_rules.json을 읽는다.
let SIMPLE_FREEPASS_DISEASES = [];
let SIMPLE_UW_GUIDE = [];
let SIMPLE_FREEPASS_NOT = [];   // 이 말이 든 병명은 목록 낱말이 들어 있어도 경증 프리패스가 아니다
let SIMPLE_UW_COMMON = {};      // { anyDiagnosis: {label, conditions[]}, notes: [] } — 심사 공통 기준
let HEALTH_UW_NOTES = [];       // 건강보험(표준체) 인수 참고 [{ id, name, keywords, codes, not, lines[] }]

// 온[ON]통보장은 355-5 / 365-5 / 365-6 고당지뇌심 유형을 고를 수 있다 — 같은 알릴사항이라 결과 안내에만 덧붙인다.
const SIMPLE_NOTES = [
  '온[ON]통보장은 3.5.5 · 3.6.5 · 365 고당지뇌심 유형으로도 가입할 수 있어요',
  '간·폐·신장 통합/약물치료비, 치매 담보는 따로 묻는 질문이 있어요(설계 화면에서 확인)',
];

if (typeof module !== 'undefined') {
  module.exports = { Q_DEFS, DISEASE_11, DISEASE_11_KEYWORDS, DISCLOSURE_EXCEPTIONS, LIGHT_INSURANCE_EXCEPTIONS, SIMPLE_DISEASES, SIMPLE_PRODUCTS, SIMPLE_NOTES, SIMPLE_FREEPASS_DISEASES, SIMPLE_UW_GUIDE, SIMPLE_FREEPASS_NOT, SIMPLE_UW_COMMON, HEALTH_UW_NOTES };
}
