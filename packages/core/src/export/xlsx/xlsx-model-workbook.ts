import { assumptionsSheet, type WorkbookInput } from "./xlsx-sheet-assumptions";
import { projectionSheet } from "./xlsx-sheet-projection";
import { scenariosSheet } from "./xlsx-sheet-scenarios";
import { workbookParts } from "./xlsx-xml";
import { storeZip } from "./xlsx-zip";

export function buildLiveModelXlsx(params: WorkbookInput): Uint8Array {
  return storeZip({
    ...workbookParts(),
    "xl/worksheets/sheet1.xml": assumptionsSheet(params),
    "xl/worksheets/sheet2.xml": projectionSheet(params.model),
    "xl/worksheets/sheet3.xml": scenariosSheet(params.model),
  });
}
