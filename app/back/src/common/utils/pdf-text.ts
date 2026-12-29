// eslint-disable-next-line @typescript-eslint/no-require-imports
const { PDFParse } = require('pdf-parse') as {
  PDFParse: new (opts: { data: Buffer }) => {
    load(): Promise<void>;
    getText(): Promise<{ text: string }>;
    destroy(): Promise<void>;
  };
};

/** Saca el texto de un PDF. Uno escaneado devuelve poco o nada. */
export async function extractPdfText(data: Buffer): Promise<string> {
  const parser = new PDFParse({ data });
  try {
    await parser.load();
    return (await parser.getText()).text.trim();
  } finally {
    await parser.destroy();
  }
}
