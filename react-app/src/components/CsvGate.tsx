import type { ReactNode } from "react";
import { useFleetFlag } from "../vendor/fleet-flags/fleetFlags";

// The fleet-wide CSV switch: "csvDownload" in OhioCounties/fleet-flags.json, read on start.
// Hidden unless the switch says show. See src/vendor/fleet-flags/README.md.

/** Shows its children (a Download CSV control) only while the fleet switch is on. */
export default function CsvGate({ children }: { children: ReactNode }) {
  return useFleetFlag("csvDownload") ? <>{children}</> : null;
}

/** For help text that mentions the CSV download: says nothing while it is on, and this while it is off. */
export function CsvOffNote() {
  return useFleetFlag("csvDownload") ? null : (
    <> The CSV download is turned off at present; it may be turned on by request and confirmation.</>
  );
}
