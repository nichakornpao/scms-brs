/**
 * varieties.js — ระบบ AI จับคู่ดินและแนะนำสายพันธุ์อ้อย
 * ศูนย์วิจัยและพัฒนาอ้อย บริษัท บุรีรัมย์วิจัยและพัฒนาอ้อย จำกัด (SCMS-BRS)
 *
 * ทำการวิเคราะห์ปัจจัยจำกัดของดิน (pH, อินทรียวัตถุ OM, ฟอสฟอรัส P, โพแทสเซียม K, 
 * เนื้อดิน Texture, การระบายน้ำ) ร่วมกับเงื่อนไขสภาพแวดล้อมบุรีรัมย์ 
 * เพื่อคัดเลือก 3 สายพันธุ์ที่ให้ผลผลิตตัน/ไร่ และค่าความหวาน CCS สูงสุด
 */

const VARIETY_DATABASE = [
  {
    code: 'CSB08-108',
    name: 'CSB08-108',
    title: 'พันธุ์วิจัยบุรีรัมย์ CSB08-108 (Signature BRS Variety)',
    category: 'พันธุ์วิจัยพัฒนาพิเศษ โดย บจก.บุรีรัมย์วิจัยฯ',
    isRnd: true,
    idealPhMin: 5.6,
    idealPhMax: 7.2,
    idealOmMin: 1.5,
    minK: 40,
    droughtTolerance: 'ปานกลาง-สูง',
    expectedYield: '16 - 20 ตัน/ไร่',
    expectedCcs: '13.5 - 14.5 CCS',
    strengths: [
      'แตกกอแน่น ลำดกสม่ำเสมอ ตอบสนองต่อปุ๋ยและน้ำดีมาก',
      'ค่าความหวานสะสมเร็วและสูง (Sweetness Champion)',
      'ท่อนพันธุ์สะอาด เพาะเลี้ยงเนื้อเยื่อ ต้านทานโรคแส้ดำได้ดี'
    ],
    managementAdvice: 'แนะนำสำหรับแปลงที่มีระบบน้ำหยดหรือเสริมปุ๋ยอินทรีย์ปรับดิน เหมาะตัดช่วงกลางฤดูหีบเพื่อค่า CCS สูงสุด',
    baseScore: 92
  },
  {
    code: 'KK3',
    name: 'ขอนแก่น 3',
    title: 'พันธุ์ขอนแก่น 3 (พันธุ์ทรหด ทนแล้งสูง)',
    category: 'พันธุ์ส่งเสริมหลัก ทนแล้งยอดเยี่ยม',
    isRnd: false,
    idealPhMin: 5.0,
    idealPhMax: 7.5,
    idealOmMin: 0.8,
    minK: 25,
    droughtTolerance: 'สูงมาก (Excellent)',
    expectedYield: '13 - 17 ตัน/ไร่',
    expectedCcs: '12.5 - 13.5 CCS',
    strengths: [
      'ระบบรากลึก หาอาหารเก่ง ทนแล้งจัดในสภาพดินทรายบุรีรัมย์',
      'ไว้ตอได้ยาวนาน 3-4 ตอโดยผลผลิตไม่ลดฮวบ',
      'ปรับตัวได้ดีมากในแปลงอาศัยน้ำฝน'
    ],
    managementAdvice: 'เหมาะสำหรับพื้นที่นาดอน ดินร่วนปนทราย (ดินสตึก/ดินยโสธร) ปลูกได้ทั้งต้นฝนและปลายฝนขยาย',
    baseScore: 88
  },
  {
    code: 'CSB15-144',
    name: 'CSB15-144',
    title: 'พันธุ์วิจัยต้านทานโรค CSB15-144',
    category: 'พันธุ์วิจัยต้านทานโรคใบขาวและแส้ดำ',
    isRnd: true,
    idealPhMin: 5.5,
    idealPhMax: 7.2,
    idealOmMin: 1.2,
    minK: 35,
    droughtTolerance: 'ปานกลาง',
    expectedYield: '15 - 19 ตัน/ไร่',
    expectedCcs: '13.0 - 13.8 CCS',
    strengths: [
      'ความต้านทานโรคใบขาว (White Leaf Disease) ระดับสูง',
      'ลำตรง กอชิด เก็บเกี่ยวด้วยรถตัดอ้อยสูญเสียต่ำ',
      'รักษาค่าความหวานได้ดีเยี่ยมหลังตัดสด'
    ],
    managementAdvice: 'แนะนำเป็นพิเศษสำหรับแปลงที่มีประวัติพบโรคใบขาวหรือโรคแส้ดำ เพื่อตัดวงจรการระบาด',
    baseScore: 86
  },
  {
    code: 'K88-92',
    name: 'K88-92',
    title: 'พันธุ์ K88-92 (ลำใหญ่ น้ำหนักตันสูง)',
    category: 'พันธุ์ผลผลิตสูง ลำใหญ่',
    isRnd: false,
    idealPhMin: 5.8,
    idealPhMax: 7.6,
    idealOmMin: 1.8,
    minK: 45,
    droughtTolerance: 'ปานกลาง',
    expectedYield: '15 - 18 ตัน/ไร่',
    expectedCcs: '12.8 - 13.6 CCS',
    strengths: [
      'ลำอวบใหญ่ น้ำหนักต่อลำสูงมาก',
      'ใบดกคลุมดินเร็ว ช่วยจำกัดการงอกของวัชพืช',
      'ตอบสนองต่อปุ๋ยไนโตรเจนสูง'
    ],
    managementAdvice: 'เหมาะกับพื้นที่ดินร่วนเหนียวหรือที่ราบต่ำที่มีความชื้นสม่ำเสมอ หลีกเลี่ยงดินทรายจัดที่ขาดน้ำ',
    baseScore: 82
  },
  {
    code: 'LK92-11',
    name: 'LK92-11',
    title: 'พันธุ์ LK92-11 (ทนดินเหนียว/ระบายน้ำช้า)',
    category: 'พันธุ์ทนดินเค็มและน้ำขังชั่วคราว',
    isRnd: false,
    idealPhMin: 6.2,
    idealPhMax: 8.2,
    idealOmMin: 1.0,
    minK: 30,
    droughtTolerance: 'ปานกลาง',
    expectedYield: '14 - 17 ตัน/ไร่',
    expectedCcs: '12.2 - 13.2 CCS',
    strengths: [
      'ทนทานต่อสภาพดินเค็มปานกลาง และดินเหนียวแน่นทึบ',
      'รากทนการขังน้ำชั่วคราวได้ดีกว่าพันธุ์อื่น'
    ],
    managementAdvice: 'เหมาะสำหรับแปลงที่ดินระบายน้ำช้า หรือมีปัญหาดินเค็มเล็กน้อย (EC สูง)',
    baseScore: 78
  }
];

/**
 * คำนวณความเหมาะสมของสายพันธุ์ตามข้อมูลดินและสภาพแปลง
 * @param {object} params
 * @param {object} params.soilInput - { ph, om, phosphorus, potassium, texture, drainage, ec }
 * @param {string} params.suitabilityClass - 'S1' | 'S2' | 'S3' | 'N'
 * @param {string[]} params.limitingFactors - รายการปัจจัยจำกัด เช่น ['ph', 'potassium']
 * @returns {Array<object>} รายการ 3 สายพันธุ์ที่เหมาะสมที่สุด เรียงตาม matchScore
 */
function matchVarieties({ soilInput = {}, suitabilityClass = 'S2', limitingFactors = [] }) {
  const ph = Number(soilInput.ph) || 6.0;
  const om = Number(soilInput.om) || 1.2;
  const k = Number(soilInput.potassium) || 30;
  const ec = Number(soilInput.ec) || 0.5;
  const texture = String(soilInput.texture || 'loam').toLowerCase();
  const isSandy = texture.includes('sand') || texture.includes('ทราย');

  const scored = VARIETY_DATABASE.map((v) => {
    let score = v.baseScore;
    const matchReasons = [];

    // 1. ตรวจสอบค่า pH
    if (ph >= v.idealPhMin && ph <= v.idealPhMax) {
      score += 4;
      matchReasons.push(`ระดับ pH ${ph.toFixed(1)} อยู่ในช่วงที่เหมาะสมกับการเจริญเติบโต`);
    } else if (ph < v.idealPhMin) {
      score -= (v.idealPhMin - ph) * 4;
    }

    // 2. ตรวจสอบอินทรียวัตถุ (OM) และสภาพดินทราย
    if (isSandy) {
      if (v.code === 'KK3') {
        score += 8;
        matchReasons.push('ระบบรากหยั่งลึก เหมาะสมที่สุดกับดินร่วนปนทรายบุรีรัมย์');
      } else if (v.code === 'CSB08-108') {
        score += 3;
        matchReasons.push('ตอบสนองดีมากเมื่อใส่ปุ๋ยอินทรีย์/กากหม้อกรองปรับดินทราย');
      } else if (v.code === 'K88-92') {
        score -= 6;
      }
    } else {
      if (v.code === 'K88-92' || v.code === 'CSB08-108') {
        score += 5;
        matchReasons.push('ดินมีความอุ้มน้ำพอเหมาะ เพิ่มศักยภาพการแตกกอและน้ำหนักลำ');
      }
    }

    // 3. ตรวจสอบโพแทสเซียม (K) ซึ่งมีผลต่อความหวาน CCS
    if (k >= v.minK) {
      score += 3;
      if (v.code === 'CSB08-108') {
        score += 3;
        matchReasons.push('ระดับ K เพียงพอ ช่วยดึงศักยภาพความหวานได้เต็มที่ (>13.5 CCS)');
      }
    }

    // 4. สภาพดินเค็ม (EC)
    if (ec > 1.2) {
      if (v.code === 'LK92-11') {
        score += 10;
        matchReasons.push('มีความทนทานต่อสภาพดินเค็มได้ดีกว่าพันธุ์ทั่วไป');
      } else {
        score -= 5;
      }
    }

    // ปรับคะแนนให้อยู่ระหว่าง 50 - 98%
    const finalScore = Math.min(98, Math.max(55, Math.round(score)));

    let matchLevel = 'เหมาะสมดี';
    if (finalScore >= 90) matchLevel = 'เหมาะสมสูงสุด (Best Match)';
    else if (finalScore >= 80) matchLevel = 'เหมาะสมดีมาก';
    else if (finalScore < 70) matchLevel = 'เหมาะสมปานกลาง (ต้องปรับปรุงดินเสริม)';

    return {
      code: v.code,
      name: v.name,
      title: v.title,
      category: v.category,
      isRnd: v.isRnd,
      matchScore: finalScore,
      matchLevel,
      expectedYield: v.expectedYield,
      expectedCcs: v.expectedCcs,
      droughtTolerance: v.droughtTolerance,
      strengths: v.strengths,
      managementAdvice: v.managementAdvice,
      reasons: matchReasons.length ? matchReasons : ['คุณสมบัติต้นพันธุ์สอดคล้องกับศักยภาพดิน']
    };
  });

  // เรียงลำดับคะแนนจากมากไปน้อย และเลือก Top 3
  scored.sort((a, b) => b.matchScore - a.matchScore);
  return scored.slice(0, 3);
}

module.exports = {
  VARIETY_DATABASE,
  matchVarieties
};
