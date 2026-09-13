const xlsx = require('xlsx');
const fs = require('fs');
const wb = xlsx.readFile('New Microsoft Excel Worksheet (6).xlsx');
const sheetName = wb.SheetNames[0];
const data = xlsx.utils.sheet_to_json(wb.Sheets[sheetName]);
fs.mkdirSync('frontend/src/assets', { recursive: true });
fs.writeFileSync('frontend/src/assets/data.json', JSON.stringify(data, null, 2));
console.log('Successfully wrote data.json, row count:', data.length);
