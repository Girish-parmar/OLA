import { ResetRequestForm } from "@/features/identity/components/forms";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/reset");

export default function Page() {
  return <ResetRequestForm />;
}
