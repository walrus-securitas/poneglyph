import { forPage } from "@/lib/rule-lab/finder";
import { RuleLab } from "./RuleLab";

/* The search runs when the site is built. It uses no date of today, so the
   result only changes when the rules do. */
const found = forPage();

export default function RuleLabPage() {
  return <RuleLab found={found} />;
}
