const CONTROL_CHAR_PATTERN = /[\x00-\x08\x0b-\x0c\x0e-\x1f\x7f]/g;

export function parseCsv(text, options = {}) {
  const {
    maxRows = 100,
    allowOverflow = false,
    trimHeaders = true,
    trimValues = true,
  } = options;

  if (typeof text !== "string" || text.trim().length === 0) {
    return { headers: [], rows: [], overflow: false };
  }

  const rows = [];
  let currentField = "";
  let currentRow = [];
  let inQuotes = false;

  const pushField = () => {
    const cleaned = cleanField(currentField, trimValues);
    currentRow.push(cleaned);
    currentField = "";
  };

  const pushRow = () => {
    if (currentRow.length === 0) {
      return;
    }
    rows.push(currentRow);
    currentRow = [];
  };

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        const next = text[i + 1];
        if (next === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      continue;
    }

    if (char === ",") {
      pushField();
      continue;
    }

    if (char === "\r") {
      const next = text[i + 1];
      if (next === "\n") {
        i += 1;
      }
      pushField();
      pushRow();
      continue;
    }

    if (char === "\n") {
      pushField();
      pushRow();
      continue;
    }

    currentField += char;
  }

  pushField();
  pushRow();

  if (rows.length === 0) {
    return { headers: [], rows: [], overflow: false };
  }

  const headers = (rows.shift() ?? []).map((header) =>
    trimHeaders ? header.trim() : header
  );

  const mapped = [];
  let overflow = false;

  for (let index = 0; index < rows.length; index += 1) {
    if (index >= maxRows && !allowOverflow) {
      overflow = true;
      break;
    }
    const rawRow = rows[index];
    if (rawRow.every((cell) => cell === "")) {
      continue;
    }
    const entry = {};
    headers.forEach((header, headerIndex) => {
      if (!header) {
        return;
      }
      entry[header] = rawRow[headerIndex] ?? "";
    });
    mapped.push(entry);
  }

  return { headers, rows: mapped, overflow };
}

export function stringifyCsv(rows, options = {}) {
  const { headers } = options;
  if (!Array.isArray(rows) || rows.length === 0) {
    return "";
  }

  const finalHeaders =
    headers && headers.length > 0
      ? headers
      : Object.keys(rows[0] ?? {}).filter(Boolean);

  const escapeField = (value) => {
    const text = cleanField(value, false);
    if (text.includes('"') || text.includes(",") || text.includes("\n")) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  };

  const headerLine = finalHeaders.map(escapeField).join(",");
  const dataLines = rows.map((row) =>
    finalHeaders.map((header) => escapeField(row[header] ?? "")).join(",")
  );

  return [headerLine, ...dataLines].join("\r\n");
}

function cleanField(value, trim) {
  if (value == null) {
    return "";
  }
  const coerced = String(value).replace(CONTROL_CHAR_PATTERN, "");
  return trim ? coerced.trim() : coerced;
}

// Inline tests
const shouldRunCsvTests =
  typeof window === "undefined" || ["localhost", "127.0.0.1"].includes(window.location.hostname);

if (shouldRunCsvTests) {
  const sampleCsv = `Date,Task,Notes,XP
2025-11-12,"Reach out to ""Summit"" team","Introduce with context",120
2025-11-13,"Follow up, confirm time","Line two
Line three",80`;

  const parsed = parseCsv(sampleCsv);
  console.assert(parsed.rows.length === 2, "CSV parser should yield two rows");
  console.assert(
    parsed.rows[0].Task === 'Reach out to "Summit" team',
    "CSV parser should preserve escaped quotes"
  );
  console.assert(
    parsed.rows[1].Notes.includes("Line three"),
    "CSV parser should support embedded newlines"
  );
  console.assert(
    stringifyCsv(parsed.rows, { headers: parsed.headers }).includes('""'),
    "CSV stringify should double quotes"
  );
}

