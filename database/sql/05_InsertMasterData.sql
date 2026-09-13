/* ============================================================================
   05_InsertMasterData.sql
   SCMS-BRS — Seed "true" reference/master data: values that are fixed,
   small, and known ahead of time. Run against SCMS_BRS_DEV, after
   04_CreateIndexes.sql.

   IMPORTANT — what is NOT seeded here, and why:
   - The ~150 distinct chemical-fertilizer NPK formulas found in
     สูตรปุ๋ยรอบ1-4 (e.g. "15-5-30", "20-8-20") and the ~24 branded product
     columns at the end of the source workbook (e.g. "ปุ๋ยเคมีสูตร 13-6-27 +
     1Mg + 0.3B") are NOT hand-typed into this script. Several of those
     branded column headers contain zero-width/invisible Unicode characters
     that are impossible to reproduce reliably by hand — a single mistyped
     character would silently create a duplicate FERTILIZERS row and break
     the FK match during migration. Those are populated programmatically,
     byte-exact from the real data, by 10_MigrationPlan.sql
     (INSERT ... SELECT DISTINCT ... FROM stg_SugarcaneRaw).
   - CROP loss type names (crop_loss_id 1-7) are not seeded: the source
     workbook only carries the numeric id, never a text label for it. See
     "Data that cannot be imported" in the design notes.
   All values below were extracted directly from the real source file
   ("New Microsoft Excel Worksheet (6).xlsx", sheet "สำเนา", 30,364 rows) —
   none are invented.
   ============================================================================ */

USE [SCMS_BRS_DEV];
GO
SET NOCOUNT ON;
GO

/* ---------------------------------------------------------------------------
   ROLES  (PART 11 requirement: ADMIN / MANAGER / STAFF / FARMER)
   --------------------------------------------------------------------------- */
INSERT INTO dbo.ROLES (RoleCode, RoleName, Description) VALUES
    (N'ADMIN',   N'ผู้ดูแลระบบ',        N'Full access to all modules and configuration'),
    (N'MANAGER', N'ผู้จัดการ',          N'Zone/section-level oversight, approves assessments'),
    (N'STAFF',   N'เจ้าหน้าที่',         N'Data entry: farmers, plots, soil, cultivation'),
    (N'FARMER',  N'เกษตรกร',            N'Read-only access scoped to their own farmer/plot records');
GO

/* ---------------------------------------------------------------------------
   SUGARCANE_TYPES — verified TypeCode -> TypeName pairs from the source
   (ประเภทอ้อย -> ชื่อประเภทอ้อย)
   --------------------------------------------------------------------------- */
INSERT INTO dbo.SUGARCANE_TYPES (TypeCode, TypeName) VALUES
    (N'ER',  N'ปลายฝนขยาย'),
    (N'SR',  N'ต้นฝน'),
    (N'ST1', N'ตอ1'),
    (N'ST2', N'ตอ2'),
    (N'ST3', N'ตอ3'),
    (N'ST>', N'>ตอ3'),
    (N'STR', N'อ้อยตอ6,000'),
    (N'ERO', N'ปลายฝนรื้อตอ');
GO

/* ---------------------------------------------------------------------------
   SUGARCANE_VARIETIES — 17 distinct values found in ชื่อพันธุ์
   --------------------------------------------------------------------------- */
INSERT INTO dbo.SUGARCANE_VARIETIES (VarietyName) VALUES
    (N'ขอนแก่น 3'), (N'ขอนแก่น 4'), (N'ขอนแก่น 80'),
    (N'KPS01-12'), (N'CSB08-108'), (N'CSB15-144'), (N'CSB08-111'),
    (N'CSB15-221'), (N'CSB06-4-162'), (N'CSB08-99'),
    (N'K88-92'), (N'K95-84'), (N'K07-250'), (N'LK92-11'),
    (N'เม็ดขนุน'), (N'ไข่หวาน'), (N'อื่น ๆ');
GO

/* ---------------------------------------------------------------------------
   PLANT_DISEASES — 4 distinct values found across โรคพืช1/โรคพืช2/โรคพืช3
   --------------------------------------------------------------------------- */
INSERT INTO dbo.PLANT_DISEASES (DiseaseName) VALUES
    (N'ใบขาว'), (N'แส้ดำ'), (N'เหี่ยวเน่า'), (N'อื่นๆ');
GO

/* ---------------------------------------------------------------------------
   PESTS — 9 distinct values found across แมลง1/แมลง2/แมลง3
   ("ไม่มีแมลง" = "no pest" flag, intentionally excluded from the master list)
   --------------------------------------------------------------------------- */
INSERT INTO dbo.PESTS (PestName) VALUES
    (N'หนอนกอลายจุดเล็ก'), (N'หนอนกอลายจุดใหญ่'), (N'หนอนกอสีขาว'),
    (N'หนอนกอสีชมพู'), (N'ด้วงหนวดยาวอ้อย'), (N'เพลี้ยอ่อนสำลี'),
    (N'เพลี้ยแป้งสีชมพู'), (N'ปลวก'), (N'แมลงนูนหลวง');
GO

/* ---------------------------------------------------------------------------
   FERTILIZERS — curated, safe-to-hand-type subset only:
     1) The 9 organic-fertilizer categories found in ประเภทปุ๋ยอินทรีย์
     2) Two generic dolomite/lime entries (the existing wizard/criteria.js
        economics model already prices "lime_kg" as a single line item —
        see backend/utils/soil/costs.js)
   The long tail of chemical NPK formulas is populated by 10_MigrationPlan.sql.
   --------------------------------------------------------------------------- */
INSERT INTO dbo.FERTILIZERS (FertilizerName, FertilizerType, Formula, Unit) VALUES
    (N'อินทรีย์ผง',            N'Organic',  NULL, N'กก.'),
    (N'อินทรีย์เม็ด',           N'Organic',  NULL, N'กก.'),
    (N'อินทรีย์ตลาด',           N'Organic',  NULL, N'กก.'),
    (N'ขี้วัว/ควาย',            N'Organic',  NULL, N'กก.'),
    (N'ขี้ไก่',                N'Organic',  NULL, N'กก.'),
    (N'เทกอง',                 N'Organic',  NULL, N'กก.'),
    (N'เทกอง+โดโลไมท์',        N'Organic',  NULL, N'กก.'),
    (N'อื่นๆ (อินทรีย์)',       N'Organic',  NULL, N'กก.'),
    (N'ปุ๋ยอินทรีย์เคมีปลาบิน สูตร 6-3-3', N'Organic', N'6-3-3', N'กก.'),
    (N'โดโลไมต์/ปูนขาว (ทั่วไป)', N'Dolomite', NULL, N'กก.');
GO

PRINT 'Master data seeded (Roles, SugarcaneTypes, Varieties, Diseases, Pests, curated Fertilizers).';
PRINT 'Chemical NPK formulas and branded fertilizer products are populated in 10_MigrationPlan.sql.';
PRINT 'Proceed with 06_CreateViews.sql.';
GO
