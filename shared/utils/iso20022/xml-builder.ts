/// <reference lib="dom" />

export interface XmlNode {
  tag: string;
  attributes?: Record<string, string>;
  text?: string;
  children: XmlNode[];
}

export interface XmlInsertion {
  path: string;
  value?: string;
  attributes?: Record<string, string>;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function createNode(tag: string): XmlNode {
  return { tag, children: [] };
}

export function insertAtPath(
  root: XmlNode,
  path: string,
  value?: string,
  attributes?: Record<string, string>,
): XmlNode {
  const parts = path.split(".");
  let current = root;
  for (let i = 0; i < parts.length; i++) {
    const tag = parts[i];
    const isLast = i === parts.length - 1;
    let child = current.children.find((c) => c.tag === tag);
    if (!child) {
      child = { tag, children: [] };
      current.children.push(child);
    }
    if (isLast) {
      if (value !== undefined) child.text = value;
      if (attributes) child.attributes = { ...child.attributes, ...attributes };
    }
    current = child;
  }
  return current;
}

export function applyInsertions(root: XmlNode, insertions: XmlInsertion[]): void {
  for (const ins of insertions) {
    insertAtPath(root, ins.path, ins.value, ins.attributes);
  }
}

export function serializeXml(node: XmlNode, indent: number = 0): string {
  const pad = "  ".repeat(indent);
  let attrs = "";
  if (node.attributes) {
    for (const [key, val] of Object.entries(node.attributes)) {
      attrs += ` ${key}="${escapeXml(val)}"`;
    }
  }

  const hasChildren = node.children.length > 0;
  const hasText = node.text !== undefined;

  if (!hasChildren && !hasText) {
    return `${pad}<${node.tag}${attrs}/>`;
  }

  if (!hasChildren && hasText) {
    return `${pad}<${node.tag}${attrs}>${escapeXml(node.text!)}</${node.tag}>`;
  }

  const lines = [`${pad}<${node.tag}${attrs}>`];
  if (hasText) {
    lines.push(`${pad}  ${escapeXml(node.text!)}`);
  }
  for (const child of node.children) {
    lines.push(serializeXml(child, indent + 1));
  }
  lines.push(`${pad}</${node.tag}>`);
  return lines.join("\n");
}

export function buildCainDocument(
  namespace: string,
  rootElementTag: string,
  bodyNode: XmlNode,
): string {
  const root: XmlNode = {
    tag: "Document",
    attributes: { xmlns: namespace },
    children: bodyNode.children.length > 0
      ? [{ tag: rootElementTag, children: bodyNode.children, text: bodyNode.text, attributes: undefined }]
      : [{ tag: rootElementTag, children: [], text: undefined, attributes: undefined }],
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n${serializeXml(root)}`;
}

export function findElement(root: Element, path: string): Element | null {
  const parts = path.split(".");
  let current: Element = root;
  for (const part of parts) {
    const child = Array.from(current.children).find(
      (c) => c.localName === part || c.tagName === part,
    );
    if (!child) return null;
    current = child;
  }
  return current;
}

export function getElementText(root: Element, path: string): string | null {
  const el = findElement(root, path);
  return el?.textContent?.trim() ?? null;
}

export function getElementAttribute(root: Element, path: string, attr: string): string | null {
  const el = findElement(root, path);
  return el?.getAttribute(attr) ?? null;
}
