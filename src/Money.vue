<script setup lang="ts">
import InputNumber from "primevue/inputnumber";
import { computed } from "vue";
const props = defineProps<{
  label: string;
  id: string;
  placeholder?: string;
}>();
const model = defineModel<number | null>({ required: true });
const amount = computed({
  get: () => (model.value === null ? null : model.value / 100),
  set: (v: number | null) =>
    (model.value = v == null ? null : Math.round(v * 100)),
});
</script>
<template>
  <div class="field">
    <label :for="id">{{ label }}</label>
    <InputNumber
      :input-id="id"
      v-model="amount"
      :input-props="{ inputmode: 'decimal' }"
      :placeholder="props.placeholder || 'Unknown'"
      locale="en-IE"
      mode="currency"
      currency="EUR"
      :min="0"
      :max="9999999"
      :min-fraction-digits="0"
      :max-fraction-digits="2"
      fluid
      @input="
        (e) => {
          if (typeof e.value === 'number' || e.value == null)
            amount = e.value ?? null;
        }
      "
    />
  </div>
</template>
