export const confirm = async ({ title, message }: { title: string; message?: string }) =>
  window.confirm([title, message].filter(Boolean).join("\n\n"));
