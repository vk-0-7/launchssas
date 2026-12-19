import { permanentRedirect } from "next/navigation";

export default function LegacyLaunch() {
  permanentRedirect("/dashboard/product/new");
}
