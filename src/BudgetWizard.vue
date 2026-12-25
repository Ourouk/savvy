<script setup lang="ts">
import { ref, computed } from "vue";
import Slider from "primevue/slider";
import Button from "primevue/button";
import RadioButton from "primevue/radiobutton";
import InputNumber from "primevue/inputnumber";
import Money from "./Money.vue";
import { cats, profiles, money, type Budget } from "./model";
const props = defineProps<{
  budget: Budget | null;
  busy: boolean;
  count: number;
}>();
const emit = defineEmits<{ save: [b: Budget]; cancel: []; import: [] }>();
const step = ref(0);
const attempted = ref(false);
const income = ref(props.budget?.income ?? null);
const categoryIcons: Record<string, string> = {
  Housing: "🏠⚡💧",
  Food: "🥗",
  Transport: "🚌",
  "Bills & subscriptions": "🧾",
  Savings: "💰",
  "Safety margin": "🛟",
  Other: "📦",
};
const expenses = ref(
  cats.map((_, k) => (props.budget?.expenses[k] ?? 0) / 100),
);
const mode = ref(props.budget?.mode ?? 1);
const amounts = computed(() =>
  expenses.value.map((n) => Math.round((n || 0) * 100)),
);
const available = computed(
  () => (income.value ?? 0) - amounts.value.reduce((a, b) => a + b, 0),
);
function next() {
  attempted.value = true;
  if (!income.value || income.value < 1) return;
  if (step.value === 1 && available.value < 0) return;
  if (step.value < 2) {
    step.value++;
    window.scrollTo(0, 0);
  } else
    emit("save", {
      income: income.value,
      expenses: amounts.value,
      mode: mode.value,
    });
}
</script>
<template>
  <section class="wizard">
    <aside>
      <div class="eyebrow">
        <i class="pi pi-sparkles"></i> Your mindful wishlist
      </div>
      <h1>Wish wisely.<br /><em>Spend mindfully.</em></h1>
      <p>Make room for things you love while keeping everyday needs covered.</p>
      <img src="/bags.svg" alt="" />
      <div class="privacy">
        <i class="pi pi-lock"></i> Your budget stays in this browser.
      </div>
    </aside>
    <form class="stack" @submit.prevent="next">
      <div class="steps">
        <div
          v-for="(label, k) in ['Income', 'Expenses', 'Reflection']"
          :key="label"
          :class="{ active: k <= step }"
          :aria-current="k === step ? 'step' : undefined"
        >
          <span
            ><i v-if="k < step" class="pi pi-check"></i
            ><template v-else>{{ k + 1 }}</template></span
          >{{ label }}
        </div>
      </div>
      <template v-if="step === 0">
        <div>
          <h2>Start with your income</h2>
          <p>
            Enter your monthly take-home pay after taxes. You can change it
            anytime.
          </p>
        </div>
        <Money
          id="income"
          label="Monthly income"
          v-model="income"
          placeholder="€0.00"
          class="income"
        />
        <div class="hint">
          <i class="pi pi-wallet"></i>
          <div>
            <strong>Your shopping allowance</strong>
            <p>
              Next, subtract bills, essentials and savings to see what’s left
              for your wishlist.
            </p>
          </div>
        </div>
        <small v-if="count && !budget"
          >{{ count }} saved items will be ready after setup.</small
        >
      </template>
      <template v-if="step === 1">
        <div>
          <h2>Plan your monthly costs</h2>
          <p>
            Drag the sliders or enter exact amounts. Leave unused categories at
            zero.
          </p>
        </div>
        <div class="slider-grid">
          <div class="slider-row" v-for="(name, k) in cats" :key="name">
            <label :for="'expense' + k">
              <span class="expense-icon" aria-hidden="true">{{
                categoryIcons[name]
              }}</span>
              {{ name }}
            </label>
            <Slider
              :modelValue="expenses[k] || 0"
              @update:modelValue="(v) => (expenses[k] = Number(v))"
              :aria-label="name"
              :min="0"
              :max="(income || 0) / 100"
              :step="1"
            />
            <InputNumber
              v-model="expenses[k]"
              :input-id="'expense' + k"
              locale="en-IE"
              mode="currency"
              currency="EUR"
              fluid
              :min="0"
              :max="9999999"
              :min-fraction-digits="0"
              :max-fraction-digits="2"
              @input="
                (e) => {
                  if (typeof e.value === 'number' || e.value == null)
                    expenses[k] = e.value || 0;
                }
              "
            />
          </div>
        </div>
      </template>
      <template v-else>
        <div>
          <h2>Choose your pace</h2>
          <p>
            Reflection periods are suggestions. You can always decide sooner.
          </p>
        </div>
        <label
          class="choice"
          v-for="(name, k) in profiles"
          :key="name"
          :class="{ selected: mode === k }"
          ><RadioButton v-model="mode" name="pace" :value="k" /><span
            ><strong>{{ name }}</strong
            ><br />{{
              [
                "Decide on your own schedule.",
                "Give larger purchases more time.",
                "Allow 50% more time than Balanced.",
              ][k]
            }}</span
          ></label
        >
      </template>
      <div
        v-if="step"
        class="summary row"
        :class="{ warn: available < 0 }"
        aria-live="polite"
      >
        <span
          ><span aria-hidden="true">{{ available < 0 ? "⚠️" : "🛍️" }}</span>
          {{ available < 0 ? "Over income by" : "Shopping allowance" }}</span
        >
        <b>{{ money(Math.abs(available)) }}</b>
      </div>
      <div class="row controls">
        <Button v-if="step" type="button" text label="Back" @click="step--" />
        <Button
          v-else-if="budget"
          type="button"
          text
          label="Cancel"
          @click="emit('cancel')"
        />
        <Button
          v-else
          type="button"
          text
          icon="pi pi-file-import"
          label="Import backup"
          @click="emit('import')"
        />
        <Button
          type="submit"
          :disabled="busy || (step > 0 && available < 0)"
          :label="step === 2 ? 'Save budget' : 'Continue'"
        />
      </div>
      <small v-if="step === 0 && !income" class="required" aria-live="polite">{{
        attempted ? "Enter a monthly income above zero." : ""
      }}</small>
    </form>
  </section>
</template>
