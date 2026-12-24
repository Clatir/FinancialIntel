// adapted from ICTTJ src/main/export/xlsx.ts @ 84a8339
import yazl from 'yazl'
import { xlsxParts, type XlsxSheet } from '@shared/export/xlsx'

/** The workbook as a ZIP (XLSX) in memory. */
export async function xlsxBuffer(sheets: XlsxSheet[]): Promise<Buffer> {
  const zip = new yazl.ZipFile()
  const mtime = new Date()
  for (const part of xlsxParts(sheets)) zip.addBuffer(Buffer.from(part.content, 'utf8'), part.path, { mtime })
  zip.end()
  const chunks: Buffer[] = []
  for await (const chunk of zip.outputStream) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks)
}
