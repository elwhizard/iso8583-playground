<template>
  <div class="rule-editor">
    <p class="hint">{{ hint }}</p>

    <!-- Composer -->
    <div class="rule-composer">
      <span class="composer-title">{{ editingRuleId ? "Edit rule" : "Build rule" }}</span>
      <div class="composer-row">
        <span class="rule-chip">When</span>
        <Select
          v-model="draft.when"
          :options="[
            { value: 'always', label: 'Always' },
            { value: 'match', label: 'When…' },
          ]"
          option-label="label"
          option-value="value"
          size="small"
          class="rule-when"
        />

        <template v-if="draft.when === 'match'">
          <Select
            :model-value="fieldToken(draft.sourceKind, draft.sourceDE)"
            :options="fieldOptions"
            option-label="label"
            option-value="value"
            filter
            size="small"
            class="rule-field"
            @update:model-value="(v: string) => setDraftField('source', v)"
          />
          <Select
            v-model="draft.operator"
            :options="[
              { value: 'equals', label: '==' },
              { value: 'not-equals', label: '!=' },
            ]"
            option-label="label"
            option-value="value"
            size="small"
            class="rule-op"
          />
          <InputText
            v-model="draft.sourceValue"
            placeholder="value"
            size="small"
            class="rule-val mono"
          />
        </template>

        <span class="rule-chip">Set</span>
        <Select
          :model-value="fieldToken(draft.targetKind, draft.targetDE)"
          :options="fieldOptions"
          option-label="label"
          option-value="value"
          filter
          size="small"
          class="rule-field"
          @update:model-value="(v: string) => setDraftField('target', v)"
        />

        <Select
          v-model="draft.action"
          :options="[
            { value: 'set', label: 'Set to' },
            { value: 'copy', label: 'Copy from response' },
          ]"
          option-label="label"
          option-value="value"
          size="small"
          class="rule-action"
        />

        <!--
          A copy rule needs a source field even when it is unconditional, so the
          picker follows the action rather than the condition.
        -->
        <Select
          v-if="draft.when === 'always' && draft.action === 'copy'"
          :model-value="fieldToken(draft.sourceKind, draft.sourceDE)"
          :options="fieldOptions"
          option-label="label"
          option-value="value"
          filter
          size="small"
          class="rule-field"
          @update:model-value="(v: string) => setDraftField('source', v)"
        />

        <InputText
          v-if="draft.action === 'set'"
          v-model="draft.value"
          placeholder="value"
          size="small"
          class="rule-val mono"
        />
      </div>
      <div class="composer-actions">
        <Button
          v-if="editingRuleId"
          size="small"
          severity="secondary"
          outlined
          label="Cancel"
          @click="cancelRuleEdit"
        />
        <Button
          size="small"
          :icon="editingRuleId ? 'pi pi-check' : 'pi pi-plus'"
          :label="editingRuleId ? 'Save' : 'Add Rule'"
          @click="saveDraft"
        />
      </div>
    </div>

    <!-- Committed rules -->
    <div v-if="rules.length > 0" class="rules-list">
      <div
        v-for="(rule, idx) in rules"
        :key="rule.id"
        class="rule-row"
        :class="{ editing: editingRuleId === rule.id }"
      >
        <span class="rule-num">#{{ idx + 1 }}</span>
        <span class="rule-text">
          <template v-if="rule.when === 'always'">
            <span class="rule-chip">Always</span>
          </template>
          <template v-else>
            <span class="rule-chip">When</span>
            <span class="mono accent">{{ fieldLabel(rule.sourceKind, rule.sourceDE) }}</span>
            <span class="rule-op-text">{{ rule.operator === "equals" ? "==" : "!=" }}</span>
            <span class="mono">"{{ rule.sourceValue }}"</span>
          </template>
          <i class="pi pi-arrow-right rule-sep" />
          <span class="rule-chip">Set</span>
          <span class="mono accent">{{ fieldLabel(rule.targetKind, rule.targetDE) }}</span>
          <span class="rule-eq">=</span>
          <template v-if="rule.action === 'copy'">
            <span class="hint inline">
              copy {{ fieldLabel(rule.sourceKind, rule.sourceDE) }} from response
            </span>
          </template>
          <template v-else>
            <span class="mono">"{{ rule.value }}"</span>
          </template>
        </span>
        <span class="rule-actions">
          <Button size="small" text icon="pi pi-pencil" @click="startEditRule(rule.id)" />
          <Button
            size="small"
            text
            severity="danger"
            icon="pi pi-trash"
            @click="removeRule(rule.id)"
          />
        </span>
      </div>
    </div>
    <p v-else class="empty-rules">{{ emptyText }}</p>

    <div v-if="ruleWarnings.length > 0" class="rule-warnings">
      <div
        v-for="(w, i) in ruleWarnings"
        :key="i"
        class="rule-warn"
        :class="w.severity"
      >
        <i :class="['pi', w.severity === 'dead' ? 'pi-exclamation-triangle' : 'pi-info-circle']" />
        <span>{{ w.message }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Rule composer for a single exchange. Instantiated once per exchange that
 * rewrites its request (the financial transaction and the reversal), so each
 * keeps its own draft, edit state, and warnings.
 */
import { computed, reactive, ref } from "vue";
import { fieldLabel, type FlowRule } from "@/lib/flow-test";
import { useDefinitionStore } from "@/stores/definition";

const props = defineProps<{
  rules: FlowRule[];
  hint: string;
  emptyText: string;
  /** Namespaces generated rule ids so two editors cannot collide. */
  idPrefix: string;
}>();

const emit = defineEmits<{ "update:rules": [FlowRule[]] }>();

const definition = useDefinitionStore();
let ruleId = 0;

const availableElements = computed(() =>
  Object.values(definition.definitions)
    .sort((a, b) => a.id - b.id)
    .map((de) => ({ id: de.id, label: `DE${de.id} - ${de.name}` })),
);

// MTI + every DE as a single Select option list (MTI first).
const fieldOptions = computed(() => [
  { label: "MTI", value: "mti" },
  ...availableElements.value.map((de) => ({ label: de.label, value: `de:${de.id}` })),
]);

function fieldToken(kind: "mti" | "de", de: number): string {
  return kind === "mti" ? "mti" : `de:${de}`;
}

function parseFieldToken(token: string): { kind: "mti" | "de"; de?: number } {
  return token === "mti" ? { kind: "mti" } : { kind: "de", de: Number(token.slice(3)) };
}

function nextUnusedDE(): number {
  const used = new Set(
    props.rules.filter((r) => r.targetKind === "de").map((r) => r.targetDE),
  );
  const next = Object.values(definition.definitions).find((de) => !used.has(de.id));
  return next ? next.id : 39;
}

function makeDraft(): Omit<FlowRule, "id"> {
  return {
    when: "always",
    sourceKind: "de",
    sourceDE: 39,
    operator: "equals",
    sourceValue: "",
    targetKind: "de",
    targetDE: nextUnusedDE(),
    action: "set",
    value: "",
  };
}

const draft = reactive(makeDraft());
const editingRuleId = ref<string | null>(null);

function resetDraft() {
  Object.assign(draft, makeDraft());
}

function setDraftField(slot: "source" | "target", token: string) {
  const parsed = parseFieldToken(token);
  if (slot === "source") {
    draft.sourceKind = parsed.kind;
    if (parsed.de !== undefined) draft.sourceDE = parsed.de;
  } else {
    draft.targetKind = parsed.kind;
    if (parsed.de !== undefined) draft.targetDE = parsed.de;
  }
}

function saveDraft() {
  if (editingRuleId.value) {
    const id = editingRuleId.value;
    emit("update:rules", props.rules.map((r) => (r.id === id ? { ...draft, id } : r)));
    editingRuleId.value = null;
  } else {
    emit("update:rules", [
      ...props.rules,
      { ...draft, id: `${props.idPrefix}-${++ruleId}` },
    ]);
  }
  resetDraft();
}

function startEditRule(id: string) {
  const rule = props.rules.find((r) => r.id === id);
  if (!rule) return;
  const { id: _omit, ...rest } = rule;
  Object.assign(draft, rest);
  editingRuleId.value = id;
}

function cancelRuleEdit() {
  editingRuleId.value = null;
  resetDraft();
}

function removeRule(id: string) {
  emit("update:rules", props.rules.filter((r) => r.id !== id));
  if (editingRuleId.value === id) cancelRuleEdit();
}

// Non-blocking static analysis: flag rules that target the same field.
// Rules run top-to-bottom, last write wins, and conditions read the previous
// exchange's response — so a rule is "dead" only when a LATER unconditional
// ("Always") rule overwrites the same field every time.
const ruleWarnings = computed(() => {
  const warnings: { severity: "dead" | "overlap"; message: string }[] = [];
  const groups = new Map<string, number[]>();
  props.rules.forEach((r, i) => {
    const key = r.targetKind === "mti" ? "mti" : `de:${r.targetDE}`;
    const arr = groups.get(key) ?? [];
    arr.push(i);
    groups.set(key, arr);
  });

  for (const idxs of groups.values()) {
    if (idxs.length < 2) continue;
    const first = props.rules[idxs[0]];
    const field = fieldLabel(first.targetKind, first.targetDE);

    let lastAlwaysIdx = -1;
    for (const i of idxs) if (props.rules[i].when === "always") lastAlwaysIdx = i;

    for (const i of idxs.filter((i) => i < lastAlwaysIdx)) {
      warnings.push({
        severity: "dead",
        message: `Rule #${i + 1} never applies — ${field} is unconditionally overwritten by the later "Always" rule #${lastAlwaysIdx + 1}.`,
      });
    }

    const live = idxs.filter((i) => i >= lastAlwaysIdx);
    if (live.length >= 2) {
      const nums = live.map((i) => `#${i + 1}`).join(", ");
      warnings.push({
        severity: "overlap",
        message: `${field} is set by rules ${nums} — later matches override earlier ones.`,
      });
    }
  }
  return warnings;
});
</script>

<style scoped>
.rule-editor {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.mono { font-family: ui-monospace, SFMono-Regular, monospace; }
.accent { color: var(--p-primary-color); font-weight: 600; }

.hint {
  font-size: 0.78125rem;
  color: var(--p-text-muted-color);
  margin: 0;
  line-height: 1.4;
}

.hint.inline {
  display: inline;
  margin-left: 0.25rem;
}

.rule-composer {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.625rem 0.75rem;
  border-radius: 8px;
  background: color-mix(in srgb, var(--p-content-background) 94%, var(--p-text-color) 6%);
}

.composer-title {
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--p-text-muted-color);
}

.composer-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
}

.composer-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}

.rules-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.rule-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.625rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  background: color-mix(in srgb, var(--p-content-background) 94%, var(--p-text-color) 6%);
}

.rule-row.editing {
  border-color: var(--p-primary-color);
  box-shadow: 0 0 0 1px var(--p-primary-color);
}

.rule-num {
  font-size: 0.7rem;
  font-weight: 700;
  color: var(--p-text-muted-color);
  flex-shrink: 0;
  width: 1.5rem;
}

.rule-text {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.9375rem;
  min-width: 0;
}

.rule-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.rule-sep {
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
  margin: 0 0.1rem;
}

.rule-op-text {
  color: var(--p-text-muted-color);
  font-weight: 600;
}

.rule-chip {
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--p-text-muted-color);
}

.rule-eq {
  font-weight: 600;
  color: var(--p-text-muted-color);
}

.rule-when { width: 7rem; }
.rule-field { flex: 1 1 9rem; min-width: 8rem; }
.rule-op { width: 4.5rem; }
.rule-action { width: 10rem; }
.rule-val { width: 7rem; }

.empty-rules {
  font-size: 0.78125rem;
  color: var(--p-text-muted-color);
  margin: 0;
  font-style: italic;
}

.rule-warnings {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.rule-warn {
  display: flex;
  align-items: flex-start;
  gap: 0.4rem;
  font-size: 0.8125rem;
  line-height: 1.35;
  padding: 0.4rem 0.55rem;
  border-radius: 6px;
}

.rule-warn i {
  margin-top: 0.1rem;
  flex-shrink: 0;
}

.rule-warn.dead {
  background: color-mix(in srgb, var(--p-red-500) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--p-red-500) 28%, transparent);
}

.rule-warn.dead i {
  color: var(--p-red-500);
}

.rule-warn.overlap {
  background: color-mix(in srgb, var(--p-yellow-500) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--p-yellow-500) 30%, transparent);
}

.rule-warn.overlap i {
  color: var(--p-yellow-600);
}
</style>
