const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const RAW_DIR = path.join(__dirname, 'raw');
const OUTPUT_XLSX = path.join(__dirname, 'Torii_Stock_Inventory_Report.xlsx');

function parseCsvToAoA(csvText) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  // Convert numeric strings where appropriate so the generated xlsx mirrors native Excel cells
  return rows.map((r) =>
    r.map((cell) => {
      if (cell === '') return '';
      if (/^-?\d+$/.test(cell)) return Number(cell);
      return cell;
    })
  );
}

function buildSourceWorkbook(targetPath = OUTPUT_XLSX) {
  const wb = XLSX.utils.book_new();
  const sheets = [
    { name: 'Total Stock Summary', file: 'Total Stock Summary.csv' },
    { name: 'Iteam-Wise Stock', file: 'Iteam-Wise Stock.csv' },
    { name: 'Floor-Wise Reports', file: 'Floor-Wise Reports.csv' },
  ];

  for (const s of sheets) {
    const csvContent = fs.readFileSync(path.join(RAW_DIR, s.file), 'utf8');
    const aoa = parseCsvToAoA(csvContent);
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    XLSX.utils.book_append_sheet(wb, ws, s.name);
  }

  XLSX.writeFile(wb, targetPath);
  return targetPath;
}

if (require.main === module) {
  const out = buildSourceWorkbook();
  console.log(`Built Excel workbook at: ${out}`);
}

module.exports = { buildSourceWorkbook, OUTPUT_XLSX };
