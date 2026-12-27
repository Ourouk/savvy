<script setup lang="ts">
import { ref, computed } from "vue";
import Dialog from "primevue/dialog";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import Textarea from "primevue/textarea";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import DatePicker from "primevue/datepicker";
import Money from "./Money.vue";
import {
  assess,
  questions,
  types,
  cost,
  money,
  date,
  label,
  ratio,
  totals,
  type Item,
  type State,
} from "./model";
type Screen = "edit" | "reflect" | "detail" | "compare" | "review";
const props = defineProps<{
  item: Item;
  state: State;
  screen: Screen;
  now: number;
  busy: boolean;
}>();
const emit = defineEmits<{
  close: [];
  save: [x: Item, stay: boolean, done?: (ok: boolean) => void];
  remove: [];
}>();
const x = ref<Item>({ ...props.item });
const screen = ref(props.screen);
const answers = ref<(number | null)[]>(
  x.value.answers?.slice() || Array(5).fill(null),
);
const amount = computed(() => cost(x.value));
const budget = computed(() => totals(props.state, date(new Date(props.now))));
const verdict = computed(() =>
  assess(x.value, props.state, props.now, budget.value),
);
const days = computed(() => {
  const d = new Date(props.now);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
});
const when = ref<Date | null>(new Date());
const paid = ref<number | null>(x.value.shipping == null ? null : amount.value);
const title = computed(
  () =>
    ({
      edit: props.state.items.some((i) => i.id === x.value.id)
        ? "Edit idea"
        : "Add an idea",
      reflect: "A moment to reflect",
      detail: x.value.name,
      compare: "Compare before buying",
      review: "Was it worth it?",
    })[screen.value],
);
const questionList = computed(() => questions(x.value.type));
const error = ref("");
function inferName() {
  if (x.value.name || !x.value.url) return;
  try {
    const part =
      new URL(x.value.url).pathname.split("/").filter(Boolean).at(-1) || "";
    const slug = decodeURIComponent(part)
      .replace(/\.html?$/i, "")
      .replace(/[-_]+/g, " ");
    if (/[a-z]{3}/i.test(slug)) x.value.name = slug.slice(0, 250);
  } catch {}
}
function save(stay = false, done?: (ok: boolean) => void) {
  emit("save", { ...x.value }, stay, done);
}
function edit(follow: boolean) {
  error.value = "";
  x.value.name = x.value.name.trim();
  x.value.url = x.value.url.trim();
  if (!x.value.name) {
    error.value = "Enter a product name.";
    return;
  }
  if (x.value.url) {
    try {
      const u = new URL(x.value.url);
      if (u.protocol !== "https:" || u.username || u.password) throw Error();
    } catch {
      error.value = "Use an HTTPS shop link without credentials.";
      return;
    }
  }
  if (x.value.type !== props.item.type) {
    x.value.answers = undefined;
    x.value.reflected = undefined;
    answers.value = Array(5).fill(null);
  }
  save(follow, (ok) => {
    if (ok && follow) screen.value = "reflect";
  });
}
function reflect() {
  if (answers.value.some((a) => a == null)) return;
  x.value.answers = answers.value.slice() as Item["answers"];
  x.value.reflected ??= Date.now();
  save(true, (ok) => {
    if (ok) screen.value = "detail";
  });
}
function buy() {
  if (!when.value || date(when.value) > date() || paid.value == null) {
    error.value = "Enter the total paid and a valid purchase date.";
    return;
  }
  emit(
    "save",
    { ...x.value, state: "bought", paid: paid.value, bought: date(when.value) },
    false,
  );
}
function restore() {
  if (
    x.value.state === "bought" &&
    !confirm(
      "Remove this purchase from spending and return it to your wishlist?",
    )
  )
    return;
  emit(
    "save",
    {
      ...x.value,
      state: "wish",
      paid: undefined,
      bought: undefined,
      review: undefined,
    },
    false,
  );
}
</script>
<template>
  <Dialog
    visible
    modal
    dismissable-mask
    :header="title"
    @update:visible="emit('close')"
    :style="{ width: '35rem' }"
    :key="screen"
  >
    <form v-if="screen === 'edit'" class="stack" @submit.prevent="edit(false)">
      <label
        >Product link · optional<InputText
          fluid
          type="url"
          v-model="x.url"
          maxlength="4096"
          @change="inferName"
          placeholder="https://…"
      /></label>
      <small
        >Only the link text is used. Check the suggested name and enter the shop
        price.</small
      >
      <label
        >Product name<InputText
          fluid
          v-model="x.name"
          required
          maxlength="300"
          placeholder="What caught your eye?"
      /></label>
      <label>Category<Select fluid v-model="x.type" :options="types" /></label>
      <div class="pair">
        <Money id="price" label="Price" v-model="x.price" /><Money
          id="delivery"
          label="Delivery"
          v-model="x.shipping"
        />
      </div>
      <small>Enter €0 for free delivery. Leave unknown amounts blank.</small>
      <label
        >Notes<Textarea
          fluid
          rows="2"
          v-model="x.notes"
          maxlength="4000"
          placeholder="Why do you want it?"
      /></label>
      <p v-if="error" role="alert">{{ error }}</p>
      <div class="actions">
        <Button
          type="submit"
          :outlined="x.state === 'wish'"
          :label="x.state === 'wish' ? 'Save for later' : 'Save changes'"
          :disabled="busy"
        /><Button
          v-if="x.state === 'wish'"
          type="button"
          label="Save & reflect"
          @click="edit(true)"
          :disabled="busy"
        />
      </div>
    </form>
    <div v-else class="stack">
      <div class="row">
        <strong>{{ screen === "detail" ? x.type : x.name }}</strong
        ><b>{{ x.state === "bought" ? money(x.paid ?? 0) : label(x) }}</b>
      </div>
      <template v-if="screen === 'reflect'">
        <fieldset v-for="({ q, options }, k) in questionList" :key="q">
          <legend>{{ q }}</legend>
          <SelectButton
            v-model="answers[k]"
            :options="options.map((name, id) => ({ name, id }))"
            option-label="name"
            option-value="id"
            :aria-label="q"
            :allow-empty="false"
            size="small"
          />
        </fieldset>
        <div class="actions">
          <Button text label="Later" @click="emit('close')" /><Button
            label="See assessment"
            :disabled="busy || answers.includes(null)"
            @click="reflect"
          />
        </div>
      </template>
      <template v-if="screen === 'detail'">
        <template v-if="x.state === 'wish'">
          <div class="hint">
            <i class="pi pi-compass"></i>
            <div>
              <strong>{{ verdict[0] }}</strong>
              <p>{{ verdict[1] }}</p>
            </div>
          </div>
          <div class="facts" v-if="amount != null">
            <div>
              Monthly income<b>{{ ratio(amount, state.budget!.income) }}</b>
            </div>
            <div>
              Shopping allowance<b>{{ ratio(amount, budget.limit) }}</b>
            </div>
            <div>
              Days of allowance<b>{{
                budget.limit
                  ? Number(((amount * days) / budget.limit).toFixed(1))
                  : "—"
              }}</b>
            </div>
            <div>
              Left after purchase<b>{{ money(budget.left - amount) }}</b>
            </div>
          </div>
          <small v-if="x.shipping == null"
            >Delivery is unknown and excluded from the figures.</small
          >
          <details v-if="x.answers">
            <summary>Your answers</summary>
            <p v-for="({ q, options }, k) in questionList" :key="q">
              {{ q }} <strong>{{ options[x.answers[k]] }}</strong>
            </p>
          </details>
          <div class="actions">
            <Button
              outlined
              :label="x.answers ? 'Review answers' : 'Reflect'"
              @click="screen = 'reflect'"
            /><Button label="Compare & buy" @click="screen = 'compare'" />
          </div>
        </template>
        <template v-if="x.state === 'bought'"
          ><p>Bought {{ x.bought }} · {{ x.review || "No review yet" }}</p>
          <Button outlined label="Review purchase" @click="screen = 'review'"
        /></template>
        <p class="note" v-if="x.notes">{{ x.notes }}</p>
        <div class="actions minor">
          <Button text label="Edit" @click="screen = 'edit'" /><Button
            v-if="x.state === 'wish'"
            text
            label="Archive"
            @click="emit('save', { ...x, state: 'archive' }, false)"
          />
          <Button
            v-else
            text
            :label="x.state === 'archive' ? 'Restore' : 'Undo purchase'"
            @click="restore"
          />
          <Button
            text
            severity="danger"
            label="Delete"
            @click="emit('remove')"
          />
        </div>
      </template>
      <template v-if="screen === 'compare'">
        <div class="hint">
          <div>
            <strong>{{ verdict[0] }}</strong>
            <p>{{ verdict[1] }}</p>
          </div>
        </div>
        <p>
          Check the same model, size and condition. Include delivery and any
          discounts.
        </p>
        <div class="actions">
          <Button
            as="a"
            label="Compare on idealo.de"
            icon="pi pi-external-link"
            target="_blank"
            rel="noreferrer"
            :href="
              'https://www.idealo.de/preisvergleich/MainSearchProductCategory.html?q=' +
              encodeURIComponent(x.name)
            "
          /><Button
            v-if="x.url"
            as="a"
            outlined
            label="Original shop"
            target="_blank"
            rel="noreferrer"
            :href="x.url"
          />
        </div>
        <small
          >Idealo receives the product name when you open it. Visiting a shop
          never records spending.</small
        >
        <hr />
        <h3>Already bought it?</h3>
        <Money
          id="paid"
          label="Actual total including delivery"
          v-model="paid"
        />
        <label
          >Purchase date<DatePicker
            fluid
            v-model="when"
            date-format="dd M yy"
            :max-date="new Date()"
            :manual-input="false"
            show-icon
        /></label>
        <p v-if="error" role="alert">{{ error }}</p>
        <div class="actions">
          <Button text label="Keep on wishlist" @click="emit('close')" /><Button
            :disabled="busy"
            label="Record purchase"
            @click="buy"
          />
        </div>
      </template>
      <template v-if="screen === 'review'"
        ><p>Would you buy it again at the same price?</p>
        <div class="actions">
          <Button
            v-for="v in ['Would buy again', 'Unsure', 'Would skip next time']"
            :key="v"
            :label="v"
            outlined
            @click="emit('save', { ...x, review: v }, false)"
          /></div
      ></template>
    </div>
  </Dialog>
</template>
