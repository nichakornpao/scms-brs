/**
 * improve.js — วิเคราะห์การปรับปรุงดิน + คำนวณค่าใช้จ่าย
 * ----------------------------------------------------------------------------
 * รับผลการประเมิน (จาก assess.js) + พื้นที่ (ไร่) + cost config
 * คืน "แผนปรับปรุงดินเป็นขั้นตอนตามลำดับที่ถูกต้อง" พร้อมปริมาณ/ค่าใช้จ่าย
 *
 * ลำดับที่ถูกต้องทางวิชาการ (สำคัญ):
 *   1) แก้โครงสร้างกายภาพ (ระบายน้ำ/ดินดาน/ความลาดชัน) — ต้องทำก่อนเพราะแก้ทีหลังยาก
 *   2) ปรับ pH ด้วยปูน — ต้องทำ "ก่อน" ใส่ปุ๋ย 2–4 สัปดาห์ เพราะ pH คุมการดูดซึม
 *      ธาตุอาหาร ถ้าใส่ปุ๋ยตอน pH ยังผิด ปุ๋ยจะถูกตรึง/ชะล้างเสียเปล่า
 *   3) เพิ่มอินทรียวัตถุ (ปุ๋ยคอก/ไถกลบตอซัง) — ปรับโครงสร้าง+อุ้มน้ำ+ธาตุอาหาร
 *   4) ใส่ปุ๋ยเคมีตามค่าวิเคราะห์ (P, K) — ทำหลังปรับ pH แล้ว
 *   5) จัดการความเค็ม (ล้างเกลือ/ยิปซัม) — เมื่อ EC สูง
 * ----------------------------------------------------------------------------
 */

const round = (n) => Math.round(n);

// หาชั้นของปัจจัยตาม key จากผลประเมิน
function classOf(result, key) {
  const f = result.factors.find((x) => x.key === key);
  return f ? f.class : null;
}
function valueOf(result, key) {
  const f = result.factors.find((x) => x.key === key);
  return f ? f.value : null;
}

/**
 * แปลงค่าเนื้อดินจริง → คำแนะนำ (why/how) ที่ตรงกับชนิดเนื้อดิน
 * รองรับทั้งค่าภาษาอังกฤษและไทย
 *
 * สำคัญ — ลำดับการเช็ค:
 *   ต้องเช็คตระกูล "ร่วน/loam" ก่อน ทราย/เหนียวล้วน เพราะชื่อชนิด
 *   อย่าง "ร่วนปนทราย/sandy loam" และ "ร่วนเหนียว/clay loam"
 *   มีคำว่า ทราย/sand หรือ เหนียว/clay ปนอยู่ ถ้าเช็คทราย/เหนียวก่อน
 *   ดินร่วนจะถูกจับเป็นทราย/เหนียวล้วนผิด ๆ
 *
 * @param {string} textureVal ค่าเนื้อดินจาก valueOf(result, 'texture')
 * @returns {{why: string, how: string}}
 */
function textureAdvice(textureVal) {
  const v = String(textureVal ?? '').toLowerCase();
  const has = (...keys) => keys.some((k) => v.includes(k));

  const isGravel = has('gravel', 'กรวด', 'ลูกรัง', 'skeletal');
  const isLoam = has('loam', 'ร่วน');
  const isSand = has('sand', 'ทราย');
  const isClay = has('clay', 'เหนียว');

  // ── ปนกรวด/ลูกรัง — เช็คก่อน เพราะเป็นข้อจำกัดกายภาพที่เด่นสุด ──
  if (isGravel) {
    return {
      why: 'เนื้อดินปนกรวด/ลูกรัง หน้าดินตื้น รากชอนไชและอุ้มน้ำได้จำกัด',
      how: 'เพิ่มอินทรียวัตถุบนหน้าดิน, หลีกเลี่ยงการไถลึกที่นำกรวดขึ้นมา, ทำคันดินกันการชะล้างหน้าดิน',
    };
  }

  // ── ตระกูลดินร่วน (loam) — เช็คก่อนทราย/เหนียวล้วนเสมอ ──
  if (isLoam) {
    if (isSand) {
      // ร่วนปนทราย / sandy loam
      return {
        why: 'เนื้อดินร่วนปนทราย ระบายน้ำค่อนข้างดี แต่ยังอุ้มน้ำและจับธาตุอาหารได้ปานกลาง',
        how: 'เพิ่ม/รักษาอินทรียวัตถุเพื่อยกความสามารถอุ้มน้ำและจับธาตุอาหาร, แบ่งใส่ปุ๋ยเป็นหลายครั้งลดการชะล้าง',
      };
    }
    if (isClay) {
      // ร่วนเหนียว / clay loam
      return {
        why: 'เนื้อดินร่วนเหนียว อุ้มน้ำและจับธาตุอาหารได้ดี แต่จับตัวแน่นได้ถ้าจัดการไม่เหมาะ',
        how: 'เพิ่มอินทรียวัตถุรักษาโครงสร้างให้ร่วน, ไถพรวนตอนความชื้นเหมาะสม, จัดระบายน้ำไม่ให้ขัง',
      };
    }
    // ร่วน / loam — เนื้อดินดี ข้อจำกัดน้อย
    return {
      why: 'เนื้อดินร่วน สมดุลดี ข้อจำกัดด้านเนื้อดินน้อย',
      how: 'รักษาระดับอินทรียวัตถุและโครงสร้างดินให้คงที่ด้วยการไถกลบตอซัง/ใส่ปุ๋ยอินทรีย์',
    };
  }

  // ── ทรายล้วน ──
  if (isSand) {
    return {
      why: 'เนื้อดินเป็นทราย อุ้มน้ำและจับธาตุอาหารได้น้อย ธาตุอาหารถูกชะล้างง่าย',
      how: 'เพิ่ม/รักษาระดับอินทรียวัตถุเพื่อเพิ่มการอุ้มน้ำและจับธาตุอาหาร, ใส่ปุ๋ยทีละน้อยแต่บ่อยครั้งเพื่อลดการชะล้าง, คลุมดินลดการระเหย',
    };
  }

  // ── เหนียวล้วน ──
  if (isClay) {
    return {
      why: 'เนื้อดินเหนียว แน่นทึบ ระบายน้ำและอากาศไม่ดี รากชอนไชยาก',
      how: 'เพิ่มอินทรียวัตถุให้ดินร่วนขึ้น, ไถพรวนตอนความชื้นเหมาะสม (อย่าไถตอนเปียกหรือแห้งจัด), ทำร่องระบายน้ำช่วยถ่ายเทน้ำ',
    };
  }

  // ── ค่าเริ่มต้น (ชนิดอื่นที่ไม่เข้าเงื่อนไขข้างบน) ──
  return {
    why: 'เนื้อดินเป็นข้อจำกัดเชิงกายภาพที่ติดตัวดิน ทำให้ศักยภาพจำกัด แต่จัดการให้ดีขึ้นได้',
    how: 'เพิ่ม/รักษาระดับอินทรียวัตถุเพื่อปรับโครงสร้างและการอุ้มน้ำ, จัดการน้ำให้สม่ำเสมอ',
  };
}

/**
 * สร้างแผนปรับปรุง + ค่าใช้จ่าย
 * @param {object} result ผลจาก assess()
 * @param {number} areaRai พื้นที่ (ไร่) ค่าเริ่มต้น 1
 * @param {object} cfg cost config (DEFAULT_COST_CONFIG หรือที่แอดมินตั้ง)
 */
function buildPlan(result, areaRai, cfg) {
  const area = Number(areaRai) > 0 ? Number(areaRai) : 1;
  const p = cfg.prices;
  const steps = [];

  const push = (s) => steps.push(s);

  // ── ขั้นที่ 1: โครงสร้างกายภาพ ──
  const drainageCls = classOf(result, 'drainage');
  if (drainageCls && drainageCls !== 'S1') {
    const cost = p.drainage_rai * area;
    push({
      order: 1, group: 'โครงสร้างกายภาพ',
      title: 'จัดการการระบายน้ำ / ยกร่องปลูก',
      why: 'ดินระบายน้ำไม่ดี เสี่ยงน้ำขังรากเน่า ต้องแก้ก่อนปลูก',
      how: 'ทำร่องระบายน้ำรอบแปลง ยกร่องปลูกให้สูงขึ้น หรือปรับระดับให้น้ำไหลออกได้',
      qty: `${area} ไร่`, cost: round(cost),
    });
  }
  const depthCls = classOf(result, 'depth');
  if (depthCls && (depthCls === 'S3' || depthCls === 'N')) {
    const cost = p.subsoil_rai * area;
    push({
      order: 1, group: 'โครงสร้างกายภาพ',
      title: 'ไถระเบิดดินดาน / เพิ่มความลึกหน้าดิน',
      why: 'ชั้นดินตื้น รากอ้อยชอนไชได้จำกัด กระทบการดูดน้ำ/อาหาร',
      how: 'ไถระเบิดดินดาน (subsoiling) ลึก 40–50 ซม. ในช่วงดินแห้ง เพื่อทลายชั้นดาน',
      qty: `${area} ไร่`, cost: round(cost),
    });
  }
  const slopeCls = classOf(result, 'slope');
  if (slopeCls && slopeCls !== 'S1') {
    const cost = p.terrace_rai * area;
    push({
      order: 1, group: 'โครงสร้างกายภาพ',
      title: 'ทำร่อง/คันดินตามแนวระดับ ป้องกันการชะล้าง',
      why: 'พื้นที่ลาดชัน เสี่ยงหน้าดินและธาตุอาหารถูกชะล้าง',
      how: 'ปลูกตามแนวระดับ ทำคันดิน/ร่องเบนน้ำ หรือปลูกหญ้าแฝกกันดินไหล',
      qty: `${area} ไร่`, cost: round(cost),
    });
  }

  // ── ขั้นที่ 2: ปรับ pH ด้วยปูน (ก่อนใส่ปุ๋ย) ──
  const ph = valueOf(result, 'ph');
  const phCls = classOf(result, 'ph');
  if (ph !== null && phCls !== 'S1' && ph < 6.0) {
    let rate;
    if (ph < 5.0) rate = cfg.limeRateByPh.veryAcid;
    else if (ph < 5.5) rate = cfg.limeRateByPh.acid;
    else rate = cfg.limeRateByPh.slightAcid;
    const kg = rate * area;
    const cost = kg * p.lime_kg;
    push({
      order: 2, group: 'ปรับ pH',
      title: 'ใส่ปูนโดโลไมต์/ปูนขาว ยกค่า pH',
      why: `ดินเป็นกรด (pH ${ph}) ทำให้ธาตุอาหารถูกตรึง อ้อยดูดใช้ได้น้อย`,
      how: `หว่านปูน ${rate} กก./ไร่ ให้ทั่วแปลง ไถคลุกลงดิน แล้วทิ้งไว้ 2–4 สัปดาห์ก่อนปลูก/ใส่ปุ๋ย`,
      qty: `${round(kg)} กก. (${rate} กก./ไร่ × ${area} ไร่)`, cost: round(cost),
    });
  }

  // ── ขั้นที่ 3: เพิ่มอินทรียวัตถุ ──
  const omCls = classOf(result, 'om');
  if (omCls && omCls !== 'S1') {
    const kg = cfg.manureRatePerRai * area;
    const cost = kg * p.manure_kg;
    push({
      order: 3, group: 'อินทรียวัตถุ',
      title: 'เพิ่มอินทรียวัตถุ (ปุ๋ยคอก/ปุ๋ยหมัก/ไถกลบตอซัง)',
      why: 'อินทรียวัตถุต่ำ ดินจับตัวแน่น อุ้มน้ำ/ธาตุอาหารได้น้อย',
      how: `ใส่ปุ๋ยคอก/ปุ๋ยหมัก ${cfg.manureRatePerRai} กก./ไร่ หรือไถกลบตอซังอ้อยแทนการเผา`,
      qty: `${round(kg)} กก. (${cfg.manureRatePerRai} กก./ไร่ × ${area} ไร่)`, cost: round(cost),
    });
  }

  // ── ขั้นที่ 3.5: จัดการข้อจำกัดของเนื้อดิน (inherent — จัดการได้บางส่วน) ──
  const textureCls = classOf(result, 'texture');
  if (textureCls && textureCls !== 'S1') {
    const advice = textureAdvice(valueOf(result, 'texture'));
    const omStepExists = steps.some((s) => s.group === 'อินทรียวัตถุ');
    const how = advice.how + (omStepExists
      ? ' (ค่าใช้จ่ายรวมอยู่ในขั้นเพิ่มอินทรียวัตถุแล้ว)'
      : ' (อินทรียวัตถุยังพอ จึงเน้นการจัดการ ไม่มีค่าใช้จ่ายเพิ่ม)');
    push({
      order: 3, group: 'ปรับปรุงเนื้อดิน',
      title: 'จัดการข้อจำกัดของเนื้อดิน (แก้ให้หายขาดไม่ได้)',
      why: advice.why,
      how,
      qty: `${area} ไร่`, cost: 0, // ค่าจริงอยู่ในขั้นอินทรียวัตถุ (ถ้ามี) ไม่คิดซ้ำ
    });
  }

  // ── ขั้นที่ 4: ปุ๋ยเคมีตามค่าวิเคราะห์ ──
  const pCls = classOf(result, 'phosphorus');
  if (pCls && pCls !== 'S1') {
    const kg = cfg.tspRatePerRai * area;
    const cost = kg * p.tsp_kg;
    push({
      order: 4, group: 'ปุ๋ยเคมี',
      title: 'เสริมฟอสฟอรัส (ปุ๋ย 0-46-0 / TSP)',
      why: 'ฟอสฟอรัสต่ำ กระทบการตั้งตัวและระบบรากช่วงแรก',
      how: `ใส่ปุ๋ยฟอสเฟตประมาณ ${cfg.tspRatePerRai} กก./ไร่ รองพื้นตอนปลูก (ปรับตามค่าวิเคราะห์)`,
      qty: `${round(kg)} กก.`, cost: round(cost),
    });
  }
  const kCls = classOf(result, 'potassium');
  if (kCls && kCls !== 'S1') {
    const kg = cfg.mopRatePerRai * area;
    const cost = kg * p.mop_kg;
    push({
      order: 4, group: 'ปุ๋ยเคมี',
      title: 'เสริมโพแทสเซียม (ปุ๋ย 0-0-60 / MOP)',
      why: 'โพแทสเซียมต่ำ กระทบการสร้างน้ำตาลและความแข็งแรงของลำอ้อย',
      how: `ใส่ปุ๋ยโพแทช ${cfg.mopRatePerRai} กก./ไร่ ช่วงอ้อยย่างปล้อง (ปรับตามค่าวิเคราะห์)`,
      qty: `${round(kg)} กก.`, cost: round(cost),
    });
  }

  // ── ขั้นที่ 5: จัดการความเค็ม ──
  const ecCls = classOf(result, 'ec');
  const ecVal = valueOf(result, 'ec');
  if (ecCls && ecCls !== 'S1') {
    const kg = cfg.gypsumRatePerRai * area;
    const cost = kg * p.gypsum_kg;
    push({
      order: 5, group: 'จัดการความเค็ม',
      title: 'ล้างเกลือ + ใส่ยิปซัม',
      why: `ดินมีความเค็ม (EC ${ecVal} dS/m) รากดูดน้ำยาก อ้อยแคระแกร็น`,
      how: `ให้น้ำล้างเกลือในแปลงที่ระบายน้ำได้ดี ร่วมกับยิปซัม ${cfg.gypsumRatePerRai} กก./ไร่`,
      qty: `${round(kg)} กก.`, cost: round(cost),
    });
  }

  steps.sort((a, b) => a.order - b.order);
  const totalCost = steps.reduce((s, x) => s + x.cost, 0);

  let summary;
  if (!steps.length) {
    summary = 'ดินอยู่ในเกณฑ์ดี ไม่ต้องปรับปรุงเพิ่ม';
  } else if (totalCost === 0) {
    summary = `มีข้อจำกัดที่ต้องจัดการ ${steps.length} มาตรการ แต่จัดการได้โดยไม่มีค่าใช้จ่ายเพิ่ม`;
  } else {
    summary = `ต้องปรับปรุง ${steps.length} มาตรการ รวมประมาณ ${totalCost.toLocaleString('th-TH')} ${cfg.currency} สำหรับ ${area} ไร่`;
  }

  return {
    areaRai: area,
    currency: cfg.currency,
    steps,
    totalCost,
    costPerRai: steps.length ? round(totalCost / area) : 0,
    summary,
  };
}

module.exports = { buildPlan, textureAdvice };