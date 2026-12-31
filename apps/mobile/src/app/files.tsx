import { useMutation } from "@tanstack/react-query";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import type { ChapterFile } from "@greekdash/shared/api";
import { formatDate } from "@greekdash/shared/format";
import { Button } from "@/components/button";
import { FormError } from "@/components/field";
import { List, Row } from "@/components/list";
import { Empty, Loaded, Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { api, errorText } from "@/lib/api";
import { openFile } from "@/lib/files";
import { usePullToRefresh, useFiles } from "@/lib/queries";
import { useChapter } from "@/lib/session";

export default function Files() {
  const { folder = "/" } = useLocalSearchParams<{ folder?: string }>();
  const router = useRouter();
  const { slug } = useChapter();
  const files = useFiles(folder);
  const pull = usePullToRefresh(files);
  const open = useMutation({
    mutationFn: async (file: ChapterFile) => openFile((await api.fileLink(slug, file.id)).url, file),
  });

  return (
    <Screen {...pull}>
      <Stack.Screen options={{ title: folder.split("/").pop() || "Files" }} />
      <FormError message={open.error && errorText(open.error)} />
      <Loaded query={files}>
        {({ pages }) => {
          const folders = pages[0].folders;
          const list = pages.flatMap((page) => page.files);
          if (folders.length + list.length === 0) {
            return <Empty title="No files here">Add files to this chapter on the website.</Empty>;
          }
          return (
            <>
              <List>
                {folders.map(({ name, path }) => (
                  <Row
                    key={path}
                    icon="folder"
                    title={name}
                    onPress={() => router.push({ pathname: "/files", params: { folder: path } })}
                  />
                ))}
                {list.map((file) => (
                  <Row
                    key={file.id}
                    icon="file"
                    title={file.name}
                    detail={`Added ${formatDate(file.createdAt)}`}
                    end={
                      open.isPending && open.variables.id === file.id ? (
                        <Text variant="small" muted>
                          Opening
                        </Text>
                      ) : undefined
                    }
                    onPress={() => open.mutate(file)}
                  />
                ))}
              </List>
              {files.hasNextPage && (
                <Button
                  label="Show more"
                  kind="outline"
                  busy={files.isFetchingNextPage}
                  onPress={() => files.fetchNextPage()}
                />
              )}
            </>
          );
        }}
      </Loaded>
    </Screen>
  );
}
