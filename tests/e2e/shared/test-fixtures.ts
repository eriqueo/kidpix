import { ToolDefinition } from "./tool-helpers";

/**
 * Complete tool definitions for all KidPix drawing tools
 */
export const TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    id: "pencil",
    name: "Pencil",
    hasSubtools: true,
  },
  {
    id: "line",
    name: "Line",
    hasSubtools: true,
  },
  {
    id: "square",
    name: "Rectangle",
    hasSubtools: true,
  },
  {
    id: "circle",
    name: "Circle",
    hasSubtools: true,
  },
  {
    id: "brush",
    name: "Brush",
    hasSubtools: true,
  },
  {
    id: "jumble",
    name: "Mixer",
    hasSubtools: true,
  },
  {
    id: "paintcan",
    name: "Paint Can",
    hasSubtools: true,
  },
  {
    id: "eraser",
    name: "Eraser",
    hasSubtools: true,
  },
  {
    id: "text",
    name: "Text",
    hasSubtools: true,
  },
  {
    id: "stamp",
    name: "Stamp",
    hasSubtools: true,
  },
  {
    id: "truck",
    name: "Truck",
    hasSubtools: true,
  },
];
