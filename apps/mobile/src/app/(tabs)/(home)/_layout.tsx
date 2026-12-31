import { TabStack } from "@/components/tab-stack";
import { useChapter } from "@/lib/session";

export default function Layout() {
  return <TabStack title={useChapter().chapter.name} />;
}
