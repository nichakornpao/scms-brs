/**
 * assess.js — เครื่องจัดชั้นความเหมาะสมที่ดินสำหรับปลูกอ้อย (S1/S2/S3/N)
 * รับค่าดิน -> จัดชั้นรายปัจจัย -> สรุปชั้นรวมด้วยหลัก "ปัจจัยจำกัดรุนแรงสุด"
 * -> บอกคำตัดสิน (ปลูกได้ไหม)
 */
const STATIC_CRITERIA = require('./criteria');
const { CLASS_INFO: STATIC_CLASS_INFO, VERDICT: STATIC_VERDICT } = STATIC_CRITERIA;

const ORDER = ['S1', 'S2', 'S3', 'N']; // ดี -> แย่

function inRange(v, [min, max]) {
  if (min !== null && v < min) return false;
  if (max !== null && v > max) return false;
  return true;
}

function classifyNumeric(key, value, NUMERIC = STATIC_CRITERIA.NUMERIC) {
  const spec = NUMERIC[key];
  for (const cls of ['S1', 'S2', 'S3']) {
    if (inRange(value, spec.ranges[cls])) return cls;
  }
  return 'N';
}

function classifyCategorical(key, optionKey, CATEGORICAL = STATIC_CRITERIA.CATEGORICAL) {
  const opt = CATEGORICAL[key].options[optionKey];
  return opt ? opt.class : 'N';
}

/**
 * assessWithCriteria — identical "most-limiting factor" algorithm as the
 * original assess(), but the NUMERIC/CATEGORICAL threshold tables are
 * injected instead of read from the static criteria.js require. This is
 * what backend/services/suitabilityEngine.js calls, passing in a criteria
 * object built from the SUITABILITY_RULES table (Phase 4, STEP 15) so no
 * threshold is hard-coded in application code. classInfo/verdict text still
 * falls back to criteria.js's CLASS_INFO/VERDICT since those are UI labels,
 * not business thresholds.
 */
function assessWithCriteria(input, criteria) {
  const NUMERIC = criteria.NUMERIC || {};
  const CATEGORICAL = criteria.CATEGORICAL || {};
  const CLASS_INFO = criteria.CLASS_INFO || STATIC_CLASS_INFO;
  const VERDICT = criteria.VERDICT || STATIC_VERDICT;

  const factors = [];

  for (const key of Object.keys(NUMERIC)) {
    const raw = input[key];
    if (raw === undefined || raw === null || raw === '') continue;
    const value = Number(raw);
    if (Number.isNaN(value)) continue;
    const cls = classifyNumeric(key, value, NUMERIC);
    factors.push({
      key,
      label: NUMERIC[key].label,
      quality: NUMERIC[key].quality,
      unit: NUMERIC[key].unit,
      value,
      display: `${value}${NUMERIC[key].unit ? ' ' + NUMERIC[key].unit : ''}`,
      class: cls,
    });
  }

  for (const key of Object.keys(CATEGORICAL)) {
    const optKey = input[key];
    if (!optKey) continue;
    const opt = CATEGORICAL[key].options[optKey];
    if (!opt) continue;
    factors.push({
      key,
      label: CATEGORICAL[key].label,
      quality: CATEGORICAL[key].quality,
      unit: '',
      value: optKey,
      display: opt.text,
      class: classifyCategorical(key, optKey, CATEGORICAL),
    });
  }

  if (factors.length === 0) {
    return { error: 'ยังไม่ได้กรอกข้อมูลดินที่ประเมินได้เลย' };
  }

  // ชั้นรวม = ปัจจัยที่แย่ที่สุด
  let overall = 'S1';
  for (const f of factors) {
    if (ORDER.indexOf(f.class) > ORDER.indexOf(overall)) overall = f.class;
  }

  const limitingFactors = overall === 'S1'
    ? []
    : factors.filter((f) => f.class === overall).map((f) => f.label);

  return {
    overall,
    overallText: CLASS_INFO[overall]?.text,
    overallColor: CLASS_INFO[overall]?.color,
    verdict: VERDICT[overall],
    limitingFactors,
    factors,
    classInfo: CLASS_INFO,
  };
}

// Original entry point — unchanged behavior, still backed by the static
// criteria.js thresholds. Kept for anything still calling assess() directly.
function assess(input) {
  return assessWithCriteria(input, STATIC_CRITERIA);
}

module.exports = { assess, assessWithCriteria, classifyNumeric, classifyCategorical };
