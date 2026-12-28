import { PageHeader } from "@/components/hud/Panel";

/** Where the "unlock in a new tab" link lands. */
export default function UnlockedPage() {
  return <PageHeader crumb="System / Access" title="Unlocked" sub="You can close this tab and save again in the other one." clock={false} />;
}
