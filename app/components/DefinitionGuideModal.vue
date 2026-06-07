<template>
  <Dialog
    v-model:visible="visible"
    header="Custom Specification Guide"
    modal
    :draggable="false"
    :style="{ width: '60rem', maxWidth: '90vw' }"
    :content-style="{ padding: 0 }"
    @hide="onHide"
  >
    <div ref="scrollEl" class="guide-scroll">
      <div class="guide" v-html="rendered" />
    </div>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import MarkdownIt from "markdown-it";

const props = defineProps<{
  open: boolean;
  scrollToSection?: string;
}>();
const emit = defineEmits<{ close: [] }>();

const md = new MarkdownIt({ html: false, linkify: true, breaks: false });

const defaultHeadingOpen =
  md.renderer.rules.heading_open ||
  ((tokens: any[], idx: number, options: any, _env: any, self: any) =>
    self.renderToken(tokens, idx, options));

md.renderer.rules.heading_open = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  if (token.tag === "h2") {
    const inline = tokens[idx + 1];
    if (inline?.children?.length) {
      const text = inline.children.map((t: any) => t.content).join("");
      const slug = text
        .toLowerCase()
        .replace(/[^\w\s-]/g, "")
        .replace(/\s+/g, "-");
      token.attrSet("id", slug);
    }
  }
  return defaultHeadingOpen(tokens, idx, options, env, self);
};

const guideContent = `
# Custom Specification Guide

A custom specification overrides or extends the built-in ISO 8583:1987 data
element definitions. You build the spec here, export it as JSON, and either
re-import it later or apply it to the current parser/builder for use across all
tabs.

## File format

\`\`\`json
{
  "title": "My Custom Spec",
  "elements": {
    "3": { "name": "Custom Processing Code", "description": "Override" },
    "112": {
      "name": "Custom Field",
      "format": "ans",
      "lengthType": "lllvar",
      "maxLength": 999
    }
  }
}
\`\`\`

- **title** — display label for the spec
- **elements** — map of element ID (1–128) to field overrides

## Element fields

- **name** — display name
- **format** — one of \`n\` | \`an\` | \`ans\` | \`b\` | \`z\` (see Format Types)
- **lengthType** — one of \`fixed\` | \`llvar\` | \`lllvar\` (see Length Types)
- **maxLength** — positive integer; max characters for the field
- **description** — optional human description
- **tlv** — \`true\` to treat the field's contents as TLV-encoded
- **tlvTags** — map of tag → \`{ name, type, length, description }\`

Overriding an existing element merges with the built-in definition (partial
patches are fine). Adding a new element ID that doesn't exist in the base
requires \`name\`, \`format\`, \`lengthType\`, and \`maxLength\`.

## Format Types

Format describes the character set of the field's value:

- **n** — Numeric only (\`0-9\`). Used for amounts, codes, dates, account
  numbers.
- **an** — Alphanumeric (\`0-9\`, \`A-Z\`, \`a-z\`).
- **ans** — Alphanumeric + special characters (printable ASCII). Used for names,
  free-text descriptions, terminal IDs.
- **b** — Binary. Field contains hex-encoded binary data.
- **z** — Track 2 data (track-2 format, digits + \`=\` separator).

The format is validated against the value on parse and used as a hint on build;
unexpected characters are surfaced as warnings.

## Length Types

Length type controls how the parser determines how many characters a field
occupies in the message:

- **fixed** — Field is always exactly \`maxLength\` characters. Example:
  DE3 Processing Code is \`n6\` fixed → always 6 digits.
- **llvar** — Field is preceded by a 2-digit length header indicating the
  actual length (up to \`maxLength\`). Example: DE2 PAN is \`n..19\` llvar →
  \`LL\` (2 digits) + up to 19 digits.
- **lllvar** — Field is preceded by a 3-digit length header. Used when the
  field can be longer than 99 characters. Example: DE43 Card Acceptor
  Name/Location is typically \`ans..99\` llvar in ISO 8583:1987 but custom
  specs sometimes use lllvar for longer free-text.

\`maxLength\` is the **maximum** length for var-length types and the **exact**
length for fixed.

## TLV fields

For composite fields that carry tag/length/value sub-fields (EMV ICC data, for
example), set \`tlv: true\` and provide \`tlvTags\` describing each sub-tag.
The parser will decode the field's value into TLV sub-entries and surface them
in the expanded row view.

\`\`\`json
"55": {
  "tlv": true,
  "tlvTags": {
    "9F02": { "name": "Amount Authorised", "type": "n", "length": 6 },
    "9F03": { "name": "Amount Other", "type": "n", "length": 6 }
  }
}
\`\`\`
`;

const rendered = computed(() => md.render(guideContent));

const visible = computed({
  get: () => props.open,
  set: (v) => {
    if (!v) emit("close");
  },
});

const scrollEl = ref<HTMLElement | null>(null);

async function scrollToTarget(sectionId: string | undefined) {
  await nextTick();
  // Dialog mounts content asynchronously; give it a frame.
  await new Promise((r) => setTimeout(r, 50));
  const container = scrollEl.value;
  if (!container) return;
  if (sectionId) {
    const target = container.querySelector<HTMLElement>(`#${CSS.escape(sectionId)}`);
    if (target) {
      container.scrollTop = target.offsetTop - container.offsetTop;
      return;
    }
  }
  container.scrollTop = 0;
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) scrollToTarget(props.scrollToSection);
  },
);

watch(
  () => props.scrollToSection,
  (s) => {
    if (props.open) scrollToTarget(s);
  },
);

function onHide() {
  emit("close");
}
</script>

<style scoped>
.guide-scroll {
  max-height: 70vh;
  overflow-y: auto;
  padding: 1.25rem 1.5rem;
}

.guide {
  font-size: 0.9375rem;
  line-height: 1.6;
}

.guide :deep(h1) {
  font-size: 1.4rem;
  margin: 0 0 1rem;
}

.guide :deep(h2) {
  font-size: 1.125rem;
  margin: 1.25rem 0 0.5rem;
  scroll-margin-top: 1rem;
}

.guide :deep(p) {
  margin: 0.5rem 0;
}

.guide :deep(pre) {
  background: color-mix(in srgb, var(--p-content-background) 86%, var(--p-text-color) 14%);
  color: var(--p-text-color);
  padding: 0.75rem 1rem;
  border-radius: var(--p-border-radius-md);
  overflow-x: auto;
  font-family: ui-monospace, SFMono-Regular, monospace;
  font-size: 0.78125rem;
}

.guide :deep(code) {
  font-family: ui-monospace, SFMono-Regular, monospace;
  background: color-mix(in srgb, var(--p-content-background) 94%, var(--p-text-color) 6%);
  color: var(--p-text-color);
  padding: 0.1rem 0.3rem;
  border-radius: 4px;
  font-size: 0.85em;
}

.guide :deep(pre code) {
  background: transparent;
  color: inherit;
  padding: 0;
}

.guide :deep(ul) {
  padding-left: 1.25rem;
  margin: 0.5rem 0;
}

.guide :deep(li) {
  margin: 0.15rem 0;
}

.guide :deep(strong) {
  font-weight: 600;
}
</style>
