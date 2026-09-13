/**
 * criteria.js — เกณฑ์การจัดชั้นความเหมาะสมที่ดินสำหรับปลูก "อ้อย"
 * อ้างอิงกรอบการประเมินของกรมพัฒนาที่ดิน (LDD Land Suitability, FAO Framework)
 * ============================================================================
 *
 * ชั้นความเหมาะสม (Land Suitability Class):
 *   S1 = เหมาะสมสูง        (Highly suitable)     — ไม่มีข้อจำกัด/มีน้อยมาก
 *   S2 = เหมาะสมปานกลาง    (Moderately suitable) — มีข้อจำกัดบ้าง ผลผลิตลดลงเล็กน้อย
 *   S3 = เหมาะสมเล็กน้อย   (Marginally suitable) — ข้อจำกัดมาก ต้องลงทุนปรับปรุงสูง
 *   N  = ไม่เหมาะสม        (Not suitable)        — ข้อจำกัดรุนแรง ไม่ควรปลูก
 *
 * วิธีจัดชั้นรวม = "ปัจจัยจำกัดที่รุนแรงที่สุด" (most-limiting factor / law of the minimum)
 *   ตามหลักการของกรมพัฒนาที่ดิน คือชั้นรวม = ชั้นของปัจจัยที่แย่ที่สุด
 *
 * ── ที่มาของค่าเกณฑ์ (ดู REFERENCES ท้ายไฟล์) ────────────────────────────────
 *  [LDD-FRAME] กรอบ/โครงสร้าง Land-Use Requirement (t,m,o,s,n,r,f,x,z) และค่าพิสัย
 *              อ้างจากตารางระดับความเหมาะสมของคุณภาพที่ดินในห้องสมุดกรมพัฒนาที่ดิน
 *              (พืชไร่ กรอบเดียวกันทุกพืช) — e-library LDD เล่ม bib10144f
 *  [LDD-CHEM]  ค่าจัดระดับสมบัติทางเคมีดิน (pH, OM, P, K, EC) เป็นมาตรฐาน LDD
 *              ที่ใช้ร่วมกันทุกพืช (ตารางข้อจำกัดสมบัติทางเคมี)
 *
 * ⚠️ ต้องยืนยันก่อนส่งจริง:
 *   1) ค่าพิสัย "เฉพาะอ้อย" ให้ตรวจกับ "ตารางระดับความเหมาะสมของคุณภาพที่ดิน
 *      สำหรับอ้อย" ของ LDD โดยตรง (หรือขอจากอาจารย์ที่ปรึกษา) แล้วแทนค่าในไฟล์นี้
 *   2) เกณฑ์ P, K เป็น mg/kg ขึ้นกับวิธีสกัดของห้องแล็บ (Bray II / Mehlich) —
 *      ปรับให้ตรงกับวิธีที่ห้องแล็บที่ใช้จริงรายงาน
 *   แก้ได้ที่ไฟล์นี้ไฟล์เดียว โดยไม่ต้องแตะ logic การประเมิน
 * ============================================================================
 */

// ── ปัจจัยเชิงตัวเลข ── range แบบรวมปลาย [min, max]; null = ไม่จำกัดด้านนั้น
const NUMERIC = {
  ph: {
    label: 'ปฏิกิริยาดิน (pH)',
    quality: 'Soil reaction (z)',
    unit: '',
    source: 'LDD-CHEM / LDD-FRAME',
    note: 'อ้อยเจริญดีในดินกรดเล็กน้อยถึงเป็นกลาง',
    // อิงเกณฑ์ soil reaction ของ LDD (กรด/ด่างที่ยังปรับได้ = S3, รุนแรงจริง = N)
    // นอกช่วง S3 (pH < 4.5 หรือ > 8.5) = N
    ranges: { S1: [6.0, 7.5], S2: [5.5, 8.0], S3: [4.5, 8.5], N: [0, 14] },
  },
  om: {
    label: 'อินทรียวัตถุ (OM)',
    quality: 'Nutrient availability (s)',
    unit: '%',
    source: 'LDD-CHEM',
    higherIsBetter: true,
    // ความอุดมสมบูรณ์แก้ได้ด้วยปุ๋ย -> แย่สุดแค่ S3 ไม่ตกไป N
    ranges: { S1: [2.5, null], S2: [1.5, 2.5], S3: [0, 1.5], N: [-1, -1] },
  },
  phosphorus: {
    label: 'ฟอสฟอรัสที่เป็นประโยชน์ (Avail. P)',
    quality: 'Nutrient availability (s)',
    unit: 'mg/kg',
    source: 'LDD-CHEM (ขึ้นกับวิธีสกัด)',
    higherIsBetter: true,
    ranges: { S1: [25, null], S2: [15, 25], S3: [0, 15], N: [-1, -1] },
  },
  potassium: {
    label: 'โพแทสเซียมที่แลกเปลี่ยนได้ (Exch. K)',
    quality: 'Nutrient availability (s)',
    unit: 'mg/kg',
    source: 'LDD-CHEM',
    higherIsBetter: true,
    ranges: { S1: [90, null], S2: [60, 90], S3: [0, 60], N: [-1, -1] },
  },
  ec: {
    label: 'ความเค็ม (EC)',
    quality: 'Excess of salts (x)',
    unit: 'dS/m',
    source: 'LDD-FRAME (ค่าตรงตาราง LDD)',
    higherIsBetter: false,
    ranges: { S1: [0, 2], S2: [2, 4], S3: [4, 8], N: [8, null] },
  },
  depth: {
    label: 'ความลึกของดินที่รากชอนไชได้',
    quality: 'Rooting conditions (r)',
    unit: 'ซม.',
    source: 'LDD-FRAME (ค่าตรงตาราง LDD พืชไร่)',
    higherIsBetter: true,
    ranges: { S1: [100, null], S2: [50, 100], S3: [25, 50], N: [0, 25] },
  },
  slope: {
    label: 'ความลาดชัน',
    quality: 'Erosion hazard (e) / ชั้นความลาดชัน LDD',
    unit: '%',
    source: 'LDD-FRAME (ชั้นความลาดชัน A–E)',
    higherIsBetter: false,
    ranges: { S1: [0, 5], S2: [5, 12], S3: [12, 20], N: [20, null] },
  },
};

// ── ปัจจัยเชิงประเภท ──
const CATEGORICAL = {
  drainage: {
    label: 'การระบายน้ำของดิน',
    quality: 'Oxygen availability (o)',
    source: 'LDD-FRAME (drainage class)',
    options: {
      well: { text: 'ดี (well)', class: 'S1' },
      moderate: { text: 'ดีปานกลาง (moderately well)', class: 'S1' },
      imperfect: { text: 'ค่อนข้างเลว (somewhat poor)', class: 'S2' },
      poor: { text: 'เลว (poor)', class: 'S3' },
      very_poor: { text: 'เลวมาก/น้ำขัง (very poor)', class: 'N' },
    },
  },
  texture: {
    label: 'เนื้อดิน',
    quality: 'Soil texture requirement',
    source: 'LDD-FRAME',
    options: {
      loam: { text: 'ร่วน (loam)', class: 'S1' },
      clay_loam: { text: 'ร่วนเหนียว (clay loam)', class: 'S1' },
      sandy_loam: { text: 'ร่วนปนทราย (sandy loam)', class: 'S2' },
      clay: { text: 'เหนียว (clay)', class: 'S2' },
      silt: { text: 'ทรายแป้ง (silt/silt loam)', class: 'S2' },
      sandy: { text: 'ทราย (sand)', class: 'S3' },
      gravel: { text: 'ปนกรวด/ลูกรัง', class: 'S3' },
    },
  },
};

const CLASS_INFO = {
  S1: { code: 'S1', text: 'เหมาะสมสูง', color: '#2e7d32' },
  S2: { code: 'S2', text: 'เหมาะสมปานกลาง', color: '#9e9d24' },
  S3: { code: 'S3', text: 'เหมาะสมเล็กน้อย', color: '#ef6c00' },
  N: { code: 'N', text: 'ไม่เหมาะสม', color: '#c62828' },
};

// สรุป "ปลูกอ้อยได้ไหม" จากชั้นรวม
const VERDICT = {
  S1: { plantable: true, headline: 'เหมาะสมปลูกอ้อยได้ดี', detail: 'ที่ดินเหมาะสมสูง ปลูกได้เลยโดยแทบไม่ต้องปรับปรุง' },
  S2: { plantable: true, headline: 'ปลูกอ้อยได้ ควรปรับปรุงเล็กน้อย', detail: 'เหมาะสมปานกลาง ปลูกได้ แต่ปรับปรุงตามคำแนะนำจะได้ผลผลิตดีขึ้น' },
  S3: { plantable: 'conditional', headline: 'ปลูกได้แต่ต้องปรับปรุงดินก่อน', detail: 'เหมาะสมเล็กน้อย มีข้อจำกัดชัดเจน ต้องลงทุนปรับปรุงก่อนจึงจะคุ้ม' },
  N: { plantable: false, headline: 'ไม่แนะนำให้ปลูกอ้อย', detail: 'ไม่เหมาะสม มีข้อจำกัดรุนแรง ควรเลือกพื้นที่อื่นหรือพืชชนิดอื่น' },
};

const REFERENCES = [
  {
    code: 'LDD-FRAME',
    text: 'กรมพัฒนาที่ดิน. ตารางระดับความเหมาะสมของค่าพิสัยของคุณภาพที่ดิน (Land-Use Requirement, Factor Rating S1–N). ห้องสมุดกรมพัฒนาที่ดิน (e-library), เล่ม bib10144f.',
    url: 'http://e-library.ldd.go.th/library/flip/bib10144f/files/basic-html/page173.html',
  },
  {
    code: 'LDD-CHEM',
    text: 'กรมพัฒนาที่ดิน. เกณฑ์การจัดระดับสมบัติทางเคมีของดิน (pH, อินทรียวัตถุ, ฟอสฟอรัส, โพแทสเซียม) มาตรฐานที่ใช้ร่วมในการประเมินความอุดมสมบูรณ์ของดิน.',
    url: 'https://www.ldd.go.th',
  },
  {
    code: 'AGRI-MAP-BR',
    text: 'กระทรวงเกษตรและสหกรณ์. Agri-Map: เขตความเหมาะสมสำหรับการปลูกอ้อยโรงงาน จังหวัดบุรีรัมย์ (ใช้ตรวจสอบชั้นความเหมาะสมเชิงพื้นที่ราย อ./ต.).',
    url: 'https://www.ldd.go.th/Agri-Map/e-Book/NE/BuriRam/files/basic-html/page29.html',
  },
];

module.exports = { NUMERIC, CATEGORICAL, CLASS_INFO, VERDICT, REFERENCES };
