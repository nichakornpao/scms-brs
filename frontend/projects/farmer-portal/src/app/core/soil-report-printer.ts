export interface PrintableSoilReport {
  farmerName: string;
  quotaCode: string;
  plotLabel: string;
  locationLabel?: string;
  totalAreaRai: number;
  assessedAt?: string | Date;
  soil: {
    ph: number | null;
    om: number | null;
    n: number | null;
    p: number | null;
    k: number | null;
    source?: string;
  };
  suitabilityClass: string;
  suitabilityScore: number | null;
  verdictHeadline?: string;
  verdictDetail?: string;
  economics?: {
    insufficientData?: boolean;
    predictedYield?: number | null;
    predictedTons?: number | null;
    predictedRevenue?: number | null;
    totalPredictedRevenue?: number | null;
    costPerRai?: number | null;
    totalPlotCost?: number | null;
    netProfit?: number | null;
    roiPct?: number | null;
    breakEvenYield?: number | null;
  };
  improvementSteps?: { title: string; why: string; how: string; cost: number }[];
  recommendations?: { type: string; text: string }[];
  varieties?: {
    title: string;
    category: string;
    matchScore: number;
    expectedYield: string;
    expectedCcs: string;
    droughtTolerance: string;
    managementAdvice: string;
  }[];
}

interface RequisitionItem {
  itemName: string;
  rateLabel: string;
  totalQtyLabel: string;
  purpose: string;
}

function esc(v: unknown): string {
  return String(v ?? '-').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!)
  );
}

function fmtNum(v: number | null | undefined, digits = 0): string {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '-';
  return Number(v).toLocaleString('th-TH', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function levelColor(cls: string): string {
  if (cls === 'S1') return '#15803d';
  if (cls === 'S2') return '#2563eb';
  if (cls === 'S3') return '#d97706';
  return '#dc2626';
}

function formatThaiDate(dateInput?: string | Date): string {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toLocaleDateString('th-TH');
  return (
    d.toLocaleDateString('th-TH', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }) + ' น.'
  );
}

function buildRequisitionItems(report: PrintableSoilReport): RequisitionItem[] {
  const area = Number(report.totalAreaRai || 0);
  const factors = new Set<string>();

  if (report.recommendations?.length) {
    for (const r of report.recommendations) {
      if (r.type) factors.add(String(r.type).trim().toLowerCase());
    }
  }

  // Fallback: detect factors from improvementSteps titles if recommendations list is empty
  if (factors.size === 0 && report.improvementSteps?.length) {
    for (const s of report.improvementSteps) {
      const t = String(s.title || '').toLowerCase();
      if (t.includes('ph') || t.includes('กรด') || t.includes('ปูน') || t.includes('โดโลไมต์')) factors.add('ph');
      if (t.includes('om') || t.includes('อินทรีย์') || t.includes('ปุ๋ยคอก')) factors.add('om');
      if (t.includes('ไนโตรเจน') || t.includes('ยูเรีย')) factors.add('nitrogen');
      if (t.includes('ฟอสฟอรัส') || t.includes('0-46-0') || t.includes('ฟอสเฟต')) factors.add('phosphorus');
      if (t.includes('โพแทสเซียม') || t.includes('0-0-60') || t.includes('โพแทช')) factors.add('potassium');
    }
  }

  const catalog: Record<string, (rai: number) => RequisitionItem> = {
    ph: (rai) => {
      const kg = Math.round(rai * 200);
      const bags = Math.ceil(kg / 50);
      return {
        itemName: 'ปูนโดโลไมต์ / ปูนขาวปรับสภาพดิน',
        rateLabel: '200 กก./ไร่',
        totalQtyLabel: rai > 0 ? `${fmtNum(kg)} กก. (${fmtNum(bags)} กระสอบ)` : '-',
        purpose: 'ปรับสภาพความเป็นกรด-ด่างของดิน (pH)',
      };
    },
    om: (rai) => {
      const tons = +(rai * 1.5).toFixed(1);
      return {
        itemName: 'ปุ๋ยอินทรีย์ / กากตะกอนหม้อกรอง (Filter Cake)',
        rateLabel: '1.5 ตัน/ไร่',
        totalQtyLabel: rai > 0 ? `${fmtNum(tons, 1)} ตัน` : '-',
        purpose: 'เพิ่มอินทรียวัตถุและความร่วนซุยของดิน (OM)',
      };
    },
    nitrogen: (rai) => {
      const kg = Math.round(rai * 50);
      const bags = Math.ceil(kg / 50);
      return {
        itemName: 'ปุ๋ยเคมีไนโตรเจน (ยูเรีย 46-0-0)',
        rateLabel: '50 กก./ไร่',
        totalQtyLabel: rai > 0 ? `${fmtNum(kg)} กก. (${fmtNum(bags)} กระสอบ)` : '-',
        purpose: 'บำรุงการเจริญเติบโตและใบช่วงแตกกอ (N)',
      };
    },
    phosphorus: (rai) => {
      const kg = Math.round(rai * 50);
      const bags = Math.ceil(kg / 50);
      return {
        itemName: 'ปุ๋ยเคมีฟอสเฟต (สูตร 0-46-0 หรือ 16-20-0)',
        rateLabel: '50 กก./ไร่',
        totalQtyLabel: rai > 0 ? `${fmtNum(kg)} กก. (${fmtNum(bags)} กระสอบ)` : '-',
        purpose: 'รองพื้นตอนปลูกเพื่อเร่งรากและแตกกอ (P)',
      };
    },
    potassium: (rai) => {
      const kg = Math.round(rai * 50);
      const bags = Math.ceil(kg / 50);
      return {
        itemName: 'ปุ๋ยเคมีโพแทช (สูตร 0-0-60 หรือ 15-5-30)',
        rateLabel: '50 กก./ไร่',
        totalQtyLabel: rai > 0 ? `${fmtNum(kg)} กก. (${fmtNum(bags)} กระสอบ)` : '-',
        purpose: 'บำรุงช่วงย่างปล้อง เพิ่มน้ำหนักและความหวาน (K)',
      };
    },
  };

  const order = ['ph', 'om', 'nitrogen', 'phosphorus', 'potassium'];
  const items: RequisitionItem[] = [];
  for (const key of order) {
    if (factors.has(key) && catalog[key]) {
      items.push(catalog[key](area));
    }
  }
  return items;
}

export function printSoilAssessmentReport(report: PrintableSoilReport): void {
  const badgeColor = levelColor(report.suitabilityClass);
  const econ = report.economics;
  const hasFullEcon =
    econ &&
    !econ.insufficientData &&
    econ.predictedYield != null &&
    econ.costPerRai != null &&
    econ.netProfit != null;

  const hasYieldOnly =
    econ &&
    !econ.insufficientData &&
    econ.predictedYield != null &&
    !hasFullEcon;

  const estRevPerRai = hasYieldOnly ? Number(econ!.predictedYield) * 1000 : null;
  const estRevTotal =
    hasYieldOnly && econ!.predictedTons != null
      ? Number(econ!.predictedTons) * 1000
      : hasYieldOnly
      ? Number(estRevPerRai) * Number(report.totalAreaRai || 1)
      : null;

  const economicsHtml = hasFullEcon
    ? `
      <div class="section">
        <div class="sec-title">2. สรุปคาดการณ์ผลผลิตและความคุ้มค่าทางเศรษฐศาสตร์</div>
        <div class="grid-4">
          <div class="kpi"><div class="k-lbl">ผลผลิตคาดการณ์</div><div class="k-val">${fmtNum(econ!.predictedYield, 2)} ตัน/ไร่</div><div class="k-sub">รวม ${fmtNum(econ!.predictedTons, 1)} ตัน</div></div>
          <div class="kpi"><div class="k-lbl">รายได้คาดการณ์</div><div class="k-val green">${fmtNum(econ!.predictedRevenue, 0)} บาท/ไร่</div><div class="k-sub">รวม ${fmtNum(econ!.totalPredictedRevenue, 0)} บาท</div></div>
          <div class="kpi"><div class="k-lbl">ต้นทุนปรับปรุงดิน</div><div class="k-val red">${fmtNum(econ!.costPerRai, 0)} บาท/ไร่</div><div class="k-sub">รวม ${fmtNum(econ!.totalPlotCost, 0)} บาท</div></div>
          <div class="kpi"><div class="k-lbl">กำไรสุทธิ / ROI</div><div class="k-val green">${fmtNum(econ!.netProfit, 0)} บาท/ไร่</div><div class="k-sub">ROI ${fmtNum(econ!.roiPct, 1)}% · คุ้มทุน ${fmtNum(econ!.breakEvenYield, 2)} ตัน/ไร่</div></div>
        </div>
      </div>`
    : hasYieldOnly
    ? `
      <div class="section">
        <div class="sec-title">2. สรุปคาดการณ์ผลผลิตและรายได้เบื้องต้น</div>
        <div class="grid-2">
          <div class="kpi"><div class="k-lbl">ผลผลิตคาดการณ์</div><div class="k-val">${fmtNum(econ!.predictedYield, 2)} ตัน/ไร่</div><div class="k-sub">ปริมาณรวมทั้งแปลง ${fmtNum(econ!.predictedTons, 1)} ตัน</div></div>
          <div class="kpi"><div class="k-lbl">รายได้คาดการณ์เบื้องต้น (อิง 1,000 บาท/ตัน)</div><div class="k-val green">${fmtNum(estRevPerRai, 0)} บาท/ไร่</div><div class="k-sub">รายได้รวมทั้งแปลง ${fmtNum(estRevTotal, 0)} บาท</div></div>
        </div>
      </div>`
    : econ?.costPerRai != null
    ? `
      <div class="section">
        <div class="sec-title">2. ประมาณการต้นทุนปรับปรุงดิน</div>
        <p class="note">ต้นทุนปรับปรุงดินโดยประมาณ: <strong>${fmtNum(econ.costPerRai, 0)} บาท/ไร่</strong> (รวมทั้งแปลง <strong>${fmtNum(econ.totalPlotCost, 0)} บาท</strong>)</p>
      </div>`
    : '';

  const reqItems = buildRequisitionItems(report);
  const reqSectionNum = economicsHtml ? '3' : '2';
  const varSectionNum = economicsHtml ? '4' : '3';

  const requisitionHtml = reqItems.length
    ? `
      <div class="section">
        <div class="sec-title">${reqSectionNum}. รายการขอเบิกวัสดุปรับปรุงดินและปุ๋ยจากโรงงาน</div>
        <table class="data-table">
          <thead>
            <tr>
              <th style="width: 44px; text-align: center;">ลำดับ</th>
              <th>รายการวัสดุ / ปุ๋ยที่ขอเบิก</th>
              <th style="width: 92px; text-align: center;">อัตราต่อไร่</th>
              <th style="width: 150px; text-align: center;">ปริมาณขอเบิก (ทั้งแปลง)</th>
              <th>วัตถุประสงค์</th>
            </tr>
          </thead>
          <tbody>
            ${reqItems
              .map(
                (item, idx) => `
              <tr>
                <td class="center">${idx + 1}</td>
                <td><strong>${esc(item.itemName)}</strong></td>
                <td class="center">${esc(item.rateLabel)}</td>
                <td class="center"><strong>${esc(item.totalQtyLabel)}</strong></td>
                <td>${esc(item.purpose)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`
    : `
      <div class="section">
        <div class="sec-title">${reqSectionNum}. รายการขอเบิกวัสดุปรับปรุงดินและปุ๋ยจากโรงงาน</div>
        <p class="note">สภาพดินอยู่ในเกณฑ์เหมาะสม ไม่จำเป็นต้องเบิกวัสดุปรับปรุงดินเพิ่มเติม</p>
      </div>`;

  const varietiesHtml = report.varieties?.length
    ? `
      <div class="section">
        <div class="sec-title">${varSectionNum}. รายการขอรับท่อนพันธุ์อ้อยที่เหมาะสมกับสภาพแปลง (ศูนย์วิจัยและพัฒนาอ้อย บุรีรัมย์)</div>
        <table class="data-table">
          <thead>
            <tr>
              <th style="width: 72px; text-align: center;">ความเหมาะสม</th>
              <th>สายพันธุ์อ้อย</th>
              <th style="width: 98px; text-align: center;">ผลผลิตคาดการณ์</th>
              <th style="width: 92px; text-align: center;">ความหวาน (CCS)</th>
              <th style="width: 86px; text-align: center;">ความทนแล้ง</th>
            </tr>
          </thead>
          <tbody>
            ${report.varieties
              .map(
                (v, i) => `
              <tr>
                <td class="center"><strong>อันดับ ${i + 1}</strong><br><small>${v.matchScore}%</small></td>
                <td><strong>${esc(v.title)}</strong><br><small>${esc(v.category)}</small></td>
                <td class="center">${esc(v.expectedYield)}</td>
                <td class="center"><strong>${esc(v.expectedCcs)}</strong></td>
                <td class="center">${esc(v.droughtTolerance)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`
    : '';

  const html = `<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>ใบสรุปผลประเมินดินและขอเบิกวัสดุปรับปรุงดิน - ${esc(report.plotLabel)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700;800&display=swap" rel="stylesheet">
  <style>
    @page { size: A4; margin: 0; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body {
      font-family: 'Sarabun', sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 13mm 15mm;
      background: #ffffff;
      font-size: 12.5px;
      line-height: 1.5;
    }
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
      border-bottom: 2.5px solid #14532d;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .brand { flex: 1; min-width: 0; }
    .brand h1 { margin: 0; font-size: 16.5px; color: #14532d; font-weight: 800; line-height: 1.25; white-space: nowrap; }
    .brand p { margin: 3px 0 0; font-size: 11px; color: #475569; white-space: nowrap; }
    .doc-meta { text-align: right; font-size: 11px; color: #475569; flex-shrink: 0; white-space: nowrap; line-height: 1.55; }
    .summary-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 14px;
      background: #f0fdf4;
      border: 1.5px solid #86efac;
      border-radius: 10px;
      padding: 11px 15px;
      margin-bottom: 14px;
    }
    .farmer-info div { margin-bottom: 2px; }
    .score-box {
      text-align: center;
      background: ${badgeColor};
      color: #ffffff;
      border-radius: 10px;
      padding: 8px 16px;
      min-width: 135px;
    }
    .score-box .lbl { font-size: 10.5px; opacity: 0.92; }
    .score-box .cls { font-size: 20px; font-weight: 800; line-height: 1.15; }
    .score-box .pts { font-size: 11.5px; font-weight: 700; }
    .section { margin-bottom: 14px; page-break-inside: avoid; }
    .sec-title {
      font-size: 13.5px;
      font-weight: 800;
      color: #14532d;
      padding: 4px 0;
      margin-bottom: 8px;
    }
    .soil-grid {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 8px;
    }
    .soil-cell {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 7px;
      text-align: center;
    }
    .soil-cell .s-lbl { font-size: 10.5px; color: #64748b; }
    .soil-cell .s-val { font-size: 14.5px; font-weight: 800; color: #0f172a; margin-top: 2px; }
    .source-note { font-size: 11px; color: #64748b; margin-top: 5px; }
    .grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
    .grid-2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
    .kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px; text-align: center; }
    .k-lbl { font-size: 10.5px; color: #64748b; }
    .k-val { font-size: 14px; font-weight: 800; margin: 2px 0; }
    .k-val.green { color: #15803d; }
    .k-val.red { color: #dc2626; }
    .k-sub { font-size: 10px; color: #475569; }
    .data-table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    .data-table th, .data-table td { border: 1px solid #cbd5e1; padding: 6px 7px; text-align: left; vertical-align: middle; }
    .data-table th { background: #f1f5f9; color: #14532d; font-weight: 700; }
    .data-table td.center { text-align: center; }
    .note { margin: 4px 0; color: #334155; }
    .sign-grid {
      margin-top: 68px;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 28px;
      page-break-inside: avoid;
    }
    .sign-box {
      text-align: center;
      font-size: 11.5px;
      color: #334155;
      line-height: 1.9;
    }
  </style>
</head>
<body>
  <div class="doc-header">
    <div class="brand">
      <h1>ใบสรุปผลประเมินดินและขอเบิกวัสดุปรับปรุงดิน</h1>
      <p>บริษัท น้ำตาลบุรีรัมย์ จำกัด (มหาชน) · ระบบบริหารจัดการพื้นที่ปลูกอ้อย (SCMS-BRS)</p>
    </div>
    <div class="doc-meta">
      <div><strong>วันที่ออกเอกสาร:</strong> ${esc(formatThaiDate(new Date()))}</div>
      <div>เอกสารประกอบการขอเบิกปุ๋ย วัสดุปรับปรุงดิน และท่อนพันธุ์</div>
    </div>
  </div>

  <div class="summary-bar">
    <div class="farmer-info">
      <div><strong>เกษตรกร:</strong> ${esc(report.farmerName)} &nbsp;|&nbsp; <strong>รหัสโควตา BRR:</strong> ${esc(report.quotaCode)}</div>
      <div><strong>แปลงที่ประเมิน:</strong> ${esc(report.plotLabel)} &nbsp;|&nbsp; <strong>พื้นที่รวม:</strong> ${fmtNum(report.totalAreaRai, 2)} ไร่</div>
      ${report.locationLabel ? `<div><strong>พื้นที่ตั้งแปลง:</strong> ${esc(report.locationLabel)}</div>` : ''}
    </div>
    <div class="score-box">
      <div class="lbl">ความเหมาะสมของดิน</div>
      <div class="cls">ระดับ ${esc(report.suitabilityClass)}</div>
      ${report.suitabilityScore != null ? `<div class="pts">คะแนน ${fmtNum(report.suitabilityScore, 1)} / 100</div>` : ''}
    </div>
  </div>

  <div class="section">
    <div class="sec-title">1. ค่าวิเคราะห์ดินที่ใช้ในการประเมิน</div>
    <div class="soil-grid">
      <div class="soil-cell"><div class="s-lbl">ความเป็นกรด-ด่าง (pH)</div><div class="s-val">${report.soil.ph ?? '-'}</div></div>
      <div class="soil-cell"><div class="s-lbl">อินทรียวัตถุ (OM %)</div><div class="s-val">${report.soil.om != null ? report.soil.om + '%' : '-'}</div></div>
      <div class="soil-cell"><div class="s-lbl">ไนโตรเจน N (ppm)</div><div class="s-val">${report.soil.n ?? '-'}</div></div>
      <div class="soil-cell"><div class="s-lbl">ฟอสฟอรัส P (ppm)</div><div class="s-val">${report.soil.p ?? '-'}</div></div>
      <div class="soil-cell"><div class="s-lbl">โพแทสเซียม K (ppm)</div><div class="s-val">${report.soil.k ?? '-'}</div></div>
    </div>
    ${report.soil.source ? `<div class="source-note">แหล่งข้อมูลดิน: ${esc(report.soil.source)}</div>` : ''}
  </div>

  ${economicsHtml}
  ${requisitionHtml}
  ${varietiesHtml}

  <div class="sign-grid">
    <div class="sign-box">
      <div>ลงชื่อ ........................................................... ผู้ขอเบิก</div>
      <div>( ${esc(report.farmerName)} )</div>
      <div>เกษตรกรคู่สัญญา โควตา ${esc(report.quotaCode)}</div>
    </div>
    <div class="sign-box">
      <div>ลงชื่อ ........................................................... ผู้อนุมัติ</div>
      <div>( ........................................................... )</div>
      <div>เจ้าหน้าที่ส่งเสริมการเกษตร บริษัท น้ำตาลบุรีรัมย์ จำกัด (มหาชน)</div>
    </div>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }
  };

  setTimeout(triggerPrint, 350);
}
