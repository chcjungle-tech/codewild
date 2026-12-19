import { randomInt } from "node:crypto";
import { v2Require as need } from "./bub-v2-policy.js";

export function offerV2Genres(bank, previous, claims) {
  const taken = new Set(claims.map(row => row.genreId));
  const keep = previous.filter(id => bank.some(row => row.id === id) && !taken.has(id));
  const pool = bank.map(row => row.id).filter(id => !taken.has(id) && !keep.includes(id));
  for (let i=pool.length-1;i>0;i--) { const j=randomInt(i+1); [pool[i],pool[j]]=[pool[j],pool[i]]; }
  return [...keep,...pool.slice(0,7-keep.length)].slice(0,7);
}

export async function v2GenreState(db, scope, group, day, session) {
  const bank = day.approval?.discoveryBank;
  need(bank?.version && bank.genres?.length >= 7, "CC must approve the predefined question bank before genre selection.",409);
  const query = { ...scope, groupId: group._id, contentVersion: day.contentVersion };
  let state = await db.BubV2GenreChoices.findOne(query).session(session);
  if (!state) state = new db.BubV2GenreChoices({ ...query, _id: `${scope.runId}:${day.contentVersion}:${group._id}`, bankVersion: bank.version, revision: 0, offers: [], claims: [] });
  need(state.bankVersion === bank.version,"This genre selection belongs to another approved bank.",409);
  return { state, bank };
}
