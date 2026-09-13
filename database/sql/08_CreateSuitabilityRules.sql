/* ============================================================================
   08_CreateSuitabilityRules.sql
   SCMS-BRS — Seeds SUITABILITY_RULES with the EXACT threshold values already
   defined in backend/utils/soil/criteria.js (Land Suitability S1/S2/S3/N,
   per the LDD/FAO "most-limiting factor" framework). No new threshold value
   is invented here — every MinValue/MaxValue below is copied from criteria.js
   NUMERIC/CATEGORICAL tables, and every Recommendation string is drawn from
   the real guidance text already written in backend/utils/soil/improve.js.

   backend/utils/soil/criteria.js and improve.js are NOT modified or deleted
   in this phase (PART 13 rule 1: do not remove existing functionality
   without necessity). This script only gives the SAME values a home in
   SQL Server so a future edit (e.g. tightening the pH range) does not
   require a code deploy — it is a parallel, authoritative copy to migrate
   the application onto in Phase 3.

   Run against SCMS_BRS_DEV, after 07_CreateStoredProcedures.sql.
   ============================================================================ */

USE [SCMS_BRS_DEV];
GO
SET NOCOUNT ON;
GO

/* ---------------------------------------------------------------------------
   Numeric factors — Operator = 'BETWEEN', ranges copied verbatim from
   criteria.js NUMERIC.<factor>.ranges. NULL bound = unbounded on that side.
   A MinValue/MaxValue of (-1,-1) is intentional: criteria.js encodes "this
   factor can never fall to N" that way (om, phosphorus, potassium) — the
   range is impossible to satisfy by design, not a data-entry mistake.
   --------------------------------------------------------------------------- */

-- pH (Priority 2 — adjusted before fertilizer per improve.js step order)
INSERT INTO dbo.SUITABILITY_RULES (Factor, Operator, MinValue, MaxValue, Score, Level, Recommendation, Priority, SourceRef) VALUES
(N'ph', N'BETWEEN', 6.0, 7.5,  100, N'S1', NULL, 2, N'LDD-CHEM / LDD-FRAME'),
(N'ph', N'BETWEEN', 5.5, 8.0,  75,  N'S2', N'ดินเป็นกรด/ด่างเล็กน้อย แนะนำใส่ปูนโดโลไมต์/ปูนขาวปรับ pH ไถคลุกลงดินและทิ้งไว้ 2–4 สัปดาห์ก่อนปลูก/ใส่ปุ๋ย', 2, N'LDD-CHEM / LDD-FRAME'),
(N'ph', N'BETWEEN', 4.5, 8.5,  50,  N'S3', N'ดินเป็นกรด/ด่างชัดเจน ธาตุอาหารถูกตรึงมาก แนะนำใส่ปูนโดโลไมต์/ปูนขาวตามอัตราที่เหมาะกับระดับ pH ก่อนปลูก', 2, N'LDD-CHEM / LDD-FRAME'),
(N'ph', N'BETWEEN', 0,   14,   25,  N'N',  N'ดินเป็นกรด/ด่างรุนแรงเกินกว่าจะปรับด้วยปูนในระยะสั้น ควรพิจารณาพื้นที่อื่นหรือปรับปรุงระยะยาวก่อนลงทุนปลูก', 2, N'LDD-CHEM / LDD-FRAME');

-- OM (Organic Matter) — Priority 3, never rated N by design (see note above)
INSERT INTO dbo.SUITABILITY_RULES (Factor, Operator, MinValue, MaxValue, Score, Level, Recommendation, Priority, SourceRef) VALUES
(N'om', N'BETWEEN', 2.5,  NULL, 100, N'S1', NULL, 3, N'LDD-CHEM'),
(N'om', N'BETWEEN', 1.5,  2.5,  75,  N'S2', N'อินทรียวัตถุต่ำปานกลาง แนะนำเพิ่มปุ๋ยคอก/ปุ๋ยหมัก หรือไถกลบตอซังอ้อยแทนการเผา', 3, N'LDD-CHEM'),
(N'om', N'BETWEEN', 0,    1.5,  50,  N'S3', N'อินทรียวัตถุต่ำ ดินจับตัวแน่น อุ้มน้ำ/ธาตุอาหารได้น้อย แนะนำใส่ปุ๋ยคอก/ปุ๋ยหมักตามอัตราที่แนะนำต่อไร่', 3, N'LDD-CHEM'),
(N'om', N'BETWEEN', -1,   -1,   0,   N'N',  NULL, 3, N'LDD-CHEM');

-- Phosphorus (Avail. P, mg/kg) — Priority 4
INSERT INTO dbo.SUITABILITY_RULES (Factor, Operator, MinValue, MaxValue, Score, Level, Recommendation, Priority, SourceRef) VALUES
(N'phosphorus', N'BETWEEN', 25, NULL, 100, N'S1', NULL, 4, N'LDD-CHEM'),
(N'phosphorus', N'BETWEEN', 15, 25,   75,  N'S2', N'ฟอสฟอรัสต่ำปานกลาง กระทบการตั้งตัวของอ้อยช่วงแรก แนะนำเสริมปุ๋ยฟอสเฟต (0-46-0/TSP) รองพื้นตอนปลูก', 4, N'LDD-CHEM'),
(N'phosphorus', N'BETWEEN', 0,  15,   50,  N'S3', N'ฟอสฟอรัสต่ำ แนะนำเสริมปุ๋ยฟอสเฟต (0-46-0/TSP) ตามอัตราที่แนะนำต่อไร่ รองพื้นตอนปลูก', 4, N'LDD-CHEM'),
(N'phosphorus', N'BETWEEN', -1, -1,   0,   N'N',  NULL, 4, N'LDD-CHEM');

-- Potassium (Exch. K, mg/kg) — Priority 4
INSERT INTO dbo.SUITABILITY_RULES (Factor, Operator, MinValue, MaxValue, Score, Level, Recommendation, Priority, SourceRef) VALUES
(N'potassium', N'BETWEEN', 90, NULL, 100, N'S1', NULL, 4, N'LDD-CHEM'),
(N'potassium', N'BETWEEN', 60, 90,   75,  N'S2', N'โพแทสเซียมต่ำปานกลาง กระทบการสร้างน้ำตาลและความแข็งแรงของลำอ้อย แนะนำเสริมปุ๋ยโพแทช (0-0-60/MOP) ช่วงอ้อยย่างปล้อง', 4, N'LDD-CHEM'),
(N'potassium', N'BETWEEN', 0,  60,   50,  N'S3', N'โพแทสเซียมต่ำ แนะนำเสริมปุ๋ยโพแทช (0-0-60/MOP) ตามอัตราที่แนะนำต่อไร่ ช่วงอ้อยย่างปล้อง', 4, N'LDD-CHEM'),
(N'potassium', N'BETWEEN', -1, -1,   0,   N'N',  NULL, 4, N'LDD-CHEM');

-- EC (salinity, dS/m) — Priority 5, last step per improve.js (salt management after everything else)
INSERT INTO dbo.SUITABILITY_RULES (Factor, Operator, MinValue, MaxValue, Score, Level, Recommendation, Priority, SourceRef) VALUES
(N'ec', N'BETWEEN', 0, 2,    100, N'S1', NULL, 5, N'LDD-FRAME'),
(N'ec', N'BETWEEN', 2, 4,    75,  N'S2', N'ดินเริ่มมีความเค็ม แนะนำให้น้ำล้างเกลือในแปลงที่ระบายน้ำดี ร่วมกับใส่ยิปซัมตามความจำเป็น', 5, N'LDD-FRAME'),
(N'ec', N'BETWEEN', 4, 8,    50,  N'S3', N'ดินมีความเค็ม รากดูดน้ำยาก อ้อยแคระแกร็น แนะนำล้างเกลือและใส่ยิปซัมตามอัตราที่แนะนำต่อไร่', 5, N'LDD-FRAME'),
(N'ec', N'BETWEEN', 8, NULL, 25,  N'N',  N'ดินเค็มรุนแรง ควรพิจารณาพื้นที่อื่นหรือวางแผนจัดการความเค็มระยะยาวก่อนลงทุนปลูก', 5, N'LDD-FRAME');

-- Rooting depth (cm) — Priority 1, physical structure fixed first per improve.js
INSERT INTO dbo.SUITABILITY_RULES (Factor, Operator, MinValue, MaxValue, Score, Level, Recommendation, Priority, SourceRef) VALUES
(N'depth', N'BETWEEN', 100, NULL, 100, N'S1', NULL, 1, N'LDD-FRAME (พืชไร่)'),
(N'depth', N'BETWEEN', 50,  100,  75,  N'S2', N'หน้าดินลึกปานกลาง รากชอนไชได้พอสมควร ติดตามการอุ้มน้ำ/ธาตุอาหารให้เพียงพอ', 1, N'LDD-FRAME (พืชไร่)'),
(N'depth', N'BETWEEN', 25,  50,   50,  N'S3', N'ชั้นดินตื้น รากอ้อยชอนไชได้จำกัด แนะนำไถระเบิดดินดาน (subsoiling) ลึก 40–50 ซม. ในช่วงดินแห้งก่อนปลูก', 1, N'LDD-FRAME (พืชไร่)'),
(N'depth', N'BETWEEN', 0,   25,   25,  N'N',  N'หน้าดินตื้นมาก ข้อจำกัดรุนแรงต่อระบบราก ควรพิจารณาพื้นที่อื่นหรือปรับปรุงโครงสร้างดินระยะยาวก่อนลงทุน', 1, N'LDD-FRAME (พืชไร่)');

-- Slope (%) — Priority 1
INSERT INTO dbo.SUITABILITY_RULES (Factor, Operator, MinValue, MaxValue, Score, Level, Recommendation, Priority, SourceRef) VALUES
(N'slope', N'BETWEEN', 0,  5,    100, N'S1', NULL, 1, N'LDD-FRAME (ชั้นความลาดชัน A-E)'),
(N'slope', N'BETWEEN', 5,  12,   75,  N'S2', N'พื้นที่ลาดชันเล็กน้อย เสี่ยงชะล้างหน้าดิน แนะนำปลูกตามแนวระดับ', 1, N'LDD-FRAME (ชั้นความลาดชัน A-E)'),
(N'slope', N'BETWEEN', 12, 20,   50,  N'S3', N'พื้นที่ลาดชัน เสี่ยงหน้าดินและธาตุอาหารถูกชะล้าง แนะนำทำร่อง/คันดินตามแนวระดับ หรือปลูกหญ้าแฝกกันดินไหล', 1, N'LDD-FRAME (ชั้นความลาดชัน A-E)'),
(N'slope', N'BETWEEN', 20, NULL, 25,  N'N',  N'พื้นที่ลาดชันมาก ความเสี่ยงชะล้างรุนแรง ควรพิจารณาพื้นที่อื่นหรือทำขั้นบันไดดินก่อนลงทุน', 1, N'LDD-FRAME (ชั้นความลาดชัน A-E)');

/* ---------------------------------------------------------------------------
   Categorical factors — Operator = 'EQ', CategoricalValue holds the option
   key from criteria.js CATEGORICAL.<factor>.options (drainage / texture).
   --------------------------------------------------------------------------- */

-- Drainage class — Priority 1 (structural fix, same step as depth/slope)
INSERT INTO dbo.SUITABILITY_RULES (Factor, Operator, CategoricalValue, Score, Level, Recommendation, Priority, SourceRef) VALUES
(N'drainage', N'EQ', N'well',      100, N'S1', NULL, 1, N'LDD-FRAME (drainage class)'),
(N'drainage', N'EQ', N'moderate',  100, N'S1', NULL, 1, N'LDD-FRAME (drainage class)'),
(N'drainage', N'EQ', N'imperfect', 75,  N'S2', N'ดินระบายน้ำค่อนข้างเลว แนะนำทำร่องระบายน้ำ/ยกร่องปลูกให้สูงขึ้น', 1, N'LDD-FRAME (drainage class)'),
(N'drainage', N'EQ', N'poor',      50,  N'S3', N'ดินระบายน้ำเลว เสี่ยงน้ำขังรากเน่า แนะนำทำร่องระบายน้ำรอบแปลง ยกร่องปลูกให้สูงขึ้น หรือปรับระดับให้น้ำไหลออกได้', 1, N'LDD-FRAME (drainage class)'),
(N'drainage', N'EQ', N'very_poor', 25,  N'N',  N'ดินระบายน้ำเลวมาก/น้ำขัง ควรพิจารณาพื้นที่อื่นหรือลงทุนระบบระบายน้ำขนาดใหญ่ก่อนปลูก', 1, N'LDD-FRAME (drainage class)');

-- Soil texture — Priority 3 (grouped with organic-matter step per improve.js)
INSERT INTO dbo.SUITABILITY_RULES (Factor, Operator, CategoricalValue, Score, Level, Recommendation, Priority, SourceRef) VALUES
(N'texture', N'EQ', N'loam',       100, N'S1', NULL, 3, N'LDD-FRAME'),
(N'texture', N'EQ', N'clay_loam',  100, N'S1', N'เนื้อดินร่วนเหนียว อุ้มน้ำและธาตุอาหารดี แต่จับตัวแน่นได้ถ้าจัดการไม่เหมาะ แนะนำไถพรวนตอนความชื้นเหมาะสมและรักษาระดับอินทรียวัตถุ', 3, N'LDD-FRAME'),
(N'texture', N'EQ', N'sandy_loam', 75,  N'S2', N'เนื้อดินร่วนปนทราย อุ้มน้ำ/ธาตุอาหารปานกลาง แนะนำเพิ่ม/รักษาอินทรียวัตถุ และแบ่งใส่ปุ๋ยหลายครั้งลดการชะล้าง', 3, N'LDD-FRAME'),
(N'texture', N'EQ', N'clay',       75,  N'S2', N'เนื้อดินเหนียว แน่นทึบ ระบายน้ำ/อากาศไม่ดี แนะนำเพิ่มอินทรียวัตถุและไถพรวนตอนความชื้นเหมาะสม (ไม่ไถตอนเปียกหรือแห้งจัด)', 3, N'LDD-FRAME'),
(N'texture', N'EQ', N'silt',       75,  N'S2', N'เนื้อดินทรายแป้ง ข้อจำกัดปานกลาง แนะนำเพิ่ม/รักษาอินทรียวัตถุและจัดการน้ำให้สม่ำเสมอ', 3, N'LDD-FRAME'),
(N'texture', N'EQ', N'sandy',      50,  N'S3', N'เนื้อดินเป็นทราย อุ้มน้ำ/ธาตุอาหารน้อย ธาตุอาหารถูกชะล้างง่าย แนะนำเพิ่มอินทรียวัตถุ ใส่ปุ๋ยทีละน้อยแต่บ่อยครั้ง คลุมดินลดการระเหย', 3, N'LDD-FRAME'),
(N'texture', N'EQ', N'gravel',     50,  N'S3', N'เนื้อดินปนกรวด/ลูกรัง หน้าดินตื้น อุ้มน้ำจำกัด แนะนำเพิ่มอินทรียวัตถุบนหน้าดิน หลีกเลี่ยงไถลึกที่นำกรวดขึ้นมา ทำคันดินกันการชะล้าง', 3, N'LDD-FRAME');
GO

PRINT 'SUITABILITY_RULES seeded from criteria.js/improve.js. Proceed with 09_DataValidation.sql.';
GO
