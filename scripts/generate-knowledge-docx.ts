/**
 * generate-knowledge-docx.ts
 * Generates a detailed Microsoft Word (.docx) knowledge base compiling every
 * topic, summary, content block, keyword, and FAQ from src/data/chatbot/knowledge.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { ALL_KNOWLEDGE_ITEMS, type KnowledgeItem } from "../src/data/chatbot/knowledge";

async function main() {
  const byCategory = new Map<string, KnowledgeItem[]>();
  for (const item of ALL_KNOWLEDGE_ITEMS) {
    const list = byCategory.get(item.category) ?? [];
    list.push(item);
    byCategory.set(item.category, list);
  }

  const children: Paragraph[] = [
    new Paragraph({
      text: "KCT PULSE — Comprehensive Knowledge Base",
      heading: HeadingLevel.TITLE,
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `Kumaraguru College of Technology · ${ALL_KNOWLEDGE_ITEMS.length} Topics across ${byCategory.size} Categories · Generated ${new Date().toISOString().slice(0, 10)}`,
          italics: true,
        }),
      ],
      spacing: { after: 240 },
    }),
    new Paragraph({
      text: "Table of Categories",
      heading: HeadingLevel.HEADING_1,
    }),
  ];

  let catIndex = 1;
  for (const [category, items] of byCategory) {
    children.push(
      new Paragraph({
        text: `${catIndex}. ${category} (${items.length} topics)`,
        spacing: { after: 80 },
      }),
    );
    catIndex++;
  }

  for (const [category, items] of byCategory) {
    children.push(
      new Paragraph({
        text: category,
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 320, after: 120 },
      }),
    );

    for (const item of items) {
      children.push(
        new Paragraph({
          text: item.title,
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 200, after: 80 },
        }),
      );

      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: "Topic ID: ", bold: true }),
            new TextRun({ text: item.id }),
          ],
          spacing: { after: 60 },
        }),
      );

      if (item.summary) {
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: "Summary: ", bold: true }),
              new TextRun({ text: item.summary }),
            ],
            spacing: { after: 100 },
          }),
        );
      }

      const contentLines = item.content.split(/\r?\n/).filter((l) => l.trim().length > 0);
      for (const line of contentLines) {
        children.push(
          new Paragraph({
            text: line.trim(),
            spacing: { after: 60 },
          }),
        );
      }

      if (item.keywords?.length > 0) {
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: "Keywords: ", bold: true }),
              new TextRun({ text: item.keywords.join(", ") }),
            ],
            spacing: { before: 60, after: 60 },
          }),
        );
      }

      if (item.suggestedQuestions && item.suggestedQuestions.length > 0) {
        children.push(
          new Paragraph({
            children: [new TextRun({ text: "Suggested Questions:", bold: true })],
            spacing: { before: 60, after: 40 },
          }),
        );
        for (const q of item.suggestedQuestions) {
          children.push(
            new Paragraph({
              text: `• ${q}`,
              spacing: { after: 40 },
            }),
          );
        }
      }
    }
  }

  const doc = new Document({
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });

  const buffer = await Packer.toBuffer(doc);
  const publicDir = join(process.cwd(), "public");
  mkdirSync(publicDir, { recursive: true });
  const outPath = join(publicDir, "kct-pulse-knowledge-base.docx");
  writeFileSync(outPath, buffer);
  console.log(
    `Generated ${outPath} (${Math.round(buffer.length / 1024)} KB, ${ALL_KNOWLEDGE_ITEMS.length} topics, ${byCategory.size} categories).`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
