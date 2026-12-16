const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const pkg = "http://schemas.openxmlformats.org/package/2006";
export const names = ["Assumptions & Base", "FCFF Projection", "Scenarios & Bridge"] as const;

function stripInvalidXml10Chars(s: string): string {
  const out: string[] = [];
  for (const ch of s) {
    const code = ch.codePointAt(0) ?? 0;
    const valid =
      code === 0x09 ||
      code === 0x0a ||
      code === 0x0d ||
      (code >= 0x20 && code <= 0xd7ff) ||
      (code >= 0xe000 && code <= 0xfffd) ||
      (code >= 0x10000 && code <= 0x10ffff);
    if (valid) out.push(ch);
  }
  return out.join("");
}

function escapeXmlEntities(s: string) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function escapeXml(s: string) {
  return escapeXmlEntities(stripInvalidXml10Chars(s));
}
export function column(i: number): string {
  const letter = String.fromCharCode(65 + (i % 26));
  return i < 26 ? letter : column(Math.floor(i / 26) - 1) + letter;
}
export function formula(expression: string, value: number) {
  return { expression, value };
}
export type Cell = string | number | ReturnType<typeof formula>;

function neutralizeSpreadsheetString(value: string): string {
  const trimmedStart = value.replace(/^[\s\t\r\n]+/, "");
  const isStrictNumber = /^-?\d+(?:\.\d+)?$/.test(trimmedStart);
  const formulaRisk =
    !isStrictNumber && (/^[=+\-@\t\r\n|]/.test(value) || /^[=+\-@|]/.test(trimmedStart));
  return formulaRisk ? `'${value}` : value;
}

function cellXml(ref: string, cell: Cell) {
  if (typeof cell === "string") {
    const safe = escapeXmlEntities(neutralizeSpreadsheetString(stripInvalidXml10Chars(cell)));
    return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${safe}</t></is></c>`;
  }
  if (typeof cell === "number") {
    const val = Number.isFinite(cell) ? cell : 0;
    return `<c r="${ref}"><v>${val}</v></c>`;
  }
  const val = Number.isFinite(cell.value) ? cell.value : 0;
  return `<c r="${ref}"><f>${escapeXml(cell.expression)}</f><v>${val}</v></c>`;
}
export function sheet(rows: Cell[][]) {
  const data = rows
    .map(
      (row, i) =>
        `<row r="${i + 1}">${row.map((cell, j) => cellXml(`${column(j)}${i + 1}`, cell)).join("")}</row>`,
    )
    .join("");
  return `<worksheet xmlns="${main}"><cols><col min="1" max="1" width="32" customWidth="1"/><col min="2" max="21" width="18" customWidth="1"/></cols><sheetData>${data}</sheetData></worksheet>`;
}
const relationship = (id: number, type: string, target: string) =>
  `<Relationship Id="rId${id}" Type="${office}/${type}" Target="${target}"/>`;
const relationships = (body: string) =>
  `<Relationships xmlns="${pkg}/relationships">${body}</Relationships>`;
const override = (path: string, type: string) =>
  `<Override PartName="/xl/${path}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${type}+xml"/>`;

export function workbookParts() {
  const sheets = names
    .map((name, i) => `<sheet name="${escapeXml(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join("");
  const paths = names.map((_, i) => `worksheets/sheet${i + 1}`);
  return {
    "[Content_Types].xml": `<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${override("workbook", "sheet.main")}${override("styles", "styles")}${paths.map((p) => override(p, "worksheet")).join("")}</Types>`,
    "_rels/.rels": relationships(relationship(1, "officeDocument", "xl/workbook.xml")),
    "xl/workbook.xml": `<workbook xmlns="${main}" xmlns:r="${office}"><sheets>${sheets}</sheets><calcPr fullCalcOnLoad="1"/></workbook>`,
    "xl/_rels/workbook.xml.rels": relationships(
      paths.map((p, i) => relationship(i + 1, "worksheet", `${p}.xml`)).join("") +
        relationship(4, "styles", "styles.xml"),
    ),
    "xl/styles.xml": `<styleSheet xmlns="${main}"><fonts count="1"><font><sz val="11"/><color rgb="FF252525"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="1"><xf xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
  };
}
