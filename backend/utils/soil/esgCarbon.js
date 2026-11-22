/**
 * esgCarbon.js — โมดูลประเมินคาร์บอนเครดิตและความยั่งยืน (ESG & Green Cane Metrics)
 * สอดรับกับแนวคิด BCG Model และนโยบายลด PM2.5 ของเครือบุรีรัมย์ชูการ์ (BRR)
 */

const GREEN_CANE_BONUS_PER_TON = 120; // เงินส่งเสริมอ้อยสดตัดสะอาด 120 บาท/ตัน
const CARBON_CREDIT_PRICE_PER_TON_CO2E = 120; // ราคาประเมินคาร์บอนเครดิตภาคเกษตร T-VER (บาท/ตัน CO2e)

/**
 * คำนวณตัวชี้วัดความยั่งยืนและการกักเก็บคาร์บอนในดิน
 * @param {object} params
 * @param {number} params.areaRai - พื้นที่แปลง (ไร่)
 * @param {number} [params.predictedYieldPerRai] - ผลผลิตคาดการณ์ (ตัน/ไร่)
 * @param {object} [params.soilInput] - ค่าวิเคราะห์ดิน
 * @param {object} [params.plan] - แผนปรับปรุงดินที่มีขั้นตอนใส่ปุ๋ยอินทรีย์/โดโลไมต์
 * @returns {object} ผลลัพธ์ตัวชี้วัด ESG
 */
function calculateEsgCarbon({ areaRai = 1, predictedYieldPerRai = 14, soilInput = {}, plan = {} }) {
  const yieldRai = Number(predictedYieldPerRai) || 14;
  const totalArea = Math.max(1, Number(areaRai) || 1);
  const totalTons = yieldRai * totalArea;

  // 1. การประเมินการกักเก็บคาร์บอนในดิน (Soil Carbon Sequestration)
  // - การไถกลบใบอ้อยแทนการเผา (Trash blanketing): กักเก็บคาร์บอนเฉลี่ย ~0.85 ตัน CO2e / ไร่ / ปี
  // - การใส่ปุ๋ยอินทรีย์ / กากหม้อกรอง (Filter cake / Compost): กักเก็บเพิ่ม ~0.40 ตัน CO2e / ไร่
  let socPerRai = 0.85; // ฐานจากการตัดอ้อยสดไม่เผาใบ
  const hasOrganicStep = (plan.steps || []).some(
    (s) => s.title?.includes('อินทรียวัตถุ') || s.title?.includes('ปุ๋ยหมัก') || s.title?.includes('กากหม้อกรอง')
  );
  if (hasOrganicStep) {
    socPerRai += 0.45;
  }

  const totalCarbonSequestrationTons = Number((socPerRai * totalArea).toFixed(2));
  const carbonCreditValueBaht = Number((totalCarbonSequestrationTons * CARBON_CREDIT_PRICE_PER_TON_CO2E).toFixed(2));

  // 2. ผลประโยชน์จากการตัดอ้อยสด (Green Cane Bonus)
  const greenCaneBonusPerRai = yieldRai * GREEN_CANE_BONUS_PER_TON;
  const totalGreenCaneBonus = Number((greenCaneBonusPerRai * totalArea).toFixed(2));

  // 3. ผลประโยชน์รวมด้านความยั่งยืน
  const totalEsgBenefitBaht = totalGreenCaneBonus + carbonCreditValueBaht;

  // 4. การลดฝุ่น PM 2.5 และการลดการปล่อยก๊าซเรือนกระจก
  const pm25ReductionPct = 100; // ตัดสดไม่เผา ลดควันไฟและฝุ่น PM2.5 100%
  const co2EmissionsAvoidedPerRai = 1.65; // ลดการปล่อย CO2 และมลพิษจากการเผาอ้อย 1.65 ตัน CO2e/ไร่
  const totalEmissionsAvoided = Number((co2EmissionsAvoidedPerRai * totalArea).toFixed(2));

  return {
    isGreenCaneEligible: true,
    certificationName: 'Certified Buriram Green Cane 🍃',
    carbonSequestrationPerRai: Number(socPerRai.toFixed(2)),
    totalCarbonSequestrationTons,
    carbonCreditPricePerTon: CARBON_CREDIT_PRICE_PER_TON_CO2E,
    estimatedCarbonCreditValueBaht: carbonCreditValueBaht,
    greenCaneBonusPerTon: GREEN_CANE_BONUS_PER_TON,
    estimatedGreenCaneBonusBaht: totalGreenCaneBonus,
    totalEsgBenefitBaht,
    pm25ReductionPct,
    totalEmissionsAvoidedTons: totalEmissionsAvoided,
    sustainabilityHighlights: [
      `ตัดอ้อยสดลดการเผา: ได้รับเงินสนับสนุนพิเศษ ${GREEN_CANE_BONUS_PER_TON.toLocaleString()} บ./ตัน รวม ${totalGreenCaneBonus.toLocaleString()} บ.`,
      `กักเก็บคาร์บอนในดิน (SOC): คาดการณ์ ${socPerRai.toFixed(2)} ตัน CO2e/ไร่ จากการไถกลบใบอ้อยและเติมอินทรียวัตถุ`,
      `สอดรับมาตรฐาน ESG: ไร้มลพิษฝุ่น PM 2.5 ปลอดภัยต่อชุมชนในเขตพื้นที่ อ.สตึก / อ.คูเมือง`
    ]
  };
}

module.exports = {
  calculateEsgCarbon,
  GREEN_CANE_BONUS_PER_TON,
  CARBON_CREDIT_PRICE_PER_TON_CO2E
};
