export const ACCEPT = ".pdf,.docx,.doc,.txt,.md,.csv,.xlsx,.pptx";

const COLORS = {
  pdf: "#e5484d",
  docx: "#3b82f6",
  doc: "#3b82f6",
  txt: "#8b8fa3",
  md: "#8b8fa3",
  csv: "#16a34a",
  xlsx: "#16a34a",
  pptx: "#f97316",
};

export const extColor = (ext) => COLORS[ext] || "#8b8fa3";
