export interface FriendlySoilAdvice {
  label: string;
  simpleAdvice: string;
  originalText?: string;
}

const FACTOR_LABELS: Record<string, string> = {
  ph: '🍋 ดินเปรี้ยว/ด่าง (pH)',
  om: '🍂 ความร่วนซุย (OM)',
  nitrogen: '🌿 เร่งโต-ใบเขียว (N)',
  phosphorus: '🌱 เร่งราก-แตกกอ (P)',
  potassium: '🍬 เพิ่มน้ำหนัก-หวาน (K)',
  ec: '🧂 ดินเค็ม',
  drainage: '💧 ระบายน้ำ',
  depth: '⛏️ หน้าดิน',
  slope: '⛰️ ความลาดชัน',
  texture: '🪨 เนื้อดิน',
};

const SIMPLE_ADVICE_BY_FACTOR: Record<string, string> = {
  ph: 'หว่านปูนขาว/โดโลไมต์ไถกลบ ทิ้งไว้ 2–4 สัปดาห์ก่อนปลูก ช่วยให้อ้อยกินปุ๋ยดีขึ้น',
  om: 'ใส่ปุ๋ยคอก ปุ๋ยหมัก หรือขี้เค้ก ไถกลบช่วยให้ดินร่วน อุ้มน้ำดีขึ้น',
  nitrogen: 'เสริมปุ๋ยยูเรีย (46-0-0) ช่วงแตกกอ ช่วยให้อ้อยโตไว ใบเขียว',
  phosphorus: 'รองพื้นตอนปลูกด้วยปุ๋ยตัวกลางสูง (0-46-0 / 16-20-0) ช่วยให้รากเดินดี แตกกอแน่น',
  potassium: 'ใส่ปุ๋ยตัวท้ายสูง (0-0-60 / 15-5-30) ช่วงย่างปล้อง ช่วยให้ลำอวบ น้ำหนักดี หวานขึ้น',
  ec: 'ใส่ปุ๋ยอินทรีย์/ขี้เค้กปรับดิน และเลือกพันธุ์อ้อยทนเค็ม',
  drainage: 'ยกร่องแปลงและทำทางระบายน้ำก่อนหน้าฝน ป้องกันรากเน่า',
};

export function toFriendlySoilLabel(type: string | null | undefined): string {
  const key = String(type || '').trim().toLowerCase();
  return FACTOR_LABELS[key] || (type ? `🌱 ${type}` : '🌱 ดูแลแปลง');
}

export function toFriendlySoilAdvice(type: string | null | undefined, originalText?: string): FriendlySoilAdvice {
  const key = String(type || '').trim().toLowerCase();
  const label = toFriendlySoilLabel(key);
  const simpleAdvice = SIMPLE_ADVICE_BY_FACTOR[key] || originalText || 'ดูแลบำรุงแปลงและใส่ปุ๋ยตามระยะอ้อย';
  return { label, simpleAdvice, originalText };
}
