import { openDB } from "idb";
import { empty, schema, type State } from "./model";
const db = () =>
  openDB("savvy-local", 1, { upgrade: (d) => d.createObjectStore("state") });
export async function read() {
  const d = await db();
  try {
    return schema.parse((await d.get("state", "current")) ?? empty());
  } finally {
    d.close();
  }
}
export async function write(state: State) {
  const next = schema.parse({ ...state, rev: state.rev + 1 });
  const d = await db();
  try {
    const tx = d.transaction("state", "readwrite");
    const saved = await tx.store.get("current");
    if ((saved?.rev ?? 0) !== state.rev)
      throw Error("Another tab changed the wishlist. Reload before saving.");
    await tx.store.put(next, "current");
    await tx.done;
    return next;
  } finally {
    d.close();
  }
}
