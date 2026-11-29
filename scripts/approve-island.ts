import { readFileSync, writeFileSync } from "node:fs";
const path = "episodes/approved/island-standoff.json";
const ep = JSON.parse(readFileSync(path, "utf8"));
ep.review = {
  status: "approved",
  reviewer: "operator-trial",
  date: "2026-11-28",
  notes: ep.review?.notes ?? "",
};
writeFileSync(path, JSON.stringify(ep, null, 2) + "\n");
console.log("approved");
