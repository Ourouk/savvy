<script setup lang="ts">
import {
  ref,
  computed,
  onMounted,
  onUnmounted,
  defineAsyncComponent,
} from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import InputText from "primevue/inputtext";
import ProgressBar from "primevue/progressbar";
import Message from "primevue/message";
import BudgetWizard from "./BudgetWizard.vue";
const IdeaDialog = defineAsyncComponent(() => import("./IdeaDialog.vue"));
import { read, write } from "./storage";
import {
  assess,
  date,
  label,
  cost,
  ratio,
  totals,
  money,
  empty,
  newItem,
  readBackup,
  type State,
  type Item,
  type Budget,
} from "./model";
const state = ref<State>(empty()),
  ready = ref(false),
  editing = ref(false),
  settings = ref(false),
  busy = ref(false),
  error = ref(""),
  offline = ref(false);
const file = ref<HTMLInputElement>();
const tabs = { wish: "Wishlist", bought: "Bought", archive: "Archived" };
const tab = ref<Item["state"]>("wish"),
  query = ref(""),
  now = ref(Date.now());
const current = ref<{
  item: Item;
  screen: "edit" | "reflect" | "detail" | "compare" | "review";
}>();
const budget = computed(() => totals(state.value, date(new Date(now.value))));
const progress = computed(() =>
  budget.value.limit
    ? Math.min(100, (budget.value.spent / budget.value.limit) * 100)
    : budget.value.spent
      ? 100
      : 0,
);
const list = computed(() => {
  const sum = budget.value;
  return state.value.items
    .filter(
      (i) =>
        i.state === tab.value &&
        (i.name + " " + i.type)
          .toLowerCase()
          .includes(query.value.toLowerCase()),
    )
    .map((i) => ({ i, decision: assess(i, state.value, now.value, sum) }));
});
const timer = setInterval(() => (now.value = Date.now()), 60000);
onUnmounted(() => clearInterval(timer));
onMounted(async () => {
  if ("serviceWorker" in navigator)
    navigator.serviceWorker.ready
      .then(() => (offline.value = true))
      .catch(() => {});
  try {
    state.value = await read();
    ready.value = true;
  } catch {
    error.value =
      "Cannot open local data. Allow browser storage and reload this page.";
  }
});
async function commit(data: State) {
  if (busy.value) return false;
  busy.value = true;
  try {
    state.value = await write(data);
    now.value = Date.now();
    return true;
  } catch (e) {
    alert(
      e instanceof Error && e.message.startsWith("Another")
        ? e.message
        : "Could not save. Check the fields and available browser storage.",
    );
    return false;
  } finally {
    busy.value = false;
  }
}
function switchTab(key: Item["state"]) {
  tab.value = key;
  query.value = "";
}
async function saveBudget(b: Budget) {
  if (await commit({ ...state.value, budget: b })) editing.value = false;
}
async function save(i: Item, stay: boolean, done?: (ok: boolean) => void) {
  const items = state.value.items;
  const ok = await commit({
    ...state.value,
    items: items.some((v) => v.id === i.id)
      ? items.map((v) => (v.id === i.id ? i : v))
      : [i, ...items],
  });
  if (ok) {
    if (!stay) current.value = undefined;
    if (i.state !== "archive") switchTab(i.state);
  }
  done?.(ok);
}
async function remove() {
  if (
    confirm("Permanently remove this item and any associated spending?") &&
    (await commit({
      ...state.value,
      items: state.value.items.filter((x) => x.id !== current.value?.item.id),
    }))
  )
    current.value = undefined;
}
function download() {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify({ ...state.value, format: "savvy-1" }, null, 2)], {
      type: "application/json",
    }),
  );
  link.download = "savvy-" + date() + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
async function restore() {
  const f = file.value?.files?.[0];
  if (!f) return;
  file.value!.value = "";
  let data: State;
  try {
    if (f.size > 20e6) throw Error();
    data = readBackup(JSON.parse(await f.text()));
  } catch {
    alert("Choose a valid Savvy JSON export smaller than 20 MB.");
    return;
  }
  const ids = new Set(state.value.items.map((i) => i.id));
  const additions = data.items.filter((i) => !ids.has(i.id));
  const useBudget =
    !!data.budget &&
    (!state.value.budget ||
      confirm("Use the backup budget? Cancel to keep your current budget."));
  if (
    !confirm(
      "Import " +
        additions.length +
        " new item(s)" +
        (useBudget ? " and the saved budget" : "") +
        "? Existing items stay unchanged.",
    )
  )
    return;
  if (
    await commit({
      ...state.value,
      items: [...state.value.items, ...additions],
      budget: useBudget ? data.budget : state.value.budget,
    })
  ) {
    settings.value = false;
    editing.value = false;
    switchTab("wish");
  }
}
async function wipe() {
  if (
    prompt(
      "Type CLEAR to permanently remove all Savvy records in this browser.",
    ) === "CLEAR" &&
    (await commit({ ...empty(), rev: state.value.rev }))
  ) {
    settings.value = false;
    editing.value = false;
    switchTab("wish");
  }
}
async function persist() {
  try {
    alert(
      (await navigator.storage.persist())
        ? "Persistent storage granted. Keep a backup too."
        : "Your browser declined. Keep a backup.",
    );
  } catch {
    alert("Persistent storage is unavailable in this browser.");
  }
}
</script>
<template>
  <header>
    <nav class="row">
      <button
        id="brand"
        @click="
          editing = false;
          switchTab('wish');
        "
      >
        <img src="/icon.svg" width="38" height="38" alt="" />Savvy
      </button>
      <div class="actions" v-if="ready">
        <Button
          v-if="state.budget && !editing"
          outlined
          icon="pi pi-wallet"
          label="Budget"
          @click="editing = true"
        /><Button
          text
          icon="pi pi-sliders-h"
          aria-label="Settings and backup"
          @click="settings = true"
        />
      </div>
    </nav>
  </header>
  <main>
    <Message v-if="error" severity="error">{{ error }}</Message>
    <template v-else-if="ready">
      <BudgetWizard
        v-if="!state.budget || editing"
        :count="state.items.length"
        :budget="state.budget"
        :busy="busy"
        @save="saveBudget"
        @cancel="editing = false"
        @import="file?.click()" />
      <template v-else>
        <section class="hero row">
          <div>
            <div class="eyebrow">
              {{
                new Date(now).toLocaleDateString("en-GB", {
                  month: "long",
                  year: "numeric",
                })
              }}
              · Shopping budget
            </div>
            <h1>
              {{ money(Math.abs(budget.left)) }}
              <em>{{ budget.left < 0 ? "over budget" : "left" }}</em>
            </h1>
            <ProgressBar
              :value="progress"
              :show-value="false"
              :class="{ over: budget.left < 0 }"
              aria-label="Budget used"
            />
            <div class="row">
              <span>{{ money(budget.spent) }} spent</span
              ><strong>{{ money(budget.limit) }} allowance</strong>
            </div>
          </div>
          <img src="/bags.svg" alt="" />
        </section>
        <div class="row heading">
          <h2>My wishlist</h2>
          <Button
            label="Add idea"
            icon="pi pi-plus"
            @click="current = { item: newItem(), screen: 'edit' }"
          />
        </div>
        <div class="filters">
          <div class="tabs">
            <button
              v-for="(title, key) in tabs"
              :key="key"
              :class="{ active: tab === key }"
              :aria-pressed="tab === key"
              @click="switchTab(key)"
            >
              {{ title }}
              <small>{{
                state.items.filter((i) => i.state === key).length
              }}</small>
            </button>
          </div>
          <InputText
            type="search"
            v-model="query"
            aria-label="Search items"
            placeholder="Search items"
          />
        </div>
        <section class="cards" v-if="list.length">
          <article v-for="{ i, decision } in list" :key="i.id">
            <div class="row">
              <span class="pill"><i class="pi pi-tag"></i>{{ i.type }}</span
              ><b>{{ i.state === "bought" ? money(i.paid ?? 0) : label(i) }}</b>
            </div>
            <h3>{{ i.name }}</h3>
            <template v-if="i.state === 'wish'">
              <small
                >{{ ratio(cost(i), budget.limit) }} of allowance{{
                  i.shipping == null ? " · delivery unknown" : ""
                }}</small
              >
              <p>
                <strong>{{ decision[0] }}</strong> · {{ decision[1] }}
              </p></template
            >
            <p v-else-if="i.state === 'bought'">
              Bought {{ i.bought }} · {{ i.review || "No review yet" }}
            </p>
            <p v-else>Set aside for later</p>
            <div class="actions">
              <Button
                outlined
                label="Details"
                @click="current = { item: i, screen: 'detail' }"
              />
              <Button
                v-if="tab === 'wish'"
                :label="i.answers ? 'Compare & buy' : 'Reflect'"
                @click="
                  current = {
                    item: i,
                    screen: i.answers ? 'compare' : 'reflect',
                  }
                "
              />
              <Button
                v-else-if="tab === 'archive'"
                label="Restore"
                @click="save({ ...i, state: 'wish' }, false)"
              />
              <Button
                v-else
                label="Review"
                @click="current = { item: i, screen: 'review' }"
              />
            </div>
          </article>
        </section>
        <section v-else class="empty">
          <i
            class="pi"
            :class="
              query
                ? 'pi-search'
                : tab === 'wish'
                  ? 'pi-heart'
                  : tab === 'bought'
                    ? 'pi-check'
                    : 'pi-history'
            "
          ></i>
          <h3>
            {{
              query
                ? "No matches"
                : tab === "wish"
                  ? "What caught your eye?"
                  : tab === "bought"
                    ? "No purchases yet"
                    : "Nothing archived"
            }}
          </h3>
          <p>
            {{
              query
                ? "Try another product or category."
                : tab === "wish"
                  ? "Save an idea now and decide when you’re ready."
                  : tab === "bought"
                    ? "Confirmed purchases will appear here."
                    : "Ideas you set aside will stay here."
            }}
          </p>
          <Button
            v-if="!query && tab === 'wish'"
            text
            label="Import wishlist"
            icon="pi pi-file-import"
            @click="file?.click()"
          />
        </section> </template
    ></template>
    <p v-else>Opening your wishlist…</p>
  </main>
  <footer v-if="ready" class="row">
    <span><i class="pi pi-lock"></i> Browser storage only</span
    ><Button
      text
      size="small"
      label="Backup & settings"
      @click="settings = true"
    />
  </footer>
  <IdeaDialog
    v-if="current"
    v-bind="current"
    :now="now"
    :busy="busy"
    :state="state"
    @close="current = undefined"
    @save="save"
    @remove="remove"
  />
  <input
    ref="file"
    type="file"
    accept=".json,application/json"
    hidden
    @change="restore"
  />
  <Dialog
    v-model:visible="settings"
    header="Backup & settings"
    modal
    dismissable-mask
    :style="{ width: '33rem' }"
  >
    <div class="stack">
      <p>
        Each browser has its own wishlist. Anyone using this browser profile can
        see it. Clearing site data removes it.
      </p>
      <h3>Move or back up your data</h3>
      <p>
        Exports include your budget, notes and purchases in plain text. Keep
        them private.
      </p>
      <div class="actions">
        <Button label="Export JSON" @click="download" /><Button
          label="Import backup"
          outlined
          @click="file?.click()"
        />
      </div>
      <hr />
      <h3>Use Savvy offline</h3>
      <p>
        {{
          offline
            ? "Offline support is active for this browser."
            : "Offline setup is pending or unavailable here."
        }}
        Choose Install app or Add to Home Screen in your browser menu if
        available.
      </p>
      <Button outlined label="Request persistent storage" @click="persist" />
      <hr />
      <Button
        severity="danger"
        text
        label="Clear this browser’s data"
        @click="wipe"
      /></div
  ></Dialog>
</template>
